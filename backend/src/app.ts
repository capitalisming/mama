import Fastify, {type FastifyReply} from 'fastify'
import {createReadStream,readFileSync,readdirSync} from 'node:fs'
import {randomUUID} from 'node:crypto'
import {extname} from 'node:path'
import {config} from './config.js'
import {turnRequest} from './contracts.js'
import {failure,Failure,type Code} from './errors.js'
import {openAI,mock,type Provider} from './provider.js'
import {Service} from './service.js'

export function createApp(cfg=config(), adapter?:Provider) {
  const app=Fastify({bodyLimit:8192,logger:false,requestTimeout:5000,genReqId:()=>randomUUID()})
  const provider=adapter??(cfg.APP_MODE==='mock'?mock:cfg.APP_MODE==='live' && cfg.OPENAI_API_KEY?
    openAI(cfg.OPENAI_API_KEY,cfg.OPENAI_MODEL):undefined)
  const service=new Service(cfg,provider)
  const metrics=service.metrics
  const interval=setInterval(()=>service.sweep(),60000).unref()
  app.addHook('onClose',async()=>{clearInterval(interval);service.shutdown()})
  app.addHook('onRequest',async(req,reply)=>{
    reply.header('Cache-Control','no-store').header('X-Content-Type-Options','nosniff')
    if(!req.url.startsWith('/api/'))return
    const origin=req.headers.origin
    reply.header('Vary','Origin')
    if(origin && !cfg.origins.includes(origin))throw new Failure('ACCESS_DENIED')
    if(origin)reply.header('Access-Control-Allow-Origin',origin)
  })
  app.options('/api/turn',async(_,reply)=>reply.header('Access-Control-Allow-Headers','Content-Type, Idempotency-Key')
    .header('Access-Control-Allow-Methods','POST').code(204).send())
  function fail(reply:FastifyReply,code:Code,id:string){
    const {status,body}=failure(code,id)
    metrics.errors++
    if(body.error.fallbackAllowed)metrics.fallbackRequested++
    if(status===429)reply.header('Retry-After',60)
    return reply.code(status).send(body)
  }
  app.setErrorHandler((e,req,reply)=>{
    const status=(e as {statusCode?:number}).statusCode
    return fail(reply,e instanceof Failure?e.code:status===413?'TOO_LARGE':status===415?'UNSUPPORTED_MEDIA':
      status===400?'INVALID_REQUEST':'INTERNAL_ERROR',req.id)
  })
  app.setNotFoundHandler((req,reply)=>{
    const {status,body}=failure('NOT_FOUND',req.id)
    return reply.code(status).send(body)
  })
  app.get('/health',async()=>({status:'ok'}))
  app.get('/ready',async(_,reply)=>{
    if(cfg.APP_MODE==='live'&&!provider)return reply.code(503).send({status:'unavailable'})
    return {status:'ok'}
  })
  app.get('/api/health',async()=>service.health())
  app.post('/api/turn',async(req,reply)=>{
    const start=performance.now()
    metrics.requests++
    const result=turnRequest.safeParse(req.body)
    metrics.validationMs+=performance.now()-start
    let event='turn.result.ready'
    const id=result.success?result.data.requestId:req.id
    try{
      if(!result.success)throw new Failure('INVALID_REQUEST')
      const data=result.data
      if(req.headers['idempotency-key']!==data.turnId)throw new Failure('KEY_CONFLICT')
      const output=await service.analyze(data,req.ip)
      metrics.success++
      return output
    }catch(e){
      const code=e instanceof Failure?e.code:'INTERNAL_ERROR'
      event=code
      return fail(reply,code,id)
    }finally{
      const elapsedMs=performance.now()-start
      metrics.totalMs+=elapsedMs
      if(cfg.LOG_EVENTS==='true')console.info(JSON.stringify({event,elapsedMs,requestId:id,metrics}))
    }
  })

  // Only public files selected by the integration build are routable.
  const root=new URL('./site/',import.meta.url)
  const types:Record<string,string>={'.js':'text/javascript','.mjs':'text/javascript','.json':'application/json',
    '.mp3':'audio/mpeg','.gz':'application/gzip','.svg':'image/svg+xml','.png':'image/png',
    '.webmanifest':'application/manifest+json'}
  const html=readFileSync(new URL('index.html',root),'utf8').replace('__TURN_MODE__',service.health().mode)
  for (const path of ['/','/index.html'])app.get(path,async(_,reply)=>reply.type('text/html; charset=utf-8').send(html))
  for (const path of readdirSync(root,{recursive:true,encoding:'utf8'})){
    const type=types[extname(path)]
    if(!type)continue
    const route=path.replaceAll('\\','/')
    const file=new URL(route,root)
    app.get('/'+route,async(_,reply)=>reply.header('Cache-Control','no-cache').type(type).send(createReadStream(file)))
  }
  return {app,service}
}
