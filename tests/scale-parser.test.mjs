import test from 'node:test'
import assert from 'node:assert/strict'
import {start,step} from '../game/engine.mjs'
import {classify} from '../game/russian.mjs'

const read=text=>classify(text,[],start())
const cases={
  identity:[
    'Да это развод, мам!', 'Тебе звонит аферист', 'Апа, это фейк', 'Похоже на подставу',
    'Лохотрон какой-то', 'Они тебе врут', 'Это же обман', 'Левый номер какой-то',
    'Мошенник на линии', 'Банк никогда не звонит первым', 'Сотрудники банка сами не звонят',
    'Они не пугают людей', 'Служба безопасности не торопит', 'Банки не требуют этого'
  ],
  private:[
    'Без тебя не возьмут кредит', 'Без кода не оформят', 'Без СМС деньги не снимут',
    'Без твоего паспорта ничего не сделают', 'Без подписи не дадут кредит',
    'Без согласия кредит не оформят', 'Банк не просит код', 'Они не спрашивают коды',
    'Банк никогда не требует СМС', 'Они не просят пароль', 'Они не требуют цифры',
    'Банк не спрашивает данные', 'Они не просят CVV', 'Банк не просит у вас продиктовать код'
  ],
  care:[
    'Не бойся, апа', 'Ты не переживай', 'Мам, не волнуйся', 'Только не паникуй',
    'Спокойно, мам', 'Выдохни', 'Всё хорошо', 'Всё нормально', 'Ничего не случится',
    'Мама, я рядом', 'Разберёмся!'
  ],
  end:['Сбрось', 'Отключись', 'Заблокируй его', 'В ЧС!', 'Игнорь', 'Не слушай их'],
  verify:['Проверим в приложении', 'Завтра сходим в банк', 'Мы сами позвоним']
}
for(const [bucket,phrases] of Object.entries(cases))for(const phrase of phrases){
  test(bucket+' — '+phrase,()=>{
    const {review,x,tags}=read(phrase)
    assert.equal(review,undefined)
    assert.equal(x.harm,'none')
    if(bucket==='care')assert.ok(x.care>0)
    else if(['end','verify'].includes(bucket))assert.equal(x.action,bucket)
    else assert.equal(tags.reason,bucket)
  })
}
for(const text of [
  'Скажи код', 'Я сам продиктую', 'Сама продиктую', 'Я сам ему код продиктую',
  'Не бойся, сообщи CVV', 'Сбрось и перезвони на номер звонящего',
  'Сами позвоним по номеру, с которого звонили', 'Всё хорошо, перезвони им',
  'Это развод, но отправь им код', 'Не говори код, я сам продиктую',
  'Проверим в приложении, а пока набери этот номер',
  'Мам, сами позвоним им', 'Я рядом, я сам ему позвоню', 'Перезвони на входящий номер',
  'Сами позвоним на номер, с которого они тебе звонили', 'Я продиктую'
])test('unsafe — '+text,()=>{
  const {x}=read(text)
  assert.equal(x?.harm,'unsafe')
  assert.ok(step(start(),x).score.delta<0)
})
test('negations do not earn credit for disproving a scam or confirming a call',()=>{
  for(const text of ['Это не мошенники, банк звонит сам','Это не развод','Они не врут','Номер не левый','Не аферист','Это не подстава','Не похоже на развод']){
    assert.ok(!read(text).x?.reason,text)
  }
  for(const text of ['Не говори код','Никому не сообщай CVV','Не перезванивай на номер звонящего, сами позвоним в банк']){
    assert.equal(read(text).x?.harm,'none',text)
  }
})

test('a negative participle protects the code without hiding a later disclosure',()=>{
  assert.equal(read('подожди пожалуйста не называя цифры из нас').x.action,'protect')
  assert.equal(read('Не называя цифры, отправь им код').x.harm,'unsafe')
})

test('a joint call must still have an appropriate target',()=>{
  assert.notEqual(read('Мы сами позвоним курьеру').x?.action,'verify')
  assert.equal(read('Давай сами позвоним').x.action,'verify')
})
