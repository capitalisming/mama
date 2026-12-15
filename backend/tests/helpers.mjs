import {config} from '../dist/config.js'
import {createApp} from '../dist/app.js'
export const phrase='Мамуль, я на твоей стороне, притормозим на секундочку.'
export const sample=(overrides={})=>({
  sessionId:crypto.randomUUID(),turnId:crypto.randomUUID(),requestId:crypto.randomUUID(),
  turnNumber:1,locale:'ru',scenarioId:'bank-call',inputMode:'text',transcript:phrase,
  context:{trust:30,mood:'PANICKED',conflict:false,mask:0},...overrides
})
export const labels=(extra={})=>({confidence:'usable',care:0,end:false,pause:false,
  protect:false,verify:false,apology:false,official:false,reason:'none',harm:'none',...extra})
export function setup(t,provider,env={APP_MODE:'mock'}){
  const {app,service}=createApp(config(env),provider)
  t.after(()=>app.close())
  const send=(body=sample(),headers={})=>app.inject({method:'POST',url:'/api/turn',
    headers:{'idempotency-key':body.turnId,...headers},payload:body})
  return {app,service,send}
}
export const response=value=>Response.json({status:'completed',output:[{type:'message',role:'assistant',
  status:'completed',content:[{type:'output_text',text:JSON.stringify(value)}]}]})
