// Kyrgyz (and mixed Kyrgyz–Russian) advice → canonical Russian phrases the rule parser already scores.
// Each matched piece is replaced in place by a private-use marker, so a later pair cannot eat it or skip
// over it; then markers become the Russian phrases. Unmatched words stay, so mixed speech still works.
import pairs from './ky-advice.mjs'
import {normalize} from './russian.mjs'

const marker=0xE100
const compiled=pairs.map(([src,canon])=>[new RegExp('(?<![\\p{L}\\p{N}])(?:'+src+')(?![\\p{L}\\p{N}])','giu'),canon])

export function bridge(text){
  let t=normalize(text)
  const out=[]
  for(const [re,canon] of compiled)t=t.replace(re,()=>{out.push(canon);return ' '+String.fromCharCode(marker+out.length-1)+' '})
  return t.replace(/[-]/gu,c=>out[c.charCodeAt(0)-marker]).replace(/\s+/g,' ').trim()
}
