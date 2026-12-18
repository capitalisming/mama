// Contextual draft suggestions only. Keep the actual recognition for one-click undo.
// Never add/remove a negation, silently confirm a suggestion or use the caller's text.
function russianDraft(raw) {
  return raw
    .replace(/(^| )(код|цифры|пароль) из (?:мэс|эм эс|эсэмэс|нас|смс)(?= |$)/gu,'$1$2 из эс эм эс')
    .replace(/(^| )((?:говори|скажи|назови|называй|сообщи|сообщай|диктуй|передай|отправь) (?:(?:никому|им|ему|мне|ей|этот|свой) ){0,2})(?:кот|к от)(?= |$)/gu,'$1$2код')
    .replace(/^а по (?=я рядом|я с тобой|не говори|подожди|положи трубку)/u,'апа ')
}

// One WebAssembly model per active training. Each attempt gets its own recognizer.
class LocalRussian {
  async load() {
    if (this.model?.ready) return
    if (this.loading) return this.loading
    const loading = this.loading = new Promise((resolve,reject) => {
      const timer = setTimeout(() => finish(false), 60000)
      let model
      // Each load owns its cancel function: a load cancelled and replaced while vosk.js was still loading
      // must not create a second model, clear the successor's state or drop its model.
      const mine = () => this.cancelLoad === cancel
      const finish = ok => {
        clearTimeout(timer)
        if (mine()) this.cancelLoad = null
        if (ok) resolve()
        else {
          // In 0.0.8 the worker's normal terminate handler assumes a loaded model.
          if (model?.worker?.terminate) model.worker.terminate()
          else model?.terminate()
          if (this.model === model) this.model = null
          reject(new Error('STT_UNAVAILABLE'))
        }
      }
      // A cancelled load lets the very next load() start a fresh one instead of reusing the rejected promise.
      const cancel = this.cancelLoad = () => { if (this.loading===loading) this.loading = null; finish(false) }
      const init = () => {
        if (!mine()) return
        try {
          model = this.model = new Vosk.Model(new URL('voice/vendor/ru-0.22.tar.gz', document.baseURI).href,-2)
          model.worker?.addEventListener('error',()=>{
            if (this.model===model && mine()) finish(false)
          })
          model.on('load', m => { if (this.model === model && mine()) finish(m.result) })
          model.on('error', () => { if (this.model === model && mine()) finish(false) })
        } catch { finish(false) }
      }
      if (window.Vosk) return init()
      const tag = document.createElement('script')
      tag.src = './voice/vendor/vosk.js'
      tag.onload = init
      tag.onerror = () => { if (mine()) cancel() }
      document.head.append(tag)
    }).finally(() => { if (this.loading===loading) this.loading = null })
    return this.loading
  }
  dispose() {
    this.cancelLoad?.()
    this.model?.terminate()
    this.model = null
  }
  open(rate, {partial,final,error}) {
    const rec = new this.model.KaldiRecognizer(rate)
    const segments = [], scores = []
    let closed = false, outstanding = 0, stopping = false
    rec.setWords(true)
    rec.on('error', () => { if (!closed) error('STT_UNAVAILABLE') })
    // vosk-browser 0.0.8 emits one partial OR result for each audioChunk.
    // An endpoint before button release is only a segment, never the end of the turn.
    rec.on('partialresult', ({result}) => {
      if (closed) return
      outstanding--
      if (result.partial) partial([...segments,result.partial].join(' '))
    })
    rec.on('result', ({result}) => {
      if (closed) return
      outstanding--
      if (result.text?.trim()) segments.push(result.text.trim())
      for (const word of result.result || []) if (Number.isFinite(word.conf)) scores.push(word.conf)
      if (stopping && !outstanding) {
        const raw=segments.join(' '), draft=russianDraft(raw)
        final(draft, scores.length ? scores.reduce((a,b)=>a+b,0)/scores.length : undefined, draft!==raw ? raw : undefined)
      }
    })
    return {
      write(samples) {
        if (closed || stopping) return
        if (++outstanding > 125) return error('STT_TIMEOUT')
        rec.acceptWaveformFloat(samples,rate)
      },
      stop() {
        if (closed || stopping) return
        stopping = true
        outstanding++
        rec.retrieveFinalResult()
      },
      close() { if (!closed) { closed = true; rec.remove() } }
    }
  }
}

class BrowserRussian {
  static get api() { return window.SpeechRecognition || window.webkitSpeechRecognition }
  open({partial,final,error,ready}) {
    const rec = new BrowserRussian.api()
    rec.lang = 'ru-RU'
    rec.continuous = rec.interimResults = true
    let stopping = false, text = '', confidence
    rec.onstart = ready
    rec.onresult = e => {
      const results = Array.from(e.results)
      text = results.filter(r=>r.isFinal).map(r=>r[0].transcript).join(' ').trim()
      const last = results.at(-1)
      confidence = results.length === 1 && last?.isFinal && last[0].confidence > 0 ? last[0].confidence : undefined
      if (results.some(r=>!r.isFinal)) partial(results.map(r=>r[0].transcript).join(' '))
    }
    rec.onerror = e => error(({'not-allowed':'MICROPHONE_PERMISSION_DENIED','no-speech':'NO_SPEECH_DETECTED',
      'network':'NETWORK_OFFLINE','audio-capture':'MICROPHONE_DISCONNECTED'})[e.error] || 'STT_UNAVAILABLE')
    rec.onend = () => stopping ? final(text,confidence) : error('STREAM_INTERRUPTED')
    rec.start()
    return {
      stop() { stopping = true; rec.stop() },
      close() {
        rec.onstart = rec.onerror = rec.onend = rec.onresult = null
        try { rec.abort() } catch {}
      }
    }
  }
}
