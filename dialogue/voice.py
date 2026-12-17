"""Persistent local voice. Only synthesise validated Russian replies from the game."""
import re,io,sys,json,wave,base64,contextlib,os
from pathlib import Path
from xml.sax.saxutils import escape
sys.stdout.reconfigure(encoding="utf-8")
sys.stdin.reconfigure(encoding="utf-8")
with contextlib.redirect_stdout(sys.stderr):
 import torch, numpy as np
 torch.set_num_threads(4)
 if os.getenv("MAMA_VOICE"):
  path=Path(os.environ["MAMA_VOICE"])
 else:
  from importlib.util import find_spec
  path=Path(find_spec('silero').origin).parent/'model/v5_6_ru.pt'
 if not path.is_file():sys.exit(1)
 model=torch.package.PackageImporter(str(path)).load_pickle('tts_models','model')
print('ready',flush=True)
for line in sys.stdin:
 try:
  text=escape(json.loads(line).replace('СМС','эс эм эс'))
  text=re.sub(r'\bсомов\b', 'с+омов', text, flags=re.I)
  with torch.inference_mode(),contextlib.redirect_stdout(sys.stderr):
   a=model.apply_tts(ssml_text='<speak><prosody pitch="x-low" rate="slow">'+text+'</prosody></speak>',speaker='kseniya',sample_rate=24000).numpy()
  idx=np.flatnonzero(abs(a)>.006)
  a=a[max(0,idx[0]-800):idx[-1]+2800]
  level=min(.82/abs(a).max(),.095/np.sqrt(np.mean(a*a)))
  buf=io.BytesIO()
  with wave.open(buf,'wb') as w:
   w.setparams((1,2,24000,0,'NONE',''))
   w.writeframes((a*level*32767).astype('<i2').tobytes())
  print(base64.b64encode(buf.getvalue()).decode(),flush=True)
 except Exception:print('failed',flush=True)
