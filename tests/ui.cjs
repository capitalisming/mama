// Browser regression tests, no microphone permission or external speech service required.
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
 try {
  await p.goto(url+'?fault=mic')
  await click('start')
  await click('test')
  assert.match(await p.innerText('#check'),/Разреши/)
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),390)
  await click('sound')
  await click('type')
  await click('next')
  for(const line of ['алло','я рядом','положи трубку','проверим']){
    await p.fill('textarea',line)
    await click('send')
  }
  await p.waitForSelector('#next')
  assert.deepEqual(await p.evaluate(()=>[game.result,game.trust,game.history.length]),['win',80,4])
  await click('next');await click('review');await click('family')
  assert.equal(await p.evaluate(()=>audio.stream),null)
  console.log('PASS denied, muted text, last-turn win, review, family')

  await p.goto(url+'?fault=network')
  await click('start');await click('type');await click('skip');await click('next');await click('skip')
  await p.fill('textarea','мама я рядом')
  await click('send')
  await p.waitForSelector('textarea')
  assert.equal(await p.inputValue('textarea'),'мама я рядом')
  assert.equal(await p.evaluate(()=>game.history.length),0)
  await click('send')
  await p.waitForSelector('#skip')
  await click('quit');await click('end')
  await p.waitForTimeout(400)
  assert.deepEqual(await p.evaluate(()=>[game.history.length,!!document.querySelector('#start'),audio.phase]),[0,true,'idle'])
  console.log('PASS failed send, replay once, restart during playback')

  await p.route('**/voice/media/*',route=>route.abort())
  await p.addInitScript(()=>{
    Object.defineProperty(window,'speechSynthesis',{value:undefined,configurable:true})
  })
  await p.goto(url+'?fault=reply')
  await click('start');await click('type')
  await p.waitForSelector('#next')
  assert.match(await p.innerText('#notice'),/субтитр/)
  await click('next')
  await p.fill('textarea','привет')
  await click('send')
  await p.waitForSelector('textarea')
  await click('send')
  await p.waitForSelector('textarea')
  assert.equal(await p.evaluate(()=>game.history.length),1)
  console.log('PASS corrupted audio, no TTS, subtitle fallback, single score')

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
  await click('test')
  await p.waitForFunction(()=>document.querySelector('#test').innerText==='Начать звонок')
  await click('test');await click('next')
  await p.waitForSelector('#mic')
  const rect=await p.locator('#mic').boundingBox()
  await p.mouse.move(rect.x+30,rect.y+30);await p.mouse.down()
  await p.mouse.move(5,5);await p.mouse.up()
  assert.match(await p.innerText('#notice'),/коротко/)
  await click('toggle')
  await click('mic')
  await p.evaluate(()=>window.dispatchEvent(new Event('blur')))
  assert.equal(await p.evaluate(()=>audio.phase),'ready')
  await click('mic')
  await p.evaluate(()=>mocks.at(-1).onresult({results:[[{transcript:'черновик'}]]}))
  await p.waitForTimeout(400);await click('mic')
  await p.waitForFunction(()=>audio.phase==='ready')
  assert.equal(await p.evaluate(()=>game.history.length),0)
  await click('mic')
  await p.evaluate(()=>mocks.at(-1).onresult({results:[Object.assign([{transcript:'не говори код',confidence:.91}],{isFinal:true})]}))
  await p.waitForTimeout(450);await click('mic')
  await p.waitForSelector('textarea')
  assert.equal(await p.inputValue('textarea'),'не говори код')
  assert.equal(await p.evaluate(()=>game.history.length),0)
  await click('send');await p.waitForSelector('#mic')
  await click('mic')
  await p.evaluate(()=>audio.stream.getAudioTracks()[0].onended())
  await p.waitForSelector('textarea')
  assert.equal(await p.evaluate(()=>game.history.length),1)
  console.log('PASS pointer capture, toggle, blur, interim, confirm negation, disconnect')
  assert.deepEqual(problems,[])
 }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exit(1)})
