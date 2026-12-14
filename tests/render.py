"""Offline private demo assets. Requires piper-tts 1.9.1, ffmpeg, node and two onnx files."""
from pathlib import Path
from piper_tts import PiperVoice, SynthesisConfig
import sys, subprocess, json, wave
root = Path(__file__).resolve().parents[1]
folder = Path(sys.argv[1]).resolve()
def say(v, path, text, rate):
    with wave.open(str(path), 'wb') as f:
        v.synthesize_wav(text, f, SynthesisConfig(length_scale=1/rate, sentence_silence=.16))
def encode(src, out, phone):
    effects = ('highpass=f=300,lowpass=f=3500,acompressor=threshold=0.1:ratio=2,' if phone else '')
    effects += 'silenceremove=start_periods=1:start_threshold=-55dB:start_silence=0.025,loudnorm=I=-19:TP=-2:LRA=7'
    subprocess.run(['ffmpeg','-loglevel','error','-y','-i',str(src),'-af',effects,'-ar','24000','-ac','1','-b:a','80k',str(out)],check=True)
data=json.loads(subprocess.check_output(['node','-p',"JSON.stringify(require('./voice/lines.js'))"],cwd=root))
phrases=json.loads((root/'tests/ru.json').read_text('utf8'))
for speaker in ['denis','irina']:
    voice=PiperVoice.load(str(folder/(speaker+'.onnx')))
    for name,text,profile in data['bankLines']:
        if (speaker=='denis') != (name=='call'): continue
        text=text.replace('300 000','триста тысяч').replace('СМС','эс эм эс')
        src=folder/(name+'.wav')
        say(voice,src,text,data['delivery'][profile][0])
        encode(src,root/'voice/media'/(name+'.mp3'),name=='call')
    for i,text in enumerate(phrases):
        say(voice,folder/f'{speaker}-{i}.wav',text,[1,1.13,.92,1.04][i%4])
