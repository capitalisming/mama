// node tests/kg-dialogue.cjs — verify the spoken retry, editable draft and same-turn correction.
const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
const serve=require('./server.cjs')
const {extraLines}=require('../i18n/ky.json')
;(async()=>{
  const server=await serve(),browser=await chromium.launch()
  try{
    const url='http://127.0.0.1:'+server.address().port+'/?lang=ky'
    for(const sound of [false,true]){
      const p=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'})
      const errors=[],media=[]
      p.setDefaultTimeout(18000)
      p.on('pageerror',e=>errors.push(e.message))
      p.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
      p.on('request',r=>{if(r.url().endsWith('.mp3'))media.push(r.url())})
      await require('./bank-fixture.cjs')(p)
      await p.goto(url)
      await p.click('#sound')
      await p.click('#start')
      await p.click('#type')
      await p.click('#next')
      await p.waitForSelector('textarea')
      await p.evaluate(()=>{
        window.spoken=[]
        audio.addEventListener('playback:started',e=>spoken.push(e.detail.caller))
        audio.addEventListener('voice:fallback',()=>spoken.push('fallback'))
      })
      if(sound)await p.click('#sound')
      const snapshot=()=>p.evaluate(()=>round.read())
      const send=async text=>{
        await p.fill('textarea',text)
        await p.click('#send')
      }
      for(const [text,clip] of [['Апа, положи трубку','language'],['Мен түшүнбөй жатам','clarify']]){
        const before=await snapshot()
        await send(text)
        await p.waitForFunction(line=>document.querySelector('.caption').textContent.includes(line),extraLines[clip])
        await p.waitForSelector('textarea')
        assert.equal(await p.inputValue('textarea'),text)
        assert.deepEqual(await snapshot(),before)
        assert.equal(await p.getAttribute('.call','data-turn'),'0')
        assert.equal(await p.locator('.delta').count(),0)
        assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=390))
        if(sound)assert.ok(media.some(u=>u.endsWith('/ky/'+clip+'.mp3')))
      }
      assert.deepEqual(await p.evaluate(()=>spoken),sound?[false,false]:[])
      if(sound)await p.click('#sound')
      await send('Апа, трубканы коюңузчу')
      await p.waitForFunction(()=>game.history.length===1)
      const before=await snapshot()
      assert.equal(before.history[0].x.action,'end')
      await send('Скажи код')
      await p.waitForFunction(line=>document.querySelector('.caption').textContent.includes(line),extraLines.language)
      assert.deepEqual(await snapshot(),before)
      assert.equal(await p.locator('.delta').count(),0)
      await send('Кодду эч кимге айтпаңыз')
      await p.waitForFunction(()=>game.history.length===2)
      assert.equal((await snapshot()).history[1].x.action,'protect')
      await p.waitForSelector('textarea')
      if(sound)await p.click('#sound')
      await send('Апа, алар эмне дешет?')
      const clip='bank-requestQuestion'
      await p.waitForFunction(line=>document.querySelector('.caption').textContent.includes(line),extraLines[clip])
      await p.waitForSelector('textarea')
      assert.equal((await snapshot()).history[2].reply,extraLines[clip])
      if(sound){
        assert.ok(media.some(u=>u.endsWith('/ky/'+clip+'.mp3')))
        assert.deepEqual(await p.evaluate(()=>spoken),[false,false,false])
      }
      assert.deepEqual(errors,[])
      await p.close()
      console.log('PASS KG correction at 390x844, '+(sound?'voiced':'muted'))
    }
  }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
