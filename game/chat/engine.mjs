// Text-chat trainer: a branching messenger conversation with a scammer.
// Pure functions over plain data, so the browser and Node tests share one rule set.
// Each step shows incoming messages and offers replies or actions. A "fatal" choice
// (sending a code, opening an .apk, entering card data, transferring money) ends the
// round at once. Reaching "win" ends it safely. The player may also mark suspicious
// fragments, written in message text as [[flagId|visible words]].

export const kinds=Object.freeze(['safe','risky','fatal'])
export const WIN='win'
const FLAG=/\[\[([a-z][\w-]*)\|([^\]]+)\]\]/g

// Split a localized string into plain and flagged parts for rendering.
export function parse(text){
  const parts=[]
  let last=0
  for(const m of text.matchAll(FLAG)){
    if(m.index>last)parts.push({text:text.slice(last,m.index)})
    parts.push({text:m[2],flag:m[1]})
    last=m.index+m[0].length
  }
  if(last<text.length)parts.push({text:text.slice(last)})
  return parts
}
export const plain=text=>text.replace(FLAG,'$2')
export const flagsIn=text=>[...text.matchAll(FLAG)].map(m=>m[1])
// Flags of one message: inline markup in the Russian text, plus a flagged attachment.
export const messageFlags=m=>[...new Set([...(m.text?flagsIn(m.text.ru):[]),...(m.file?.flag?[m.file.flag]:[])])]

export function start(scenario){
  const first=scenario.steps[scenario.start]
  return {step:scenario.start,shown:[...first.messages],found:[],choices:[],out:'open'}
}

export function current(scenario,state){
  return state.out==='open'?scenario.steps[state.step]:null
}

export function choose(scenario,state,optionId){
  if(state.out!=='open')throw Error('CLOSED')
  const step=scenario.steps[state.step]
  const option=step.options.find(o=>o.id===optionId)
  if(!option)throw Error('OPTION')
  const own={from:option.as==='do'?'action':'me',text:option.text}
  const shown=[...state.shown,own,...(option.reply||[])]
  const choices=[...state.choices,{step:state.step,option:option.id,kind:option.kind}]
  if(option.kind==='fatal')return {...state,shown,choices,out:'lost'}
  if(option.next===WIN)return {...state,shown,choices,out:'won'}
  const next=scenario.steps[option.next]
  return {...state,step:option.next,shown:[...shown,...next.messages],choices}
}

// Flags the player could have seen so far.
export const visibleFlags=state=>[...new Set(state.shown.flatMap(messageFlags))]

export function mark(state,flag){
  if(state.found.includes(flag)||!visibleFlags(state).includes(flag))return {state,ok:false}
  return {state:{...state,found:[...state.found,flag]},ok:true}
}

export function summary(scenario,state){
  const seen=visibleFlags(state)
  const found=seen.filter(f=>state.found.includes(f))
  const risky=state.choices.filter(c=>c.kind==='risky').length
  const fatal=state.choices.find(c=>c.kind==='fatal')
  const grade=state.out==='lost'?'lost':state.out!=='won'?'open':
    !risky&&found.length===seen.length?'perfect':!risky?'safe':'shaky'
  return {out:state.out,seen,found,missed:seen.filter(f=>!found.includes(f)),risky,fatal,grade}
}

// Option details for the review screen, in the order the player chose them.
export function decisions(scenario,state){
  return state.choices.map(c=>({...c,option:scenario.steps[c.step].options.find(o=>o.id===c.option)}))
}

const previousKey='mama-chat-last'
export function pick(list,previousId){
  const choices=list.filter(s=>s.id!==previousId)
  return choices[Math.floor(Math.random()*choices.length)]||list[0]
}
export {previousKey}
