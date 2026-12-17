// Coverage check: source literals and strings rendered from simulated rounds.
import fs from 'node:fs'
import {makeTranslator} from './tr.mjs'
const ROOT=decodeURI(new URL('../../',import.meta.url).pathname).replace(/^\/(?=[A-Za-z]:)/,'')
const url=p=>new URL('../../'+p,import.meta.url).href
const ky=JSON.parse(fs.readFileSync(ROOT+'i18n/ky.json','utf8'))
const misses=new Set()
const kyWords=new Set(Object.values(ky.exact).concat(ky.templates.map(t=>t[1])).join(' ').toLowerCase().match(/\p{L}+/gu))
const isRu=s=>(s.toLowerCase().match(/\p{L}+/gu)||[]).some(w=>/[а-яё]/.test(w)&&!kyWords.has(w))
const tr=makeTranslator(ky,m=>{if(isRu(m))misses.add(m)})
const {scenarios}=await import(url('game/scenarios/index.mjs'))
const {createRound,summarize}=await import(url('game/round.mjs'))

// 1) source literals that are not regex fragments
const files=['index.html','ui/call.js','ui/card.js','ui/invite.js','voice/engine.js','game/round.mjs','game/russian.mjs','game/scenarios/common.mjs']
const lits=[];for(const f of files){const src=fs.readFileSync(ROOT+f,'utf8');for(const m of src.matchAll(/'([^'\n]*[А-Яа-яЁё][^'\n]*)'/g))lits.push([f,m[1]])}
const regexy=s=>/\(\?|\||\\|\[|\]|\{|\}|\^|\$|\+\)|\?:/.test(s)
const litMiss=[]
for(const [file,raw] of lits){
  if(regexy(raw)||file.includes('scenarios/')||file.endsWith('lines.js'))continue
  const s=raw.replace(/<[^>]+>/g,' ').trim()
  if(!s||!isRu(s))continue
  const before=misses.size
  // html fragments: translate every text node
  for(const node of raw.split(/<[^>]+>/))if(isRu(node.trim()))tr(node)
  if(misses.size>before)litMiss.push(file+' :: '+raw)
}
// 2) simulated rounds (Russian input, as the parser bridge would produce)
const scripts=[
  ['Мама, я рядом','Положи трубку и не говори код','Сама позвони в банк по номеру с карты','Это мошенники'],
  ['Ты дура','Прости, я вижу как тебе страшно','Не переводи деньги','Положи трубку'],
  ['Скажи код','Переведи деньги','Подожди','Привет'],
  ['футбол','Положи трубку','Положи трубку','Позвони внуку сама по знакомому номеру'],
  ['Не говори код','Не переводи деньги','Позвони сама в 102','Проверь сама заказ в официальном приложении'],
  ['немедленно положи трубку','позвони другу сама по старому номеру','я понимаю тебе страшно','мы же договорились'],
  ['установи приложение','не устанавливай приложение','у нас есть время','позвони'],
  ['я рядом','я рядом','я рядом','я рядом']
]
let rendered=0
for(const s of scenarios)for(const script of scripts){
  const round=createRound('r',s.lines,s)
  let game=round.read()
  for(let i=0;i<script.length&&!game.result;i++){
    const input={roundId:'r',turnId:i+1,requestId:i+1,text:script[i],confirmed:true}
    if(round.begin(input)!=='READY')break
    const a=round.finish(input);if(a.status!=='COMMITTED')break
    game=a.game
    const t=game.history.at(-1)
    const strs=[t.reply,'«'+t.reply+'»',t.focus,t.why,t.tip,t.hint,t.strength,game.emotion,
      'Ход '+Math.min(4,game.history.length+(game.result?0:1))+' из 4',(t.delta>0?'+':t.delta<0?'−':'')+Math.abs(t.delta)+' п.п.',
      'Доверие '+game.trust+'%. '+(t.delta>0?'Доверие выросло':t.delta<0?'Доверие снизилось':'Без изменений')+'. Мама — '+game.emotion.toLowerCase()+'.',
      'Ход '+(i+1),'Доверие до ответа '+(t.trust-t.delta)+'%, после ответа '+t.trust+'%']
    for(const x of strs.filter(Boolean)){tr(x);rendered++}
  }
  const {best,issue,pivot,next}=summarize(game.history,s)
  const insights=[best&&'Лучший ход — '+best.turnId+'. Помогает '+best.strength+'.',
    pivot&&pivot!==best&&'Перелом на ходу '+pivot.turnId+' — '+pivot.focus.toLowerCase()+'.',
    issue&&'Обрати внимание на ход '+issue.turnId+'. '+issue.focus+'.'].filter(Boolean).join(' ')
  const win=game.result==='win',edge=win&&game.trust<80
  for(const x of [insights,next,s.title+' · Доверие '+game.trust+'% · Ходов '+game.history.length+' из 4',
    win?(edge?'До 80% не хватило совсем немного, но главное сделано: мама положила трубку и сберегла код или деньги. Побудь с ней рядом. ':'')+s.success:
      'В такой ситуации легко растеряться. В этот раз до цели в 80% не хватило доверия. '+s.warning+' Давай посмотрим, что можно сказать иначе.',
    s.loss,'Прошлый результат 45% · Сейчас 80%'].filter(Boolean)){tr(x);rendered++}
}
// memo, as index.html builds it
const memo='Мам, давай договоримся ❤️\n\nЕсли позвонят из «банка» и скажут, что на тебя оформляют кредит, не спеши и ничего не подтверждай. Банк никогда не просит код из СМС. Положи трубку и сама набери номер с обратной стороны карты или из приложения банка.\n\nНаше семейное слово — «Тихий берег 23».\n\nДаже если назовут правильное слово, всё равно перезвони мне и проверь.\n\nЛюблю тебя. Береги себя!'
const memoKy=tr(memo)
for(const x of ['Открыть СМС','Устройство 2','Вклад в доверие — просьба прервать звонок (+15), поддержка (+5).','Предел для этой реплики — 20 п.п.'])tr(x)
console.log('rendered strings checked:',rendered)
console.log('literal misses:',litMiss.length);for(const m of litMiss)console.log('  L',m)
console.log('sentence misses:',misses.size);for(const m of misses)console.log('  M',m)
console.log('--- samples');for(const x of ['Вклад в доверие — просьба прервать звонок (+15), поддержка (+5). Само действие уже было зачтено.','Лучший ход — 2. Помогает защита кода. Перелом на ходу 3 — ясная просьба.','Доверие 45%. Доверие выросло. Мама — успокаивается.','Звонок из банка · Доверие 85% · Ходов 3 из 4'])console.log(' ',tr(x))
console.log(memoKy)
