(function(){
'use strict'
const $=s=>document.querySelector(s)
const $$=s=>Array.from(document.querySelectorAll(s))
const view=$('#view'),player=$('#transport'),catalog=$('#catalog')
const pad=(i,n=2)=>String(i).padStart(n,'0')
const esc=s=>String(s).replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]))
const glyph={
 flame:'M13 2c1 6-5 6-5 10-2-1-2-3-2-3-3 3-3 11 5 13-3-6 4-6 3-11 6 6 2 10 2 10 9-6 3-15-3-19Z',
 help:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM9 9a3 3 0 1 1 4 2.83c-1 .35-1 1-1 2.17m0 3h.01',
 star:'m12 2 3.05 6.3L22 9.35l-5 4.9 1.2 6.9-6.2-3.3-6.2 3.3 1.2-6.9-5-4.9L9 8.3Z',
 search:'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0Zm-2 5.5 5 5',close:'M6 6l12 12M18 6 6 18',
 headphones:'M3 15v-3a9 9 0 0 1 18 0v3M3 13h4v8H5a2 2 0 0 1-2-2Zm18 0h-4v8h2a2 2 0 0 0 2-2Z',
 mic:'M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0ZM5 11v1a7 7 0 0 0 14 0v-1m-7 8v3m-3 0h6',
 users:'M12 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM1 20v-1a5 5 0 0 1 5-4h4a5 5 0 0 1 5 4v1M16 4a4 4 0 0 1 0 8m2 3q4 1 4 5',
 list:'M8 6h13M8 12h13M8 18h13M3 6h.1M3 12h.1M3 18h.1',
 translate:'M2 5h12M8 2v3m4 0c-1 6-5 10-10 12m2-9q2 5 7 7m1 6 5-12 5 12m-8-4h6',
 down:'m6 9 6 6 6-6',next:'m9 5 7 7-7 7',back:'m15 5-7 7 7 7',check:'m4 12 5 5L20 6',
 play:'M6 4Q6 2 8 3l13 8q1.4 1 0 2L8 21Q6 22 6 20Z',pause:'M5 4h5v16H5Zm9 0h5v16h-5Z',
 stop:'M5 5h14v14H5Z',left:'M18 5 8 12l10 7ZM5 5h1v14H5Z',right:'M6 5l10 7-10 7ZM18 5h1v14h-1Z',
 loop:'m16 2 4 4-4 4M3 11V9a3 3 0 0 1 3-3h14M8 22l-4-4 4-4m13-1v2a3 3 0 0 1-3 3H4',
 wave:'M3 10v4m4-8v12m5-15v18m5-14v10m4-7v4',
 speaker:'M2 9h4l5-4v14l-5-4H2Zm13-1q4 4 0 8m3-11q7 7 0 14',
 eye:'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Zm13 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
 flag:'M5 22V4c5-4 9 4 15 0v11c-6 4-10-4-15 0',
 bulb:'M9 18c0-4-4-4-4-9a7 7 0 1 1 14 0c0 5-4 5-4 9Zm1 4h4',
 redo:'M3 5v6h6M3 11c2-9 13-11 17-3s-4 18-13 11',
 pin:'M19 10q0 5-7 12Q5 15 5 10a7 7 0 1 1 14 0Zm-4 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z'
}
function icon(name,size=19,filled=false){
 const fill=filled||['play','pause','stop','left','right'].includes(name)
 return `<svg width="${size}" height="${size}" aria-hidden="true" viewBox="0 0 24 24" fill="${fill?'currentColor':'none'}" stroke="currentColor" stroke-width="${fill?1:1.85}" stroke-linecap="round" stroke-linejoin="round"><path d="${glyph[name]}"/></svg>`
}
$$('i[data-icon]').forEach(el=>el.outerHTML=icon(el.dataset.icon))
const key='surrey-talk-v1'
function dateKey(){return new Date().toLocaleDateString('sv-SE')}
let saved={id:1,star:[],scores:{},daily:{},speed:1,subs:'both'}
try{Object.assign(saved,JSON.parse(localStorage.getItem(key)||'{}'))}catch{}
function save(){
 const today=dateKey()
 for(const k in saved.daily) if(k!==today)delete saved.daily[k]
 $('#today').textContent=saved.daily[today]?.length||0
 try{localStorage.setItem(key,JSON.stringify(saved))}catch{}
}
let lesson=LESSONS.find(d=>d.id===saved.id)||LESSONS[0]
let mode='listen', fav=false, line=0,playing='',offset=0,timer,noticeTimer,epoch=0
let listened=false,loop=false, run=null, result, recording, stage='', clock, heard=false, showOther=false,hint=false,error='', elapsed=0
const host=()=>lesson.lines[line]
const url=i=>`./audio/${pad(lesson.id,3)}/${pad(i+1)}.mp3`
const roleName=r=>lesson.roles[r].split(/ (?=[^\x00-\x7F])/)[0]
const avatar=r=>`<span class="avatar ${r}" aria-hidden="true">${r}</span>`
const roleLabel=r=>`${avatar(r)}<b lang="en">${esc(roleName(r))}</b>`
const pair=(l,css='')=>`<div class="pair ${css}"><p lang="en" class="en">${esc(l.en)}</p><p class="zh">${esc(l.zh)}</p></div>`
const btn=(action,symbol,label,cls='',disabled=false)=>`<button class="${cls}" data-action="${action}" ${disabled?'disabled':''}>${symbol?icon(symbol):''}${label}</button>`
const circle=(action,symbol,label,cls='',disabled=false)=>`<button class="${cls}" data-action="${action}" title="${label}" aria-label="${label}" ${disabled?'disabled':''}>${icon(symbol,21)}</button>`
const speeds=[.75,.9,1,1.1,1.25]
function speed(){
 return `<label class="speed"><select aria-label="播放速度" id="speed">${speeds.map(n=>`<option value="${n}" ${n===saved.speed?'selected':''}>${n===1?'1.0':n}×</option>`).join('')}</select>${icon('down',14)}</label>`
}
function notify(msg){
 clearTimeout(noticeTimer)
 $('#toast').textContent=msg
 $('#toast').hidden=false
 noticeTimer=setTimeout(()=>$('#toast').hidden=true,3500)
}
function catalogList(scroll=false){
 const q=$('#search').value.trim().toLowerCase()
 const rows=LESSONS.filter(d=>{
   if(fav&&!saved.star.includes(d.id))return false
   if(!q)return true
   if(/^\d+$/.test(q))return d.id===Number(q)
   return [d.title_en,d.title_zh,d.scene,...Object.values(d.roles),...d.lines.map(l=>l.en+' '+l.zh)].some(s=>s.toLowerCase().includes(q))
 })
 $('#fav').setAttribute('aria-pressed',String(fav))
 $('#count').textContent=rows.length
 const list=$('#list')
 list.innerHTML=rows.map(d=>{
   const active=d.id===lesson.id, fav=saved.star.includes(d.id)
   const n=Object.keys(saved.scores[d.id]||{}).length
   return `<button class="item" data-id="${d.id}" ${active?'aria-current="page"':''}>
    <span class="num">${pad(d.id)}</span><span class="titles"><b>${esc(d.title_zh)}</b><span lang="en">${esc(d.title_en)}</span></span>
    ${active?icon('wave',20):fav?icon('star',15,true):n===20?icon('check',16):''}</button>`
 }).join('')||`<div class="empty">${icon(fav?'star':'search',30)}<p>${q?'没找到相关对话': '还没有收藏'}</p><span>${q?'试试其他关键词或课号':'点课程标题旁的星标添加收藏'}</span>${btn('resetSearch','','全部对话','secondary')}</div>`
 if(scroll){
  const current=$('.item[aria-current]')
  if(current)list.scrollTop=current.offsetTop-list.offsetTop-list.clientHeight*.33
 }
}
function hero(){
 const star=saved.star.includes(lesson.id)
 $('#mobileNumber').textContent=`第 ${lesson.id} 课 / ${LESSONS.length}`
 $('#mobileStar').innerHTML=icon('star',20,star)
 $('#mobileStar').setAttribute('aria-label',star?'取消收藏':'收藏本课')
 $('#mobileStar').classList.toggle('starred',star)
 $('#hero').innerHTML=`<div class="kicker">LESSON ${pad(lesson.id)}<em></em><span>英式英语</span><em></em><span>20 句</span></div>
 <h1 lang="en">${esc(lesson.title_en)}</h1>
 <h2>${esc(lesson.title_zh)}</h2>
 <div class="scene">${icon('pin',15)}<span>${esc(lesson.scene)}</span></div>
 <button class="star ${star?'starred':''}" aria-label="${star?'取消收藏':'收藏本课'}" data-action="star">${icon('star',20,star)}</button>`
 document.title=`${lesson.title_zh} · Surrey Talk`
}
function drawer(open) {
 if(!open&&!document.body.classList.contains("open"))return
 document.body.classList.toggle('open',open)
 $('#shade').hidden=!open
 $('#desk').inert=open
 if(open){catalogList(true);$('#catalog [data-action="close"]').focus()}else if(matchMedia('(max-width: 800px)').matches){$('[data-action="menu"]').focus()}
}
function stopPlay(){
 clearTimeout(timer)
 MediaLab.stop()
 playing=''
 offset=0
}
function cancel(){
 epoch++
 clearInterval(clock)
 stopPlay()
 MediaLab.release()
 stage=''
 error=''
 recording=null
 result=null
 elapsed=0
}
function lessonStart(id){
 cancel()
 lesson=LESSONS.find(d=>d.id===id)
 listened=false
 saved.id=lesson.id
 line=0
 save()
 hero()
 catalogList()
 drawer(false)
 switchTo('listen')
}
function switchTo(next){
 cancel()
 mode=next
 run=null
 $$('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===mode)))
 $('#displayLabel').hidden=mode!=='listen'
 $('#desk').dataset.mode=mode
 if(next!=='test')$('#desk').classList.remove('testing')
 if(mode==='listen')listen()
 else if(mode==='practice'){
   if(listened){line=0;listened=false}
   startRun('practice')
 }
 else choose()
}
function listen(){
 view.className='dialogue'
 view.dataset.subs=saved.subs
 $('#display').value=saved.subs
 view.innerHTML=lesson.lines.map((l,i)=>`<div class="turn" data-line="${i}">
  <span class="index">${pad(i+1)}</span>${avatar(l.role)}
  <div class="speech"><span class="speaker" lang="en">${esc(roleName(l.role))}</span>${pair(l)}</div>
  <button class="lineplay" data-action="single" aria-label="播放第 ${i+1} 句">${icon('play',16)}</button>
 </div>`).join('')
 updateListening(true)
}
function updateListening(scroll=false){
 $$('.turn').forEach((el,i)=>{
   const selected=i===line
   const on=selected&&!!playing
   el.classList.toggle('selected',selected)
   el.classList.toggle('on',on)
   const b=el.querySelector('.lineplay')
   b.innerHTML=icon(on?'pause':'play',16)
   b.setAttribute('aria-label',`${on?'暂停':'播放'}第 ${i+1} 句`)
   if(selected&&scroll){
     const pos=el.offsetTop
     if(pos<view.scrollTop||pos+el.offsetHeight>view.scrollTop+view.clientHeight)
       view.scrollTo({top:Math.max(0,pos-view.clientHeight*.3),behavior:'instant'})
   }
 })
 player.innerHTML=`<div class="player">
 <div class="controls">${circle('prev','left','上一句','bare',line===0)}
 ${circle('all',playing?'pause':'play',playing?'暂停':'连续播放','primary mainplay')}
 ${circle('next','right','下一句','bare',line===19)}</div>
 <div class="progress"><span>${pad(line+1)}<small> / 20</small></span>
 <input id="jump" aria-label="跳转到第几句" type="range" min="1" max="20" step="1" value="${line+1}" style="--fill:${line/19*100}%"></div>
 ${speed()}<button class="bare repeat ${loop?'on':''}" title="${loop?'取消单句循环':'单句循环'}" aria-label="单句循环" aria-pressed="${loop}" data-action="loop">${icon('loop',20)}<sub>${loop?'1':''}</sub></button></div>`
}
function playIssue(e){
 stopPlay()
 if(mode==='listen'){notify(e.message);updateListening()}
 else if(run){error=e.message;renderRun()}
}
function playLine(i,auto=false,from=0){
 stopPlay()
 line=i
 listened=false
 playing=auto?'all':'single'
 updateListening(true)
 MediaLab.play(url(line),saved.speed,()=>{
  if(loop||auto&&line<19){
   timer=setTimeout(()=>{
     if(loop)playLine(line,auto)
     else if(auto&&line<19)playLine(line+1,true)
     else{stopPlay();updateListening()}
   },CAST[lesson.id].gaps[line])
  }else{
   playing=''
   offset=0
   updateListening()
   if(auto&&line===19){listened=true;notify('听完了，可以开始跟读练习了')}
  }
 },from).catch(playIssue)
 if(auto&&!loop&&line<19)MediaLab.loadClip(url(line+1)).catch(()=>{})
}
function pauseListen(){
 const elapsed=MediaLab.position()
 stopPlay()
 offset=elapsed
 updateListening()
}
function choose(){
 view.scrollTop=0
 $('#desk').classList.remove('testing')
 cancel()
 run=null
 player.innerHTML=''
 view.className='work'
 view.innerHTML=`<div class="choose">
 <h2>你想扮演谁？</h2><p>先听搭档的语音，再录下你的回答。需要时可以查看字幕和提示。</p>
 <div class="roles">${['A','B'].map(r=>`<button class="role" data-role="${r}">${avatar(r)}
  <span><b>${esc(roleName(r))}</b><span>${esc(lesson.roles[r].slice(roleName(r).length).trim())}</span></span>
  <small>${r==='A'?'我先开口':'先听对方'} ${icon('next',15)}</small></button>`).join('')}</div>
 <p class="note">每个角色 10 轮 · 首次练习加载约 45 MB 的本地识别组件</p></div>`
}
function startRun(role,indices){
 $('#desk').classList.toggle('testing',role!=='practice')
 const ids=indices||lesson.lines.map((l,i)=>i).filter(i=>role==='practice'||lesson.lines[i].role===role)
 const pos=role==='practice'&&!indices?ids.indexOf(line):0
 run={role,ids,pos:Math.max(pos,0),points:{},aided:new Set(),retry:!!indices}
 setTurn(run.pos)
 MediaLab.ensureRecognizer()
}
function setTurn(pos){
 cancel()
 run.pos=pos
 line=run.ids[pos]
 showOther=hint=false
 heard=mode==='practice'||line===0
 renderRun()
 view.scrollTop=0
}
function engineLabel(){
 return ({idle:'录音仅在本机处理',loading:'正在加载本地识别组件 · 约 45 MB',ready:'本地识别已就绪 · 录音不上传',unavailable:'本地识别暂不可用 · 仅进行声学对比'})[MediaLab.engine]
}
function feedback(){
 if(!result) return ''
 const {total,sound,pace,word,transcript,missed,ratio}=result
 let tip='节奏和示范接近，试试不看字幕再说一遍。'
 if(ratio>1.42)tip='这遍比示范长，试着把相邻的小词连起来。'
 else if(ratio<.7)tip='这遍比示范短，留意有没有漏掉词尾或整段话。'
 else if(word!==null&&word<100&&!missed.length)tip='比示范多识别出了一些词，可以回放录音核对。'
 else if(word!==null&&missed.length)tip=mode==='test'&&!hint?'有些词没匹配上。可以先重听搭档，或打开提示对照。':'再听一下这些词的读法  '+esc(missed.slice(0,5).join(' · '))
 else if(sound<65)tip='用慢速再听一遍，模仿重读、停顿和句尾的语调。'
 const block=(n,l)=>`<div class="metric"><b>${n??'—'}</b><small>${l}</small></div>`
 return `<section class="feedback" aria-label="本轮得分">
  <div class="metrics"><div class="total"><b>${total}</b><small>参考分</small></div>
  ${block(sound,'发音相似')}${block(pace,'节奏')}${block(word,'单词匹配')}</div>
  ${transcript?`<p>听到你说 <span lang="en">${esc(transcript)}</span></p>`:'<p>未取得有效转写，本次只比较声音与节奏。</p>'}
  <p class="tip">${tip}</p></section>`
}
function renderRun(){
 const {role,ids,pos}=run
 const test=mode==='test',end=stage==='ending'
 const otherIndex=end?line+1:line-1
 const busy=['requesting','recording','analysing'].includes(stage)
 const last=pos===ids.length-1
 const hasEnding=test&&role==='A'&&line===18
 const other=lesson.lines[otherIndex]
 const partner=test&&other&&other.role!==role
 const current=host()
 const control=(key,on,off,action,style='secondary',ico='speaker',disabled=false)=>
    btn(action,playing===key?'stop':ico,playing===key?on:off,style,busy||disabled)
 view.className='work'
 let prompt=''
 if(partner){
   prompt=`<section class="partner"><div class="roleRow">${roleLabel(other.role)}
   <span>搭档${end?' · 结束语':''}</span>
   ${btn('otherText','eye',showOther?'收起字幕':'显示字幕','link right',!heard||busy)}
   </div><div class="partnerPlay">
   ${control('partner','停止播放',heard?'再听一次':'播放对方语音','partner',heard?'secondary':'primary','play')}
   ${!showOther?`<div class="soundwave ${playing==='partner'?'vibe':''}" aria-hidden="true">${Array.from({length:36},(_,i)=>`<i style="--bar:${4+Math.abs(Math.sin(i*.65)*Math.cos(i*.31))*22}px;--i:${i}"></i>`).join('')}</div>`:pair(other)}
   </div></section>`
 }else if(test){
   prompt=`<div class="opener">${icon('flag')}<span>由你开场，先根据上方场景说出第一句。</span></div>`
 }
 let content=''
 if(!end){
   const hidden=test&&!hint
   content=`<section class="learner">
    <div class="roleRow">${roleLabel(current.role)}<span>${test?'你':'示范'}</span>
     ${test?btn('hint','bulb',hint?'收起提示':'回答提示','link right',!heard||busy):
      (!result&&saved.scores[lesson.id]?.[line]!=null?'<span class="previous">上次 '+Number(saved.scores[lesson.id][line])+' 分</span>':'')}
    </div>
    ${hidden?`<p class="conceal">${heard?'轮到你了，试着用英语回应。':'先听完搭档的话，再录制回答。'}</p>`:pair(current)}
    <div class="tools">
     ${!hidden?control('model','停止示范','听示范','model','secondary','speaker'):''}
     ${recording?control('mine','停止回放','我的录音','mine','secondary','headphones'):''}
    </div>
    </section>${feedback()}`
 }
 const jump=test?`<span class="round">${end?'收尾':`第 ${pos+1} / ${ids.length} 轮`}</span>`:
   `<label class="pick"><select id="pick" aria-label="选择跟读句子" ${busy?'disabled':''}>${ids.map((n,i)=>`<option value="${i}" ${pos===i?'selected':''}>第 ${pad(n+1)} 句 ${run.points[n]!=null?'· '+run.points[n]+' 分':''}</option>`).join('')}</select>${icon('down',14)}</label>`
 view.innerHTML=`<div class="exercise"><div class="step">${jump}
 <div class="meter">${ids.map((n,i)=>`<i class="${run.points[n]!=null?'done':i===pos?'now':''}"></i>`).join('')}</div>
 ${speed()}${test?btn('choose','','换角色','link',busy):''}</div>
 ${prompt}${content}${error?`<p class="error" role="alert">${esc(error)}</p>`:''}</div>`
 let rec=btn('record','mic',recording?'重新录音':'开始录音','primary speak',!heard||!!playing)
 if(stage==='requesting')rec=btn('cancel','','等待授权 · 取消','secondary')
 if(stage==='recording')rec=`<button class="primary speak recording" data-action="finish">${icon('stop')}<span>结束录音</span><time id="seconds">00:00</time><i id="volume"></i></button>`
 if(stage==='analysing')rec=btn('', 'wave','正在评分…','primary speak',true)
 const pending=ids.filter(n=>n!==line&&run.points[n]==null)
 const nextLabel=test?(last?(hasEnding?'听结束语':'查看结果'):'下一轮')
   :!pending.length?'查看结果':last?'补练未读句':'下一句'
 const back=pos>0
 player.innerHTML=`<div class="workbar ${test?'test':''}">${end?
   btn('summary','check','查看结果','primary speak',!heard):
   `${!test?btn('prevRun','back','上一句','bare stepBack',busy||!back):''}
    ${rec}
    ${btn('nextRun','next',nextLabel,'bare stepNext',busy||!result)}`}
   </div><div class="privacy" id="privacy">${engineLabel()}</div>`
}
function playPart(type) {
 const same=playing===type
 stopPlay()
 error=''
 if(same){renderRun();return}
 const ending=stage==='ending'
 const data=type==='mine'?recording:url(type==='partner'?(ending?line+1:line-1):line)
 playing=type
 renderRun()
 MediaLab.play(data,type==='mine'?1:saved.speed,()=>{
   if(type==='partner')heard=true
   playing=''
   renderRun()
 }).catch(playIssue)
}
async function startRecording(){
 if(playing||!heard||stage)return
 error=''
 const id=++epoch
 const interrupted=()=>{
  if(id!==epoch)return
  clearInterval(clock)
  stage=''
  error='录音已中断，请检查麦克风后重试。'
  renderRun()
 }
 stage='requesting'
 renderRun()
 try{
  await MediaLab.record(level=>$('#volume')?.style.setProperty('--level',level),interrupted)
  if(epoch!==id||stage!=='requesting')return
  recording=result=null
  stage='recording'
  renderRun()
  const start=Date.now()
  clock=setInterval(()=>{
    elapsed=Math.floor((Date.now()-start)/1000)
    if($('#seconds'))$('#seconds').textContent='00:'+pad(elapsed)
    if(elapsed>=30)finishRecording()
  },180)
 }catch(e){
  if(epoch===id){stage='';error=e.message;renderRun();view.scrollTop=view.scrollHeight}
 }
}
async function finishRecording(){
 if(stage!=='recording')return
 const id=epoch
 clearInterval(clock)
 stage='analysing'
 renderRun()
 try{
   const buffer=await MediaLab.finish()
   if(id!==epoch)return
   recording=buffer
   const score=await MediaLab.evaluate(url(line),buffer,host().en)
   if(id!==epoch)return
   result=score
   run.points[line]=score.total
   saved.scores[lesson.id] ||= {}
   saved.scores[lesson.id][line]=score.total
   const day=saved.daily[dateKey()] ||= []
   const code=lesson.id+'-'+line
   if(!day.includes(code))day.push(code)
   save()
 }catch(e){
   if(id!==epoch)return
   error=e.message
 }
 stage=''
 renderRun()
 if(result||error)view.scrollTop=view.scrollHeight
}
function nextTurn(){
 if(!result||!run)return
 // Start anywhere in practice, then wrap to unfinished turns without repeating the completed ones.
 for(let step=1;step<run.ids.length;step++){
   const next=(run.pos+step)%run.ids.length
   if(run.points[run.ids[next]]==null){setTurn(next);return}
 }
 if(mode==='test'&&run.role==='A'&&line===18){
   cancel()
   showOther=heard=false
   stage='ending'
   playPart('partner')
 }else summary()
}
function summary(){
 cancel()
 const {ids,points,role,aided}=run
 const avg=Math.round(ids.reduce((sum,n)=>sum+points[n],0)/ids.length)
 const weakest=ids.slice().sort((a,b)=>points[a]-points[b]).slice(0,3)
 run.weakest=weakest
 run.finished=true
 view.className='work'
 view.innerHTML=`<div class="summary"><div class="medal">${icon('check',27)}</div>
 <h2>${mode==='test'?esc(roleName(role))+' 的测试':'跟读练习'}已完成</h2>
 <p>练习 ${ids.length} 句 <em>·</em> 平均 ${avg} 分 ${mode==='test'?`<em>·</em> 使用提示 ${aided.size} 轮`:''}</p>
 <div class="review"><b>建议复习</b>${weakest.map(n=>`<div>${avatar(lesson.lines[n].role)}<span lang="en">${esc(lesson.lines[n].en)}</span><strong>${points[n]} 分</strong></div>`).join('')}</div>
 </div>`
 view.scrollTop=0
 player.innerHTML=`<div class="finishbar">${btn('retry','redo','重练这几句','secondary')}
 ${mode==='test'?btn('choose','users','换角色测试','primary'):btn('test','users','角色测试','primary')}</div>`
 catalogList()
}
function handle(action,button){
 switch(action){
   case 'open': case 'menu':interruptMedia();drawer(true);break
   case 'close':drawer(false);break
   case 'help':interruptMedia();$('#info').showModal();break
   case 'dismiss':$('#info').close();break
   case 'filter':fav=!fav;catalogList();$('#list').scrollTop=0;break
   case 'resetSearch':fav=false;$('#search').value='';catalogList(true);break
   case 'star':{
     const id=lesson.id,add=!saved.star.includes(id)
     saved.star=add?[...saved.star,id]:saved.star.filter(x=>x!==id)
     save()
     hero()
     catalogList()
     notify(add?'已加入收藏':'已取消收藏')
     break
   }
   case 'single':{
     const i=Number(button.closest('[data-line]').dataset.line)
     if(i===line&&playing)pauseListen()
     else playLine(i,false,i===line?offset:0)
     break
   }
   case 'prev':case 'next':playLine(line+(action==='prev'?-1:1),playing==='all');break
   case 'all':
     if(playing)pauseListen()
     else playLine(line===19&&!offset?0:line,true,offset)
     break
   case 'loop':loop=!loop;updateListening();notify(loop?'已开启单句循环':'已关闭单句循环');break
   case 'model':case 'partner':case 'mine':playPart(action);break
   case 'hint':hint=!hint;if(hint)run.aided.add(line);renderRun();break
   case 'otherText':showOther=!showOther;renderRun();break
   case 'prevRun':setTurn(run.pos-1);break
   case 'nextRun':nextTurn();break
   case 'record':startRecording();break
   case 'cancel':cancel();renderRun();break
   case 'finish':finishRecording();break
   case 'summary':summary();break
   case 'choose':choose();break
   case 'retry':startRun(run.role,[...run.weakest].sort((a,b)=>a-b));break
   case 'test':switchTo('test');break
 }
}
document.addEventListener('click',event=>{
 const b=event.target.closest('button,[data-action]')
 if(!b||b.disabled)return
 if(b.dataset.id)lessonStart(Number(b.dataset.id))
 else if(b.dataset.mode&&b.dataset.mode!==mode)switchTo(b.dataset.mode)
 else if(b.dataset.role)startRun(b.dataset.role)
 else if(b.dataset.action)handle(b.dataset.action,b)
})
document.addEventListener('change',event=>{
 const el=event.target
 if(el.id==='display'){saved.subs=view.dataset.subs=el.value;save()}
 if(el.id==='speed'){
   saved.speed=Number(el.value)
   save()
   if(mode==='listen'&&playing)playLine(line,playing==='all',MediaLab.position())
   else if(playing&&playing!=='mine'){
     const type=playing
     stopPlay()
     playPart(type)
   }
 }
 if(el.id==='jump')playLine(Number(el.value)-1,playing==='all')
 if(el.id==='pick')setTurn(Number(el.value))
})
$('#search').addEventListener('input',()=>{catalogList();$('#list').scrollTop=0})
document.addEventListener('engine',()=>{if($('#privacy'))$('#privacy').textContent=engineLabel()})
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&document.body.classList.contains('open'))drawer(false)
 if(e.target.closest('input,select,button,dialog')||$('#info').open||document.body.classList.contains('open'))return
 if(e.code==='Space'&&mode==='listen'){e.preventDefault();handle('all')}
})
matchMedia('(max-width:800px)').addEventListener('change',()=>drawer(false))
function interruptMedia(){
 if(stage==='recording'||stage==='requesting'){
   cancel()
   error='已停止录音，请重新开始。'
   renderRun()
 }else if(playing){
   if(mode==='listen')pauseListen()
   else{stopPlay();renderRun()}
 }
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)interruptMedia()})
window.addEventListener('pagehide',interruptMedia)
save()
hero()
catalogList(true)
switchTo('listen')
})()
