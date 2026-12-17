import fs from 'node:fs'
import assert from 'node:assert/strict'
import {base,check,actions,move,step,start,reach} from '../game/engine.mjs'
import {moves,paths,play} from './fixtures.mjs'
import players from './players.json' with {type:'json'}
const [file='-',ns='10000',ss='300000',seq]=process.argv.slice(2)
const c=check(file==='-'?base:JSON.parse(fs.readFileSync(file,'utf8')))
const N=Number(ns),seed=Number(ss)
if(!(Number.isSafeInteger(N)&&N>0&&Number.isSafeInteger(seed)))throw Error('N/seed')
if(seq){console.log(JSON.stringify(play(seq.split(','),c),null,2));process.exit()}
const keys=Object.keys(players)
const weights=Object.values(players).map(row=>{
 const bag=Object.entries(row).flatMap(([k,n])=>Array(n).fill(k))
 assert.equal(bag.length,100)
 return bag
})
const f=x=>x==null?'—':Number(x.toFixed(3))
const pct=(a,b)=>b?f(100*a/b):null
function random(i){
 let x=(seed+Math.imul(i+1,0x9e3779b9))>>>0
 return ()=>((x=(Math.imul(x,1664525)+1013904223)>>>0)/4294967296)
}
function run(i,c,onlyRate=false){
 const random01=random(i),hist=Array(101).fill(0),byTurn=[0,0,0,0]
 let wins=0,sum=0,squares=0,turns=0,mistakes=0,recovered=0,dead=0
 for(let j=0;j<N;j++){
  let s=start(c),bad=false,trap=false
  const seen=new Set()
  for(let n=0;n<4;n++){
   const [r,u,v]=[random01(),random01(),random01()] // also draw after early exit
   if(s.out!=='open')continue
   let k=weights[i][Math.floor(100*r)]
   if(i===6&&n>0&&u<.8){
    k=s.conflict?'repair':!(s.mask&2)?'guard':!(s.mask&4)?'clearEnd':'clearPlan'
   }
   const x={...moves[k],repeat:seen.has(k)&&!(k==='repair'&&s.conflict),shout:v<(i===0?.8:i===1?.4:.1)}
   seen.add(k)
   bad ||= x.harm!=='none'
   s=step(s,x,c).state
   if(!onlyRate&&s.out==='open'&&!reach(s,c).possible)trap=true
  }
  if(bad)mistakes++
  if(trap)dead++
  if(s.out==='won'){wins++;byTurn[s.n-1]++;turns+=s.n;if(bad)recovered++}
  hist[s.t]++;sum+=s.t;squares+=s.t*s.t
 }
 const medianAt=k=>hist.findIndex(v=>(k-=v)<0)
 return {win:pct(wins,N),loss:pct(N-wins,N),mean:f(sum/N),median:(medianAt((N-1)>>1)+medianAt(N>>1))/2,
  variance:f(squares/N-(sum/N)**2),turns:wins?f(turns/wins):null,byTurn:byTurn.map(v=>pct(v,N)),
  recovery:pct(recovered,mistakes),mistakes,recovered,dead:pct(dead,N),hist}
}
function exhaustive(){
 // Exact expansion over the normalized input alphabet. Same projected state => same successors.
 const alphabet=['pressure','insult','unsafe'].map(h=>move('none',0,false,h))
 for(const a of actions)for(const w of [0,1,2])for(const r of [true,false])
  for(const repair of [true,false])alphabet.push(move(a,w,r,'none',repair))
 // A turn may also name a second action (x.also), the pause included.
 const named=actions.filter(a=>a!=='none')
 for(const a of named)for(const also of named)if(a!==also)for(const w of [0,1,2])for(const r of [true,false])
  for(const repair of [true,false])alphabet.push(move(a,w,r,'none',repair,false,false,also))
 const key=s=>[s.t,s.mask,+s.conflict,s.mood].join('/')
 let frontier=new Map([['start',start(c)]]),edges=0
 const levels=[]
 for(let n=1;n<=4;n++){
  const next=new Map(),counts={open:0,won:0,lost:0,dead:0},all=new Set(),dead=new Set(),won=new Set(),lost=new Set()
  for(const s of frontier.values()){
   if(s.out!=='open')continue
   let can=false
   for(const x of alphabet){
    const {state:q,score:b}=step(s,x,c)
    edges++
    assert(q.t>=0&&q.t<=100&&b.delta===q.t-s.t&&q.t+b.opponent===100&&q.n===n)
    assert.equal(q.out,q.t>=80?'won':n===4?(q.t>=c.near&&(q.mask&6)===6?'won':'lost'):'open')
    // A finished round has nothing left to reach: a won child itself proves the parent can win.
    if(q.out==='won'||reach(q,c).possible)can=true
    next.set(key(q),q)
   }
   assert.equal(reach(s,c).possible,can)
  }
  for(const q of next.values()){
   counts[q.out]++
   all.add(q.t)
   if(q.out==='open'&&!reach(q,c).possible){counts.dead++;dead.add(q.t)}
   if(q.out==='won')won.add(q.t)
   if(q.out==='lost')lost.add(q.t)
  }
  const sort=a=>Array.from(a).sort((a,b)=>a-b)
  levels.push({n,...counts,reachable:pct(counts.open-counts.dead,counts.open),all:sort(all),deadTrust:sort(dead),wins:sort(won),losses:sort(lost)})
  frontier=next
 }
 return {alphabet:alphabet.length,edges,levels}
}
const results=keys.map((k,i)=>run(i,c))
const changes=[
 ['care.2',-1],['care.2',1],['action',-1],['action',1],['cap',-1],['cap',1],
 ['harm.pressure',-1],['harm.pressure',1],['shout',-1],['shout',-2],['repeat',.1],['repeat',.25],['repair',-1],['repair',1]
]
function sensitivity([path,d]){
 const v=structuredClone(c)
 let target=v,parts=path.split('.'),key=parts.pop()
 for(const part of parts)target=target[part]
 target[key]+=d
 try{check(v)}catch{return {path,d,skipped:true}}
 const delta=keys.map((k,i)=>f(run(i,v,true).win-results[i].win))
 return {path,d,value:target[key],delta,mean:f(delta.reduce((a,b)=>a+b,0)/keys.length)}
}
const stats=exhaustive(),senses=changes.map(sensitivity)
const sweep=[]
for(let w=14;w<=20;w++){
 const config=check({...c,action:w})
 sweep.push({w,rates:keys.map((k,i)=>run(i,config,true).win)})
}
for(let j=1;j<sweep.length-1;j++){
 const row=sweep[j]
 const distance=[-1,1].flatMap(d=>row.rates.map((r,i)=>Math.abs(sweep[j+d].rates[i]-r)))
 row.worst=f(Math.max(...distance))
 row.avg=f(distance.reduce((a,b)=>a+b,0)/distance.length)
}
const controls=['blank','guard','press','fear','order','meta'].map(k=>[k,play(Array(4).fill(k),c).map(t=>t.state.t)])
const data={c,N,seed,keys,results,stats,senses,controls,sweep}
fs.writeFileSync('report.json',JSON.stringify(data,null,2)+'\n')
let md='# Математический протокол · '+c.version+'\n\n'+N+' раундов на профиль, seed '+seed+'. Синтетические входы. Проценты в пределах строки. Вариация отражает гипотезы о частоте действий.\n'
function table(title,header,rows){
 md+='\n## '+title+'\n\n| '+header.join(' | ')+' |\n|'+header.map(()=>'---').join('|')+'|\n'
 for(const row of rows)md+='| '+row.map(x=>x??'—').join(' | ')+' |\n'
}
table('Монте-Карло',['Профиль','W %','L %','Среднее','Медиана','Дисперсия','Ходов до W','W на 1/2/3/4 %','После ошибки W/N','Возврат %','Тупик %'],results.map((r,i)=>[keys[i],r.win,r.loss,r.mean,r.median,r.variance,r.turns,r.byTurn.join('/'),r.recovered+'/'+r.mistakes,r.recovery,r.dead]))
table('Траектории',['Архетип','Старт','Ход 1','Ход 2','Ход 3','Ход 4','Итог','Причина результата и входы'],paths.flatMap((p,i)=>p.map(path=>{
 const a=play(path.split(' '),c),s=a.at(-1).state
 const flags=a.map(({k,score:b})=>k+' ('+(b.delta>0?'+':'')+b.delta+')')
 return [keys[i],c.start,...Array.from({length:4},(_,j)=>a[j]?.state.t),s.out==='won'?'Победа':'Поражение',flags.join(' → ')]
})))
table('Контроли',['Повтор ×4','Доверие','Успех, %'],controls.map(([k,a])=>[k,a.join(' → '),a.at(-1)>=c.win?100:0]))
table('Полный обход',['Ход','Мин…макс','Разных T из 101','Открыты','Без шанса','С шансом, % открытых','Состояния W','Состояния L'],stats.levels.map(l=>[l.n,l.all[0]+'…'+l.all.at(-1),l.all.length,l.open,l.dead,l.reachable,l.won,l.lost]))
md+='\nАлфавит '+stats.alphabet+' входов, проверено '+stats.edges+' рёбер. Все значения доверия по слоям, включая тупики и оба исхода, в [report.json](report.json) → stats.levels. Доля состояний не взвешена частотой посещения.\n'
table('Чувствительность · сдвиг побед в п.п.',['Поле','Сдвиг','Значение','Среднее',...keys],senses.filter(s=>!s.skipped).map(s=>[s.path,s.d,s.value,s.mean,...s.delta]))
const skipped=senses.filter(s=>s.skipped)
md+=skipped.length?'\nПропущены недопустимые варианты — '+skipped.map(s=>s.path+' '+s.d).join(', ')+'.\n':'\nВсе варианты чувствительности прошли проверку конфигурации.\n'
table('Устойчивость к сдвигу веса действия на ±1',['Вес','Макс. сдвиг, п.п.','Средний модуль, п.п.',...keys],sweep.map(r=>[r.w,r.worst,r.avg,...r.rates]))
fs.writeFileSync('BALANCE.md',md)
console.log(md)
