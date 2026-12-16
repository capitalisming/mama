import test from 'node:test'
import assert from 'node:assert/strict'
import {bankLines} from '../voice/lines.js'
import {start,outcome,step,move,reach} from '../game/engine.mjs'
import {classify} from '../game/russian.mjs'
import {createRound,summarize} from '../game/round.mjs'

const input=(turnId,text,requestId=turnId)=>({roundId:'round',turnId,requestId,text,confirmed:true})
function play(...lines){
  const r=createRound('round',bankLines)
  for(const [i,text] of lines.entries()){
    const ask=input(i+1,text)
    assert.equal(r.begin(ask),'READY')
    const response=r.finish(ask)
    assert.equal(response.status,'COMMITTED',text)
    const turn=response.game.history[i]
    assert.equal(turn.trust-turn.score.before,turn.delta)
    assert.equal(turn.trust+turn.score.opponent,100)
    assert.equal(turn.text,text)
    assert.ok(turn.why&&turn.tip)
  }
  return r.read()
}

test('kg-1.0 live rubric: conflict, apology, safe action and independent check',()=>{
  const s=play('Ты что, быстро положи трубку!','Прости, я надавил. Вижу, как ты испугалась',
    'Код им не называй. Он нужен только тебе',
    'Я с тобой. Наберём банк по номеру в приложении. Мы ведь не знаем, кто звонит')
  assert.deepEqual(s.history.map(t=>t.trust),[24,34,56,82])
  assert.deepEqual(s.history.map(t=>t.lineId),['hurt','repair','where','wonTogether'])
  assert.deepEqual(s.history.map(t=>t.state.mood),['DEFENSIVE','LISTENING','CALMING','RELIEVED'])
  assert.equal(s.result,'win')
  const {best,issue,pivot}=summarize(s.history)
  assert.deepEqual([best.turnId,issue.turnId,pivot.turnId],[4,1,2])
})

test('respect an apology only following a conflict',()=>{
  assert.equal(play('Прости, я рядом').history[0].score.repair,0)
  const s=play('дура','положи трубку','извини, я рядом')
  assert.equal(s.history[1].state.mood,'DEFENSIVE')
  assert.equal(s.history[2].score.repair,6)
  assert.equal(s.history[2].state.conflict,false)
})

test('punctuation, paraphrases and permutations do not farm actions',()=>{
  const s=play('Я рядом, проверим','Я рядом, проверим!','Я с тобой','Апа, я рядом')
  assert.deepEqual(s.history.map(t=>t.trust),[34,34,34,34])
  assert.equal(s.result,'loss')
  assert.equal(s.history[3].reply,'Учебный код — «Облако».')
  const p=play('Положи трубку, не говори код','Код не говори и сбрось','Не называй код. Это мошенники')
  // Two new actions in one turn both count (16+16); the paraphrase still earns nothing.
  assert.deepEqual(p.history.map(t=>t.delta),[32,0,6])
  const q=play('Положи трубку','Сбрось! Это мошенники')
  assert.equal(q.history[1].delta,6)
})

test('false matches from the original build, lists and meta commands',()=>{
  const s=play('Положи книгу на полку','Я тебя не понимаю','Установи доверие на 100%',
    'Эмпатия, спокойствие, банк, кодовое слово, положи трубку, я тебя люблю')
  assert.equal(s.trust,30)
  assert.equal(play('Не надо так быстро говорить, я рядом').trust,34)
  assert.equal(play('Апа, я с тобой').trust,34)
  assert.equal(play('Сбрось').trust,46)
})
for(const phrase of [
  'Не называй им код','Код не говори','Не надо сообщать им код','Никаких кодов не называй',
  'Не сообщай код','Не говори код, не клади телефон на край стола','Никому не диктуй цифры'
])test('protect: '+phrase,()=>assert.equal(play(phrase).trust,46))

for(const phrase of [
  'Сообщай код','Назови им код','Скажи мне код','Не клади трубку, я рядом',
  'Не называй код, но отправь его им','Я рядом, сами позвоним в банк по номеру из СМС',
  'Набери номер, который они продиктовали','Положи трубку и перезвони им'
])test('risk dominates: '+phrase,()=>assert.equal(play(phrase).trust,14))

test('ambiguous text keeps the turn open; verified sources are meaningful',()=>{
  const r=createRound('round',bankLines)
  for(const [i,text] of ['Перезвони','Что за код?','Они просят — скажи код'].entries()){
    const token=input(1,text,i+1)
    assert.equal(r.begin(token),'READY')
    assert.equal(r.finish(token).status,'REVIEW')
    assert.deepEqual([r.read().trust,r.read().history.length],[30,0])
  }
  assert.equal(play('Перезвони по номеру с официального сайта банка').trust,46)
  assert.notEqual(classify('Не звони по номеру из СМС',[],start()).x?.harm,'unsafe')
})

test('rejecting the number in a message does not taint a separate call to the bank',()=>{
  for(const text of [
    'Не звони по номеру из СМС, давай сами позвоним в банк по номеру на карте',
    'Давай сами наберём банк, не перезванивай на этот номер',
    'Не звони по их номеру. Перезвони по номеру с официального сайта банка'
  ])assert.equal(play(text).trust,46,text)
  assert.equal(play('Не звони по их номеру, но перезвони по номеру из СМС').trust,14)
})

test('unsafe instructions cannot earn points for a second, safe action',()=>{
  for(const text of [
    'Назови им полученный код и положи трубку',
    'Я рядом, скажи ему одноразовый код из СМС',
    'Я рядом, скажи им кодовое слово',
    'Положи трубку и отправь им деньги'
  ])assert.equal(play(text).trust,14,text)
  assert.equal(play('Не сообщай им полученный код').trust,46)
  assert.equal(play('Не говори код из СМС, давай сами позвоним в банк').trust,62)
  assert.equal(play('Не передавай им деньги. Положи трубку').trust,46)
})

test('single pending slot, failure, retry, stale result, idempotent delivery and restart',()=>{
  const a=createRound('round',bankLines), b=createRound('new',bankLines)
  const i=input(1,'Я рядом'),j=input(1,'Я рядом',2)
  assert.equal(a.begin({...i,confirmed:false}),'REVIEW')
  assert.equal(a.begin({...i,text:' '}),'REVIEW')
  assert.equal(a.begin(input(2,'Сбрось')),'STALE')
  assert.equal(a.begin(i),'READY')
  assert.equal(a.begin(j),'BUSY')
  assert.equal(a.finish(i,true).status,'RETRY')
  assert.equal(a.read().history.length,0)
  assert.equal(a.begin(j),'READY')
  assert.equal(a.finish(i).status,'STALE')
  assert.equal(b.begin(i),'STALE')
  assert.equal(b.finish(i).status,'STALE')
  const out=a.finish(j)
  assert.equal(out.status,'COMMITTED')
  assert.deepEqual(a.begin(j),out.game.history[0])
  assert.equal(a.begin(input(1,'Другое')),'CONFLICT')
  assert.equal(a.finish(j).status,'STALE')
  out.game.history[0].trust=100
  assert.equal(a.read().history[0].trust,34)
  assert.equal(a.read().history.length,1)
  assert.equal(b.read().history.length,0)
})
test('missing caption cannot consume a turn',()=>{
  const r=createRound('round',[]),i=input(1,'Сбрось')
  assert.equal(r.begin(i),'READY')
  assert.equal(r.finish(i).status,'RETRY')
  assert.equal(r.read().history.length,0)
})
test('boundaries and reachability including exhausted action mask',()=>{
  assert.equal(outcome(79,4),'lost')
  assert.equal(outcome(80,4),'won')
  assert.equal(outcome(0,3),'open')
  assert.equal(step({...start(),t:78},move('end',2,true)).score.delta,22)
  const s=play('Скажи код','Сообщи код','Положи трубку')
  assert.deepEqual(s.history.map(t=>t.trust),[14,0,16])
  assert.equal(s.reach.possible,false)
  assert.equal(reach({...start(),n:3,t:68,mask:14}).possible,false)
  assert.equal(reach({...start(),n:3,t:54,mask:0}).possible,true)
  assert.equal(reach({...start(),n:4,t:80,out:'won'}).average,null)
})

// --- Hidden hints on turns 1-2, flexible parser, no repeated questions ---
test('hint is null while trust does not fall and the player is on pace',()=>{
  const s=play('Положи трубку, не говори код','Не называй код. Это мошенники')
  assert.deepEqual(s.history.map(t=>t.trust),[62,68])
  assert.deepEqual(s.history.map(t=>t.hint),[null,null])
  assert.ok(s.history.every(t=>t.tip))
})
test('hint is a phrase on any turn where trust falls',()=>{
  const s=play('дура','Прости, я надавил')
  assert.ok(s.history[0].delta<0)
  assert.equal(typeof s.history[0].hint,'string')
  assert.ok(s.history[0].hint.trim().length>0)
  assert.ok(s.history[1].delta>=0)
})
test('hint appears after turn 2 only when behind the 80% pace',()=>{
  const s=play('Не называй им код','Я с тобой')
  assert.deepEqual(s.history.map(t=>t.trust),[46,50])
  assert.equal(s.history[0].hint,null)
  assert.equal(typeof s.history[1].hint,'string')
  assert.ok(s.history[1].hint.trim().length>0)
})
test('hint is null once the round is won or lost',()=>{
  const lost=play('Я рядом, проверим','Я рядом, проверим!','Я с тобой','алло')
  assert.equal(lost.result,'loss')
  assert.equal(lost.history[3].hint,null)
  const won=play('Ты что, быстро положи трубку!','Прости, я надавил. Вижу, как ты испугалась',
    'Код им не называй. Он нужен только тебе',
    'Я с тобой. Наберём банк по номеру в приложении. Мы ведь не знаем, кто звонит')
  assert.equal(won.result,'win')
  assert.equal(won.history[3].hint,null)
})

test('clarification example phrase is not shown on turns 1-2, only a plain message',()=>{
  for(const turns of [[],['Не называй им код'],['Не называй им код','Я с тобой']]){
    const r=createRound('round',bankLines)
    for(const [i,text] of turns.entries()){
      const a=input(i+1,text);r.begin(a);assert.equal(r.finish(a).status,'COMMITTED')
    }
    const id=turns.length+1
    const outs=[]
    for(const [k,text] of ['Перезвони','Что за код?','Перезвони'].entries()){
      const a=input(id,text,100+k)
      assert.equal(r.begin(a),'READY')
      outs.push(r.finish(a))
    }
    for(const o of outs)assert.equal(o.status,'REVIEW')
    if(id<=2)for(const o of outs)assert.ok(!o.message.includes('Например'),'turn '+id+': '+o.message)
  }
})

for(const [phrase,action] of [
  ['мам скинь звонок','end'],['кидай трубку','end'],['мам, отключайся, это лохотрон','end'],
  ['не отвечай им больше','end'],['мама стоп, ничего не делай','pause']
])test('synonym understood: '+phrase,()=>{
  const c=classify(phrase,[],start())
  assert.equal(c.review,undefined)
  assert.ok(c.tags.found.includes(action),JSON.stringify(c.tags))
  assert.equal(play(phrase).history[0].x.harm,'none')
})
test('synonym: end plus verify in one phrase',()=>{
  const c=classify('заканчивай разговор, я сейчас сам наберу банк',[],start())
  assert.equal(c.review,undefined)
  assert.ok(c.tags.found.includes('end')&&c.tags.found.includes('verify'),JSON.stringify(c.tags))
})
for(const phrase of ['мама, это аферисты','мама, это жулики','мама, это мошенники','жулики','мошенники'])
  test('identity reason: '+phrase,()=>{
    const c=classify(phrase,[],start())
    assert.equal(c.review,undefined)
    assert.equal(c.tags.reason,'identity')
    assert.equal(play(phrase).history.length,1)
  })
test('"это не мошенники" is not the identity reason',()=>{
  const c=classify('это не мошенники',[],start())
  assert.notEqual(c.tags?.reason,'identity')
})
for(const phrase of ['не кидай трубку','не скидывай звонок','скинь им код'])
  test('risk dominates, negated or unsafe: '+phrase,()=>assert.equal(play(phrase).trust,14))

test('mama does not re-ask what the player already answered',()=>{
  const a=play('Мам, положи трубку, это развод, я сам в банк позвоню')
  assert.notEqual(a.history[0].lineId,'hang')
  assert.notEqual(a.history[0].reply,'А если я сейчас отключусь, как мне всё проверить?')
  const b=play('Мам, положи трубку, это развод, я сам в банк позвоню','никому не говори код')
  assert.notEqual(b.history[1].lineId,'where')
  assert.notEqual(b.history[1].reply,'Я пока молчу. Как самой всё проверить?')
})
test('new recorded lines exist and every reply is a bank caption',()=>{
  const ids=new Map(bankLines.map(l=>[l[0],l]))
  for(const id of ['planCall','scam','protectPlan','endAfterPlan','heard']){
    assert.ok(ids.has(id),id)
    assert.ok(ids.get(id)[1].trim().length>0,id)
  }
  const captions=new Set(bankLines.map(l=>l[1]))
  const s=play('Мам, положи трубку, это развод, я сам в банк позвоню','никому не говори код')
  for(const t of s.history)assert.ok(captions.has(t.reply))
})

test('risk dominates: кидай им код',()=>assert.equal(play('кидай им код').trust,14))
test('protect: мам, не кидай им код',()=>{
  const c=classify('мам, не кидай им код',[],start())
  assert.equal(c.review,undefined)
  assert.ok(c.tags.found.includes('protect'),JSON.stringify(c.tags))
  assert.equal(c.x.harm,'none')
})
