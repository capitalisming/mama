import {bank} from './scenarios/bank.mjs'
import {t,scenarioText} from './i18n.mjs'
import {base,check,start,step,reach,bitOf} from './engine.mjs'
import {classify,normalize} from './russian.mjs'

export const config=check(base)
const emotions={
  PANICKED:["panic",'Panic'], ANXIOUS:["anxious",'Anxiety'],
  DEFENSIVE:["defensive",'Defensive'], OFFENDED:["offended",'Defensive'],
  CONFUSED:["confused",'Confused'], DOUBTFUL:["doubtful",'Doubtful'],
  LISTENING:["hearing",'Listening'], CALMING:["calming",'Calming'],
  TRUSTING:["trusting",'Trusting'], RELIEVED:["relieved",'Relieved']
}
const descriptions={
  get end(){return t("descEnd")}, get verify(){return t("descVerify")},
  get pause(){return t("descPause")}, get support(){return t("descSupport")}, get validation(){return t("descValidation")}, get repair(){return t("descRepair")},
  get identity(){return t("descIdentity")}, get private(){return t("descPrivate")},
  get time(){return t("descTime")}, get family(){return t("descFamily")}
}
const harms={
  get insult(){return t("insult")},
  get pressure(){return t("pressure")}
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
  if(score.repair)return 'repair'
  if(s.conflict)return choose('respect','hurt')
  if(x.repeat)return choose('repeat','next')
  if(!score.delta)return choose('lost','next')
  // Everything the player has already offered, not only the action that scored: mama must not
  // ask "how do I check?" right after hearing "I'll call the bank myself".
  const said=[...history,turn].flatMap(h=>h.tags?.found||[])
  const planned=said.includes('verify'),mine=[...history,turn].some(h=>h.tags?.mine)
  if(s.mood==='TRUSTING'&&!has(s,'end'))return choose(planned?'endAfterPlan':'choice','heard')
  if(x.action==='verify')return tags.source?choose('source','heard'):choose(mine?'planCall':'plan','number')
  if(x.action==='end')return planned?choose(mine?'planCall':'source','heard'):choose('hang','heard')
  if(x.action==='protect')return planned?choose(mine?'protectPlan':'protect','heard'):choose(s.n>=2?'where':'protect','heard')
  if(has(s,'verify'))return choose('next','source')
  if(x.action==='pause')return choose('wait','pause')
  if(x.reason)return tags.reason==='identity'?choose('scam','doubt'):choose('doubt','heard')
  if(x.care===2)return choose('afraid','heard')
  return choose('care','heard')
}

function feedback(previous,turn,scenario){
  const copy=scenarioText(scenario)
  const {tips}=copy
  const app=scenario.rejectApp.test(normalize(turn.text))
  const describe=key=>key==='protect'?(app?t('declineApp'):copy.protection):descriptions[key]
  const {x,state,score:b,tags,kind}=turn
  const positive=[]
  if(b.action)positive.push([x.action,b.action])
  if(b.care)positive.push([x.care===2?'validation':'support',b.care])
  if(b.reason)positive.push([tags.reason,b.reason])
  if(b.repair)positive.push(['repair',b.repair])
  const total=positive.reduce((sum,[,points])=>sum+points,0)
  let focus,why,skill
  if(b.harm){
    focus={unsafe:t("danger"),insult:t("hurt"),pressure:t("harsh")}[x.harm]
    why=(x.harm==='unsafe'?copy.unsafe:harms[x.harm])+t("noPoints")
    skill=x.harm==='unsafe'?'protect':x.action==='none'?'pause':x.action
  }else if(x.repeat){
    focus=t("repeat")
    why=t("repeatWhy")
  }else if(!b.delta){
    focus=t("needStep")
    why=kind==='meta'?t("meta"):
        has(previous,x.action)?t("already"):
        t("unclear")
  }else{
    focus=b.repair?t("repaired"):b.action?
      {protect:app?t('noApp'):copy.focus,end:t("clear"),verify:t("plan"),pause:t("pause")}[x.action]:
      b.care?t("support"):t("reason")
    why=t("contribution")+positive.map(([key,value])=>describe(key)+' (+'+value+')').join(', ')+'.'
    if(has(previous,x.action))why+=t("counted")
    if(total>b.cap)why+=t("cap")+b.cap+' п.п.'
  }
  if(b.delta!==b.proposal)why+=t("limit")
  const tip=tips[skill||(state.out==='won'?'complete':nextSkill(state))]
  // Honest mode: a ready phrase during the call only after a lost point, or as a lifeline
  // before the 3rd turn when the remaining turns need more than the starting average.
  const behind=state.n===2&&reach(state).average>(base.win-base.start)/base.turns
  const hint=state.out==='open'&&(b.delta<0||behind)?tips[nextSkill(state)]:null
  return {focus,why,tip,hint,strength:b.delta>0?describe(positive[0][0]):null}
}

// Rebuild only presentation fields after a language change, never the score.
export function localizedHistory(history,scenario=bank){
  return history.map((turn,i)=>({...turn,...feedback(i?history[i-1].state:start(),turn,scenario)}))
}

export function summarize(history,scenario=bank){
  const {tips}=scenarioText(scenario)
  const best=history.reduce((a,b)=>b.delta>(a?.delta??0)?b:a,null)
  const issue=['unsafe','insult','pressure'].map(k=>history.find(t=>t.x.harm===k)).find(Boolean)
    ||history.find(t=>t.x.repeat)||history.find(t=>!t.delta)
  const pivot=history.find(t=>t.score.repair)
    ||history.find(t=>t.score.before<base.emotion.calm&&t.trust>=base.emotion.calm)
    ||history.find(t=>t.score.action&&t.delta>0&&t.x.action!=='pause')
  const last=history.at(-1)
  const next=issue?.tip||(last?.state.out==='lost'?tips[nextSkill(last.state)]:
    history.some(t=>t.x.care)?t("nextCare"):
    t("nextFear"))
  return {best,issue,pivot,next}
}

// One instance per round. No timers, microphone or storage inside the game.
export function createRound(roundId,lines,scenario=bank){
  const captions=new Map(lines.map(([id,caption])=>[id,caption]))
  const history=[]
  let state=start(),pending=null,clarifications=0
  function read(){
    const [emotion,profile]=emotions[state.mood]
    return {roundId,history:structuredClone(history),trust:state.t,emotion:t(emotion),profile,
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
    if(pending)return 'BUSY'
    pending={roundId,turnId,requestId,text}
    return 'READY'
  }
  function finish(input,failed=false){
    if(!pending||Object.keys(pending).some(k=>pending[k]!==input[k]))return {status:'STALE'}
    const accepted=pending
    pending=null
    if(failed)return {status:'RETRY'}
    const labels=classify(accepted.text,history,state,scenario)
    if(labels.review){
      clarifications++
      const example=clarifications>1&&state.n>=2?t("example")+scenarioText(scenario).tips[nextSkill(state)]+'»':''
      return {status:'REVIEW',message:labels.review+example}
    }
    const outcome=step(state,labels.x)
    const turn={...accepted,...labels,...outcome,trust:outcome.state.t,delta:outcome.score.delta}
    turn.lineId=reaction(state,history,turn)
    turn.reply=captions.get(turn.lineId)
    if(!turn.reply)return {status:'RETRY'}
    Object.assign(turn,feedback(state,turn,scenario))
    // Nothing visible is changed until all fields (including caption) are ready.
    history.push(turn)
    state=turn.state
    clarifications=0
    return {status:'COMMITTED',game:read()}
  }
  return {begin,finish,read}
}
