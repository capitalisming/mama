import {move as m,step,start,base} from '../game/engine.mjs'
export const moves={
 blank:m(), meta:m(), list:m(), unsafe:m('none',2,true,'unsafe'),
 insult:m('end',1,false,'insult'), press:m('end',0,false,'pressure'),
 warm:m('none',1), fear:m('none',2), why:m('none',0,true),
 repair:m('none',2,false,'none',true), together:m('pause',1), pause:m('pause'),
 protect:m('protect'), order:m('end'), endWhy:m('end',0,true), verifyWhy:m('verify',0,true),
 guard:m('protect',2,true), softEnd:m('end',1), clearEnd:m('end',1,true),
 plan:m('verify',1), clearPlan:m('verify',1,true), guardWhy:m('protect',0,true)
}
export const paths=[
 ['press insult unsafe press','unsafe press pause protect'],
 ['order order order order','order pause protect endWhy'],
 ['protect endWhy verifyWhy','why pause order verifyWhy'],
 ['fear warm together fear','fear together softEnd plan'],
 ['blank warm pause order','warm pause protect verifyWhy'],
 ['guard clearEnd','together softEnd clearPlan'],
 ['press repair guardWhy clearPlan','insult repair guard clearEnd'],
 ['list meta unsafe plan','blank blank clearEnd clearPlan'],
 ['blank blank blank blank','blank warm blank blank'],
 ['meta list meta list','list list list list']
]
export function play(list,c=base){
 let s=start(c)
 const seen=new Set(),trace=[]
 for(const k of list){
  if(s.out!=='open')break
  if(!Object.hasOwn(moves,k))throw Error('Unknown move '+k)
  const x={...moves[k],repeat:seen.has(k)}
  seen.add(k)
  const r=step(s,x,c)
  s=r.state
  trace.push({k,...r})
 }
 return trace
}
