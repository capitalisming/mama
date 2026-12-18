// Acceptance test: one-tap "Ответить голосом", header help button, no preflight copy.
// Run: NODE_PATH=../node_modules node tests/voice-start.cjs  (PASS/FAIL lines, exit 1 on any FAIL)
const {chromium}=require('playwright-core')
const serve=require('./server.cjs')
let fails=0
const report=(ok,name,detail='')=>{if(!ok)fails++;console.log((ok?'PASS ':'FAIL ')+name+(detail?' :: '+String(detail).slice(0,300):''))}
async function check(name,fn){
  try{const r=await fn();report(r===undefined||r===true||r&&r.ok!==false,name,r&&r.detail||'')}
  catch(e){report(false,name,'threw '+String(e.message).split('\n')[0])}
}
// Visible text of the whole page, including title/aria-label attributes.
const visible=()=>{
  const out=[document.body.innerText]
  for(const el of document.querySelectorAll('[title],[aria-label]')){
    if(el.checkVisibility&&!el.checkVisibility({checkVisibilityCSS:true}))continue
    out.push(el.getAttribute('title')||'',el.getAttribute('aria-label')||'')
  }
  return out.join('\n')
}
const BANNED=['Сначала проверим микрофон','52 МБ','Речь останется на устройстве','Не называй реальные коды']
const fakeMic=()=>{
  const ctx=window.feed=new AudioContext()
  window.streams=[]
  Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async()=>{
    const dest=window.dest=ctx.createMediaStreamDestination()
    streams.push(dest.stream)
    return dest.stream
  },configurable:true})
}
const shown=async(p,s)=>await p.locator(s).count()>0&&await p.locator(s).first().isVisible()
;(async()=>{
  const server=await serve(), browser=await chromium.launch({args:['--use-fake-ui-for-media-stream']})
  const url='http://127.0.0.1:'+server.address().port+'/'
  const open=async(query,w=390)=>{
    const p=await browser.newPage({viewport:{width:w,height:844},reducedMotion:'reduce'})
    p.setDefaultTimeout(8000)
    await require('./bank-fixture.cjs')(p)
    await p.goto(url+query)
    return p
  }
  try {
    // User decision (reversed): «Ладно верни как играть, а то по началу инутивно не понятно будет.
    // Все хочу сделать минимализм» -> exactly one #help button in the header, opening a "Как играть" dialog.
    for(const w of [390,1280])await check('1 header has one #help "Как играть" button that opens and closes a help dialog '+w,async()=>{
      const p=await open('',w)
      const n=await p.locator('#help').count()
      const inHeader=await p.locator('header #help').count()
      const label=n?await p.locator('#help').first().getAttribute('aria-label'):''
      const vis=await shown(p,'#help')
      await p.click('#help')
      const dlg=p.locator('dialog[open]')
      await dlg.waitFor({state:'visible'})
      const title=await dlg.locator('h2').first().innerText()
      const body=await dlg.innerText()
      await p.click('dialog[open] #close')
      const closed=await p.locator('dialog[open]').count()===0
      await p.close()
      return {ok:n===1&&inHeader===1&&vis&&label==='Как играть'&&/Как играть/i.test(title)&&body.length>title.length+20&&closed,
        detail:'#help='+n+' inHeader='+inHeader+' visible='+vis+' label="'+label+'" title="'+title+'" closed='+closed}
    })

    await check('2 choice screen: #test "Ответить голосом", #type visible, no preflight copy',async()=>{
      const p=await open('')
      await p.click('#start')
      await p.waitForSelector('#type')
      const t=await shown(p,'#test')?await p.innerText('#test'):''
      const text=await p.evaluate(visible)
      const found=BANNED.filter(s=>text.includes(s))
      const ok=/Ответить голосом/.test(t)&&await shown(p,'#type')&&!found.length
      await p.close()
      return {ok,detail:'test="'+t+'" banned found='+JSON.stringify(found)}
    })

    await check('3+4 setup: one click on #test starts the call; status and disabled while preparing',async()=>{
      const p=await open('?audio=1')
      await p.evaluate(fakeMic)
      await p.click('#start')
      await p.click('#test')
      // Sample right after the click: user must see a status and the button must be locked.
      const early=await p.evaluate(()=>({
        check:document.querySelector('#check')?.textContent.trim()||'',
        disabled:document.querySelector('#test')?.disabled,
        checkShown:!!document.querySelector('#check')&&document.querySelector('#check').checkVisibility({checkVisibilityCSS:true})
      }))
      let started=true
      try{await p.waitForFunction(()=>!document.querySelector('#test')&&!!document.querySelector('#next, #mic, .caption'),null,{timeout:20000})}
      catch{started=false}
      const state=await p.evaluate(()=>({voice:typeof voice!=='undefined'?voice:window.voice,
        label:document.querySelector('#test')?.textContent||'',text:document.body.innerText}))
      await p.close()
      report(started&&state.voice===true,'3 call started with voice=true within 20s, no test phrase',JSON.stringify({started,voice:state.voice}))
      report(started&&!/Начать звонок/.test(state.label)&&!/Скажи для проверки/.test(state.text),'3b no "Начать звонок" on #test, no "Скажи для проверки"',state.label)
      report(early.check.length>0&&early.checkShown,'4a visible non-empty status while preparing',JSON.stringify(early))
      report(early.disabled===true,'4b #test disabled while preparing (no double start)',JSON.stringify(early))
    })

    await check('5 ?fault=mic: permission error, still on choice screen, #type works',async()=>{
      const p=await open('?fault=mic')
      await p.click('#start')
      await p.click('#test')
      await p.waitForTimeout(1500)
      const msg=await p.locator('#check').count()?await p.innerText('#check'):''
      const onChoice=await shown(p,'#test')&&await shown(p,'#type')
      const callStarted=await p.locator('#next, #mic, textarea').count()>0
      const enabled=await p.evaluate(()=>!document.querySelector('#test')?.disabled)
      let typed=false
      try{await p.click('#type');await p.click('#next');await p.waitForSelector('textarea');typed=true}catch{}
      await p.close()
      return {ok:/Разреши|микрофон/i.test(msg)&&onChoice&&!callStarted&&typed,detail:JSON.stringify({msg,onChoice,callStarted,enabled,typed})}
    })

    await check('6 Kyrgyz unchanged: no #test/#mic',async()=>{
      const p=await open('?lang=ky')
      await p.click('#start')
      await p.waitForSelector('#type')
      const n=await p.locator('#test, #mic').count()
      const help=await p.locator('#help').count()
      await p.close()
      return {ok:n===0,detail:'#test/#mic='+n+' (#help='+help+')'}
    })
  } finally { await browser.close(); server.close() }
  console.log(fails?fails+' FAILED':'ALL PASS')
  process.exit(fails?1:0)
})()
