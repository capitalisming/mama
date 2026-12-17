// Acceptance tests for B2 (trust caption) and B4 (small screens, one speaker name, larger delta/reason).
// Run: node tests/today-ui.cjs   (prints PASS/FAIL lines, exit code 1 on any FAIL)
const {chromium}=require('playwright-core')
const serve=require('./server.cjs')
const CAPTION='Игровой показатель, не измерение психологии'
const WIDTHS=[320,360,375,390,412,768,1024,1280]
const THEMES=['light','dark']
// Thresholds. Measured on the unmodified page: delta 14-17px (<=410px: 14-18px), reason line 13-14px.
const MIN_DELTA_PX=20       // trust change (.delta) at 320 and 1280, normal mode
const MIN_REASON_PX=16      // reason/hint line under the meter at 320 and 1280, normal mode
const LINES=['дура','Прости, я надавил. Вижу, как ты испугалась','Код им не называй. Он нужен только тебе',
  'Я с тобой. Наберём банк по номеру в приложении. Мы ведь не знаем, кто звонит']
let fails=0
const report=(ok,name,detail='')=>{if(!ok)fails++;console.log((ok?'PASS ':'FAIL ')+name+(detail?' :: '+detail:''))}
async function check(name,fn){
  try{const r=await fn();report(!r||r.ok!==false,name,r&&r.detail||'')}
  catch(e){report(false,name,'threw '+String(e.message).split('\n')[0])}
}
// In-page helpers (serialised into the browser).
const visibleCount=([root,text])=>{
  const ok=el=>{
    const r=el.getBoundingClientRect(),s=getComputedStyle(el)
    return r.width>0&&r.height>0&&s.visibility!=='hidden'&&s.display!=='none'&&+s.opacity>0&&!el.closest('[hidden],[aria-hidden=true]')
  }
  return [...document.querySelector(root).querySelectorAll('*')].filter(el=>
    !el.children.length&&el.textContent.trim()===text&&ok(el)).length
}
const captionState=([scope,caption])=>{
  const host=document.querySelector(scope)
  if(!host)return {found:false,why:'no '+scope}
  const hits=[...host.querySelectorAll('*')].filter(el=>el.textContent.includes(caption)&&![...el.children].some(c=>c.textContent.includes(caption)))
  if(!hits.length)return {found:false,why:'caption not in '+scope}
  const el=hits[0],r=el.getBoundingClientRect(),s=getComputedStyle(el)
  let clipped=el.scrollWidth>el.clientWidth+1||el.scrollHeight>el.clientHeight+1
  for(let a=el;a&&a!==document.body;a=a.parentElement){
    const o=getComputedStyle(a)
    if(/hidden|clip/.test(o.overflowX+o.overflowY)&&(a.scrollWidth>a.clientWidth+1||a.scrollHeight>a.clientHeight+1))clipped=true
  }
  const hr=host.getBoundingClientRect()
  return {found:true,clipped,
    shown:r.width>0&&r.height>0&&s.display!=='none'&&s.visibility!=='hidden'&&+s.opacity>0,
    inViewportX:r.left>=-0.5&&r.right<=innerWidth+0.5,
    insideHost:r.left>=hr.left-1&&r.right<=hr.right+1,
    lines:Math.round(r.height/parseFloat(s.lineHeight==='normal'?parseFloat(s.fontSize)*1.2:s.lineHeight))}
}
const placeholderState=()=>{
  const t=document.querySelector('textarea'),text=t.placeholder
  const cs=getComputedStyle(t),probe=document.createElement('div')
  const padX=parseFloat(cs.paddingLeft)+parseFloat(cs.paddingRight),padY=parseFloat(cs.paddingTop)+parseFloat(cs.paddingBottom)
  probe.textContent=text
  probe.style.cssText='position:absolute;visibility:hidden;white-space:pre-wrap;overflow-wrap:break-word;box-sizing:content-box;'+
    'font:'+cs.font+';letter-spacing:'+cs.letterSpacing+';width:'+(t.clientWidth-padX)+'px'
  document.body.append(probe)
  const need=probe.getBoundingClientRect().height;probe.remove()
  const room=t.clientHeight-padY
  const lh=cs.lineHeight==='normal'?parseFloat(cs.fontSize)*1.2:parseFloat(cs.lineHeight)
  return {text,need:Math.round(need),room:Math.round(room),lines:Math.round(need/lh),selfClipped:t.scrollHeight>t.clientHeight+1}
}
const fontPx=sel=>{const e=document.querySelector(sel);return e?parseFloat(getComputedStyle(e).fontSize):null}
const noHScroll=()=>({sw:document.documentElement.scrollWidth,bw:document.body.scrollWidth,iw:innerWidth})

async function run(browser,url,{width,height=800,theme,stage}){
  const tag=`${width}px ${theme}${stage?' stage':''}`
  const ctx=await browser.newContext({viewport:{width,height},reducedMotion:'reduce'})
  const p=await ctx.newPage()
  p.setDefaultTimeout(10000)
  await p.addInitScript(t=>{try{localStorage.setItem('mama-theme',t)}catch{}},theme)
  await require('./bank-fixture.cjs')(p)
  const m={}
  try{
    await p.goto(url+(stage?'?stage=1':''))
    await p.click('#start')
    if(!stage)await p.click('#type')
    await p.waitForSelector('#next')
    m.theme=await p.evaluate(()=>document.documentElement.dataset.theme)
    // Scammer is speaking.
    m.caller={scammer:await p.evaluate(visibleCount,['.call','Мошенник']),
      mama:await p.evaluate(visibleCount,['.call','Мама']),hs:await p.evaluate(noHScroll)}
    await p.click('#next')
    for(let i=0;i<20&&!(await p.locator('textarea').count());i++){
      if(await p.locator('#switch').count())await p.click('#switch').catch(()=>{})
      await p.waitForTimeout(150)
    }
    await p.waitForSelector('textarea')
    m.first={mama:await p.evaluate(visibleCount,['.call','Мама']),hs:await p.evaluate(noHScroll),
      ph:await p.evaluate(placeholderState),cap:await p.evaluate(captionState,['.surface.meter',CAPTION])}
    for(let i=0;i<LINES.length;i++){
      await p.fill('textarea',LINES[i]);await p.click('#send')
      await p.waitForFunction(n=>game.history.length===n,i+1)
      if(i===0){
        await p.waitForSelector('.meter .delta');await p.waitForSelector('textarea')
        m.delta={delta:await p.evaluate(fontPx,'.meter .delta'),reason:await p.evaluate(fontPx,'.meter>small[role=status]'),
          reasonText:await p.evaluate(()=>document.querySelector('.meter>small[role=status]')?.textContent||null),
          hs:await p.evaluate(noHScroll),ph:await p.evaluate(placeholderState),cap:await p.evaluate(captionState,['.surface.meter',CAPTION]),
          mama:await p.evaluate(visibleCount,['.call','Мама'])}
      }
      if(i<LINES.length-1)await p.waitForSelector('textarea')
    }
    await p.waitForSelector('#next');await p.click('#next')
    await p.waitForSelector('#review')
    m.result={hs:await p.evaluate(noHScroll)}
    await p.click('#review')
    await p.waitForSelector('.overview')
    m.review={hs:await p.evaluate(noHScroll),cap:await p.evaluate(captionState,['.overview',CAPTION])}
  }catch(e){m.error=String(e.message).split('\n')[0]}
  await ctx.close()
  return {tag,m}
}
const hsOk=(h,what)=>({ok:!!h&&h.sw<=h.iw&&h.bw<=h.iw,detail:h?`${what}: scrollWidth ${h.sw} body ${h.bw} vs viewport ${h.iw}`:`${what}: not reached`})
const capOk=c=>!c?{ok:false,detail:'screen not reached'}:!c.found?{ok:false,detail:c.why}:
  {ok:c.shown&&!c.clipped&&c.inViewportX&&c.insideHost,detail:JSON.stringify(c)}
const phOk=ph=>!ph?{ok:false,detail:'not reached'}:
  {ok:ph.text.length>0&&!ph.selfClipped&&ph.need<=ph.room,detail:`"${ph.text}" needs ${ph.need}px, room ${ph.room}px, textarea clipped=${ph.selfClipped}`}

;(async()=>{
  const server=await serve(),browser=await chromium.launch()
  const url='http://127.0.0.1:'+server.address().port+'/'
  try{
    const runs=[]
    for(const theme of THEMES)for(const width of WIDTHS)runs.push(await run(browser,url,{width,theme}))
    for(const width of [390,1280])runs.push(await run(browser,url,{width,height:width>800?720:800,theme:'light',stage:true}))
    for(const {tag,m} of runs){const width=+tag.split("px")[0]
      const stage=/stage/.test(tag)
      await check(`flow reaches results [${tag}]`,()=>({ok:!m.error&&!!m.review,detail:m.error||''}))
      await check(`theme applied [${tag}]`,()=>({ok:m.theme===tag.split(' ')[1],detail:'dataset.theme='+m.theme}))
      await check(`B2 caption on call meter [${tag}]`,()=>capOk(m.delta&&m.delta.cap))
      await check(`B2 caption on first call screen [${tag}]`,()=>capOk(m.first&&m.first.cap))
      await check(`B2 caption on results overview [${tag}]`,()=>capOk(m.review&&m.review.cap))
      await check(`no horizontal scroll, scammer call screen [${tag}]`,()=>hsOk(m.caller&&m.caller.hs,'call'))
      await check(`no horizontal scroll, mama call screen [${tag}]`,()=>hsOk(m.delta&&m.delta.hs,'call'))
      await check(`no horizontal scroll, result screen [${tag}]`,()=>hsOk(m.result&&m.result.hs,'result'))
      await check(`no horizontal scroll, results overview [${tag}]`,()=>hsOk(m.review&&m.review.hs,'review'))
      if(stage)continue
      await check(`placeholder fully visible, first turn [${tag}]`,()=>phOk(m.first&&m.first.ph))
      await check(`placeholder fully visible, after a turn [${tag}]`,()=>phOk(m.delta&&m.delta.ph))
      await check(`placeholder is short: one line [${tag}]`,()=>({ok:!!m.first&&m.first.ph.lines===1&&m.delta.ph.lines===1,
        detail:`lines ${m.first&&m.first.ph.lines} / ${m.delta&&m.delta.ph.lines}, "${m.first&&m.first.ph.text}"`}))
      await check(`scammer label «Мошенник» visible [${tag}]`,()=>({ok:!!m.caller&&m.caller.scammer>=1,detail:'visible count '+(m.caller&&m.caller.scammer)}))
      await check(`mama name shown exactly once [${tag}]`,()=>({ok:!!m.first&&m.first.mama===1&&m.delta.mama===1,
        detail:`visible «Мама» labels: ${m.first&&m.first.mama} (first turn), ${m.delta&&m.delta.mama} (after a turn)`}))
      if(width===320||width===1280){
        await check(`delta font >= ${MIN_DELTA_PX}px [${tag}]`,()=>({ok:!!m.delta&&m.delta.delta>=MIN_DELTA_PX,detail:'measured '+(m.delta&&m.delta.delta)+'px'}))
        await check(`reason line exists and font >= ${MIN_REASON_PX}px [${tag}]`,()=>({ok:!!m.delta&&m.delta.reasonText!==null&&m.delta.reason>=MIN_REASON_PX,
          detail:'measured '+(m.delta&&m.delta.reason)+'px'}))
      }
    }
  }finally{await browser.close();server.close()}
  console.log(fails?`\n${fails} check(s) FAILED`:'\nall checks passed')
  process.exit(fails?1:0)
})().catch(e=>{console.error(e);process.exit(1)})
