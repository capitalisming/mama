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

async function play(page,{id,lines},result){
  const captions=new Map(lines)
  const [protect,verify,unsafe]=advice[id]
  const turns=result==='win'?['Я рядом',protect,'Положи трубку',verify]:[unsafe,'алло','привет','ладно']
  const checkCaption=async key=>assert.equal(await page.textContent('.caption'),'«'+captions.get(key)+'»')
  await page.click('#start')
  await page.click('#type')
  if(result==='win'){
    await page.waitForSelector('.wave.talking')
    await page.click('#sound')
  }
  await page.waitForSelector('#next')
  await checkCaption('call')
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
  await page.click('#again')
  assert.equal(await page.inputValue('#scenario'),id)
  console.log('PASS Pixel 7 '+id+' '+result)
}

;(async()=>{
  const server=await serve(),browser=await chromium.launch()
  try{
    const p=await browser.newPage({...devices['Pixel 7'],reducedMotion:'reduce'})
    p.setDefaultTimeout(15000)
    const errors=[]
    p.on('pageerror',e=>errors.push(e.message))
    p.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
    await p.goto('http://127.0.0.1:'+server.address().port+'/')
    const scenarios=await Promise.all(Object.keys(advice).map(async id=>(await import('../game/scenarios/'+id+'.mjs'))[id]))
    await recordings(p,scenarios)
    assert.equal(await p.inputValue('#scenario'),'bank')
    for(const scenario of scenarios){
      await p.selectOption('#scenario',scenario.id)
      await p.reload()
      assert.equal(await p.inputValue('#scenario'),scenario.id)
      for(const result of ['win','loss'])await play(p,scenario,result)
      assert.deepEqual(errors,[])
    }
  }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exit(1)})
