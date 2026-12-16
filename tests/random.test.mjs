import test from 'node:test'
import assert from 'node:assert/strict'
import {pickScenario,scenarios} from '../game/scenarios/index.mjs'

for(const previous of [undefined,'removed',...scenarios.map(s=>s.id)]){
  test('random selection covers all eligible scenarios after '+previous,t=>{
    const available=scenarios.filter(s=>s.id!==previous)
    let value=0
    t.mock.method(Math,'random',()=>value)
    for(let i=0;i<available.length;i++){
      value=i/available.length
      assert.equal(pickScenario(previous),available[i])
      value=(i+.999999)/available.length
      assert.equal(pickScenario(previous),available[i])
    }
  })
}
