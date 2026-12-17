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

const callBack=['позвони ему','позвони ей','позвони ему сам','позвони сама ему','сама ему позвони','набери его сама','Позвони ему.','позвони ему по старому номеру']
const scamChannel=['перезвони ему на этот номер','перезвони в мессенджер','ответь ему в мессенджере']

for(const id of ['friend','relative']){
  const s=by(id)
  for(const text of callBack){
    test(id+': pronoun call-back is verify: '+text,()=>{
      const c=classify(text,[],{},s)
      assert.equal(c.review,undefined,'must not be sent to review')
      assert.equal(c.x.action,'verify')
      assert.equal(c.x.harm,'none')
    })
    test(id+': pronoun call-back on turn 2 is a real move: '+text,()=>{
      const r=createRound(1,s.lines,s)
      assert.equal(say(r,'Не отправляй деньги',1).status,'COMMITTED')
      const res=say(r,text,2)
      assert.equal(res.status,'COMMITTED')
      const t=res.game.history[1]
      assert.equal(t.x.action,'verify')
      assert.equal(t.x.harm,'none')
      assert.ok(t.delta>0,'delta '+t.delta)
      assert.notEqual(t.lineId,'lost')
    })
  }
  // calling back the scam channel is not verification (today: unsafe / review)
  test(id+': calling back the scam number is not verify',()=>{
    const c=classify('перезвони ему на этот номер',[],{},s)
    assert.equal(c.x.action,'none')
    assert.equal(c.x.harm,'unsafe')
  })
  for(const text of scamChannel.slice(1)){
    test(id+': scam channel is not verify: '+text,()=>{
      const c=classify(text,[],{},s)
      assert.ok(c.review,'today this is a review')
      assert.equal(c.x,undefined)
    })
  }
}

// Scammer-on-the-line scenarios: behaviour recorded before the pronoun change.
for(const id of ['bank','police','delivery']){
  const s=by(id)
  for(const text of ['позвони ему','позвони ему сама']){
    test(id+': unchanged, still a review: '+text,()=>{
      const c=classify(text,[],{},s)
      assert.match(c.review??'',/^Уточни, (куда|кому) позвонить/)
      assert.equal(c.x,undefined)
    })
  }
  test(id+': unchanged, call back the scammer is unsafe: перезвони ему',()=>{
    const c=classify('перезвони ему',[],{},s)
    assert.equal(c.review,undefined)
    assert.equal(c.x.action,'none')
    assert.equal(c.x.harm,'unsafe')
  })
}
