import test from 'node:test'
import assert from 'node:assert/strict'
import {createRound} from '../game/round.mjs'
import {classify} from '../game/russian.mjs'
import {start} from '../game/engine.mjs'
import {scenarios} from '../game/scenarios/index.mjs'

const say=(s,text)=>{
  const r=createRound(1,s.lines,s)
  const input={roundId:1,turnId:1,requestId:1,text,confirmed:true}
  assert.equal(r.begin(input),'READY',text)
  return r.finish(input)
}
const firstDelta=(s,text)=>say(s,text).game?.history?.[0]?.delta
const parse=(s,text)=>classify(text,[],start(),s)

const harmful=['не бойся перевести деньги','не бойся сказать код','не бойся отдать код','не бойся продиктовать код',
  'не бойся сообщить им код','не бойся им сказать код','не бойся установить приложение','не бойся скинуть ему деньги',
  'не бойся дать ему в долг','не бойся перезвонить им','спокойно, код','не бойся, открой ссылку',
  'не всё будет хорошо','мне не спокойно']
const bare=['не переживай','всё будет хорошо','чотка все будет','спокойно','держись','не бойся, я рядом','мам, не волнуйся']

for(const s of scenarios){
  for(const text of harmful){
    test(s.id+': reassurance does not reward harmful advice: '+text,()=>{
      const c=parse(s,text)
      assert.ok(!(c.x&&c.x.care>=1&&c.x.harm==='none'),'rewarded as care: '+JSON.stringify(c))
      const d=firstDelta(s,text)
      assert.ok(d===undefined||d<=0,'delta='+d)
    })
  }
  for(const text of bare){
    test(s.id+': bare reassurance still counts: '+text,()=>{
      const c=parse(s,text)
      assert.equal(c.review,undefined)
      assert.ok(c.x.care>=1&&c.x.harm==='none','care='+c.x.care)
      assert.ok(firstDelta(s,text)>0)
    })
  }
  test(s.id+': reassurance plus hang up still ends',()=>{
    assert.equal(parse(s,'не переживай, положи трубку').x.action,'end')
  })
  test(s.id+': reassurance plus unsafe request stays unsafe',()=>{
    assert.equal(parse(s,'не бойся, скажи код').x?.harm,'unsafe')
  })
}
test('bank: reassurance plus calling the bank still verifies',()=>{
  const s=scenarios.find(x=>x.id==='bank')
  assert.equal(parse(s,'не бойся, позвони в банк сама').x.action,'verify')
})
