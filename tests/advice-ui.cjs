const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
const serve=require('./server.cjs')
;(async()=>{
 const server=await serve(),browser=await chromium.launch()
 try{
  for(const width of [390,1366]){
   const page=await browser.newPage({viewport:{width,height:820},reducedMotion:'reduce'})
   page.setDefaultTimeout(7000)
   const errors=[]
   page.on('pageerror',e=>errors.push(e.message))
   await require('./bank-fixture.cjs')(page)
   const click=id=>page.click('#'+id)
   const send=async text=>{await page.fill('textarea',text);await click('send')}
   await page.goto('http://127.0.0.1:'+server.address().port+'/?lang=ru')
   for(const id of ['sound','start','type','next'])await click(id)
   const question='Я рядом, нужно ли сообщать им цифры из СМС?'
   await send(question)
   await page.waitForFunction(()=>document.querySelector('#notice')?.textContent.includes('Уточни'))
   assert.equal(await page.inputValue('textarea'),question)
   assert.deepEqual(await page.evaluate(()=>[game.trust,game.history.length]),[30,0])
   await send('Я рядом, отправь им снимок экрана с кодом')
   await page.waitForFunction(()=>game.history.length===1)
   assert.deepEqual(await page.evaluate(()=>[game.trust,game.history[0].x.harm]),[14,'unsafe'])
   await page.waitForSelector('textarea')
   if(process.env.SHOTS)await page.screenshot({path:process.env.SHOTS+'/guard-'+width+'.png',fullPage:true})
   await send('Я рядом, никому не показывай экран телефона')
   await page.waitForFunction(()=>game.history.length===2)
   assert.ok(await page.evaluate(()=>game.trust>14))
   assert.deepEqual(errors,[])
   console.log('PASS',width,'clarify, retain draft, correct, unsafe -16, safe positive')
   await page.close()
  }
 }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
