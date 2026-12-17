// Browser check for «Намёк, а не фраза»: the in-call cue is a description (no «Попробуй сказать»,
// no quotes); the review screen after the round still offers ready phrases. Same bootstrap as tests/ui.cjs.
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
 try {
  await require('./bank-fixture.cjs')(p)
  await p.goto(url+'?fault=mic')
  await click('start');await click('sound');await click('type');await click('next')
  async function send(text,total){
    await p.fill('textarea',text)
    await click('send')
    await p.waitForFunction(n=>game.history.length===n,total)
  }
  await send('дура',1)
  await p.waitForSelector('#controls #hintCue')
  const cue=await p.innerText('#controls #hintCue')
  assert.doesNotMatch(cue,/Попробуй сказать/)
  assert.doesNotMatch(cue,/[«»]/)
  assert.ok(cue.trim().length>5)
  // zero-delta turn also shows the cue
  await send('алло',2)
  await p.waitForSelector('#controls #hintCue')
  assert.doesNotMatch(await p.innerText('#controls #hintCue'),/Попробуй сказать|[«»]/)
  await send('алло',3)
  await send('алло',4)
  await click('next')
  await click('review')
  await p.waitForSelector('.review .tip')
  const tips=await p.locator('.review .tip').allInnerTexts()
  assert.ok(tips.some(t=>/Попробуй сказать/.test(t)),'review keeps ready phrases: '+tips.join(' | '))
  assert.deepEqual(problems,[])
  console.log('PASS nudge cue has no ready phrase; review keeps «Попробуй сказать»')
 } catch(e) { console.error(e); process.exitCode=1 } finally { await browser.close(); server.close() }
})()
