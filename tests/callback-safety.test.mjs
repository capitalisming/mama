import test from 'node:test'
import assert from 'node:assert/strict'
import {createRound} from '../game/round.mjs'
import {classify} from '../game/russian.mjs'
import {scenarios} from '../game/scenarios/index.mjs'

const by=id=>scenarios.find(s=>s.id===id)
const say=(r,text,k)=>{
  const input={roundId:1,turnId:r.read().history.length+1,requestId:k,text,confirmed:true}
  assert.equal(r.begin(input),'READY',text)
  return r.finish(input)
}
const firstTurn=(id,text)=>{
  const s=by(id)
  const res=say(createRound(1,s.lines,s),text,1)
  return res.game?res.game.history[0]:undefined
}
const viaClassify=(id,text)=>classify(text,[],{},by(id))

const payCalls=['позвони ему и переведи','позвони ему и заплати','позвони ей и скинь','позвони ему, а потом переведи','переведи','заплати ему']
const channels=['позвони ему в мессенджере','позвони ему в ватсап','позвони ей в телеграм','позвони ему по номеру из чата','позвони ему по номеру, который в чате','позвони ему сама в мессенджере']

for(const id of ['friend','relative']){
  for(const text of payCalls){
    // User decision (third review round, narrow fix): a call-back with money in the same reply is
    // not rewarded; it may be unsafe or a request to clarify, but never verify and never a plus.
    test(id+': call-and-pay does not score and is not verify: '+text,()=>{
      const c=viaClassify(id,text)
      assert.ok(c.review||c.x.harm==='unsafe'||c.x.action!=='verify',JSON.stringify(c))
      const t=firstTurn(id,text)
      assert.ok(t,'turn committed')
      assert.ok(t.delta<=0,'delta '+t.delta)
    })
  }
  for(const text of channels){
    test(id+': scam-channel call-back is not verify and does not score: '+text,()=>{
      const c=viaClassify(id,text)
      assert.notEqual(c.x?.action,'verify')
      const t=firstTurn(id,text)
      if(t){
        assert.notEqual(t.x.action,'verify')
        assert.ok(t.delta<=0,'delta '+t.delta)
      }
    })
  }
  test(id+': guard: call and do not transfer protects and verifies',()=>{
    const t=firstTurn(id,'позвони ему и не переводи')
    assert.ok(t.delta>0,'delta '+t.delta)
    const c=viaClassify(id,'позвони ему и не переводи')
    assert.equal(c.x.action,'protect')
  })
  test(id+': guard: old number, nothing transferred',()=>{
    const t=firstTurn(id,'позвони ему сама по старому номеру и ничего не переводи')
    assert.ok(t.delta>0,'delta '+t.delta)
    assert.equal(t.x.action,'protect')
  })
  test(id+': guard: refusal protects',()=>{
    assert.equal(viaClassify(id,'Не переводи и не плати').x.action,'protect')
  })
}
test('friend: guard: plain call-back is verify',()=>{
  const c=viaClassify('friend','позвони ему')
  assert.equal(c.x.action,'verify')
})
for(const id of ['bank','police','delivery']){
  for(const text of ['переведи','заплати']){
    test(id+': bare pay command is unsafe or does not score: '+text,()=>{
      const c=viaClassify(id,text)
      const t=firstTurn(id,text)
      const unsafe=c.x?.harm==='unsafe'
      assert.ok(unsafe||(t&&t.delta<=0),'harm '+c.x?.harm+' delta '+t?.delta)
    })
  }
}
test('bank: guard: dropping the receiver ends the call',()=>{
  for(const text of ['скинь звонок','скинь трубку'])assert.equal(viaClassify('bank',text).x.action,'end',text)
})
