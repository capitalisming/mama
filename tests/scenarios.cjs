// Pixel 7, typed answers and local recordings. No microphone or network service required.
const assert=require('node:assert/strict')
const {chromium,devices}=require('playwright-core')
const serve=require('./server.cjs')

const advice={
  bank:['Не называй код','Сама позвони в банк','Скажи им код'],
  relative:['Ничего не переводи','Позвони сыну сама','Переведи им деньги'],
  police:['Не переводи деньги на безопасный счёт','Набери 102','Переведи всё на безопасный счёт'],
  delivery:['Не называй код из СМС','Проверь заказ в приложении маркетплейса','Продиктуй код курьеру'],
  friend:['Не отправляй деньги на карту','Позвони другу сама','Скинь деньги на карту'],
}

async function recordings(page,scenarios){
  const clips=new Map()
  for(const {id,lines} of scenarios){
    const keys=new Set()
    for(const [key,text,profile,clipId] of lines){
      assert.ok(key&&text&&profile,id+' incomplete line')
      assert.ok(!keys.has(key),id+' duplicate line '+key)
      keys.add(key)
      const clip=clipId||key
      if(clips.has(clip))assert.equal(clips.get(clip),text,'different captions share '+clip)
      clips.set(clip,text)
    }
  }
  await page.evaluate(async ids=>{
    const context=new OfflineAudioContext(1,1,24000)
    for(const id of ids){
      const response=await fetch('./voice/media/'+id+'.mp3')
      if(!response.ok)throw Error('Missing clip '+id)
      const buffer=await context.decodeAudioData(await response.arrayBuffer())
      if(!buffer.duration)throw Error('Empty clip '+id)
    }
  },[...clips.keys()])
  console.log('PASS decoded '+clips.size+' recordings')
}

const lastCall=page=>page.evaluate(()=>sessionStorage.getItem('mama-last-scenario'))
const nextDraw=(page,value)=>page.evaluate(n=>{Math.random=()=>n},value)

async function play(page,{id,lines},result,draw){
  const captions=new Map(lines)
  const [protect,verify,unsafe]=advice[id]
  const turns=result==='win'?['Я рядом',protect,'Положи трубку',verify]:[unsafe,'алло','привет','ладно']
  const checkCaption=async key=>assert.equal(await page.textContent('.caption'),'«'+captions.get(key)+'»')
  if(result==='win'&&await page.getAttribute('#sound','title')==='Включить звук')await page.click('#sound')
  await page.click('#start')
  await page.click('#type')
  if(result==='win'){
    await page.waitForSelector('.session.speaking .art canvas')
    await page.waitForFunction(()=>audio.player.level()>0)
    const first=await page.locator('.session .art canvas').evaluate(canvas=>canvas.toDataURL())
    await page.waitForFunction(frame=>document.querySelector('.session .art canvas').toDataURL()!==frame,first,{timeout:2000})
    await page.click('#sound')
  }
  await page.waitForSelector('#next')
  await checkCaption('call')
  assert.equal(await lastCall(page),id)
  await page.click('#next')
  await page.waitForSelector('textarea')
  await checkCaption('intro')
  for(const [index,text] of turns.entries()){
    await page.fill('textarea',text)
    await page.click('#send')
    await page.waitForFunction(n=>game.history.length===n,index+1)
    const turn=await page.evaluate(()=>game.history.at(-1))
    await checkCaption(turn.lineId)
    if(index===0&&result==='loss')assert.equal(turn.x.harm,'unsafe')
  }
  await page.waitForSelector('#next')
  assert.equal(await page.getAttribute('.call','data-result'),result)
  await page.click('#next')
  await nextDraw(page,draw)
  await page.click('#again')
  assert.equal(await lastCall(page),id)
  assert.equal(await page.locator('#scenario').count(),0)
  console.log('PASS Pixel 7 '+id+' '+result)
}

;(async()=>{
  const server=await serve(),browser=await chromium.launch()
  try{
    const p=await browser.newPage({...devices['Pixel 7'],reducedMotion:'no-preference'})
    p.setDefaultTimeout(15000)
    const errors=[]
    p.on('pageerror',e=>errors.push(e.message))
    p.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
    await p.addInitScript(()=>{
      localStorage.setItem('mama-scenario','friend')
      Math.random=()=>0
    })
    await p.goto('http://127.0.0.1:'+server.address().port+'/')
    const {scenarios}=await import('../game/scenarios/index.mjs')
    assert.deepEqual(scenarios.map(s=>s.id).sort(),Object.keys(advice).sort())
    await p.waitForSelector('#start')
    assert.equal(await p.locator('#scenario').count(),0)
    const home=await p.innerText('main')
    for(const item of scenarios){
      assert.ok(!home.includes(item.title),item.id+' title exposed on home screen')
      assert.ok(!home.includes(item.lines[0][1]),item.id+' caller exposed on home screen')
    }
    await recordings(p,scenarios)
    await p.click('#start')
    await nextDraw(p,.99)
    await p.click('#back')
    assert.equal(await lastCall(p),null,'preflight does not count as a call')

    // Walk the catalogue twice. The next item shifts one place left when the current one is excluded.
    for(const result of ['win','loss']){
      if(result==='loss'){
        await p.reload()
        await p.click('#sound')
      }
      for(const [i,scenario] of scenarios.entries()){
        const draw=i===scenarios.length-1?0:(i+.5)/(scenarios.length-1)
        await play(p,scenario,result,draw)
        assert.deepEqual(errors,[])
      }
    }

    // Draw zero repeatedly. Each reload and confirmed interruption must exclude the last real call.
    async function begin(expected){
      await p.click('#start')
      await p.click('#type')
      assert.equal(await p.textContent('.caption'),'«'+expected.lines[0][1]+'»')
      assert.equal(await lastCall(p),expected.id)
    }
    await begin(scenarios[0])
    await p.reload()
    await p.click('#sound')
    await begin(scenarios[1])
    await p.click('#quit')
    await p.click('#end')
    assert.equal(await lastCall(p),scenarios[1].id)
    await begin(scenarios[0])
    await p.click('#quit')
    await p.click('#end')
    await begin(scenarios[1])
    assert.deepEqual(errors,[])
    console.log('PASS no repeat after reload or interruption, no redraw on preflight return')
  }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exit(1)})
