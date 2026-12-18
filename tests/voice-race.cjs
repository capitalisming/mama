// Acceptance test: voice race conditions. (1) settings/visibility change while vosk.js is still loading must not
// start a second model load, (2) the in-call fallback keeps typing available, (3) a failed fallback never drops the player to text by itself.
// Run: NODE_PATH=../node_modules node tests/voice-race.cjs  (PASS/FAIL lines, exit 1 on any FAIL)
const {chromium}=require('playwright-core')
const serve=require('./server.cjs')
let fails=0
const report=(ok,name,detail='')=>{if(!ok)fails++;console.log((ok?'PASS ':'FAIL ')+name+(detail?' :: '+String(detail).slice(0,400):''))}
async function check(name,fn){
  try{const r=await fn();report(r===undefined||r===true||r&&r.ok!==false,name,r&&r.detail||'')}
  catch(e){report(false,name,'threw '+String(e.message).split('\n')[0])}
}
const fakeMic=()=>{
  const ctx=window.feed=new AudioContext()
  Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async()=>ctx.createMediaStreamDestination().stream,configurable:true})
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
const withoutBrowserApi=()=>{
  for(const k of ['SpeechRecognition','webkitSpeechRecognition'])Object.defineProperty(window,k,{value:undefined,configurable:true,writable:true})
}
const MODEL=/ru-0\.22\.tar\.gz/
;(async()=>{
  const server=await serve(), browser=await chromium.launch({args:['--use-fake-ui-for-media-stream']})
  const url='http://127.0.0.1:'+server.address().port+'/'
  const open=async(init,{voskDelay=0,modelDelay=0,abortModel=false}={})=>{
    const p=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'})
    p.setDefaultTimeout(8000)
    p.models=[]
    if(voskDelay)await p.route(/vosk\.js/,async r=>{await new Promise(s=>setTimeout(s,voskDelay));await r.continue().catch(()=>{})})
    await p.route(MODEL,async r=>{
      p.models.push(Date.now())
      if(abortModel)return r.abort().catch(()=>{})
      if(modelDelay)await new Promise(s=>setTimeout(s,modelDelay))
      await r.continue().catch(()=>{})
    })
    await require('./bank-fixture.cjs')(p)
    await p.addInitScript(init)
    await p.addInitScript(fakeMic)
    await p.goto(url+'?audio=1')
    return p
  }
  const local=p=>p.evaluate(()=>({loading:!!audio.local.loading,model:!!audio.local.model,ready:!!audio.local.model?.ready}))
  // User decision (18.12): tap-to-talk only. A tap starts recording; the caller taps again to stop.
  const tapMic=async(p,ms)=>{
    await p.click('#mic')
    await p.waitForTimeout(ms)
  }
  // From the choice screen into the first voice turn.
  const intoCall=async p=>{
    await p.click('#test')
    await p.waitForSelector('#skip,#mic');await p.waitForTimeout(900)
    if(await p.locator('#skip').count())await p.click('#skip')
    await p.waitForSelector('#next,#mic')
    if(await p.locator('#next').count())await p.click('#next')
    await p.waitForSelector('#mic',{timeout:20000})
  }
  // Broken browser API: first mic press fails and triggers the in-call fallback.
  const failFirstPress=async p=>{
    await p.click('#start');await p.waitForSelector('#test')
    await intoCall(p)
    await tapMic(p,600)   // the broken API errors right after the tap, so no second tap is needed
  }
  const race=(name,act)=>check('1 '+name+' while vosk.js loads: one model request, loading cleared, model survives, voice call works',async()=>{
    const p=await open(withoutBrowserApi,{voskDelay:1500})
    await p.click('#start');await p.waitForSelector('#test')
    await p.waitForTimeout(300)
    await p.evaluate(act)
    await p.waitForTimeout(15000)
    const s15=await local(p),n15=p.models.length
    await p.waitForTimeout(50000)
    const s65=await local(p),n65=p.models.length
    let live=false,started=false
    try{
      await intoCall(p);started=true
      await tapMic(p,700)
      live=await p.locator('#mic.live').count()>0
      await p.click('#mic')
    }catch{}
    await p.close()
    return {ok:n65===1&&s15.ready&&!s15.loading&&s65.ready&&!s65.loading&&started&&live,detail:JSON.stringify({requests15:n15,requests65:n65,at15:s15,at65:s65,callStarted:started,micLive:live})}
  })
  try {
    await Promise.all([
      race('#inputDevice change',()=>{const s=document.querySelector('#inputDevice');s.add(new Option('x','x'));s.value='x';s.dispatchEvent(new Event('change'))}),
      race('tab hidden then shown',()=>{Object.defineProperty(document,'hidden',{value:true,configurable:true});document.dispatchEvent(new Event('visibilitychange'));Object.defineProperty(document,'hidden',{value:false,configurable:true});document.dispatchEvent(new Event('visibilitychange'))}),
      check('2 in-call fallback while the model loads: #switch enabled and the note mentions writing',async()=>{
        const p=await open(brokenApi,{modelDelay:5000})
        await failFirstPress(p)
        let t0=Date.now()
        while(!p.models.length&&Date.now()-t0<5000)await p.waitForTimeout(100)
        await p.waitForTimeout(500)
        const sw=await p.locator('#switch').count()?await p.locator('#switch').isEnabled():null
        const note=((await p.locator('#notice').textContent().catch(()=>''))||'').trim()
        await p.close()
        return {ok:sw===true&&/пис|текст/i.test(note),detail:JSON.stringify({switchEnabled:sw,note})}
      }),
      // User decision (18.12): «если я не ответил голосом, не значит что надо в текстовый вариант перекидывать» —
      // a failed fallback model load keeps the player on #mic with a note; no automatic switch to text.
      check('3 fallback model load fails: player stays on #mic with a note, not switched to text',async()=>{
        const p=await open(brokenApi,{abortModel:true})
        await failFirstPress(p)
        await p.waitForTimeout(8000)
        const mic=await p.locator('#mic').count()
        const text=await p.locator('textarea').first().isVisible().catch(()=>false)
        const voice=await p.evaluate(()=>voice)
        const note=((await p.locator('#notice').textContent().catch(()=>''))||'').trim()
        await p.close()
        return {ok:mic===1&&!text&&voice===true&&note.length>0,detail:JSON.stringify({micButtons:mic,textareaVisible:text,voice,note})}
      })
    ])
  } finally { await browser.close(); server.close() }
  console.log(fails?fails+' FAILED':'ALL PASS')
  process.exit(fails?1:0)
})()
