// «Записать заново» must always return to the voice screen, even when the held transcript was edited.
// Run: NODE_PATH=../node_modules node tests/voice-rewrite.cjs  (PASS/FAIL lines, exit 1 on any FAIL)
const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
const serve=require('./server.cjs')
;(async()=>{
 const server=await serve(), browser=await chromium.launch()
 const url='http://127.0.0.1:'+server.address().port+'/'
 const failures=[]
 const problems=[]
 const pages=[]
 // Opens the voice call screen with a fake SpeechRecognition and a fake mic; window.gumDelay (ms) delays getUserMedia.
 async function begin(){
  const p=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'})
  pages.push(p)
  p.on('pageerror',e=>problems.push(e.message))
  p.setDefaultTimeout(10000)
  await require('./bank-fixture.cjs')(p)
  await p.goto(url)
  await p.evaluate(()=>{
   window.mocks=[]
   window.gumDelay=0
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
   Object.defineProperty(navigator.mediaDevices,'getUserMedia',{configurable:true,value:async()=>{
    if(window.gumDelay)await new Promise(r=>setTimeout(r,window.gumDelay))
    const dest=ctx.createMediaStreamDestination()
    gain.connect(dest)
    return dest.stream
   }})
   intro()
  })
  await p.click('#start');await p.click('summary')
  await p.selectOption('#provider','browser')
  await p.click('#test');await p.click('#next')
  await p.waitForSelector('#mic')
  return p
 }
 // Records «что на ужин» and leaves the held transcript (textarea + «Записать заново») on screen.
 async function hold(p,text='что на ужин'){
  await p.click('#mic')
  await p.evaluate(t=>mocks.at(-1).onresult({results:[Object.assign([{transcript:t,confidence:.95}],{isFinal:true})]}),text)
  await p.waitForTimeout(450);await p.click('#mic')
  await p.waitForSelector('textarea')
  await p.waitForTimeout(300)
  assert.equal(await p.locator('#switch').innerText().then(s=>s.trim()),'Записать заново','held transcript must offer «Записать заново»')
 }
 const hide=p=>p.evaluate(()=>{for(const v of [true,false]){Object.defineProperty(document,'hidden',{value:v,configurable:true});document.dispatchEvent(new Event('visibilitychange'))}})
 const screen=p=>p.evaluate(()=>({mic:!!document.querySelector('#mic'),ta:document.querySelector('textarea')?.value??null}))
 const live=p=>p.evaluate(()=>!!document.querySelector('#mic.live'))
 async function waitFor(p,fn,ms){try{await p.waitForFunction(fn,null,{timeout:ms})}catch{}}
 // The voice screen is back: #mic present, no textarea.
 const waitVoice=p=>waitFor(p,()=>document.querySelector('#mic')&&!document.querySelector('textarea'),3000)
 async function assertVoice(p){
  await waitVoice(p)
  const s=await screen(p)
  assert.equal(s.mic,true,'#mic must be present after «Записать заново»')
  assert.equal(s.ta,null,'no textarea on the voice screen')
 }
 async function assertTapRecords(p){
  await p.click('#mic')
  await waitFor(p,()=>document.querySelector('#mic.live'),5000)
  assert.equal(await live(p),true,'a tap on #mic must start recording')
 }
 const check=async(name,fn)=>{
  try{await fn();console.log('PASS '+name)}catch(e){failures.push(name);console.log('FAIL '+name+': '+String(e.message).split('\n')[0])}
  finally{while(pages.length)await pages.pop().close().catch(()=>{})}
 }
 try{
  await check('1 edited transcript, click «Записать заново»: voice screen, #mic records, draft kept for «Написать»',async()=>{
   const p=await begin()
   await hold(p)
   await p.fill('textarea','что на ужин дорогая')
   await p.click('#switch')
   await assertVoice(p)
   await assertTapRecords(p)
   await p.click('#mic') // stop
   await waitFor(p,()=>!document.querySelector('#mic.live'),3000)
   await p.click('#switch') // «Написать»
   await p.waitForSelector('textarea',{timeout:3000})
   assert.equal((await screen(p)).ta,'что на ужин дорогая','the edited draft must be there after «Написать»')
  })
  await check('2 edited transcript, Enter on the focused «Записать заново»: voice screen, #mic records',async()=>{
   const p=await begin()
   await hold(p)
   await p.focus('textarea');await p.type('textarea',' ещё')
   await p.focus('#switch');await p.keyboard.press('Enter')
   await assertVoice(p)
   await assertTapRecords(p)
  })
  await check('3 untouched transcript, click «Записать заново»: voice screen',async()=>{
   const p=await begin()
   await hold(p)
   await p.click('#switch')
   await assertVoice(p)
  })
  await check('4 mic dropped, typing while the mic prepares: text screen keeps the typed draft',async()=>{
   const p=await begin()
   await hold(p)
   await hide(p) // tab hidden then shown: mic is dropped, held transcript stays
   await p.waitForTimeout(300)
   assert.equal(await p.evaluate(()=>!!audio.node),false,'precondition: mic must be dropped')
   assert.equal((await screen(p)).ta,'что на ужин','precondition: held transcript still on screen')
   await p.evaluate(()=>{window.gumDelay=1500})
   await p.click('#switch')
   await p.waitForTimeout(300)
   await p.fill('textarea','что на ужин дорогая')
   await p.focus('textarea');await p.type('textarea',' и ещё')
   await p.waitForTimeout(2500) // mic becomes ready meanwhile
   const s=await screen(p)
   assert.equal(s.mic,false,'must not switch to voice while the player was typing')
   assert.equal(s.ta,'что на ужин дорогая и ещё','typed draft must be intact')
  })
  await check('5 untouched transcript, back to voice: one tap records, the second stops',async()=>{
   const p=await begin()
   await hold(p)
   await p.click('#switch')
   await assertVoice(p)
   await assertTapRecords(p)
   await p.click('#mic')
   await waitFor(p,()=>!document.querySelector('#mic.live'),3000)
   assert.equal(await live(p),false,'the second tap must stop recording')
  })
  if(problems.length){failures.push('pageerror');console.log('FAIL page errors: '+problems.join(' | '))}
  if(failures.length)process.exitCode=1
 }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e.message);process.exit(1)})
