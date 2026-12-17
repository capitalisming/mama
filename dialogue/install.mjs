import {execFileSync} from 'node:child_process'
import {mkdirSync,createReadStream,renameSync,existsSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {join} from 'node:path'
const cwd=join(import.meta.dirname,'runtime')
mkdirSync(cwd,{recursive:true})
async function download(url,name,expected){
 const dst=join(cwd,name)
 if(existsSync(dst))return
 const tmp=dst+'.part'
 execFileSync('curl.exe',['-fL','--retry','2','-o',tmp,url],{stdio:'inherit'})
 const digest=createHash('sha256')
 for await(const part of createReadStream(tmp))digest.update(part)
 if(digest.digest('hex')!==expected)throw Error('Checksum mismatch: '+name)
 renameSync(tmp,dst)
}
if(!existsSync(join(cwd,'bin','llama-server.exe'))){
 await download('https://github.com/ggml-org/llama.cpp/releases/download/b13335/llama-b13335-bin-win-vulkan-x64.zip','llama.zip','fa8d292503cb37e6962828649550eeef45418c5ebb31a8503a1fef11199174cf')
 execFileSync('powershell.exe',['-NoProfile','-Command','Expand-Archive -LiteralPath llama.zip -DestinationPath bin -Force'],{cwd,stdio:'inherit'})
}
await download('https://huggingface.co/t-tech/T-lite-it-2.1-GGUF/resolve/fc10186e59064c2e74f59c3d5dbce233931b3b81/T-lite-it-2.1-Q4_K_M.gguf','t-lite.gguf','68c75f5940c36baca18113058ad3d55f6d1d3e1123a8053bb4bba8481805c960')
