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
      for (const [id] of bankLines) if (!this.live || id==='call') this.load(id)
    }
    if (this.ctx.state !== 'running') this.ctx.resume().catch(()=>{})
    return this.ctx
  }
  load(id) {
    if (!this.clips.has(id)) {
      const ctx = this.ctx
      const clip = fetch('./voice/media/'+id+'.mp3',{signal:this.abort.signal})
        .then(res=>{ if (!res.ok) throw Error(); return res.arrayBuffer() })
        .then(data=>ctx.decodeAudioData(data))
        .then(buffer=>{ if (ctx === this.ctx&&!id.includes('/')) this.loaded = (this.loaded||0)+1; return buffer })
        .catch(()=>null)
      this.clips.set(id,clip)
    }
    return this.clips.get(id)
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
    this.ctx = null
    this.voices = {}
  }
  async play(text, caller, emotion, mark, done) {
    this.cancel()
    clearTimeout(this.drain)
    const line = !caller&&this.live ? null : bankLines.find(row=>row[1]===text && (row[0]==='call')===caller)
    const profile = caller ? 'Phone' : line?.[2] || emotion
    let timer, frame, source, utterance, started = false, ending = false
    const alive = () => this.finish === finish && !ending
    const finish = code => {
      if (!alive()) return
      ending = true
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
        const [rate,pitch] = delivery[profile] || delivery.Listening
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
      const clip=voice?.clip?this.load(voice.clip):voice?ctx.decodeAudioData(Uint8Array.from(atob(voice.wav),v=>v.charCodeAt(0)).buffer):this.load(line[0])
      const buffer = await Promise.race([clip,new Promise(r=>timer=setTimeout(r,2500))])
      if (!alive()) return
      if (!buffer || ctx.state !== 'running') return fallback()
      clearTimeout(timer)
      mark('clip_ready')
      source = ctx.createBufferSource()
      source.buffer = buffer
      // Slight trust-dependent tempo shift. Do not change the selected speaker.
      source.playbackRate.value = caller || profile==='Relieved' ? 1 :
        Math.min(1.035, Math.max(.97, delivery[emotion]?.[0] || 1))
      source.connect(this.gain)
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
