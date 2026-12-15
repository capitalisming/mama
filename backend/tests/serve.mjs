// Preload for unmodified repository browser suites. Swap only their static test host.
import {createRequire} from 'node:module'
import {createApp} from '../dist/app.js'
import {config} from '../dist/config.js'
import {mock} from '../dist/provider.js'
const require=createRequire(import.meta.url)
const path=require.resolve('../../tests/server.cjs')
require(path)
require.cache[path].exports=async()=>{
  const cfg=config({APP_MODE:'mock'})
  const {app,service}=createApp(cfg,mock)
  cfg.origins.push(await app.listen({port:0,host:'127.0.0.1'}))
  return {address:()=>app.server.address(),close:()=>{
    console.log('Hybrid metrics',JSON.stringify(service.metrics))
    return app.close()
  }}
}
