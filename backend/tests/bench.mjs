import {createApp} from '../dist/app.js'
import {config} from '../dist/config.js'
import {createEvaluator} from '../dist/client.js'
import {createRound} from '../dist/site/game/round.mjs'
import voice from '../../voice/lines.js'
import {sample,labels} from './helpers.mjs'
import {openAI} from '../dist/provider.js'
import {setTimeout as delay} from 'node:timers/promises'
import assert from 'node:assert/strict'

function stats(times){
  const x=times.sort((a,b)=>a-b)
  const pct=q=>x[Math.ceil(q*x.length)-1]
  return {n:x.length,min:x[0],p50:pct(.5),p95:pct(.95),max:x.at(-1),mean:x.reduce((a,b)=>a+b,0)/x.length}
}
const rss=()=>process.memoryUsage().rss/1048576
for(const [mode,width] of [['turn',1],['parallel',8],['replay',1],['invalid',1]]){
  const {app,service}=createApp(config({APP_MODE:'mock'}))
  const url=await app.listen({port:0,host:'127.0.0.1'})
  const before=rss()
  const times=[]
  const first=sample()
  async function hit(body){
    const start=performance.now()
    const r=await fetch(url+'/api/turn',{method:'POST',headers:{'content-type':'application/json',
      'idempotency-key':body.turnId},body:JSON.stringify(body)})
    const data=await r.json()
    times.push(performance.now()-start)
    if(mode==='invalid')assert.equal(r.status,400)
    else{
      assert.equal(r.status,200)
      assert.equal(data.turnId,body.turnId)
      assert.equal(data.sessionId,body.sessionId)
      assert.equal(data.source,'mock')
    }
  }
  try{
    await hit(mode==='invalid'?sample({transcript:''}):first)
    const cold=times.pop()
    for(let i=0;i<104/width;i++)await Promise.all(Array.from({length:width},()=>
      hit(mode==='replay'?first:mode==='invalid'?sample({transcript:''}):sample())))
    const m=service.metrics
    assert.equal(service.health().active,0)
    console.log(JSON.stringify({mode,width,cold,...stats(times),before,after:rss(),...m}))
  }finally{await app.close()}
}
for(const [mode,evaluate] of Object.entries({
  immediate:async()=>{throw Error()},
  delayed:async()=>{await delay(25);throw Error()},
  timeout:async()=>new Promise(()=>{}),
  json:openAI('test-only','gpt-6-luna',async()=>new Response('{')).evaluate,
  late:async()=>{await delay(1000);return labels({end:true})},
  missing:null
})){
  const provider=evaluate?{source:'mock',evaluate}:undefined
  const {app,service}=createApp(config({APP_MODE:'live'}),provider)
  const url=await app.listen({port:0,host:'127.0.0.1'})
  const times=[]
  const rounds=[]
  try{
    for(let i=0;i<5;i++){
      const r=createRound(i,voice.bankLines)
      rounds.push(r)
      const input={text:'Я рядом',turnId:1,roundId:i,requestId:1,confirmed:true}
      assert.equal(r.begin(input),'READY')
      const client=createEvaluator('mock',(path,opts)=>fetch(url+path,opts))
      const start=performance.now()
      const choice=await client.evaluate(input,r.read(),false)
      assert.equal(choice.source,'offline')
      assert.equal(r.finish(input,false,choice).game.trust,34)
      times.push(performance.now()-start)
      assert.equal(r.finish(input).status,'STALE')
    }
    if(mode==='late')await delay(200)
    for(const r of rounds)assert.equal(r.read().history.length,1)
    assert.equal(service.health().active,0)
    console.log(JSON.stringify({mode,...stats(times),timeouts:service.metrics.timeouts}))
  }finally{await app.close()}
}
