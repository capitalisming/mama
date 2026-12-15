import {build} from 'esbuild'
import {readFileSync,writeFileSync,readdirSync} from 'node:fs'
import {join} from 'node:path'
const result=await build({entryPoints:['dist/server.js'],outfile:'dist/run.mjs',platform:'node',format:'esm',
  bundle:true,target:'node24',metafile:true,banner:{js:"import {createRequire as createNodeRequire} from 'node:module'; const require=createNodeRequire(import.meta.url);"}})
const notices=[]
const paths=new Set(Object.keys(result.metafile.inputs).filter(p=>p.startsWith('node_modules/'))
  .map(p=>p.split('/').slice(0,p.split('/')[1].startsWith('@')?3:2).join('/')))
for(const path of paths){
  const file=readdirSync(path).find(name=>/^licen[cs]e(\.\w+)?$/i.test(name))
  if(file)notices.push(path+'\n'+readFileSync(join(path,file),'utf8'))
  else if(path==='node_modules/abstract-logging'){
    const mit=readFileSync('node_modules/zod/LICENSE','utf8')
    notices.push(path+'\nMIT License\nJames Sumners\n'+mit.slice(mit.indexOf('Permission is hereby granted')))
  }else throw Error('Check license for '+path)
}
writeFileSync('dist/NOTICES.txt',notices.join('\n\n'))
