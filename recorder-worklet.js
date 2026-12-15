class CapturePCM extends AudioWorkletProcessor {
  constructor() {
    super()
    this.data = new Float32Array(2048)
    this.used = 0
    this.port.onmessage = () => {
      if (this.used) this.port.postMessage(this.data.slice(0, this.used))
      this.used = 0
      this.port.postMessage(null)
    }
  }
  process(inputs) {
    const x = inputs[0]?.[0]
    if (x) {
      for (let i=0;i<x.length;i++) {
        this.data[this.used++] = x[i]
        if (this.used === this.data.length) {
          this.port.postMessage(this.data)
          this.used=0
        }
      }
    }
    return true
  }
}
registerProcessor('capture-pcm',CapturePCM)
