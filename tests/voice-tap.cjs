// Acceptance test: tap-to-talk only (no hold mode), round mic button, voice is never silently dropped to text.
// Run: NODE_PATH=../node_modules node tests/voice-tap.cjs  (PASS/FAIL lines, exit 1 on any FAIL)
const {chromium}=require('playwright-core')
const serve=require('./server.cjs')
let fails=0
const report=(ok,name,detail='')=>{if(!ok)fails++;console.log((ok?'PASS ':'FAIL ')+name+(detail?' :: '+String(detail).slice(0,300):''))}
const pages=[]
async function check(name,fn){
  try{const r=await fn();report(r===undefined||r===true||r&&r.ok!==false,name,r&&r.detail||'')}
  catch(e){report(false,name,'threw '+String(e.message).split('\n')[0])}
  finally{while(pages.length)await pages.pop().close().catch(()=>{})}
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
const brokenApi=()=>{
  class FakeRec{
    constructor(){this.lang='';this.continuous=false;this.interimResults=false}
    start(){setTimeout(()=>{this.onerror?.({error:'network'});this.onend?.({})},0)}
    stop(){setTimeout(()=>{this.onend?.({})},0)}
    abort(){}
  }
  window.SpeechRecognition=FakeRec;window.webkitSpeechRecognition=FakeRec
}
const MODEL=/ru-0\.22\.tar\.gz/
;(async()=>{
  const server=await serve(), launch=()=>chromium.launch({args:['--use-fake-ui-for-media-stream']})
  let browser=await launch()
  const url='http://127.0.0.1:'+server.address().port+'/'
  // Opens the voice call screen (#mic present).
  const open=async({w=390,h=844,scheme='dark',init=withBrowserApi,abortModel=false}={})=>{
    if(!browser.isConnected())browser=await launch()   // a crashed page must not fail the checks after it
    const p=await browser.newPage({viewport:{width:w,height:h},colorScheme:scheme,reducedMotion:'reduce'})
    pages.push(p)
    p.setDefaultTimeout(10000)
    if(abortModel)await p.route(MODEL,r=>r.abort().catch(()=>{}))
    await require('./bank-fixture.cjs')(p)
    await p.addInitScript(fakeMic)
    if(init)await p.addInitScript(init)
    await p.goto(url+'?audio=1')
    await p.click('#start');await p.click('#test')
    await p.waitForSelector('#skip,#next,#mic',{timeout:20000});await p.waitForTimeout(900)
    if(await p.locator('#skip').count())await p.click('#skip')
    await p.waitForSelector('#next,#mic',{timeout:20000})
    if(await p.locator('#next').count())await p.click('#next')
    await p.waitForSelector('#mic',{timeout:20000})
    return p
  }
  const live=p=>p.evaluate(()=>!!document.querySelector('#mic.live'))
  const waitLive=async(p,want,ms=8000)=>{
    const t0=Date.now()
    while(Date.now()-t0<ms){if(await live(p).catch(()=>false)===want)return true;await p.waitForTimeout(100)}
    return false
  }
  const label=p=>p.evaluate(()=>(document.querySelector('#status')?.textContent||'')+' | '+(document.querySelector('#mic')?.getAttribute('aria-label')||''))
  const stillVoice=async p=>({mic:await p.locator('#mic').count(),ta:await p.locator('textarea').count(),note:((await p.locator('#notice').textContent().catch(()=>''))||'').trim()})
  try {
    // 1. Round button.
    for(const scheme of ['dark','light'])for(const [w,h] of [[320,640],[390,844],[768,1024],[905,1020],[1280,800]])
      await check('1 #mic is a circle '+w+' '+scheme,async()=>{
        const p=await open({w,h,scheme})
        const r=await p.evaluate(()=>{const b=document.querySelector('#mic').getBoundingClientRect();return {w:b.width,h:b.height}})
        await p.close()
        return {ok:Math.abs(r.w-r.h)<=1&&r.w>=56&&r.w<=120,detail:JSON.stringify(r)}
      })

    // 2. Tap only.
    await check('2a no #toggle and no hold/no-hold wording on the call screen; idle label says Нажми, not Зажми',async()=>{
      const p=await open()
      const toggle=await p.locator('#toggle').count()
      const text=await p.evaluate(()=>document.body.innerText+'\n'+[...document.querySelectorAll('[aria-label],[title]')].map(e=>(e.getAttribute('aria-label')||'')+(e.title||'')).join('\n'))
      const lab=await label(p)
      await p.close()
      return {ok:toggle===0&&!/Удерживать|Без удержания/.test(text)&&/Нажми/.test(lab)&&!/Зажми/.test(lab),detail:JSON.stringify({toggle,lab,hold:/Удерживать|Без удержания/.test(text)})}
    })
    await check('2b one click starts recording, stays live after release, label says tap to finish; second click stops',async()=>{
      const p=await open()
      await p.click('#mic')
      const on=await waitLive(p,true)
      await p.waitForTimeout(700)
      const still=await live(p)
      const lab=await label(p)
      await p.click('#mic')
      const off=await waitLive(p,false)
      await p.close()
      return {ok:on&&still&&/Нажми/.test(lab)&&!/Зажми|отпусти/i.test(lab)&&off,detail:JSON.stringify({on,still,lab,off})}
    })
    for(const key of [' ','Enter'])await check('2c keyboard '+JSON.stringify(key)+' on focused #mic toggles recording',async()=>{
      const p=await open()
      await p.focus('#mic')
      await p.keyboard.press(key)
      const on=await waitLive(p,true)
      await p.waitForTimeout(700)
      const still=await live(p)
      await p.keyboard.press(key)
      const off=await waitLive(p,false)
      await p.close()
      return {ok:on&&still&&off,detail:JSON.stringify({on,still,off})}
    })

    // 3. Voice is not dropped to text automatically.
    await check('3a tab hidden then shown: still voice, #mic works again',async()=>{
      const p=await open()
      await p.evaluate(()=>{
        for(const v of [true,false]){Object.defineProperty(document,'hidden',{value:v,configurable:true});document.dispatchEvent(new Event('visibilitychange'))}
      })
      await p.waitForTimeout(600)
      const s=await stillVoice(p)
      await p.click('#mic').catch(()=>{})
      const on=await waitLive(p,true,10000)
      await p.close()
      return {ok:s.mic>0&&s.ta===0&&on,detail:JSON.stringify({...s,recording:on})}
    })
    await check('3b microphone disconnected: still voice, note shown, #mic records again',async()=>{
      const p=await open()
      await p.evaluate(()=>{audio.dropMic();audio.emit('microphone:disconnected')})
      await p.waitForTimeout(600)
      const s=await stillVoice(p)
      await p.click('#mic').catch(()=>{})
      const on=await waitLive(p,true,10000)
      await p.close()
      return {ok:s.mic>0&&s.ta===0&&s.note.length>0&&on,detail:JSON.stringify({...s,recording:on})}
    })
    await check('3c broken browser recognition + local model load fails: still voice, note shown',async()=>{
      const p=await open({init:brokenApi,abortModel:true})
      const b=await p.locator('#mic').boundingBox()
      await p.mouse.move(b.x+b.width/2,b.y+b.height/2);await p.mouse.down()
      await p.waitForTimeout(1500);await p.mouse.up()   // long press: works for tap and hold alike
      await p.waitForTimeout(4000)
      const s=await stillVoice(p)
      await p.close()
      return {ok:s.mic>0&&s.ta===0&&s.note.length>0,detail:JSON.stringify(s)}
    })

    // 4. Text on purpose.
    await check('4 «Написать» (#switch) still switches to text on purpose',async()=>{
      const p=await open()
      await p.click('#switch')
      await p.waitForSelector('textarea')
      const mic=await p.locator('#mic').count()
      await p.close()
      return {ok:mic===0,detail:'#mic='+mic}
    })
  } finally { await browser.close(); server.close() }
  console.log(fails?fails+' FAILED':'ALL PASS')
  process.exit(fails?1:0)
})()
