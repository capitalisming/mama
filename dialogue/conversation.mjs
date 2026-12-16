const norm=t=>t.toLowerCase().replaceAll('ё','е').replace(/[^а-я0-9]+/gu,' ').trim()
const stem=t=>norm(t).split(' ').filter(w=>w.length>3).map(w=>w.slice(0,5))
export function echoes(a,b){
 const left=norm(a),right=norm(b)
 if(!left||!right)return false
 if(left===right||right.includes(left)&&left.length>=9||left.includes(right)&&right.length>=9)return true
 const x=new Set(stem(a)),y=new Set(stem(b))
 const both=[...x].filter(s=>y.has(s)).length
 return both>=2&&both/Math.min(x.size,y.size)>=.65
}
function topic(t){
 if(/сам (?:тебе )?(?:позвонил|набрал)|ты ему позвонила|кто кому|звонил первым|кто набрал|кто первый/.test(t))return 'origin'
 if(/отделени|офис банка|в банк (?:вместе |сами )?(?:сход|зайд)/.test(t))return 'branch'
 if(/что .*странн|насторожило|подозрительн|показалось странн|тебя смутил/.test(t))return 'odd'
 if(/на кого|чье имя|на тебя|чей кредит/.test(t)&&/кредит|заявк|оформ|чье имя/.test(t))return 'whose'
 if(/сколько (?:денег|сомов|там|он|они|говорят|кредит|тысяч)|сумм|на сколько|какая цифра|о каких деньгах/.test(t))return 'amount'
 if(/имя|зовут|фамил|как он назва/.test(t))return 'name'
 if(/зачем|для чего/.test(t)&&/цифр|код|смс/.test(t))return 'promise'
 if(/обеща|отмен|взамен|предлагает/.test(t))return 'promise'
 if(/воду|воды|водички|чаю|попить/.test(t))return 'drink'
 if(/сядем|присяд|сесть|сядь|отдохн|посидим/.test(t))return 'rest'
 if(/уже.*(?:им|ему|что|код)|успела|назвала|сообщила|продиктовала|передала|рассказала|сказала ему/.test(t))return 'secret'
 if(/почему.*(?:повер|довер)|веришь|доверят|доверяешь|можно верить|убедил/.test(t))return 'trust'
 if(/линии|на связи|слушает|он .*ждет|повесил|отключил|сбросил/.test(t))return 'line'
 if(/тороп|спеш|сроч|подождать до|почему сейчас|давит/.test(t))return 'pressure'
 if(/напуга|чего.*боишься|волнует|пугает|страшно|переживаешь|тревожит/.test(t))return 'fear'
 if(/оформляла|брала|подписывала|подавала|планировала/.test(t))return 'debt'
 if(/попросил|просит|просят|требу|от тебя|ему надо|им нужно|хочет|хотят/.test(t))return 'request'
 if(/чем .*помочь|как .*помочь|от меня|тебе помочь|побыть|что мне сделать|побыл|посидеть/.test(t))return 'stay'
 if(/сама .*хочешь|как.*поступить|сама реш|что.*собираешься|что.*будешь делать|как бы ты/.test(t))return 'plan'
 if(/как .*провер|как .*узна|куда .*позвон|где .*номер|как .*убед/.test(t))return 'method'
 if(/с какого номера|какой номер|что за номер|видишь номер/.test(t))return 'number'
 if(/знаком|узнала голос|знаешь его|кто на самом деле/.test(t))return 'identity'
 if(/представ|кто .*звон|кто там|кто это|с кем/.test(t))return 'caller'
 if(/сомнева|смущает|насторожило|что думаешь/.test(t))return 'doubt'
}
export function plan(d){
 const t=norm(d.text),last=d.recent.at(-1)
 let key=topic(t)
 if(!key&&last&&/^(?:ну |а )?(?:почему|зачем|и что|что еще|и дальше|а дальше|почему так|из за чего)$/.test(t)){
   const prev=topic(norm(last[0]))
   key=({trust:'pressure',fear:'amount',line:'request',caller:'request',request:'promise',promise:'fear',amount:'debt',debt:'fear',plan:'doubt',stay:'fear'})[prev]||'doubt'
 }
 if(key==='promise'&&last&&/отмен|останов|заявк|не оформят/.test(norm(last[1])))key='reason'
 // No assistant text here. Compact child questions keep inference short.
 const counts=[...new Set([...(d.avoid||[]),...d.recent.map(p=>p[1])])].filter(s=>/тысяч|тр[её]хста/iu.test(s)).length
 const context={
  promise:'Что тебе пообещали? (отмена кредита)',
  reason:'Зачем ему код? (сомнение в отмене кредита)',
  rest:/кухн/.test(t)?'Присядем на кухне? (согласие)':'Присядем? (усталость)',
  plan:d.seen?.includes('verify')?'Что мы решили? (проверка в банке)':'Как хочешь поступить? (проверка в банке)',
  fear:'Что тебя напугало? (долг)',
  amount:['Сколько сомов?','Какая сумма? (с испугом)','Сколько денег? (удивление)','Сколько тысяч? (без валюты)','Сколько? (назови сумму с возмущением)'][counts%5],
  trust:/почему|убедил/.test(t)?'Почему поверила? (испуг)':'Веришь ему? (сомнение)',
  line:'Он ещё на линии? (ждёт)',
  stay:'Чем тебе помочь? (нужна компания)',
  name:'Как его зовут? (забыла)',
  secret:'Ты уже сказала ему код? (нет)',
  drink:/чаю/.test(t)?'Тебе принести чаю?':'Тебе принести воды? (хочется пить)',
  request:'Что он просит? (код из СМС)',
  debt:/подпис/.test(t)?'Ты подписывала? (нет)':'Ты брала кредит? (нет)',
  pressure:'Почему он торопит? (угрожает кредитом)',
  origin:'Он сам тебе позвонил? (да)',
  branch:'Сходим вместе в банк? (согласие)',
  odd:'Что странно? (просит код)',
  whose:'Кредит на кого? (на твоё имя)',
  number:'Знаешь этот номер? (незнакомый)',
  identity:'Знаешь звонящего? (незнакомец)',
  caller:'Кем представился? (из банка)',
  doubt:'Что смущает? (спешка)',
  method:'Как можно проверить? (через банк)'
 }
 if(d.stage==='intro')key='intro'
 else if(d.stage==='win'||d.stage==='loss')key=d.stage
 else if(d.harm&&d.harm!=='none')key=d.harm==='pressure'?'scold':d.harm
 else if(d.kind==='meta')key='unclear'
 else if(d.kind==='callerQuestion')key='caller'
 else if(!key&&d.kind==='requestQuestion')key='request'
 else if(d.kind==='dialogue')key=d.line
 const scene={
  intro:'Что случилось? (звонящий требует код СМС)',
  win:'Ты отключилась? (да, облегчение)',
  loss:'Ты поверила ему? (сожаление)',
  unsafe:'Ты назовёшь код? (отказ)',
  scold:'Почему не слушаешь? (давление)',
  insult:'Я тебя обидел? (да)',
  unclear:'Что тебя сейчас тревожит? (звонок)',
  repair:'Прости меня. (примирение)',
  hang:'Положи трубку. (сомнения из-за кредита)',
  protect:'Сохрани код в тайне. (согласие)',
  where:'Никому не говори код. (согласие)',
  scam:'Он мошенник. (сомнение)',
  afraid:'Я вижу, тебе страшно. (страх долга)',
  care:'Я рядом. (облегчение)',
  wait:'Давай выдохнем. (волнение)',
  pause:'Можно не спешить. (тревога)',
  repeat:'Помнишь мой совет? (да)'
 }
 const question=scene[key]||context[key]
 return {key,question,prior:d.recent.some(([q])=>key&&topic(norm(q))===key)}
}
