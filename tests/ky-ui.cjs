// Acceptance test for the Kyrgyz (text input) UI. Written before the implementation.
// Run: node tests/ky-ui.cjs   (prints PASS/FAIL lines, exit code 1 on any FAIL)
// Contract: ?lang=ky or localStorage 'mama-lang'='ky' enables Kyrgyz; header button #lang toggles ru<->ky and persists;
// <html lang> follows; all visible text on every screen comes from i18n/ky.json; no voice (#test/#mic/#switch), audio can be muted;
// rounds are created with {lang:'ky'} so Kyrgyz advice scores through game/kyrgyz.mjs; Russian mode unchanged.
const {chromium}=require('playwright-core')
const fs=require('node:fs')
const path=require('node:path')
const serve=require('./server.cjs')
const KY=JSON.parse(fs.readFileSync(path.join(__dirname,'..','i18n','ky.json'),'utf8'))
const WIDTHS=[320,390,1280]
// Player lines (Kyrgyz). The first one is a pressure move on purpose (a lowered trust shows the hint block).
const LINES=['Тез эле трубканы кой!','Келчи, бир дем алалы. Мен жанындамын.','Апа, СМСтеги кодду айтпа. Бул аккаунттун коду.','Келчи, банкка тиркемедеги номер менен өзүбүз чалалы.']
let fails=0
const report=(ok,name,detail='')=>{if(!ok)fails++;console.log((ok?'PASS ':'FAIL ')+name+(detail?' :: '+String(detail).slice(0,400):''))}
async function check(name,fn){
  try{const r=await fn();report(!r||r.ok!==false,name,r&&r.detail||'')}
  catch(e){report(false,name,'threw '+String(e.message).split('\n')[0])}
}

// ---- In-page helpers (serialised into the browser; they must not use outer scope). ----
// Visible strings: text nodes, title/aria-label/placeholder/alt attributes, document.title, and the family word input value.
const collect=()=>{
  const out=[],vis=el=>el.checkVisibility?el.checkVisibility({checkVisibilityCSS:true}):true
  const w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT)
  for(let n;(n=w.nextNode());){
    const el=n.parentElement
    if(!el||/^(SCRIPT|STYLE|TEMPLATE|NOSCRIPT)$/.test(el.tagName)||!vis(el))continue
    const t=n.nodeValue.trim();if(t)out.push(t)
  }
  for(const el of document.querySelectorAll('[title],[aria-label],[placeholder],[alt]')){
    if(!vis(el))continue
    for(const a of ['title','aria-label','placeholder','alt']){const v=el.getAttribute(a);if(v&&v.trim())out.push(v.trim())}
  }
  out.push(document.title)
  const wd=document.querySelector('#word');if(wd&&vis(wd)&&wd.value)out.push(wd.value)
  return out
}
// A string is untranslated if a sentence/paragraph of it equals a Russian key of ky.json (and is not itself a known Kyrgyz value)
// or contains a Russian-only word. Typed player lines (Kyrgyz) are removed first.
const untranslated=({strings,exact,ruRe,typed})=>{
  const values=new Set(Object.values(exact)),bad=[]
  const sentence=/(?<=[.!?…])\s+(?=[«"(+−0-9A-ZА-ЯЁ])/u,re=new RegExp(ruRe,'iu')
  for(let s of strings){
    for(const t of typed)s=s.split(t).join(' ')
    if(values.has(s.trim()))continue
    for(const para of s.split(/\n+/))for(const part of para.split(sentence)){
      const p=part.trim();if(!p||values.has(p)||values.has('«'+p+'»'))continue
      const stripped=p.replace(/^«|»$/g,'')
      if((Object.hasOwn(exact,p)&&exact[p]!==p)||(Object.hasOwn(exact,stripped)&&exact[stripped]!==stripped)||re.test(p)){bad.push(p);}
    }
  }
  return [...new Set(bad)]
}
const noHScroll=()=>({sw:document.documentElement.scrollWidth,bw:document.body.scrollWidth,iw:innerWidth})
const clippedIn=sel=>{
  const host=document.querySelector(sel);if(!host)return {found:false}
  const hr=host.getBoundingClientRect(),bad=[]
  for(const el of host.querySelectorAll('*')){
    if(!el.checkVisibility||!el.checkVisibility())continue
    const own=[...el.childNodes].some(n=>n.nodeType===3&&n.nodeValue.trim())
    if(!own)continue
    const r=el.getBoundingClientRect(),s=getComputedStyle(el)
    let clipped=el.scrollWidth>el.clientWidth+1||(/hidden|clip/.test(s.overflowY)&&el.scrollHeight>el.clientHeight+1)
    for(let a=el;a&&a!==document.body;a=a.parentElement){
      const o=getComputedStyle(a)
      if(/hidden|clip/.test(o.overflowX+o.overflowY)&&(a.scrollWidth>a.clientWidth+1||a.scrollHeight>a.clientHeight+1)&&a!==host)clipped=true
    }
    const outside=r.left<hr.left-1||r.right>hr.right+1||r.left<-0.5||r.right>innerWidth+0.5
    if(clipped||outside)bad.push((el.textContent||'').trim().slice(0,40))
  }
  return {found:true,bad}
}
const tickCount=()=>window.__played||0

// Russian-only words (Kyrgyz never uses them); validated offline against every value of ky.json.
const RU_RE='(?<![а-яёөүңА-ЯЁӨҮҢ])(?:что|как|это|мама|мамы|маме|маму|тебе|тебя|звонок|звонка|звонит|довери\\p{L}*|мошенник\\p{L}*|трубку|говори|позвони|нужно|чтобы|когда|потому|только|если|тренировк\\p{L}*|разбор\\p{L}*|памятк\\p{L}*|семейн\\p{L}*|слово|ответ\\p{L}*|ходов|мам)(?![а-яёөүңА-ЯЁӨҮҢ])|щ|ъ|Мам, положи'

async function newPage(browser,url,{width,height=800,query='?lang=ky',init}={}){
  const ctx=await browser.newContext({viewport:{width,height},reducedMotion:'reduce'})
  const p=await ctx.newPage()
  p.setDefaultTimeout(10000)
  p.problems=[]
  p.on('pageerror',e=>p.problems.push(e.message))
  await p.addInitScript(()=>{
    window.__played=0
    const bump=()=>{window.__played++}
    if(window.AudioBufferSourceNode){const s=AudioBufferSourceNode.prototype.start;AudioBufferSourceNode.prototype.start=function(...a){bump();return s.apply(this,a)}}
    const pl=HTMLMediaElement.prototype.play;HTMLMediaElement.prototype.play=function(...a){bump();return pl.apply(this,a)}
    if(window.speechSynthesis){const sp=speechSynthesis.speak.bind(speechSynthesis);speechSynthesis.speak=u=>{bump();return sp(u)}}
  })
  if(init)await p.addInitScript(init)
  await require('./bank-fixture.cjs')(p)
  await p.goto(url+query)
  return {ctx,p}
}
const scan=async(p,typed=LINES)=>p.evaluate(untranslated,{strings:await p.evaluate(collect),exact:KY.exact,ruRe:RU_RE,typed})
// Reach a state without relying on voice: click #type when offered, #next while the caller speaks, stop at the textarea.
async function toTextarea(p){
  for(let i=0;i<80;i++){
    if(await p.locator('textarea').count())return
    for(const id of ['type','next','skip'])if(await p.locator('#'+id).count()){await p.click('#'+id,{timeout:2000}).catch(()=>{});break}
    await p.waitForTimeout(120)
  }
  await p.waitForSelector('textarea',{timeout:5000})
}
async function play(p,text,n){
  await p.fill('textarea',text);await p.click('#send')
  await p.waitForFunction(k=>game.history.length===k,n)
  for(let i=0;i<40&&!(await p.locator('textarea').count())&&!(await p.locator('#next').count());i++){
    if(await p.locator('#skip').count())await p.click('#skip').catch(()=>{});await p.waitForTimeout(100)
  }
}

async function flow(browser,url,{width,height,stage}){
  const m={shots:{},hs:{},problems:[]}
  const {ctx,p}=await newPage(browser,url,{width,height,query:stage?'?stage=1&lang=ky':'?lang=ky'})
  const snap=async name=>{m.shots[name]=await scan(p);m.hs[name]=await p.evaluate(noHScroll)}
  try{
    m.htmlLang=await p.evaluate(()=>document.documentElement.lang)
    m.langBtn=await p.evaluate(()=>{const b=document.querySelector('#lang'),s=document.querySelector('#sound');if(!b)return null
      const r=b.getBoundingClientRect(),q=s.getBoundingClientRect();return {cls:b.className,scls:s.className,h:r.height,sh:q.height,inView:r.left>=0&&r.right<=innerWidth}})
    await snap('start')
    await p.click('#sound') // Exercise the silent path with KG playback explicitly muted.
    await p.click('#start')
    await p.waitForTimeout(300)
    await snap('before call')
    m.voice1=await p.evaluate(()=>['test','mic','switch','toggle','provider'].filter(i=>document.getElementById(i)))
    await p.waitForSelector('#type,#next,textarea',{timeout:5000})
    if(await p.locator('#type').count())await p.click('#type')
    await p.waitForSelector('#next,textarea')
    if(await p.locator('#next').count())await snap('call: scammer')
    await toTextarea(p)
    m.voice2=await p.evaluate(()=>['test','mic','switch','toggle','provider'].filter(i=>document.getElementById(i)))
    m.sound=await p.evaluate(()=>typeof sound==='undefined'?'undef':sound)
    await snap('call: first turn')
    for(let i=0;i<LINES.length;i++){
      await play(p,LINES[i],i+1)
      if(i===0){m.delta0=await p.evaluate(()=>game.history[0].delta);m.lineId0=await p.evaluate(()=>game.history[0].lineId)}
      if(i===0)await p.waitForSelector('#hintCue,textarea').catch(()=>{})
      if(i<LINES.length-1&&await p.locator('textarea').count())await snap('call: after turn '+(i+1))
      if(!(await p.locator('textarea').count()))break
    }
    await p.waitForSelector('#next');await snap('call: end')
    await p.click('#next');await p.waitForSelector('#review');await snap('result')
    m.invite=await p.evaluate(()=>!!document.querySelector('#invite'))
    if(m.invite){
      await p.click('#invite');await p.waitForSelector('dialog.poster[open]').catch(()=>{});await p.waitForTimeout(300)
      m.inviteClip=await p.evaluate(clippedIn,'dialog.poster[open]')
      await snap('invite card')
      await p.keyboard.press('Escape');await p.waitForTimeout(200)
    }
    await p.click('#review');await p.waitForSelector('.overview')
    await p.evaluate(()=>document.querySelectorAll('details').forEach(d=>d.open=true))
    await snap('review')
    m.tips=await p.evaluate(()=>[...document.querySelectorAll('.tip')].map(t=>({label:t.querySelector('strong')?.textContent.trim(),text:t.querySelector('p')?.textContent.trim()})))
    await p.click('#family');await p.waitForSelector('#word')
    await p.click('#gen')
    m.word=await p.inputValue('#word')
    await p.click('label[for=include]')
    m.memo=await p.innerText('#memo')
    await snap('family memo')
    m.played=await p.evaluate(tickCount)
  }catch(e){m.error=String(e.message).split('\n')[0]}
  m.problems=p.problems
  await ctx.close()
  return m
}
const hsOk=(m,tag)=>{
  const bad=Object.entries(m.hs).filter(([,h])=>h.sw>h.iw||h.bw>h.iw)
  return {ok:!!Object.keys(m.hs).length&&!bad.length,detail:bad.map(([k,h])=>`${k}: ${h.sw}/${h.bw} > ${h.iw}`).join('; ')||tag}
}

;(async()=>{
  const server=await serve(),browser=await chromium.launch()
  const url='http://127.0.0.1:'+server.address().port+'/'
  try{
    // 0. detector self-check: no Kyrgyz value of ky.json may be flagged (otherwise the test itself would be wrong)
    await check('detector accepts every Kyrgyz string of ky.json',async()=>{
      const vals=[...new Set(Object.values(KY.exact))]
      const {p,ctx}=await newPage(browser,url,{width:390,query:'?lang=ru'})
      const bad=await p.evaluate(untranslated,{strings:vals,exact:KY.exact,ruRe:RU_RE,typed:[]});await ctx.close()
      return {ok:bad.length===0,detail:bad.length+' false positives, e.g. '+JSON.stringify(bad.slice(0,3))}
    })

    // 1. toggle, persistence, restoration of Russian
    {
      const {ctx,p}=await newPage(browser,url,{width:390,query:'?lang=ru',init:()=>{try{if(!sessionStorage.__seeded){localStorage.removeItem('mama-lang');sessionStorage.__seeded=1}}catch{}}})
      const snapRu=await p.evaluate(collect)
      await check('Russian mode: #lang exists, <html lang>=ru, same pill style as #sound',async()=>{
        const b=await p.evaluate(()=>{const l=document.querySelector('#lang'),s=document.querySelector('#sound');if(!l)return null
          return {lang:document.documentElement.lang,cls:l.className,scls:s.className,h:l.getBoundingClientRect().height,sh:s.getBoundingClientRect().height}})
        return {ok:!!b&&b.lang==='ru'&&b.cls===b.scls&&Math.abs(b.h-b.sh)<=1,detail:JSON.stringify(b)}
      })
      await check('Russian mode: no Kyrgyz leakage on the start screen',async()=>{
        const ky=new Set(Object.values(KY.exact).filter(v=>!/^[\d\s%.+−-]*$/.test(v)&&!Object.hasOwn(KY.exact,v)))
        const leak=snapRu.filter(s=>ky.has(s));return {ok:!leak.length,detail:JSON.stringify(leak.slice(0,3))}
      })
      await p.click('#lang').catch(()=>{})
      await p.waitForTimeout(400)
      await check('toggle ru->ky: <html lang>=ky, localStorage mama-lang=ky, brand and title Kyrgyz',async()=>{
        const r=await p.evaluate(()=>({lang:document.documentElement.lang,ls:localStorage.getItem('mama-lang'),title:document.title,text:document.body.innerText}))
        return {ok:r.lang==='ky'&&r.ls==='ky'&&r.title.includes(KY.meta.brand_ky)&&!r.title.includes(KY.meta.brand_ru),detail:JSON.stringify({lang:r.lang,ls:r.ls,title:r.title})}
      })
      await check('toggle ru->ky: start screen has no Russian sentences',async()=>{
        const bad=await scan(p);return {ok:!bad.length,detail:JSON.stringify(bad.slice(0,5))}
      })
      await p.goto(url);await p.waitForTimeout(300)
      await check('Kyrgyz persists after reload without ?lang',async()=>({ok:await p.evaluate(()=>document.documentElement.lang)==='ky',detail:'lang='+await p.evaluate(()=>document.documentElement.lang)}))
      await p.click('#lang').catch(()=>{});await p.waitForTimeout(400)
      await check('toggle ky->ru: <html lang>=ru, stored ru, Russian texts restored exactly',async()=>{
        const r=await p.evaluate(()=>({lang:document.documentElement.lang,ls:localStorage.getItem('mama-lang')}))
        const now=await p.evaluate(collect)
        const same=JSON.stringify(now)===JSON.stringify(snapRu)
        return {ok:r.lang==='ru'&&r.ls!=='ky'&&same,detail:JSON.stringify(r)+(same?'':' texts differ: '+JSON.stringify(now.filter(x=>!snapRu.includes(x)).slice(0,3)))}
      })
      await p.goto(url);await p.waitForTimeout(300)
      await check('Russian persists after reload',async()=>({ok:await p.evaluate(()=>document.documentElement.lang)==='ru'}))
      await ctx.close()
    }
    {
      const {ctx,p}=await newPage(browser,url,{width:390,query:'',init:()=>{try{localStorage.setItem('mama-lang','ky')}catch{}}})
      await check("localStorage 'mama-lang'='ky' alone enables Kyrgyz",async()=>{
        const r=await p.evaluate(()=>({lang:document.documentElement.lang,title:document.title}))
        return {ok:r.lang==='ky'&&r.title.includes(KY.meta.brand_ky),detail:JSON.stringify(r)}
      })
      await ctx.close()
    }

    // 2. full Kyrgyz flow at 3 widths + stage mode
    const runs=[]
    for(const width of WIDTHS)runs.push({tag:width+'px',m:await flow(browser,url,{width})})
    runs.push({tag:'stage 1280px',m:await flow(browser,url,{width:1280,height:720,stage:true})})
    runs.push({tag:'stage 390px',m:await flow(browser,url,{width:390,stage:true})})
    for(const {tag,m} of runs){
      await check(`flow reaches the family memo [${tag}]`,()=>({ok:!m.error&&!!m.shots['family memo'],detail:m.error||''}))
      await check(`<html lang>=ky [${tag}]`,()=>({ok:m.htmlLang==='ky',detail:m.htmlLang}))
      await check(`no horizontal scroll on any screen [${tag}]`,()=>hsOk(m,'all screens fit'))
      for(const [name,bad] of Object.entries(m.shots))
        await check(`no Russian sentences: ${name} [${tag}]`,()=>({ok:!bad.length,detail:JSON.stringify(bad.slice(0,4))}))
      await check(`voice not offered (#test/#mic/#switch/#toggle/#provider) [${tag}]`,()=>({ok:!!m.voice1&&!m.voice1.length&&!!m.voice2&&!m.voice2.length,detail:JSON.stringify([m.voice1,m.voice2])}))
      await check(`mute prevents playback for the entire round [${tag}]`,()=>({ok:m.sound===false&&m.played===0,detail:`sound=${m.sound} played=${m.played}`}))
      await check(`#lang toggle in header, pill style like #sound, inside viewport [${tag}]`,()=>({ok:!!m.langBtn&&m.langBtn.cls===m.langBtn.scls&&Math.abs(m.langBtn.h-m.langBtn.sh)<=1&&m.langBtn.inView,detail:JSON.stringify(m.langBtn)}))
      await check(`family word is Kyrgyz (not «Тихий берег 12» style) [${tag}]`,()=>({ok:!!m.word&&!new RegExp(KY.templates.find(t=>/берег/.test(t[0]))[0]).test(m.word)&&!/[А-Я][а-я]+(ий|ый|ой) [а-я]+ \d+$/.test(m.word),detail:m.word}))
      await check(`memo contains the generated word and is Kyrgyz [${tag}]`,()=>({ok:!!m.memo&&m.memo.includes(m.word)&&!m.memo.includes('Мам, давай договоримся'),detail:(m.memo||'').slice(0,80)}))
      if(!/stage/.test(tag)&&m.invite!==undefined)await check(`public QR card: present and no clipped text [${tag}]`,()=>({ok:m.invite&&m.inviteClip&&m.inviteClip.found&&m.inviteClip.bad.length===0,detail:JSON.stringify(m.inviteClip)}))
      await check(`no page errors [${tag}]`,()=>({ok:!m.problems.length,detail:m.problems[0]}))
    }
    {
      const m=runs[1].m
      await check('review labels follow the Russian tip rule (/^Мам|^Давай/ decided before translation)',()=>{
        const ok=KY.exact['Попробуй сказать'],other=KY.exact['Что можно сделать']
        const back={};for(const [ru,ky] of Object.entries(KY.exact))(back[ky]??=new Set()).add(ru)
        const rows=(m.tips||[]).filter(t=>t.label===ok||t.label===other)
        const wrong=[],unknown=[]
        for(const t of rows){
          const cands=[...(back[t.text]||[])];if(!cands.length){unknown.push(t.text);continue}
          const want=cands.some(c=>/^Мам|^Давай/.test(c))?ok:other
          if(cands.every(c=>/^Мам|^Давай/.test(c)===/^Мам|^Давай/.test(cands[0]))&&t.label!==want)wrong.push(t.text+' -> '+t.label)
        }
        return {ok:rows.length>0&&!wrong.length,detail:rows.length?JSON.stringify({wrong,unknown:unknown.slice(0,2)}):'no tips with a ky label found: '+JSON.stringify((m.tips||[]).map(t=>t.label))}
      })
    }

    // 3. scoring through the bridge: «трубканы кой» as a turn in bank gives a positive delta
    {
      const {ctx,p}=await newPage(browser,url,{width:390})
      try{
        await p.click('#start')
        await toTextarea(p)
        await play(p,'Апа, трубканы кой',1)
        const d=await p.evaluate(()=>game.history[0].delta)
        await check('«Апа, трубканы кой» in the bank scenario gives game.history[0].delta > 0',()=>({ok:d>0,detail:'delta='+d}))
      }catch(e){report(false,'«трубканы кой» scoring',String(e.message).split('\n')[0])}
      await ctx.close()
      await check('bridge module game/kyrgyz.mjs exists',()=>({ok:fs.existsSync(path.join(__dirname,'..','game','kyrgyz.mjs')),detail:fs.existsSync(path.join(__dirname,'..','game','kyrgyz.mjs'))?'':'game/kyrgyz.mjs is missing'}))
    }
  }finally{await browser.close();server.close()}
  console.log(fails?`\n${fails} check(s) FAILED`:'\nall checks passed')
  process.exit(fails?1:0)
})().catch(e=>{console.error(e);process.exit(1)})
