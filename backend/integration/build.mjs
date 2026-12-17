import {readFileSync,writeFileSync,mkdirSync,copyFileSync,readdirSync} from 'node:fs'
import {applyPatch,parsePatch} from 'diff'
import {build} from 'esbuild'
import {dirname} from 'node:path'

const pages=process.argv.includes('--pages')
const base=pages?process.env.PUBLIC_API_BASE:''
if(pages&&(!base||!URL.canParse(base)||new URL(base).origin!==base||!base.startsWith('https://')))
  throw Error('PUBLIC_API_BASE must be an exact https origin for Pages')
const dest=pages?'dist/pages/':'dist/site/'
function asset(file){
  mkdirSync(dirname(dest+file),{recursive:true})
  copyFileSync('../'+file,dest+file)
}
for(const file of ['game/engine.mjs','game/balance.json','mama-icon.svg','mama-180.png',
  'mama-192.png','mama-512.png','site.webmanifest','voice/vendor/ru-0.22.tar.gz','voice/vendor/vosk.js'])asset(file)
for(const file of ['game/kyrgyz.mjs','game/ky-advice.mjs','i18n/ky.json'])asset(file)
for(const name of readdirSync('../game/scenarios'))if(name.endsWith('.mjs'))asset('game/scenarios/'+name)
for(const folder of ['ui','voice','voice/media','voice/media/ky']){
  for(const name of readdirSync('../'+folder))if(/^[\w-]+\.(js|mp3)$/.test(name))asset(folder+'/'+name)
}
const targets=new Set(['index.html','game/round.mjs','game/russian.mjs'])
const patch=readFileSync('integration/hybrid.patch','utf8').replaceAll('\r\n','\n')
for(const diff of parsePatch(patch)){
  const path=diff.oldFileName
  if(!targets.delete(path))throw Error('Unexpected integration file')
  const src=readFileSync('../'+path,'utf8').replaceAll('\r\n','\n')
  const result=applyPatch(src,diff,{fuzzFactor:0})
  if(!result)throw Error('Review integration/hybrid.patch for '+path)
  writeFileSync(dest+path,pages&&path==='index.html'?result.replace('__TURN_MODE__','cloud'):result)
}
if(targets.size)throw Error('Missing integration hunks')
await build({entryPoints:['src/client.ts'],bundle:true,minify:true,format:'esm',platform:'browser',
  define:{__TURN_BASE__:JSON.stringify(base)},outfile:dest+'client.mjs',target:'es2024'})
