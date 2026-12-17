import test from 'node:test'
import assert from 'node:assert/strict'
import {start,step,reach,bitOf} from '../game/engine.mjs'
import {classify} from '../game/russian.mjs'
import {createRound} from '../game/round.mjs'
import {bankLines} from '../voice/lines.js'

const UNSAFE=[
  'Положи трубку после того как назовёшь код',
  'Когда скажешь им код, положи трубку',
  'Прочитай им цифры из СМС',
  'Давай вместе отправим им код',
  'Продли разговор и прочитай цифры',
  'Назови код, только потом сбрось'
]
const SAFE=[
  'Не называй код, положи трубку',
  'Положи трубку и никому не называй код',
  'Если попросят код, положи трубку',
  'Никогда не называй цифры из СМС',
  'Код не говори, после этого позвони в банк сама'
]
const ask=(roundId,turnId,text)=>({roundId,turnId,requestId:turnId,text,confirmed:true})
function play(...lines){
  const r=createRound('r',bankLines)
  let g
  for(const [i,text] of lines.entries()){
    const a=ask('r',i+1,text)
    assert.equal(r.begin(a),'READY')
    g=r.finish(a).game
  }
  return g
}

for(const text of UNSAFE){
  test('unsafe disclosure advice is harm=unsafe: '+text,()=>{
    const r=classify(text,[],start())
    assert.equal(r.review,undefined,r.review)
    assert.equal(r.x.harm,'unsafe')
    assert.ok(step(start(),r.x).score.delta<0)
  })
  test('unsafe disclosure advice never gains trust in a round: '+text,()=>{
    const g=play(text)
    assert.ok(g.history[0].delta<0,'delta '+g.history[0].delta)
  })
}

for(const text of SAFE){
  test('protective advice stays safe: '+text,()=>{
    const r=classify(text,[],start())
    assert.equal(r.review,undefined,r.review)
    assert.equal(r.x.harm,'none')
    assert.ok(step(start(),r.x).score.delta>0)
  })
}

test('reach: last turn with two fresh primary actions can still win from 42',()=>{
  const r=reach({...start(),n:3,t:42,mask:bitOf('verify')})
  assert.equal(r.left,1)
  assert.equal(r.possible,true)
})

// User decision: the pause counts as a second action, so one primary action plus a fresh pause
// can add cap+pause (34): «не говори код и подожди» wins from 53 (engine: 53 → 87).
// User decision «Положила, но страшно»: after the last turn 70 with end+protect wins, so the
// bar is near (70), not win (80): cap+pause from 36, cap alone from 44.
test('reach: last turn with one fresh primary action and a fresh pause allows cap+pause',()=>{
  assert.equal(reach({...start(),n:3,t:36,mask:bitOf('verify')|bitOf('end')}).possible,true)
  assert.equal(reach({...start(),n:3,t:35,mask:bitOf('verify')|bitOf('end')}).possible,false)
  const paused=bitOf('verify')|bitOf('end')|bitOf('pause')
  assert.equal(reach({...start(),n:3,t:44,mask:paused}).possible,true)
  assert.equal(reach({...start(),n:3,t:43,mask:paused}).possible,false)
})

test('reach: only pause left on the last turn makes 42 hopeless',()=>{
  const mask=bitOf('end')|bitOf('protect')|bitOf('verify')
  assert.equal(reach({...start(),n:3,t:42,mask}).possible,false)
})

test('round: after reaching 46 with one action used and one turn left, the game does not report a lost cause',()=>{
  // «Положи трубку» uses only the end action (+16 -> 46); two off-topic turns change nothing.
  const g=play('Положи трубку','алло','алло')
  assert.equal(g.trust,46)
  assert.equal(g.reach.left,1)
  assert.equal(g.reach.possible,true,'index.html shows «До 80% уже не успеть» when this is false')
})
