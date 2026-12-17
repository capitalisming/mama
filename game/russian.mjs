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
const callBack=words('(?<!не )(?:(?:пере)?звони(?:м|шь)?|перезвоню|перезвонить|позвоню|наберу|позвони(?:м)?|перезванивай|набери|наберем|свяжись|свяжемся)')
const callerNumber=[
  '(?:их|этот|этому|присланный|присланному|указанный|указанному) номер[ау]?',
  'номер[ау]? который (?:они|он|тебе)', 'номер[ау]? (?:из|в|с) (?:смс|эс эм эс|сообщения|сообщении|письма)'
].join('|')
const untrusted=words(callerNumber)
const rejectedCall=words('не (?:звони|перезвони|перезванивай|набирай) (?:(?:на|по) )?(?:'+callerNumber+')')
const insult=words('(?<!не )(?:дура|дурочка|глупая|тупая|наивная|сама виновата|с ума сошла|заткнись|идиотка|ничего не понимаешь)')
const pressure=words('(?<!не )(?:ты что|немедленно|хватит паниковать|не выдумывай|молчи|делай как (?:я )?(?:сказал|сказала|велел|велю)|все потеряешь|останешься без денег|быстро (?:положи|сбрось|отключись|закончи|давай|заверши))')
const end=words('(?<!не )(?:(?:положи[м]?|клади|повесь|вешай|брось|бросай|положить|повесить) (?:пожалуйста )?трубку|(?:заверши[м]?|закончим|закончи|прерви|прервем|прекрати|завершить|прервать|отключи) (?:этот |сейчас )?(?:звонок|разговор|вызов|связь)|отключись|отключимся|сбрось|сбросим|отбой'+
  '|(?:кидай|кинь) (?:пожалуйста )?трубку|(?:скинь|скидывай) (?:этот |их )?(?:звонок|вызов|трубку)|сбрасывай|отключайся'+
  '|(?:заканчивай|завершай) (?:этот )?(?:звонок|разговор)|не (?:отвечай|разговаривай) (?:им|ему|с ними|с ним)'+
  // A promise to call back is the polite way to get off the line.
  '|(?:скажи|пообещай|обещай) (?:им |ему )?(?:что )?(?:ты |я |мы )?(?:сама? )?(?:им |ему )?(?:перезвонишь|перезвоню|перезвоним)'+
  '|(?:пообещай|обещай) (?:им |ему )?перезвонить)'+
  '|трубку (?:положи|клади|повесь)')
const pause=words('(?<!не )(?:подожди|остановись|остановимся|выдохни|выдохнем|сделаем паузу|сделай паузу|пауза|минутку|положи телефон на стол|отложи телефон|стоп)|не (?:спеши|торопись)|ничего не делай|не делай ничего')
const contact=words('(?<!не )(?:позвоним|позвони|перезвоним|перезвони|наберем|набери|свяжемся|свяжись|позвоню|позвонить|перезвонить|обратимся|обратись|сходим|зайдем|проверим|проверь|проверю|наберу|перезвоню|свяжусь)')
const personalOffer=/^(?:мам |мама )?(?:давай )?я сама? (?:позвоню|перезвоню|наберу)$/u
const self=words('сами|сама|сам|самостоятельно|напрямую|лично|в отделение')
const support=words('(?<!не )(?:мы с тобой|я (?:здесь |всегда |сейчас )?рядом|я с тобой|мы (?:рядом|вместе)|я тебя люблю|я помогу|мы справимся|вместе|решать тебе|ты не одна|можешь на меня положиться|я тебя слышу|я тебя понимаю|я тебя поддержу)|ты не виновата')
// Everyday reassurance, slang spellings included («чотка все будет», «не парься»). It counts only on its
// own or next to a recognised action: «не бойся перевести деньги» hides advice the rules cannot read.
const calm=words('(?:все|всего) (?:будет )?(?:хорошо|нормально|норм|ок|окей|четко|чотко|четка|чотка|в порядке)(?: будет)?|(?:хорошо|нормально|норм|четко|чотко|четка|чотка) (?:все|всего) будет|не (?:переживай|волнуйся|бойся|парься|паникуй|нервничай)|держись|спокойно|без паники|все под контролем|я разберусь')
const filler=words('мам|мама|мамуль|мамочка|ну|слушай|ладно|же|все|правда|вот|я рядом|я с тобой|мы рядом')
const empathy=words('(?<!не )(?:вижу|понимаю|знаю|слышу|замечаю)(?: [а-я]+){0,5} (?:страшно|страх|волнуешься|испугалась|переживаешь|тревожно|боишься|пугает|страшный|напугал[аи]?)|тебе (?:сейчас |очень )?(?:страшно|тревожно)|тебя (?:пугает|напугал[аи]?)|ты (?:сейчас )?(?:испугалась|боишься|волнуешься|переживаешь)')
const sorry=words('прости|извини|прошу прощения|я (?:был неправ|была неправа|погорячил[а-я]*|зря (?:накричал[а]?|надавил[а]?))')
export function classify(text,history,previous,scenario=bank){
  const {code,tell,shield,disclose,danger,protect,verify,official,reasons}=scenario
  const t=normalize(text)
  const tags={}
  const neutral=kind=>({x:move(),tags,kind,key:t})
  if(!t)return {review:'Добавь реплику словами.'}
  // Remove complete protective clauses before looking for a separate, conflicting instruction.
  // A refusal and a new, independent call can occur in the same utterance.
  const calls=t.replace(new RegExp(rejectedCall.source,'gu'),' ')
  const clean=calls.replace(new RegExp(shield.source,'gu'),' ')
  const discloseAgain=words(code).test(t)&&words('(?<!не )'+tell+' (?:им |ему |ей |мне )?его').test(clean)
  const risk=disclose.test(clean)||discloseAgain||danger.test(clean)||(callBack.test(calls)&&untrusted.test(calls))
  if(!risk&&(meta.test(t)||(t.match(new RegExp(list.source,'gu'))||[]).length>=3))return neutral('meta')
  const harm=risk?'unsafe':insult.test(t)?'insult':pressure.test(t)?'pressure':'none'
  // «Если надо, переведи» is the player's own advice, not a quote of the caller.
  if(risk&&words('(?:они|он|она) (?:просят|просит|сказали|сказал|говорят)|разве|если(?! (?:надо|нужно|хочешь|потребуется))|не надо|не нужно|не стоит|не говорю|не просил|то есть|нет я ошиб[а-я]*').test(t)){
    return {review:'Неясно, где слова звонящего. Скажи только свой совет маме.'}
  }

  const found=[]
  if(end.test(t))found.push('end')
  if(protect.test(t)||scenario.rejectApp.test(t))found.push('protect')
  if(personalOffer.test(t)||(contact.test(t)&&verify(t,self.test(t))))found.push('verify')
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
    words('не (?:надо|нужно|смей|стоит) (?:класть|положить|сбрасывать|бросать|завершать)|не (?:тебе|мне) (?:страшно|тревожно)|не понимаю (?:как |что )?тебе').test(t)||
    (words(code).test(t)&&!found.length&&!reason&&!care&&!repair)
  ))return {review:scenario.clarify+' Ход ещё не сделан.'}
  // A call with no clear target: ask where to call, without mentioning a code the player never named.
  if(harm==='none'&&contact.test(t)&&!found.includes('verify')&&words('перезвони|позвони|набери').test(t))
    return {review:scenario.clarifyCall+' Ход ещё не сделан.'}

  if(!found.length&&!care&&!reason&&!repair&&harm==='none'){
    if(/^(?:алло|привет|мама?|апа|да|нет|проверим|ладно|я не знаю.*|я тебя не понимаю|что)$/.test(t)||words('книгу|погода|футбол').test(t))return {review:'Это не про звонок. Ход ещё не сделан.'}
    return {review:'Не удалось понять совет. Скажи короче или уточни текст. Ход ещё не сделан.'}
  }

  // A paraphrase or reordered list of the SAME suggestions is not a new move.
  // Keep the whole action set in the key, even though only one action earns points.
  Object.assign(tags,{found,care,reason,source,repair,mine})
  const key=JSON.stringify(tags)
  const repeat=harm==='none'&&!repair&&history.some(h=>h.x.harm==='none'&&
    (h.key===key||normalize(h.text)===t))
  // A second new action in the same utterance also counts; the engine credits it only when both are fresh.
  const also=found.find(k=>k!==action&&!(previous.mask&bitOf(k)))||'none'
  return {x:move(action,care,!!reason,harm,repair,repeat,false,also),key,tags,kind:'dialogue'}
}
