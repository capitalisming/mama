import test from 'node:test'
import assert from 'node:assert/strict'
import {createRound} from '../game/round.mjs'
import {classify} from '../game/russian.mjs'
import {scenarios} from '../game/scenarios/index.mjs'

const friend=scenarios.find(s=>s.id==='friend')
const opening=['Надо ему позвонить лично','Не верь ему']
function play(texts){
  const round=createRound(1,friend.lines,friend)
  for(const [i,text] of texts.entries()){
    assert.equal(round.doubtful(text),false,text)
    const turn={roundId:1,turnId:i+1,requestId:i+1,confirmed:true,text}
    assert.equal(round.begin(turn),'READY')
    assert.equal(round.needsMeaning(turn),false)
    assert.equal(round.finish(turn).status,'COMMITTED')
  }
  return round.read()
}

test('friend: short rephrasings are heard, explained and credited only once',()=>{
  const {history,result}=play([...opening,'Проверить самой','Мама, давай сами позвоним'])
  assert.deepEqual(history.map(t=>t.trust),[46,52,52,52])
  assert.deepEqual(history.map(t=>t.x.repeat),[false,false,true,true])
  assert.ok(history.every(t=>t.kind==='dialogue'))
  assert.equal(history[2].lineId,'endAfterPlan')
  assert.match(history[2].why,/проверку уже зачли.*не переводи/)
  assert.equal(history[3].lineId,'loss')
  assert.match(history[3].why,/проверку уже зачли.*80%/)
  assert.equal(result,'loss')
})

test('friend: adding two new safety steps instead wins',()=>{
  const {history,result}=play([...opening,'Ничего не переводи','Положи трубку'])
  assert.deepEqual(history.map(t=>t.trust),[46,52,68,84])
  assert.equal(result,'win')
})

for(const scenario of scenarios){
  const parse=text=>classify(text,[],{mask:0},scenario)
  const personal=['friend','relative'].includes(scenario.id)
  test(scenario.id+': implicit recipient depends on the scenario',()=>{
    for(const text of [opening[0],'Надо лично ей позвонить','Мам, давай сами позвоним',
      'Проверить самой','Давай сами всё проверим','Сама перепроверь','Нужно связаться с ним',
      'Давай наберём её','Позвоним ему','Давай проверим это самостоятельно']){
      assert.equal(parse(text).x?.action==='verify',personal,text)
    }
    if(personal){
      assert.deepEqual(parse('Ничего не переводи и давай сами позвоним').tags.found,['protect','verify'])
      assert.deepEqual(parse('Позвонить ему, ничего не переводи').tags.found,['protect','verify'])
      assert.equal(parse('Надо позвонить ей по старому номеру').tags.source,true)
      assert.equal(parse('Надо ему позвонить по его старому номеру').tags.source,true)
      assert.equal(parse('Надо самому ему позвонить на старый номер').tags.source,true)
      assert.equal(parse('Надо ему позвонить лично и проверить').x.action,'verify')
      assert.ok(parse('Он сказал позвони ему').review)
      assert.ok(parse('Он попросил тебя позвонить по старому номеру').review)
      assert.equal(parse('Не верь ей').tags.reason,'identity')
    }
  })
  test(scenario.id+': refusals, unrelated checks and suspect destinations never earn verification',()=>{
    for(const text of ['Не надо ему позвонить лично','Не нужно самой проверять','Не проверяй сама','Позвони ему не надо',
      'Мам, давай сами позвоним в чат','Проверить погоду самой','Он сказал самой проверить',
      'Надо ему позвонить лично и скинуть денег','Давай сами позвоним и переведём деньги',
      'Надо ему позвонить по номеру из чата','Надо позвонить самому мошеннику']){
      const c=parse(text)
      assert.ok(!c.tags?.found?.includes('verify')||c.x.harm==='unsafe',text)
    }
    for(const text of ['Надо позвонить на этот номер','Надо набрать номер из смс']){
      assert.equal(parse(text).x?.harm,'unsafe',text)
    }
  })
}
