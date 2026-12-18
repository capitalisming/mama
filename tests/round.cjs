// node tests/round.cjs tests/fixtures [chromium|firefox] [rounds]
const pw = require('playwright-core')
const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
const serve = require('./server.cjs')
const browserName=process.argv[3]||'chromium'
const rounds=Number(process.argv[4]||1)
;(async()=>{
 const app=await serve()
 const b=await (browserName==='msedge' ? pw.chromium.launch({channel:'msedge'}) : pw[browserName].launch())
 try {
  const p=await b.newPage({reducedMotion:'reduce'})
  p.setDefaultTimeout(15000)
  const errors=[], heaps=[]
  p.on('pageerror',e=>{errors.push(e.message); console.log('error',e.message.slice(0,150))})
  p.on('console',m=>{if (m.type()==='error')console.log('console',m.text().slice(0,150))})
  await require('./bank-fixture.cjs')(p)
  await p.goto('http://127.0.0.1:'+app.address().port+'/?audio=1')
  await p.evaluate(async files=>{
    const ctx=window.feed=new AudioContext()
    window.samples=await Promise.all(files.map(s=>ctx.decodeAudioData(Uint8Array.from(atob(s),c=>c.charCodeAt(0)).buffer)))
    window.streams=[]
    Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async()=>{
      const dest=window.dest=ctx.createMediaStreamDestination()
      streams.push(dest.stream)
      return dest.stream
    },configurable:true})
    window.say=i=>{
      const source=ctx.createBufferSource()
      source.buffer=samples[i]
      const gain=ctx.createGain()
      gain.gain.value=.45
      source.connect(gain).connect(dest)
      source.start()
    }
  },[2,4,3,7].map(i=>fs.readFileSync(path.join(process.argv[2],'irina-'+i+'.wav')).toString('base64')))
  console.log(b.version())
  for(let i=0;i<rounds;i++){
    await p.click('#start')
    // This run measures the local model; the page now defaults to the browser's recognition where it exists.
    await p.click('summary');await p.selectOption('#provider','vosk')
    // User decision (18.12): «Ответить голосом» starts the call right after mic permission; no spoken test step.
    await p.click('#test')
    await p.waitForFunction(()=>!document.querySelector('#test'))
    console.log('ready',await p.evaluate(()=>[voiceHealth().clips,voiceHealth().initMs]))
    if(i||rounds>1)await p.click('#skip')
    await p.click('#next')
    if(i||rounds>1)await p.click('#skip')
    for(let n=0;n<4;n++){
      await p.focus('#mic')
      // User decision (18.12): tap-to-talk only; one Space press starts, the next stops (no holding).
      await p.keyboard.press('Space')
      await p.evaluate(n=>new Promise(resolve=>{say(n);setTimeout(resolve,1000*samples[n].duration+60)}),n)
      await p.keyboard.press('Space')
      await p.waitForFunction(n=>game.history.length>n||document.querySelector('textarea')||document.querySelector('#notice')?.textContent,n)
      // Sensitive words trigger the product's manual check. Submit only the actual transcript.
      if(await p.locator('textarea').count()){
        console.log('review',await p.inputValue('textarea'))
        await p.click('#send')
        await p.waitForFunction(n=>game.history.length>n,n)
      }
      const result=await p.evaluate(()=>[game.trust,game.history.length,!!document.querySelector('textarea'),voiceHealth().latest])
      console.log(JSON.stringify(result))
      // Turn 4 names two new actions, and both count.
      assert.equal(result[0],[34,50,66,90][n])
      await p.waitForFunction(()=>!!audio.rows.at(-1)?.playback_started||audio.rows.at(-1)?.review)
      if(rounds>1)await p.click('#skip')
    }
    await p.waitForSelector('#next')
    assert.deepEqual(await p.evaluate(()=>[game.result,streams.length,streams.flatMap(s=>s.getTracks()).filter(t=>t.readyState==='live').length,!!audio.player.ctx]),['win',i+1,0,false])
    await p.click('#next');await p.click('#again')
    await p.waitForTimeout(150)
    assert.equal(p.workers().length,0,'Vosk worker still running after result')
    heaps.push(await p.evaluate(()=>performance.memory?.usedJSHeapSize))
  }
  console.log('heap samples',JSON.stringify(heaps))
  console.log('summary',JSON.stringify(await p.evaluate(()=>voiceHealth().stats)))
  assert.deepEqual(errors,[])
 }finally{await b.close();app.close()}
})().catch(e=>{console.error(e);process.exit(1)})
