// Acceptance test: browser speech recognition is the default where it exists; otherwise the Vosk model
// starts downloading in the background once the voice choice screen opens.
// Run: NODE_PATH=../node_modules node tests/voice-provider.cjs  (PASS/FAIL lines, exit 1 on any FAIL)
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
const withoutBrowserApi=()=>{
  try{delete window.SpeechRecognition}catch{}
  try{delete window.webkitSpeechRecognition}catch{}
  Object.defineProperty(window,'SpeechRecognition',{value:undefined,configurable:true,writable:true})
  Object.defineProperty(window,'webkitSpeechRecognition',{value:undefined,configurable:true,writable:true})
}
const MODEL=/ru-0\.22\.tar\.gz/
const shown=async(p,s)=>await p.locator(s).count()>0&&await p.locator(s).first().isVisible()
const started=async(p,ms)=>{
  try{await p.waitForFunction(()=>!document.querySelector('#test')&&!!document.querySelector('#next, #mic, .caption'),null,{timeout:ms});return true}catch{return false}
}
const voiceFlag=p=>p.evaluate(()=>typeof voice!=='undefined'?voice:window.voice)
;(async()=>{
  const server=await serve(), browser=await chromium.launch({args:['--use-fake-ui-for-media-stream']})
  const url='http://127.0.0.1:'+server.address().port+'/'
  // Counts model requests; the model response is delayed so "still loading" is observable.
  const open=async(query,init,delay=0)=>{
    const p=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'})
    p.setDefaultTimeout(8000)
    p.models=[]
    await p.route(MODEL,async r=>{p.models.push(Date.now());if(delay)await new Promise(s=>setTimeout(s,delay));await r.continue()})
    await require('./bank-fixture.cjs')(p)
    if(init)await p.addInitScript(init)
    await p.addInitScript(fakeMic)
    await p.goto(url+query)
    return p
  }
  try {
    await check('1 browser API present: #provider=browser, no model request, call starts <=5s with voice=true',async()=>{
      const p=await open('?audio=1',withBrowserApi)
      await p.click('#start')
      await p.waitForSelector('#test')
      const prov=await p.inputValue('#provider')
      await p.waitForTimeout(1500)
      const onChoice=p.models.length
      await p.click('#test')
      const ok1=await started(p,5000)
      const v=await voiceFlag(p)
      const after=p.models.length
      await p.close()
      return {ok:prov==='browser'&&onChoice===0&&after===0&&ok1&&v===true,detail:JSON.stringify({prov,onChoice,after,started:ok1,voice:v})}
    })

    await check('2 browser API absent: #provider=vosk, model request starts on choice screen before #test click',async()=>{
      const p=await open('?audio=1',withoutBrowserApi,1500)
      await p.click('#start')
      await p.waitForSelector('#test')
      const prov=await p.inputValue('#provider')
      const t0=Date.now()
      while(!p.models.length&&Date.now()-t0<4000)await p.waitForTimeout(100)
      const onChoice=await shown(p,'#test')
      const n=p.models.length
      await p.close()
      return {ok:prov==='vosk'&&n>=1&&onChoice,detail:JSON.stringify({prov,requests:n,stillOnChoice:onChoice})}
    })

    await check('3 no second download: click #test while model loads -> exactly one model request, voice=true',async()=>{
      const p=await open('?audio=1',withoutBrowserApi,2500)
      await p.click('#start')
      await p.waitForSelector('#test')
      const t0=Date.now()
      while(!p.models.length&&Date.now()-t0<4000)await p.waitForTimeout(100)
      const before=p.models.length
      await p.click('#test')
      const ok1=await started(p,30000)
      const v=await voiceFlag(p)
      const n=p.models.length
      await p.close()
      return {ok:before===1&&n===1&&ok1&&v===true,detail:JSON.stringify({beforeClick:before,total:n,started:ok1,voice:v})}
    })

    await check('4 browser API absent: #type starts a text call at once while model loads',async()=>{
      const p=await open('',withoutBrowserApi,3000)
      await p.click('#start')
      await p.waitForSelector('#type')
      await p.click('#type')
      const ok1=await started(p,2000)
      const v=await voiceFlag(p)
      await p.close()
      return {ok:ok1&&!v,detail:JSON.stringify({textCall:ok1,voice:v})}
    })

    await check('5 ?lang=ky: no model request, no #test',async()=>{
      const p=await open('?lang=ky',withoutBrowserApi)
      await p.click('#start')
      await p.waitForSelector('#type')
      await p.waitForTimeout(1500)
      const n=p.models.length,t=await p.locator('#test').count()
      await p.close()
      return {ok:n===0&&t===0,detail:JSON.stringify({requests:n,test:t})}
    })
  } finally { await browser.close(); server.close() }
  console.log(fails?fails+' FAILED':'ALL PASS')
  process.exit(fails?1:0)
})()
