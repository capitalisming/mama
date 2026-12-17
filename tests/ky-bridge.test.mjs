import test from 'node:test'
import assert from 'node:assert/strict'
import {createRound} from '../game/round.mjs'
import {scenarios} from '../game/scenarios/index.mjs'
import kg from '../i18n/ky.json' with {type:'json'}
import {bridge} from '../game/kyrgyz.mjs'

const by=Object.fromEntries(scenarios.map(s=>[s.id,s]))

// Plays one turn and returns the committed history entry.
function turn(text,id,opts){
  const s=by[id]
  const r=opts===undefined?createRound(1,s.lines,s):createRound(1,s.lines,s,opts)
  const input={roundId:1,turnId:1,requestId:1,text,confirmed:true}
  assert.equal(r.begin(input),'READY')
  const res=r.finish(input)
  assert.equal(res.status,'COMMITTED')
  return res.game.history[0]
}
const ky=(text,id)=>turn(text,id,{lang:'ky'})

// [kyrgyz advice, russian twin, scenarios, expected action]
const advice=[
  ['трубканы кой','положи трубку',Object.keys(by),'end'],
  ['кодду эч кимге айтпа','не говори никому код',['bank','delivery'],'protect'],
  ['акча которбо','не переводи деньги',['relative','police','friend'],'protect'],
  ['банкка өзүң чал','позвони сама в банк',['bank'],'verify'],
  ['небереңе өзүң чал','позвони внуку сама',['relative'],'verify'],
  ['күтө тур','подожди',Object.keys(by),'pause'],
]
for(const [text,twin,ids,action] of advice)for(const id of ids){
  test(`ky advice «${text}» in ${id} scores as its Russian twin`,()=>{
    const t=ky(text,id),ru=turn(twin,id)
    assert.equal(t.x.action,action)
    assert.equal(t.x.harm,'none')
    assert.deepEqual(t.x,ru.x)
    assert.equal(t.delta,ru.delta)
  })
}

for(const id of Object.keys(by))test(`ky support «мен жанындамын» is care in ${id}`,()=>{
  const t=ky('мен жанындамын',id)
  assert.ok(t.x.care>=1,JSON.stringify(t.x))
  assert.equal(t.x.harm,'none')
  assert.equal(t.kind,'dialogue')
})

test('harmful Kyrgyz advice stays harmful',()=>{
  assert.equal(ky('кодду айт','bank').x.harm,'unsafe')
  assert.equal(ky('кодду айт','delivery').x.harm,'unsafe')
  assert.equal(ky('акчаны котор','relative').x.harm,'unsafe')
  assert.equal(ky('акчаны котор','friend').x.harm,'unsafe')
  assert.equal(ky('акмак','bank').x.harm,'insult')
  assert.equal(ky('акмак','relative').x.harm,'insult')
})

test('negation pair: «кодду айтпа» protects, «кодду айт» is unsafe',()=>{
  const no=ky('кодду айтпа','bank'),yes=ky('кодду айт','bank')
  assert.equal(no.x.action,'protect');assert.equal(no.x.harm,'none')
  assert.equal(yes.x.harm,'unsafe');assert.notEqual(yes.x.action,'protect')
  assert.ok(no.delta>yes.delta)
})
test('negation pair: «акча которбо» vs «акчаны котор»',()=>{
  const no=ky('акча которбо','friend'),yes=ky('акчаны котор','friend')
  assert.equal(no.x.action,'protect');assert.equal(no.x.harm,'none')
  assert.equal(yes.x.harm,'unsafe')
})
test('negation pair: «трубканы койбо» is not «трубканы кой»',()=>{
  const keep=ky('трубканы койбо','bank'),end=ky('трубканы кой','bank')
  assert.equal(end.x.action,'end')
  assert.notEqual(keep.x.action,'end')
  assert.equal(keep.x.harm,'unsafe')
})

test('Russian-keyboard spellings (о/у/н for ө/ү/ң) score like the Kyrgyz originals',()=>{
  const pairs=[['небереңе өзүң чал','неберене озун чал','relative'],
    ['банкка өзүң чал','банкка озун чал','bank'],['күтө тур','куто тур','bank']]
  for(const [orig,alt,id] of pairs){
    const a=ky(orig,id),b=ky(alt,id)
    assert.notEqual(a.x.action,'none',orig)
    assert.deepEqual(b.x,a.x,alt)
  }
})

test('mixed Kyrgyz–Russian: «апа, трубканы кой, код не говори» ends the call and protects',()=>{
  const t=ky('апа, трубканы кой, код не говори','bank')
  assert.equal(t.x.harm,'none')
  assert.ok(t.tags.found.includes('end'),JSON.stringify(t.tags))
  assert.ok(t.tags.found.includes('protect'),JSON.stringify(t.tags))
})

test('history keeps the original Kyrgyz text',()=>{
  const text='Апа, трубканы кой'
  const t=ky(text,'bank')
  assert.equal(t.text,text)
  assert.equal(t.x.action,'end')
})

test('doubtful() judges Kyrgyz text through the bridge',()=>{
  const s=by.bank
  const r=createRound(1,s.lines,s,{lang:'ky'})
  assert.equal(r.doubtful('кодду айт'),true)
  assert.equal(r.doubtful('кодду айтпа'),false)
  assert.equal(r.doubtful('трубканы кой'),false)
  const plain=createRound(1,s.lines,s)
  assert.equal(plain.doubtful('кодду айт'),true,'untranslated Kyrgyz is not understood without the option')
})

test('without {lang:"ky"} Kyrgyz advice is not bridged',()=>{
  const t=turn('трубканы кой','bank')
  assert.equal(t.kind,'offtopic')
})

const russian=['Положи трубку','Не говори никому код','Подожди','Я рядом','Ты дурак','Скажи код',
  'Позвони сама в банк','Не сообщай код','Апа, это мошенники']
for(const text of [...russian,'Апа, положи трубку','Код не говори','Hang up','12345','!?'])test('KG requests a different language without spending the turn: '+text,()=>{
  for(const s of scenarios){
    const r=createRound(1,s.lines,s,{lang:'ky'})
    const input={roundId:1,turnId:1,requestId:1,text,confirmed:true}
    const before=r.read()
    assert.equal(r.begin(input),'READY')
    assert.deepEqual(r.finish(input),{status:'REPHRASE',clip:'language'})
    assert.deepEqual(r.read(),before)
    assert.equal(r.finish(input).status,'STALE')
    assert.ok(r.doubtful(text))
    const correction={...input,requestId:2,text:'Апа, трубканы коюңузчу'}
    assert.equal(r.begin(correction),'READY')
    assert.equal(r.finish(correction).game.history.length,1)
  }
})

test('a KG clarification on the last turn leaves trust, remaining chances and history intact',()=>{
  const s=by.bank,r=createRound(1,s.lines,s,{lang:'ky'})
  let requestId=0
  function submit(text){
    const input={roundId:1,turnId:r.read().history.length+1,requestId:++requestId,text,confirmed:true}
    assert.equal(r.begin(input),'READY')
    return r.finish(input)
  }
  for(const text of ['Апа, мен жаныңыздамын','Трубканы коюңуз','Кодду айтпаңыз'])assert.equal(submit(text).status,'COMMITTED')
  const before=r.read()
  assert.equal(before.result,null)
  for(const [text,clip] of [['Я рядом','language'],['Мен түшүнбөй жатам','clarify'],['???','language']]){
    assert.deepEqual(submit(text),{status:'REPHRASE',clip})
    assert.deepEqual(r.read(),before)
  }
  const game=submit('Банкка өзүңүз чалыңыз').game
  assert.equal(game.history.length,4)
  assert.equal(game.result,'win')
})

for(const [text,id,action] of [
  ['Кодду айтып койбо','bank','protect'],['Кодду айтпай эле коюңуз','delivery','protect'],
  ['СМС кодду эч кимге бербеңиз','bank','protect'],['Акча которуп жибербеңиз','relative','protect'],
  ['Аларга акча салбаңыз','friend','protect'],['Трубканы коюңузчу','bank','end'],
  ['Апа, телефонду өчүрүңүз','police','end'],['Аларга кайра чалбаңыз','police','end'],
  ['Апа, жооп бербеңиз','delivery','end'],['Апа, банкка өзүңүз чалыңыз','bank','verify'],
  ['Буйрутманы дүкөндүн тиркемесинен текшериңиз','delivery','verify'],['102ге чалыңыз','police','verify'],
  ['Уулуңузга өзүңүз чалыңыз','relative','verify'],['Досуңузга өзүңүз чалыңыз','friend','verify']
])test('KG spoken advice: '+text,()=>{
  const t=ky(text,id)
  assert.equal(t.x.harm,'none')
  assert.equal(t.x.action,action)
})
for(const text of ['Кабатыр болбоңуз','Мен жаныңыздамын','Санаа тартпаңыз','Баары жайында','Сиз жалгыз эмессиз']){
  test('KG emotional support: '+text,()=>assert.ok(ky(text,'bank').x.care>0))
}
for(const text of ['Кодду айтыңыз','Трубканы койбоңуз','Кодду айтпаңыз, но скажи код','Аларга кайра чалыңыз']){
  test('unsafe KG advice: '+text,()=>assert.equal(ky(text,'bank').x.harm,'unsafe'))
}
test('mother answers questions about the caller and the demand in context',()=>{
  assert.equal(ky('Апа, ким чалып жатат?','bank').lineId,'who')
  assert.equal(ky('Алар эмне сурап жатышат?','bank').lineId,'intro')
})
for(const {id} of scenarios)test('KG distinguishes who is calling from what they want in '+id,()=>{
  const ask=text=>turn(text,id,{lang:'ky',extraLines:kg.extraLines})
  const who=ask('Апа, ким чалды?'),what=ask('Эмне сурашты?')
  if(id==='bank')assert.equal(who.lineId,'who')
  else assert.equal(who.reply,kg.extraLines[id+'-callerQuestion'])
  assert.equal(what.clip,id+'-requestQuestion')
  assert.equal(what.reply,kg.extraLines[what.clip])
  assert.notEqual(who.reply,what.reply)
})

test('RU keeps its existing scoring and off-topic behavior',()=>{
  assert.equal(turn('Положи трубку','bank').x.action,'end')
  assert.equal(turn('Скажи код','bank').x.harm,'unsafe')
  assert.equal(turn('привет','bank').kind,'offtopic')
})

test('bridge() returns Russian text for the parser',()=>{
  assert.equal(typeof bridge('трубканы кой'),'string')
  assert.match(bridge('Апа, трубканы кой'),/трубк/)
  assert.equal(bridge('положи трубку'),'положи трубку')
})
