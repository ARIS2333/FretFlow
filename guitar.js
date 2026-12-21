

// One monophonic lead voice. Schedule against the media clock in short windows
// so rate changes and seeks never leave queued notes behind.
export function guitar(context, media, offset, tempo, volume, notes, limit=Infinity) {
  const step = 15 / tempo
  const bus = context.createGain()
  bus.gain.value = volume * .36
  const amp = context.createWaveShaper()
  amp.curve = Float32Array.from({length:2049}, (_, i)=>Math.tanh(1.9*(i/1024-1)))
  const cabinet = context.createBiquadFilter()
  cabinet.frequency.value = 3800
  cabinet.Q.value = .45
  const echo = context.createDelay()
  echo.delayTime.value = .22
  const wet = context.createGain()
  wet.gain.value = .12
  amp.connect(cabinet).connect(bus).connect(context.destination)
  cabinet.connect(echo).connect(wet).connect(bus)
  const harmonics = [0,1,.43,.25,.12,.085,.035,.022,.014]
  const wave = context.createPeriodicWave(new Float32Array(harmonics.length),new Float32Array(harmonics))
  const hz = key => 440 * 2 ** ((key-69)/12)
  const sources = new Set()
  function pluck([,key,slide], start, duration, resume) {
    const voice = context.createOscillator()
    const gain = context.createGain()
    voice.setPeriodicWave(wave)
    voice.frequency.setValueAtTime(hz(resume?key:slide??key),start)
    voice.frequency.exponentialRampToValueAtTime(hz(key),start+Math.min(.064,duration*.32))
    const end = start+duration
    const vibrato = context.createOscillator()
    vibrato.frequency.value = 5.4
    const depth = context.createGain()
    depth.gain.setValueAtTime(0,start)
    depth.gain.linearRampToValueAtTime(17,start+.46)
    vibrato.connect(depth).connect(voice.detune)
    gain.gain.setValueAtTime(0,start)
    gain.gain.linearRampToValueAtTime(resume?.33:.72,start+.005)
    gain.gain.exponentialRampToValueAtTime(.44*Math.exp(-duration*.65),end)
    gain.gain.exponentialRampToValueAtTime(.0001,end+.055)
    voice.connect(gain).connect(amp)
    for(const node of [voice,vibrato]){
      sources.add(node)
      node.onended=()=>sources.delete(node)
      node.start(start)
      node.stop(end+.06)
    }
  }
  let next=-1,anchor=0
  function reset(){
    for(const node of sources) node.stop()
    sources.clear()
    next=-1
  }
  function schedule(){
    if(media.paused||media.seeking||media.readyState<3){reset();return}
    const speed=media.playbackRate, now=context.currentTime
    const at=(media.currentTime-offset)/step
    const origin=now-at*step/speed
    if(Math.abs(origin-anchor)>.075)reset()
    if(next<0){
      anchor=origin
      next=notes.findIndex(([pos])=>pos>at)
      next=next<0?notes.length-1:Math.max(0,next-1)
    }
    while(next<notes.length-1){
      const note=notes[next]
      if(note[0]>=limit)break
      const start=origin+note[0]*step/speed
      if(start>now+.16)break
      const end=origin+Math.min(limit,notes[++next][0])*step/speed
      if(note.length===1||end<now+.015)continue
      pluck(note,Math.max(start,now),end-Math.max(start,now),start<now-.08)
    }
  }
  media.addEventListener('seeking',reset)
  schedule()
  const timer=setInterval(schedule,35)
  return ()=>{
    clearInterval(timer)
    media.removeEventListener('seeking',reset)
    bus.disconnect()
    reset()
  }
}
