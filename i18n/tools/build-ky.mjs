// Builds i18n/ky.json from ky-data.mjs and the live Russian sources of mama-orch.
import fs from 'node:fs'
import {createRequire} from 'node:module'
import * as D from './ky-data.mjs'
const ROOT=decodeURI(new URL('../../',import.meta.url).pathname).replace(/^\/(?=[A-Za-z]:)/,'')
const url=p=>new URL('../../'+p,import.meta.url).href
const require=createRequire(import.meta.url)
const {bankLines}=require(ROOT+'voice/lines.js')
const {scenarios}=await import(url('game/scenarios/index.mjs'))

const exact={},problems=[]
const put=(ru,ky,where)=>{
  if(typeof ky!=='string'||!ky){problems.push('MISSING '+where+' :: '+ru);return}
  if(exact[ru]!==undefined&&exact[ru]!==ky)problems.push('CONFLICT '+where+' :: '+ru+' :: '+exact[ru]+' <> '+ky)
  exact[ru]=ky
}
const wrap=(ru,ky,where)=>{put(ru,ky,where);put('«'+ru+'»','«'+ky+'»',where+'«»')}
const lowerFirst=s=>s[0].toLowerCase()+s.slice(1)

for(const [ru,ky] of Object.entries(D.exact))put(ru,ky,'exact')
for(const [key,ru] of bankLines)wrap(ru,D.lines[key],'line '+key)
for(const [ru,ky] of Object.entries(D.moods)){put(ru,ky,'mood');put(ru.toLowerCase(),ky.toLowerCase(),'mood-lc')}
for(const [ru,ky] of Object.entries(D.labels))put(ru,ky,'label')
for(const [ru,ky] of Object.entries(D.focus)){put(ru,ky,'focus');put(lowerFirst(ru),lowerFirst(ky),'focus-lc');put(ru+'.',ky+'.','focus.')}
const suffix=' Ход ещё не сделан.',kySuffix=' '+D.exact['Ход ещё не сделан.']
const spent=' Ход потрачен, доверие не изменилось.',kySpent=' '+D.exact['Ход потрачен, доверие не изменилось.']
const noPoints=' Другие баллы за эту реплику не начисляются.',kyNoPoints=' '+D.exact['Другие баллы за эту реплику не начисляются.']
// fixed review texts and the off-topic "why" built from them
for(const ru of ['Это не про звонок.','Не удалось понять совет. Скажи короче или уточни текст.']){
  put(ru+suffix,D.exact[ru]+kySuffix,'review');put(ru+spent,D.exact[ru]+kySpent,'offtopic')
}
put('Неясно, где слова звонящего. Скажи только свой совет маме.'+spent,D.exact['Неясно, где слова звонящего. Скажи только свой совет маме.']+kySpent,'offtopic')
put('Добавь реплику словами.'+spent,D.exact['Добавь реплику словами.']+kySpent,'offtopic')
for(const ru of ['Обидные слова помешали маме услышать просьбу.','Давление усилило тревогу. Оставь маме право решить самой.'])
  put(ru+noPoints,D.exact[ru]+kyNoPoints,'harm-why')
for(const d of ['Доверие выросло','Доверие снизилось','Без изменений'])put(d+'.',D.exact[d]+'.','diff.')

const edgeRu='До 80% не хватило совсем немного, но главное сделано: мама положила трубку и сберегла код или деньги. Побудь с ней рядом. '
const lostRu=['В такой ситуации легко растеряться.','В этот раз до цели в 80% не хватило доверия.'],lostTail='Давай посмотрим, что можно сказать иначе.'
for(const s of scenarios){
  const k=D.scenarios[s.id],money=s.protection==='отказ от перевода',c=money?D.common.money:D.common.code
  if(!k){problems.push('NO SCENARIO '+s.id);continue}
  put(s.title,k.title,s.id+' title');put(s.success,k.success,s.id+' success');put(s.warning,k.warning,s.id+' warning')
  for(const f of ['protection','focus','unsafe','clarify','clarifyCall','loss'])put(s[f],c[f],s.id+' '+f)
  put(s.focus+'.',c.focus+'.',s.id+' focus.');put(lowerFirst(s.focus),lowerFirst(c.focus),s.id+' focus-lc')
  put(s.clarify+suffix,c.clarify+kySuffix,s.id+' clarify+');put(s.clarifyCall+suffix,c.clarifyCall+kySuffix,s.id+' clarifyCall+')
  put(s.clarify+spent,c.clarify+kySpent,s.id+' clarify spent');put(s.clarifyCall+spent,c.clarifyCall+kySpent,s.id+' clarifyCall spent')
  put(s.unsafe+noPoints,c.unsafe+kyNoPoints,s.id+' unsafe-why')
  const tips={...D.common.tips,...k.tips}
  for(const [key,ru] of Object.entries(s.tips))wrap(ru,tips[key],s.id+' tip '+key)
  for(const [key,ru] of s.lines){
    const ky=k.captions[key]??D.lines[key]
    if(ru!==bankLines.find(r=>r[0]===key)[1]&&!k.captions[key])problems.push('CAPTION NOT TRANSLATED '+s.id+' '+key)
    wrap(ru,ky,s.id+' caption '+key)
  }
  for(const key of Object.keys(k.captions))if(!s.lines.some(r=>r[0]===key&&r[1]!==bankLines.find(b=>b[0]===key)[1]))problems.push('UNUSED caption '+s.id+' '+key)
  put(edgeRu+s.success,D.exact[edgeRu.trim()]+' '+k.success,s.id+' edge+success')
  put(lostRu.join(' ')+' '+s.warning+' '+lostTail,lostRu.map(x=>D.exact[x]).join(' ')+' '+k.warning+' '+D.exact[lostTail],s.id+' lost p')
}

const sentenceConflicts=[]
// Sentence-level pairs, so a composite string (e.g. unsafe + scale note) still resolves sentence by sentence.
const SPLIT=/(?<=[.!?…])\s+(?=[«"(+−0-9A-ZА-ЯЁ])/u
let sentencePairs=0
for(const [ru,v] of Object.entries({...exact})){
  if(ru.startsWith('«'))continue
  const a=ru.split(SPLIT),b=v.split(/(?<=[.!?…])\s+/u)
  if(a.length<2)continue
  if(a.length!==b.length){problems.push('SENTENCE COUNT '+ru);continue}
  a.forEach((x,i)=>{if(exact[x]===undefined){exact[x]=b[i];sentencePairs++}else if(exact[x]!==b[i])sentenceConflicts.push(x+' :: '+exact[x]+' <> '+b[i])})
}
const L=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')
const labelAlt=[...Object.keys(D.labels),'отказ от перевода','защита кода'].map(L).join('|')
const wordsA=['Тихий','Мятный','Лунный','Снежный','Медовый','Янтарный','Синий','Летний'].join('|')
const wordsB=['берег','гранат','сад','барс','вечер','маяк','клён','тюльпан'].join('|')
const templates=[
  ['^Ход (\\d+) из 4$','Жүрүш $1 / 4'],
  ['^Ходов (\\d+) из 4$','Жүрүштөр: $1 / 4'],
  ['^Ход (\\d+)$','$1-жүрүш'],
  ['^Устройство (\\d+)$','Түзмөк $1'],
  ['^([+−]?\\d+) п\\.п\\.$','$1 пункт'],
  ['^(.+) · Доверие (\\d+)% · Ходов (\\d+) из 4$','$1 · Ишеним $2% · Жүрүштөр: $3 / 4'],
  ['^Прошлый результат (\\d+)% · Сейчас (\\d+)%$','Мурунку жыйынтык $1% · Азыр $2%'],
  ['^Доверие до ответа (\\d+)%, после ответа (\\d+)%$','Жооптон мурун ишеним $1%, жооптон кийин $2%'],
  ['^Лучший ход — (\\d+)\\.$','Эң жакшы жүрүш — $1.'],
  ['^Помогает (.+)\\.$','Жардам берди: $1.'],
  ['^Перелом на ходу (\\d+) — (.+)\\.$','Бурулуш $1-жүрүштө болду: $2.'],
  ['^Обрати внимание на ход (\\d+)\\.$','$1-жүрүшкө көңүл бур.'],
  ['('+labelAlt+') \\(\\+(\\d+)\\)','$1 (+$2)'],
  ['^Вклад в доверие — (.+)\\.$','Ишенимге салым: $1.'],
  ['^Предел для этой реплики — (\\d+) п\\.п\\.$','Бул сөз үчүн чек — $1 пункт.'],
  ['^Доверие (\\d+)%\\.$','Ишеним $1%.'],
  ['^Мама — (.+)\\.$','Апа — $1.'],
  ['^Открыть (Telegram|WhatsApp|СМС)$','$1 ачуу'],
  ['^Наше семейное слово — «(.+)»\\.$','Биздин үй-бүлөлүк сөз — «$1».'],
  ['^('+wordsA+') ('+wordsB+') (\\d+)$','$1 $2 $3'],
  ['^(.+)\\.$','$1.']
]
const ky={meta:{lang:'ky',brand_ru:'Мам, положи трубку',brand_ky:D.exact['Мам, положи трубку'],
  note:'Lookup: see i18n/README-ky.md. exact first; else split paragraphs (\\n) and sentences; then every template in order (global, $n = translated capture).'},
  extraLines:D.extraLines,exact,templates}
for(const [ru,v] of Object.entries(exact)){
  if(/[ӊ]/.test(v))problems.push('BAD LETTER ӊ in '+v)
  if(/[a-z]/i.test(v.replace(/QR|PNG|HTTPS|localhost|Vosk|WhatsApp|Telegram/g,''))&&!/[a-z]/i.test(ru))problems.push('LATIN in '+v)
}
fs.mkdirSync(ROOT+'i18n',{recursive:true})
fs.writeFileSync(ROOT+'i18n/ky.json',JSON.stringify(ky,null,1)+'\n')
console.log('sentence pairs added',sentencePairs,'conflicts (kept first)',sentenceConflicts.length);for(const c of sentenceConflicts)console.log('  C',c)
console.log('exact',Object.keys(exact).length,'templates',templates.length)
console.log(problems.length?problems.join('\n'):'no problems')
