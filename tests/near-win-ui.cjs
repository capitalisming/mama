// Browser check: a near-win (74%, end+protect) is titled differently from a full win and never says
// «доверилась тебе» / «Цель достигнута». Same bootstrap as tests/ui.cjs (typed input, bank fixture).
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
 try{
  await require('./bank-fixture.cjs')(p)
  async function play(lines){
   await p.goto(url+'?fault=mic')
   for(const id of ['start','test','sound','type','next'])await click(id)
   for(const [i,line] of lines.entries()){
    await p.fill('textarea',line)
    await click('send')
    await p.waitForFunction(n=>game.history.length===n,i+1)
   }
   await p.waitForSelector('#next')
  }
  // near-win: protect 46, end 62, pause 70, kind word 74
  await play(['Не называй код','Положи трубку','подожди','я рядом'])
  assert.deepEqual(await p.evaluate(()=>[game.result,game.trust,game.history.length]),['win',74,4])
  const goal=await p.innerText('.call')
  assert.doesNotMatch(goal,/доверилась тебе/)
  await click('next')
  assert.match(await p.innerText('h2'),/Мама положила трубку, но ей страшно/)
  await click('review')
  const review=await p.innerText('.review')
  assert.doesNotMatch(review,/Цель достигнута/)
  assert.match(review,/74%/)
  console.log('PASS near-win title, call goal, review overview')

  // full win keeps its wording
  await play(['я рядом','подожди','не называй код','сами позвоним в банк, это мошенники'])
  assert.deepEqual(await p.evaluate(()=>[game.result,game.trust]),['win',80])
  assert.match(await p.innerText('.call'),/доверилась тебе/)
  await click('next')
  assert.equal((await p.innerText('h2')).trim(),'Мама положила трубку')
  await click('review')
  assert.match(await p.innerText('.review'),/Цель достигнута/)
  console.log('PASS full win wording unchanged')
  assert.deepEqual(problems,[])
 }finally{
  await browser.close()
  server.close()
 }
})().catch(e=>{console.error(e);process.exit(1)})
