// Kyrgyz (and mixed Kyrgyz–Russian) advice → canonical Russian phrases the rule parser already scores.
// Each matched piece is replaced in place by a private-use marker, so a later pair cannot eat it or skip
// over it; then markers become the Russian phrases. Unmatched words stay, so mixed speech still works.
import pairs from './ky-advice.mjs'
import {normalize} from './russian.mjs'

const marker=0xE100
const compiled=pairs.map(([src,canon])=>[new RegExp('(?<![\\p{L}\\p{N}])(?:'+src+')(?![\\p{L}\\p{N}])','giu'),canon])

// Several patterns also accept Russian verbs with Kyrgyz objects ("кодду не говори").
// A Russian-only match, an address ("апа") or a polite filler is not Kyrgyz advice.
const filler=new Set(['мама','пожалуйста','вот','что'])
const russianVerb=/(?:^| )(?:скажи|назови|продиктуй|диктуй|сообщи|сообщай|говори|называй|переводи|переведи|скинь|скидывай|отправь|отправляй|скачай|установи|позвони|звони|набери|позвоним|наберем|позвоню|наберу|проверь|проверю|положи|брось|сбрось|клади|взломали)(?: |$)/u
const kyrgyzObject=/(?:^| )(?:кодду|кодун|смстеги|акча[а-яөүң]*|карт[а-я]*га|банкка|номерге|тиркеме[а-яөүң]*|трубканы|телефонду|уулу[ңн]а|досу[ңн]а|аларга|[өо]з[үу][ңн])(?: |$)/u

export function bridge(text,requireKyrgyz=false){
  let t=normalize(text)
  const out=[]
  let matched=false
  for(const [re,canon] of compiled)t=t.replace(re,part=>{
    if(!filler.has(canon)&&(!russianVerb.test(part)||kyrgyzObject.test(part)))matched=true
    out.push(canon)
    return ' '+String.fromCharCode(marker+out.length-1)+' '
  })
  if(requireKyrgyz&&!matched)return ''
  return t.replace(/[-]/gu,c=>out[c.charCodeAt(0)-marker]).replace(/\s+/g,' ').trim()
}
