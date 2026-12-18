// Voice transcripts the game cannot use or would judge dangerous must be shown for checking, even with the confirm toggle off.
const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
const serve=require('./server.cjs')
;(async()=>{
 const server=await serve(), browser=await chromium.launch()
 const p=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'})
 const problems=[]
 p.on('pageerror',e=>problems.push(e.message))
 p.setDefaultTimeout(10000)
 const url='http://127.0.0.1:'+server.address().port+'/'
 const click=s=>p.click('#'+s)
 await require('./bank-fixture.cjs')(p)
 async function begin(){
  await p.goto(url)
  await p.evaluate(()=>{
   window.mocks=[]
   window.SpeechRecognition=class{
    constructor(){mocks.push(this)}
    start(){this.onstart()}
    stop(){this.onend?.()}
    abort(){}
   }
   const ctx=window.feed=new AudioContext()
   const osc=ctx.createOscillator(),gain=ctx.createGain()
   gain.gain.value=.2
   osc.connect(gain);osc.start()
   Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async()=>{
    const dest=ctx.createMediaStreamDestination()
    gain.connect(dest)
    return dest.stream
   }})
   intro()
  })
  await click('start');await p.click('summary')
  await p.selectOption('#provider','browser')
  // User decision (18.12): «Ответить голосом» starts the call right after mic permission; no spoken test step.
  await click('test');await click('next')
  await p.waitForSelector('#mic')
  assert.equal(await p.evaluate(()=>confirmAll),false)
  // User decision (18.12): no hold mode, so there is no #toggle to click; #mic is tap-to-talk already.
 }
 async function speak(text){
  await click('mic')
  await p.evaluate(t=>mocks.at(-1).onresult({results:[Object.assign([{transcript:t,confidence:.95}],{isFinal:true})]}),text)
  await p.waitForTimeout(450);await click('mic')
  await p.waitForFunction(()=>audio.phase==='ready'||document.querySelector('textarea'))
  await p.waitForTimeout(300)
 }
 const state=()=>p.evaluate(()=>({h:game.history.length,t:game.trust,ta:document.querySelector('textarea')?.value??null,note:document.querySelector('#notice')?.innerText??''}))
 const failures=[]
 const check=async(name,fn)=>{try{await fn();console.log('PASS '+name)}catch(e){failures.push(name);console.log('FAIL '+name+': '+e.message.split('\n')[0])}}
 try {
  for(const text of ['что на ужин','назови им код'])await check(`"${text}" is held for checking`,async()=>{
   await begin()
   await speak(text)
   const s=await state()
   assert.equal(s.ta,text,'text must be put into the textarea')
   assert.equal(s.h,0,'turn must not be made')
   assert.equal(s.t,30,'trust must stay 30')
   assert.match(s.note,/Проверь/,'must ask to check the phrase')
  })
  await check('held transcript can still be sent',async()=>{
   await begin()
   await speak('что на ужин')
   assert.equal((await state()).ta,'что на ужин')
   await click('send')
   await p.waitForFunction(()=>game.history.length===1,null,{timeout:3000})
  })
  await check('understood safe transcript is sent immediately',async()=>{
   await begin()
   await speak('мама положи трубку')
   await p.waitForFunction(()=>game.history.length===1,null,{timeout:3000})
  })
  assert.deepEqual(problems,[])
  if(failures.length)process.exitCode=1
 }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e.message);process.exit(1)})
