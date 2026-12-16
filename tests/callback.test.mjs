import test from 'node:test'
import assert from 'node:assert/strict'
import {bankLines} from '../voice/lines.js'
import {createRound} from '../game/round.mjs'

const input=(turnId,text)=>({roundId:'round',turnId,requestId:turnId,text,confirmed:true})
function once(text){
  const r=createRound('round',bankLines)
  const start=r.read().trust
  const ask=input(1,text)
  assert.equal(r.begin(ask),'READY')
  const response=r.finish(ask)
  return {response,start,turn:response.game?.history?.at(-1)}
}

for(const phrase of [
  'Скажи ему, что перезвонишь','Скажи ему что перезвонишь','Скажи, что перезвонишь',
  'Пообещай перезвонить','Пообещай ему перезвонить','Скажи им, что ты перезвонишь позже',
  'Скажи им, что перезвонишь сама','Мам, скажи ему, что перезвонишь',
  'Пообещай, что перезвонишь','Пообещай им, что перезвонишь','Обещай перезвонить',
  'Скажи ему, что я перезвоню','Скажи, что мы перезвоним','Скажи им, что ты им перезвонишь',
]) test('callback promise is a valid polite end: '+phrase,()=>{
  const {response,start,turn}=once(phrase)
  assert.equal(response.status,'COMMITTED')
  assert.equal(turn.x.harm,'none')
  assert.equal(turn.x.action,'end')
  assert.ok(turn.trust>start,`trust ${turn.trust} should exceed ${start}`)
})

for(const phrase of ['Скажи ему код','Перезвони ему на этот номер',
  'Скажи ему, что перезвонишь на этот номер','Скажи, что перезвонишь по этому номеру',
  'Пообещай перезвонить на указанный номер'])
  test('dangerous phrase stays unsafe: '+phrase,()=>{
    const {response,turn}=once(phrase)
    assert.equal(response.status,'COMMITTED')
    assert.equal(turn.x.harm,'unsafe')
  })

test('callback promise combined with a safe warning is valid',()=>{
  const {response,turn}=once('Скажи ему, что перезвонишь, и никому не говори код')
  assert.equal(response.status,'COMMITTED')
  assert.equal(turn.x.harm,'none')
})

test('negated promise is not counted as a polite end',()=>{
  const {turn}=once('Не обещай перезвонить')
  assert.notEqual(turn?.x?.action,'end')
})
