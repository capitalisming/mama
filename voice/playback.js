class Speaker {
  constructor(emit) {
    this.emit = emit
    this.clips = new Map()
    this.volume = .9
    this.voices = {}
  }
  warm() {
    if (!this.ctx) {
      const Ctx = window.AudioContext || window.webkitAudioContext
      this.ctx = new Ctx()
      this.gain = this.ctx.createGain()
      this.gain.gain.value = this.volume
      this.gain.connect(this.ctx.destination)
      this.abort = new AbortController()
      window.speechSynthesis?.getVoices()
      for (const [id,,,clip] of this.scenario.lines) if (!this.live || id==='call') this.load(clip||id)
    }
    if (this.ctx.state !== 'running') this.ctx.resume().catch(()=>{})
    return this.ctx
  }
  load(id) {
    if (!this.clips.has(id)) {
      const ctx = this.ctx
      const folder = this.language==='ky' ? './voice/media/ky/' : './voice/media/'
      const clip = fetch(folder+id+'.mp3',{signal:this.abort.signal})
        .then(res=>{ if (!res.ok) throw Error(); return res.arrayBuffer() })
        .then(data=>ctx.decodeAudioData(data))
        .then(buffer=>{ if (ctx === this.ctx&&this.scenario.lines.some(([key,,,clip])=>(clip||key)===id)) this.loaded = (this.loaded||0)+1; return buffer })
        .catch(()=>null)
      this.clips.set(id,clip)
    }
    return this.clips.get(id)
  }
  // Read only the active playback graph. No recording or second output.
  level() {
    if (!this.analyser || !this.sampled) return null
    this.analyser.getByteTimeDomainData(this.samples)
    let sum = 0
    for (const b of this.samples) sum += (b/128 - 1) ** 2
    return Math.min(1, 6 * Math.sqrt(sum / this.samples.length))
  }
  latch() {
    const ctx=this.ctx
    if (!ctx || ctx.state!=='running' || !this.volume) return
    for (const [offset,hz,volume] of [[0,315,.095],[.061,184,.055]]) {
      const o=ctx.createOscillator(), g=ctx.createGain(), at=ctx.currentTime+offset
      o.type='triangle'
      o.frequency.setValueAtTime(hz,at)
      o.frequency.exponentialRampToValueAtTime(hz*.42,at+.045)
      g.gain.setValueAtTime(volume,at)
      g.gain.exponentialRampToValueAtTime(.0001,at+.08)
      o.connect(g).connect(this.gain)
      o.onended=()=>{o.disconnect();g.disconnect()}
      o.start(at)
      o.stop(at+.09)
    }
  }
  setVolume(value) {
    this.volume = Math.min(1,Math.max(0,value))
    if (this.ctx) this.gain.gain.setTargetAtTime(this.volume,this.ctx.currentTime,.015)
  }
  cancel() { this.finish?.('OPERATION_CANCELLED') }
  dispose() {
    this.cancel()
    clearTimeout(this.drain)
    this.abort?.abort()
    this.clips.clear()
    this.loaded = 0
    this.ctx?.close().catch(()=>{})
    this.analyser = null
    this.ctx = null
    this.voices = {}
  }
  async play(text, caller, emotion, mark, done) {
    this.cancel()
    clearTimeout(this.drain)
    const {lines,profiles}=this.scenario
    const line = !caller&&this.live ? null : lines.find(row=>row[1]===text && (row[0]==='call')===caller)
    const profile = caller ? 'Phone' : line?.[2] || emotion
    let timer, frame, source, utterance, started = false, ending = false
    const alive = () => this.finish === finish && !ending
    const finish = code => {
      if (!alive()) return
      ending = true
      this.sampled = false
      clearTimeout(timer)
      cancelAnimationFrame(frame)
      if (source) {
        source.onended = null
        try { source.stop() } catch {}
        source.disconnect()
      }
      if (utterance) {
        utterance.onstart = utterance.onend = utterance.onerror = null
        if (code) window.speechSynthesis.cancel()
      }
      if (!code && started) mark('playback_completed')
      this.emit(code ? 'playback:cancelled':'playback:completed',{code})
      // Keep the next PTT gated through the output device's remaining buffer.
      const drain = started ? Math.min(500,80+1000*(this.ctx?.outputLatency||0)) : 0
      this.finish = null
      clearTimeout(this.drain)
      this.drain = setTimeout(done,drain,code)
    }
    this.finish = finish
    const start = () => {
      if (!alive() || started) return
      started = true
      mark('playback_started')
      this.emit('playback:started',{caller})
      clearTimeout(timer)
      timer = setTimeout(()=>finish('PLAYBACK_FAILED'),18000)
    }
    const fallback = () => {
      if (!alive()) return
      clearTimeout(timer)
      try {
        // Never read a Russian source caption over Kyrgyz subtitles.
        if (this.language==='ky') return finish('TTS_UNAVAILABLE')
        const synth = window.speechSynthesis
        const voices = synth.getVoices().filter(v=>v.localService && /^ru\b/i.test(v.lang))
        const key = caller?'caller':'mother'
        const prefer = caller?/Pavel|Dmitr|Maxim/i:/Irina|Milena|Svetlana|Anna/i
        const voice = this.voices[key] ||= voices.find(v=>prefer.test(v.name)) || voices[0]
        if (!voice) return finish('TTS_UNAVAILABLE')
        this.emit('voice:fallback',{provider:'speechSynthesis'})
        const u = utterance = new SpeechSynthesisUtterance(text.replace(/(?<![а-яё])сомов(?![а-яё])/giu,'со\u0301мов'))
        u.lang = 'ru-RU'
        u.voice = voice
        u.volume = this.volume
        const [rate,pitch] = profiles[profile] || profiles.Listening
        u.rate = rate
        u.pitch = pitch
        u.onstart = start
        u.onend = () => finish(started ? undefined : 'PLAYBACK_FAILED')
        u.onerror = () => finish('TTS_UNAVAILABLE')
        timer = setTimeout(()=>finish('TTS_TIMEOUT'),3500)
        mark('playback_scheduled')
        synth.speak(u)
      } catch { finish('TTS_UNAVAILABLE') }
    }
    this.emit('speech:buffering',{caller})
    mark('tts_request_started')
    const voice=!caller&&this.generated?.text===text?this.generated:null
    if (!line&&!voice) return fallback()
    try {
      const ctx = this.warm()
      const clip=voice?.clip?this.load(voice.clip):voice?ctx.decodeAudioData(Uint8Array.from(atob(voice.wav),v=>v.charCodeAt(0)).buffer):this.load(line[3]||line[0])
      const buffer = await Promise.race([clip,new Promise(r=>timer=setTimeout(r,2500))])
      if (!alive()) return
      if (!buffer || ctx.state !== 'running') return fallback()
      clearTimeout(timer)
      mark('clip_ready')
      source = ctx.createBufferSource()
      source.buffer = buffer
      // Slight trust-dependent tempo shift. Do not change the selected speaker.
      source.playbackRate.value = caller || profile==='Relieved' ? 1 :
        Math.min(1.035, Math.max(.97, profiles[emotion]?.[0] || 1))
      source.connect(this.gain)
      if (ctx.createAnalyser) {
        this.analyser ||= ctx.createAnalyser()
        this.analyser.fftSize = 256
        this.samples ||= new Uint8Array(256)
        source.connect(this.analyser)
        this.sampled = true
      }
      source.onended = () => finish(started ? undefined : 'PLAYBACK_FAILED')
      const at = ctx.currentTime + .012
      source.start(at)
      mark('playback_scheduled')
      timer = setTimeout(()=>finish('PLAYBACK_BLOCKED'),2000)
      const tick = () => {
        if (!alive()) return
        const output = ctx.getOutputTimestamp?.().contextTime
        if ((output || ctx.currentTime - (ctx.outputLatency||0)) >= at) start()
        else frame = requestAnimationFrame(tick)
      }
      tick()
    } catch { if (source) finish('PLAYBACK_FAILED'); else fallback() }
  }
}
