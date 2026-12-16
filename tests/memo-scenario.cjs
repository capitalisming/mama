// The first memo paragraph after "Мам, давай договоримся" must match the scenario just played.
const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
const serve=require('./server.cjs')
const rules={
 bank:/банк|код|карт/i,
 relative:/сын|родствен|знаком\S* номер|перезвон|не перевод/i,
 police:/безопасн\S* счёт|безопасн\S* счет|102/i,
 delivery:/курьер|доставк|заказ|приложени/i,
 friend:/друг|подруг|мессенджер|сохранённ|сохраненн/i
}
const firstOnly={ // the first paragraph must also carry the key idea, not only the shared words
 bank:/код|банк/i,
 relative:/сын|родствен|знаком/i,
 police:/102/,
 delivery:/курьер/i,
 friend:/друг|подруг|мессенджер/i
}
const others=id=>Object.keys(rules).filter(k=>k!==id)
;(async()=>{
 const server=await serve(), browser=await chromium.launch()
 const url='http://127.0.0.1:'+server.address().port+'/'
 const failures=[],firsts={}
 const check=async(name,fn)=>{try{await fn();console.log('PASS '+name)}catch(e){failures.push(name);console.log('FAIL '+name+': '+e.message.split('\n')[0])}}
 try{
  for(const id of Object.keys(rules)){
   const p=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'})
   const problems=[]
   p.on('pageerror',e=>problems.push(e.message))
   p.setDefaultTimeout(10000)
   await p.route('**/game/scenarios/index.mjs',route=>route.fulfill({contentType:'text/javascript',
    body:`export * from './index.mjs?catalog'\nimport {${id}} from './${id}.mjs'\nexport const pickScenario=()=>${id}`}))
   const click=s=>p.click('#'+s)
   let memo=''
   try{
    await p.goto(url+'?fault=mic')
    await click('start');await click('test');await click('sound');await click('type');await click('next')
    for(let i=0;i<4;i++){await p.fill('textarea','алло');await click('send')}
    await p.waitForSelector('#next')
    await click('next');await click('review');await click('family')
    memo=await p.innerText('#memo')
   }catch(e){console.log('setup error '+id+': '+e.message.split('\n')[0])}
   const paras=memo.split(/\n\s*\n/).map(s=>s.trim()).filter(Boolean)
   const first=paras[1]??''
   firsts[id]=first
   await check(id+': memo header, closing and family-word part kept',async()=>{
    assert.match(paras[0]??'',/Мам, давай договоримся/)
    assert.match(memo,/Я не буду ругать/)
    assert.match(memo,/семейн\S* (кодов\S* )?слов/)
   })
   await check(id+': first paragraph matches scenario',async()=>{
    assert.match(first,firstOnly[id],'first paragraph: '+first.slice(0,80))
   })
   await check(id+': first paragraph is not another scenario\'s advice',async()=>{
    for(const o of others(id)){
     if(o==='bank'||o==='relative')continue // shared generic wording; checked via distinctness below
    }
    if(id!=='bank')assert.doesNotMatch(first,/кредит|«банка»/i,'bank advice leads memo')
    if(id!=='police')assert.doesNotMatch(first,/102/)
    if(id!=='delivery')assert.doesNotMatch(first,/курьер/i)
    if(id!=='friend')assert.doesNotMatch(first,/мессенджер/i)
   })
   await check(id+': opt-in family word still works',async()=>{
    await p.click('#gen')
    const word=await p.inputValue('#word')
    assert.ok(!(await p.innerText('#memo')).includes(word))
    await p.click('label[for=include]')
    assert.ok((await p.innerText('#memo')).includes(word))
   })
   assert.deepEqual(problems,[])
   await p.close()
  }
  await check('first paragraph differs per scenario',async()=>{
   const vals=Object.values(firsts)
   assert.equal(new Set(vals).size,5,'first paragraphs are not all distinct')
  })
  if(failures.length)process.exitCode=1
 }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e.message);process.exit(1)})
