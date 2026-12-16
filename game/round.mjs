import {base,check,start,step,reach,bitOf} from './engine.mjs'
import {classify} from './russian.mjs'

export const config=check(base)
const emotions={
  PANICKED:['Напугана','Panic'], ANXIOUS:['Встревожена','Anxiety'],
  DEFENSIVE:['Защищается','Defensive'], OFFENDED:['Обижена','Defensive'],
  CONFUSED:['Растеряна','Confused'], DOUBTFUL:['Сомневается','Doubtful'],
  LISTENING:['Прислушивается','Listening'], CALMING:['Успокаивается','Calming'],
  TRUSTING:['Склоняется к проверке','Trusting'], RELIEVED:['Испытывает облегчение','Relieved']
}
const descriptions={
  end:'просьба прервать звонок', protect:'защита кода', verify:'самостоятельная проверка',
  pause:'пауза', support:'поддержка', validation:'признание страха', repair:'примирение',
  identity:'сомнение в личности звонящего', private:'объяснение, зачем беречь код',
  time:'ответ на спешку', family:'напоминание о договорённости'
}
const harms={
  unsafe:'Такой совет мог помочь звонящему. Помоги маме остановить разговор и никому не сообщать код.',
  insult:'Обидные слова помешали маме услышать просьбу.',
  pressure:'Давление усилило тревогу. Оставь маме право решить самой.'
}
const tips={
  repair:'Прости, это было резко. Я вижу, как ты испугалась.',
  end:'Мам, положи трубку, пожалуйста. Я с тобой.',
  protect:'Мам, никому не говори код. Он нужен только тебе.',
  verify:'Давай сами позвоним в банк по номеру из приложения.',
  pause:'Давай выдохнем. Я рядом.',
  complete:'Сохрани этот план. Прервите звонок и сами свяжитесь с банком по официальному номеру.'
}
const cues={
  repair:'Как вернуть мамино доверие после резких слов?',
  protect:'Подумай, что сейчас важно сохранить в тайне.',
  end:'Как помочь маме выйти из разговора?',
  verify:'Как вы сами проверите, кто звонил?',
  complete:'Что ещё беспокоит маму?'
}
const has=(state,action)=>!!(state.mask&bitOf(action))
function nextSkill(state){
  if(state.conflict)return 'repair'
  return ['protect','end','verify'].find(k=>!has(state,k))||'complete'
}

// Select only recorded captions. Terminal branches always override conversational ones.
function reaction(previous,history,turn){
  const {state:s,x,tags,score}=turn
  const last=history.at(-1)?.lineId
  const choose=(first,second)=>last===first?second:first
  if(s.out==='won')return previous.conflict&&!score.repair?'wonHurt':x.care?'wonTogether':'win'
  if(s.out==='lost')return 'loss'
  if(x.harm==='unsafe')return choose('privacy','risk')
  if(x.harm==='insult')return choose('offended','respect')
  if(x.harm==='pressure')return choose('hurt','respect')
  if(score.repair)return tags.found?.includes('verify')?choose('heard','source'):'repair'
  if(s.conflict)return choose('respect','hurt')
  if(turn.kind==='requestQuestion')return 'intro'
  if(turn.kind==='callerQuestion')return choose('who','lost')
  if(x.repeat)return choose('repeat','next')
  if(!score.delta)return choose('lost','next')
  // Everything the player has already offered, not only the action that scored: mama must not
  // ask "how do I check?" right after hearing "I'll call the bank myself".
  const safeTurns=[...history,turn].filter(h=>h.x.harm==='none'&&!h.x.repeat)
  const said=safeTurns.flatMap(h=>h.tags?.found||[])
  const planned=said.includes('verify'),mine=safeTurns.some(h=>h.tags?.mine)
  if(planned&&said.includes('protect')&&['protect','end'].includes(x.action))return choose('protectPlan','heard')
  if(s.mood==='TRUSTING'&&!said.includes('end'))return choose(planned?'endAfterPlan':'choice','heard')
  if(x.action==='verify'){
    if(mine)return choose('planCall','heard')
    if(said.includes('end'))return choose('source','heard')
    return choose(tags.source?'planKnown':'plan','endAfterPlan')
  }
  if(x.action==='end')return planned?choose(mine?'planCall':'heard','source'):choose('hang','heard')
  if(x.action==='protect')return choose(s.n>=2?'where':'protect','heard')
  if(planned)return choose('heard','source')
  if(x.action==='pause')return choose('wait','pause')
  if(x.reason)return tags.reason==='identity'?choose('scam','doubt'):choose('doubt','heard')
  if(x.care===2)return choose('afraid','heard')
  return choose('care','heard')
}

function feedback(previous,turn){
  const {x,state,score:b,tags,kind}=turn
  const positive=[]
  if(b.action)positive.push([x.action,b.action])
  if(b.care)positive.push([x.care===2?'validation':'support',b.care])
  if(b.reason)positive.push([tags.reason,b.reason])
  if(b.repair)positive.push(['repair',b.repair])
  const total=positive.reduce((sum,[,points])=>sum+points,0)
  let focus,why,skill
  if(b.harm){
    focus={unsafe:'Опасный совет',insult:'Маме обидно',pressure:'Слишком резко'}[x.harm]
    why=harms[x.harm]
    skill=x.harm==='unsafe'?'protect':x.action==='end'?'end':x.harm==='pressure'?'pause':'repair'
  }else if(kind==='callerQuestion'||kind==='requestQuestion'||kind==='conversation'){
    focus=kind==='conversation'?'Разговор с мамой':'Вопрос о звонящем'
    why='Мама тебя услышала. Ей ещё нужен конкретный совет.'
  }else if(x.repeat){
    focus='Та же мысль'
    why='Мама уже слышала эту просьбу. Попробуй ответить на её сомнение или предложить следующий шаг.'
  }else if(!b.delta){
    focus='Нужен следующий шаг'
    why=kind==='meta'?'Для разговора нужна просьба к маме. Правила игры голосом не меняются.':
        has(previous,x.action)?'За это действие доверие уже выросло. Что можно сделать дальше?':
        'Пока непонятно, что ты предлагаешь маме.'
  }else{
    focus=b.repair?'Контакт восстановлен':b.action?
      {protect:'Код остаётся в тайне',end:'Ясная просьба',verify:'Есть план проверки',pause:'Меньше спешки'}[x.action]:
      b.care?'Мама слышит поддержку':'Понятный довод'
    const explanations={
      end:'Теперь мама знает, что разговор можно просто закончить.',
      protect:'Теперь мама знает, что код нужно оставить при себе.',
      verify:'Маме легче прервать звонок, когда она знает, как проверить всё самой.',
      pause:'Пауза даёт маме время подумать, даже если её торопят.',
      validation:'Мама чувствует, что ты понимаешь её страх.',
      support:'Маме спокойнее, когда она знает, что ты рядом.',
      identity:'Теперь мама сомневается, что на линии действительно банк.',
      private:'Мама услышала, почему код нельзя передавать.',
      time:'У мамы появилось время на решение.',
      family:'Мама вспомнила вашу договорённость.'
    }
    why=b.repair?'Извинение помогло маме снова тебя услышать.':explanations[positive[0][0]]
    if(b.action&&b.care&&!b.repair)why+=' '+explanations[x.care===2?'validation':'support']
    if(tags.found?.length>1)why+=' За один ход учитывается один новый шаг. Остальные можно обсудить дальше.'
    if(has(previous,x.action))why+=' Сама просьба уже звучала раньше.'
    if(total>b.cap)why+=' За такой ответ доверие может вырасти максимум на '+b.cap+' п.п.'
  }
  if(b.delta!==b.proposal)why+=' Шкала ограничена от 0 до 100%.'
  const tip=tips[skill||(state.out==='won'?'complete':nextSkill(state))]
  // Only a guiding question during the call. Worked examples belong in the debrief.
  // before the 3rd turn when the remaining turns need more than the starting average.
  const behind=state.n===2&&reach(state).average>(base.win-base.start)/base.turns
  const hint=state.out==='open'&&(b.delta<0||behind)?cues[nextSkill(state)]:null
  return {focus,why,tip,hint,strength:b.delta>0?descriptions[positive[0][0]]:null}
}

export function summarize(history){
  const best=history.reduce((a,b)=>b.delta>(a?.delta??0)?b:a,null)
  const issue=['unsafe','insult','pressure'].map(k=>history.find(t=>t.x.harm===k)).find(Boolean)
    ||history.find(t=>t.x.repeat)||history.find(t=>!t.delta)
  const pivot=history.find(t=>t.score.repair)
    ||history.find(t=>t.score.before<base.emotion.calm&&t.trust>=base.emotion.calm)
    ||history.find(t=>t.score.action&&t.delta>0&&t.x.action!=='pause')
  const last=history.at(-1)
  const next=issue?.tip||(last?.state.out==='lost'?tips[nextSkill(last.state)]:
    history.some(t=>t.x.care)?'Попробуй начать с короткой просьбы, а затем ответить на вопрос мамы.':
    'Сначала признай тревогу мамы, а затем предложи проверку.')
  return {best,issue,pivot,next}
}

// One instance per round. No timers, microphone or storage inside the game.
export function createRound(roundId,lines,live=false){
  const captions=new Map(lines.map(([id,caption])=>[id,caption]))
  const history=[]
  let state=start(),pending=null
  function read(){
    const [emotion,profile]=emotions[state.mood]
    return {roundId,history:structuredClone(history),trust:state.t,emotion,profile,
      result:{open:null,won:'win',lost:'loss'}[state.out],reach:reach(state)}
  }
  function begin(input){
    if(input.roundId!==roundId)return 'STALE'
    const {turnId,requestId,text}=input
    if(!Number.isSafeInteger(requestId)||requestId<1||!Number.isInteger(turnId)||turnId<1||
       typeof text!=='string'||!text.trim()||text.length>480||input.confirmed!==true)return 'REVIEW'
    const old=history[turnId-1]
    if(old)return old.text===text?structuredClone(old):'CONFLICT'
    if(state.out!=='open')return 'CLOSED'
    if(turnId!==state.n+1)return 'STALE'
    if(pending||(live&&history.length&&!history.at(-1).generated))return 'BUSY'
    pending={roundId,turnId,requestId,text}
    return 'READY'
  }
  function needsMeaning(input){
    return pending?.requestId===input.requestId&&classify(input.text,history,state).askModel===true
  }
  function setReply(requestId,reply,opening=false){
    const turn=history.at(-1)
    if(!turn||turn.requestId!==requestId||(!live&&state.out!=='open')||turn.generated||pending||
       typeof reply!=='string'||!reply.trim()||reply.length>132)return false
    if(live&&opening)return false
    if(turn.opening&&(opening||!reply.startsWith(turn.opening+' ')))return false
    turn.reply=reply
    if(opening)turn.opening=reply
    else turn.generated=true
    return true
  }
  function finish(input,failed=false,intent){
    if(!pending||Object.keys(pending).some(k=>pending[k]!==input[k]))return {status:'STALE'}
    const accepted=pending
    pending=null
    if(failed)return {status:'RETRY'}
    const labels=classify(accepted.text,history,state,intent)
    if(labels.review){
      return {status:'REVIEW',message:labels.review}
    }
    const outcome=step(state,labels.x)
    const turn={...accepted,...labels,...outcome,trust:outcome.state.t,delta:outcome.score.delta}
    turn.lineId=reaction(state,history,turn)
    turn.reply=live?'':captions.get(turn.lineId)
    if(!live&&!turn.reply)return {status:'RETRY'}
    Object.assign(turn,feedback(state,turn))
    // Nothing visible is changed until all fields (including caption) are ready.
    history.push(turn)
    state=turn.state
    return {status:'COMMITTED',game:read()}
  }
  return {begin,finish,read,needsMeaning,setReply}
}
