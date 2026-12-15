/* Acoustic practice feedback at 16 kHz. No network or stored audio. */
(function (global) {
  'use strict'
  const SR = 16000, size = 512, hop = 240, windowLen = 400
  const clamp = x => Math.min(100, Math.max(0, Math.round(x)))
  const table = (n, fn) => Float64Array.from({length:n},(_,i)=>fn(i))
  const win = table(windowLen, i=>.54-.46*Math.cos(2*Math.PI*i/(windowLen-1)))
  const bins = table(28, i=>Math.round((size+1)*700*(Math.exp((i/27)*Math.log(1+7600/700))-1)/SR))
  const dct = Array.from({length:3},(_,k)=>table(26, i=>Math.cos(Math.PI*(i+.5)*(k+1)/26)))
  const sin = table(size, i=>Math.sin(-2*Math.PI*i/size))
  const cos = table(size, i=>Math.cos(-2*Math.PI*i/size))
  function fft(re, im) {
    for (let i=1,j=0; i<size; i++) {
      let b=size>>1
      for (; j&b; b>>=1) j ^= b
      j ^= b
      if (i<j) [re[i],re[j]]=[re[j],re[i]]
    }
    for(let w=2; w<=size; w*=2){
      const half=w>>1
      for(let k=0;k<size;k+=w) for(let i=0; i<half; i++){
        const a=k+i,b=a+half,u=i*size/w
        const r=re[b]*cos[u]-im[b]*sin[u], f=re[b]*sin[u]+im[b]*cos[u]
        re[b]=re[a]-r
        im[b]=im[a]-f
        re[a]+=r
        im[a]+=f
      }
    }
    for(let i=0;i<=size/2;i++) re[i]=re[i]**2+im[i]**2
  }

  function trimVoice(x) {
    const width=160, rms=[]
    for(let i=0;i+width<=x.length;i+=width){
      let sum=0
      for(let k=i;k<i+width;k++)sum+=x[k]*x[k]
      rms.push(Math.sqrt(sum/width))
    }
    if(rms.length<18) return null
    const top=Math.max(...rms)
    const floor=rms.slice().sort((a,b)=>a-b)[Math.floor(rms.length*.08)]
    const gate=Math.max(.0018,top*.053,Math.min(top*.22, floor*2.1))
    if(top<.006 || floor>top*.65 || rms.filter(s=>s>gate).length<14) return null
    const l=rms.findIndex(s=>s>gate), r=rms.length-rms.reverse().findIndex(s=>s>gate)
    return x.slice(Math.max(0,l-3)*width,(r+3)*width)
  }
  // Mel-frequency cepstral coefficients and relative loudness; centre per recording
  // so that different voices and microphone responses do not dominate the comparison.
  function features(x) {
    const re=new Float64Array(size), im=new Float64Array(size), bands=new Float64Array(26)
    const out=[]
    for(let start=0;start+windowLen<=x.length;start+=hop){
      re.fill(0)
      im.fill(0)
      let energy=0
      for(let i=0;i<windowLen;i++){
        const p=start+i
        re[i]=(x[p]-.97*(x[p-1]||0))*win[i]
        energy+=x[p]**2
      }
      fft(re,im)
      for(let i=0;i<26;i++){
        const a=bins[i],b=bins[i+1],c=bins[i+2]
        let sum=0
        for(let k=a;k<b;k++)sum+=re[k]*(k-a)/(b-a)
        for(let k=b;k<c;k++)sum+=re[k]*(c-k)/(c-b)
        bands[i]=Math.log(1e-9+sum)
      }
      const v=new Float64Array(4)
      for(let k=0;k<3;k++) for(let i=0;i<26;i++) v[k]+=bands[i]*dct[k][i]
      v[3]=Math.log(1e-7+energy)
      out.push(v)
    }
    for(let i=0;i<4;i++){
      const mean=out.reduce((s,v)=>s+v[i],0)/out.length
      const scale=Math.sqrt(out.reduce((s,v)=>s+(v[i]-mean)**2,0)/out.length+.001)
      for(const v of out) v[i]=Math.max(-2.5,Math.min(2.5,(v[i]-mean)/scale))
    }
    return out
  }
  // A rolling, band-limited dynamic time warp tolerates small speed differences.
  function warp(a,b) {
    let prev=new Float64Array(b.length+1).fill(Infinity), curr=prev.slice()
    prev[0]=0
    for(let i=1;i<=a.length;i++){
      curr.fill(Infinity)
      const center=i*b.length/a.length, margin=Math.max(12,.25*b.length)
      const lo=Math.max(1,Math.floor(center-margin)), hi=Math.min(b.length,Math.ceil(center+margin))
      const x=a[i-1]
      for(let j=lo;j<=hi;j++){
        const y=b[j-1]
        let d=0
        for(let k=0;k<3;k++)d+=Math.min(6,(x[k]-y[k])**2)
        // Lower-order coefficients emphasise vowel shape over speaker timbre.
        d=Math.sqrt((d+1.5*Math.min(6,(x[3]-y[3])**2))/4.5)
        curr[j]=Math.min(prev[j-1]+2*d,prev[j]+d+.12,curr[j-1]+d+.12)
      }
      const t=prev
      prev=curr
      curr=t
    }
    return prev[b.length]/(a.length+b.length)
  }
  function rhythm(a,b) {
    const frame=(x,t)=>x[Math.min(x.length-1,Math.floor(t*x.length))][3]
    let sum=0
    for(let i=0;i<32;i++){
      let x=0,y=0
      for(let k=0;k<5;k++){
        const t=(i+k/5)/32
        x+=frame(a,t)
        y+=frame(b,t)
      }
      sum+=Math.min(2,Math.abs(x-y)/5)
    }
    const envelope=1-sum/64
    const ratio=Math.min(a.length/b.length,b.length/a.length)
    return clamp(100*(ratio**1.25*.63+.37*envelope))
  }
  const replacements={
    "i'm":"i am","you're":"you are","he's":"he is","she's":"she is","it's":"it is","we're":"we are","they're":"they are",
    "there's":"there is","that's":"that is","what's":"what is","where's":"where is","let's":"let us",
    "i've":"i have","you've":"you have","we've":"we have","they've":"they have","i'll":"i will","you'll":"you will",
    "we'll":"we will","he'll":"he will","she'll":"she will","they'll":"they will","can't":"can not","cannot":"can not",
    "won't":"will not","don't":"do not","aren't":"are not","doesn't":"does not","didn't":"did not","isn't":"is not",
    "haven't":"have not","couldn't":"could not","wasn't":"was not","phd":"p h d","gp":"g p","id":"i d","a3":"a three",
    "okay":"ok","café":"cafe","surreylearn":"surrey learn","surreysearch":"surrey search","guildford":"guilford"
  }
  function words(text){
    return (text.toLowerCase().replaceAll("’","'").replaceAll('gil-fuhd','guilford').match(/[a-z0-9é]+(?:'[a-z]+)?/g)||[])
      .flatMap(w=>(replacements[w]||w).split(' '))
  }
  function matchWords(target,transcript) {
    const a=words(target), b=words(transcript)
    const dp=Array.from({length:a.length+1},(_,i)=>Array.from({length:b.length+1},(_,j)=>i+j))
    for(let i=1;i<=a.length;i++) for(let j=1;j<=b.length;j++){
      dp[i][j]=Math.min(dp[i-1][j]+1,dp[i][j-1]+1,dp[i-1][j-1]+(a[i-1]===b[j-1]?0:1))
    }
    let i=a.length,j=b.length
    const missed=[]
    while(i||j){
      if(i&&j&&a[i-1]===b[j-1]) {i--;j--}
      else if(j&&dp[i][j]===dp[i][j-1]+1) j--
      else {
        if(j&&dp[i][j]===dp[i-1][j-1]+1) j--
        missed.unshift(a[--i])
      }
    }
    return {word:clamp(100*(1-dp[a.length][b.length]/Math.max(a.length,b.length,1))),missed}
  }
  function score(reference, recording, target, transcript=null) {
    const ref=trimVoice(reference), trial=trimVoice(recording)
    if(!trial) throw new Error('没听清人声，请靠近麦克风再读一遍。')
    if(!ref) throw new Error('示范音频不完整，请重新加载。')
    const a=features(ref),b=features(trial),distance=warp(a,b)
    const sound=clamp(100-142*Math.pow(distance,2.5))
    const pace=rhythm(a,b)
    const recognised=Boolean(transcript && transcript.trim())
    const {word,missed}=recognised ? matchWords(target,transcript) : {word:null,missed:[]}
    const total=clamp(recognised ? .45*word+.37*sound+.18*pace : .75*sound+.25*pace)
    return {total,word,sound,pace,missed,transcript:transcript||'',ratio:b.length/a.length}
  }
  global.PracticeScore={trimVoice,matchWords,score}
})(typeof window==='undefined'?globalThis:window)
