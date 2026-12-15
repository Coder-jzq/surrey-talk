/* A single Web Audio context for iOS playback, microphone input and local analysis. */
const MediaLab = (() => {
  let ctx, worklet, speaking, mic, permission=0, recogniser, engine = 'idle'
  const cache=new Map()
  function context(){
    if (!ctx) ctx=new (window.AudioContext||window.webkitAudioContext)()
    if (ctx.state==='suspended'||ctx.state==='interrupted') ctx.resume().catch(()=>{})
    return ctx
  }
  function loadClip(url){
    const c=context()
    if (!cache.has(url)){
      const request=fetch(url).then(r=>{
        if (!r.ok) throw new Error('HTTP '+r.status)
        return r.arrayBuffer()
      }).then(bytes=>c.decodeAudioData(bytes)).catch(()=>{
        cache.delete(url)
        throw new Error('示范音频加载失败，请检查网络后重试。')
      })
      cache.set(url,request)
      if(cache.size>26) cache.delete(cache.keys().next().value)
    }
    return cache.get(url)
  }
  function stop(){
    const old=speaking
    speaking=null
    if (old?.node) {
      old.node.onended=null
      try {old.node.stop()} catch {}
      old.node.disconnect()
    }
  }
  // Waveform-similarity overlap-add. Vary speaking speed while preserving pitch.
  const stretched=new WeakMap()
  function atSpeed(source,rate){
    if(rate===1)return source
    if(stretched.get(source)?.rate===rate)return stretched.get(source).buffer
    const sr=source.sampleRate, x=source.getChannelData(0)
    const span=Math.round(sr*.025), overlap=Math.round(sr*.012), hop=span-overlap
    const jitter=Math.round(sr*.007)
    const stride=Math.max(1,Math.floor(sr/12000))
    const buffer=context().createBuffer(1,Math.round(source.length/rate),sr)
    const y=buffer.getChannelData(0)
    const mix=Float32Array.from({length:overlap},(_,i)=>.5-.5*Math.cos(Math.PI*i/(overlap-1)))
    y.set(x.subarray(0,Math.min(span,y.length)))
    for(let p=hop;p<y.length;p+=hop){
      const target=Math.round(p*rate)
      const max=Math.min(x.length-span,target+jitter)
      const count=Math.min(overlap,y.length-p)
      let base=target, best=-1
      if(max>=target-jitter&&count===overlap){
        let energy=0
        for(let k=0;k<overlap;k+=stride)energy+=y[p+k]**2
        if(energy>1e-7){
          const search=(from,to,step)=>{
            for(let j=from;j<=to;j+=step){
              let dot=0,norm=0
              for(let k=0;k<overlap;k+=stride){
                const v=x[j+k]
                dot+=v*y[p+k]
                norm+=v*v
              }
              const value=dot/Math.sqrt(norm*energy+1e-16)-.04*Math.abs(target-j)/jitter
              if(value>best){best=value;base=j}
            }
          }
          search(target-jitter,max,stride)
          if(stride>1)search(Math.max(0,base-stride),Math.min(max,base+stride),1)
        }
      }
      for(let i=0;i<count;i++)y[p+i]+=( (x[base+i]||0)-y[p+i] )*mix[i]
      for(let i=count;i<span&&p+i<y.length;i++)y[p+i]=x[base+i]||0
    }
    stretched.set(source,{rate,buffer})
    return buffer
  }
  async function play(input,rate,end,from=0) {
    stop()
    const token=speaking={}
    const c=context()
    try{
      const data=typeof input==='string'?await loadClip(input):input
      if (speaking!==token) return
      const node=c.createBufferSource()
      token.node=node
      node.buffer=atSpeed(data,rate)
      node.connect(c.destination)
      node.onended=()=>{
        node.disconnect()
        if (speaking===token) {
          speaking=null
          end()
        }
      }
      Object.assign(token,{start:c.currentTime, from, rate, duration:data.duration})
      node.start(0,Math.min(from,data.duration-.01)/rate)
    }catch(e){
      if(speaking===token){speaking=null;throw e}
    }
  }
  function position(){
    return speaking?.node?Math.min(speaking.duration,speaking.from+(ctx.currentTime-speaking.start)*speaking.rate):0
  }
  async function mono16(buffer){
    if(buffer.sampleRate===16000) return buffer.getChannelData(0).slice()
    const c=new (window.OfflineAudioContext||window.webkitOfflineAudioContext)(1,Math.ceil(buffer.duration*16000),16000)
    const src=c.createBufferSource()
    src.buffer=buffer
    src.connect(c.destination)
    src.start()
    return (await c.startRendering()).getChannelData(0).slice()
  }
  function release() {
    permission++
    const m=mic
    mic=null
    if(!m) return
    m.stream.getTracks().forEach(t=>t.stop())
    m.source?.disconnect()
    m.input?.disconnect()
    m.quiet?.disconnect()
    if(m.input?.port) m.input.port.close()
    else if(m.input) m.input.onaudioprocess=null
  }
  async function record(onLevel,onAborted) {
    stop()
    release()
    const key=permission
    if(!window.isSecureContext || !navigator.mediaDevices?.getUserMedia)
      throw new Error('请用 HTTPS 或本机 localhost 打开，并允许浏览器使用麦克风。')
    const c=context()
    let stream
    try {
      stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,noiseSuppression:true,autoGainControl:false}, video:false})
    }catch(err){
      if(err.name==='NotAllowedError') throw new Error('麦克风权限被拒绝，请在网站设置中允许后重试。')
      if(err.name==='NotFoundError') throw new Error('未检测到麦克风，请检查输入设备。')
      throw new Error('暂时无法使用麦克风，请关闭占用它的应用再试。')
    }
    if(key!==permission){stream.getTracks().forEach(t=>t.stop());return}
    const m=mic={stream,chunks:[]}
    try {
      if (c.state!=='running') await c.resume()
      if(key!==permission)return
      m.source=c.createMediaStreamSource(stream)
      m.quiet=c.createGain()
      m.quiet.gain.value=0
      m.quiet.connect(c.destination)
      function receive(chunk) {
        if(m!==mic)return
        if(chunk===null){m.flushed?.();return}
        m.chunks.push(chunk)
        let peak=0
        for(let i=0;i<chunk.length;i+=4)peak=Math.max(peak,Math.abs(chunk[i]))
        onLevel(Math.min(1,peak*4))
      }
      if(c.audioWorklet && window.AudioWorkletNode) {
        worklet ||= c.audioWorklet.addModule('./recorder-worklet.js').then(()=>true,()=>false)
        if(await worklet && mic===m){
          m.input=new AudioWorkletNode(c,'capture-pcm')
          m.input.port.onmessage=ev=>receive(ev.data)
        }
      }
      if(mic!==m)return
      if(!m.input){
        m.input=c.createScriptProcessor(2048,1,1)
        m.input.onaudioprocess=ev=>receive(ev.inputBuffer.getChannelData(0).slice())
      }
      m.source.connect(m.input)
      m.input.connect(m.quiet)
      stream.getAudioTracks()[0].onended=()=>{if(mic===m){release();onAborted()}}
    }catch(e){
      if(mic===m)release()
      throw new Error('录音初始化失败，请使用新版 Safari 或 Chrome。')
    }
  }
  async function finish() {
    const m=mic
    if(!m)throw new Error('录音已中断，请重试。')
    m.source.disconnect()
    if(m.input.port) await new Promise(resolve=>{
      m.flushed=resolve
      m.input.port.postMessage('end')
      setTimeout(resolve,180)
    })
    if(mic!==m) throw new Error('录音已取消。')
    release()
    const len=m.chunks.reduce((s,x)=>s+x.length,0)
    if(len<ctx.sampleRate*.22) throw new Error('录音太短，请再读一遍。')
    const buffer=ctx.createBuffer(1,len,ctx.sampleRate)
    let offset=0
    for(const part of m.chunks){
      buffer.getChannelData(0).set(part,offset)
      offset+=part.length
    }
    return buffer
  }
  function limit(p,ms) {
    let timer
    return Promise.race([p,new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('timeout')),ms)})]).finally(()=>clearTimeout(timer))
  }
  function ensureRecognizer(){
    if(recogniser)return recogniser
    function update(status){
      engine=status
      document.dispatchEvent(new Event('engine'))
    }
    update('loading')
    recogniser=limit(new Promise((ok,fail)=>{
      if(window.Vosk) return ok()
      const script=document.createElement('script')
      script.src='./vendor/vosk.js'
      script.onload=ok
      script.onerror=fail
      document.head.appendChild(script)
    }).then(()=>window.Vosk.createModel(new URL('./vendor/english-0.15.tar.gz',location.href).href,-1)),120000)
      .then(model=>{update('ready');return model})
      .catch(()=>{update('unavailable');return null})
    return recogniser
  }
  async function recognise(samples){
    let rec
    try {
      const model=await limit(ensureRecognizer(),3600)
      if(!model)return null
      rec=new model.KaldiRecognizer(16000)
      const results=[]
      return await limit(new Promise((resolve,reject)=>{
        let quiet
        rec.on('error',reject)
        rec.on('result',message=>{
          const text=message.result?.text?.trim()
          if(text)results.push(text)
          clearTimeout(quiet)
          quiet=setTimeout(()=>resolve(results.join(' ')),130)
        })
        // A single block ensures that end-of-utterance detection cannot split a long response midstream.
        rec.acceptWaveformFloat(samples,16000)
        rec.retrieveFinalResult()
      }),10000)
    } catch {return null}
    finally {rec?.remove()}
  }
  async function evaluate(clip,buffer,target){
    const trial=await mono16(buffer)
    if(!PracticeScore.trimVoice(trial))throw new Error('没听清人声，请靠近麦克风再读一遍。')
    const [ref,text]=await Promise.all([loadClip(clip).then(mono16),recognise(trial)])
    return PracticeScore.score(ref,trial,target,text)
  }
  return {context,loadClip,play,position,stop,record,finish,release,ensureRecognizer,evaluate,recognise,mono16,get engine(){return engine}}
})()
