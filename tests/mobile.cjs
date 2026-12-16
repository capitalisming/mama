// Run with node tests/mobile.cjs [optional screenshot directory]
const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
const path=require('node:path')
const serve=require('./server.cjs')
;(async()=>{
 const server=await serve()
 const browser=await chromium.launch()
 const url='http://127.0.0.1:'+server.address().port+'/'
 const errors=[]
 try{
  for(const mode of ['ru','kg','bank','bank-kg']){
   const bank=mode.startsWith('bank'),kg=mode.endsWith('kg')
   const p=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'})
   p.setDefaultTimeout(8000)
   p.on('pageerror',e=>{console.log(e);errors.push(e.message)})
   p.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
   const click=id=>p.click('#'+id)
   const locale=lang=>p.click('[data-lang='+lang+']')
   async function layout(screen){
    const issues=await p.evaluate(()=>{
     const issues=[]
     const bounds=el=>el.getBoundingClientRect()
     if(document.documentElement.scrollWidth>390)issues.push('horizontal scroll')
     const buttons=[...document.querySelectorAll('button,textarea,input:not([type=checkbox]),header .brand,.caption,.meter,.lead,h1,#bankInfo')]
       .filter(el=>!el.closest('details:not([open])')&&el.checkVisibility()&&bounds(el).width&&bounds(el).height)
     for(const [i,el] of buttons.entries()){
       const a=bounds(el)
       if(a.left<-.5||a.right>390.5)issues.push(el.id+' outside')
       for(const other of buttons.slice(i+1)){
         const b=bounds(other)
         if(Math.min(a.right,b.right)-Math.max(a.left,b.left)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1)
           issues.push([el.id||el.className,other.id||other.className])
       }
     }
     return issues
    })
    if(process.argv[2])await p.screenshot({path:path.join(process.argv[2],mode+'-'+screen+'.png'),fullPage:true})
    assert.deepEqual(issues,[],mode+' '+screen+' '+JSON.stringify(issues))
   }
   await p.addInitScript(()=>{Math.random=()=>0})
   await p.goto(url+(bank?'?b2b=1':''))
   await p.waitForSelector('#start')
   if(kg){await locale('kg');await p.reload();await p.waitForSelector('#start')}
   assert.equal(await p.getAttribute('html','lang'),kg?'ky':'ru')
   assert.equal(await p.isVisible('#bankBar'),bank)
   await layout('home')
   await click('b2b')
   assert.equal(await p.isVisible('#bankBar'),!bank)
   await click('b2b')
   await click('sound')
   await click(bank?'protectParents':'start')
   await layout('setup')
   await p.click('#preflight summary')
   await layout('settings')
   await p.click('#preflight summary')
   await click('type')
   await click('next')
   await p.waitForSelector('textarea')
   assert.match(await p.innerText('.caption'),kg?/СМС менен/:/Мне говорят/)
   await p.fill('textarea','я рядом')
   await locale(kg?'ru':'kg')
   assert.match(await p.getAttribute('textarea','placeholder'),kg?/Что ты/:/Апаңа/)
   assert.equal(await p.inputValue('textarea'),'я рядом')
   await locale(kg?'kg':'ru')
   await layout('call')
   for(const line of ['я рядом','подожди','не называй код','сами позвоним в банк, это мошенники']){
    await p.fill('textarea',line)
    await click('send')
   }
   await p.waitForSelector('#next')
   assert.equal(await p.evaluate(()=>game.trust),80)
   await click('next')
   await layout('result')
   await click('invite')
   await p.waitForSelector('public-invite[data-state=ready]')
   await p.keyboard.press('Escape')
   await click('review')
   await layout('review')
   await click('family')
   await layout('memo')
   await p.evaluate(()=>{window.open=url=>{window.lastUrl=url}})
   await click('wa')
   const text=new URL(await p.evaluate(()=>window.lastUrl)).searchParams.get('text')
   assert.equal(text,await p.textContent('#memo'))
   assert.match(text,kg?/Апа, трубканы коюңуз/:/Мам, давай/)
   await p.fill('#word','Сыр 21')
   await locale(kg?'ru':'kg')
   assert.equal(await p.inputValue('#word'),'Сыр 21')
   assert.ok(!(await p.textContent('#memo')).includes('Сыр 21'))
   await p.close()
   console.log('PASS',mode)
  }
  assert.deepEqual(errors,[])
 }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
