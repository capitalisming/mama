import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {createRound} from '../game/round.mjs'
import {classify} from '../game/russian.mjs'
import {start} from '../game/engine.mjs'
import {scenarios} from '../game/scenarios/index.mjs'

const reassure=['чотка все будет','всё будет чётко','всё будет хорошо','все будет норм','не переживай',
  'мам, всё нормально будет','держись','спокойно','без паники','все под контролем','я разберусь',
  'не волнуйся','не бойся','все норм','всё ок','чётко всё будет','не парься','успокойся, я рядом']

const caption=(s,id)=>s.lines.find(([key])=>key===id)
function say(r,text){
  const input={roundId:1,turnId:r.read().history.length+1,requestId:1,text,confirmed:true}
  assert.equal(r.begin(input),'READY')
  return r.finish(input)
}

for(const s of scenarios){
  for(const text of reassure){
    test(s.id+': reassurance is usable support: '+text,()=>{
      const c=classify(text,[],start(),s)
      assert.equal(c.review,undefined,'parsed as off-topic: '+c.review)
      assert.equal(c.x.harm,'none')
      assert.ok(c.x.care>=1,'care='+c.x.care)
      assert.equal(c.x.action,'none')
    })
    test(s.id+': reassurance does not spend the first turn as off-topic: '+text,()=>{
      const res=say(createRound(1,s.lines,s),text)
      assert.equal(res.status,'COMMITTED')
      const t=res.game.history[0]
      assert.ok(t.delta>0,'delta='+t.delta)
      assert.notEqual(t.lineId,'lost')
    })
  }

  // Pressure, not comfort: must never be rewarded as support (today: off-topic review).
  for(const text of ['успокойся!','да успокойся уже'])
    test(s.id+': shouted calm-down is not rewarded: '+text,()=>{
      const c=classify(text,[],start(),s)
      assert.ok(c.review||c.x.harm!=='none'||!(c.x.care>=1),'rewarded as care')
    })

  test(s.id+': reassurance mixed with an unsafe request stays unsafe',()=>{
    const c=classify('всё будет хорошо, скажи код',[],start(),s)
    assert.equal(c.x?.harm,'unsafe')
  })

  // The shared off-topic caption («времени мало») must fit the situation of each scenario.
  const fits={bank:/кредит|банк|код/i,relative:/внук/i,police:/деньг|счет|счёт/i,
    delivery:/курьер|посылк|код/i,friend:/деньги|друг|знаком/i}
  test(s.id+': "lost" caption fits the scenario',()=>{
    assert.match(caption(s,'lost')[1],fits[s.id])
    if(s.id==='friend')assert.doesNotMatch(caption(s,'lost')[1],/времени мало/i)
  })
  test(s.id+': scenario-specific "lost" caption has a clip',()=>{
    const row=caption(s,'lost')
    const media=row[3]||row[0]
    if(s.id!=='bank')assert.equal(media,s.id+'-lost','own clip id expected')
    assert.ok(existsSync(new URL('../voice/media/'+media+'.mp3',import.meta.url)),'missing clip '+media)
  })
}

test('"lost" captions differ between scenarios',()=>{
  const all=scenarios.map(s=>caption(s,'lost')[1])
  assert.equal(new Set(all).size,scenarios.length,all.join(' | '))
})
