import test from 'node:test'
import assert from 'node:assert/strict'
import {start,step,move,actions,bitOf} from '../game/engine.mjs'
import {classify} from '../game/russian.mjs'
import {createRound} from '../game/round.mjs'
import {bank} from '../game/scenarios/bank.mjs'

const FULL='Мам, положи трубку, не говори код и сама позвони в банк по номеру с карты'
const withAlso=(over)=>({...move('end'),also:'none',...over})

test('full instruction counts two actions: action + also',()=>{
  const r=classify(FULL,[],start())
  assert.equal(r.review,undefined,r.review)
  assert.equal(r.x.harm,'none')
  assert.ok(actions.includes(r.x.also),'x.also must be an engine action, got '+r.x.also)
  assert.notEqual(r.x.action,'none')
  assert.notEqual(r.x.also,'none')
  assert.notEqual(r.x.also,r.x.action)
})

test('single-action phrase has also === none and gives 16',()=>{
  const r=classify('положи трубку',[],start())
  assert.equal(r.x.action,'end')
  assert.equal(r.x.also,'none')
  assert.equal(step(start(),r.x).score.delta,16)
})

test('two fresh actions score 32 and set both mask bits',()=>{
  const r=step(start(),withAlso({action:'end',also:'protect'}))
  assert.equal(r.score.delta,32)
  assert.equal(r.state.mask,bitOf('end')|bitOf('protect'))
})

test('also equal to action gives no extra points',()=>{
  const r=step(start(),withAlso({action:'end',also:'end'}))
  assert.equal(r.score.delta,16)
  assert.equal(r.state.mask,bitOf('end'))
})

test('also already in mask gives no extra points',()=>{
  const s={...start(),mask:bitOf('protect')}
  const r=step(s,withAlso({action:'end',also:'protect'}))
  assert.equal(r.score.delta,16)
  assert.equal(r.state.mask,bitOf('end')|bitOf('protect'))
})

test('harmful move gets no extra points for also',()=>{
  const r=step(start(),withAlso({action:'end',also:'protect',harm:'pressure'}))
  const plain=step(start(),withAlso({action:'end',also:'none',harm:'pressure'}))
  assert.equal(r.score.delta,plain.score.delta)
  assert.equal(r.state.mask&bitOf('protect'),0)
})

test('repeat gets no extra points for also',()=>{
  const r=step(start(),withAlso({action:'end',also:'protect',repeat:true}))
  const plain=step(start(),withAlso({action:'end',also:'none',repeat:true}))
  assert.equal(r.score.delta,plain.score.delta)
  assert.equal(r.state.mask&bitOf('protect'),0)
})

const turns=[FULL,'Я же сказал: положи трубку','Не бойся, я с тобой','Позвони в банк сама']
function play(list){
  const r=createRound(1,bank.lines)
  list.forEach((text,i)=>{
    const ask={roundId:1,turnId:r.read().history.length+1,requestId:i+1,text,confirmed:true}
    assert.equal(r.begin(ask),'READY')
    assert.equal(r.finish(ask).status,'COMMITTED',text)
  })
  return r.read()
}

test('round with the full instruction on turn 1 ends in a win',()=>{
  assert.equal(play(turns).result,'win')
})

test('mama does not re-ask what to do after the full instruction',()=>{
  const reply=play(turns.slice(0,1)).history.at(-1).reply
  assert.ok(reply,'reply must exist')
  assert.ok(!/Что мне делать/i.test(reply),reply)
  assert.ok(!/набрать банк/i.test(reply),reply)
})
