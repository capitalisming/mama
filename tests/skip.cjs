// Regression: a double tap on #next must not land on #skip (rendered at the same spot) and cut mama's line.
// Runs with sound ON, on a phone viewport (touch) and on desktop. Real audio output is not needed:
// the signal is the engine's own playback events, which fire from the decoded clip schedule.
const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
const serve=require('./server.cjs')

const profiles=[
  ['phone 390x844 touch',{viewport:{width:390,height:844},hasTouch:true,isMobile:true}],
  ['desktop 1280x800',{viewport:{width:1280,height:800}}]
]

async function setup(browser,opts,url){
  const ctx=await browser.newContext({...opts,reducedMotion:'reduce'})
  const p=await ctx.newPage();p.__touch=!!opts.hasTouch
  p.setDefaultTimeout(15000)
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  await p.goto(url+'?fault=mic')
  await p.click('#start')
  await p.click('#test')
  await p.click('#type')
  // Scammer line plays first (sound stays ON). Wait for it to hand over to #next.
  await p.waitForSelector('#next',{timeout:30000})
  await p.evaluate(()=>{
    window.__ev=[]
    const t0=performance.now()
    for(const type of ['playback:started','playback:completed','playback:cancelled'])
      audio.addEventListener(type,e=>__ev.push({type,code:e.detail?.code||null,at:performance.now()-t0}))
  })
  return {p,ctx,errors}
}

// Tap #next at its centre, return the point so the caller can tap the same spot again.
async function tapNext(p){
  const box=await p.locator('#next').boundingBox()
  const pt={x:box.x+box.width/2,y:box.y+box.height/2}
  await tap(p,pt)
  return pt
}
async function tap(p,pt){ await (p.__touch ? p.touchscreen.tap(pt.x,pt.y) : p.mouse.click(pt.x,pt.y)) }

;(async()=>{
  const server=await serve(), browser=await chromium.launch()
  const url='http://127.0.0.1:'+server.address().port+'/'
  let failed=0
  async function check(name,fn){
    try{await fn();console.log('PASS '+name)}
    catch(e){failed++;console.log('FAIL '+name+'\n  '+String(e.message).split('\n').slice(0,6).join('\n  '))}
  }
  try{
    for(const [label,opts] of profiles){
      // 1. Double tap: second tap 250 ms after the first must not cancel mama's turn-1 clip.
      await check(label+': double tap on #next does not cut mama',async()=>{
        const {p,ctx,errors}=await setup(browser,opts,url)
        try{
          const pt=await tapNext(p)
          await p.waitForTimeout(250)
          await tap(p,pt)
          // Mama's clip (intro.mp3) is ~6 s. Observe 3 s: it must have started and nothing may be cancelled.
          await p.waitForTimeout(3000)
          const ev=await p.evaluate(()=>__ev)
          assert.ok(ev.some(e=>e.type==='playback:started'),'mama playback never started: '+JSON.stringify(ev))
          assert.deepEqual(ev.filter(e=>e.type==='playback:cancelled'),[],'mama playback was cancelled: '+JSON.stringify(ev))
          assert.equal(await p.locator('textarea').count(),0,'text input appeared while mama was still speaking')
          assert.deepEqual(errors,[])
        }finally{await ctx.close()}
      })
      // 2. A deliberate click on #skip well after it appears still skips.
      await check(label+': deliberate #skip after 1.5 s still stops speech',async()=>{
        const {p,ctx}=await setup(browser,opts,url)
        try{
          await tapNext(p)
          await p.waitForSelector('#skip')
          await p.waitForTimeout(1500)
          assert.equal(await p.locator('textarea').count(),0,'input already visible before the deliberate skip')
          await p.click('#skip')
          await p.waitForSelector('textarea',{timeout:3000})
          const ev=await p.evaluate(()=>__ev)
          assert.ok(ev.some(e=>e.type==='playback:cancelled'||e.type==='playback:completed'),'speech did not stop: '+JSON.stringify(ev))
        }finally{await ctx.close()}
      })
    }
  }finally{await browser.close();server.close()}
  if(failed){console.log(failed+' check(s) failed');process.exit(1)}
})().catch(e=>{console.error(e);process.exit(1)})
