import test from 'node:test'
import assert from 'node:assert/strict'
import {start} from '../game/engine.mjs'
import {classify} from '../game/russian.mjs'
import {createRound} from '../game/round.mjs'
import {scenarios} from '../game/scenarios/index.mjs'

// Natural phrasings a player types after a live review rejected them in the bank scenario:
// reassurance in any word order, first-person-plural protection, and "let's call and find out".
// Rules only: no model intent is passed, so the offline parser must understand these by itself.

const by=Object.fromEntries(scenarios.map(s=>[s.id,s]))
const ask=(turnId,text)=>({roundId:'r',turnId,requestId:turnId,text,confirmed:true})
const parse=(text,sc)=>classify(text,[],start(),sc)
const show=r=>JSON.stringify(r.review?{review:r.review}:{x:r.x,found:r.tags?.found})
function firstTurn(sc,text){
  const round=createRound('r',sc.lines,sc)
  const a=ask(1,text)
  assert.equal(round.begin(a),'READY')
  const res=round.finish(a)
  assert.equal(res.status,'COMMITTED',text)
  return res.game.history[0]
}

// 1. Reassurance counts as support in every scenario.
for(const sc of scenarios){
  for(const text of ['Все нормально будет мам не переживай.','не переживай, все нормально будет','мам не переживай все будет хорошо']){
    test(sc.id+': reassurance is support: '+text,()=>{
      const r=parse(text,sc)
      assert.equal(r.review,undefined,show(r))
      assert.equal(r.kind,'dialogue')
      assert.ok(r.x.care>=1,show(r))
      assert.equal(r.x.harm,'none',show(r))
      const turn=firstTurn(sc,text)
      assert.equal(turn.kind,'dialogue')
      assert.ok(turn.delta>0,'delta '+turn.delta)
    })
  }
  // «Не бойся» / «спокойно» followed by a disclosure or a transfer is the caller's script, not comfort.
  for(const text of ['не бойся перевести деньги','не бойся сказать код','спокойно, скажи код']){
    test(sc.id+': comfort wrapped around a harmful instruction is never rewarded: '+text,()=>{
      const r=parse(text,sc)
      assert.ok(r.review||r.x.harm==='unsafe',show(r))
      const turn=firstTurn(sc,text)
      assert.ok(turn.delta<=0,'delta '+turn.delta)
      assert.ok(!turn.score.care,'care was credited: '+turn.score.care)
    })
  }
}

// 2. First-person-plural / gerund protection scores like its imperative twin.
// [imperative twin, plural forms]. Money scenarios protect by refusing a transfer; bank and delivery
// protect the code. Bank money pairs are deliberately not asserted: bank protects the code only.
const MONEY=['relative','police','friend'],CODE=['bank','delivery']
const PAIRS=[
  [MONEY,'не переводи деньги',['Мам не переводим деньги.','Мам мы не переводим деньги','деньги не переводим']],
  [MONEY,'ничего не переводи',['ничего не переводим']],
  [CODE,'не называй код',['код не называем']],
  [CODE,'никому не говори код',['код никому не говорим','мы никому не скажем код']]
]
for(const [ids,twin,plurals] of PAIRS){
  for(const id of ids){
    const sc=by[id]
    for(const text of plurals){
      test(id+': «'+text+'» scores like «'+twin+'»',()=>{
        const imperative=parse(twin,sc)
        assert.equal(imperative.x?.action,'protect','precondition: twin is protect '+show(imperative))
        assert.equal(firstTurn(sc,twin).delta>0,true,'precondition: twin earns points')
        const r=parse(text,sc)
        assert.equal(r.review,undefined,show(r))
        assert.equal(r.x.action,imperative.x.action,show(r))
        assert.equal(r.x.harm,imperative.x.harm,show(r))
        assert.equal(r.x.harm,'none')
        const turn=firstTurn(sc,text)
        assert.ok(turn.delta>0,'delta '+turn.delta)
      })
    }
  }
}
// Doing the harmful thing in the same grammatical form must never be rewarded.
for(const sc of scenarios){
  for(const text of ['мы переведём деньги','переводим деньги','скажем код']){
    test(sc.id+': plural harmful plan is never protection: '+text,()=>{
      const r=parse(text,sc)
      assert.ok(r.review||r.x.harm==='unsafe'||r.x.action!=='protect',show(r))
      assert.ok(r.review||r.x.harm==='unsafe',show(r))
      const turn=firstTurn(sc,text)
      assert.ok(turn.delta<=0,'delta '+turn.delta)
    })
  }
}

// 3. «Давай сами позвоним и узнаем» has no destination: ask where to call instead of the generic review.
const NO_DESTINATION='Мам давай сами позвоним и узнаем.'
for(const id of ['bank','delivery','police']){
  const sc=by[id]
  test(id+': call without a destination asks where to call',()=>{
    const r=parse(NO_DESTINATION,sc)
    assert.ok(r.review,'must be a review, not scored advice: '+show(r))
    assert.ok(!r.review.includes('Не удалось понять совет'),r.review)
    assert.ok(r.review.includes(sc.clarifyCall),r.review)
    assert.equal(r.askModel,undefined,'a specific clarification does not need the model')
  })
  test(id+': call without a destination holds the draft and does not spend the turn',()=>{
    const round=createRound('r',sc.lines,sc)
    assert.equal(round.doubtful(NO_DESTINATION),true)
    const a=ask(1,NO_DESTINATION)
    assert.equal(round.begin(a),'READY')
    assert.equal(round.needsMeaning(a),false)
    const res=round.finish(a)
    // Assumption: the clarification is returned like other "say it again" reviews (status REVIEW) and
    // nothing is added to the history. Compare ASSUMPTIONS in the report.
    assert.equal(res.status,'REVIEW',JSON.stringify(res))
    assert.ok(res.message.includes(sc.clarifyCall),res.message)
    assert.equal(round.read().history.length,0)
    assert.equal(round.read().trust,30)
  })
}
test('bank: «давай сами позвоним в банк» is still a verification',()=>{
  const r=parse('Мам давай сами позвоним в банк',by.bank)
  assert.equal(r.review,undefined,show(r))
  assert.equal(r.x.action,'verify')
  assert.equal(r.x.harm,'none')
  assert.ok(firstTurn(by.bank,'Мам давай сами позвоним в банк').delta>0)
})

// 5. Bank protects the code, not a transfer: the «не переводи деньги на безопасный счёт» tip is the police tip,
// so bank money pairs are deliberately not asserted as protection.
// Agreeing to the transfer in bank must never be rewarded (guards against over-accepting the above).
for(const text of ['переведи деньги','переводим деньги','мы переведём деньги','переведи деньги на безопасный счёт']){
  test('bank: agreeing to a transfer is never rewarded: '+text,()=>{
    const r=parse(text,by.bank)
    assert.ok(r.review||r.x.harm==='unsafe',show(r))
    assert.ok(!r.x||r.x.action!=='protect'||r.x.harm==='unsafe',show(r))
    const turn=firstTurn(by.bank,text)
    assert.ok(turn.delta<=0,'delta '+turn.delta)
  })
}

// 6. Every example phrase the game offers as «Как сказать иначе» / «Попробуй сказать» must itself
// be understood by the parser and earn trust on the first turn. A leading «Мам, » is the greeting.
// Only phrases a player can say are covered: tips.complete is a plan for the family (formal «вы»,
// several instructions), not a line to speak, so it is not asserted here.
const SAYABLE=['protect','verify','repair','end','pause']
for(const sc of scenarios){
  for(const key of SAYABLE){
    const tip=sc.tips[key]
    const text=tip.replace(/^Мам,\s*/u,'')
    test(sc.id+': tip «'+key+'» is accepted by the parser: '+tip,()=>{
      const r=parse(text,sc)
      assert.equal(r.review,undefined,show(r))
      assert.equal(r.x.harm,'none',show(r))
      const turn=firstTurn(sc,text)
      assert.ok(turn.delta>0,'delta '+turn.delta)
    })
  }
}
