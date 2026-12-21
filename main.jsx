import {useMemo} from 'react'
import Board from './Board'
import {guitar} from './guitar'
import React,{useState as state,useRef as ref,useEffect as effect} from 'react'
import {createRoot} from 'react-dom/client'
import {bars as originalBars} from './bars'
import originalNotes from './melody.json'
import './style.css'

const url=s=>'/files/'+s.split('/').map(encodeURIComponent).join('/')
const clock=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0')
const name=s=>s.split('/').pop()
function App(){
 const [songs,set]=state([]),[key,pick]=state(''),[q,search]=state('')
 const [collapsed,collapse]=state(()=>localStorage.getItem('library.collapsed')==='true')
 const label=collapsed?'展开曲库':'收起曲库'
 const [status,message]=state('正在读取曲库…')
 const current=songs.find(s=>s.file===key)
 const matches=songs.filter(s=>s.file.toLowerCase().includes(q.trim().toLowerCase()))
 function load(){
   fetch('/library').then(r=>r.json()).then(rows=>{
     set(rows.map(s=>{
       const folder=s.file.split('/').at(-2)||s.title
       const number=folder.match(/^\d+/)?.[0]
       return {...s,number,folder:folder.replace(/^\d+[-_ ]*/, '')}
     }).sort((a,b)=>Number(a.number??Infinity)-Number(b.number??Infinity)||a.file.localeCompare(b.file)))
     message('请将 GP 或 PDF 文件放入 Resource 并刷新曲库')
   }).catch(()=>message('曲库读取失败，请刷新重试'))
 }
 effect(load,[])
 if(!current)return <main className="home"><div className="catalog">
   <div className="brand"><i>♬</i> 弦间 · FretFlow</div>
   <div className="libraryHead"><h1>本地曲库 <small>{songs.length} 首</small></h1>
    <button onClick={load}>↻ 刷新曲库</button></div>
   <input type="search" aria-label="搜索曲库" placeholder="搜索编号或曲名" value={q} onChange={e=>search(e.target.value)}/>
   <div className="entries">{matches.map(s=><button key={s.file} onClick={()=>{search('');pick(s.file)}}>
     <span>{s.number?.padStart(3,'0')||'—'}</span>
     <strong>{s.title}{s.folder&&s.folder!==s.title&&<sub>{s.folder}</sub>}</strong>
     <span className={s.analyzed?"status done":"status"} title={s.analyzed?"检测到 .fretflow 文件夹":"未检测到 .fretflow 文件夹"}>{s.analyzed?"✓ 已分析":"待分析"}</span><span>›</span></button>)}</div>
   {!matches.length&&<p>{songs.length?'没有匹配的曲目':status}</p>}
 </div></main>
 return <><button className={'libraryToggle'+(collapsed?' closed':'')} title={label} aria-label={label}
 aria-expanded={!collapsed} aria-controls="library" onClick={()=>{
   localStorage.setItem('library.collapsed',String(!collapsed))
   collapse(!collapsed)
 }}>
 <svg width="19" height="19" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
 <rect x="1.5" y="2.5" width="17" height="15" rx="3"/><path d="M7 3v14"/>
 <path d={collapsed?'M11 7l3 3-3 3':'M14 7l-3 3 3 3'}/></svg>
 </button><aside id="library" hidden={collapsed}><h2><i>♬</i> 弦间</h2><button onClick={()=>{search('');pick('')}}>← 曲库首页</button><button onClick={load} title="重新扫描 Resource">↻</button>
 <input placeholder="搜索曲谱…" value={q} onChange={e=>search(e.target.value)}/>
 {matches.map(s=><button className={s===current?'song active':'song'} key={s.file} onClick={()=>pick(s.file)}>{s.title}<sub>{s.file.split('/').slice(0,-1).join('/')}</sub></button>)}
 </aside><Room key={current.file+current.version} s={current}/></>
}

function PickIcon({pick,legend=false}){
 const path=pick==='↓'?'M1 9V1H9V9H7.7V3.5H2.3V9Z':
            pick==='↑'?'M.5 1H2.5L5 7L7.5 1H9.5L5.5 9.5H4.5Z':'M1 4.3H9V5.7H1Z'
 return <svg aria-hidden="true" viewBox="0 0 10 10" width={legend?12:6} height={legend?12:6}
   x={legend?0:-3} y={legend?0:-12} fill="#1458bb"><path d={path}/></svg>
}

const HandMarks=React.memo(function HandMarks({page,rows,left,right}){
 return <svg className="hands" viewBox="0 0 481 680" preserveAspectRatio="none" aria-hidden="true">
   {originalBars.map(({p,y},i)=>p===page&&rows[i].map(([x,f,pick],j)=>
     <g key={i+'-'+j} transform={`translate(${x},${y})`}>
       {right&&<PickIcon pick={pick}/>}
       {left&&f&&<text fill="#a03b17" y="45">{f}</text>}
     </g>))}
 </svg>
})

function Room({s}){
 const [left,setLeft]=state(true),[right,setRight]=state(true)
 const known=s.file==='422-星降る海/星降る海.gp'&&s.pages===6
 const [pdf,fallback]=state(s.locked),[track,select]=state(s.locked?s.tracks[0]||'':'')
 const [time,tick]=state(0),[length,duration]=state(0),[playing,play]=state(false)
 const [speed,rate]=state(1),[click,metro]=state(false),[tempo,bpm]=state(known?101:120)
 const [offset,shift]=state(Number(localStorage.getItem(s.file+track)??(known?.38:0)))
 const [ready,enable]=state(false),[voices,list]=state([]),[voice,choose]=state(0)
 const [axis,setAxis]=state(null)
 const [zoom,setZoom]=state(()=>Number(localStorage.getItem('score.zoom'))||100)
 const anchor=ref(null)
 function resizeScore(value){
   const el=scroll.current
   anchor.current=[(el.scrollLeft+el.clientWidth/2)/el.scrollWidth,(el.scrollTop+el.clientHeight/2)/el.scrollHeight]
   localStorage.setItem('score.zoom',String(value))
   setZoom(value)
 }
 React.useLayoutEffect(()=>{
   const el=scroll.current
   if(!anchor.current)return
   const [x,y]=anchor.current
   el.scrollLeft=x*el.scrollWidth-el.clientWidth/2
   el.scrollTop=y*el.scrollHeight-el.clientHeight/2
   anchor.current=null
   if(playing)cursor.current?.scrollIntoView({block:'center',inline:'center'})
 },[zoom])
 const audio=ref(),host=ref(),api=ref(),ctx=ref(),cursor=ref(),scroll=ref()
 const [analysis,result]=state(null)
 const [board,loadBoard]=state(null)
 effect(()=>{
   if(!pdf||!s.pages)return
   const controller=new AbortController()
   fetch('/board/'+s.pdf.split('/').map(encodeURIComponent).join('/'),{signal:controller.signal})
     .then(r=>r.json()).then(loadBoard).catch(()=>{})
   return ()=>controller.abort()
 },[pdf])
 const bars=known?originalBars:analysis?.bars||[]
 const notes=known?originalNotes:analysis?.notes
 const aligned=useMemo(()=>board?.maps&&JSON.stringify(board.events)===JSON.stringify(notes),[board,notes])
 const defaultOffset=known?.38:analysis?.offset??0
 effect(()=>{
   if(!pdf||!s.pages||known)return
   const abort=new AbortController()
   fetch('/analysis/'+s.pdf.split('/').map(encodeURIComponent).join('/'),{signal:abort.signal})
     .then(r=>r.json()).then(data=>{
       result(data)
       if(data.bpm){bpm(data.bpm);shift(Number(localStorage.getItem(s.file+track)??data.offset))}
     }).catch(e=>{if(e.name!=='AbortError')result({error:'自动分析失败'})})
   return ()=>abort.abort()
 },[pdf,track])
 const beat=Math.max(0,(time-offset)*tempo/60),bar=Math.min(bars.length-1,Math.floor(beat/4+1e-8))
 const mapped=pdf&&bars.length>0&&!!track&&!/片段|示范/.test(track)
 const [gpBars,setGpBars]=state([])
 const count=mapped?bars.length:!pdf&&!track&&ready?gpBars.length:0
 const [first,setFirst]=state(1),[lastBar,setLastBar]=state(1),[loop,setLoop]=state(false)
 const looping=loop&&count>=lastBar
 const from=Math.max(0,offset+(first-1)*240/tempo)
 const until=offset+lastBar*240/tempo
 const loopEnd=looping&&mapped?lastBar*16:Infinity
 effect(()=>{
   if(!mapped||!looping)return
   const media=audio.current
   const restart=()=>{media.currentTime=from;tick(from)}
   restart()
   function checkEnd(){
     if(!media.paused&&media.currentTime>=until)restart()
   }
   function repeat(){
     if(from<media.duration){restart();media.play().catch(()=>play(false))}
   }
   media.addEventListener('ended',repeat)
   const timer=setInterval(checkEnd,20)
   return ()=>{clearInterval(timer);media.removeEventListener('ended',repeat)}
 },[mapped,looping,from,until])
 effect(()=>{
   const a=api.current
   if(!a||!ready||!gpBars.length||track||pdf)return
   if(!looping)return
   const startTick=gpBars[first-1].start
   a.playbackRange={startTick,endTick:gpBars[lastBar-1].end}
   a.isLooping=true
   a.tickPosition=startTick
   return ()=>{a.isLooping=false;a.playbackRange=null}
 },[looping,first,lastBar,gpBars,ready,track,pdf])
 const [mode,setMode]=state('mix'),[level,setLevel]=state(.7)
 effect(()=>{
   audio.current.muted=mapped&&mode==='solo'
   if(mapped&&playing&&mode!=='back'&&ctx.current)
     return guitar(ctx.current,audio.current,offset,tempo,level,notes,loopEnd)
 },[mapped,playing,mode,level,offset,tempo,speed,track,notes,loopEnd])
 effect(()=>{
   if(pdf)return
   const a=api.current=new window.alphaTab.AlphaTabApi(host.current,{
     core:{fontDirectory:'/at/font/',scriptFile:location.origin+'/at/alphaTab.min.js'},
     player:{playerMode:1,soundFont:'/at/soundfont/sonivox.sf2',scrollElement:scroll.current,enableCursor:true,enableUserInteraction:true}
   })
   a.error.on(()=>{fallback(true);select(s.tracks[0]||'')})
   a.scoreLoaded.on(score=>{bpm(score.tempo);list(score.tracks.map(t=>t.name))})
   a.playerReady.on(()=>{
     enable(true)
     if(a.tickCache&&a.score)setGpBars(a.score.masterBars.map(b=>{
       const start=a.tickCache.getMasterBarStart(b)
       return {start,end:start+b.calculateDuration()}
     }))
   })
   a.playerPositionChanged.on(e=>{
     if(!audio.current?.getAttribute('src')){tick(e.currentTime/1000);duration(e.endTime/1000)}
   })
   a.playerStateChanged.on(e=>{if(!audio.current?.getAttribute('src'))play(e.state===1)})
   a.load(url(s.file))
   return ()=>{api.current=null;a.destroy()}
 },[pdf])
 effect(()=>{
   audio.current.playbackRate=speed
   if(api.current){api.current.playbackSpeed=speed;api.current.metronomeVolume=click&&!track?1:0}
 },[speed,click,track,ready])
 effect(()=>{
   if(!playing||!track)return
   let id,last=-1,prev=-1
   function frame(){
     const t=audio.current.currentTime
     tick(t)
     if(api.current&&Math.abs(t-prev)>.04){api.current.timePosition=Math.max(0,t-offset)*1000;prev=t}
     const n=Math.floor((t-offset)*tempo/60)
     if(click&&n>=0&&last!==n){
       const c=ctx.current,o=c.createOscillator(),g=c.createGain()
       o.frequency.value=n%4?880:1320
       g.gain.setValueAtTime(.18,c.currentTime)
       g.gain.exponentialRampToValueAtTime(.001,c.currentTime+.055)
       o.connect(g).connect(c.destination);o.start();o.stop(c.currentTime+.06)
     }
     last=n;id=requestAnimationFrame(frame)
   }
   frame();return ()=>cancelAnimationFrame(id)
 },[playing,track,tempo,click,offset])
 effect(()=>{if(mapped)cursor.current?.scrollIntoView({block:'center',inline:'center',behavior:'smooth'})},[bar,mapped,aligned])
 effect(()=>()=>{ctx.current?.close()},[])
 function seek(t,exitLoop=false){
   if(looping&&mapped&&(t<from||t>=until)){
     if(exitLoop)setLoop(false)
     else t=from
   }
   if(track){audio.current.currentTime=Math.max(0,t);tick(Math.max(0,t))}
   if(api.current)api.current.timePosition=Math.max(0,t-(track?offset:0))*1000
 }
 function toggle(){
   if(!track)return api.current?.playPause()
   ctx.current??=new AudioContext();ctx.current.resume()
   if(playing)audio.current.pause()
   else {audio.current.playbackRate=speed;audio.current.play().catch(()=>alert('无法播放该音频'))}
 }
 const disabled=track?false:pdf||!ready
 effect(()=>{
   function key(e){if(e.code==='Space'&&!disabled&&!['INPUT','BUTTON','SELECT'].includes(e.target.tagName)){e.preventDefault();toggle()}}
   window.addEventListener('keydown',key);return ()=>window.removeEventListener('keydown',key)
 })
 function change(t){
   setLoop(false);setFirst(1);setLastBar(1)
   audio.current.pause();api.current?.stop();play(false);tick(0);duration(0);select(t)
   shift(Number(localStorage.getItem(s.file+t)??defaultOffset))
 }
 return <main><header><div><small>{pdf?'PDF 跟谱  /  GP 未解析':'GUITAR PRO'}</small><h1>{s.title}</h1></div>
 <div className="controls">
 {!pdf&&voices.length>1&&<select value={voice} onChange={e=>{choose(+e.target.value);api.current.renderTracks([api.current.score.tracks[+e.target.value]])}}>{voices.map((v,i)=><option key={i} value={i}>{v}</option>)}</select>}
 {mapped&&<>
 <select aria-label="演奏模式" value={mode} onChange={e=>setMode(e.target.value)}>
 <option value="mix">吉他＋伴奏</option><option value="solo">吉他独奏</option><option value="back">仅伴奏</option>
 </select>
 {mode!=='back'&&<label className="guitar-volume">吉他音量 <input type="range" min="0" max="1" step=".05" value={level} onChange={e=>setLevel(+e.target.value)}/></label>}
 </>}
 <select aria-label="音频文件" value={track} onChange={e=>change(e.target.value)}>
 {!pdf&&<option value="">谱内播放</option>}
 {s.tracks.map(t=><option key={t} value={t}>{name(t)}</option>)}</select>
 </div></header>
 {mapped&&aligned&&
   <Board axis={axis} length={length} offset={offset} tempo={tempo} barCount={bars.length} jumpKey={t=>seek(offset+t*15/tempo,true)} data={board} tick={beat*4+1e-8} ctx={ctx} seek={t=>seek(offset+t*15/tempo)}/>}
 {mapped&&(board?.status==='stale'||(board?.maps&&!aligned))&&<small>谱面或节奏已变化，请重新校对指板地图。</small>}
 {known&&board?.hands&&<div className="handSwitch">
 <strong>建议指法</strong>
 <label><input type="checkbox" checked={left} onChange={e=>setLeft(e.target.checked)}/>左手 <span>1 食 · 2 中 · 3 无名 · 4 小</span></label>
 <label><input type="checkbox" checked={right} onChange={e=>setRight(e.target.checked)}/>右手 <PickIcon legend pick="↓"/>下拨 <PickIcon legend pick="↑"/>上拨 <PickIcon legend pick="—"/>不拨</label>
 </div>}
 <section ref={scroll} style={{"--score-width":`min(${zoom}%, ${9.4*zoom}px)`,"--scale":zoom/100}}>
 {pdf?<>{!mapped&&<p>{s.pages?(analysis?.error||(!known&&!analysis?'正在分析六线谱和伴奏…':'当前音频没有同步标记')):'无法解析此 GP，且未找到同名 PDF'}</p>}
 {mapped&&analysis&&<p>自动跟谱 · {analysis.uncertain?'起拍和速度待核对':'恒速 4/4 拍'}{analysis.issues.length>0&&' · 以下小节已静音，待校对 ' +analysis.issues.join('、')}</p>}
 {Array.from({length:s.pages},(_,p)=><article key={p}>
 <img loading="lazy" src={'/page/'+p+'/'+s.pdf.split('/').map(encodeURIComponent).join('/')} alt={'第 '+(p+1)+' 页'}/>
 {known&&board?.hands&&(left||right)&&<HandMarks page={p} rows={board.hands} left={left} right={right}/>}
 {mapped&&bars.map(({p:page,x,y,w},i)=>page===p&&<div key={i} className={'measure '+(looping&&i>=first-1&&i<lastBar?'inLoop ':'')+(i===bar?'on':'')} ref={i===bar?cursor:null}
 style={{left:x/481*100+'%',top:(y-37)/680*100+'%',width:w/481*100+'%'}}
 onClick={e=>{const r=e.currentTarget.getBoundingClientRect();seek(offset+(i+(e.clientX-r.left)/r.width)*240/tempo)}}>
 {i===bar&&<b style={{left:Math.min(1,beat/4-i)*100+'%'}}/>}</div>)}</article>)}</>:<div className="gp" ref={host}/>}
 </section>
 <footer>{count>0&&<div className="repeatBars">
 <button aria-pressed={looping} onClick={()=>setLoop(!looping)}>↻ {looping?'关闭循环':'开启循环'}</button>
 <span>第</span>
 <select aria-label="起始小节" value={first} onChange={e=>{const n=+e.target.value;setFirst(n);setLastBar(Math.max(n,lastBar))}}>
 {Array.from({length:count},(_,i)=><option key={i} value={i+1}>{i+1}</option>)}</select>
 <span>至</span>
 <select aria-label="结束小节" value={lastBar} onChange={e=>setLastBar(+e.target.value)}>
 {Array.from({length:count-first+1},(_,i)=><option key={i} value={first+i}>{first+i}</option>)}</select>
 <span>小节</span>
 {mapped&&<button onClick={()=>{setFirst(bar+1);setLastBar(bar+1)}}>当前小节</button>}
 </div>}
 <audio ref={audio} src={track?url(track):undefined} onLoadedMetadata={e=>{duration(e.target.duration);e.target.playbackRate=speed}} onPlay={()=>play(true)} onPause={()=>play(false)}/>
 <div className="line">{clock(time)}<div className="timeAxis"><input aria-label="播放进度" type="range" min="0" step=".01" max={length} value={time} onChange={e=>seek(+e.target.value)}/><div ref={setAxis}/></div>{clock(length)}
 <div className="scoreZoom" role="group" aria-label="谱面缩放">
 谱面<button aria-label="缩小谱面" disabled={zoom<=75} onClick={()=>resizeScore(zoom-25)}>−</button>
 <button aria-label="恢复谱面原始大小" title="恢复 100%" onClick={()=>resizeScore(100)}>{zoom}%</button>
 <button aria-label="放大谱面" disabled={zoom>=250} onClick={()=>resizeScore(zoom+25)}>＋</button>
 </div></div>
 <div className="controls"><button onClick={()=>seek(0)}>↤</button><button className="start" disabled={disabled} onClick={toggle}>{playing?'Ⅱ':'▶'}</button>
 {mapped&&<strong>第 {bar+1} / {bars.length} 小节</strong>}
 <select aria-label="播放速度" value={speed} onChange={e=>rate(+e.target.value)}>{[.25,.5,.6,.7,.75,.8,.9,1,1.1,1.25,1.5].map(v=><option key={v} value={v}>{Math.round(v*100)}%</option>)}</select>
 <button className={click?'active':''} onClick={()=>metro(!click)}>节拍器 {click?'开':'关'}</button>
 {track&&<label>起拍 <input type="number" step=".05" value={offset} onChange={e=>{shift(+e.target.value);localStorage.setItem(s.file+track,e.target.value)}}/> 秒</label>}</div></footer></main>
}
createRoot(document.getElementById('root')).render(<App/>)
