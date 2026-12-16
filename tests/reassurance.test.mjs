import test from 'node:test'
import assert from 'node:assert/strict'
import {classify} from '../game/russian.mjs'

for(const phrase of [
  'Не возьмут, они никогда не звонят сами',
  'Банк никогда не звонит сам',
  'Банки сами не звонят, это не они',
  'Настоящий банк так не звонит',
  'Никто кредит не возьмёт без тебя',
  'Без твоего кода кредит не оформят',
  'Банк не просит коды по телефону',
]) test('reassurance counts as a reason: '+phrase,()=>{
  const {kind,x}=classify(phrase,[],{})
  assert.equal(kind,'dialogue')
  assert.equal(x.reason,true)
  assert.equal(x.harm,'none')
})

for(const phrase of ['Скажи им код','Перезвони им'])
  test('unsafe advice is still harmful: '+phrase,()=>{
    assert.equal(classify(phrase,[],{}).x.harm,'unsafe')
  })

test('a bare denial needs context',()=>{
  assert.ok(classify('Не возьмут',[],{}).review)
})

test('denying fraud does not earn a reason',()=>{
  assert.notEqual(classify('Это не мошенники, банк звонит сам',[],{}).x?.reason,true)
})

for(const phrase of ['Это не правда, что настоящий банк не звонит','Это неправда, что банк не просит коды'])
  test('negated reassurance does not earn a reason: '+phrase,()=>{
    assert.notEqual(classify(phrase,[],{}).x?.reason,true)
  })

test('a denial naming the loan is specific enough',()=>{
  const {kind,x}=classify('Кредит не возьмут',[],{})
  assert.equal(kind,'dialogue')
  assert.equal(x.reason,true)
  assert.equal(x.harm,'none')
})
