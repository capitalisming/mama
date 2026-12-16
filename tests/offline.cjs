// node tests/offline.cjs path/to/mama-offline.html
const {chromium}=require('playwright-core')
const {pathToFileURL}=require('node:url')
const assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch()
 try{
  const p=await b.newPage({offline:true,reducedMotion:'reduce',viewport:{width:390,height:844}})
  const errors=[],network=[]
  p.on('pageerror',e=>{errors.push(e.message);console.error(e.message.slice(0,200))})
  p.on('console',m=>{if(m.type()==='error'){errors.push(m.text().slice(0,200));console.error(errors.at(-1))}})
  p.on('request',r=>{if(/^https?:/.test(r.url()))network.push(r.url())})
  await p.addInitScript(()=>{Math.random=()=>0})
  await p.goto(pathToFileURL(process.argv[2]).href,{timeout:60000})
  await p.waitForSelector('#start',{timeout:10000})
  await p.click('#b2b')
  await p.click('[data-lang=kg]')
  await p.click('#protectParents')
  await p.click('#type')
  await p.waitForFunction(()=>audio.player.loaded===32,null,{timeout:12000})
  await p.waitForSelector('#next')
  await p.click('#next')
  await p.waitForSelector('textarea')
  assert.match(await p.innerText('.caption'),/СМС менен/)
  const count=await p.evaluate(async()=>{
    for(const id of Object.keys(offlineClips)){
      if(!(await audio.player.load(id))?.duration)throw Error(id)
    }
    return audio.player.loaded
  })
  assert.equal(count,82)
  console.log('PASS 82/82 offline MP3 clips, Kyrgyz subtitles and bank mode')
  const live=await p.evaluate(async()=>{
   const dest=audio.player.ctx.createMediaStreamDestination()
   Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async()=>dest.stream})
   await audio.prepare('vosk','')
   const ready=audio.phase==='ready'&&!!audio.node&&audio.local.model.ready
   audio.dropMic()
   return ready
  })
  assert.equal(live,true)
  console.log('PASS local Vosk model')
  await p.click('#sound')
  for(const text of ['я рядом','подожди','не называй код','сами позвоним в банк, это мошенники']){
   await p.fill('textarea',text)
   await p.click('#send')
  }
  await p.waitForSelector('#next')
  assert.equal(await p.evaluate(()=>game.trust),80)
  assert.deepEqual(network,[])
  assert.deepEqual(errors,[])
  console.log('PASS offline round, zero HTTP requests')
 }finally{await b.close()}
})().catch(e=>{console.error(String(e).slice(0,1000));process.exitCode=1})
