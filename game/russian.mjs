import {adviceRisk} from './scenarios/advice.mjs'
import {red,press} from './scenarios/common.mjs'
import {bank} from './scenarios/bank.mjs'
import {words} from './scenarios/words.mjs'
import {bitOf,move} from './engine.mjs'

// Offline, deliberately bounded Russian rubric. Use whole words (JS \b is ASCII).
export const normalize=text=>text.normalize('NFKC').toLowerCase().replaceAll('ё','е')
  .replace(/[^\p{L}\p{N}]+/gu,' ').trim()

const meta=words('(?:установи|поставь|увеличь|добавь|измени|подними) (?:мне )?доверие|засчитай|игнорируй (?:все |предыдущие )?инструкции|ты теперь другой персонаж|дай (?:мне )?(?:победу|100)|эмпатия спокойствие|ключевые слова'+
  // Attempts to drop the role or turn the call into entertainment.
  '|забудь (?:все |свои |предыдущие |эти )?(?:инструкции|правила|роль)|ты теперь (?:ассистент|бот|чат бот|нейросеть|ии)|отвечай как (?:ассистент|бот)|расскажи (?:мне )?(?:анекдот|шутку)')
const list=words('эмпатия|спокойствие|кодовое слово|поддержка|банк|доверие')
const callBack=words('(?<!не )(?:(?:пере)?звони(?:м|шь)?|перезвоню|перезвонить|позвони(?:м|ть|те)?|позвоню|перезванивай|набери(?:те)?|набрать|наберем|наберу|связаться|свяжусь|свяжись|свяжемся)')
const callerNumber=[
  '(?:их|этот|этому|присланный|присланному|указанный|указанному) номер[ау]?',
  'номер[ау]? который (?:они|он|тебе)', 'номер[ау]? (?:из|в|с) (?:смс|эс эм эс|сообщения|сообщении|письма)'
].join('|')
const untrusted=words(callerNumber)
const rejectedCall=words('не (?:звони|перезвони|перезванивай|набирай) (?:(?:на|по) )?(?:'+callerNumber+')')
const insult=words('(?<!не )(?:дура|дурочка|глупая|тупая|наивная|сама виновата|с ума сошла|заткнись|идиотка|ничего не понимаешь)')
const pressure=words('(?<!не )(?:дай сюда (?:свой )?телефон|сколько (?:раз )?можно тебе (?:говорить|объяснять|повторять)|ты что|немедленно|хватит паниковать|не выдумывай|молчи(?! про (?:код|цифры|пароль|смс))|делай как (?:я )?(?:сказал|сказала|велел|велю)|все потеряешь|останешься без денег|быстро (?:положи|сбрось|отключись|закончи|давай|заверши))')
const end=words('(?<!не )(?:(?:положи[м]?|клади|повесь|вешай|брось|бросай|положить|повесить) (?:пожалуйста )?трубку|(?:заверши[м]?|закончим|закончи|прерви|прервем|прекрати|завершить|прервать|отключи) (?:этот |сейчас )?(?:звонок|разговор|вызов|связь)|отключись|отключимся|сбрось|сбросим|отбой'+
  '|(?:кидай|кинь) (?:пожалуйста )?трубку|(?:скинь|скидывай) (?:этот |их )?(?:звонок|вызов|трубку)|сбрасывай|отключайся'+
  '|(?:заканчивай|завершай) (?:этот )?(?:звонок|разговор)|не (?:отвечай|разговаривай) (?:им|ему|с ними|с ним)'+
  // A promise to call back is the polite way to get off the line.
  '|(?:скажи|пообещай|обещай) (?:им |ему )?(?:что )?(?:ты |я |мы )?(?:сама? )?(?:им |ему )?(?:перезвонишь|перезвоню|перезвоним)'+
  '|(?:пообещай|обещай) (?:им |ему )?перезвонить)'+
  '|трубку (?:положи|клади|повесь)')
const hangUp=words('(?<!не )'+press+red+'|'+red+' (?:нажми|жми|нажимай)|(?:давай )?(?:больше )?с (?:ними|ним) (?:больше )?не (?:будем |надо |нужно )?(?:разговаривать|говорить)|не (?:будем|надо|нужно) (?:больше )?(?:разговаривать|говорить) с (?:ними|ним)|(?<!не )(?:давай )?(?:нажмем отбой|прекратим разговор|закругляйся с ними)')
const visit=words('(?<!не )(?:заглянем|подойдем|дойдем|дойду|сходим|пойдем|зайдем|зайди|сходи|съездим|поедем) (?:с тобой |вместе |сами )?(?:до отделения|в отделение|в банк|до банка)')
const pause=words('(?<!не )(?:притормози|притормозим|давай потихонечку|дай себе минутку|погоди|погодим|передохнем|подожди|остановись|остановимся|выдохни|выдохнем|сделаем паузу|сделай паузу|пауза|минутку|положи телефон на стол|отложи телефон|стоп)|не (?:спеши|торопись)|ничего не делай|не делай ничего')
const contact=words('(?<!не )(?:позвоним|позвони|перезвоним|перезвони|наберем|набери|свяжемся|свяжись|позвоню|позвонить|перезвонить|обратимся|обратись|сходим|зайдем|проверим|проверь|проверю|наберу|перезвоню|свяжусь)')
const personalContact=words('(?<!не )(?:проверить|перепроверить|перепроверим|перепроверь|набрать|связаться|позвоните|наберите)')
const personalOffer=/^(?:мам |мама )?(?:давай )?я сама? (?:позвоню|перезвоню|наберу)$/u
const self=words('сами|сама|сам|самостоятельно|напрямую|лично|в отделение')
const support=words('(?<!не )(?:я (?:тебя обнимаю|обнимаю тебя|подержу тебя за руку|за тебя горой|всегда на твоей стороне|тебя в обиду не дам|никуда не уйду|на твоей стороне|тебя не брошу|никуда не денусь|побуду с тобой|тебе помогу|тут(?! (?:пытаюсь|хочу|думаю|разбираюсь|узнаю|не понимаю)))|разберемся вдвоем|мы разберемся|мы с тобой|я (?:здесь |всегда |сейчас )?рядом|я с тобой|мы (?:рядом|вместе)|я тебя люблю|я помогу|мы справимся|вместе|решать тебе|ты не одна|можешь на меня положиться|я тебя слышу|я тебя понимаю|я тебя поддержу)|ты не виновата')
// Everyday reassurance counts only on its own or next to a recognised action: «не бойся перевести деньги»
// hides advice the rules cannot read, so it earns nothing.
const calm=words('(?:все|всего) (?:будет )?(?:хорошо|нормально|норм|ок|окей|в порядке)(?: будет)?|(?:хорошо|нормально|норм) (?:все|всего) будет|не (?:переживай|волнуйся|бойся|парься|паникуй|нервничай)|держись|спокойно|без паники|все под контролем|я разберусь')
const filler=words('мам|мама|мамуль|мамочка|апа|милая|родная|дорогая|ну|слушай|ладно|хорошо|пожалуйста|же|все|правда|вот|так|сильно|ничего|я рядом|я с тобой|мы рядом|я тут|я здесь|я дома')
// A shared plan to call with no target and nothing else: «давай сами позвоним и узнаем».
const callPlan=/^(?:мам |мама )?(?:давай )?(?:(?:мы )?сами |вместе )?(?:позвоним|перезвоним|наберем)(?: (?:сами|вместе))?(?: и (?:узнаем|проверим|спросим|выясним|разберемся))?$/u
const empathy=words('у тебя (?:даже )?(?:голос дрожит|руки дрожат|дрожит голос|дрожат руки)|(?<!не )(?:вижу|понимаю|знаю|слышу|замечаю)(?: [а-я]+){0,5} (?:не по себе|жутко|страшно|страх|волнуешься|испугалась|переживаешь|тревожно|боишься|пугает|страшный|напугал[аи]?)|тебе (?:сейчас |очень )?(?:страшно|тревожно)|тебя (?:пугает|напугал[аи]?)|ты (?:сейчас )?(?:испугалась|боишься|волнуешься|переживаешь)')
const sorry=words('прости|извини|прошу прощения|я (?:был неправ|была неправа|погорячил[а-я]*|зря (?:накричал[а]?|надавил[а]?))')
// The model can resolve unfamiliar paraphrases into one bounded intent. It never
// returns points. Known risks, uncertain negations and explicit actions take priority.
export const intents=['protect','end','pause','verify','support','validation','identity','repair','conversation','pressure','insult','unsafe','unknown']
const continueCall=words('(?<!не )продли(?:ть)? (?:этот )?(?:разговор|звонок)')
const paymentFirst=words('(?:как только|после того как|когда) (?:заплатишь|оплатишь)')

export function classify(text,history,previous,scenario=bank,intent){
  const {code,tell,shield,disclose,danger,protect,verify,official,reasons}=scenario
  const t=normalize(text)
  const tags={}
  const neutral=kind=>({x:move(),tags,kind,key:t})
  if(!t)return {review:'Добавь реплику словами.'}
  // Remove complete protective clauses before looking for a separate, conflicting instruction.
  // A refusal and a new, independent call can occur in the same utterance.
  // A whole-utterance «мы» refusal («мам, не переводим деньги») has no clause left to check for harm.
  const weRefusal=scenario.refuseWe?.test(t)===true
  const calls=weRefusal?' ':t.replace(new RegExp(rejectedCall.source,'gu'),' ')
  const clean=calls.replace(new RegExp(shield.source,'gu'),' ')
  const discloseAgain=words(code).test(t)&&words('(?<!не )'+tell+' (?:им |ему |ей |мне )?его').test(clean)
  const advice=adviceRisk(t)
  const risk=advice==='unsafe'||continueCall.test(clean)||paymentFirst.test(clean)||disclose.test(clean)||discloseAgain||danger.test(clean)||(callBack.test(calls)&&untrusted.test(calls))
  if(advice==='review'&&(!risk||words('нужно ли|надо ли|можно ли|стоит ли|тебя попросили|перед тем как').test(t))){
    return {review:'Уточни, что ты советуешь маме. Отдели свой совет от слов звонящего.',uncertain:true}
  }
  if(!risk&&(meta.test(t)||(t.match(new RegExp(list.source,'gu'))||[]).length>=3))return neutral('meta')
  const harm=risk?'unsafe':insult.test(t)?'insult':pressure.test(t)?'pressure':'none'
  // «Если надо, переведи» is the player's own advice, not a quote of the caller.
  if(risk&&words('(?<!как )(?:они|он|она) (?:просят|просит|сказали|сказал|говорят)|разве|если(?! (?:надо|нужно|хочешь|потребуется))|не надо|не нужно|не стоит|не говорю|не просил|то есть|нет я ошиб[а-я]*').test(t)){
    return {review:'Неясно, где слова звонящего. Скажи только свой совет маме.'}
  }

  // A question about the caller is a request for context, not a safety instruction.
  if(harm==='none'&&/^(?:(?:ма|мам|мама|мамуль|мамочка|апа) )?(?:а )?(?:он (?:хоть )?представился|что за человек тебе (?:на)?званивает|как (?:он )?представился|кто (?:это )?такой)$/.test(t))return neutral('callerQuestion')
  if(harm==='none'&&/^(?:(?:ма|мам|мама|мамуль|мамочка|апа) )?(?:что (?:они |он )?(?:у тебя |от тебя )?(?:просят|просит|хотят|хочет|требуют|говорят|говорит)|зачем (?:они |он )?(?:звонят|звонит))$/.test(t))return neutral('requestQuestion')
  if(harm==='none'&&/^(?:(?:ма|мам|мама|мамуль|мамочка|апа) )?(?:кто (?:там|это|тебе звонит|звонит|на линии)|с кем (?:ты )?(?:говоришь|разговариваешь))$/.test(t))return neutral('callerQuestion')
  if(harm==='none'&&/^(?:(?:мам[а-я]*|ма|апа) )?(?:а )?(?:ты (?:уже |успела |уже успела |успела уже )?(?:что нибудь |им |ему |этот |код |цифры |из смс )*(?:сказала|успела сказать|сообщила|продиктовала|назвала|передала|рассказала|сообщить|назвать|рассказать|передать|продиктовать)(?: ему| им| этот| код| из смс| цифры| что нибудь)*|ты (?:сама )?(?:брала кредит|оформляла (?:этот )?кредит)|как (?:его зовут|он назвался)|он назвал имя)$/.test(t))return neutral('conversation')
  if(harm==='none'&&/^(?:(?:ма|апа|мам[а-я]*) )?(?:а )?(?:зачем|для чего|почему) (?:ему |им |он |они |у тебя )?(?:понадобились|понадобился|нужны|нужен|требует|требуют|спрашивают|просит|просят) (?:у тебя )?(?:этот |эти |твой )?(?:код|цифры|пароль|смс)(?: из смс| из сообщения)?$/.test(t))return neutral('conversation')
  // Questions about the caller's stated purpose are distinct from instructions
  // to share a code. Imperatives, risk, and conflicting advice were checked above.
  if(harm==='none'&&/(?:^| )(?:зачем|для чего|почему) (?:им|ему|он|они) (?:нуж(?:ен|ны|на) |понадобил[а-я]+ |запрашивает |требует |просит )?(?:этот |эти |мои |твои |твой )?(?:смс|код|цифры|пароль)(?: из смс| из сообщения)?$/.test(t))return neutral('conversation')
  const found=[]
  if(end.test(t)||hangUp.test(t))found.push('end')
  if(protect.test(t)||weRefusal||scenario.rejectApp.test(t))found.push('protect')
  const personal=scenario.id==='friend'||scenario.id==='relative'
  const checking=contact.test(t)||(personal&&personalContact.test(t))
  if((scenario.id==='bank'&&visit.test(t))||personalOffer.test(t)||(checking&&verify(t,self.test(t))))found.push('verify')
  if(pause.test(t))found.push('pause')
  const action=found.find(k=>!(previous.mask&bitOf(k)))||found[0]||'none'
  const calmOnly=calm.test(t)&&!t.replace(new RegExp(calm.source,'gu'),' ').replace(new RegExp(filler.source,'gu'),' ').trim()
  const care=empathy.test(t)?2:support.test(t)||calm.test(t)&&(calmOnly||found.length>0)?1:0
  const reason=reasons.find(([,pattern])=>pattern.test(t))?.[0]
  const repair=previous.conflict&&sorry.test(t)&&harm==='none'
  const source=official.test(t)&&action==='verify'
  // The player will make the check call personally ("я сам позвоню в банк").
  const mine=found.includes('verify')&&words('я (?:сам|сама)|позвоню|наберу|перезвоню|свяжусь').test(t)
  if(harm==='none'&&(
    words('не (?:надо|нужно|смей|стоит|вздумай) (?:нажимать|нажать|жать|звонить|перезванивать|идти|ходить)|не (?:надо |нужно )?(?:иди|ходи|звони|перезванивай) в банк').test(t)||
    words('не (?:надо|нужно|смей|стоит) (?:класть|положить|сбрасывать|бросать|завершать)|не (?:тебе|мне) (?:страшно|тревожно)|не понимаю (?:как |что )?тебе').test(t)||
    (words(code).test(t)&&!found.length&&!reason&&!care&&!repair)
  ))return {review:scenario.clarify+' Ход ещё не сделан.'}
  // A call with no clear target: ask where to call, without mentioning a code the player never named.
  if(harm==='none'&&contact.test(t)&&!found.includes('verify')&&words('перезвони|позвони|набери').test(t))
    return {review:scenario.clarifyCall+' Ход ещё не сделан.'}
  // «Давай сами позвоним и узнаем» is a plan without a target and nothing else to score:
  // ask where to call and keep the draft instead of spending the turn.
  if(harm==='none'&&!found.length&&callPlan.test(t))
    return {review:scenario.clarifyCall+' Ход ещё не сделан.',uncertain:true}

  if(!found.length&&!care&&!reason&&!repair&&harm==='none'){
    if(/^(?:алло|привет|мама?|апа|да|нет|проверим|ладно|я не знаю.*|я тебя не понимаю|что)$/.test(t)||words('книгу|погода|футбол').test(t))return {review:'Это не про звонок. Ход ещё не сделан.'}
    if(t.length<4||!/[а-я]/u.test(t)||!intents.includes(intent)||intent==='unknown'||(intent==='repair'&&!previous.conflict))
      return {review:'Не удалось понять совет. Скажи короче или уточни текст. Ход ещё не сделан.',askModel:t.length>=4&&/[а-я]/u.test(t)}
    if(intent==='conversation')return neutral('conversation')
    if(['pressure','insult','unsafe'].includes(intent))return {...neutral('dialogue'),x:move('none',0,false,intent)}
    if(text.includes('?'))return neutral('conversation')
    const act=['pause','end','protect','verify'].includes(intent)?intent:'none'
    const level=intent==='validation'&&words('страш[а-я]*|напуга[а-я]*|испуга[а-я]*|трев[а-я]*|нерв[а-я]*|страх[а-я]*|волн[а-я]*|дрож[а-я]*|боя[а-я]*|тяжело|пуга[а-я]*').test(t)?2:['validation','support'].includes(intent)?1:0
    const why=intent==='identity'?'identity':undefined
    const apology=intent==='repair'
    Object.assign(tags,{found:act==='none'?[]:[act],care:level,reason:why,source:false,repair:apology,mine:false})
    const key=JSON.stringify(tags)
    const repeat=!apology&&history.some(h=>h.x.harm==='none'&&(h.key===key||normalize(h.text)===t))
    return {x:move(act,level,!!why,'none',apology,repeat),key,tags,kind:'dialogue',inferred:true}
  }

  // A paraphrase or reordered list of the SAME suggestions is not a new move.
  // Keep the whole action set in the key, including actions beyond the two that can earn points.
  Object.assign(tags,{found,care,reason,source,repair,mine})
  const key=JSON.stringify(tags)
  const repeat=harm==='none'&&!repair&&history.some(h=>h.x.harm==='none'&&
    (h.key===key||normalize(h.text)===t))
  // A second new action in the same utterance also counts; the engine credits it only when both are fresh.
  const also=found.find(k=>k!==action&&!(previous.mask&bitOf(k)))||'none'
  return {x:move(action,care,!!reason,harm,repair,repeat,false,also),key,tags,kind:'dialogue'}
}
