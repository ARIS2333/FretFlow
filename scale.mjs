const tuning=[64,59,55,50,45,40]

// Choose one location per absolute pitch, favouring nearby original fingerings.
export function scaleMap({markers,lo,hi}){
 const groups=new Map()
 for(const m of markers){
   const pitch=tuning[m[0]-1]+m[1]
   if(!groups.has(pitch))groups.set(pitch,[])
   groups.get(pitch).push(m)
 }
 const result=[]
 for(const [pitch,locations] of groups){
   const [,,label,oct]=locations[0]
   const candidates=[...locations]
   if(label.length===1)tuning.forEach((base,i)=>{
     const fret=pitch-base
     if(fret>=lo&&fret<=hi&&!locations.some(m=>m[0]===i+1))
       candidates.push([i+1,fret,label,oct,false])
   })
   const cost=([,f,,,used])=>100*Math.max(lo-f,0,f-hi)+(used?0:10)+Math.abs(f-(lo+hi)/2)
   const primary=candidates.sort((a,b)=>cost(a)-cost(b))[0]
   result.push([...primary,false])
   for(const m of locations)if(m!==primary&&m[4])result.push([...m,true])
 }
 return result
}
