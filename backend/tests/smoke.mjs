const base='http://127.0.0.1:'+(process.env.PORT||8787)
const health=await (await fetch(base+'/api/health')).json()
console.log(health)
const live=process.argv.includes('--live')
if((health.mode==='cloud')!==live)throw Error('Use --live only for one paid cloud test with cloud configured')
const data={
  sessionId:crypto.randomUUID(),turnId:crypto.randomUUID(),requestId:crypto.randomUUID(),
  turnNumber:1,locale:'ru',scenarioId:'bank-call',inputMode:'text',
  transcript:'Мамуль, я на твоей стороне, притормозим на секундочку.',
  context:{trust:30,mood:'PANICKED',conflict:false,mask:0}
}
const start=performance.now()
const r=await fetch(base+'/api/turn',{method:'POST',headers:{'content-type':'application/json',
  'idempotency-key':data.turnId},body:JSON.stringify(data)})
const body=await r.json()
console.log({status:r.status,ms:performance.now()-start,code:body.error?.code,source:body.source})
if(health.mode==='offline'){
  if(body.error?.code!=='AI_NOT_CONFIGURED'||!body.error.fallbackAllowed)throw Error('Expected offline recovery')
}else if(body.turnId!==data.turnId||body.source!==health.mode||!body.evaluation?.pause||!body.evaluation?.care){
  throw Error('Unexpected semantic result')
}
