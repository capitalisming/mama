// node scripts/build-offline.mjs [mama-offline.html]
// Package the same page for file:// without a bundler, backend or CDN.
// Leave GitHub Pages assets separate so text-only sessions never load Vosk.
import {readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {posix,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {scenarios} from '../game/scenarios/index.mjs'

const root=fileURLToPath(new URL('../',import.meta.url))
const read=file=>readFileSync(resolve(root,file),'utf8')
const data=(mime,bytes)=>'data:'+mime+';base64,'+Buffer.from(bytes).toString('base64')
const asset=(mime,file)=>data(mime,readFileSync(resolve(root,file)))
const target=resolve(process.argv[2]||'mama-offline.html')
if(target===resolve(root,'index.html'))throw Error('Choose an output separate from index.html')

// Relative specifiers inside data: modules have no base URL. Give each source
// one stable import-map entry, including a shared instance of the locale module.
const imports={}
function moduleName(file){
  const id='mama/'+file
  if(!imports[id]){
    const json=file.endsWith('.json')
    imports[id]=data(json?'application/json':'text/javascript',
      json?read(file):link(read(file),posix.dirname(file)))
  }
  return id
}
function link(source,dir='.'){
  return source.replace(/from '(\.[^']+)'/g,(_,ref)=>"from '"+moduleName(posix.join(dir,ref))+"'")
}
let html=read('index.html')
  .replace(/<link rel="manifest"[^>]*>/,'')
  .replace('./mama-icon.svg',asset('image/svg+xml','mama-icon.svg'))
  .replace('./mama-180.png',asset('image/png','mama-180.png'))
  .replace(/<script type="module" src="\.\/([^"]+)"><\/script>/g,
    (_,file)=>'<script type="module">import "'+moduleName(file)+'"</script>')
  .replace(/<script type="module">([\s\S]*?)<\/script>/g,
    (_,source)=>'<script type="module">'+link(source)+'</script>')
  .replace('<style>',()=>'<script type="importmap">'+JSON.stringify({imports})+'</script>\n<style>')

const ids=new Set(scenarios.flatMap(s=>s.lines.map(([id,,,clip])=>clip||id)))
const audio=Object.fromEntries([...ids].map(id=>[id,asset('audio/mpeg','voice/media/'+id+'.mp3')]))
// Decode the model only on first use. The worker receives the Blob by structured clone.
const model=readFileSync(resolve(root,'voice/vendor/ru-0.22.tar.gz'))
const modelId=createHash('sha256').update(model).digest('hex')
// Vosk 0.0.8 resolves URLs against the worker origin. On file:// this becomes
// "null/…", an invalid base, even for an absolute model URL. Adjust the bundled
// copy only. Read the embedded Blob as a Response without a cross-origin fetch.
// Use a content-based cache key to keep the extracted model reusable.
function offlineVosk(){
  const js=read('voice/vendor/vosk.js')
  const factory=/var WorkerFactory = createBase64WorkerFactory\('([^']+)'/
  const encoded=js.match(factory)?.[1]
  if(!encoded)throw Error('Unsupported Vosk worker format')
  const worker=Buffer.from(encoded,'base64').toString()
  const patched=worker.replace(/const fullModelUrl = new URL\(modelUrl, .*?;/,'const fullModelUrl = modelUrl;')
    .replace('downloadAndExtract(fullModelUrl.toString(),','downloadAndExtract(fullModelUrl,')
    .replace('let response=yield fetch(url);','let response=new Response(url,{headers:{"Content-Length":String(url.size)}});')
    .replace(/const modelPath = storagePath .*?;/,'const modelPath = storagePath + "/'+modelId+'";')
  if(!patched.includes('new Response(url,')||!patched.includes('downloadAndExtract(fullModelUrl,')||!patched.includes(modelId))throw Error('Unknown Vosk loader')
  return data('text/javascript',js.replace(encoded,()=>Buffer.from(patched).toString('base64')))
}
const resources=[
  'const offlineClips='+JSON.stringify(audio),
  'let modelBlob',
  'function offlineModel(){',
  ' if(!modelBlob){',
  '  const raw=atob("'+model.toString('base64')+'")',
  '  const bytes=new Uint8Array(raw.length)',
  '  for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i)',
  '  modelBlob=new Blob([bytes],{type:"application/gzip"})',
  ' }',
  ' return modelBlob',
  '}'
].join('\n')
html=html.replace(/<script src="\.\/voice\/(\w+).js"><\/script>/g,(_,name)=>{
  let source=read('voice/'+name+'.js')
  if(name==='stt')source=resources+'\n'+source
  if(name==='stt')source=source
    .replace("new URL('voice/vendor/ru-0.22.tar.gz', document.baseURI).href","offlineModel()")
    .replace("'./voice/vendor/vosk.js'",()=>JSON.stringify(offlineVosk()))
  if(name==='playback')source=source.replace("'./voice/media/'+id+'.mp3'","offlineClips[id]")
  if(name==='engine')source=source.replace("'./voice/capture.js'",JSON.stringify(asset('text/javascript','voice/capture.js')))
  return '<script>'+source.replaceAll('</script','<\\/script')+'</script>'
})
const notices=['voice/NOTICE.md','voice/vendor/LICENSE.txt','voice/vendor/uuid-LICENSE.md'].map(read).join('\n')
html=html.replace('</html>',()=>'<script type="text/plain" id="licenses">'+notices.replaceAll('</script','<\\/script')+'</script></html>')
writeFileSync(target,html)
console.log('Built',target)
