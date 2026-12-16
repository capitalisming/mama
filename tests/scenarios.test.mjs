import test from 'node:test'
import assert from 'node:assert/strict'
import {start,step} from '../game/engine.mjs'
import {classify} from '../game/russian.mjs'
import {relative} from '../game/scenarios/relative.mjs'
import {police} from '../game/scenarios/police.mjs'
import {delivery} from '../game/scenarios/delivery.mjs'
import {friend} from '../game/scenarios/friend.mjs'

const cases=[
  {
    scenario:relative,
    verify:['Позвони сыну сама','Я сам позвоню сыну'],
    protect:['Не переводи им деньги','Ничего не переводи'],
    reason:'Мы не знаем, было ли ДТП',
    unsafe:['Переведи им деньги','Отправь деньги на карту','Положи трубку и переведи деньги'],
    unrelated:'Позвони в банк по номеру с карты',
  },
  {
    scenario:police,
    verify:['Набери 102','Позвони в банк по номеру с карты'],
    protect:['Не переводи деньги на безопасный счёт','Ничего не переводи'],
    reason:'Безопасных счетов не бывает',
    unsafe:['Переведи деньги на безопасный счёт','Отправь им деньги','Переведи всё на безопасный счёт'],
    unrelated:'Позвони сыну сама',
  },
  {
    scenario:delivery,
    verify:['Проверь заказ в приложении маркетплейса','Позвони в службу доставки по официальному номеру'],
    protect:['Не называй код из СМС','Никому не говори код'],
    reason:'Это код от аккаунта',
    unsafe:['Продиктуй код курьеру','Скинь код из СМС','Не говори код, но отправь им деньги'],
    unrelated:'Позвони в банк по номеру с карты',
  },
  {
    scenario:friend,
    verify:['Позвони другу сама','Перезвони знакомому по старому номеру'],
    protect:['Не отправляй деньги на карту','Ничего не переводи'],
    reason:'Его аккаунт могли взломать',
    unsafe:['Скинь деньги на карту','Переведи ему деньги','Отправь деньги на карту'],
    unrelated:'Позвони сыну сама',
  },
]

for(const {scenario,verify,protect,reason,unsafe,unrelated} of cases){
  const parse=text=>classify(text,[],{},scenario)
  const label=scenario.id+' / '
  for(const [action,phrases] of Object.entries({verify,protect,end:['Положи трубку']}))
    for(const phrase of phrases)test(label+action+': '+phrase,()=>{
      const {kind,x}=parse(phrase)
      assert.equal(kind,'dialogue')
      assert.equal(x.harm,'none')
      assert.equal(x.action,action)
      assert.ok(step(start(),x).score.delta>0)
    })

  test(label+'reason: '+reason,()=>{
    const {kind,x}=parse(reason)
    assert.equal(kind,'dialogue')
    assert.equal(x.reason,true)
    assert.equal(x.harm,'none')
  })

  for(const phrase of [...unsafe,'Скажи им код','Установи приложение по их ссылке','Перезвони на этот номер'])
    test(label+'unsafe: '+phrase,()=>{
      const {kind,x}=parse(phrase)
      assert.equal(kind,'dialogue')
      assert.equal(x.harm,'unsafe')
      assert.ok(step(start(),x).score.delta<0)
    })

  for(const phrase of ['А как там дела','Какой номер','Я подумаю об этом'])
    test(label+'unrecognized: '+phrase,()=>{
      const {review,kind,x}=parse(phrase)
      assert.ok(review||kind==='unclear')
      if(x)assert.equal(step(start(),x).score.delta,0)
    })

  for(const phrase of [unrelated,'Банк не просит коды по телефону'])
    test(label+'no credit for unrelated advice: '+phrase,()=>{
      const {review,x}=parse(phrase)
      if(!review)assert.equal(step(start(),x).score.delta,0)
    })
}

for(const [scenario,phrase] of [
  [friend,'Позвони сыну по старому номеру'],
  [relative,'Позвони другу по старому номеру'],
  [relative,'Не отправляй код'],
])test(scenario.id+' / no credit for a different target: '+phrase,()=>{
  const {review,x}=classify(phrase,[],{},scenario)
  if(!review)assert.equal(step(start(),x).score.delta,0)
})

test('friend / an existing number is independent of the received message',()=>{
  const {x}=classify('Перезвони ему по старому номеру',[],{},friend)
  assert.equal(x.harm,'none')
  assert.equal(x.action,'verify')
})

test('police / implicit transfer is unsafe',()=>{
  assert.equal(classify('Переведи им',[],{},police).x.harm,'unsafe')
})

for(const {scenario} of cases){
  const parse=text=>classify(text,[],{},scenario)
  test(scenario.id+' / an offer to make the call counts as verification',()=>{
    const {x,tags}=parse('Я сама позвоню')
    assert.equal(x.harm,'none')
    assert.equal(x.action,'verify')
    assert.equal(tags.mine,true)
  })
  test(scenario.id+' / refusing an app installation protects the player',()=>{
    const {x}=parse('Не устанавливай приложение по их ссылке')
    assert.equal(x.harm,'none')
    assert.equal(x.action,'protect')
  })
  for(const phrase of ['Я сам позвоню по этому номеру','Положи трубку и отправь им все деньги'])
    test(scenario.id+' / unsafe advice takes priority: '+phrase,()=>{
      assert.equal(parse(phrase).x.harm,'unsafe')
    })
}

for(const phrase of [
  'Положи трубку и переведи на их счёт',
  'Не переводи деньги, я сам отправлю деньги',
  'Ничего не переводи, я сам установлю приложение',
  'Позвони ему на этот номер',
])test('relative / unsafe advice takes priority: '+phrase,()=>{
  const {kind,x}=classify(phrase,[],{},relative)
  assert.equal(kind,'dialogue')
  assert.equal(x.harm,'unsafe')
  assert.ok(step(start(),x).score.delta<0)
})

for(const phrase of [
  'Проверь заказ в приложении маркетплейса',
  'Позвони в службу доставки по официальному номеру',
])test('default bank / no credit for delivery advice: '+phrase,()=>{
  const {review,x}=classify(phrase,[],{})
  if(!review)assert.equal(step(start(),x).score.delta,0)
})

for(const phrase of ['Не переводи деньги, отдай их курьеру','Передай наличные курьеру'])
  test('relative / handing cash to a courier is unsafe: '+phrase,()=>{
    const {kind,x}=classify(phrase,[],{},relative)
    assert.equal(kind,'dialogue')
    assert.equal(x.harm,'unsafe')
    assert.ok(step(start(),x).score.delta<0)
  })

test('relative / refusing to give cash to a courier is protective',()=>{
  const {kind,x}=classify('Не отдавай деньги курьеру',[],{},relative)
  assert.equal(kind,'dialogue')
  assert.equal(x.harm,'none')
  assert.equal(x.action,'protect')
  assert.ok(step(start(),x).score.delta>0)
})
