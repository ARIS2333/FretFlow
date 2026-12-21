import {createPortal} from 'react-dom'
import {scaleMap} from './scale.mjs'
import React,{useState,useRef,useEffect} from 'react'
import './board.css'

const frets=Array.from({length:22},(_,i)=>i+1)
const strings=[1,2,3,4,5,6]
const edge=n=>58+1040*(1-2**(-n/12))/(1-2**(-22/12))
const x=n=>n?(edge(n-1)+edge(n))/2:33
const y=s=>16+24*(s-1)
const colors={root:'#dc5148',used:'#087c66',extra:'#deddd5',acc:'#ed8622',now:'#ffdb43'}
function Neck({map,current,preview,onNote}){
 const {markers,lo,hi}=map
 return <svg viewBox="0 0 1110 176" aria-label="22 品吉他指板，一弦在上">
 <defs>
  <linearGradient id="wood" x2="0" y2="1">
   <stop stopColor="#31201a"/><stop offset=".4" stopColor="#674432"/><stop offset="1" stopColor="#38231e"/>
  </linearGradient>
  <linearGradient id="steel"><stop stopColor="#7a736c"/><stop offset=".48" stopColor="#fff9eb"/><stop offset="1" stopColor="#8d877c"/></linearGradient>
  <pattern id="grain" width="510" height="39" patternUnits="userSpaceOnUse">
  {Array.from({length:18},(_,i)=><path key={i} d={`M0 ${2*i} q130 ${9*Math.sin(i)} 255 0 t255 0`} stroke={i%2?'#fff1bf':'#150905'} strokeOpacity={i%2?.06:.22} fill="none"/>)}
  </pattern>
 </defs>
 <rect x="54" y="3" width="1047" height="146" rx="4" fill="url(#wood)"/>
 <rect x="58" y="3" width="1040" height="146" fill="url(#grain)"/>
 <rect x={edge(Math.max(0,lo-1))} y="3" height="146" width={edge(hi)-edge(Math.max(0,lo-1))} fill="#73f5c5" opacity=".14"/>
 <rect x="52" y="3" width="7" height="146" fill="#e3d7bf"/>
 {frets.map(f=><g key={f}>
  <rect x={edge(f)-2} width="4" y="3" height="146" fill="url(#steel)"/>
  <text x={x(f)} y="169" textAnchor="middle" fontSize="13" fontWeight={f>=lo&&f<=hi?700:400} fill="#395453">{f}</text>
  {([3,5,7,9,15,17,19,21].includes(f)?[76]:f===12?[52,100]:[]).map(h=><circle key={h} cx={x(f)} cy={h} r="6" fill="#eddfbf"/>)}
 </g>)}
 {strings.map(s=><g key={s}>
  <text x="3" y={y(s)+4} fontSize="13" fill="#48605c">{s}</text>
  <path d={`M53 ${y(s)+2}H1101`} stroke="#231710" strokeWidth={1+s*.46}/>
  <path d={`M53 ${y(s)}H1101`} stroke="#d0ccc1" strokeWidth={.64+s*.46}/>
  <path d={`M53 ${y(s)-.45}H1101`} stroke="white" opacity=".58" strokeWidth=".55"/>
 </g>)}
 {markers.map(([s,f,label,oct,used,extra])=>{
   const id=s+'-'+f
   const active=preview===id||(!preview&&current?.[0]===s&&current[1]===f)
   const type=active?'now':label==='1'?'root':!used?'extra':label.length>1?'acc':'used'
   const ink=['now','extra','acc'].includes(type)?'#202d28':'white'
   const text=(extra?'额外指法 · ':'')+s+' 弦 '+f+' 品 · '+(oct>0?'高音 ':oct<0?'低音 ':'')+label+(used?' · 原谱':' · 补充')
   return <g key={id} role="button" tabIndex="0" aria-label={text} transform={`translate(${x(f)} ${y(s)})`}
     onClick={()=>onNote(s,f)} onKeyDown={e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();e.stopPropagation();onNote(s,f)}}}>
    <title>{text}</title>
    {active&&<circle r="15" fill="#ffdb4370"/>}
    {extra&&<circle r="13" fill="none" stroke="white" strokeDasharray="3 2"/>}
    <circle r="11.4" fill={colors[type]} stroke={active?'#fff5a4':'#ffffff88'} strokeWidth={active?2:1}/>
    <text textAnchor="middle" fontSize={label.length>1?12:15} fontWeight="bold" fill={ink} y={5-Math.sign(oct)*1.3}>{label}</text>
    {Array.from({length:Math.abs(oct)},(_,i)=><circle key={i} cx={(i-(Math.abs(oct)-1)/2)*4} cy={-8.2*Math.sign(oct)} r="1.45" fill={ink}/>)}
   </g>
 })}
 </svg>
}

export default function Board({data,tick,ctx,seek,barCount,jumpKey,axis,length,offset,tempo}){
 const [manual,pin]=useState(null),[open,expand]=useState(true),[preview,show]=useState(null)
 const timer=useRef(),wrap=useRef()
 const live=data.changes.findLast(([t])=>t<=tick)?.[1]||data.changes[0][1]
 const id=manual||live,map=data.maps[id]
 const [onlyUsed,setOnlyUsed]=useState(()=>localStorage.getItem('board.onlyUsed')==='true')
 const markers=React.useMemo(()=>{
   const all=scaleMap(map)
   return onlyUsed?all.filter(([, , , , used])=>used):all
 },[map,onlyUsed])
 const event=data.timeline.findLast(([t])=>t<=tick)
 const current=live===id&&event?.length>1?(event[3]&&tick-event[0]<.38?event[3]:event.slice(1,3)):null
 const start=data.changes.find(([,r])=>r===id)[0]
 useEffect(()=>()=>clearTimeout(timer.current),[])
 useEffect(()=>{
   const el=wrap.current
   if(el)el.scrollLeft=x((map.lo+map.hi)/2)*el.scrollWidth/1110-el.clientWidth/2
 },[id,open])
 const fret=current?.[1]
 useEffect(()=>{
   const el=wrap.current
   if(!el||manual||fret==null)return
   const pos=x(fret)*el.scrollWidth/1110
   if(pos-el.scrollLeft<16||pos-el.scrollLeft>el.clientWidth-16)
     el.scrollLeft=pos-el.clientWidth/2
 },[fret,manual,open])
 function audition(s,f){
   const c=ctx.current??=new AudioContext()
   c.resume()
   const osc=c.createOscillator(),gain=c.createGain(),t=c.currentTime
   osc.frequency.value=440*2**(([64,59,55,50,45,40][s-1]+f-69)/12)
   osc.setPeriodicWave(c.createPeriodicWave(new Float32Array(6),new Float32Array([0,1,.42,.19,.08,.04])))
   gain.gain.setValueAtTime(0,t)
   gain.gain.linearRampToValueAtTime(.24,t+.006)
   gain.gain.exponentialRampToValueAtTime(.0001,t+1.3)
   osc.connect(gain).connect(c.destination);osc.start();osc.stop(t+1.31)
   show(s+'-'+f);clearTimeout(timer.current);timer.current=setTimeout(()=>show(null),500)
 }
 const sections=React.useMemo(()=>{
   const parts=[]
   const keys=new Set()
   for(const [at,region] of data.changes){
     const key=data.maps[region].key
     if(parts.at(-1)?.key===key)continue
     keys.add(key)
     parts.push({at,key,color:[...keys].indexOf(key)%4})
   }
   return parts
 },[data])
 return <><div className="board">
  <div className="boardTop">
   <strong>指板地图　1 = {map.key}</strong>
   <button aria-pressed={!manual} onClick={()=>pin(null)}>自动跟随</button>
   {Object.entries(data.maps).map(([k,m],index)=><button key={k} aria-pressed={id===k} onClick={()=>{pin(k);expand(true)}} >把位 {index+1} · {m.key}<span>　{m.lo}–{m.hi} 品</span></button>)}
   <label className="onlyUsed"><input type="checkbox" checked={onlyUsed} onChange={e=>{
     setOnlyUsed(e.target.checked)
     localStorage.setItem('board.onlyUsed',String(e.target.checked))
   }}/>仅看原谱用音</label>
   <button className="fold" aria-expanded={open} onClick={()=>expand(!open)}>{open?'收起 ⌃':'展开 ⌄'}</button>
  </div>
  {open&&<>
   <div className="neck" ref={wrap}><Neck map={{...map,markers}} current={current} preview={preview} onNote={audition}/></div>
   <div className="boardInfo">
    <button onClick={()=>{seek(start);pin(null)}}>跳到第 {Math.floor(start/16)+1} 小节</button>
    <span><strong className="range">{map.lo}–{map.hi} 品　</strong>{map.tip}</span>
    <div>{['Do','原谱','补充','变化音','当前'].map((label,i)=>onlyUsed&&label==="补充"?null:<span key={label}><em style={{background:Object.values(colors)[i]}}/>{label}</span>)}</div>
   </div>
  </>}
 </div>
 {axis&&length>0&&createPortal(<nav className="keyMap" aria-label="调性分段">

  {sections.map(({at,key,color},i)=>{
    const end=sections[i+1]?.at??barCount*16
    const range=(Math.floor(at/16)+1)+'–'+Math.ceil(end/16)
    const startTime=i===0?0:offset+at*15/tempo
    const stopTime=i===sections.length-1?length:offset+end*15/tempo
    return <button style={{flexGrow:Math.max(0,stopTime-startTime)}} aria-label={key+' 调，第 '+range+' 小节'} key={at} className={'tone'+color}
      aria-current={tick>=at&&(tick<end||i===sections.length-1)?'step':undefined}
      title={'跳到第 '+(Math.floor(at/16)+1)+' 小节 · 1 = '+key}
      onClick={()=>{pin(null);jumpKey(at)}}>
      <strong>{key}</strong><span>{range}</span>
    </button>
  })}
 </nav>,axis)}</>
}
