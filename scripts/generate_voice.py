"""Render every voice clip from the scenario registry with local Silero TTS (no voice cloning).

Requires Python with torch and the `silero` pip package, plus ffmpeg and node on PATH.
Every clip: MP3 mono, 24 kHz, 80 kbit/s, -19 LUFS integrated, true peak <= -1.5 dBTP.
Voices chosen by listening: the mother is kseniya made older with Silero's own SSML prosody
(x-low pitch, slow rate); the caller is eugene at natural pitch, slightly slower, with a
300-3500 Hz telephone band on call.mp3.

All clips are rendered and verified in a temporary folder first; voice/media is only
replaced when all of them pass, so a failed run leaves the current files untouched.

    python scripts/generate_voice.py                  # replace voice/media
    python scripts/generate_voice.py --out preview    # render elsewhere to listen first
"""
import argparse, json, os, re, shutil, subprocess, sys, tempfile, wave
from array import array
from xml.sax.saxutils import escape
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TARGET_LUFS, PEAK_LIMIT, TOLERANCE, SYNTH_RATE = -19.0, 0.84, 0.5, 48000  # 0.84 ~ -1.5 dBFS
TRIM = 'silenceremove=start_periods=1:start_threshold=-55dB:start_silence=0.025'
PHONE = 'highpass=f=300:poles=2,lowpass=f=3500:poles=2'
MOTHER_PROSODY = ('x-low', 'slow')  # Silero SSML pitch and rate
CALLER_TEMPO = 0.93  # calm bank tone; replaces the brisk, low Phone delivery used by the browser fallback


def load_lines(only):
    src = "JSON.stringify(require('./game/scenarios/index.mjs').scenarios)"
    scenarios = json.loads(subprocess.check_output(['node', '-p', src], cwd=ROOT, text=True, encoding='utf-8'))
    clips = {}
    for scenario in scenarios:
        for key, text, profile, *override in scenario['lines']:
            name = override[0] if override else key
            if only and (scenario['id'] not in only or (not override and scenario['id'] != 'bank')):
                continue
            line = (text, scenario['profiles'][profile][0], key == 'call')
            if clips.setdefault(name, line) != line:
                raise ValueError(f'Conflicting captions or profiles for {name}')
    return clips


def speakable(text):
    # Same normalisation as the Piper renderer: digits and the acronym are read as words.
    # Silero takes a manual stress as + before the stressed vowel.
    return text.replace(' ', ' ').replace('300 000', 'триста тысяч').replace('СМС', 'эс эм эс').replace('сомов', 'с+омов').replace('«', '').replace('»', '')


# Timing of the selected takes. Synthesize sentences separately to prevent
# spurious breaths and long model-generated pauses. Timings are in ms.
TAKES = {
    'call': (CALLER_TEMPO, 270), 'intro': (1.04, 220), 'win': (.9776, 210),
    'afraid': (1.02, 245), 'where': (1.02, 225), 'repair': (1., 250),
    'wonTogether': (.98, 275), 'wonHurt': (.99, 290, 215),
    'who': (1.04, 195), 'planKnown': (1.02, 230), 'protectPlan': (1.01, 220),
    'endAfterPlan': (.99,), 'heard': (1.01, 260), 'planCall': (1.04, 180, 230),
    'respect': (1.05, 180), 'lost': (1.04, 220), 'loss': (.98,),
    'hang': (1.04,), 'wait': (1.03, 200), 'repeat': (1.02, 210),
    'offended': (1.02, 220), 'scam': (1.03, 200, 230),
    'privacy': (1.02, 210), 'care': (.99, 205), 'doubt': (1.02, 190)
}


def directed_take(say, name, text, speaker, rate, phone):
    prosody = None if phone else MOTHER_PROSODY
    if name not in TAKES:
        return say(speakable(text), speaker, prosody), rate
    tempo, *gaps = TAKES[name]
    parts = re.split(r'(?<=[.!?]) +', speakable(text).replace('…', '.'))
    if len(parts) != len(gaps) + 1:
        raise ValueError(f'Adjust timing in TAKES for {name}')
    audio = []
    for i, part in enumerate(parts):
        samples = say(part, speaker, prosody)
        first = next(j for j, sample in enumerate(samples) if abs(sample) > .006)
        tail = next(j for j, sample in enumerate(reversed(samples)) if abs(sample) > .006)
        if i:
            audio.extend([0.] * (SYNTH_RATE * gaps[i-1] // 1000))
        audio.extend(samples[max(0, first-1600):len(samples)-tail+3499])
    return audio, tempo


def write_wav(path, samples):
    pcm = array('h', (int(max(-1.0, min(1.0, s)) * 32767) for s in samples))
    with wave.open(str(path), 'wb') as f:
        f.setnchannels(1), f.setsampwidth(2), f.setframerate(SYNTH_RATE)
        f.writeframes(pcm.tobytes())


def chain(rate, phone):
    # Mother: emotional tempo from lines.js on top of the SSML voice. Pitch is left to SSML, because
    # shifting it in ffmpeg made the voice sound artificial.
    tempo = f'atempo={CALLER_TEMPO},{PHONE}' if phone else f'atempo={rate:.4f}'
    return f'{tempo},{TRIM},aresample=24000'


def loudness(src, filters=None):
    af = (filters + ',' if filters else '') + 'ebur128=peak=true:framelog=quiet'
    log = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', str(src), '-af', af, '-f', 'null', '-'],
                         capture_output=True, text=True, encoding='utf-8', errors='replace', check=True).stderr
    summary = log[log.rindex('Summary:'):]
    return float(re.search(r'I:\s+(-?[\d.]+) LUFS', summary)[1]), float(re.search(r'Peak:\s+(-?[\d.inf]+) dBFS', summary)[1])


def encode(src, out, filters):
    # The limiter and MP3 coding shift loudness a little, so re-measure the MP3 and correct the gain.
    gain = TARGET_LUFS - loudness(src, filters)[0]
    for _ in range(3):
        af = f'{filters},volume={gain:.2f}dB,alimiter=limit={PEAK_LIMIT}:level=false'
        subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', str(src), '-af', af, '-map_metadata', '-1',
                        '-ar', '24000', '-ac', '1', '-c:a', 'libmp3lame', '-b:a', '80k', str(out)], check=True)
        lufs, peak = loudness(out)
        if abs(lufs - TARGET_LUFS) <= 0.2:
            break
        gain += TARGET_LUFS - lufs
    return lufs, peak


def probe(path):
    info = json.loads(subprocess.check_output(['ffprobe', '-v', 'error', '-select_streams', 'a:0', '-show_entries',
                                               'stream=sample_rate,channels,bit_rate', '-of', 'json', str(path)]))
    s = info['streams'][0]
    return int(s['sample_rate']), int(s['channels']), int(s['bit_rate'])


def synthesizer(model_id, device):
    import torch
    from silero import silero_tts
    # silero_tts caches latest_silero_models.yml in the current folder; keep it out of the repo.
    here = os.getcwd()
    os.chdir(tempfile.gettempdir())
    try:
        model, _ = silero_tts(language='ru', speaker=model_id)
    finally:
        os.chdir(here)
    model.to(torch.device(device))

    def say(text, speaker, prosody=None):
        if prosody:
            ssml = f'<speak><prosody pitch="{prosody[0]}" rate="{prosody[1]}">{escape(text)}</prosody></speak>'
            return model.apply_tts(ssml_text=ssml, speaker=speaker, sample_rate=SYNTH_RATE).tolist()
        return model.apply_tts(text=text, speaker=speaker, sample_rate=SYNTH_RATE).tolist()
    return say


def main():
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    ap.add_argument('--model', default='v5_6_ru', help='Silero Russian model id, e.g. v5_6_ru or v5_ru')
    ap.add_argument('--mother', default='kseniya', help='speaker for the mother (kseniya, baya, xenia)')
    ap.add_argument('--caller', default='eugene', help='speaker for call.mp3 (eugene, aidar)')
    ap.add_argument('--device', default='cpu', help='torch device; cpu works everywhere, cuda for a ROCm/CUDA build')
    ap.add_argument('--out', type=Path, default=ROOT / 'voice/media', help='folder that receives one MP3 per line')
    ap.add_argument('--scenario', action='append', help='only render clips specific to this scenario (repeatable)')
    args = ap.parse_args()

    lines = load_lines(args.scenario)
    if not lines:
        sys.exit('No matching scenario clips')
    say = synthesizer(args.model, args.device)
    failures = []
    with tempfile.TemporaryDirectory() as tmp:
        tmp = Path(tmp)
        for name, (text, rate, phone) in lines.items():
            audio, rate = directed_take(say, name, text, args.caller if phone else args.mother, rate, phone)
            write_wav(tmp / f'{name}.wav', audio)
            mp3 = tmp / f'{name}.mp3'
            lufs, peak = encode(tmp / f'{name}.wav', mp3, chain(rate, phone))
            fmt = probe(mp3)
            ok = fmt == (24000, 1, 80000) and abs(lufs - TARGET_LUFS) <= TOLERANCE and peak <= -1.0
            print(f'{"OK  " if ok else "FAIL"} {name:12} {lufs:6.1f} LUFS  peak {peak:5.1f} dBFS  {fmt}')
            if not ok:
                failures.append(name)
        if failures:
            sys.exit(f'Not replaced, failed: {failures}')
        args.out.mkdir(parents=True, exist_ok=True)
        for name in lines:
            shutil.copyfile(tmp / f'{name}.mp3', args.out / f'{name}.mp3')
    print(f'Wrote {len(lines)} clips to {args.out}')


if __name__ == '__main__':
    main()
