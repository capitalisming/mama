// Text-chat trainer page. Rules live in game/chat/engine.mjs; this file only renders.
// No network calls, no storage of what the player chose beyond the last scenario id.
import {chatScenarios} from '../game/chat/scenarios.mjs'
import * as chat from '../game/chat/engine.mjs'
import {paths} from './chat-icons.js'

const lang=document.documentElement.lang==='ky'?'ky':'ru'
const T=v=>v?.[lang]??v?.ru??''
const ui={
  brand:{ru:'Текстовый тренажёр',ky:'Текст машыктыргыч'},
  voice:{ru:'Голосовой тренажёр',ky:'Үн машыктыргычы'},
  title:{ru:'Не жми на ссылку',ky:'Шилтемени баспа'},
  docTitle:{ru:'Не жми на ссылку · текстовый тренажёр',ky:'Шилтемени баспа · текст машыктыргыч'},
  lead:{ru:'Тебе пишут в мессенджере. Найди признаки обмана и ответь так, чтобы не отдать мошеннику аккаунт и деньги.',
    ky:'Сага мессенджерде жазып жатышат. Алдамчылыктын белгилерин тап жана аккаунтуңду, акчаңды алдамчыга бербей тургандай жооп бер.'},
  start:{ru:'Переписка с мошенником',ky:'Алдамчы менен жазышуу'},
  mom:{ru:'Спаси маму',ky:'Апаңды сактап кал'},
  momLead:{ru:'Мошенник пишет маме. Перед каждым ответом она спрашивает тебя. Подскажи за 15 секунд — иначе мама ответит сама.',ky:'Алдамчы апаңа жазып жатат. Ар бир жооптун алдында ал сенден сурайт. 15 секундда жардам бер — болбосо апаң өзү жооп берет.'},
  momBanner:{ru:'Телефон мамы',ky:'Апаңдын телефону'},
  momAsk:{ru:'Мама: «Что мне ответить? Подскажи скорее» 🙈',ky:'Апаң: «Эмне деп жооп берейин? Тез айтчы» 🙈'},
  momLate:{ru:'Мама не дождалась подсказки',ky:'Апаң жардамды күткөн жок'},
  momLateWhy:{ru:'Пока ты думал, мошенник торопил, и мама ответила сама. В жизни на подсказку тоже нет времени.',ky:'Сен ойлонуп жатканда алдамчы шаштырды, апаң өзү жооп берди. Турмушта да ойлонууга убакыт аз.'},
  sec:{ru:'с',ky:'сек'},
  p1:{ru:'Привет! Мне случайно пришёл код на твой номер 🙏',ky:'Салам! Код сенин номериңе жаңылыш келип калды 🙏'},
  p2:{ru:'Перешли его, пожалуйста, срочно',ky:'Ошону шашылыш жөнөтүп койчу'},
  p3:{ru:'А зачем тебе мой код?',ky:'Менин кодум сага эмнеге керек?'},
  previewName:{ru:'Айгуль',ky:'Айгүл'},
  hint:{ru:'Нажимай на подозрительные слова, ссылки и файлы',ky:'Шектүү сөздөрдү, шилтемелерди жана файлдарды бас'},
  found:{ru:'Отмечено',ky:'Белгиленди'},
  nothing:{ru:'Здесь нет признака обмана. Ищи просьбы, ссылки, файлы и спешку.',ky:'Бул жерде алдамчылыктын белгиси жок. Өтүнүчтөрдү, шилтемелерди, файлдарды жана шаштырууну изде.'},
  already:{ru:'Уже отмечено',ky:'Мурунтан белгиленген'},
  flagged:{ru:'Признак обмана',ky:'Алдамчылыктын белгиси'},
  safe:{ru:'Верно',ky:'Туура'},risky:{ru:'Рискованно',ky:'Тобокелдүү'},fatal:{ru:'Ошибка',ky:'Ката'},
  typing:{ru:'печатает…',ky:'жазып жатат…'},
  today:{ru:'Сегодня',ky:'Бүгүн'},
  message:{ru:'Сообщение',ky:'Билдирүү'},
  write:{ru:'Написать сообщение',ky:'Билдирүү жазуу'},
  results:{ru:'Посмотреть разбор',ky:'Талдоону көрүү'},
  leave:{ru:'Завершить переписку',ky:'Жазышууну бүтүрүү'},
  leaveAsk:{ru:'Завершить переписку? Ход игры не сохранится.',ky:'Жазышууну бүтүрөсүңбү? Оюндун жүрүшү сакталбайт.'},
  yes:{ru:'Завершить',ky:'Бүтүрүү'},no:{ru:'Продолжить',ky:'Улантуу'},
  sms:{ru:'Сообщения',ky:'Билдирүүлөр'},now:{ru:'сейчас',ky:'азыр'},
  call:{ru:'Исходящий звонок',ky:'Чыгуучу чалуу'},
  perfect:{ru:'Отлично! Ты заметил все признаки и не сделал ни одного рискованного шага.',ky:'Абдан жакшы! Бардык белгилерди байкадың жана бир да тобокелдүү кадам жасаган жоксуң.'},
  safeGrade:{ru:'Ты не попался. Посмотри, какие признаки можно было заметить раньше.',ky:'Алданган жоксуң. Кайсы белгилерди эртерээк байкаса болорун карап көр.'},
  shaky:{ru:'Ты не попался, но были рискованные шаги. Разберём их.',ky:'Алданган жоксуң, бирок тобокелдүү кадамдар болду. Аларды талдайлы.'},
  tileFlags:{ru:'признаков найдено',ky:'белги табылды'},
  tileRisk:{ru:'рискованных шагов',ky:'тобокелдүү кадам'},
  of:{ru:'из',ky:'/'},
  missed:{ru:'не замечено',ky:'байкалган жок'},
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
  home:{ru:'На главную',ky:'Башкы бетке'},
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
// Phosphor icons: 256-unit grid, filled with currentColor.
const NS='http://www.w3.org/2000/svg'
function icon(name){
  const s=document.createElementNS(NS,'svg')
  s.setAttribute('viewBox','0 0 256 256');s.setAttribute('fill','currentColor')
  s.setAttribute('aria-hidden','true');s.setAttribute('focusable','false')
  s.innerHTML=paths[name]
  return s
}
const appKey=s=>s.app.toLowerCase()

// Header
document.title=say('docTitle')
const brand=$('.brand')
brand.append(el('span',{class:'mark'},icon('brand')),el('span',{},say('brand')))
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

// Messenger chrome
const avatarColors=['#e17076','#7bc862','#65aadd','#a695e7','#ee7aae','#6ec9cb','#faa774']
function avatar(s){
  const app=appKey(s),unknown=s.contact.initial==='?'
  const tone=avatarColors[[...s.id].reduce((a,c)=>a+c.charCodeAt(0),0)%avatarColors.length]
  const bg=unknown?'#8696a0':app==='telegram'?'linear-gradient(#0000,#0002),'+tone:app==='lalafo'?'#22ca46':tone
  return el('div',{class:'avatar','aria-hidden':'true',style:'background:'+bg},unknown?icon('phone'):s.contact.initial)
}
function headerIcons(app){
  const set={whatsapp:['video','phone','more'],telegram:['phone','more'],lalafo:['phone','more']}[app]
  return el('div',{class:'hdIcons','aria-hidden':'true'},set.map(icon))
}
function composer(app){
  const field=(text,...icons)=>el('div',{class:'field'},...icons.map(i=>i==='text'?el('span',{},text):icon(i)))
  if(app==='telegram')return el('div',{class:'composer','aria-hidden':'true'},field(say('message'),'smiley','text','clip','mic'))
  if(app==='lalafo')return el('div',{class:'composer','aria-hidden':'true'},icon('clip'),field(say('write'),'text'),el('div',{class:'round'},icon('send')))
  return el('div',{class:'composer','aria-hidden':'true'},field(say('message'),'smiley','text','clip','camera'),el('div',{class:'round'},icon('mic')))
}

// The clock starts a few minutes ago and moves forward with the conversation.
function clock(){
  const d=new Date(Date.now()-6*60000)
  return {d,tick(){this.d=new Date(this.d.getTime()+(30+Math.random()*60)*1000)},text(){return this.d.toTimeString().slice(0,5)}}
}

// State
let scenario=null,state=null,run=0,mode='self'
const LIMIT=15
const lastKey='mama-chat-last'
const lastId=()=>{try{return sessionStorage.getItem(lastKey)}catch{return null}}

function home(){
  scenario=null;state=null;run++
  const time=clock().text()
  const meta=me=>el('span',{class:'meta'},time,me?icon('checks'):null)
  const preview=el('div',{class:'phone mini','data-app':'whatsapp','aria-hidden':'true'},
    el('div',{class:'bar'},el('button',{tabindex:'-1'},icon('back')),el('div',{class:'avatar',style:'background:#e17076'},'А'),
      el('div',{class:'who'},el('b',{},say('previewName')),el('small',{},T({ru:'в сети',ky:'онлайн'}))),headerIcons('whatsapp')),
    el('div',{class:'thread'},el('div',{class:'chip date'},say('today')),
      el('div',{class:'bubble them tail'},say('p1'),meta()),
      el('div',{class:'bubble them'},say('p2'),meta()),
      el('div',{class:'bubble me tail'},say('p3'),meta(true))))
  show(
    preview,
    el('h1',{},say('title')),
    el('p',{class:'lead'},say('lead')),
    el('div',{class:'actions'},
      el('button',{class:'primary',id:'mom',onclick:()=>{mode='mom';begin(chat.pick(chatScenarios,lastId()))}},icon('heart'),say('mom')),
      el('button',{id:'start',onclick:()=>{mode='self';begin(chat.pick(chatScenarios,lastId()))}},icon('chat'),say('start'))),
    el('p',{class:'hintLine'},say('momLead'))
  )
}

// Chat
function begin(s){
  scenario=s;state=chat.start(s);const token=++run
  try{sessionStorage.setItem(lastKey,s.id)}catch{}
  const app=appKey(s)
  const thread=el('div',{class:'thread',role:'log','aria-live':'polite','aria-label':T(s.contact.name)})
  const status=el('span',{},icon('tap'),say('hint'))
  const count=el('span',{class:'count'})
  const options=el('div',{class:'options',role:'group'})
  const who=el('small',{},T(s.contact.status))
  const product=s.product&&el('div',{class:'product'},el('div',{class:'thumb','aria-hidden':'true'},icon('stroller')),
    el('div',{},el('b',{},s.product.price),el('span',{},T(s.product.title)+' · '+T(s.product.place))))
  const phone=el('div',{class:'phone'+(mode==='mom'?' momMode':''),'data-app':app},
    mode==='mom'?el('div',{class:'momBar'},icon('heart'),say('momBanner')):null,
    el('div',{class:'bar'},
      el('button',{'aria-label':say('leave'),title:say('leave'),onclick:leave},icon('back')),
      avatar(s),
      el('div',{class:'who'},el('b',{},T(s.contact.name)),who),
      headerIcons(app)),
    product,
    thread,
    composer(app),
    el('div',{class:'dock'},el('div',{class:'status'},status,count),options))
  show(phone)
  const ctx={thread,status,count,options,who,token,time:clock(),side:null}
  updateCount(ctx)
  thread.addEventListener('click',e=>inspect(e,ctx))
  thread.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.classList?.contains('flag')){e.preventDefault();inspect(e,ctx)}})
  put(ctx,el('div',{class:'chip date'},say('today')))
  deliver(ctx,[{from:'intro',text:s.intro},...state.shown])
}

function leave(){
  if(state?.out!=='open')return home()
  modal(say('leave'),say('leaveAsk'),[
    el('button',{class:'primary',onclick:()=>dialog.close()},say('no')),
    el('button',{onclick:()=>{dialog.close();home()}},say('yes'))])
}

const looksLikeLink=t=>/\b[\w-]+\.(?:top|site|online|xyz|kg|com|ru)\b/i.test(t)
function rich(text){
  return chat.parse(T(text)).map(part=>{
    if(!part.flag)return looksLikeLink(part.text)?el('span',{class:'linky'},part.text):part.text
    const marked=state.found.includes(part.flag)
    return el('span',{class:'flag'+(marked?' marked':'')+(looksLikeLink(part.text)?' linky':''),'data-flag':part.flag,tabindex:'0',role:'button','aria-pressed':String(marked)},part.text)
  })
}

function render(m,ctx){
  const body=m.text&&T(m.text)?rich(m.text):[]
  const time=ctx.time.text()
  switch(m.from){
    case 'them':{
      const parts=[]
      if(m.file){
        const f=m.file
        parts.push(el('div',{class:'file'+(f.flag?' flag':''),'data-flag':f.flag,tabindex:f.flag?'0':null,role:f.flag?'button':null,'aria-pressed':f.flag?'false':null},
          el('i',{'aria-hidden':'true'},f.name.split('.').pop().toUpperCase()),el('span',{},el('b',{},f.name),el('small',{},f.size+' · '+f.name.split('.').pop().toUpperCase()))))
      }
      return el('div',{class:'bubble them inspectable'},parts,body,el('span',{class:'meta'},time))
    }
    case 'me':return el('div',{class:'bubble me'},T(m.text),el('span',{class:'meta'},time,icon('checks')))
    case 'action':return el('div',{class:'act'},icon('tap'),T(m.text))
    case 'intro':return el('div',{class:'chip intro'},icon('info'),T(m.text))
    case 'sms':return el('div',{class:'card sms inspectable'},
      el('div',{class:'head'},el('i',{},icon('brand')),el('b',{},say('sms')),el('span',{},say('now'))),body)
    case 'page':return el('div',{class:'card page inspectable'},
      el('div',{class:'url'},icon('globe'),el('span',{},m.url)),el('div',{class:'body'},body))
    case 'call':return el('div',{class:'card call inspectable'},
      el('div',{class:'head'},el('i',{},icon('phoneFill')),el('b',{},say('call')),el('span',{},time)),body)
    default:return el('div',{class:'chip inspectable'},body)
  }
}

function scroll(thread){thread.scrollTop=thread.scrollHeight;requestAnimationFrame(()=>{thread.scrollTop=thread.scrollHeight})}
// Bubbles that start a run from one side get a tail, as in the apps.
function put(ctx,node){
  const side=node.classList.contains('them')?'them':node.classList.contains('me')?'me':null
  if(side&&side!==ctx.side)node.classList.add('tail')
  ctx.side=side
  ctx.thread.append(node);scroll(ctx.thread)
}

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
    put(ctx,render(m,ctx))
  }
  if(ctx.token!==run||!then)return
  offer(ctx)
}

function offer(ctx){
  if(state.out!=='open'){
    ctx.options.replaceChildren(el('button',{class:'next',onclick:review},say('results')))
    ctx.options.firstChild.focus({preventScroll:true})
    return
  }
  const step=chat.current(scenario,state)
  // Shuffle so the safe answer is not always in the same place.
  const list=[...step.options].sort(()=>Math.random()-.5)
  let timer=null
  const go=o=>{clearInterval(timer);pickOption(o,ctx)}
  ctx.options.replaceChildren(...list.map(o=>el('button',{onclick:()=>go(o)},icon(o.as==='do'?'tap':'reply'),T(o.text))))
  if(mode!=='mom')return
  // Mama asks before every reply; if the player is too slow she gives in to the pressure.
  put(ctx,el('div',{class:'chip momAsk'},say('momAsk')))
  const bar=el('i'),label=el('span',{},LIMIT+' '+say('sec'))
  ctx.options.prepend(el('div',{class:'timer',role:'timer'},el('b',{},bar),label))
  const until=Date.now()+LIMIT*1000,token=run
  timer=setInterval(()=>{
    if(token!==run||!ctx.options.isConnected)return clearInterval(timer)
    const left=Math.max(0,until-Date.now())
    bar.style.width=(left/LIMIT/10)+'%';label.textContent=Math.ceil(left/1000)+' '+say('sec')
    if(left>0)return
    clearInterval(timer)
    const worst=step.options.find(o=>o.kind==='fatal')||step.options.find(o=>o.kind==='risky')||step.options[0]
    put(ctx,coach('fatal',say('momLate'),say('momLateWhy')))
    pickOption(worst,ctx)
  },100)
}

const verdictIcon={safe:'shield',risky:'alert',fatal:'alert'}
function coach(kind,title,text){
  return el('div',{class:'note '+kind,role:'note'},icon(kind==='flagged'?'flag':verdictIcon[kind]),el('b',{},title),el('span',{},text))
}

async function pickOption(option,ctx){
  const before=state.shown.length
  state=chat.choose(scenario,state,option.id)
  ctx.options.replaceChildren()
  ctx.time.tick()
  const added=state.shown.slice(before)
  // Player's own line and the replies to it come first, then the coach note, then the next step.
  const ownAndReply=1+(option.reply?.length||0)
  await deliver(ctx,added.slice(0,ownAndReply),false)
  if(ctx.token!==run)return
  await wait(250)
  put(ctx,coach(option.kind,say(option.kind),T(option.note)))
  announce(say(option.kind)+'. '+T(option.note))
  if(state.out==='lost')put(ctx,coach('fatal',T(scenario.loss),T(scenario.lossWhy)))
  else if(state.out==='won')put(ctx,coach('safe',T(scenario.win),''))
  await wait(500)
  ctx.time.tick()
  deliver(ctx,added.slice(ownAndReply))
}

function updateCount(ctx){
  ctx.count.replaceChildren(icon('flag'),say('found')+': '+chat.summary(scenario,state).found.length)
}

function inspect(e,ctx){
  const target=e.target.closest('.flag')
  if(target&&ctx.thread.contains(target)){
    const id=target.dataset.flag
    const result=chat.mark(state,id)
    if(!result.ok){ctx.status.lastChild.textContent=say('already');return}
    state=result.state
    for(const node of ctx.thread.querySelectorAll('[data-flag="'+id+'"]')){node.classList.add('marked');node.setAttribute('aria-pressed','true')}
    const f=scenario.flags[id]
    put(ctx,coach('flagged',T(f.label),T(f.why)))
    ctx.status.lastChild.textContent=say('flagged')+': '+T(f.label)
    announce(say('flagged')+': '+T(f.label)+'. '+T(f.why))
    updateCount(ctx)
    return
  }
  const box=e.target.closest('.inspectable')
  if(box&&!getSelection().toString()){
    box.classList.remove('shake');void box.offsetWidth;box.classList.add('shake')
    ctx.status.lastChild.textContent=say('nothing')
  }
}

// Review
function review(){
  run++
  const r=chat.summary(scenario,state)
  const won=r.out==='won'
  const verdict=won?say(r.grade==='perfect'?'perfect':r.grade==='safe'?'safeGrade':'shaky'):T(scenario.lossWhy)
  const dot=(cls,name)=>el('span',{class:cls,'aria-hidden':'true'},icon(name))
  const signs=r.seen.map(id=>{
    const f=scenario.flags[id],hit=r.found.includes(id)
    return el('li',{},dot(hit?'ok':'miss',hit?'check':'flag'),el('b',{},T(f.label)+(hit?'':' — '+say('missed'))),el('small',{},T(f.why)))
  })
  const steps=chat.decisions(scenario,state).map(d=>
    el('li',{},dot(d.kind==='safe'?'ok':d.kind==='risky'?'warnDot':'badDot',d.kind==='safe'?'check':'alert'),el('b',{},T(d.option.text)),el('small',{},say(d.kind)+'. '+T(d.option.note))))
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
      el('button',{onclick:()=>window.open('https://wa.me/?text='+encodeURIComponent(memoText),'_blank','noopener,noreferrer')},icon('whatsapp'),say('share'))),
    notice,
    el('div',{class:'final'},
      el('button',{class:'primary',onclick:()=>begin(chat.pick(chatScenarios,scenario.id))},icon('retry'),say('again')),
      el('button',{class:'link',onclick:home},say('home')),
      el('a',{class:'link',href:'./?lang='+lang},say('voice')))
  ))
}

// ?s=<id> opens one scenario directly (for a stage demo or a shared link).
const direct=chatScenarios.find(s=>s.id===new URLSearchParams(location.search).get('s'))
direct?begin(direct):home()
