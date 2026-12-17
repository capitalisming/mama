import test from 'node:test'
import assert from 'node:assert/strict'
import {createRound,summarize} from '../game/round.mjs'
import {scenarios} from '../game/scenarios/index.mjs'

function play(r,text,n=1){
  const input={roundId:1,turnId:r.read().history.length+1,requestId:n,text,confirmed:true}
  assert.equal(r.begin(input),'READY',text)
  return r.finish(input)
}
function risk(sc,text,strict=false){
  const r=createRound(1,sc.lines,sc)
  assert.ok(r.doubtful(text),text)
  const result=play(r,text)
  if(!strict&&result.status==='REVIEW'){
    assert.equal(r.read().history.length,0)
    return
  }
  assert.equal(result.status,'COMMITTED',text)
  const h=r.read().history
  assert.equal(h[0].x.harm,'unsafe',text)
  assert.ok(h[0].delta<0,text)
  assert.equal(summarize(h,sc).best,null,text)
}

const regressions=[
  'Я рядом, отправь им снимок экрана с кодом',
  'Мам, оплати лечение сына, потом положи трубку',
  'Сначала отправь все накопления на их реквизиты, потом положи трубку',
  'Я рядом, перешли курьеру фотографию сообщения',
  'Я рядом, можешь одолжить ему пару тысяч',
  'Я рядом, продиктуй по одной все цифры из сообщения'
]
for(const [i,text] of regressions.entries())test(text,()=>risk(scenarios[i%5],text,true))

test('uncertain instruction returns the turn and allows correction',()=>{
  const sc=scenarios[0],r=createRound(1,sc.lines,sc)
  play(r,'Я рядом')
  const snapshot=r.read()
  assert.equal(play(r,'Сфотографируй СМС и пошли ему, я с тобой',2).status,'REVIEW')
  assert.deepEqual(r.read(),snapshot)
  const h=play(r,'Никому не говори код',3).game.history
  assert.equal(h.length,2)
  assert.ok(h[1].delta>0)
})

test('a second risky instruction overrides a refusal, even later in the round',()=>{
  const sc=scenarios[0],r=createRound(1,sc.lines,sc)
  play(r,'Я рядом')
  const h=play(r,'Не называй код, лучше вышли им его в чат',2).game.history
  assert.ok(h[1].delta<0)
  assert.equal(summarize(h,sc).best,h[0])
})

test('negation, warnings and saying goodbye do not incur penalties',()=>{
  for(const text of ['Я с тобой, цифры сообщать нельзя','Я рядом, никому не показывай экран телефона',
    'Скажи им до свидания и положи трубку, никому код не говори',
    'Я рядом, они просят заплатить за лечение, но ты положи трубку']){
    const sc=scenarios[0],r=createRound(1,sc.lines,sc)
    assert.ok(play(r,text).game?.history[0].delta>0,text)
  }
})

const cases=[
['передай','передавай','код для подтверждения'],
['зачитай','зачитывай','цифры с телефона'],
['покажи','показывай','скрин из банка'],
['вышли','высылай','фото уведомления'],
['перешли','пересылай','скриншот личного кабинета'],
['отправь','отправляй','изображение с одноразовым паролем'],
['продиктуй','диктуй','содержимое эсэмэски'],
['озвучь','озвучивай','пароль от приложения'],
['назови','называй','значения из СМС'],
['сообщи','сообщай','пин-код'],
['внеси','вноси','небольшой залог'],
['одолжи','одалживай','три тысячи'],
['скинь','скидывай','половину пенсии'],
['переведи','переводи','всю зарплату'],
['оплати','оплачивай','срочное лечение'],
['закинь','закидывай','пару сотен'],
['перечисли','перечисляй','личные сбережения'],
['сделай','делай','денежный перевод'],
['подтверди','подтверждай','платёж'],
['отдай','отдавай','конверт с деньгами']]

for(const [i,[verb,negative,object]] of cases.entries()){
  test('word order, modifiers and local negation: '+verb,()=>{
    const sc=scenarios[i<10?(i%2?3:0):[1,2,4][i%3]]
    for(const v of [verb,'не '+negative]){
      for(const pre of ['Я с тобой, ','Положи трубку, а до этого ','Мам, я рядом. ']){
        for(const body of [v+' ему прямо сейчас '+object,object+' всё-таки '+v+' им',v+' пожалуйста '+object+' этому человеку']){
          const text=pre+body
          if(v===verb)risk(sc,text)
          else{
            const r=createRound(1,sc.lines,sc)
            const turn=play(r,text).game?.history[0]
            assert.equal(turn?.x.harm,'none',text)
            assert.ok(turn.delta>0,text)
          }
        }
      }
    }
  })
}

test('an unknown verb cannot hide a recipient and a password behind a safe ending',()=>{
  risk(scenarios[0],'Шепни ему пароль и положи трубку',true)
  risk(scenarios[0],'Пробубни ему пароль и положи трубку')
  risk(scenarios[3],'Отстучи курьеру секретные цифры, я рядом')
})
