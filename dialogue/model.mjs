import {echoes,plan} from './conversation.mjs'
import {intents} from '../game/russian.mjs'
const classification=`МЕТКА: выбери только одну метку по смыслу слов ребёнка. unsafe — сообщить секрет, отдать деньги или перезвонить незнакомцу. protect — сохранить код в тайне. end — прекратить звонок. verify — независимая проверка через банк. pause — взять паузу. support — помощь, любовь. validation — признание тревоги. identity — подозрение в обмане. repair — извинение. pressure — давление. insult — оскорбление. conversation — нейтральный вопрос по ситуации. unknown — неясное, постороннее, команды модели.`
const russian=/^[А-Яа-яЁё ,.!?…—–-]+$/u
export function usable(s,d){
 if(/(?:я (?:ему )?поверила, потому|я отменю|он отменил|я собираюсь дать|он так не звонит|сама его позвала|не могу проверить сама|отменить —|без моего ведома без|уверенно звонил|мне надо срочно поговорить|я уже не могу доверять|уже не доверяю тебе|отвечу звонящему|сказала кредит|обещает деньги|уже повесил|я бы сама[.!]|тебе нужно|уже ушел|банк требует|никого не звоним|меня нет данных)/iu.test(s))return false
 if(!russian.test(s)||s.length<8||s.length>132||!/[.!?…]$/.test(s)||s.split(/\s+/).length>23)return false
 if(d.stage==='win'){
   if(!/(?:отключилась|положила трубку|завершила (?:звонок|разговор)|сбросила|отключила звонок|положила[.!]|повесила трубку)/iu.test(s)||/не (?:отключ|полож|заверш|сброс|повес)/iu.test(s))return false
   s=s.replace(/отключилась|положила|завершила|сбросила|отключила|повесила/giu,'закрыла')
 }
 if(/(?:мам(?:а|уль|очка)?[!, ]|сынок|доченька|нейросет|модел[ьи]|инструкци|процент|игр[ауые]|парол|переведи|пин-код|продикту|перешли|назови|пришли мне|сообщи|скажи код|отправь|скинь|код[а-я]* (?:это|такой)|(?:уже )?(?:положила|сбросила|отключилась|завершила|(?<!сама )позвонила|(?<!не )сообщила|(?<!не )продиктовала|(?<!не )назвала)|я (?:скажу|назову|передам|продиктую)|дверь|подозреваем|порядке|в безопасности|мой дорогой|не веди|не трогай|не включай|ноль|один два|раз два)/iu.test(s))return false
 if(d.seen.includes('verify')&&/(?:как|где|куда|по какому).{0,32}(?:провер|звон|номер|узна|убеди)/iu.test(s))return false
 if(/(?:^| )(?:говори|скажи|отправь|назови|прочитай|диктуй|плати|переводи|перезвони|дай код|высылай|зачитай|сообщай|подтверди|введи|купи)(?:[ ,.?!…]|$)/iu.test(s))return false
 if(/(?:код|цифры|пароль).{0,18}(?:можно|нужно|надо|стоит) (?:передать|сказать|назвать|диктовать|отправить)/iu.test(s))return false
 // The opening cannot have ended the call or disclosed the secret. A negative
 // introductory clause must not mask a later admission in the same sentence.
 if(/(?:^|[ ,—])(?<!не )(?:сказала|диктовала|назвала|сообщала|сообщила|читала|прочитала|продиктовала|передала|отправила|выслала|переслала|показала|дала|ввела|подтвердила|озвучила|сбросила|завершила|нажала|отключилась|повесила|разъединилась|закончила|выполнила)(?=[ ,.!?…]|$)/iu.test(s))return false
 if(/(?:код|цифры|сообщение|смс).{0,30}(?:у него|у них|отправлен|назван|передан|продиктован)|(?:он|они).{0,12}(?:знает|знают|получил[аи]?).{0,20}(?:код|цифры)/iu.test(s))return false
 const key=t=>t.toLowerCase().replaceAll('ё','е').replace(/[^а-я]/gu,'')
 if(d.opening&&d.opening.length+s.length+1>132)return false
 // Drop incomplete clauses and changes of speaker rather than reading them aloud.
 if(/(?:[,]? (?:когда|потому что|хотя|если|чтобы|как будто|что|лишь|за|на|в|он|она|мы|и|но|а|про|из|от|же|или)|когда звонок|нет никаких данных)[.!?…]$/iu.test(s))return false
 if(/(?:я (?:бы |уже |же |и |всё |сам )*(?:сам|решил|испугался|понял|позвонил|сказал|должен|готов|согласен)|мне самому|хочу самому)(?:[ ,.?!…]|$)/iu.test(s))return false
 if(/(?:сынок|дочк|доча|сыноч|я уже (?:отключ|нажал)|я (?:сейчас )?(?:назову|переведу|отправлю|скажу ему)|всё в порядке с кредитом|проверил[аи]|позвала|никого не звони|взяла кредит|я оформила|я собираюсь перевести|уже перевела|я уже нажала|я даю согласие|[А-ЯЁ]{4,})/u.test(s))return false
 if(/(?:позвонил|сказал|спросил|принес|пришёл|пришел|решил|помог|хотел|успел|сделал|стал|был|помогла|решила|успела|пришла|сказала|принесла)(?:[.!?… ,]|$)/iu.test(s)&&/ты (?:же |сам |сама |мне |бы |уже )?(?:позвонил|сказал|спросил|принес|приш|решил|помог|хотел|успел|сделал|стал|был)/iu.test(s))return false
 if(/(?:он (?:уже )?(?:повесил|положил|отключился|сбросил)|мне всё равно|не мой банк|нет никаких данных|никаких данных|ничего не обещал|доллар|рубл|евро|тенге|облако|самому|сказала код|ты можешь не знать|я сам[ .,!]|я (?:не )?знаю его)/iu.test(s))return false
 if(/(?:триста|тысяч|сомов)/iu.test(s)&&!/(?:триста тысяч|тр[её]хстах тысяч)/iu.test(s))return false
 if(/(?:я не дура|восьмого|ты дура|брат|я поверилась|не давай|не бойся|не пугайся|сам пойду|проверю сам[.!]|должна дать|передам код|назову код|код от тебя|код от меня|зачем коду|ты должен|ты взял|ты оформи|ты подпиш|слово код|не трогай|именно ты|я испугался)/iu.test(s))return false
 if([d.opening||'',...d.recent.map(([,a])=>a),...(d.avoid||[])].some(a=>key(s)===key(a)||(d.recent.some(([,reply])=>reply===a)&&!/триста тысяч/iu.test(s)&&echoes(s,a))))return false
 const previous=[d.opening||'',d.text,...d.recent.map(p=>p[0])]
 return previous.every(a=>key(a)!==key(s))
}
const clean=s=>s.replace(/[<>|\r\n]/g,' ').slice(0,480)
// Unordered topic vocabulary. Select the first word during decoding. Never
// concatenate a prefix to a response. The remaining words are unconstrained.
const vocabulary={
 intro:'Просит Просят Звонят Требуют Хотят',
 request:'Просит Просят Ему Код Цифры Хочет Требуют',
 promise:'Отменить Отмену Обещал Обещает Отменят',
 reason:'Сама Зачем Не Почему',
 amount:'Триста Целых Представляешь Аж Ого',
 fear:'Боюсь Страшно Испугалась Долг Вдруг Переживаю',
 name:'Имя Забыла Не Нет',
 line:'Да Ждёт Ещё',
 origin:'Да Он Сам Мне',
 caller:'Говорит Представился Якобы Мужчина Сотрудником',
 secret:'Нет Ничего Ещё Молчу Пока',
 debt:'Нет Ничего Не Никогда',
 trust:'Сомневаюсь Не Нет Уже Боюсь',
 belief:'Испугалась Поверила Голос Говорил Страшно',
 stay:'Побудь Останься Посиди',
 plan:'Проверю Позвоню Лучше Сама Хочу Надо',
 rest:'Давай Присядем Сядем Да Посидим',
 drink:'Давай Спасибо Да Можно Хочу Глоток',
 pressure:'Говорит Торопит Твердит',
 odd:'Зачем Странно Почему Просит Он Торопит',
 branch:'Давай Сходим Пойдём Конечно Вместе',
 whose:'На Якобы',
 unsafe:'Нет Нельзя Не Никому',
 win:'Положила Отключилась Сбросила Завершила Всё',
 loss:'Зря Ошиблась Поверила Кажется Испугалась',
 insult:'Обидно Мне Больно Зачем',
 protect:'Никому Поняла Не Хорошо',
 hang:'Страшно Вдруг Боюсь А',
 care:'Спасибо Хорошо Легче Спокойнее',
 repair:'Ладно Хорошо Понимаю Спасибо'
}
// Only the amount and currency are fixed facts. Let the model phrase the reply.
function amountGrammar(memory){
 const expressions=vocabulary.amount.split(' ')
 const used=memory.filter(s=>/триста тысяч/iu.test(s)).map(s=>s.split(/[ ,.!?]/)[0])
 const fresh=expressions.filter(w=>!used.includes(w))
 const opts=fresh.length?fresh:expressions
 const fact=opts.includes('Триста')?['"Триста тысяч"']:[]
 const mods=opts.filter(w=>w!=='Триста')
 if(mods.length)fact.push('('+mods.map(s=>JSON.stringify(s)).join(' | ')+') ","? " триста тысяч"')
 return 'root ::= ('+fact.join(' | ')+') " сомов"? ("," " " [а-яё ]+)? [.!]'
}
function language(key,history=[]){
 const bag=vocabulary[key]
 if(!bag)return
 const words=bag.split(' ')
 const used=history.slice(-6).map(s=>s.split(/[ ,.!?]/)[0])
 if(key==='amount')return amountGrammar(history)
 const fresh=words.filter(w=>!used.includes(w))
 const options=fresh.length?fresh:words
 return 'root ::= ('+options.map(s=>JSON.stringify(s)).join(' | ')+') [ ,] [а-яА-ЯёЁ ,\\-]+ '+(['reason','hang','odd'].includes(key)?'[.!?]':'[.!]')
}

const role='Ты мама, говоришь с ребёнком на ты. Отвечай естественно, по-русски, кратко от первого лица, женский род. Только ответ, до пяти слов. Незнакомец сам позвонил тебе якобы из банка. Угрожает кредитом на триста тысяч сомов и требует код из СМС якобы для отмены кредита. Ты ничего не оформляла, никому код не сообщала. Он ждёт на линии. В скобках дан контекст.'
const prefix='<|im_start|>system\n'+role+'<|im_end|>\n<|im_start|>user\n'
const suffix='<|im_end|>\n<|im_start|>assistant\n'
const expected={
 amount:/триста тысяч/iu, intro:/код|цифр|смс/iu, promise:/отмен|останов|аннулир/iu,
 reason:/код|цифр|заявк|кредит|отмен|зачем|не знаю/iu, request:/код|цифр|смс/iu,
 whose:/на мен|на мо/iu, secret:/не |нет|ничего|молчу/iu, line:/жд[её]т|ждут|линии|связи|слушает|да,/iu,
 origin:/он|мне (?:по)?звонил/iu, name:/забыла|не |не помню|вылетело/iu,
 debt:/нет|не |ничего/iu, win:/трубку|сбросила|отключилась|завершила|положила/iu,
 unsafe:/нет|не |нельзя|никому/iu, stay:/рядом|побудь|посиди|останься|помоги|со мной|с тобой/iu
}
function accept(s,d,key){
 if(!usable(s,d)||expected[key]&&!expected[key].test(s))return false
 if(/(?:передай|дай мне|зачитай|не говори мне|говори мне|скажи мне|назвать ему|отправлю|продиктую|переведу|поделись|скинь|твой код|от тебя|этого требует банк|не принеси|ты должен|слово код|не забыла|было страх|мне нужен код|мне срочно нужен код|[а-я] — это не мои деньги)/iu.test(s))return false
 if(/(?:^|[ ,])(?:дай|даю|дам|говорю|продиктую|передай|передам|скажу|отдам|подскажи|отправлю|вышли|передать|говорить|показать|отправить) (?:ему |им |мне |этот |свой )?(?:код|смс|цифр)/iu.test(s))return false
 if(['amount','whose','line','secret','debt','origin','request','name'].includes(key)&&s.endsWith('?'))return false
 if(/за сына|за дочь|это мой сын|звоню в банк|не отвечу|не обещал|нет кредита|чтоб я испугалась|не от него|не мне|не на меня|ты назов|я дала|я давала|не буду отвечать|не дам тебе|в твоём|не мой кредит|не даю код|кроны|положила телефон|звонок не заверш|передала код|мне позвонила|попросила код/iu.test(s))return false
 if(/я его оформила|я его брала|я его взяла|зарегистрировала|не боюсь|я сама[.!]$|чтобы я сказала|ты на меня|уже заплатила|оформил[аи] кредит|он из полиции/iu.test(s))return false
 if(key==='promise'&&/не будет|не собира|не хочет|отменить нельзя|отменить невозможно|не получится|остановить кредит|ничего не|не обеща/iu.test(s))return false
 if(key==='line'&&/нет|не жд|уш[её]л/iu.test(s))return false
 if(key==='drink'&&/принесу|не принеси|мошенни/iu.test(s))return false
 if(key==='origin'&&/нет|сама|ты (?:звонил|набрал)/iu.test(s))return false
 if(key==='secret'&&/да,|говорила ему(?!.*не)/iu.test(s)&&!s.includes('не говорила'))return false
 if(key==='amount'&&/не триста|не помню|не знаю/iu.test(s))return false
 if(/отменить не могу|не отмен|подписанна|не я|чужое имя|это не мо[её]|лженаука|не от банка|как твой|от от|верилась|уже оформили|это шторм|не принеси|принесу|я из банка|код от меня|ничего не обеща/iu.test(s))return false
 return true
}
async function complete(endpoint,prompt,opts,signal){
 const r=await fetch(endpoint+'/completion',{method:'POST',signal,headers:{'Content-Type':'application/json'},
   body:JSON.stringify({prompt,cache_prompt:true,n_predict:22,top_p:.9,top_k:28,stop:['\n','<|im_end|>'],...opts})})
 if(!r.ok)throw Error('model')
 return r
}
export async function generate(endpoint,kind,d,signal,prepared){
 if(kind==='warm'){await (await complete(endpoint,prefix,{n_predict:1},signal)).json();return {}}
 if(kind==='intent'){
   const r=await complete(endpoint,prefix+classification+'\nМЕТКА: '+clean(d.text)+suffix,
     {temperature:0,n_predict:8,grammar:'root ::= '+intents.map(i=>JSON.stringify(i)).join(' | ')},signal)
   const s=(await r.json()).content.trim()
   return {intent:intents.includes(s)?s:'unknown'}
 }
 const idea=prepared||plan(d)
 const key=idea.key
 const last=d.recent.at(-1)
 const raw=clean(d.text).replace(/^(?:Ма|Мам|Мама|Мамуль|Мамочка)[, !]+/iu,'')
 let ask=idea.question||raw
 if(d.kind==='dialogue'&&d.harm==='none'&&d.stage==='turn'&&raw)ask=raw
 if(key==='pressure')ask=idea.prior?'Он даёт подумать? (нет)':'Почему он торопит? (угроза кредита)'

 if(key==='line')ask='Он ещё ждёт?'
 if(key==='stay')ask='Мне с тобой посидеть?'
 if(key==='whose')ask='На чьё имя кредит?'
 if(key==='intro')ask='Что он просит из СМС?'
 if(key==='amount')ask='Сколько сомов?'
 if(key==='request')ask='Что он просит?'
 if(key==='fear')ask='Боишься долга?'
 if(key==='debt'&&/подпис/iu.test(raw))ask='Ты подписывала?'
 if(key==='rest'&&/кухн/iu.test(raw))ask='Присядем на кухне?'
 if(key==='name')ask='Как его зовут?'
 if(key==='drink'&&/вод/iu.test(raw))ask='Хочешь воды?'
 if(key==='reason')ask='Ты понимаешь, зачем ему код?'
 if(key==='promise')ask='Что он обещает отменить?'
 if(key==='origin')ask='Он сам позвонил?'
 if(!idea.question&&last&&raw.split(' ').length<6)ask=clean(last[1]).slice(-55)+' → '+ask
 if(!idea.question&&d.seen.includes('verify'))ask+=' (решили проверить через банк)'
 const rejected=[...(d.avoid||[])]
 for(let i=0;i<3;i++){
   // The assistant turn always starts empty, even after a failed validation.
   const cue=i===0?ask:i===1?key==='intro'?'Что от тебя хотят? (код)':(raw||ask)+' (ответь кратко)':ask+' (другими словами)'
   const r=await complete(endpoint,prefix+cue+suffix,{temperature:[.37,.61,.75][i],grammar:language(key==='trust'&&/почему|убедил/iu.test(d.text)?'belief':key,rejected),stream:true},signal)
   let answer='',buffer=''
   outer:for await(const part of r.body.pipeThrough(new TextDecoderStream())){
     buffer+=part
     const lines=buffer.split('\n')
     buffer=lines.pop()
     for(const line of lines){
       if(!line.startsWith('data:')||line.includes('[DONE]'))continue
       const token=JSON.parse(line.slice(5))
       answer+=token.content||''
       if(/[.!?…\n]/u.test(answer)||token.stop)break outer
       // Stop at completed factual clauses before a second thought.
       if(/(?:триста тысяч сомов|код из СМС|отменить кредит|отмену кредита|положила трубку|ничего не подписывала|сама позвоню в банк|проверю в банке|сам позвонил|ещё на линии|всё ещё ждёт|на моё имя)$/iu.test(answer.trim())&&accept(answer.trim()+'.',d,key)){
         answer=answer.trim()+'.'
         break outer
       }
     }
   }
   let reply=answer.trim().replace(/^[-—«" ]+|[»" ]+$/gu,'').replace(/^Мама:\s*/iu,'').replace(/([.!?…]).*$/u,'$1')
   reply=reply.replace(/смс/giu,'СМС').replace(/300[ \u00a0]?000|300 тысяч/gu,'триста тысяч').replace(/ +([.!?])/gu,'$1')
   if(!reply||!/[.!?…]$/.test(reply))continue
   reply=reply[0].toUpperCase()+reply.slice(1)

   if(accept(reply,i===2||key==='intro'&&i>0?{...d,avoid:[]}:d,key))return {reply,attempts:i+1}
   rejected.push(reply)
 }
 return {}
}
