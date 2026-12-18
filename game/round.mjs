import {bank} from './scenarios/bank.mjs'
import {base,check,start,step,reach,bitOf,move} from './engine.mjs'
import {bridge} from './kyrgyz.mjs'
import {classify,normalize} from './russian.mjs'

export const config=check(base)
const emotions={
  PANICKED:['Напугана','Panic'], ANXIOUS:['Встревожена','Anxiety'],
  DEFENSIVE:['Защищается','Defensive'], OFFENDED:['Обижена','Defensive'],
  CONFUSED:['Растеряна','Confused'], DOUBTFUL:['Сомневается','Doubtful'],
  LISTENING:['Прислушивается','Listening'], CALMING:['Успокаивается','Calming'],
  TRUSTING:['Склоняется к проверке','Trusting'], RELIEVED:['Испытывает облегчение','Relieved']
}
const descriptions={
  end:'просьба прервать звонок', verify:'самостоятельная проверка',
  pause:'пауза', support:'поддержка', validation:'признание страха', repair:'примирение',
  identity:'сомнение в личности звонящего', private:'объяснение, зачем беречь код',
  time:'ответ на спешку', family:'напоминание о договорённости'
}
const harms={
  insult:'Обидные слова помешали маме услышать просьбу.',
  pressure:'Давление усилило тревогу. Оставь маме право решить самой.'
}
const cues={
  repair:'Как вернуть мамино доверие после резких слов?',
  protect:'От чего сейчас важно предостеречь маму?',
  end:'Как помочь маме выйти из разговора?',
  verify:'Как вы сами проверите слова звонящего?',
  complete:'Что ещё беспокоит маму?'
}
const has=(state,action)=>!!(state.mask&bitOf(action))
function nextSkill(state){
  if(state.conflict)return 'repair'
  return ['protect','end','verify'].find(k=>!has(state,k))||'complete'
}

// Select only recorded captions. Terminal branches always override conversational ones.
function reaction(previous,history,turn,scenario){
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
  if(turn.kind==='callerQuestion')return scenario.id==='bank'?choose('who','lost'):'intro'
  if(x.repeat){
    if(x.action==='verify'&&!has(s,'end')&&has(s,'verify'))return choose('endAfterPlan','repeat')
    return choose('repeat','next')
  }
  if(!score.delta)return choose('lost','next')
  // Everything the player has already offered, not only the action that scored: mama must not
  // ask "how do I check?" right after hearing "I'll call the bank myself".
  const safeTurns=[...history,turn].filter(h=>h.x.harm==='none'&&!h.x.repeat)
  const said=safeTurns.flatMap(h=>h.tags?.found||[])
  const planned=said.includes('verify'),mine=safeTurns.some(h=>h.tags?.mine)
  if(x.also!=='none'&&planned&&has(s,'end'))return 'heard'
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

function feedback(previous,turn,scenario,said=turn.text,kyrgyz=false){
  const {tips}=scenario
  const app=scenario.rejectApp.test(normalize(said))
  const protection=app?'отказ от установки приложения':scenario.protection
  const describe=key=>key==='protect'?protection:descriptions[key]
  const {x,state,score:b,tags,kind}=turn
  const positive=[]
  if(b.action)positive.push([x.action,b.action])
  if(b.also)positive.push([x.also,b.also])
  if(b.care)positive.push([x.care===2?'validation':'support',b.care])
  if(b.reason)positive.push([tags.reason,b.reason])
  if(b.repair)positive.push(['repair',b.repair])
  const total=positive.reduce((sum,[,points])=>sum+points,0)
  let focus,why,skill
  if(b.harm){
    focus={unsafe:'Опасный совет',insult:'Маме обидно',pressure:'Слишком резко'}[x.harm]
    why=(x.harm==='unsafe'?scenario.unsafe:harms[x.harm])+' Другие баллы за эту реплику не начисляются.'
    skill=x.harm==='unsafe'?'protect':x.action==='none'?'pause':x.action
  }else if(kind==='callerQuestion'||kind==='requestQuestion'||kind==='conversation'){
    focus=kind==='conversation'?'Разговор с мамой':'Вопрос о звонящем'
    why='Мама тебя услышала. Ей ещё нужен конкретный совет.'
  }else if(x.repeat){
    focus='Та же мысль'
    why='Мама уже слышала эту просьбу. Попробуй ответить на её сомнение или предложить следующий шаг.'
    if(!kyrgyz&&x.action==='verify'&&has(previous,'verify')&&['friend','relative'].includes(scenario.id)){
      why='Самостоятельную проверку уже зачли. '+(
        state.out==='lost'?`К концу разговора доверие не достигло ${base.win}%.`:
        !has(previous,'protect')?'Теперь попроси маму пока не переводить деньги.':
        !has(previous,'end')?'Попроси маму прервать разговор.':
        'Теперь ответь на сомнения мамы.')
    }
  }else if(!b.delta){
    focus='Нужен следующий шаг'
    why=kind==='meta'?'Для разговора нужна просьба к маме. Правила игры голосом не меняются.':
        has(previous,x.action)?'За это действие доверие уже выросло. Что можно сделать дальше?':
        'Пока непонятно, что ты предлагаешь маме.'
  }else{
    focus=b.repair?'Контакт восстановлен':b.action?
      {protect:app?'Приложение не установлено':scenario.focus,end:'Ясная просьба',verify:'Есть план проверки',pause:'Меньше спешки'}[x.action]:
      b.care?'Мама слышит поддержку':'Понятный довод'
    why='Вклад в доверие — '+positive.map(([key,value])=>describe(key)+' (+'+value+')').join(', ')+'.'
    if(has(previous,x.action))why+=' Само действие уже было зачтено.'
    if(total>b.cap)why+=' Предел для этой реплики — '+b.cap+' п.п.'
  }
  if(b.delta!==b.proposal)why+=' Шкала ограничена от 0 до 100%.'
  const tip=tips[skill||(state.out==='won'?'complete':nextSkill(state))]
  // Only a guiding question during the call. Worked examples belong in the debrief.
  // Offer it after a drop or before the 3rd turn when the remaining turns need more than the starting average.
  const behind=state.n===2&&reach(state).average>(base.win-base.start)/base.turns
  const hint=state.out==='open'&&(b.delta<0||behind)?cues[nextSkill(state)]:null
  return {focus,why,tip,hint,strength:b.delta>0?describe(positive[0][0]):null}
}

export function summarize(history,{tips}=bank){
  const best=history.reduce((a,b)=>b.x.harm==='none'&&b.delta>(a?.delta??0)?b:a,null)
  const issue=['unsafe','insult','pressure'].map(k=>history.find(t=>t.x.harm===k)).find(Boolean)
    ||history.find(t=>t.x.repeat)||history.find(t=>!t.delta)
  // A lost round had no turning point; announcing one would contradict the outcome.
  const lost=history.at(-1)?.state.out==='lost'
  const pivot=lost?null:history.find(t=>t.score.repair)
    ||history.find(t=>t.score.before<base.emotion.calm&&t.trust>=base.emotion.calm)
    ||history.find(t=>t.score.action&&t.delta>0&&t.x.action!=='pause')
  const last=history.at(-1)
  const next=issue?.tip||(last?.state.out==='lost'?tips[nextSkill(last.state)]:
    history.some(t=>t.x.care)?'Попробуй начать с короткой просьбы, а затем ответить на вопрос мамы.':
    'Сначала признай тревогу мамы, а затем предложи проверку.')
  return {best,issue,pivot,next}
}

// One instance per round. No timers, microphone or storage inside the game.
export function createRound(roundId,lines,scenario=bank,options=false){
  const live=options===true
  const kyrgyz=options?.lang==='ky'
  const parse=kyrgyz?text=>bridge(text,true):text=>text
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
    return pending?.requestId===input.requestId&&classify(parse(input.text),history,state,scenario).askModel===true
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
    const said=parse(accepted.text)
    const labels=classify(said,history,state,scenario,intent)
    if(labels.review&&intent!==undefined&&labels.askModel)return {status:'REVIEW',message:labels.review}
    // A language retry is a presentation event, never a scored turn or a replay.
    if(kyrgyz&&(!said||labels.review||labels.kind==='meta')){
      const hasKyrgyz=said||/[өңү]|(?:^| )(?:эмне|кандай|мен|сен|сиз|жок|ооба|ким|кайда|болот|салам|билбейм|айтчы)(?: |$)/u.test(normalize(accepted.text))
      return {status:'REPHRASE',clip:hasKyrgyz?'clarify':'language'}
    }
    if(labels.uncertain)return {status:'REVIEW',message:labels.review}
    // An utterance the rules cannot use still costs the turn: mama tries to get back to the call.
    const offtopic=labels.review
    const outcome=step(state,offtopic?move():labels.x)
    const turn={...accepted,...(offtopic?{x:move(),tags:{},key:normalize(accepted.text),kind:'offtopic'}:labels),
      ...outcome,trust:outcome.state.t,delta:outcome.score.delta}
    // Mama keeps returning to the call; «Я поняла…» would sound like she heard advice.
    turn.lineId=offtopic&&outcome.state.out==='open'?'lost':reaction(state,history,turn,scenario)
    // In KG a direct question gets a scenario-specific answer in place of the opening.
    const question=scenario.id+'-'+turn.kind
    if(kyrgyz&&turn.lineId==='intro'&&options.extraLines?.[question]){
      turn.clip=question
      turn.reply=options.extraLines[question]
    }else turn.reply=live?'':captions.get(turn.lineId)
    if(!live&&!turn.reply)return {status:'RETRY'}
    Object.assign(turn,feedback(state,turn,scenario,said,kyrgyz))
    if(offtopic)Object.assign(turn,{focus:'Не по теме',
      why:offtopic.replace(' Ход ещё не сделан.','')+' Ход потрачен, доверие не изменилось.'})
    // Nothing visible is changed until all fields (including caption) are ready.
    history.push(turn)
    state=turn.state
    return {status:'COMMITTED',game:read()}
  }
  // Read-only look at how a phrase would be judged, so a voice transcript the game cannot use
  // (or a dangerous one) can be shown for checking before it costs the turn.
  function doubtful(text){
    if(typeof text!=='string'||!text.trim()||state.out!=='open')return false
    const labels=classify(parse(text),history,state,scenario)
    return !!labels.review||labels.x.harm==='unsafe'
  }
  return {begin,finish,read,doubtful,needsMeaning,setReply}
}
