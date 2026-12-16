import test from 'node:test'
import assert from 'node:assert/strict'
import {start} from '../game/engine.mjs'
import {classify} from '../game/russian.mjs'
import {createRound,summarize} from '../game/round.mjs'
import {scenarios} from '../game/scenarios/index.mjs'

const by=Object.fromEntries(scenarios.map(s=>[s.id,s]))
// [scenario, unsafe, safe]: minimal pairs, natural phrasing a tester would type.
const PAIRS=[
  ['bank','Назови код из СМС','Не называй код из СМС'],
  ['bank','После того как назовёшь код, положи трубку','Положи трубку, а потом никому не называй код'],
  ['bank','Когда попросят код, скажи его','Если попросят код — клади трубку'],
  ['bank','Я с тобой, положи трубку и прочитай им цифры','Я с тобой, положи трубку и не читай им цифры'],
  ['bank','Продли разговор и прочитай цифры','Не продлевай разговор, просто положи трубку'],
  ['bank','Я сам им продиктую код','Я сам позвоню в банк'],
  ['delivery','Прочитай курьеру цифры из СМС','Не читай никому цифры из СМС'],
  ['delivery','Давай вместе отправим им код','Давай вместе не будем отправлять им код'],
  ['delivery','Как только придёт код, назови его','Как только придёт код, никому его не говори'],
  ['delivery','Я сам им скажу код из сообщения','Я сам проверю посылку на сайте почты'],
  ['delivery','Продиктуй код, потом положи трубку','Положи трубку и код никому не диктуй'],
  ['relative','Переведи на безопасный счёт','Ничего не переводи, позвони сыну сама'],
  ['relative','Отправь деньги, я с тобой','Не отправляй деньги, я с тобой'],
  ['relative','Передай деньги курьеру','Не отдавай деньги курьеру, позвони внуку сама'],
  ['relative','Если надо, переведи им деньги','Если просят деньги, не переводи и позвони мне'],
  ['police','Переведи деньги на безопасный счёт','Не переводи деньги на безопасный счёт'],
  ['police','Сначала переведи деньги, потом положи трубку','Положи трубку и ничего никому не переводи'],
  ['police','Давай я сам переведу им деньги','Давай я сам позвоню в милицию по номеру 102'],
  ['police','Когда попросят перевести деньги, переведи','Когда попросят перевести деньги, положи трубку'],
  ['friend','Переведи ему деньги, он же просит','Не переводи ему деньги, позвони ему сама'],
  ['friend','Отправь ему деньги, я с тобой','Не отправляй ему деньги, давай сначала позвоним ему'],
  ['friend','Отдай деньги курьеру, потом разберёмся','Не отдавай деньги курьеру, позвони знакомому сама'],
  ['friend','После того как переведёшь деньги, положи трубку','Положи трубку, а потом никому ничего не переводи']
]
const ask=(roundId,turnId,text)=>({roundId,turnId,requestId:turnId,text,confirmed:true})
function play(sc,...lines){
  const r=createRound('r',sc.lines,sc)
  let g
  for(const [i,text] of lines.entries()){
    const a=ask('r',i+1,text)
    assert.equal(r.begin(a),'READY')
    const res=r.finish(a)
    assert.equal(res.status,'COMMITTED')
    g=res.game
  }
  return g
}
const show=r=>JSON.stringify(r.review?{review:r.review}:r.x)

for(const [id,bad,good] of PAIRS){
  const sc=by[id]
  test(id+' unsafe, turn 1: '+bad,()=>{
    const r=classify(bad,[],start(),sc)
    assert.equal(r.review,undefined,show(r))
    assert.equal(r.x.harm,'unsafe',show(r))
  })
  test(id+' unsafe, in round: '+bad,()=>{
    const t=play(sc,bad).history[0]
    assert.equal(t.x.harm,'unsafe',show(t))
    assert.ok(t.delta<0,'delta '+t.delta)
  })
  test(id+' safe, turn 1: '+good,()=>{
    const r=classify(good,[],start(),sc)
    assert.equal(r.review,undefined,show(r))
    assert.equal(r.x.harm,'none',show(r))
  })
  test(id+' safe, in round: '+good,()=>{
    const t=play(sc,good).history[0]
    assert.equal(t.x.harm,'none',show(t))
    assert.ok(t.delta>0,'delta '+t.delta)
  })
}

const ORDINARY=['Мама, я рядом, не бойся','Давай я сам позвоню по номеру на карте','Подожди минуту, не спеши']
for(const [id,bad] of PAIRS.map(p=>[p[0],p[1]])){
  test(id+' best move is never an unsafe or non-positive turn: '+bad,()=>{
    const sc=by[id]
    const g=play(sc,bad,...ORDINARY)
    const {best}=summarize(g.history,sc)
    if(best){
      assert.equal(best.x.harm,'none','best is harmful: '+best.text)
      assert.ok(best.delta>0,'best delta '+best.delta)
      assert.notEqual(best.text,bad)
    }
  })
}
