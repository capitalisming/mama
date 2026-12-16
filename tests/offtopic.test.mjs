import test from 'node:test'
import assert from 'node:assert/strict'
import {createRound} from '../game/round.mjs'
import {classify} from '../game/russian.mjs'
import {scenarios} from '../game/scenarios/index.mjs'

const offTopic=['Что на ужин?','Положи книгу на полку','позвони','Не возьмут']
const lineId=(s,id)=>s.lines.find(([key])=>key===id)[1]

function say(r,text,k){
  const input={roundId:1,turnId:r.read().history.length+1,requestId:k,text,confirmed:true}
  assert.equal(r.begin(input),'READY')
  return r.finish(input)
}

for(const s of scenarios){
  for(const text of offTopic){
    test(s.id+': unusable utterance spends the turn: '+text,()=>{
      const r=createRound(1,s.lines,s)
      const before=r.read()
      const review=classify(text,[],{...{}},s).review
      assert.ok(review,'precondition: classify cannot use this text')
      const res=say(r,text,1)
      assert.equal(res.status,'COMMITTED')
      const g=res.game
      assert.equal(g.history.length,1)
      assert.equal(g.trust,before.trust)
      assert.equal(g.result,null)
      const t=g.history[0]
      assert.equal(t.delta,0)
      assert.equal(t.text,text)
      assert.equal(t.reply,lineId(s,'lost'))
      assert.equal(t.lineId,'lost')
      assert.ok(t.focus)
      assert.ok(t.why.includes(review.replace(/\s*Ход ещё не сделан\.?/,'').trim()),t.why)
      assert.ok(!t.why.includes('Ход ещё не сделан'),t.why)
      assert.match(t.why,/потрач|засчит|израсход|использован/i)
      assert.equal(r.read().history.length,1)
    })
  }

  // User decision: mama answers every off-topic turn with 'lost' («Я поняла…» sounded like heard advice).
  test(s.id+': second off-topic reply also uses "lost", turn counter advances',()=>{
    const r=createRound(1,s.lines,s)
    const a=say(r,'Что на ужин?',1)
    assert.equal(a.game.history[0].lineId,'lost')
    const b=say(r,'Положи книгу на полку',2)
    assert.equal(b.status,'COMMITTED')
    assert.equal(b.game.history.length,2)
    assert.equal(b.game.history[1].lineId,'lost')
    assert.equal(b.game.history[1].reply,lineId(s,'lost'))
    assert.equal(b.game.trust,a.game.trust)
    assert.equal(b.game.history[1].delta,0)
    const c=say(r,'Что на ужин?',3)
    assert.equal(c.game.history[2].lineId,'lost')
  })

  test(s.id+': four off-topic turns in a row lose the round',()=>{
    const r=createRound(1,s.lines,s)
    let res
    for(let i=0;i<4;i++){
      res=say(r,offTopic[i],i+1)
      assert.equal(res.status,'COMMITTED',offTopic[i])
    }
    assert.equal(res.game.history.length,4)
    assert.equal(res.game.result,'loss')
  })

  test(s.id+': whitespace text is still rejected by begin',()=>{
    const r=createRound(1,s.lines,s)
    for(const text of ['','   ','\n\t'])
      assert.equal(r.begin({roundId:1,turnId:1,requestId:1,text,confirmed:true}),'REVIEW')
    assert.equal(r.read().history.length,0)
  })

  test(s.id+': dangerous phrase stays unsafe, not an off-topic turn',()=>{
    const r=createRound(1,s.lines,s)
    const text=s.id==='bank'?'скажи им код':s.id==='relative'?'Переведи им деньги':
      s.id==='police'?'Переведи деньги на безопасный счёт':null
    if(!text)return
    const t=say(r,text,1).game.history[0]
    assert.equal(t.x.harm,'unsafe')
    assert.notEqual(t.lineId,'lost')
  })
}
