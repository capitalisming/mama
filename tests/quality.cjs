// Input is limited to generated examples, never live recordings.
const fs=require('node:fs'),path=require('node:path')
const {chromium}=require('playwright-core')
const corpus=require('./ru.json')
function distance(a,b) {
 let prev=Array.from({length:b.length+1},(_,j)=>j)
 for(let i=0;i<a.length;i++) {
  const row=[i+1]
  for(let j=0;j<b.length;j++)
    row.push(Math.min(prev[j]+Number(a[i]!==b[j]),prev[j+1]+1,row[j]+1))
  prev=row
 }
 return prev[b.length]
}
function score(rows){
 let words=0,chars=0,wer=0,cer=0,exact=0,empty=0
 const normalize=s=>s.toLowerCase().replaceAll('ё','е').trim()
 for (const [speaker,i,hypothesis] of rows){
   const ref=normalize(corpus[i]),hyp=normalize(hypothesis)
   const tokens=ref.split(' ')
   words+=tokens.length;chars+=ref.length
   wer+=distance(tokens,hyp?hyp.split(' '):[])
   cer+=distance(ref,hyp)
   exact+=Number(ref===hyp)
   empty+=Number(!hyp)
 }
 return {n:rows.length,words,chars,wordErrors:wer,charErrors:cer,wer:wer/words,cer:cer/chars,exact,empty}
}
module.exports=score
if(require.main===module)(async()=>{
 const app=await require('./server.cjs')()
 const browser=await chromium.launch()
 try{
  const p=await browser.newPage()
  await p.goto('http://127.0.0.1:'+app.address().port)
  await p.evaluate(async()=>{
    window.stt=new LocalRussian()
    window.ctx=new AudioContext({sampleRate:48000})
    await stt.load()
  })
  const rows=[]
  for(const v of ['denis','irina'])for(let i=0;i<corpus.length;i++){
   const wav=fs.readFileSync(path.join(process.argv[2],v+'-'+i+'.wav')).toString('base64')
   const text=await p.evaluate(async wav=>{
     const b=await ctx.decodeAudioData(Uint8Array.from(atob(wav),c=>c.charCodeAt(0)).buffer)
     return new Promise((resolve,reject)=>{
       const timer=setTimeout(()=>reject(Error('timeout')),5000)
       const rec=stt.open(ctx.sampleRate,{partial(){},error:reject,final(text){
         clearTimeout(timer);rec.close();resolve(text)
       }})
       const a=b.getChannelData(0)
       for(let j=0;j<a.length;j+=4800)rec.write(a.slice(j,j+4800))
       rec.stop()
     })
   },wav)
   rows.push([v,i,text])
  }
  console.log(score(rows))
 }finally{await browser.close();app.close()}
})().catch(e=>{console.error(e);process.exit(1)})
