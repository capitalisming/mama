import test from 'node:test'
import assert from 'node:assert/strict'
import {createRound,summarize} from '../game/round.mjs'
import {scenarios} from '../game/scenarios/index.mjs'

const offTopic=['Что на ужин?','Положи книгу на полку','позвони','Не возьмут']
const lineId=(s,id)=>s.lines.find(([key])=>key===id)[1]
const byId=id=>scenarios.find(s=>s.id===id)

function play(s,texts){
  const r=createRound(1,s.lines,s)
  let res
  texts.forEach((text,i)=>{
    const input={roundId:1,turnId:i+1,requestId:i+1,text,confirmed:true}
    assert.equal(r.begin(input),'READY',text)
    res=r.finish(input)
    assert.equal(res.status,'COMMITTED',text)
  })
  return res.game
}

for(const s of scenarios){
  test(s.id+': every off-topic turn that does not end the round gets "lost"',()=>{
    const g=play(s,offTopic.slice(0,3))
    assert.equal(g.result,null)
    g.history.forEach((t,i)=>{
      assert.equal(t.lineId,'lost','turn '+(i+1))
      assert.equal(t.reply,lineId(s,'lost'),'turn '+(i+1))
    })
  })

  test(s.id+': final losing off-topic turn gets "loss"',()=>{
    const g=play(s,offTopic)
    assert.equal(g.result,'loss')
    assert.equal(g.history.at(-1).lineId,'loss')
    assert.equal(g.history.at(-1).reply,lineId(s,'loss'))
  })

  test(s.id+': lost round has no pivot',()=>{
    const g=play(s,offTopic)
    assert.equal(g.history.at(-1).state.out,'lost')
    assert.equal(summarize(g.history,s).pivot,null)
  })
}

test('friend: lost round after a "repair" turn announces no pivot',()=>{
  const s=byId('friend')
  const g=play(s,['После того как переведёшь деньги, положи трубку','Позвони знакомому сама по старому номеру',
    'Я рядом. Его аккаунт могли взломать','Не отправляй деньги, пока не дозвонишься до него'])
  assert.equal(g.result,'loss')
  assert.equal(summarize(g.history,s).pivot,null)
})

test('police: a won round can still have a pivot',()=>{
  const s=byId('police')
  const g=play(s,['Мам, я рядом, понимаю, что ты волнуешься','Мам, я рядом, понимаю, что ты волнуешься',
    'Мам, не переводи деньги на безопасный счёт.','Положи трубку и сама набери 102.'])
  assert.equal(g.result,'win')
  const {pivot}=summarize(g.history,s)
  assert.ok(pivot,'precondition: pivot exists in this won round today')
  assert.ok(g.history.some(t=>t.text===pivot.text))
})

test('delivery: success and tips.verify name the same place to check the order',()=>{
  const s=byId('delivery')
  assert.ok(s.success.includes('в официальном приложении магазина'),s.success)
  assert.ok(s.tips.verify.includes('в официальном приложении магазина'),s.tips.verify)
  assert.ok(!s.success.includes('службы доставки'),s.success)
})

test('delivery: success speaks to mama in ты style, not formal',()=>{
  const {success}=byId('delivery')
  assert.doesNotMatch(success,/проверьте/i)
  assert.match(success,/мама|проверь|можно/i)
})
