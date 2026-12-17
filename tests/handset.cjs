// Visual state is driven by playback, input and committed rounds.
const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
const serve=require('./server.cjs')

;(async()=>{
  const server=await serve(),browser=await chromium.launch()
  const url='http://127.0.0.1:'+server.address().port+'/'
  const p=await browser.newPage({viewport:{width:390,height:844}})
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.setDefaultTimeout(9000)
  const click=id=>p.click('#'+id)
  const phase=name=>p.waitForSelector('.session[data-phase="'+name+'"]')
  const snapshot=()=>p.evaluate(()=>document.querySelector('.art canvas').toDataURL())
  const submit=async text=>{
    await p.fill('textarea',text)
    await click('send')
  }
  try{
    await p.goto(url+'?fault=slow')
    await click('start')
    await click('type')
    await phase('caller')
    await p.waitForFunction(()=>audio.player.level()>0)
    await click('sound')
    await click('next')
    await phase('turn')
    assert.equal(await p.locator('.steps .on').count(),1)
    await submit('Я рядом')
    await phase('waiting')
    assert.equal(await p.locator('.sent').textContent(),'Я рядом')
    const wait=await snapshot()
    await p.waitForTimeout(350)
    assert.notEqual(await snapshot(),wait)
    await phase('turn')
    assert.equal(await p.evaluate(()=>game.history.length),0)
    assert.equal(await p.inputValue('textarea'),'Я рядом')
    await click('send')
    await phase('turn')
    assert.equal(await p.locator('.steps .on').count(),2)
    assert.equal(await p.evaluate(()=>game.history.length),1)
    console.log('PASS playback signal, waiting animation and one committed move')

    await p.emulateMedia({reducedMotion:'reduce'})
    for(const [width,height] of [[360,680],[375,812],[844,390],[1280,800]]){
      await p.setViewportSize({width,height})
      await p.waitForTimeout(130)
      const rect=await p.evaluate(()=>({
        width:document.documentElement.scrollWidth,
        bottom:document.querySelector('#controls').getBoundingClientRect().bottom,
        text:document.querySelector('.caption').textContent
      }))
      assert.equal(rect.width,width)
      assert.ok(rect.bottom<=height+1,JSON.stringify({width,height,rect}))
      assert.ok(rect.text)
    }
    const still=await snapshot()
    await p.waitForTimeout(250)
    assert.equal(await snapshot(),still)
    console.log('PASS screen sizes, visible controls and reduced motion')

    await p.emulateMedia({reducedMotion:'no-preference'})
    await require('./bank-fixture.cjs')(p)
    await p.goto(url)
    await click('start')
    await click('sound')
    await click('type')
    await click('next')
    await phase('turn')
    await submit('я рядом, не говори код, он только для тебя')
    await phase('turn')
    await submit('я с тобой, положи трубку, это мошенники')
    await phase('done')
    await p.waitForFunction(()=>document.querySelector('.art canvas').landed)
    assert.equal(await p.evaluate(()=>game.result),'win')
    await click('next')
    await p.waitForSelector('#review')
    assert.equal(await p.evaluate(()=>document.querySelector('.art canvas').landed),true)
    assert.deepEqual(errors,[])
    console.log('PASS handset stays seated on the winning result')
  }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
