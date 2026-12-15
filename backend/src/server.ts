import {config} from './config.js'
import {createApp} from './app.js'
const cfg=config()
const {app,service}=createApp(cfg)
const address=await app.listen({host:cfg.HOST,port:cfg.PORT})
console.info(address, service.health().mode)
for(const signal of ['SIGINT','SIGTERM'])process.once(signal,async()=>{
  service.shutdown()
  await app.close()
})
