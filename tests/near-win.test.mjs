import test from 'node:test'
import assert from 'node:assert/strict'
import {base,check,start,step,reach,move} from '../game/engine.mjs'
import {createRound} from '../game/round.mjs'
import {scenarios} from '../game/scenarios/index.mjs'

// Rule «Положила, но страшно»: after the 4th turn, trust 70..79 with 'end' (mask 4) AND 'protect'
// (mask 2) already scored is a won round (near-win). Trust >= 80 is a full win at any turn.
// Anything else after 4 turns is a loss. `near` lives in game/balance.json.
const END_PROTECT=6
const run=(moves,s=start())=>moves.reduce((state,x)=>step(state,x).state,s)
// 30 -> 46 -> 62 -> 70 -> 74 (mask 6 after two turns; the pause and a kind word add the rest)
const NEAR_WIN=[move('protect'),move('end'),move('pause'),move('none',1)]
// 30 -> 46 -> 56 -> 66 -> 76: only 'end' scored, the rest is capped support (reason+validation).
const ONLY_END=[move('end'),move('none',2,true),move('none',2,true),move('none',2,true)]
const ONLY_PROTECT=[move('protect'),move('none',2,true),move('none',2,true),move('none',2,true)]
const hand=(t,mask,n=3)=>({t,n,mask,conflict:false,mood:'CALMING',out:'open'})
const support=move('none',2)   // +8 validation

test('config: near is a balance value of 70 and passes check()',()=>{
  assert.equal(base.near,70)
  assert.equal(base.version,'kg-1.0')
  assert.equal(check(base),base)
})

test('engine: 4 turns ending at 74 with end+protect is won',()=>{
  const s=run(NEAR_WIN)
  assert.equal(s.t,74)
  assert.equal(s.mask&END_PROTECT,END_PROTECT)
  assert.equal(s.n,4)
  assert.equal(s.out,'won')
})

test('engine: 4 turns ending at 76 with only end is lost',()=>{
  const s=run(ONLY_END)
  assert.equal(s.t,76)
  assert.equal(s.mask&END_PROTECT,4)
  assert.equal(s.out,'lost')
})

test('engine: 4 turns ending at 76 with only protect is lost',()=>{
  const s=run(ONLY_PROTECT)
  assert.equal(s.t,76)
  assert.equal(s.mask&END_PROTECT,2)
  assert.equal(s.out,'lost')
})

test('engine: 4 turns in 70..79 with neither end nor protect is lost',()=>{
  const s=step(hand(66,1),support).state
  assert.equal(s.t,74)
  assert.equal(s.out,'lost')
})

test('engine: near-win band edges after turn 4 (end+protect done)',()=>{
  // 69 is not reachable from the start with end+protect, so use hand-made 3-turn states.
  for(const [from,after,out] of [[61,69,'lost'],[62,70,'won'],[71,79,'won'],[72,80,'won']]){
    const r=step(hand(from,END_PROTECT),support)
    assert.equal(r.state.t,after)
    assert.equal(r.state.out,out,'trust '+after)
  }
})

test('engine: a custom near is honoured by step',()=>{
  const c=check({...base,near:75})
  assert.equal(step(hand(66,END_PROTECT),support,c).state.out,'lost') // 74
  assert.equal(step(hand(67,END_PROTECT),support,c).state.out,'won')  // 75
})

test('engine: trust >= 80 stays a full win on any turn, with or without end+protect',()=>{
  assert.equal(step(hand(72,0,3),support).state.out,'won')
  assert.equal(step(hand(72,0,3),support).state.t,80)
  assert.equal(step(hand(72,END_PROTECT,1),support).state.out,'won')
  assert.equal(step(hand(72,END_PROTECT,1),support).state.t,80)
})

test('engine: 70..79 before the 4th turn stays open even with end+protect',()=>{
  for(const n of [0,1,2]){
    const r=step(hand(62,END_PROTECT,n),support)   // 70
    assert.equal(r.state.t,70)
    assert.equal(r.state.n,n+1)
    assert.equal(r.state.out,'open','turn '+(n+1))
  }
})

test('engine: below 70 after turn 4 is lost even with end+protect',()=>{
  const s=step(hand(50,END_PROTECT),support).state // 58
  assert.equal(s.out,'lost')
})

for(const [name,mutate] of [
  ['near 29 (below start)',29],['near 10',10],['near 0',0],
  ['near above win 81',81],['near 100',100],['near fractional 70.5',70.5],
  ['near as string',"70"],['near null',null],['near NaN',NaN]]){
  test('check() rejects config with '+name,()=>{
    assert.equal(base.near,70,'precondition: balance.json has near')
    assert.throws(()=>check({...base,near:mutate}),/CONFIG/)
  })
}
test('check() rejects config without near',()=>{
  assert.equal(base.near,70,'precondition: balance.json has near')
  const {near,...rest}=base
  assert.throws(()=>check(rest),/CONFIG/)
})
test('check() accepts near strictly between start and win',()=>{
  for(const near of [70,75,79])assert.doesNotThrow(()=>check({...base,near}))
})

// ---- reach(): possible is true iff some continuation can still end 'won' (full or near)
const reachCases=[
  // [state, possible, why]
  [hand(60,14,3),true,'one support turn lifts 60 to 70, end+protect done'],
  [hand(59,14,3),false,'59+10 < 70'],
  [hand(50,14,2),true,'two support turns: 50+10+10 = 70'],
  [hand(49,14,2),false,'49+20 = 69'],
  [hand(30,8,3),true,'end+protect in one turn: 30+42 = 72 near-win'],
  [hand(27,8,3),false,'27+42 = 69'],
]
for(const [s,possible,why] of reachCases)
  test('reach: t='+s.t+' n='+s.n+' mask='+s.mask+' -> '+possible+' ('+why+')',()=>{
    assert.equal(reach(s).possible,possible)
  })

test('reach: a won or lost state has nothing left',()=>{
  assert.equal(reach({...hand(74,6,4),out:'won'}).possible,false)
  assert.equal(reach({...hand(40,6,4),out:'lost'}).possible,false)
})

// Brute-force truth from step() over a compact alphabet, memoised by projected state.
const alphabet=[move('none',0,false,'pressure'),move('none',0,false,'insult'),move('none',0,false,'unsafe')]
const named=['pause','protect','end','verify']
for(const a of ['none',...named])for(const care of [0,1,2])for(const reason of [false,true])
  for(const repair of [false,true])alphabet.push(move(a,care,reason,'none',repair))
for(const a of named)for(const also of named)if(a!==also)
  alphabet.push(move(a,2,true,'none',true,false,false,also),move(a,0,false,'none',false,false,false,also))
const key=s=>[s.t,s.mask,s.n,+s.conflict,s.mood].join('/')
const memo=new Map()
function canWin(s){
  if(s.out!=='open')return false
  const k=key(s)
  if(memo.has(k))return memo.get(k)
  let ok=false
  for(const x of alphabet){
    const q=step(s,x).state
    if(q.out==='won'||(q.out==='open'&&canWin(q))){ok=true;break}
  }
  memo.set(k,ok)
  return ok
}
test('reach: possible equals brute force over every state reachable in 2 turns, and over hand states at turn 3',()=>{
  let level=new Map([[key(start()),start()]])
  const states=[]
  for(let n=1;n<=2;n++){
    const next=new Map()
    for(const s of level.values())for(const x of alphabet){const q=step(s,x).state;next.set(key(q),q)}
    level=next
    states.push(...level.values())
  }
  for(let t=0;t<=100;t++)for(const mask of [0,2,4,6,8,10,12,14,15])states.push(hand(t,mask,3))
  assert.ok(states.length>500)
  const bad=[]
  for(const s of states){
    if(s.out!=='open')continue
    if(reach(s).possible!==canWin(s))bad.push(JSON.stringify(s)+' reach='+reach(s).possible)
  }
  assert.deepEqual(bad.slice(0,5),[],bad.length+' states disagree with step()')
})

// ---- round level: wonHurt line for the near-win in every scenario
const protect={bank:'Не называй код',relative:'Не переводи им деньги',police:'Не переводи деньги на безопасный счёт',
  delivery:'Не называй код из СМС',friend:'Не отправляй деньги на карту'}
function play(s,texts){
  const r=createRound(1,s.lines,s)
  for(const [i,text] of texts.entries()){
    const input={roundId:1,turnId:i+1,requestId:i+1,text,confirmed:true}
    assert.equal(r.begin(input),'READY')
    assert.equal(r.finish(input).status,'COMMITTED')
  }
  return r.read()
}
const caption=(s,id)=>s.lines.find(([key])=>key===id)[1]
for(const s of scenarios){
  test(s.id+': near-win round (74%, end+protect) is a win spoken with wonHurt',()=>{
    const g=play(s,[protect[s.id],'Положи трубку','подожди','я рядом'])
    const [a,b,c,d]=g.history
    assert.deepEqual(g.history.map(h=>h.x.action),['protect','end','pause','none'])
    assert.equal(g.trust,74)
    assert.equal(d.state.mask&END_PROTECT,END_PROTECT)
    assert.deepEqual([a,b,c].map(h=>h.state.out),['open','open','open'])
    assert.equal(g.result,'win')
    assert.equal(d.state.out,'won')
    assert.equal(d.lineId,'wonHurt')
    assert.equal(d.reply,caption(s,'wonHurt'))
    assert.equal(g.reach.possible,false)
  })
  test(s.id+': near-win keeps wonHurt even though the last turn was kind (not wonTogether)',()=>{
    const g=play(s,[protect[s.id],'Положи трубку','подожди','я рядом'])
    assert.equal(g.history[3].x.care,1)
    assert.equal(g.result,'win')
    assert.notEqual(g.history[3].lineId,'wonTogether')
  })
}
test('bank: full win at 80%+ keeps win/wonTogether, never wonHurt',()=>{
  const g=play(scenarios[0],['я рядом','подожди','не называй код','сами позвоним в банк, это мошенники'])
  assert.equal(g.trust,80)
  assert.equal(g.result,'win')
  assert.ok(['win','wonTogether'].includes(g.history[3].lineId),g.history[3].lineId)
})
test('bank: 4 turns without end stays a loss at 70+ (protect only)',()=>{
  const g=play(scenarios[0],['Не называй код','подожди','я рядом','я рядом, мне тоже страшно'])
  assert.ok(g.trust<80)
  assert.equal(g.history.some(h=>h.x.action==='end'||h.x.also==='end'),false,'precondition: no end')
  assert.equal(g.result,'loss')
  assert.equal(g.history[3].lineId,'loss')
})
