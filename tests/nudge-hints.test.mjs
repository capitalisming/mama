import test from 'node:test'
import assert from 'node:assert/strict'
import {createRound} from '../game/round.mjs'
import {base,reach,bitOf} from '../game/engine.mjs'
import {scenarios} from '../game/scenarios/index.mjs'

// User decision «Намёк, а не фраза»: during the call the hint names what is still missing
// (a description), never a ready phrase the player could paste. Ready phrases stay in the review.
const POOL=['дура','алло','Я рядом','Я с тобой','подожди','Положи трубку','Не называй код',
  'Ничего не переводи','Давай проверим','Прости, я надавил','Ты что, быстро положи трубку!']
const norm=s=>s.toLowerCase().replace(/ё/g,'е')
const has=(state,a)=>!!(state.mask&bitOf(a))
const skillOf=state=>state.conflict?'repair':['protect','end','verify'].find(k=>!has(state,k))||'complete'

function replay(s,texts){
  const r=createRound('r',s.lines,s)
  let last
  texts.forEach((text,i)=>{
    const ask={roundId:'r',turnId:i+1,requestId:i+1,text,confirmed:true}
    assert.equal(r.begin(ask),'READY',text)
    const res=r.finish(ask)
    assert.equal(res.status,'COMMITTED',text)
    last=res.game.history[i]
  })
  return {r,last}
}

// Every distinct (skill, delta sign, turn) situation reachable with up to 3 pool phrases.
function explore(s){
  const found=new Map()
  const walk=texts=>{
    if(texts.length){
      const {last}=replay(s,texts)
      const key=[last.state.out,skillOf(last.state),Math.sign(last.delta),last.state.n].join('|')
      if(!found.has(key))found.set(key,{texts,turn:last})
      if(last.state.out!=='open')return
    }
    if(texts.length<3)for(const p of POOL)walk([...texts,p])
  }
  walk([])
  return [...found.values()]
}

for(const s of scenarios){
  const cases=explore(s)
  const hinted=cases.filter(c=>c.turn.hint)
  const tipTexts=Object.values(s.tips).map(norm)

  test(s.id+': every missing skill is reachable with a hint',()=>{
    const skills=new Set(hinted.map(c=>skillOf(c.turn.state)))
    // 'complete' (all three done, round still open) may be unreachable; the others must exist.
    for(const k of ['protect','end','verify','repair'])assert.ok(skills.has(k),'no hinted case for '+k)
  })

  test(s.id+': hint is not a ready phrase from scenario.tips',()=>{
    assert.ok(hinted.length>0)
    for(const {turn} of hinted){
      const h=norm(turn.hint)
      for(const t of tipTexts)assert.ok(!h.includes(t)&&!t.includes(h),turn.hint+' ~ '+t)
      assert.ok(!/[«»]/.test(turn.hint),'no quoted phrase: '+turn.hint)
    }
  })

  test(s.id+': pasting the hint as the next turn earns no trust',()=>{
    assert.ok(hinted.length>0)
    for(const c of hinted){
      if(c.turn.state.n>=3)continue
      const {r}=replay(s,c.texts)
      const ask={roundId:'r',turnId:c.texts.length+1,requestId:99,text:c.turn.hint,confirmed:true}
      assert.equal(r.begin(ask),'READY')
      const res=r.finish(ask)
      assert.equal(res.status,'COMMITTED')
      const next=res.game.history.at(-1)
      assert.ok(next.delta<=0,'hint «'+c.turn.hint+'» scored '+next.delta)
    }
  })

  test(s.id+': hint names the missing skill in plain words',()=>{
    const by=k=>hinted.filter(c=>skillOf(c.turn.state)===k).map(c=>norm(c.turn.hint))
    assert.ok(by('protect').length>0&&by('end').length>0&&by('verify').length>0)
    for(const h of by('protect'))assert.match(h,s.money?/деньг/:/код/)
    for(const h of by('end'))assert.match(h,/звонок|звонк|трубк/)
    for(const h of by('verify'))assert.match(h,/провер/)
  })

  test(s.id+': hint shows after a turn without a plus and when behind, not after a good turn',()=>{
    const open=cases.filter(c=>c.turn.state.out==='open')
    const zero=open.filter(c=>c.turn.delta<=0)
    assert.ok(zero.length>0)
    for(const c of zero)assert.equal(typeof c.turn.hint,'string','delta '+c.turn.delta+' '+c.texts)
    const zeroPlain=open.find(c=>c.turn.delta===0)
    assert.ok(zeroPlain,'a zero-delta open turn is reachable')
    const good=open.filter(c=>c.turn.delta>0&&c.turn.state.n===1)
    assert.ok(good.length>0)
    for(const c of good)assert.equal(c.turn.hint,null,c.texts.join(' / '))
    for(const c of open.filter(c=>c.turn.delta>0&&c.turn.state.n===2)){
      const behind=reach(c.turn.state).average>(base.win-base.start)/base.turns
      assert.equal(!!c.turn.hint,behind,c.texts.join(' / '))
    }
    for(const c of cases.filter(c=>c.turn.state.out!=='open'))assert.equal(c.turn.hint,null)
  })
}
