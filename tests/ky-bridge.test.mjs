import test from 'node:test'
import assert from 'node:assert/strict'
import {createRound} from '../game/round.mjs'
import {scenarios} from '../game/scenarios/index.mjs'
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
  'Позвони сама в банк']
for(const text of russian)test(`plain Russian with {lang:'ky'} scores as without it: ${text}`,()=>{
  for(const id of Object.keys(by)){
    const a=turn(text,id),b=ky(text,id)
    assert.deepEqual(b.x,a.x,id)
    assert.equal(b.delta,a.delta,id)
    assert.equal(b.kind,a.kind,id)
  }
})

test('bridge() returns Russian text for the parser',()=>{
  assert.equal(typeof bridge('трубканы кой'),'string')
  assert.match(bridge('Апа, трубканы кой'),/трубк/)
  assert.equal(bridge('положи трубку'),'положи трубку')
})
