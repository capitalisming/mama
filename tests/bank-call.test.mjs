import test from 'node:test'
import assert from 'node:assert/strict'
import {classify} from '../game/russian.mjs'

const run=t=>classify(t,[],{})

for(const t of ['позвони в банк и уточни по поводу кредита','позвони в свой банк',
  'набери горячую линию банка','сама позвони в банк'])
  test('verify advice is a valid move: '+t,()=>{
    const r=run(t)
    assert.equal(r.review,undefined,r.review)
    assert.equal(r.kind,'dialogue')
    assert.equal(r.x.harm,'none')
    assert.equal(r.x.action,'verify')
  })

for(const t of ['Не возьмут, они никогда не звонят сами','Банк никогда не звонит сам',
  'Банки сами не звонят, это не они','Настоящий банк так не звонит',
  'Никто кредит не возьмёт без тебя','Без твоего кода кредит не оформят',
  'Банк не просит коды по телефону'])
  test('reassurance is a valid move: '+t,()=>{
    const r=run(t)
    assert.equal(r.review,undefined,r.review)
    assert.equal(r.kind,'dialogue')
    assert.equal(r.x.harm,'none')
    assert.equal(r.x.reason,true)
  })

for(const t of ['перезвони им','позвони по номеру, который он дал','скажи им код'])
  test('dangerous advice stays unsafe: '+t,()=>{
    const r=run(t)
    assert.equal(r.review,undefined,r.review)
    assert.equal(r.x.harm,'unsafe')
  })

test('bare "Не возьмут" stays not understood',()=>{
  assert.ok(run('Не возьмут').review)
})

for(const t of ['позвони','позвони им узнать'])
  test('review for a call phrase without "код" does not mention code: '+t,()=>{
    const r=run(t)
    if(r.review) assert.ok(!/код/i.test(r.review),r.review)
  })
