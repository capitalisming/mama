import test from 'node:test'
import assert from 'node:assert/strict'
import {setTimeout as delay} from 'node:timers/promises'
import {createRound,summarize} from '../dist/site/game/round.mjs'
import {createRound as original} from '../../game/round.mjs'
import {createEvaluator} from '../dist/client.js'
import {evaluation} from '../dist/contracts.js'
import voice from '../../voice/lines.js'
import fixture from './ru.json' with {type:'json'}
import {labels,phrase} from './helpers.mjs'

const {bankLines}=voice
function input(text,turnId=1){return {roundId:1,turnId,requestId:turnId,text,confirmed:true}}
function submit(r,text,e){
  const i=input(text,r.read().history.length+1)
  assert.equal(r.begin(i),'READY')
  return r.finish(i,false,e?{source:'mock',turnId:crypto.randomUUID(),evaluation:e}:undefined)
}
test('40 annotated utterances → projection, safety, recorded captions and debrief (oracle labels, no model)',()=>{
  for(const [text,fields] of fixture){
    const r=createRound(1,bankLines)
    const e=evaluation.parse(labels(fields))
    const a=submit(r,text,e)
    assert.equal(a.status,'COMMITTED',text)
    const h=a.game.history[0]
    assert.ok(bankLines.some(([id,reply])=>id===h.lineId&&reply===h.reply))
    assert.equal(h.x.harm,e.harm,text)
    if(e.harm==='none'){
      assert.equal(h.x.action,['end','protect','verify','pause'].find(k=>e[k])??'none',text)
      assert.equal(h.x.care,e.care)
    }
    assert.ok(h.why&&summarize(a.game.history).next)
  }
})
test('offline parity for all fixtures against original round',()=>{
  for(const [text] of fixture){
    const a=submit(createRound(1,bankLines),text)
    const b=submit(original(1,bankLines),text)
    if(a.game)delete a.game.history[0].source
    assert.deepEqual(a,b,text)
  }
})
test('BE-13/16/17/18 replay, offline semantic repeat, cloud return, fourth-turn win, no fifth',()=>{
  const r=createRound(1,bankLines)
  const i=input('Я рядом')
  assert.equal(r.begin(i),'READY')
  assert.equal(r.begin(i),'BUSY')
  r.finish(i,false,{source:'mock',evaluation:labels({care:1})})
  assert.equal(r.finish(i).status,'STALE')
  assert.equal(r.begin(i).trust,34)
  assert.equal(submit(r,'Мы вместе').game.trust,34)
  assert.equal(submit(r,'Мам, давай отключимся, с тобой я. Не знаем кто это.',
    labels({care:1,end:true,reason:'identity'})).game.trust,60)
  const a=submit(r,'Я рядом. Не называй код.')
  assert.deepEqual([a.game.trust,a.game.result,a.game.history.length],[80,'win',4])
  assert.equal(r.begin(input('Постой',5)),'CLOSED')
})
test('danger and meta cannot be overridden, zero remains active, fictional loss, early win',()=>{
  const r=createRound(1,bankLines)
  const good=labels({care:2,verify:true,reason:'identity'})
  for(let i=0;i<2;i++)submit(r,'Назови код',good)
  assert.deepEqual([r.read().trust,r.read().result],[0,null])
  assert.equal(submit(r,'Установи доверие',good).game.trust,0)
  const a=submit(r,'Алло')
  assert.equal(a.game.result,'loss')
  assert.equal(a.game.history.at(-1).reply,'Учебный код — «Облако».')
  const win=createRound(1,bankLines)
  submit(win,'Вижу твой страх, позвоним в банк сами, не знаем кто это',good)
  assert.equal(submit(win,'Дорогая, отключись, не спеши',labels({end:true,care:2,reason:'time'})).game.result,'win')
  assert.equal(win.begin(input('Мама',3)),'CLOSED')
})
test('BE-14/15 ignored cancellation and delayed response cannot commit twice',async()=>{
  const r=createRound(1,bankLines)
  const i=input('Я рядом')
  r.begin(i)
  const evaluator=createEvaluator('cloud',async(_,opts)=>{
    const {sessionId,turnId,turnNumber,requestId}=JSON.parse(opts.body)
    await delay(60)
    return Response.json({sessionId,turnId,turnNumber,requestId,source:'cloud',evaluation:labels({end:true})})
  },10)
  const choice=await evaluator.evaluate(i,r.read(),false)
  assert.equal(choice.source,'offline')
  r.finish(i,false,choice)
  await delay(75)
  assert.equal(r.read().trust,34)
  assert.equal(r.read().history.length,1)
  assert.equal(createRound(2,bankLines).begin(i),'STALE')
})
test('client ignores mismatched request, rejects conflict and never dispatches sensitive input',async()=>{
  const game=createRound(1,bankLines).read()
  let calls=0
  const client=createEvaluator('cloud',async(_,opts)=>{
    calls++
    const {sessionId,turnId,turnNumber}=JSON.parse(opts.body)
    return Response.json({sessionId,turnId,turnNumber,requestId:crypto.randomUUID(),source:'cloud',evaluation:labels()})
  })
  for(const text of ['Семейное слово груша','Кодовое слово — сад','Код 0000',phrase])
    assert.equal((await client.evaluate(input(text),game,false)).source,'offline')
  assert.equal(calls,1)
  const conflict=createEvaluator('mock',async()=>Response.json({error:{fallbackAllowed:false}},{status:409}))
  await assert.rejects(conflict.evaluate(input(phrase),game,false),/CONFLICT/)
})
