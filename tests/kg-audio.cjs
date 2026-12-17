const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
const serve=require('./server.cjs')
const manifest=require('../voice/ky-clips.json')

;(async()=>{
  const server=await serve(),browser=await chromium.launch()
  const url='http://127.0.0.1:'+server.address().port+'/?lang=ky'
  const {scenarios}=await import('../game/scenarios/index.mjs')
  const errors=[]
  try{
    const run=async(sc,i,missing=false)=>{
      const p=await browser.newPage({viewport:{width:i%2?1366:390,height:850},reducedMotion:'reduce'})
      p.setDefaultTimeout(18000)
      p.on('pageerror',e=>errors.push(e.message))
      const requests=[]
      p.on('request',r=>{if(r.url().includes('/voice/media/'))requests.push(r.url())})
      await p.route('**/game/scenarios/index.mjs',r=>r.fulfill({contentType:'text/javascript',
        body:"import {scenarios} from './index.mjs?catalog';export * from './index.mjs?catalog';export const pickScenario=()=>scenarios["+i+"]"}))
      if(missing)await p.route('**/voice/media/ky/call.mp3',r=>r.abort())
      await p.goto(url)
      await p.waitForSelector('#start')
      await p.evaluate(()=>{
        window.events=[]
        for(const name of ['playback:started','playback:completed','voice:fallback'])
          audio.addEventListener(name,e=>events.push([name,e.detail.caller]))
      })
      const click=id=>p.click('#'+id)
      await click('start');await click('type')
      await p.waitForSelector('#next')
      const name=j=>sc.lines[j][3]||sc.lines[j][0]
      const checkText=async j=>assert.ok((await p.innerText('.caption')).includes(manifest[name(j)].text))
      await checkText(0)
      assert.deepEqual(await p.evaluate(()=>events.map(e=>e[0])),missing?[]:['playback:started','playback:completed'])
      if(missing){
        await click('next')
        await p.waitForSelector('textarea')
        assert.deepEqual(await p.evaluate(()=>events.map(e=>e[0])),['playback:started','playback:completed'])
      }else{
        await click('next')
        await p.waitForSelector('textarea')
        await checkText(1)
        assert.deepEqual(await p.evaluate(()=>events.filter(e=>e[0]==='playback:started').map(e=>e[1])),[true,false])
        assert.equal(await p.locator('#mic,#switch,#test').count(),0)
        await p.fill('textarea','Апа, трубканы кой')
        await click('send')
        await p.waitForFunction(()=>game.history.length===1&&events.length===6)
        const key=await p.evaluate(()=>game.history[0].lineId)
        await checkText(sc.lines.findIndex(l=>l[0]===key))
        assert.deepEqual(await p.evaluate(()=>events.at(-2)),['playback:started',false])
        assert.equal(await p.evaluate(()=>audio.player.loaded),sc.lines.length)
        await click('sound')
        await p.fill('textarea','Мен жанындамын')
        await click('send')
        await p.waitForFunction(()=>game.history.length===2)
        assert.equal(await p.evaluate(()=>events.length),6)
      }
      assert.ok(requests.length&&requests.every(u=>u.includes('/media/ky/')))
      await p.close()
      console.log('PASS',sc.id,missing?'missing MP3, subtitles and recovery':'male opening, mother intro and response, mute')
    }
    for(let i=0;i<scenarios.length;i+=2)
      await Promise.all(scenarios.slice(i,i+2).map((s,j)=>run(s,i+j)))
    await run(scenarios[0],0,true)
    assert.deepEqual(errors,[])
  }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
