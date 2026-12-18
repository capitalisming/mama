const messages = {
  MICROPHONE_PERMISSION_DENIED:'Разреши доступ к микрофону в настройках браузера.',
  MICROPHONE_UNSUPPORTED:'Микрофон недоступен. Ответь текстом или смени браузер.',
  MICROPHONE_NOT_FOUND:'Подключи микрофон и попробуй снова.',
  MICROPHONE_BUSY:'Микрофон занят. Закрой другие приложения для звонков.',
  MICROPHONE_DISCONNECTED:'Микрофон отключился. Подключи его снова.',
  AUDIO_CONTEXT_SUSPENDED:'Нажми ещё раз, чтобы включить звук.',
  AUDIO_CONTEXT_FAILED:'Звук недоступен. Можно продолжить текстом.',
  UNSUPPORTED_AUDIO_FORMAT:'Для голоса нужен современный браузер и HTTPS или localhost.',
  RECORDING_TOO_SHORT:'Слишком коротко. Попробуй ещё раз.',
  NO_SPEECH_DETECTED:'Не слышно голоса. Проверь микрофон.',
  AUDIO_CAPTURE_FAILED:'Нет аудиоданных. Проверь микрофон.',
  STT_TIMEOUT:'Распознавание задержалось. Повтори или напиши.',
  STT_UNAVAILABLE:'Не удалось запустить распознавание. Повтори или напиши.',
  STT_INVALID_RESPONSE:'Не расслышали тебя. Повтори или напиши.',
  PLAYBACK_FAILED:'Озвучка недоступна. Читай субтитры.',
  STREAM_INTERRUPTED:'Запись прервалась. Повтори реплику.',
  NETWORK_OFFLINE:'Нет связи с распознаванием. Выбери локальный режим или текст.',
  OPERATION_CANCELLED:'Запись отменена. Ход сохранён.'
}
const voiceMessage = code => messages[code] || messages.PLAYBACK_FAILED
const nowMs = () => performance.now()
function measure(samples) {
  let sum = 0, peak = 0
  for (const s of samples) {
    sum += s*s
    peak = Math.max(peak,Math.abs(s))
  }
  const rms = Math.sqrt(sum / samples.length)
  return {rms,peak,clipped:peak>=.995,speech:rms>=.006}
}
function statistics(rows) {
  const stats = {}
  for (const [name,from,to] of [
    ['capture','ptt_pressed','first_audio_frame'],['stt','ptt_released','stt_final'],
    ['evaluation','ai_request_started','evaluation_confirmed'],['lookup','tts_request_started','clip_ready'],
    ['playback','clip_ready','playback_started'],['e2e','ptt_released','playback_started'],
    ['recovery','failed','recovered']
  ]) {
    const a = rows.map(r=>r[to]-r[from]).filter(Number.isFinite).sort((x,y)=>x-y)
    const q = p=>Math.round(a[Math.ceil(p*a.length)-1]*10)/10
    if (a.length) stats[name] = {n:a.length,p50:q(.5),p90:q(.9),p95:q(.95),max:q(1)}
  }
  const n = rows.length
  stats.attempts = n
  stats.errors = rows.filter(r=>r.failed!=null).length
  stats.errorRate = n ? stats.errors/n : null
  stats.retryRate = n ? rows.filter(r=>r.retry).length/n : null
  return stats
}

class VoiceEngine extends EventTarget {
  constructor() {
    super()
    this.rows = []
    this.provider = 'vosk'
    this.local = new LocalRussian()
    this.player = new Speaker((type,data)=>this.emit(type,data))
    this.serial = 0
    this.micVersion = 0
    this.reset()
  }
  emit(type,data={}) {
    const {sessionId,turnId,requestId} = this.row || this
    this.dispatchEvent(new CustomEvent(type,{detail:{sessionId,turnId,requestId,...data}}))
  }
  state(value) {
    this.phase = value
    this.emit('state',{value})
  }
  mark(key) { if (this.row) this.row[key] ??= nowMs() }
  reset() {
    this.generation = (this.generation||0)+1
    this.dropMic()
    this.player.dispose()
    this.local.dispose()
    this.workletCtx=this.worklet=null
    this.row = null
    this.sessionId = ++this.serial
    this.state('idle')
  }
  dropMic(keepModel=false) {
    this.cancel()
    if (!keepModel) this.local.cancelLoad?.()
    this.micVersion++
    this.node?.disconnect()
    if (this.node) {
      this.node.port.onmessage = this.node.onprocessorerror = null
      this.node.port.close?.()
    }
    this.input?.disconnect()
    this.stream?.getTracks().forEach(t=>{t.onended=null;t.stop()})
    this.stream = this.input = this.node = null
    this.state('idle')
  }
  async prepare(provider='vosk',deviceId='') {
    this.dropMic(true) // keep a model download that the choice screen already started
    const version = this.micVersion, at = nowMs()
    this.provider = provider
    this.state('initializing')
    const media = navigator.mediaDevices
    if (!window.isSecureContext || !media?.getUserMedia) {
      this.state('idle')
      throw Error('UNSUPPORTED_AUDIO_FORMAT')
    }
    let ctx
    try { ctx = this.player.warm() } catch { this.state('idle');throw Error('AUDIO_CONTEXT_FAILED') }
    if (!ctx.audioWorklet) { this.state('idle');throw Error('UNSUPPORTED_AUDIO_FORMAT') }
    const supported = media.getSupportedConstraints?.() || {}
    const wants = {echoCancellation:true,noiseSuppression:true,autoGainControl:true,
      channelCount:1, latency:.02}
    const audio = {}
    for (const [k,v] of Object.entries(wants)) if (supported[k]) audio[k]={ideal:v}
    if (deviceId && supported.deviceId) audio.deviceId={exact:deviceId}
    const ask = async () => {
      let stream
      try { stream = await media.getUserMedia({audio}) }
      catch (e) {
        if (version!==this.micVersion || deviceId || !['OverconstrainedError','TypeError'].includes(e.name)) throw e
        stream = await media.getUserMedia({audio:true})
      }
      if (version!==this.micVersion) {
        stream.getTracks().forEach(t=>t.stop())
        throw Error('OPERATION_CANCELLED')
      }
      this.initMs = nowMs()-at
      this.stream = stream
      const track = stream.getAudioTracks()[0]
      if (!track || track.readyState !== 'live') throw Error('MICROPHONE_NOT_FOUND')
      track.onended = () => {
        if (this.stream!==stream) return
        this.fail('MICROPHONE_DISCONNECTED')
        this.dropMic()
        this.emit('microphone:disconnected')
      }
    }
    this.emit('microphone:requesting')
    let timer
    try {
      const timeout = new Promise((_,reject)=>timer=setTimeout(()=>reject(Error('MICROPHONE_BUSY')),20000))
      if (this.workletCtx!==ctx) {
        this.workletCtx=ctx
        this.worklet=ctx.audioWorklet.addModule('./voice/capture.js')
      }
      await Promise.all([Promise.race([ask(),timeout]),this.worklet,
        provider==='vosk' ? this.local.load() : BrowserRussian.api ? null : Promise.reject(Error('STT_UNAVAILABLE'))])
      if (version!==this.micVersion) throw Error('OPERATION_CANCELLED')
      if (ctx.state!=='running') throw Error('AUDIO_CONTEXT_SUSPENDED')
      this.node = new AudioWorkletNode(ctx,'push-to-talk',{channelCount:1,channelCountMode:'explicit'})
      this.node.port.onmessage = e=>this.frame(e.data)
      this.node.onprocessorerror = ()=>{
        if(version!==this.micVersion)return
        this.fail('AUDIO_CAPTURE_FAILED')
        this.dropMic()
        this.emit('microphone:disconnected')
      }
      this.input = ctx.createMediaStreamSource(this.stream)
      this.input.connect(this.node).connect(ctx.destination) // Worklet writes silence only.
      this.state('ready')
      this.emit('microphone:ready')
    } catch (e) {
      if (version!==this.micVersion) throw Error('OPERATION_CANCELLED')
      this.dropMic()
      const code = ({NotSupportedError:'MICROPHONE_UNSUPPORTED',NotAllowedError:'MICROPHONE_PERMISSION_DENIED',NotFoundError:'MICROPHONE_NOT_FOUND',
        NotReadableError:'MICROPHONE_BUSY',OverconstrainedError:'MICROPHONE_NOT_FOUND'})[e.name]
      if (code==='MICROPHONE_PERMISSION_DENIED') this.emit('microphone:denied')
      throw Error(code || (messages[e.message] ? e.message : 'AUDIO_CONTEXT_FAILED'))
    } finally { clearTimeout(timer) }
  }
  probe() {
    if (this.phase!=='ready') return
    this.state('testing')
    this.node.port.postMessage({op:'start',id:'test'})
  }
  endProbe() {
    if (this.phase!=='testing') return
    this.node.port.postMessage({op:'cancel',id:'test'})
    this.state('ready')
  }
  start(turnId) {
    if (this.phase!=='ready' || this.active || this.player.finish || !this.node) return false
    const prev = this.rows.at(-1)
    this.row = {sessionId:this.sessionId,turnId,requestId:++this.serial,provider:this.provider,
      retry:prev?.sessionId===this.sessionId && prev?.turnId===turnId}
    this.rows.push(this.row)
    if (this.rows.length>200) this.rows.shift()
    this.mark('ptt_pressed')
    const a = this.active = {id:this.row.requestId,frames:0,samples:0,speechMs:0,peak:0,rate:this.player.ctx.sampleRate}
    const current = () => this.active===a
    const ready = () => {
      if (!current()) return
      clearTimeout(a.timer)
      this.state('recording')
      this.mark('capture_started')
      this.node.port.postMessage({op:'start',id:a.id})
      a.timer = setTimeout(()=>this.stop(),25000)
      this.emit('recording:started')
    }
    const events = {
      ready,
      partial:text=>{
        if (!current()) return
        this.mark('stt_first_partial')
        this.emit('transcript:partial',{text,isFinal:false})
      },
      error:code=>{if (current()) this.fail(code)},
      final:(text,confidence,original)=>{
        if (!current()) return
        a.final = {text,confidence,original}
        this.complete()
      }
    }
    try {
      if (this.player.ctx.state!=='running') {
        this.player.warm()
        this.fail('AUDIO_CONTEXT_SUSPENDED')
        return false
      }
      if (this.provider==='vosk') {
        a.rec = this.local.open(a.rate,events)
        ready()
      } else {
        this.state('starting')
        a.timer=setTimeout(()=>events.error('STT_TIMEOUT'),6000)
        a.rec = new BrowserRussian().open(events)
      }
      return true
    } catch { this.fail('STT_UNAVAILABLE');return false }
  }
  frame({id,samples,seq,end}) {
    if (id==='test' && this.phase==='testing') {
      if (samples) this.emit('recording:level',measure(samples))
      return
    }
    const a = this.active
    if (!a || a.id!==id) return
    if (seq!==a.frames) return this.fail('STREAM_INTERRUPTED')
    if (end) {
      if (!a.released) this.stop()
      if (!this.active) return
      this.mark('capture_completed')
      if (!a.samples) return this.fail('AUDIO_CAPTURE_FAILED')
      if (a.speechMs<70) return this.fail('NO_SPEECH_DETECTED')
      a.drained = true
      this.state('transcribing')
      try { if (this.provider==='vosk') a.rec.stop() }
      catch { return this.fail('STT_UNAVAILABLE') }
      this.complete()
      return
    }
    if (!samples?.length || !Number.isFinite(samples[0])) return this.fail('AUDIO_CAPTURE_FAILED')
    this.mark('first_audio_frame')
    const level = measure(samples)
    if (!Number.isFinite(level.rms)) return this.fail('AUDIO_CAPTURE_FAILED')
    a.frames++
    a.samples+=samples.length
    if (level.speech) a.speechMs+=1000*samples.length/a.rate
    a.peak=Math.max(level.peak,a.peak)
    this.emit('recording:level',level)
    try { a.rec.write?.(samples) } catch { this.fail('STT_UNAVAILABLE') }
  }
  stop() {
    const a = this.active
    if (!a || a.released) return
    a.released = true
    this.mark('ptt_released')
    if (this.row.capture_started==null || nowMs()-this.row.capture_started<250) return this.fail('RECORDING_TOO_SHORT')
    this.state('finalizing')
    clearTimeout(a.timer)
    a.timer=setTimeout(()=>{ if (a===this.active) this.fail('STT_TIMEOUT') },5000)
    this.node.port.postMessage({op:'stop',id:a.id})
    this.emit('recording:stopped')
    try { if (this.provider==='browser') a.rec.stop() } catch { this.fail('STT_UNAVAILABLE') }
  }
  complete() {
    const a = this.active
    if (!a?.drained || !a.final) return
    const {text,confidence,original}=a.final
    if (typeof text!=='string' || text.length>480 || !/\p{L}/u.test(text)) return this.fail('STT_INVALID_RESPONSE')
    this.mark('stt_final')
    const warnings=[]
    if(original)warnings.push('checkDraft')
    if (confidence!=null && confidence<.83) warnings.push('lowConfidence')
    if (text.split(/\s+/).length<=2 || /(?:^|\s)не\s|цифр|эс эм эс|пароль|код|кот(?:\s|$)|назов|дикту|сообщ|скажи|клади|переда/i.test(text)) warnings.push('checkMeaning')
    if (a.peak>=.995) warnings.push('clipping')
    this.clear()
    this.state('evaluating')
    this.emit('transcript:final',{text,original,language:'ru-RU',isFinal:true,confidence,provider:this.provider,
      durationMs:a.samples*1000/a.rate,speechDurationMs:a.speechMs,emotion:'unknown',
      processingTimeMs:this.row.stt_final-this.row.ptt_released,warnings})
  }
  clear() {
    const a = this.active
    if (!a) return
    this.active=null
    clearTimeout(a.timer)
    this.node?.port.postMessage({op:'cancel',id:a.id})
    a.rec?.close()
  }
  cancel() { if (this.active) this.fail('OPERATION_CANCELLED') }
  fail(code) {
    if (!this.active) return
    this.clear()
    const cancel = code==='OPERATION_CANCELLED'
    if (!cancel) { this.mark('failed');this.row.code=code }
    this.state('ready')
    this.emit(cancel?'recording:cancelled':'voice:error',{code})
    if (!cancel) this.mark('recovered')
    this.row=null
  }
  speak(text,caller,emotion,done) {
    const generation=this.generation
    this.state('playing')
    this.player.play(text,caller,emotion,key=>this.mark(key),code=>{
      if (generation!==this.generation) return
      if (code && code!=='OPERATION_CANCELLED' && this.row) {
        this.row.code=code
        this.mark('failed')
        this.mark('recovered')
      }
      this.mark('turn_completed')
      this.row=null
      this.state(this.node?'ready':'idle')
      done(code)
    })
  }
}
