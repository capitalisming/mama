// The port orders the tail before 'end'. No audio leaves this processor while idle.
class PushToTalk extends AudioWorkletProcessor {
  constructor() {
    super()
    this.frame = new Float32Array(Math.round(sampleRate * .04))
    this.used = 0
    this.port.onmessage = ({data:{op,id}}) => {
      if (op === 'start') {
        this.id = id
        this.used = this.total = this.seq = 0
      } else if (id === this.id) {
        if (op === 'stop') {
          this.flush()
          this.port.postMessage({id, end:true, seq:this.seq})
        }
        this.id = null
      }
    }
  }
  flush() {
    if (!this.used) return
    const samples = this.frame.slice(0,this.used)
    this.port.postMessage({id:this.id, seq:this.seq++, samples},[samples.buffer])
    this.used = 0
  }
  process(inputs) {
    const mono = inputs[0][0]
    if (this.id && mono) {
      for (const sample of mono) {
        this.frame[this.used++] = sample
        if (this.used === this.frame.length) this.flush()
        if (++this.total >= sampleRate * 25) {
          this.flush()
          this.port.postMessage({id:this.id, end:true, seq:this.seq})
          this.id = null
          break
        }
      }
    }
    return true
  }
}
registerProcessor('push-to-talk',PushToTalk)
