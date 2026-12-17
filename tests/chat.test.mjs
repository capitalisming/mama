import test from 'node:test'
import assert from 'node:assert/strict'
import {chatScenarios} from '../game/chat/scenarios.mjs'
import {start,choose,mark,summary,current,parse,plain,flagsIn,messageFlags,visibleFlags,kinds,WIN,pick} from '../game/chat/engine.mjs'

const langs=['ru','ky']
const localized=(v,where)=>{
  for(const l of langs)assert.equal(typeof v?.[l],'string',where+' '+l)
}
const sorted=a=>[...a].sort().join()

// Every path through a scenario, as lists of option ids with the end state.
function paths(s){
  const out=[]
  const walk=(state,ids)=>{
    assert.ok(ids.length<12,s.id+': path too long '+ids)
    if(state.out!=='open')return out.push({ids,state})
    for(const o of current(s,state).options)walk(choose(s,state,o.id),[...ids,o.id])
  }
  walk(start(s),[])
  return out
}

test('scenario data is complete in both languages',()=>{
  assert.equal(new Set(chatScenarios.map(s=>s.id)).size,chatScenarios.length)
  for(const s of chatScenarios){
    for(const k of ['title','intro','win','loss','lossWhy','memo'])localized(s[k],s.id+'.'+k)
    localized(s.contact.name,s.id+'.contact')
    assert.ok(s.recover.length>=2)
    s.recover.forEach((r,i)=>localized(r,s.id+'.recover'+i))
    for(const [id,f] of Object.entries(s.flags)){localized(f.label,id);localized(f.why,id)}
    assert.ok(s.steps[s.start])
    const used=new Set()
    for(const [sid,step] of Object.entries(s.steps)){
      const where=s.id+'.'+sid
      for(const m of step.messages){
        localized(m.text,where)
        // The same suspicious fragments must be tappable in both languages.
        assert.equal(sorted(flagsIn(m.text.ky)),sorted(flagsIn(m.text.ru)),where+' flags differ: '+m.text.ru)
        messageFlags(m).forEach(f=>{assert.ok(s.flags[f],where+' unknown flag '+f);used.add(f)})
      }
      assert.ok(step.options.length>=2,where+' needs a choice')
      assert.ok(step.options.some(o=>o.kind==='safe'),where+' needs a safe option')
      assert.equal(new Set(step.options.map(o=>o.id)).size,step.options.length)
      for(const o of step.options){
        assert.ok(kinds.includes(o.kind),where+'.'+o.id)
        assert.ok(['say','do'].includes(o.as))
        localized(o.text,where+'.'+o.id);localized(o.note,where+'.'+o.id+' note')
        assert.ok(!flagsIn(o.text.ru).length,'player text has no flags')
        if(o.kind!=='fatal')assert.ok(o.next===WIN||s.steps[o.next],where+'.'+o.id+' -> '+o.next)
        for(const m of o.reply){
          localized(m.text,where+'.'+o.id+' reply')
          assert.equal(sorted(flagsIn(m.text.ky)),sorted(flagsIn(m.text.ru)))
          messageFlags(m).forEach(f=>{assert.ok(s.flags[f]);used.add(f)})
        }
      }
    }
    assert.equal(sorted(used),sorted(Object.keys(s.flags)),s.id+': every flag appears in a message')
  }
})

test('every path ends, fatal choices lose and only safe-or-risky paths win',()=>{
  for(const s of chatScenarios){
    const all=paths(s)
    assert.ok(all.some(p=>p.state.out==='won'&&p.state.choices.every(c=>c.kind==='safe')),s.id+': a clean win exists')
    assert.ok(all.some(p=>p.state.out==='lost'),s.id+': a loss exists')
    for(const {state} of all){
      const fatal=state.choices.some(c=>c.kind==='fatal')
      assert.equal(state.out,fatal?'lost':'won',s.id)
      if(fatal)assert.equal(state.choices.at(-1).kind,'fatal')
    }
  }
})

test('flags are marked once and only after they are shown',()=>{
  const s=chatScenarios.find(x=>x.id==='code')
  let state=start(s)
  assert.deepEqual(visibleFlags(state).sort(),['code','never','rush'])
  assert.equal(mark(state,'busy').ok,false,'not shown yet')
  ;({state}=mark(state,'code'))
  assert.equal(mark(state,'code').ok,false,'no double credit')
  state=choose(s,state,'why')
  assert.ok(visibleFlags(state).includes('busy'))
  ;({state}=mark(state,'busy'))
  state=choose(s,state,'call')
  state=choose(s,state,'protect')
  const r=summary(s,state)
  assert.equal(r.out,'won');assert.equal(r.grade,'safe')
  assert.deepEqual(r.missed.sort(),['guilt','never','rush'])
  assert.throws(()=>choose(s,state,'protect'),/CLOSED/)
})

test('a perfect round needs every shown flag and no risky choice',()=>{
  const s=chatScenarios.find(x=>x.id==='loan')
  let state=start(s)
  for(const f of visibleFlags(state))({state}=mark(state,f))
  state=choose(s,state,'call');state=choose(s,state,'help')
  assert.equal(summary(s,state).grade,'perfect')
  let shaky=choose(s,start(s),'voice');shaky=choose(s,shaky,'call');shaky=choose(s,shaky,'troll')
  assert.equal(summary(s,shaky).grade,'shaky')
  const lost=choose(s,start(s),'pay')
  assert.equal(summary(s,lost).grade,'lost');assert.equal(summary(s,lost).fatal.option,'pay')
})

test('markup parsing keeps the visible words',()=>{
  const text='Перешли [[code|код из СМС]] [[rush|срочно]]!'
  assert.equal(plain(text),'Перешли код из СМС срочно!')
  assert.deepEqual(parse(text),[{text:'Перешли '},{text:'код из СМС',flag:'code'},{text:' '},{text:'срочно',flag:'rush'},{text:'!'}])
  assert.deepEqual(parse('просто текст'),[{text:'просто текст'}])
})

test('pick avoids the previous scenario',()=>{
  for(let i=0;i<50;i++)assert.notEqual(pick(chatScenarios,'code').id,'code')
})
