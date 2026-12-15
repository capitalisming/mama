import {analysis,privateInput,turnRequest, type Analysis} from './contracts.js'
declare const __TURN_BASE__:string
const endpoint=(typeof __TURN_BASE__==='string'?__TURN_BASE__:'')+'/api/turn'
export interface Snapshot {
  trust:number
  history:{state:{mask:number,mood:string,conflict:boolean}}[]
}
export type Input={text:string,turnId:number,requestId:number,roundId:number}
type Choice={source:'offline'}|Analysis

// begin/finish own the pending slot. Neither fetch completion nor a timer calls finish.
export function createEvaluator(mode:string, transport:typeof fetch=fetch, deadline=1100){
  const sessionId=crypto.randomUUID()
  let cancelled=false
  let current:AbortController|undefined
  const offline={source:'offline'} as const
  function cancel(){
    cancelled=true
    current?.abort()
  }
  async function evaluate(input:Input,game:Snapshot,voice:boolean):Promise<Choice>{
    if(cancelled||mode==='offline'||privateInput(input.text))return offline
    const state=game.history.at(-1)?.state
    const req=turnRequest.safeParse({
      sessionId,turnId:crypto.randomUUID(),requestId:crypto.randomUUID(),
      turnNumber:input.turnId,inputMode:voice?'voice':'text',scenarioId:'bank-call',
      locale:'ru',transcript:input.text,context:{trust:game.trust,mood:state?.mood??'PANICKED',
        mask:state?.mask??0,conflict:state?.conflict??false}
    })
    if(!req.success)return offline
    const body=req.data
    const c=current=new AbortController()
    const start=performance.now()
    const timer=setTimeout(()=>c.abort(),deadline)
    async function analyze():Promise<Choice>{
      const res=await transport(endpoint,{method:'POST',redirect:'error',signal:c.signal,
        credentials:'omit',headers:{'content-type':'application/json','idempotency-key':body.turnId},
        body:JSON.stringify(body)})
      if(!res.ok){
        const error=(await res.json())?.error
        if(error?.fallbackAllowed===false)throw new Error('CONFLICT')
        return offline
      }
      const parsed=analysis.safeParse(await res.json())
      if(!parsed.success||c.signal.aborted||performance.now()-start>=deadline)return offline
      const a=parsed.data
      if(a.source!==mode||a.turnId!==body.turnId||a.sessionId!==sessionId||
         a.turnNumber!==input.turnId||a.requestId!==body.requestId)return offline
      return a
    }
    try{
      return await Promise.race([analyze(),new Promise<Choice>(resolve=>
        c.signal.addEventListener('abort',()=>resolve(offline),{once:true}))])
    }catch(e){
      if(e instanceof Error && e.message==='CONFLICT')throw e
      return offline
    }finally{
      clearTimeout(timer)
      if(current===c)current=undefined
    }
  }
  return {evaluate,cancel}
}
