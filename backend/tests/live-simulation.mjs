import {chromium} from 'playwright-core'
import {createApp} from '../dist/app.js'
import {config} from '../dist/config.js'
import {openAI} from '../dist/provider.js'
import {labels,response,phrase} from './helpers.mjs'
import assert from 'node:assert/strict'
const cfg=config({APP_MODE:'live',AI_TIMEOUT_MS:'100'})
let calls=0
const fake=openAI('test-only','gpt-6-luna',async(_,options)=>{
  calls++
  const {transcript}=JSON.parse(JSON.parse(options.body).input)
  if(transcript===phrase)return response(labels({care:1,pause:true}))
  return new Promise((_,reject)=>options.signal.addEventListener('abort',()=>reject(Error())))
})
const {app,service}=createApp(cfg,fake)
const url=await app.listen({port:0,host:'127.0.0.1'})
cfg.origins.push(url)
const b=await chromium.launch()
try{
  for(const consent of [false,true]){
    const p=await b.newPage()
    p.setDefaultTimeout(5000)
    p.on('dialog',dialog=>consent?dialog.accept():dialog.dismiss())
    await p.goto(url)
    for(const id of ['sound','start','type','next'])await p.click('#'+id)
    const send=async(text,n)=>{
      await p.fill('textarea',text)
      await p.click('#send')
      await p.waitForFunction(k=>game.history.length===k,n)
      return p.evaluate(()=>[game.trust,game.history.at(-1).source])
    }
    if(!consent){
      assert.deepEqual(await send('Я рядом',1),[34,'offline'])
      assert.equal(calls,0)
    }else{
      assert.deepEqual(await send(phrase,1),[40,'cloud'])
      assert.deepEqual(await send('Не называй код',2),[56,'offline'])
      assert.equal(calls,2)
      assert.equal(service.metrics.timeouts,1)
    }
    await p.close()
  }
  console.log('PASS consent declined, consent granted, simulated Responses API, timeout, single offline commit')
}finally{await b.close();await app.close()}
