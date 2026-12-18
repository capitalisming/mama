// Acceptance test: voice fallbacks. (1) the background model download survives settings/visibility changes,
// (2) a browser that exposes SpeechRecognition but fails switches to the local model and remembers it,
// (3) the help dialog does not claim local-only recognition.
// Run: NODE_PATH=../node_modules node tests/voice-fallback.cjs  (PASS/FAIL lines, exit 1 on any FAIL)
const {chromium}=require('playwright-core')
const serve=require('./server.cjs')
let fails=0
const report=(ok,name,detail='')=>{if(!ok)fails++;console.log((ok?'PASS ':'FAIL ')+name+(detail?' :: '+String(detail).slice(0,300):''))}
async function check(name,fn){
  try{const r=await fn();report(r===undefined||r===true||r&&r.ok!==false,name,r&&r.detail||'')}
  catch(e){report(false,name,'threw '+String(e.message).split('\n')[0])}
}
const fakeMic=()=>{
  const ctx=window.feed=new AudioContext()
  Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async()=>ctx.createMediaStreamDestination().stream,configurable:true})
}
const withBrowserApi=()=>{
  class FakeRec{
    constructor(){this.lang='';this.continuous=false;this.interimResults=false;this.maxAlternatives=1}
    start(){setTimeout(()=>{this.onaudiostart?.({});this.onstart?.({})},0)}
    stop(){setTimeout(()=>{this.onend?.({})},0)}
    abort(){setTimeout(()=>{this.onend?.({})},0)}
  }
  window.SpeechRecognition=FakeRec;window.webkitSpeechRecognition=FakeRec
}
// Brave/Opera: the constructor exists, but start() fails at once.
const brokenApi=err=>`()=>{
  class FakeRec{
    constructor(){this.lang='';this.continuous=false;this.interimResults=false}
    start(){setTimeout(()=>{this.onerror?.({error:'${err}'});this.onend?.({})},0)}
    stop(){setTimeout(()=>{this.onend?.({})},0)}
    abort(){}
  }
  window.SpeechRecognition=FakeRec;window.webkitSpeechRecognition=FakeRec
}`
const withoutBrowserApi=()=>{
  try{delete window.SpeechRecognition}catch{}
  try{delete window.webkitSpeechRecognition}catch{}
  Object.defineProperty(window,'SpeechRecognition',{value:undefined,configurable:true,writable:true})
  Object.defineProperty(window,'webkitSpeechRecognition',{value:undefined,configurable:true,writable:true})
}
const MODEL=/ru-0\.22\.tar\.gz/
;(async()=>{
  const server=await serve(), browser=await chromium.launch({args:['--use-fake-ui-for-media-stream']})
  const url='http://127.0.0.1:'+server.address().port+'/'
  const open=async(query,init,delay=0)=>{
    const p=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'})
    p.setDefaultTimeout(8000)
    p.models=[]
    await p.route(MODEL,async r=>{p.models.push(Date.now());if(delay)await new Promise(s=>setTimeout(s,delay));await r.continue().catch(()=>{})})
    await require('./bank-fixture.cjs')(p)
    if(init)await p.addInitScript(init)
    await p.addInitScript(fakeMic)
    await p.goto(url+query)
    return p
  }
  const choice=async(p)=>{await p.click('#start');await p.waitForSelector('#test')}
  const loading=p=>p.evaluate(()=>!!audio.local.loading)
  // Download is "in flight again" if a new request was made or the loader reports loading.
  const restarted=async(p,beforeCount)=>{
    const t0=Date.now()
    while(Date.now()-t0<3000){
      if(p.models.length>beforeCount||await loading(p))return true
      await p.waitForTimeout(100)
    }
    return false
  }
  const holdMic=async(p,ms)=>{
    const b=await p.locator('#mic').boundingBox()
    await p.mouse.move(b.x+b.width/2,b.y+b.height/2);await p.mouse.down()
    await p.waitForTimeout(ms);return b
  }
  try {
    for(const [name,act] of [
      ['1a #inputDevice change',()=>{const s=document.querySelector('#inputDevice');s.add(new Option('x','x'));s.value='x';s.dispatchEvent(new Event('change'))}],
      ['1b tab hidden then shown',()=>{Object.defineProperty(document,'hidden',{value:true,configurable:true});document.dispatchEvent(new Event('visibilitychange'));Object.defineProperty(document,'hidden',{value:false,configurable:true});document.dispatchEvent(new Event('visibilitychange'))}]
    ])await check(name+' on choice screen (no browser API): download is in flight again',async()=>{
      const p=await open('?audio=1',withoutBrowserApi,6000)
      await choice(p)
      await p.waitForTimeout(800)
      const first=p.models.length
      await p.evaluate(act)
      await p.waitForTimeout(300)
      const ok1=await restarted(p,first)
      const still=await p.locator('#test').count()
      await p.close()
      return {ok:first>=1&&ok1&&still>0,detail:JSON.stringify({firstRequests:first,restarted:ok1,onChoice:still})}
    })

    for(const err of ['network','service-not-allowed'])await check('2 broken browser API ('+err+'): first failed mic press switches to vosk, records, and is remembered',async()=>{
      const p=await open('?audio=1',eval(brokenApi(err)))
      await choice(p)
      const p0=await p.inputValue('#provider')
      await p.click('#test')
      await p.waitForSelector('#skip,#mic');await p.waitForTimeout(900)
      if(await p.locator('#skip').count())await p.click('#skip')
      await p.waitForSelector('#next,#mic')
      if(await p.locator('#next').count())await p.click('#next')
      await p.waitForSelector('#mic',{timeout:20000})
      const n0=p.models.length
      await holdMic(p,600);await p.mouse.up()
      let t0=Date.now()
      while(!p.models.length&&Date.now()-t0<5000)await p.waitForTimeout(100)
      const requested=p.models.length>n0
      const prov=await p.evaluate(()=>audio.provider)
      const note=((await p.locator('#notice').textContent().catch(()=>''))||'').trim()
      const inCall=await p.locator('#mic').count()
      // Wait for the model, then record with #mic without leaving the call.
      let live=false
      t0=Date.now()
      while(!live&&Date.now()-t0<60000){
        await p.waitForTimeout(500)
        if(!await p.locator('#mic').count())break
        await holdMic(p,700)
        live=await p.locator('#mic.live').count()>0
        await p.mouse.up();await p.waitForTimeout(300)
      }
      await p.evaluate(()=>home())
      await p.click('#start');await p.waitForSelector('#provider',{state:'attached'}).catch(()=>{})
      const remembered=await p.inputValue('#provider').catch(()=>'?')
      await p.close()
      return {ok:requested&&prov==='vosk'&&note.length>0&&inCall>0&&live&&remembered==='vosk',detail:JSON.stringify({initial:p0,requested,provider:prov,note,stayedInCall:inCall,recordedWithVosk:live,afterHome:remembered})}
    })

    await check('3 help dialog mentions the browser recognition, not Vosk only',async()=>{
      const p=await open('',withBrowserApi)
      await p.click('#help')
      await p.waitForSelector('dialog[open], #modal, [role=dialog]',{state:'attached'}).catch(()=>{})
      const text=await p.evaluate(()=>(document.querySelector('dialog[open]')||document.body).innerText)
      await p.close()
      const ok1=/браузер/i.test(text)&&!/Распознавание на устройстве · Vosk\./.test(text)
      return {ok:ok1,detail:JSON.stringify(text.slice(-160))}
    })
  } finally { await browser.close(); server.close() }
  console.log(fails?fails+' FAILED':'ALL PASS')
  process.exit(fails?1:0)
})()
