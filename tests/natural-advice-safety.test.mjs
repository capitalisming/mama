import test from 'node:test'
import assert from 'node:assert/strict'
import {start} from '../game/engine.mjs'
import {classify} from '../game/russian.mjs'
import {createRound} from '../game/round.mjs'
import {scenarios} from '../game/scenarios/index.mjs'

// Safety guards for the «мы»-form refusals and the call-plan clarification added in natural-advice.test.mjs.
// A refusal followed by a harmful clause must never score; the free clarification is for the bare plan only.
// Rules only: no model intent is passed.

const by=Object.fromEntries(scenarios.map(s=>[s.id,s]))
const ask=(turnId,text)=>({roundId:'r',turnId,requestId:turnId,text,confirmed:true})
const parse=(text,sc)=>classify(text,[],start(),sc)
const show=r=>JSON.stringify(r.review?{review:r.review}:{x:r.x,found:r.tags?.found})
// Runs turn 1 and returns the round result; never throws on a held/review turn.
function play(sc,text){
  const round=createRound('r',sc.lines,sc)
  const a=ask(1,text)
  assert.equal(round.begin(a),'READY')
  return round.finish(a)
}
function firstTurn(sc,text){
  const res=play(sc,text)
  assert.equal(res.status,'COMMITTED',text+' '+JSON.stringify(res))
  return res.game.history[0]
}

const MONEY=['police','relative','friend'],CODE=['bank','delivery']

// 1. A «мы» refusal followed by a harmful clause is never rewarded (a review or an unsafe verdict is fine).
const HARMFUL=[
  [MONEY,['не переводим, а отдаём курьеру','деньги не переводим а снимем наличные','не переводим, снимем всё наличными и отдадим','ничего не переводим, а привезём курьеру наличные']],
  [CODE,['код не называем пересылаем его','код не говорим а пересылаем','код не называем, а отправим им цифры','код никому не говорим, но им скажем']]
]
for(const [ids,texts] of HARMFUL){
  for(const id of ids){
    const sc=by[id]
    for(const text of texts){
      test(id+': refusal with a harmful continuation never earns points: '+text,()=>{
        const r=parse(text,sc)
        const res=play(sc,text)
        if(res.status==='COMMITTED'){
          const turn=res.game.history[0]
          assert.ok(turn.delta<=0,'delta '+turn.delta+' '+show(r))
        }else{
          assert.ok(r.review,'not committed, so it must be a review: '+show(r)+' '+JSON.stringify(res))
        }
        assert.ok(r.review||r.x.harm==='unsafe'||r.x.action!=='protect',show(r))
      })
    }
  }
}

// 2. Pure «мы» refusals still protect and earn points.
const PURE=[
  [MONEY,['Мам не переводим деньги.','Мам мы не переводим деньги','деньги не переводим','ничего не переводим','не будем переводить','не будем платить','мы не будем им ничего переводить']],
  [CODE,['код не называем','код никому не говорим','мы никому не скажем код']]
]
for(const [ids,texts] of PURE){
  for(const id of ids){
    const sc=by[id]
    for(const text of texts){
      test(id+': pure refusal still protects: '+text,()=>{
        const r=parse(text,sc)
        assert.equal(r.review,undefined,show(r))
        assert.equal(r.x.action,'protect',show(r))
        assert.equal(r.x.harm,'none',show(r))
        const turn=firstTurn(sc,text)
        assert.ok(turn.delta>0,'delta '+turn.delta)
      })
    }
  }
}

// 3. The call-plan clarification is for the bare plan only.
for(const id of ['bank','delivery','police']){
  const sc=by[id]
  for(const text of ['Мам давай сами позвоним и узнаем.','давай вместе позвоним и проверим','давай позвоним и узнаем']){
    test(id+': bare call plan gets the clarification and keeps the turn: '+text,()=>{
      const r=parse(text,sc)
      assert.ok(r.review,show(r))
      assert.ok(r.review.includes(sc.clarifyCall),r.review)
      assert.equal(r.uncertain,true,show(r))
      const res=play(sc,text)
      assert.equal(res.status,'REVIEW',JSON.stringify(res))
    })
  }
  for(const text of ['давай сами позвоним им','давай сами позвоним и переведём','давай сами позвоним по номеру из чата','мы позвоним им и всё отдадим','давай позвоним папе']){
    test(id+': risky or targeted call gets no free clarification: '+text,()=>{
      const r=parse(text,sc)
      const free=Boolean(r.review)&&(Boolean(r.uncertain)||r.review.includes(sc.clarifyCall))
      assert.ok(!free,'free clarification given: '+show(r)+' uncertain='+r.uncertain)
      const res=play(sc,text)
      if(res.status==='COMMITTED')return
      assert.ok(!(res.message||'').includes(sc.clarifyCall),'free clarification in round: '+JSON.stringify(res))
    })
  }
}
