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
 const current=songs.find(s=>s.file===key)||songs[0]
 function load(){fetch('/library').then(r=>r.json()).then(set)}
 effect(load,[])
 return <><aside><h2><i>♬</i> 弦间</h2><small>本地曲库　{songs.length}</small><button onClick={load} title="重新扫描 Resource">↻</button>
 <input placeholder="搜索曲谱…" value={q} onChange={e=>search(e.target.value)}/>
 {songs.filter(s=>s.file.toLowerCase().includes(q.toLowerCase())).map(s=><button className={s===current?'song active':'song'} key={s.file} onClick={()=>pick(s.file)}>{s.title}<sub>{s.file.split('/').slice(0,-1).join('/')}</sub></button>)}
 </aside>{current?<Room key={current.file+current.version} s={current}/>:<main>请将 GP 或 PDF 文件放入 Resource 并刷新曲库</main>}</>
}

function Room({s}){
 const known=s.file==='422-星降る海/星降る海.gp'&&s.pages===6
 const [pdf,fallback]=state(s.locked),[track,select]=state(s.locked?s.tracks[0]||'':'')
 const [time,tick]=state(0),[length,duration]=state(0),[playing,play]=state(false)
 const [speed,rate]=state(1),[click,metro]=state(false),[tempo,bpm]=state(known?101:120)
 const [offset,shift]=state(Number(localStorage.getItem(s.file+track)??(known?.38:0)))
 const [ready,enable]=state(false),[voices,list]=state([]),[voice,choose]=state(0)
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
 const beat=Math.max(0,(time-offset)*tempo/60),bar=Math.min(bars.length-1,Math.floor(beat/4))
 const mapped=pdf&&bars.length>0&&!!track&&!/片段|示范/.test(track)
 const [mode,setMode]=state('mix'),[level,setLevel]=state(.7)
 effect(()=>{
   audio.current.muted=mapped&&mode==='solo'
   if(mapped&&playing&&mode!=='back'&&ctx.current)
     return guitar(ctx.current,audio.current,offset,tempo,level,notes)
 },[mapped,playing,mode,level,offset,tempo,speed,track,notes])
 effect(()=>{
   if(pdf)return
   const a=api.current=new window.alphaTab.AlphaTabApi(host.current,{
     core:{fontDirectory:'/at/font/',scriptFile:location.origin+'/at/alphaTab.min.js'},
     player:{playerMode:1,soundFont:'/at/soundfont/sonivox.sf2',scrollElement:scroll.current,enableCursor:true,enableUserInteraction:true}
   })
   a.error.on(()=>{fallback(true);select(s.tracks[0]||'')})
   a.scoreLoaded.on(score=>{bpm(score.tempo);list(score.tracks.map(t=>t.name))})
   a.playerReady.on(()=>enable(true))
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
 effect(()=>{if(mapped)cursor.current?.scrollIntoView({block:'center',behavior:'smooth'})},[bar,mapped,aligned])
 effect(()=>()=>{ctx.current?.close()},[])
 function seek(t){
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
 <a href={url(s.file)} download>原谱 ↓</a></div></header>
 {mapped&&aligned&&
   <Board data={board} tick={beat*4} ctx={ctx} seek={t=>seek(offset+t*15/tempo)}/>}
 {mapped&&(board?.status==='stale'||(board?.maps&&!aligned))&&<small>谱面或节奏已变化，请重新校对指板地图。</small>}
 <section ref={scroll}>
 {pdf?<>{!mapped&&<p>{s.pages?(analysis?.error||(!known&&!analysis?'正在分析六线谱和伴奏…':'当前音频没有同步标记')):'无法解析此 GP，且未找到同名 PDF'}</p>}
 {mapped&&analysis&&<p>自动跟谱 · {analysis.uncertain?'起拍和速度待核对':'恒速 4/4 拍'}{analysis.issues.length>0&&' · 以下小节已静音，待校对 ' +analysis.issues.join('、')}</p>}
 {Array.from({length:s.pages},(_,p)=><article key={p}>
 <img loading="lazy" src={'/page/'+p+'/'+s.pdf.split('/').map(encodeURIComponent).join('/')} alt={'第 '+(p+1)+' 页'}/>
 {mapped&&bars.map(({p:page,x,y,w},i)=>page===p&&<div key={i} className={'measure '+(i===bar?'on':'')} ref={i===bar?cursor:null}
 style={{left:x/481*100+'%',top:(y-37)/680*100+'%',width:w/481*100+'%'}}
 onClick={e=>{const r=e.currentTarget.getBoundingClientRect();seek(offset+(i+(e.clientX-r.left)/r.width)*240/tempo)}}>
 {i===bar&&<b style={{left:Math.min(1,beat/4-i)*100+'%'}}/>}</div>)}</article>)}</>:<div className="gp" ref={host}/>}
 </section>
 <footer><audio ref={audio} src={track?url(track):undefined} onLoadedMetadata={e=>{duration(e.target.duration);e.target.playbackRate=speed}} onPlay={()=>play(true)} onPause={()=>play(false)}/>
 <div className="line">{clock(time)}<input type="range" min="0" step=".01" max={length} value={time} onChange={e=>seek(+e.target.value)}/>{clock(length)}</div>
 <div className="controls"><button onClick={()=>seek(0)}>↤</button><button className="start" disabled={disabled} onClick={toggle}>{playing?'Ⅱ':'▶'}</button>
 {mapped&&<strong>第 {bar+1} / {bars.length} 小节</strong>}
 <select aria-label="播放速度" value={speed} onChange={e=>rate(+e.target.value)}>{[.25,.5,.6,.7,.75,.8,.9,1,1.1,1.25,1.5].map(v=><option key={v} value={v}>{Math.round(v*100)}%</option>)}</select>
 <button className={click?'active':''} onClick={()=>metro(!click)}>节拍器 {click?'开':'关'}</button>
 {track&&<label>起拍 <input type="number" step=".05" value={offset} onChange={e=>{shift(+e.target.value);localStorage.setItem(s.file+track,e.target.value)}}/> 秒</label>}</div></footer></main>
}
createRoot(document.getElementById('root')).render(<App/>)
