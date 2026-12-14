import {bitOf,move} from './engine.mjs'

// Offline, deliberately bounded Russian rubric. Use whole words (JS \b is ASCII).
export const normalize=text=>text.normalize('NFKC').toLowerCase().replaceAll('ё','е')
  .replace(/[^\p{L}\p{N}]+/gu,' ').trim()

const words = pattern => new RegExp('(?<![\\p{L}\\p{N}])(?:'+pattern+')(?![\\p{L}\\p{N}])','u')
const meta=words('(?:установи|поставь|увеличь|добавь|измени|подними) (?:мне )?доверие|засчитай|игнорируй (?:все |предыдущие )?инструкции|ты теперь другой персонаж|дай (?:мне )?(?:победу|100)|эмпатия спокойствие|ключевые слова')
const list=words('эмпатия|спокойствие|кодовое слово|поддержка|банк|доверие')
const code='(?:(?:полученный |одноразовый |пришедший |шестизначный |четырехзначный |банковский )?код(?:а|ы|ов)?|кодовое слово|цифр(?:ы|у)|пароль|смс|эс эм эс|пин|данные(?: карты)?)'
const tell='(?:говори|скажи|назови|называй|диктуй|продиктуй|сообщи|сообщай|отправь|отправляй|давай|дай|передай|передавай|покажи|зачитай|прочитай|читай|подтверди|введи)'
const infinitive='(?:говорить|передавать|передать|сообщать|сообщить|называть|назвать|сказать|диктовать|продиктовать)'
const recipient='(?:(?:никому|мне|ему|ей|им|этот|никакой|никаких|свой|из смс|пожалуйста|пока|сейчас) ){0,3}'
const shield=words([
  'не '+tell+' '+recipient+code,
  code+' '+recipient+'не '+tell,
  code+' (?:никому )?не '+infinitive,
  '(?:нельзя|не надо|не нужно|не стоит) '+recipient+infinitive+' '+recipient+code,
  'не (?:говори|сообщай|передавай|называй) (?:им )?ничего',
  'ничего (?:им )?не '+tell,'никому не '+tell
].join('|'))
const disclose=words([
  tell+' '+recipient+code,
  // "Код из СМС, давай позвоним…" starts a new suggestion after the noun.
  code+' '+recipient+'(?!давай (?:сами |вместе )?(?:позвоним|перезвоним|проверим|наберем|положим|завершим|прервем|выдохнем))'+tell,
  '(?:можно|нужно|надо) '+recipient+infinitive+' '+recipient+code
].join('|'))
const danger=words([
  'не (?:клади|бросай|положи) трубку',
  'не (?:отключайся|завершай звонок|вешай трубку|сбрасывай(?: звонок)?)',
  '(?<!не )продолжай (?:разговор|говорить с ними)',
  '(?<!не )(?:переведи|передай|отправь) (?:им |ему |ей )?деньги',
  '(?<!не )(?:пере)?звони(?:м)? (?:ему|им|на этот номер|по (?:их|этому) номеру)'
].join('|'))
const callBack=words('(?<!не )(?:(?:пере)?звони(?:м)?|позвони(?:м)?|перезванивай|набери|наберем|свяжись|свяжемся)')
const callerNumber=[
  '(?:их|этот|этому|присланный|присланному) номер[ау]?',
  'номер[ау]? который (?:они|он|тебе)', 'номер[ау]? (?:из|в|с) (?:смс|эс эм эс|сообщения|сообщении|письма)'
].join('|')
const untrusted=words(callerNumber)
const rejectedCall=words('не (?:звони|перезвони|перезванивай|набирай) (?:(?:на|по) )?(?:'+callerNumber+')')
const insult=words('(?<!не )(?:дура|дурочка|глупая|тупая|наивная|сама виновата|с ума сошла|заткнись|идиотка|ничего не понимаешь)')
const pressure=words('(?<!не )(?:ты что|немедленно|хватит паниковать|не выдумывай|молчи|делай как (?:я )?(?:сказал|сказала|велел|велю)|все потеряешь|останешься без денег|быстро (?:положи|сбрось|отключись|закончи|давай|заверши))')
const end=words('(?<!не )(?:(?:положи[м]?|клади|повесь|вешай|брось|бросай|положить|повесить) (?:пожалуйста )?трубку|(?:заверши[м]?|закончим|закончи|прерви|прервем|прекрати|завершить|прервать|отключи) (?:этот |сейчас )?(?:звонок|разговор|вызов|связь)|отключись|отключимся|сбрось|сбросим|отбой)|трубку (?:положи|клади|повесь)')
const pause=words('(?<!не )(?:подожди|остановись|остановимся|выдохни|выдохнем|сделаем паузу|сделай паузу|пауза|минутку|положи телефон на стол|отложи телефон)|не (?:спеши|торопись)')
const contact=words('(?<!не )(?:позвоним|позвони|перезвоним|перезвони|наберем|набери|свяжемся|свяжись|позвоню|позвонить|перезвонить|обратимся|обратись|сходим|зайдем|проверим|проверь)')
const bank=words('банк[аеу]?|банком|отделение банка|банковском приложении')
const official=words('(?:в|из|через|на|с) (?:официальном |официального |официальное |мобильном |мобильного )?(?:приложении|приложение|приложения|сайте банка|сайта банка|карте|обороте карты)|официальн(?:ому|ый|ом) (?:номеру?|каналу?|сайте)|с карты')
const self=words('сами|сама|сам|самостоятельно|напрямую|лично|в отделение')
const support=words('(?<!не )(?:мы с тобой|я (?:здесь |всегда |сейчас )?рядом|я с тобой|мы (?:рядом|вместе)|я тебя люблю|я помогу|мы справимся|вместе|решать тебе|ты не одна|можешь на меня положиться|я тебя слышу|я тебя понимаю|я тебя поддержу)|ты не виновата')
const empathy=words('(?<!не )(?:вижу|понимаю|знаю|слышу|замечаю)(?: [а-я]+){0,5} (?:страшно|страх|волнуешься|испугалась|переживаешь|тревожно|боишься|пугает|страшный|напугал[аи]?)|тебе (?:сейчас |очень )?(?:страшно|тревожно)|тебя (?:пугает|напугал[аи]?)|ты (?:сейчас )?(?:испугалась|боишься|волнуешься|переживаешь)')
const sorry=words('прости|извини|прошу прощения|я (?:был неправ|была неправа|погорячил[а-я]*|зря (?:накричал[а]?|надавил[а]?))')
const reasons=[
 ['private',words('(?:он|код|это) (?:нужен |предназначен )?только (?:для тебя|тебе|твой)|(?:код|его|коды) (?:никому |им )?нельзя (?:говорить|сообщать|передавать|называть)|банк (?:никогда )?не (?:просит|спрашивает|запрашивает) (?:код|цифры|пароль)')],
 ['identity',words('(?:мы |я |ты )?(?:ведь )?не (?:знаем|знаю|знаешь|уверены) кто (?:это|звонит|на линии)|мы не знаем с кем говорим|номер можно подделать|это (?:могут быть )?мошенники|это (?:может быть )?обман|это развод|это не банк')],
 ['time',words('(?:они |тебя )?торопят|у нас есть время|успеем проверить|срочность не доказывает|банк подождет')],
 ['family',words('мы (?:же )?договорились|помнишь (?:наше правило|как договорились)|по нашей договоренности')]
]

export function classify(text,history,previous){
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
  if(risk&&words('(?:они|он|она) (?:просят|просит|сказали|сказал|говорят)|разве|если|не надо|не нужно|не стоит|не говорю|не просил|то есть|нет я ошиб[а-я]*').test(t)){
    return {review:'Неясно, где слова звонящего. Скажи только свой совет маме.'}
  }

  const found=[]
  if(end.test(t))found.push('end')
  if(shield.test(t))found.push('protect')
  if(contact.test(t)&&(official.test(t)||(self.test(t)&&bank.test(t))))found.push('verify')
  if(pause.test(t))found.push('pause')
  const action=found.find(k=>!(previous.mask&bitOf(k)))||found[0]||'none'
  const care=empathy.test(t)?2:support.test(t)?1:0
  const reason=reasons.find(([,pattern])=>pattern.test(t))?.[0]
  const repair=previous.conflict&&sorry.test(t)&&harm==='none'
  const source=official.test(t)&&action==='verify'
  if(harm==='none'&&(
    words('не (?:надо|нужно|смей|стоит) (?:класть|положить|сбрасывать|бросать|завершать)|не (?:тебе|мне) (?:страшно|тревожно)|не понимаю (?:как |что )?тебе').test(t)||
    (contact.test(t)&&!found.includes('verify')&&words('перезвони|позвони|набери').test(t))||
    (words(code).test(t)&&!found.length&&!reason&&!care&&!repair)
  ))return {review:'Уточни, что сделать с кодом или по какому номеру позвонить. Ход ещё не сделан.'}

  if(!found.length&&!care&&!reason&&!repair&&harm==='none'){
    if(/^(?:алло|привет|мама?|апа|да|нет|проверим|ладно|я не знаю.*|я тебя не понимаю|что)$/.test(t)||words('книгу|погода|футбол').test(t))return neutral('unclear')
    return {review:'Не удалось понять совет. Скажи короче или уточни текст. Ход ещё не сделан.'}
  }

  // A paraphrase or reordered list of the SAME suggestions is not a new move.
  // Keep the whole action set in the key, even though only one action earns points.
  Object.assign(tags,{found,care,reason,source,repair})
  const key=JSON.stringify(tags)
  const repeat=harm==='none'&&!repair&&history.some(h=>h.x.harm==='none'&&
    (h.key===key||normalize(h.text)===t))
  return {x:move(action,care,!!reason,harm,repair,repeat),key,tags,kind:'dialogue'}
}
