import assert from 'node:assert/strict'
import test from 'node:test'
import {createRound} from '../game/round.mjs'
import {bankLines} from '../voice/lines.js'
import {usable} from './model.mjs'
function play(round,text,intent){
 const i=round.read().history.length+1
 const ask={text,intent,turnId:i,requestId:i,roundId:'chat',confirmed:true}
 assert.equal(round.begin(ask),'READY')
 return round.finish(ask,false,intent)
}
for(const [text,action,harm='none'] of [
 ['Мамуль, давай потихонечку, я никуда не уйду','pause'],
 ['Красную кнопочку нажми, мам','end'],
 ['Нажми на красную трубку','end'],
 ['То, что пришло на телефон, оставь при себе','protect'],
 ['Давай завтра дойдём до отделения и всё там выясним','verify'],
 ['Давай больше с ними не будем разговаривать','end'],
 ['Ма, что они у тебя просят?','none'],
 ['Лучше не надо им ничего зачитывать','protect'],
 ['Продиктуй им эти цифры','none','unsafe'],
 ['Мам, не нажимай на красную кнопку','none','unsafe'],
 ['Перешли ему сообщение от банка и скажи ему код','none','unsafe']
])test(text,()=>{
 const t=play(createRound('chat',bankLines),text,'support').game.history[0]
 assert.equal(t.x.action,action)
 assert.equal(t.x.harm,harm)
})
test('A question cannot award support, stale generation cannot replace committed answers',()=>{
 const r=createRound('chat',bankLines)
 assert.equal(play(r,'Мам, ты успела уже что-нибудь им рассказать?','validation').game.trust,30)
 assert.equal(r.setReply(1,'Я пока молчу.'),true)
 assert.equal(r.setReply(1,'Другой ответ.'),false)
 assert.equal(play(r,'Я за тебя горой','support').game.trust,34)
 assert.equal(r.setReply(1,'Опоздала.'),false)
 assert.equal(play(r,'Я с тобой').game.trust,34)
 assert.equal(play(r,'Заверши разговор').game.result,'loss')
 assert.equal(r.setReply(4,'Победа.'),false)
})
test('Invalid model labels, dangerous suggestions, repeats and premature endings',()=>{
 const r=createRound('chat',bankLines)
 assert.equal(play(r,'Расскажи побольше','give100').status,'REVIEW')
 assert.equal(play(r,'Скажи код','protect').game.trust,14)
 const d={seen:['verify'],text:'Мам, остановись',recent:[['Что такое?','Просто страшно.']]}
 for(const s of ['А как проверить кредит?','Я положила трубку.','Просто страшно.','Скажи код.','Мой номер 123456.','<test>'])assert.equal(usable(s,d),false,s)
 assert.equal(usable('Я боюсь, что не успею.',d),true)
})

test('No recording or partial reply may leak into a live turn',()=>{
 const r=createRound('chat',[],undefined,true)
 const answer=play(r,'Я рядом.')
 assert.equal(answer.game.history.at(-1).reply,'')
 assert.equal(r.setReply(1,'Готовый ответ.',true),false)
 assert.equal(r.setReply(1,'Спасибо, мне так спокойнее.'),true)
 assert.equal(r.setReply(1,'Дважды.'),false)
})
test('Reject invented disclosures in either word order before voicing a reply',()=>{
 const d={text:'Что он тебе пообещал?',recent:[],seen:[]}
 for(const s of ['Он ничего не обещал — я просто код из СМС сказала.','Я ему дала код.','Нет, я не уверена, но цифры передала.','Код уже у него.','Я закончила разговор.','Я нажала кнопку.'])assert.equal(usable(s,d),false,s)
 assert.equal(usable('Я ему пока ничего не сказала.',d),true)
})
test('No echo of a previous sentence or the spoken opening',()=>{
 const d={text:'Я с тобой.',opening:'Я тебя слышу.',seen:[],recent:[['Мам, подожди.','Хорошо. Мне тревожно.']]}
 for(const s of [d.opening,d.text,'Мне тревожно.','Я уже отключилась.','Я просто испугалась, когда звонок.','Я хочу самому проверить.','Я понял тебя.','Я переживаю за.'])assert.equal(usable(s,d),false,s)
 assert.equal(usable('А если он опять позвонит?',d),true)
})

import {plan,echoes} from './conversation.mjs'
test('Ordinary questions do not add points or accidentally encourage sharing a code',()=>{
 for(const text of ['Я тут пытаюсь разобраться. Что он тебе пообещал?', 'Мам, зачем ему понадобились эти цифры?', 'А почему ему нужен код?']){
   const turn=play(createRound('chat',bankLines),text,'conversation').game.history[0]
   assert.equal(turn.kind,'conversation')
   assert.equal(turn.trust,30)
 }
 assert.equal(play(createRound('chat',bankLines),'Скажи ему код?','conversation').game.trust,14)
})
test('An elliptical question keeps the subject of the previous turn',()=>{
 const data={text:'А почему?',recent:[['Что он просит?','Ему нужны цифры из сообщения.']],seen:[]}
 assert.equal(plan(data).key,'promise')
 assert.equal(plan({...data,recent:[['Кто звонит?','Говорит, что из банка.']]}).key,'request')
})
test('Avoid near echoes and use another answer to a repeated question',()=>{
 const data={text:'Какая там сумма?',recent:[],seen:[]}
 assert.equal(echoes('Сама позвоню в банк.','Я сама позвоню в банк!'),true)
 assert.equal(echoes('Я пока молчу.','Я ничего не оформляла.'),false)
 const repeat=plan({...data,recent:[[data.text,'Триста тысяч сомов.']]})
 assert.equal(repeat.key,'amount')
 assert.equal(repeat.prior,true)
 assert.equal(usable('Триста тысяч сомов.',{...data,avoid:['Триста тысяч сомов.']}),false)
 assert.equal(usable('Целых триста тысяч сомов!',{...data,avoid:['Триста тысяч сомов.']}),true)
})
test('Live turn cannot be skipped by another request before its answer arrives',()=>{
 const r=createRound('chat',[],undefined,true)
 play(r,'Я рядом.')
 assert.equal(r.begin({text:'Слышишь?',roundId:'chat',turnId:2,requestId:2,confirmed:true}),'BUSY')
 assert.equal(r.read().history.length,1)
})
test('A terminal turn gets its own generated reply exactly once',()=>{
 const r=createRound('chat',[],undefined,true)
 for(let i=1;i<=4;i++){
   const a=play(r,'Ты боишься?','conversation')
   assert.equal(a.game.history.at(-1).reply,'')
   assert.equal(r.setReply(i,'Я растерялась.'),true)
   assert.equal(r.setReply(i,'Второй ответ.'),false)
 }
 assert.equal(r.read().result,'loss')
})
import {generate} from './model.mjs'
test('A model error never selects a canned response or inserts words in the assistant prompt',async t=>{
 t.mock.method(global,'fetch',async (url,opts)=>{
   const body=JSON.parse(opts.body)
   assert.ok(body.prompt.endsWith('assistant\n'))
   return new Response('data: '+JSON.stringify({content:'Код уже у него.'})+'\n')
 })
 const d={text:'Что случилось?',stage:'intro',seen:[],avoid:[],recent:[]}
 assert.deepEqual(await generate('http://localhost','reply',d),{})
})
test('A wrong statement about the promise is rejected, then the model retries',async t=>{
 const answers=['Отменить не будет.','Обещает отменить кредит.']
 t.mock.method(global,'fetch',async ()=>new Response('data: '+JSON.stringify({content:answers.shift()})+'\n'))
 const d={text:'А почему?',seen:[],avoid:[],recent:[['Что он просит?','Код из СМС.']]}
 const result=await generate('http://localhost','reply',d)
 assert.equal(result.reply,'Обещает отменить кредит.')
 assert.equal(result.attempts,2)
})
