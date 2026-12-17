import {spawn} from 'node:child_process'
import {createInterface} from 'node:readline'
import {readFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {createServer} from 'node:net'
import {setTimeout as wait} from 'node:timers/promises'
import serve from '../tests/server.cjs'
import {generate} from './model.mjs'
import {plan} from './conversation.mjs'

const dir=import.meta.dirname, root=resolve(dir,'..')
const cache=resolve(process.env.MAMA_CACHE||join(dir,'runtime'))
const loop='127.0.0.1'
const sitePort=Number(process.env.MAMA_PORT||8766)
if(process.argv.includes('--open')){
 const url='http://'+loop+':'+sitePort
 const page=await fetch(url,{signal:AbortSignal.timeout(1400)}).then(r=>r.text()).catch(()=>'')
 if(page.includes('<html lang="ru" data-local-ai>')){
   spawn('explorer.exe',[url],{windowsHide:true})
   process.exit(0)
 }
}
const slot=createServer().listen(0,loop)
await new Promise(r=>slot.once('listening',r))
const port=slot.address().port
slot.close()
const endpoint='http://'+loop+':'+port
const llm=spawn(join(cache,'bin','llama-server.exe'),['-m',join(cache,'t-lite.gguf'),'--port',String(port),'--host',loop,'-c','2048','--no-warmup','--cache-ram','0','-b','256','-ub','128','-np','1','--device','none','-ngl','0','-t','6','-tb','6','--no-webui','--log-disable'],{windowsHide:true,stdio:'ignore'})
let voice,ready=false,waiting=null
llm.on('error',()=>{console.error('Local model runtime missing.');process.exit(1)})
process.on('exit',()=>{llm.kill();voice?.kill()})
for(const name of ['SIGINT','SIGTERM'])process.once(name,()=>process.exit(0))
function startVoice(){
 voice=spawn('python',['-u',join(dir,'voice.py')],{windowsHide:true,stdio:['pipe','pipe','ignore']})
 const offline=()=>{ready=false;waiting?.('failed')}
 voice.on('error',offline).on('exit',offline)
 voice.stdin.on('error',offline)
 createInterface({input:voice.stdout}).on('line',s=>{if(s==='ready')ready=true;else waiting?.(s)})
}
function speak(text){
 if(!ready||waiting)return
 return new Promise(resolve=>{
   const timer=setTimeout(()=>{waiting=null;ready=false;voice.kill();resolve()},3100)
   waiting=s=>{clearTimeout(timer);waiting=null;resolve(s==='failed'?undefined:s)}
   voice.stdin.write(JSON.stringify(text)+'\n')
 })
}
startVoice()
console.log('Loading local model...')
let loaded=false
for(let i=0;i<180&&llm.exitCode===null;i++){
 try{if((await fetch(endpoint+'/health',{signal:AbortSignal.timeout(700)})).ok){loaded=true;break}}catch{}
 await wait(500)
}
if(!loaded){console.error('Cannot load model. Use start-demo.cmd for the offline rules.');process.exit(1)}
// Warm the dialogue path before the first visible request.
await generate(endpoint,'warm',{},AbortSignal.timeout(60000)).catch(()=>console.warn('Warm-up incomplete'))
for(let i=0;i<100&&!ready&&voice.exitCode===null;i++)await wait(100)
await speak('Соединение установлено.')
const app=await serve(sitePort)
let lastUse=Date.now()
if(process.argv.includes('--preview'))setInterval(()=>{if(Date.now()-lastUse>30*60*1000)process.exit(0)},60000)
const url='http://'+loop+':'+app.address().port
const [assets]=app.listeners('request')
const page=readFileSync(join(root,'index.html'),'utf8').replace('<html lang="ru">','<html lang="ru" data-local-ai>')
app.removeListener('request',assets)
app.on('request',async(req,res)=>{
 lastUse=Date.now()
 const path=req.url.split('?')[0]
 res.setHeader('Cache-Control','no-store')
 if(req.headers.host!==url.slice(7))return res.writeHead(400).end()
 if(path==='/'||path==='/index.html')return res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}).end(page)
 if(!path.startsWith('/dialogue/'))return assets(req,res)
 if(req.method!=='POST'||req.headers.origin!==url||req.headers['content-type']!=='application/json'||!['/dialogue/intent','/dialogue/reply'].includes(path))return res.writeHead(403).end()
 const controller=new AbortController()
 res.on('close',()=>controller.abort())
 try{
   let body=''
   req.setEncoding('utf8')
   for await(const chunk of req){body+=chunk;if(body.length>10000)throw Error()}
   const d=JSON.parse(body),kind=path.slice(10)
   if(typeof d.text!=='string'||d.text.length>480||!Array.isArray(d.recent)||d.recent.length>3||
      d.recent.some(pair=>!Array.isArray(pair)||pair.length!==2||pair.some(s=>typeof s!=='string'))||
      (kind==='reply'&&(!Array.isArray(d.seen)||typeof d.mood!=='string'||(d.opening&&typeof d.opening!=='string'))))throw Error()
   if(d.avoid&&(!Array.isArray(d.avoid)||d.avoid.length>32||d.avoid.some(s=>typeof s!=='string'||s.length>132)))throw Error()
   const idea=kind==='reply'?plan(d):null
   const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(7200)])
   const start=performance.now()
   const out=await generate(endpoint,kind,d,signal,idea)
   if(controller.signal.aborted)return
   const decoded=performance.now()
   if(kind==='reply'){
     if(!out.reply)return res.writeHead(503).end()
     out.source='generated'
     if(d.sound)out.wav=await speak(out.reply)
   }
   res.setHeader('Server-Timing','text;dur='+Math.round(decoded-start)+', voice;dur='+Math.round(performance.now()-decoded))
   res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(out))
 }catch{res.writeHead(503).end()}
})
console.log('READY '+url+'  Silero: '+(ready?'ready':'browser fallback'))
if(process.argv.includes('--open'))spawn('explorer.exe',[url],{windowsHide:true})
