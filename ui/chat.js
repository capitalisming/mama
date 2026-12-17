// Text-chat trainer page. Rules live in game/chat/engine.mjs; this file only renders.
// No network calls, no storage of what the player chose beyond the last scenario id.
import {chatScenarios} from '../game/chat/scenarios.mjs'
import * as chat from '../game/chat/engine.mjs'

const lang=document.documentElement.lang==='ky'?'ky':'ru'
const T=v=>v?.[lang]??v?.ru??''
const ui={
  brand:{ru:'Текстовый тренажёр',ky:'Текст машыктыргыч'},
  voice:{ru:'Голосовой тренажёр',ky:'Үн машыктыргычы'},
  title:{ru:'Не жми на ссылку',ky:'Шилтемени баспа'},
  docTitle:{ru:'Не жми на ссылку · текстовый тренажёр',ky:'Шилтемени баспа · текст машыктыргыч'},
  lead:{ru:'Тебе пишут в мессенджере. Найди признаки обмана и ответь так, чтобы не отдать мошеннику аккаунт и деньги.',
    ky:'Сага мессенджерде жазып жатышат. Алдамчылыктын белгилерин тап жана аккаунтуңду, акчаңды алдамчыга бербей тургандай жооп бер.'},
  start:{ru:'Начать переписку',ky:'Жазышууну баштоо'},
  pick:{ru:'Или выбери ситуацию',ky:'Же кырдаалды танда'},
  p1:{ru:'Привет! Мне случайно пришёл код на твой номер 🙏',ky:'Салам! Код сенин номериңе жаңылыш келип калды 🙏'},
  p2:{ru:'Перешли его, пожалуйста, срочно',ky:'Ошону шашылыш жөнөтүп койчу'},
  p3:{ru:'А зачем тебе мой код?',ky:'Менин кодум сага эмнеге керек?'},
  hint:{ru:'Нажимай на подозрительные слова, ссылки и файлы',ky:'Шектүү сөздөрдү, шилтемелерди жана файлдарды бас'},
  found:{ru:'Отмечено',ky:'Белгиленди'},
  nothing:{ru:'Здесь нет признака обмана. Ищи просьбы, ссылки, файлы и спешку.',ky:'Бул жерде алдамчылыктын белгиси жок. Өтүнүчтөрдү, шилтемелерди, файлдарды жана шаштырууну изде.'},
  already:{ru:'Уже отмечено',ky:'Мурунтан белгиленген'},
  flagged:{ru:'Признак обмана',ky:'Алдамчылыктын белгиси'},
  safe:{ru:'Верно',ky:'Туура'},risky:{ru:'Рискованно',ky:'Тобокелдүү'},fatal:{ru:'Ошибка',ky:'Ката'},
  typing:{ru:'печатает…',ky:'жазып жатат…'},
  results:{ru:'Посмотреть разбор',ky:'Талдоону көрүү'},
  leave:{ru:'Завершить переписку',ky:'Жазышууну бүтүрүү'},
  leaveAsk:{ru:'Завершить переписку? Ход игры не сохранится.',ky:'Жазышууну бүтүрөсүңбү? Оюндун жүрүшү сакталбайт.'},
  yes:{ru:'Завершить',ky:'Бүтүрүү'},no:{ru:'Продолжить',ky:'Улантуу'},
  sms:{ru:'СМС',ky:'СМС'},site:{ru:'Сайт',ky:'Сайт'},phone:{ru:'Телефонный звонок',ky:'Телефон чалуу'},
  perfect:{ru:'Отлично! Ты заметил все признаки и не сделал ни одного рискованного шага.',ky:'Абдан жакшы! Бардык белгилерди байкадың жана бир да тобокелдүү кадам жасаган жоксуң.'},
  safeGrade:{ru:'Ты не попался. Посмотри, какие признаки можно было заметить раньше.',ky:'Алданган жоксуң. Кайсы белгилерди эртерээк байкаса болорун карап көр.'},
  shaky:{ru:'Ты не попался, но были рискованные шаги. Разберём их.',ky:'Алданган жоксуң, бирок тобокелдүү кадамдар болду. Аларды талдайлы.'},
  tileFlags:{ru:'признаков найдено',ky:'белги табылды'},
  tileRisk:{ru:'рискованных шагов',ky:'тобокелдүү кадам'},
  of:{ru:'из',ky:'/'},
  signs:{ru:'Признаки обмана',ky:'Алдамчылыктын белгилери'},
  choices:{ru:'Твои решения',ky:'Сенин чечимдериң'},
  happened:{ru:'Если это уже случилось',ky:'Эгер бул болуп калса'},
  memoTitle:{ru:'Памятка для близких',ky:'Жакындар үчүн эскертме'},
  memoLead:{ru:'Отправь маме или бабушке — схемы через чаты чаще всего бьют по старшим.',ky:'Апаңа же чоң апаңа жөнөт — чат аркылуу алдоо көбүнчө улууларга багытталат.'},
  memoHead:{ru:'Мам, про переписки в WhatsApp и Telegram ❤️',ky:'Апа, WhatsApp жана Telegram\'дагы жазышуулар тууралуу ❤️'},
  memoRules:{ru:'Никому не пересылай коды из СМС — даже знакомым.\nНе открывай файлы .apk и не вводи номер и код на сайтах по ссылкам из чатов.\nЕсли знакомый просит денег в чате — сначала позвони ему по сохранённому номеру.\nЕсли что-то уже случилось — сразу скажи мне. Я не буду ругать, мы вместе разберёмся.',
    ky:'СМСтеги коддорду эч кимге, тааныштарга да жөнөтпө.\n.apk файлдарын ачпа жана чаттагы шилтемелер аркылуу сайттарга номериңди, кодду жазба.\nТааныш адам чатта акча сураса — адегенде ага сакталган номер менен чал.\nЭгер бир нерсе болуп калса — дароо мага айт. Урушпайм, чогуу чечебиз.'},
  copy:{ru:'Скопировать памятку',ky:'Эскертмени көчүрүү'},
  copied:{ru:'Памятка скопирована',ky:'Эскертме көчүрүлдү'},
  copyFail:{ru:'Выдели текст и скопируй вручную.',ky:'Текстти белгилеп, кол менен көчүр.'},
  share:{ru:'Отправить в WhatsApp',ky:'WhatsApp\'ка жөнөтүү'},
  again:{ru:'Новая переписка',ky:'Жаңы жазышуу'},
  other:{ru:'Выбрать другую ситуацию',ky:'Башка кырдаалды тандоо'},
  help:{ru:'Как играть',ky:'Кантип ойноо керек'},
  helpText:{ru:'Тебе пишут в мессенджере. Нажимай на подозрительные слова, ссылки и файлы в сообщениях — так ты отмечаешь признаки обмана.\n\nЗатем выбери ответ или действие. Одно опасное действие — отправить код, открыть файл, ввести данные карты или перевести деньги — завершает игру.\n\nВсе имена, номера, ссылки и коды вымышлены. Не вводи настоящие данные.',
    ky:'Сага мессенджерде жазып жатышат. Билдирүүлөрдөгү шектүү сөздөрдү, шилтемелерди жана файлдарды бас — ушинтип алдамчылыктын белгилерин белгилейсиң.\n\nАндан кийин жооп же аракет танда. Бир коркунучтуу аракет — кодду жөнөтүү, файлды ачуу, картанын маалыматын киргизүү же акча которуу — оюнду бүтүрөт.\n\nБардык аттар, номерлер, шилтемелер жана коддор ойдон чыгарылган. Чыныгы маалыматтарды жазба.'},
  close:{ru:'Понятно',ky:'Түшүндүм'},
  dark:{ru:'Включить тёмную тему',ky:'Караңгы теманы күйгүзүү'},light:{ru:'Включить светлую тему',ky:'Жарык теманы күйгүзүү'},
  langName:{ru:'Кыргызча',ky:'Русский'},
  tools:{ru:'Настройки и помощь',ky:'Жөндөөлөр жана жардам'},
  city:{ru:'Бишкек, Кыргызстан',ky:'Бишкек, Кыргызстан'}
}
const say=k=>T(ui[k])

const $=s=>document.querySelector(s),main=$('main'),dialog=$('dialog'),live=$('#live')
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
const wait=ms=>new Promise(r=>setTimeout(r,reduced?Math.min(ms,60):ms))
function el(tag,props={},...kids){
  const node=document.createElement(tag)
  for(const [k,v] of Object.entries(props)){
    if(k==='class')node.className=v
    else if(k.startsWith('on'))node.addEventListener(k.slice(2),v)
    else if(v!==false&&v!=null)node.setAttribute(k,v===true?'':v)
  }
  node.append(...kids.flat().filter(k=>k!=null&&k!==false))
  return node
}
const svg=(d,extra='')=>{
  const t=document.createElement('template')
  t.innerHTML='<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" '+extra+'>'+d+'</svg>'
  return t.content.firstChild
}
const icons={
  chat:'<path d="M4 5h16v11H9l-5 4Z"/><path d="M8 9h8M8 12.5h5"/>',
  sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon:'<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z"/>',
  help:'<circle cx="12" cy="12" r="9.5"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.4 2.3c-.6.3-.9.8-.9 1.4v.6M12 17h.01"/>',
  back:'<path d="M15 5 8 12l7 7"/>',
  reply:'<path d="M9 7 4 12l5 5"/><path d="M4 12h10a6 6 0 0 1 6 6"/>',
  tap:'<path d="M9 11V5a2 2 0 0 1 4 0v5"/><path d="M13 9.5a2 2 0 0 1 4 0V11a2 2 0 0 1 4 0v3a7 7 0 0 1-7 7h-1a7 7 0 0 1-5.6-2.8L5 15.5a2 2 0 0 1 3-2.6L9 14"/>',
  shield:'<path d="M12 3 5 6v5c0 4.5 3 8.3 7 10 4-1.7 7-5.5 7-10V6Z"/><path d="m9 12 2 2 4-4"/>',
  alert:'<path d="M12 3 2 20h20Z"/><path d="M12 10v4M12 17h.01"/>',
  link:'<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  copy:'<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M4 16V5a2 2 0 0 1 2-2h11"/>',
  retry:'<path d="M3 4v6h6"/><path d="M3 10a9 9 0 1 1 2 8"/>'
}
const icon=k=>svg(icons[k])

// Header
document.title=say('docTitle')
const brand=$('.brand')
brand.append(svg('<rect width="64" height="64" rx="15" fill="#161719" stroke="none"/><path d="M16 20h32v18H28l-9 7v-7h-3Z" fill="#f9faf7" stroke="none"/><path d="M24 28h16M24 33h10" stroke="#161719" stroke-width="3"/>'),el('span',{},say('brand')))
brand.firstChild.setAttribute('viewBox','0 0 64 64')
brand.href='./?lang='+lang;brand.setAttribute('aria-label',say('voice'))
$('.tools').setAttribute('aria-label',say('tools'))
$('footer span').textContent=say('city')
const themeButton=$('#theme')
function themeIcon(){
  const dark=document.documentElement.dataset.theme==='dark'
  themeButton.replaceChildren(icon(dark?'sun':'moon'))
  themeButton.title=say(dark?'light':'dark');themeButton.setAttribute('aria-label',themeButton.title)
  document.querySelector('meta[name=theme-color]').content=dark?'#000000':'#fcfcfa'
}
themeButton.onclick=()=>{
  const next=document.documentElement.dataset.theme==='dark'?'light':'dark'
  document.documentElement.dataset.theme=next
  try{localStorage.setItem('mama-theme',next)}catch{}
  themeIcon()
}
themeIcon()
const langButton=$('#lang')
langButton.dataset.selected=lang
langButton.title=say('langName');langButton.setAttribute('aria-label',langButton.title)
langButton.onclick=()=>{
  const next=lang==='ky'?'ru':'ky'
  try{localStorage.setItem('mama-lang',next)}catch{}
  const url=new URL(location.href);url.searchParams.set('lang',next)
  if(scenario&&state?.out==='open')url.searchParams.set('s',scenario.id)
  location.replace(url)
}
const helpButton=$('#help')
helpButton.append(icon('help'));helpButton.title=say('help');helpButton.setAttribute('aria-label',say('help'))
helpButton.onclick=()=>modal(say('help'),say('helpText'))

function modal(title,text,actions){
  dialog.replaceChildren(el('h2',{},title),...text.split('\n\n').map(p=>el('p',{},p)),
    el('div',{class:'actions'},actions||el('button',{class:'primary',onclick:()=>dialog.close()},say('close'))))
  dialog.showModal()
}
function announce(text){live.textContent='';requestAnimationFrame(()=>{live.textContent=text})}
function show(...nodes){
  main.replaceChildren(el('section',{},...nodes))
  main.focus({preventScroll:true});scrollTo(0,0)
}

// State
let scenario=null,state=null,run=0
const lastKey='mama-chat-last'
const lastId=()=>{try{return sessionStorage.getItem(lastKey)}catch{return null}}

function home(){
  scenario=null;state=null;run++
  const bubble=(cls,text)=>el('div',{class:'bubble '+cls},text)
  show(
    el('div',{class:'preview','aria-hidden':'true'},bubble('them',say('p1')),bubble('them',say('p2')),bubble('me',say('p3'))),
    el('h1',{},say('title')),
    el('p',{class:'lead'},say('lead')),
    el('button',{class:'primary',id:'start',onclick:()=>begin(chat.pick(chatScenarios,lastId()))},icon('chat'),say('start')),
    el('div',{class:'picker',role:'group','aria-label':say('pick')},el('small',{},say('pick')),
      chatScenarios.map(s=>el('button',{onclick:()=>begin(s)},T(s.title))))
  )
}

// Chat
function begin(s){
  scenario=s;state=chat.start(s);const token=++run
  try{sessionStorage.setItem(lastKey,s.id)}catch{}
  const thread=el('div',{class:'thread',role:'log','aria-live':'polite','aria-label':T(s.contact.name)})
  const status=el('span',{},say('hint'))
  const count=el('span',{class:'count'})
  const options=el('div',{class:'options',role:'group'})
  const who=el('small',{},T(s.contact.status))
  const phone=el('div',{class:'phone'+(s.app==='Telegram'?' tg':'')},
    el('div',{class:'bar'},
      el('button',{'aria-label':say('leave'),title:say('leave'),onclick:leave},icon('back')),
      el('div',{class:'avatar','aria-hidden':'true'},s.contact.initial),
      el('div',{class:'who'},el('b',{},T(s.contact.name)),who),
      el('span',{class:'tag'},s.app)),
    thread,
    el('div',{class:'dock'},el('div',{class:'status'},status,count),options))
  show(phone)
  const ctx={thread,status,count,options,who,token}
  updateCount(ctx)
  thread.addEventListener('click',e=>inspect(e,ctx))
  thread.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.classList?.contains('flag')){e.preventDefault();inspect(e,ctx)}})
  deliver(ctx,[{from:'system',text:s.intro},...state.shown])
}

function leave(){
  if(state?.out!=='open')return home()
  modal(say('leave'),say('leaveAsk'),[
    el('button',{class:'primary',onclick:()=>dialog.close()},say('no')),
    el('button',{onclick:()=>{dialog.close();home()}},say('yes'))])
}

function rich(text,ctx){
  return chat.parse(T(text)).map(part=>{
    if(!part.flag)return looksLikeLink(part.text)?el('span',{class:'linky'},part.text):part.text
    const marked=state.found.includes(part.flag)
    return el('span',{class:'flag'+(marked?' marked':'')+(looksLikeLink(part.text)?' linky':''),'data-flag':part.flag,tabindex:'0',role:'button','aria-pressed':String(marked)},part.text)
  })
}
const looksLikeLink=t=>/\b[\w-]+\.(?:top|site|online|xyz|kg|com|ru)\b/i.test(t)

function render(m,ctx){
  const body=m.text&&T(m.text)?rich(m.text,ctx):[]
  switch(m.from){
    case 'them':{
      const parts=[...body]
      if(m.file)parts.push(el('div',{class:'file'+(m.file.flag?' flag':''),'data-flag':m.file.flag,tabindex:m.file.flag?'0':null,role:m.file.flag?'button':null,'aria-pressed':m.file.flag?'false':null},
        el('i',{'aria-hidden':'true'},m.file.name.split('.').pop().toUpperCase()),el('span',{},el('b',{},m.file.name),el('small',{},m.file.size))))
      return el('div',{class:'bubble them inspectable'},parts)
    }
    case 'me':return el('div',{class:'bubble me'},T(m.text))
    case 'action':return el('div',{class:'action'},'— '+T(m.text))
    case 'sms':return el('div',{class:'sms inspectable'},el('b',{},say('sms')),body)
    case 'page':return el('div',{class:'page inspectable'},el('b',{},say('site')),el('div',{class:'url'},icon('link'),m.url),body)
    case 'call':return el('div',{class:'callcard inspectable'},el('b',{},say('phone')),body)
    default:return el('div',{class:'system inspectable'},body)
  }
}

function scroll(thread){thread.scrollTop=thread.scrollHeight;requestAnimationFrame(()=>{thread.scrollTop=thread.scrollHeight})}

async function deliver(ctx,messages,then=true){
  ctx.options.replaceChildren()
  for(const m of messages){
    if(ctx.token!==run)return
    if(m.from==='them'){
      const typing=el('div',{class:'typing','aria-hidden':'true'},el('i'),el('i'),el('i'))
      ctx.who.textContent=say('typing')
      ctx.thread.append(typing);scroll(ctx.thread)
      await wait(Math.min(1500,500+chat.plain(T(m.text)).length*14))
      typing.remove();ctx.who.textContent=T(scenario.contact.status)
      if(ctx.token!==run)return
    }else await wait(m.from==='me'||m.from==='action'?150:450)
    ctx.thread.append(render(m,ctx));scroll(ctx.thread)
  }
  if(ctx.token!==run||!then)return
  offer(ctx)
}

function offer(ctx){
  if(state.out!=='open'){
    ctx.options.replaceChildren(el('button',{class:'primary',onclick:review},say('results')))
    ctx.options.firstChild.focus({preventScroll:true})
    return
  }
  const step=chat.current(scenario,state)
  // Shuffle so the safe answer is not always in the same place.
  const list=[...step.options].sort(()=>Math.random()-.5)
  ctx.options.replaceChildren(...list.map(o=>el('button',{onclick:()=>pickOption(o,ctx)},icon(o.as==='do'?'tap':'reply'),T(o.text))))
}

async function pickOption(option,ctx){
  const before=state.shown.length
  state=chat.choose(scenario,state,option.id)
  ctx.options.replaceChildren()
  const added=state.shown.slice(before)
  // Player's own line and the replies to it come first, then the coach note, then the next step.
  const ownAndReply=1+(option.reply?.length||0)
  await deliver(ctx,added.slice(0,ownAndReply),false)
  if(ctx.token!==run)return
  await wait(250)
  const note=el('div',{class:'note '+option.kind,role:'note'},el('b',{},say(option.kind)),T(option.note))
  ctx.thread.append(note);scroll(ctx.thread);announce(say(option.kind)+'. '+T(option.note))
  if(state.out==='lost'){
    ctx.thread.append(el('div',{class:'note fatal'},el('b',{},T(scenario.loss)),T(scenario.lossWhy)));scroll(ctx.thread)
  }else if(state.out==='won'){
    ctx.thread.append(el('div',{class:'note safe'},el('b',{},T(scenario.win)),''));scroll(ctx.thread)
  }
  await wait(500)
  deliver(ctx,added.slice(ownAndReply))
}

function updateCount(ctx){
  const r=chat.summary(scenario,state)
  ctx.count.textContent='🚩 '+say('found')+': '+r.found.length
}

function inspect(e,ctx){
  const target=e.target.closest('.flag')
  if(target&&ctx.thread.contains(target)){
    const id=target.dataset.flag
    const result=chat.mark(state,id)
    if(!result.ok){ctx.status.textContent=say('already');return}
    state=result.state
    for(const node of ctx.thread.querySelectorAll('[data-flag="'+id+'"]')){node.classList.add('marked');node.setAttribute('aria-pressed','true')}
    const f=scenario.flags[id]
    ctx.thread.append(el('div',{class:'note flagged',role:'note'},el('b',{},'🚩 '+T(f.label)),T(f.why)));scroll(ctx.thread)
    ctx.status.textContent=say('flagged')+': '+T(f.label)
    announce(say('flagged')+': '+T(f.label)+'. '+T(f.why))
    updateCount(ctx)
    return
  }
  const box=e.target.closest('.inspectable')
  if(box&&!getSelection().toString()){
    box.classList.remove('shake');void box.offsetWidth;box.classList.add('shake')
    ctx.status.textContent=say('nothing')
  }
}

// Review
function review(){
  run++
  const r=chat.summary(scenario,state)
  const won=r.out==='won'
  const verdict=won?say(r.grade==='perfect'?'perfect':r.grade==='safe'?'safeGrade':'shaky'):T(scenario.lossWhy)
  const dot=(cls,ch)=>el('span',{class:cls,'aria-hidden':'true'},ch)
  const signs=r.seen.map(id=>{
    const f=scenario.flags[id],hit=r.found.includes(id)
    return el('li',{},dot(hit?'ok':'miss',hit?'✓':'·'),el('b',{},T(f.label)+(hit?'':' — '+(lang==='ky'?'байкалган жок':'не замечено'))),el('small',{},T(f.why)))
  })
  const steps=chat.decisions(scenario,state).map(d=>
    el('li',{},dot(d.kind==='safe'?'ok':d.kind==='risky'?'warnDot':'badDot',d.kind==='safe'?'✓':'!'),el('b',{},T(d.option.text)),el('small',{},say(d.kind)+'. '+T(d.option.note))))
  const memoText=say('memoHead')+'\n\n'+T(scenario.memo)+'\n\n'+say('memoRules')
  const memo=el('div',{class:'memo',id:'memo'},memoText)
  const notice=el('div',{id:'notice',role:'status'})
  async function copy(){
    try{await navigator.clipboard.writeText(memoText);notice.textContent=say('copied')}
    catch{const range=document.createRange();range.selectNodeContents(memo);getSelection().removeAllRanges();getSelection().addRange(range);notice.textContent=say('copyFail')}
  }
  show(el('div',{class:'review'},
    el('div',{class:'badge '+(won?'won':'lost')},icon(won?'shield':'alert')),
    el('h2',{},won?T(scenario.win):T(scenario.loss)),
    el('p',{},verdict),
    el('div',{class:'tiles'},
      el('div',{class:'tile'},el('b',{},r.found.length+' '+say('of')+' '+r.seen.length),el('small',{},say('tileFlags'))),
      el('div',{class:'tile'},el('b',{},String(r.risky)),el('small',{},say('tileRisk')))),
    el('h3',{},say('signs')),el('ul',{class:'list'},signs),
    el('h3',{},say('choices')),el('ul',{class:'list'},steps),
    won?null:[el('h3',{},say('happened')),el('ol',{class:'steps'},scenario.recover.map(x=>el('li',{},T(x))))],
    el('h3',{},say('memoTitle')),el('p',{style:'margin:0 0 12px;text-align:left;max-width:none'},say('memoLead')),memo,
    el('div',{class:'actions'},
      el('button',{onclick:copy},icon('copy'),say('copy')),
      el('button',{onclick:()=>window.open('https://wa.me/?text='+encodeURIComponent(memoText),'_blank','noopener,noreferrer')},icon('chat'),say('share'))),
    notice,
    el('div',{class:'final'},
      el('button',{class:'primary',onclick:()=>begin(chat.pick(chatScenarios,scenario.id))},icon('retry'),say('again')),
      el('button',{class:'link',onclick:home},say('other')),
      el('a',{class:'link',href:'./?lang='+lang},say('voice')))
  ))
}

// ?s=<id> opens one scenario directly (for a stage demo or a shared link).
const direct=chatScenarios.find(s=>s.id===new URLSearchParams(location.search).get('s'))
direct?begin(direct):home()
