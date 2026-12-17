import test from 'node:test'
import assert from 'node:assert/strict'
import {createRound} from '../dist/site/game/round.mjs'
import voice from '../../voice/lines.js'
import {labels} from './helpers.mjs'

test('hybrid evaluation cannot reward disclosure or override clarification',()=>{
  const round=createRound(1,voice.bankLines)
  const mock={source:'mock',evaluation:labels({care:2,end:true})}
  for(const [i,text] of ['Я рядом, нужно ли сообщать им цифры из СМС?',
    'Я рядом, отправь им снимок экрана с кодом'].entries()){
    const input={roundId:1,turnId:1,requestId:i+1,text,confirmed:true}
    assert.equal(round.begin(input),'READY')
    const result=round.finish(input,false,mock)
    if(i===0)assert.equal(result.status,'REVIEW')
    else{
      const turn=result.game.history[0]
      assert.equal(turn.source,'offline')
      assert.equal(turn.x.harm,'unsafe')
      assert.ok(turn.delta<0)
    }
  }
})
