import base from './balance.json' with {type:'json'}
export {base}
for(const value of Object.values(base))if(typeof value==='object')Object.freeze(value)
Object.freeze(base)
export const actions=Object.freeze(['none','pause','protect','end','verify'])
export const bitOf=action=>[0,1,2,4,8][actions.indexOf(action)]
const moods=['PANICKED','ANXIOUS','DOUBTFUL','LISTENING','CALMING','TRUSTING']
export function check(c){
  const same=(a,b)=>Object.keys(a).sort().join()===Object.keys(b).sort().join()
  if(!same(c,base)||!same(c.harm,base.harm)||!same(c.emotion,base.emotion)||
    c.min!==0||c.max!==100||c.start!==30||c.win!==80||c.turns!==4||c.rounding!=='floor'||
    !Number.isInteger(c.near)||c.near<=c.start||c.near>=c.win||
    !c.version||typeof c.version!=='string'||c.care.length!==3||c.care[0]!==0||
    ![...c.care,c.cap,c.action,c.reason,c.repair,c.pause,c.supportCap,...Object.values(c.emotion)].every(x=>Number.isInteger(x)&&x>=0&&x<=100)||
    c.care[1]>c.care[2]||c.repeat<0||c.repeat>1||!Number.isFinite(c.repeat)||
    ![...Object.values(c.harm),c.shout].every(x=>Number.isInteger(x)&&x>=-100&&x<=0)||
    c.supportCap*4>=50||c.cap<c.supportCap||
    // Even a two-action turn must not win the round on its own.
    c.start+c.cap+c.action>=c.win||
    c.care[2]+c.reason< c.supportCap||c.action+c.care[2]+c.reason<c.cap||
    !(c.emotion.doubt<c.emotion.listen&&c.emotion.listen<c.emotion.calm&&c.emotion.calm<c.emotion.trust&&c.emotion.trust<c.win&&c.emotion.rise>=1))
    throw Error('CONFIG')
  return c
}
export const start=(c=base)=>({t:c.start,n:0,mask:0,conflict:false,mood:'PANICKED',out:'open'})
// After the last turn mama still hangs up "on the edge" when trust is at least `near` and the
// player has already asked her to hang up (end) and to keep the code or money (protect).
export const outcome=(t,n,c=base,mask=0)=>t>=c.win?'won':n>=c.turns?(t>=c.near&&(mask&6)===6?'won':'lost'):'open'
// also: a second new action named in the same utterance («положи трубку и не говори код»).
export const move=(action='none',care=0,reason=false,harm='none',repair=false,repeat=false,shout=false,also='none')=>
  ({action,care,reason,harm,repair,repeat,shout,also})
export function validate(x){
  if(!x||Object.keys(x).sort().join()!==Object.keys(move()).sort().join()||
    !actions.includes(x.action)||!actions.includes(x.also)||![0,1,2].includes(x.care)||
    !['none','pressure','insult','unsafe'].includes(x.harm)||
    ![x.reason,x.repair,x.repeat,x.shout].every(v=>typeof v==='boolean'))throw Error('SCHEMA')
  return x
}
function emotion(s,t,x,d,out,c){
  if(out==='won')return 'RELIEVED'
  if(out==='lost'||x.harm==='unsafe')return 'ANXIOUS'
  if(x.harm==='insult')return 'OFFENDED'
  if(x.harm==='pressure')return 'DEFENSIVE'
  if(s.conflict)return x.repair&&d>0?'LISTENING':'DEFENSIVE'
  if(d===0)return s.t<c.emotion.listen&&moods.indexOf(s.mood)<3?'CONFUSED':s.mood
  const {doubt,listen,calm,trust,rise}=c.emotion
  const goal=t<trust?(t<calm?(t<listen?(t<doubt?1:2):3):4):5
  const rank=moods.indexOf(s.mood)
  return moods[Math.max(rank,Math.min(goal,Math.max(0,rank)+rise))]
}
// x is the compact projection of an adjudicated utterance, not raw LLM output.
export function step(s,x,c=base){
  if(s.out!=='open')throw Error('CLOSED')
  validate(x)
  const bit=bitOf(x.action)
  const harm=c.harm[x.harm]??0, clean=x.harm==='none'
  const fresh=clean&&!x.repeat&&!!bit&&!(s.mask&bit)
  const bit2=bitOf(x.also),fresh2=fresh&&!!bit2&&bit2!==bit&&!(s.mask&bit2)
  const mask=(fresh?s.mask|bit:s.mask)|(fresh2?bit2:0)
  const repair=clean&&s.conflict&&x.repair&&!x.repeat?c.repair:0
  const worth=b=>b>1?c.action:b?c.pause:0
  const first=fresh||x.repeat?worth(bit):0,second=fresh2?worth(bit2):0,a=first+second
  const cap=(fresh&&bit>1?c.cap:c.supportCap)+(fresh2?worth(bit2):0)
  const acoustic=x.shout?c.shout:0
  const raw=a+c.care[x.care]+(x.reason?c.reason:0)+repair
  const proposal=clean?Math.max(0,Math.min(cap,Math.floor(raw*(x.repeat?c.repeat:1))+acoustic)):harm
  const t=Math.max(c.min,Math.min(c.max,s.t+proposal)),delta=t-s.t,n=s.n+1
  const out=outcome(t,n,c,mask),mood=emotion(s,t,x,delta,out,c)
  const conflict=out==='open'&&(clean?s.conflict&&!repair:x.harm!=='unsafe'||s.conflict)
  return {state:{t,n,mask,conflict,mood,out},score:{before:s.t,after:t,delta,proposal,opponent:100-t,
    care:c.care[x.care],action:first,also:second,reason:x.reason?c.reason:0,repair,acoustic,harm,cap,factor:x.repeat?c.repeat:1}}
}
export function reach(s,c=base){
  const left=s.out==='open'?c.turns-s.n:0
  // A turn can score a second fresh action: another primary one (+action) or, once, the pause (+pause).
  // Pairing primaries only helps when they outnumber the turns; the pause only adds on a turn that
  // already has a primary action and no partner.
  const fresh=[2,4,8].filter(b=>!(s.mask&b)).length
  const big=Math.min(left,fresh),pairs=Math.min(fresh-big,big)
  const pause=!(s.mask&1)&&big>pairs?c.pause:0
  // The best plan uses every fresh action, so end and protect fit whenever a turn is left:
  // the near rule (trust >= near after the last turn) is the lower bar, and it decides.
  const minTrust=Math.max(0,c.near-big*c.cap-pairs*c.action-pause-(left-big)*c.supportCap)
  return {left,minTrust,possible:left>0&&s.t>=minTrust,average:left?Math.max(0,c.win-s.t)/left:null}
}
