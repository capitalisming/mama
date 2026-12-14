const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
const read=name=>fs.readFileSync(path.join(__dirname,'..',name),'utf8')
const {createRound}=require('../game/round.mjs')
const ctx=vm.createContext({EventTarget,CustomEvent,AbortController,performance,setTimeout,clearTimeout,
  cancelAnimationFrame(){},window:{},document:{},URL})
vm.runInContext(['lines','stt','playback','engine'].map(file=>read('voice/'+file+'.js')).join('\n')+
  '\nObject.assign(globalThis,{VoiceEngine,measure,statistics,LocalRussian,BrowserRussian,bankLines})',ctx)
function setup() {
  const a=new ctx.VoiceEngine()
  const out=[],errors=[],packets=[]
  let callbacks
  a.player.ctx={sampleRate:16000,state:'running',close:async()=>{}}
  a.node={port:{postMessage(){}},disconnect(){}}
  a.state('ready')
  a.local.open=(rate,events)=>{
    callbacks=events
    return {write:s=>packets.push(s),stop(){},close(){}}
  }
  a.addEventListener('transcript:final',e=>out.push(e.detail))
  a.addEventListener('voice:error',e=>errors.push(e.detail.code))
  function input(level=.1) {
    const id=a.active.id
    for(let seq=0;seq<10;seq++)a.frame({id,seq,samples:new Float32Array(640).fill(level)})
    a.row.capture_started-=400
    a.stop()
    a.frame({id,seq:10,end:true})
  }
  return {a,out,errors,packets,input,events:()=>callbacks}
}
test('100 PTT attempts, duplicate start, end, cancellation and stale events',()=>{
 const {a,out,events,input,packets}=setup()
 for(let n=0;n<100;n++){
   assert.ok(a.start(n))
   assert.ok(!a.start(n))
   const cb=events()
   cb.partial('черновик')
   if(n%2===0){input();a.stop();cb.final('мама я рядом',.97);a.state('ready')}
   else a.cancel()
   cb.final('поздно')
 }
 assert.equal(out.length,50)
 assert.equal(packets.length,500)
 assert.equal(new Set(out.map(t=>t.requestId)).size,50)
 assert.ok(out.every(t=>t.text==='мама я рядом'&&t.isFinal))
 assert.ok(!JSON.stringify(a.rows).includes('мама'))
})
test('short, empty, silence, corrupt, missing frame, quiet and clipping',()=>{
 const {a,errors,out,events,input}=setup()
 a.start(1);a.stop()
 a.start(1);a.row.capture_started-=500;a.stop();a.frame({id:a.active.id,end:true,seq:0})
 a.start(1);input(0)
 a.start(1);a.frame({id:a.active.id,seq:0,samples:[NaN]})
 a.start(1);a.frame({id:a.active.id,seq:4,samples:[1]})
 a.start(1);input(.001)
 a.start(1);input(1);events().final('проверка громкой фразы',.52)
 assert.deepEqual(errors,['RECORDING_TOO_SHORT','AUDIO_CAPTURE_FAILED','NO_SPEECH_DETECTED',
  'AUDIO_CAPTURE_FAILED','STREAM_INTERRUPTED','NO_SPEECH_DETECTED'])
 assert.equal(out.length,1)
 assert.ok(out[0].warnings.includes('clipping')&&out[0].warnings.includes('lowConfidence'))
 assert.equal(ctx.measure([.5,-.5]).rms,.5)
})
test('release before browser STT starts, timeout, restart during finalization',()=>{
 const {a,errors,out,events,input}=setup()
 ctx.window.SpeechRecognition=class{start(){} abort(){}}
 a.provider='browser';a.start(1);a.stop()
 a.provider='vosk';a.start(1);input();events().error('STT_TIMEOUT')
 a.start(1);input();const old=events();a.reset();old.final('мама я рядом')
 assert.deepEqual(errors,['RECORDING_TOO_SHORT','STT_TIMEOUT'])
 assert.equal(out.length,0)
 assert.equal(a.phase,'idle')
})
test('Web Speech accepts final segments only and rejects premature onend',()=>{
 let rec,finals=[],errors=[]
 ctx.window.SpeechRecognition=class{constructor(){rec=this}start(){}stop(){}abort(){}}
 const opts={ready(){},error:c=>errors.push(c),partial(){},final:t=>finals.push(t)}
 let api=new ctx.BrowserRussian().open(opts)
 rec.onend();api.close()
 api=new ctx.BrowserRussian().open(opts)
 rec.onresult({results:[Object.assign([{transcript:'мама'}],{isFinal:true}),[{transcript:'лишнее'}]]})
 api.stop();rec.onend();api.close()
 assert.deepEqual(finals,['мама'])
 assert.deepEqual(errors,['STREAM_INTERRUPTED'])
})
test('Vosk pauses before release do not finish a turn',()=>{
 const stt=new ctx.LocalRussian(),listeners={},out=[]
 stt.model={KaldiRecognizer:class{on(k,f){listeners[k]=f}setWords(){}acceptWaveformFloat(){}retrieveFinalResult(){}remove(){}}}
 const r=stt.open(48000,{partial(){},error:assert.fail,final:text=>out.push(text)})
 r.write([]);r.write([]);r.stop()
 listeners.result({result:{text:'мама'}})
 listeners.partialresult({result:{partial:'я'}})
 assert.equal(out.length,0)
 listeners.result({result:{text:'я рядом'}})
 r.close()
 listeners.result({result:{text:'дубликат'}})
 assert.deepEqual(out,['мама я рядом'])
})
test('20 four-turn rounds including fourth-turn victory, loss, and matching clips',()=>{
 const play=lines=>{
   const round=createRound(1,ctx.bankLines)
   for(const [i,text] of lines.entries()){
     const input={roundId:1,turnId:i+1,requestId:i+1,text,confirmed:true}
     assert.equal(round.begin(input),'READY')
     const {game,status}=round.finish(input)
     assert.equal(status,'COMMITTED')
     assert.ok(ctx.bankLines.some(row=>row[1]===game.history.at(-1).reply))
   }
   assert.equal(round.begin({roundId:1,turnId:lines.length+1,requestId:99,text:'вместе',confirmed:true}),'CLOSED')
   return round.read()
 }
 for(let n=0;n<20;n++){
   const s=play(n%2?['я рядом','подожди','не называй код','сами позвоним в банк, это мошенники']:['алло','мама','что','ладно'])
   assert.equal(s.history.length,4)
   assert.equal(s.result,n%2?'win':'loss')
   assert.equal(s.trust,n%2?80:30)
 }
 assert.equal(play(['я рядом, не говори код, он только для тебя','я с тобой, положи трубку, это мошенники']).result,'win')
 for(const [id] of ctx.bankLines)assert.ok(fs.statSync(path.join(__dirname,'../voice/media/'+id+'.mp3')).size>10000)
})
test('AudioWorklet drains tail in sequence, caps duration, discards cancelled frame',()=>{
 let Worklet
 const out=[]
 const scope={sampleRate:1000,AudioWorkletProcessor:class{port={postMessage:m=>out.push(m)}},
   registerProcessor:(k,v)=>Worklet=v}
 vm.runInNewContext(read('voice/capture.js'),scope)
 const w=new Worklet()
 const op=op=>w.port.onmessage({data:{op,id:1}})
 op('start');w.process([[new Float32Array(45)]]);op('stop')
 assert.deepEqual(out.map(m=>m.samples?.length||'end'),[40,5,'end'])
 op('start');w.process([[new Float32Array(20)]]);op('cancel')
 assert.equal(out.length,3)
 op('start');w.process([[new Float32Array(26000)]])
 assert.equal(out.at(-1).seq,625)
 assert.ok(out.at(-1).end)
})
test('percentiles use paired marks, exclude incomplete turns',()=>{
 const s=ctx.statistics([{ptt_released:1,playback_started:3},{ptt_released:2,playback_started:55},{}])
 assert.equal(s.e2e.p50,2);assert.equal(s.e2e.p95,53);assert.equal(s.e2e.n,2)
})
