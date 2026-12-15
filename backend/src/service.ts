import {createHash} from 'node:crypto'
import {performance} from 'node:perf_hooks'
import {evaluation,privateInput,type Analysis,type TurnRequest} from './contracts.js'
import {Failure} from './errors.js'
import type {Provider} from './provider.js'
import type {Config} from './config.js'

type Result = Pick<Analysis,'source'|'evaluation'>
type Entry = {hash:string,expires:number,result:Promise<Result>}
export class Service {
  private cache=new Map<string,Entry>()
  private active=new Map<string,AbortController>()
  private rates=new Map<string,{until:number,n:number}>()
  private failures=0
  private cooldown=0
  private probe=false
  private last:'ok'|'failed'|'unknown'='unknown'
  readonly metrics={requests:0,success:0,errors:0,replays:0,timeouts:0,cancelled:0,
    fallbackRequested:0,providerCalls:0,providerMs:0,validationMs:0,totalMs:0}
  constructor(private cfg:Config,private provider:Provider|undefined){}
  health(){
    const cloud=this.provider?.source==='cloud'
    return {status:'ok',mode:this.provider?.source??'offline',configured:cloud,
      cloudAI:cloud?this.last:'not_configured',lastOperation:this.last,
      circuit:!this.provider?'disabled':this.cooldown>Date.now()?'temporarily_unavailable':
        this.cooldown?'recovering':this.failures?'degraded':'healthy',
      active:this.active.size}
  }
  sweep(){
    const now=Date.now()
    for(const [k,v] of this.cache) if(v.expires<=now)this.cache.delete(k)
    for(const [k,v] of this.rates) if(v.until<=now)this.rates.delete(k)
  }
  shutdown(){
    for(const c of this.active.values())c.abort(new Failure('REQUEST_CANCELLED'))
    this.cache.clear()
    this.rates.clear()
  }
  private checkRate(key:string,limit:number){
    let r=this.rates.get(key)
    if(!r||r.until<=Date.now()){
      if(this.rates.size>=8192)throw new Failure('RATE_LIMITED')
      r={until:Date.now()+60000,n:0}
      this.rates.set(key,r)
    }
    if(++r.n>limit)throw new Failure('RATE_LIMITED')
  }
  async analyze(req:TurnRequest,ip:string):Promise<Analysis>{
    const {sessionId,turnId,turnNumber,requestId,transcript,context,inputMode}=req
    if(privateInput(transcript))throw new Failure('LOCAL_ONLY')
    if(!this.provider)throw new Failure('AI_NOT_CONFIGURED')
    const key=sessionId+'/'+turnId
    const hash=createHash('sha256').update(JSON.stringify([turnNumber,transcript,context,inputMode])).digest('hex')
    let entry=this.cache.get(key)
    if(entry&&entry.expires>Date.now()){
      if(hash!==entry.hash)throw new Failure('KEY_CONFLICT')
      this.metrics.replays++
    }else{
      if(this.active.has(sessionId))throw new Failure('TURN_IN_PROGRESS')
      if(this.cache.size>=4096)this.sweep()
      if(this.active.size>=this.cfg.MAX_LIVE_JOBS || this.cache.size>=4096) throw new Failure('RATE_LIMITED')
      if(this.cooldown>Date.now()||this.probe)throw new Failure('AI_UNAVAILABLE')
      this.checkRate('s'+sessionId,12)
      this.checkRate('ip'+createHash('sha256').update(ip).digest('hex'),120)
      const controller=new AbortController()
      this.active.set(sessionId,controller)
      const result=this.run(this.provider,req,controller).finally(()=>this.active.delete(sessionId))
      // Share even a rejected promise. Replaying a failed operation must not cause a second bill.
      entry={hash,expires:Date.now()+1800000,result}
      this.cache.set(key,entry)
    }
    return {sessionId,turnId,turnNumber,requestId,...await entry.result}
  }
  private async run(provider:Provider, req:TurnRequest, c:AbortController):Promise<Result>{
    const started=performance.now()
    const {signal}=c
    const probe=this.cooldown!==0
    if(probe)this.probe=true
    const timer=setTimeout(()=>c.abort(new Failure('AI_TIMEOUT')),this.cfg.AI_TIMEOUT_MS)
    this.metrics.providerCalls++
    try{
      const {context,turnNumber,transcript}=req
      const value=await Promise.race([
        provider.evaluate({context,turnNumber,transcript},signal),
        new Promise<never>((_,reject)=>signal.addEventListener('abort',()=>reject(signal.reason),{once:true}))
      ])
      if(performance.now()-started>=this.cfg.AI_TIMEOUT_MS)throw new Failure('AI_TIMEOUT')
      const check=performance.now()
      const parsed=evaluation.safeParse(value)
      this.metrics.validationMs+=performance.now()-check
      if(!parsed.success)throw new Failure('AI_INVALID_RESPONSE')
      this.last='ok'
      if(probe||!this.cooldown)this.cooldown=this.failures=0
      return {source:provider.source,evaluation:parsed.data}
    }catch(e){
      const err=signal.aborted?signal.reason:e instanceof Failure?e:new Failure('AI_UNAVAILABLE')
      this.last='failed'
      if(err.code==='AI_TIMEOUT')this.metrics.timeouts++
      if(err.code==='REQUEST_CANCELLED')this.metrics.cancelled++
      if(provider.source==='cloud' && (++this.failures>=3 || err.code==='PROVIDER_QUOTA_EXCEEDED'))
        this.cooldown=Date.now()+30000
      throw err
    }finally{
      if(probe)this.probe=false
      clearTimeout(timer)
      this.metrics.providerMs+=performance.now()-started
    }
  }
}
