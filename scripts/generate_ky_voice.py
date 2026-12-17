"""Generate the KG clips locally with kyrgyz-tts-mini. See VOICE.md."""
import hashlib
import json
import re
import tempfile
import wave
from pathlib import Path

from generate_voice import ROOT, PHONE, TRIM, load_lines, encode, probe


def registry():
    data = json.loads((ROOT / 'i18n/ky.json').read_text(encoding='utf8'))
    captions = data['exact']
    return {name: {'voice': 'man' if caller else 'woman', 'text': captions[ru]}
            for name, (ru, _, caller) in load_lines(None).items()} | {
                key: {'voice': 'woman', 'text': text} for key, text in data['extraLines'].items()
            }


def render(directory):
    import numpy as np
    import torch
    from kyrgyz_tts_mini.engine import TTS, Settings
    from kyrgyz_tts_mini.text import dropped_characters

    torch.set_num_threads(4)
    model = TTS('cpu')
    for key, info in registry().items():
        text = info['text'].replace('300 000', 'үч жүз миң').replace('СМСтеги', 'эс эм эстеги').replace('СМС', 'эс эм эс')
        if dropped_characters(text):
            raise ValueError(text)
        torch.manual_seed(int(hashlib.sha256(key.encode()).hexdigest()[:7], 16))
        speech = model.synthesize_lines(re.split(r'(?<=[.?!…]) +', text), info['voice'],
                                        Settings(rate=.98, steps=10, temperature=.56))
        audio = speech.audio
        if not np.isfinite(audio).all() or audio.std() < .001:
            raise ValueError(key)
        with wave.open(str(directory / (key+'.wav')), 'wb') as f:
            f.setparams((1, 2, speech.sample_rate, 0, 'NONE', 'NONE'))
            f.writeframes((audio / np.max(np.abs(audio)) * 28500).astype('<i2').tobytes())


def package(directory):
    clips = registry()
    output = ROOT / 'voice/media/ky'
    with tempfile.TemporaryDirectory() as tmp:
        for key, info in clips.items():
            mp3 = Path(tmp) / (key+'.mp3')
            filters = (PHONE if info['voice'] == 'man' else 'highpass=f=70') + ',' + TRIM + ',aresample=24000'
            lufs, peak = encode(directory / (key+'.wav'), mp3, filters)
            if abs(lufs+19) > .5 or peak > -1.5 or probe(mp3) != (24000, 1, 80000):
                raise ValueError((key, lufs, peak))
            info['sha256'] = hashlib.sha256(mp3.read_bytes()).hexdigest()
            print(key, lufs, peak, flush=True)
        output.mkdir(parents=True, exist_ok=True)
        for mp3 in Path(tmp).glob('*.mp3'):
            (output / mp3.name).write_bytes(mp3.read_bytes())
        (ROOT / 'voice/ky-clips.json').write_text(
            json.dumps(clips, ensure_ascii=False, indent=2)+'\n', encoding='utf8', newline='\n')


if __name__ == '__main__':
    with tempfile.TemporaryDirectory() as tmp:
        render(Path(tmp))
        package(Path(tmp))
