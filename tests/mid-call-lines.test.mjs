import test from 'node:test'
import assert from 'node:assert/strict'
import {scenarios} from '../game/scenarios/index.mjs'

// Terminal ids: game/round.mjs reaction() returns them only when state.out is won/lost
// ('wonHurt'|'wonTogether'|'win' for won, 'loss' for lost); read().result maps open->null, won->'win', lost->'loss'.
// Every other id (including the oddly named 'lost') is spoken while the round is still open.
const terminal=new Set(['win','wonTogether','wonHurt','loss'])
const thanks=/спасиб|благодар/i

for(const s of scenarios){
  const mid=s.lines.filter(([id])=>!terminal.has(id))
  test(s.id+': has mid-call lines',()=>assert.ok(mid.length>0))
  for(const [id,caption] of mid){
    test(s.id+': open-round line "'+id+'" does not thank the player',()=>{
      assert.doesNotMatch(caption,thanks,caption)
    })
  }
  const care=s.lines.find(([id])=>id==='care')
  if(care)test(s.id+': "care" keeps the tension of an ongoing call',()=>{
    assert.doesNotMatch(care[1],/(?:^|[\s.!…])(?:всё|все)\s+(?:хорошо|закончилось|позади|готово)|положила трубку|успокои|выдохн/i,care[1])
    assert.doesNotMatch(care[1],thanks,care[1])
    assert.match(care[1],/\?|…|\.\.\./,'must carry doubt: a question or trailing ellipsis')
  })
}
