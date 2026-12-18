// All deliverables use the same schedule instance as the live chart.
const CivilOutput=(()=>{
  const clean=s=>String(s).replace(/[\u0000-\u001f\u007f]/g,' ')
  const xml=s=>clean(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
  function csv(p,result,detail){
    const rows=detail?[['工序或班组','施工段','开工日','完工日','工期（天）'],...result.rows.flatMap(r=>r.segments.map(s=>[r.name,p.labels[s.j],s.start+1,s.start+s.duration,s.duration]))]:
      [['工序名称',...p.labels],...p.processes.map(r=>[r.name,...r.durations])]
    return '\ufeff'+rows.map(row=>row.map(x=>{
      const v=clean(x)
      return '"'+(/^\s*[=+\-@]/.test(v)?"'":'')+v.replaceAll('"','""')+'"'
    }).join(',')).join('\r\n')
  }
  const units=s=>Array.from(s).reduce((a,c)=>a+(c.charCodeAt(0)>255?1:0.59),0)
  function note(r){return r.steps.length?'K = '+r.steps.join(' / ')+' 天':''}
  function dxf(p,r){
    const {days:T,rows}=r,n=rows.length
    if(T>5000)throw Error('逐日 DXF 最多支持 5000 天。工期更长时请导出明细表。')
    const W=Math.max(3,...rows.map(x=>units(x.name)*.32+.75)),H=n+1
    let id=0x1000
    const out=[]
    function entity(kind,layer,fields){
      out.push(0,kind,5,(id++).toString(16).toUpperCase(),330,blankDxf.owner,100,'AcDbEntity',8,layer,...fields)
    }
    function poly(layer,points,w){
      entity('LWPOLYLINE',layer,[100,'AcDbPolyline',90,points.length,70,0,43,w,...points.flatMap(([x,y])=>[10,x,20,y])])
    }
    function line(x,y,X,Y){entity('LINE','GRID',[100,'AcDbLine',10,x,20,y,30,0,11,X,21,Y,31,0])}
    function txt(s,x,y,size=.26,align=1){
      const v=clean(s).replaceAll('%','％').replaceAll('\\','＼')
      if(v)entity('TEXT','TEXT',[100,'AcDbText',10,x,20,y,30,0,40,size,1,v,7,'HZ',72,align,11,x,21,y,31,0,100,'AcDbText',73,2])
    }
    poly('FRAME',[[-W,0],[-W,H],[T,H],[T,0],[-W,0]],.035)
    txt('工序 / 天',-W/2,n+.5)
    for(let x=0;x<T;x++){line(x,0,x,H);txt(x+1,x+.5,n+.5,T>=1000?.21:.26)}
    for(let y=1;y<=n;y++)line(-W,y,T,y)
    rows.forEach((row,i)=>{
      const y=n-1-i
      txt(row.name,-W/2,y+.5,.27)
      row.segments.forEach(({j,start:x,duration:d})=>{
        const yy=y+.34+(j%2?.06:-.06)
        poly('BAR',[[x,yy],[x+d,yy]],.125)
        txt(p.labels[j],x+d/2,yy+.34,Math.min(.29,.9*d/Math.max(1,units(p.labels[j]))))
      })
    })
    txt(p.title,(T-W)/2,H+.62,Math.min(.42,(T+W)/Math.max(1,units(p.title))))
    txt(note(r),-W,-.55,.28,0)
    txt('T = '+T+' 天',T,-1.06,.31,2)
    return blankDxf.before+out.join('\n')+'\n'+blankDxf.after
  }
  function figure(p,r,bw=false){
    const {rows,days}=r,n=rows.length
    if(n>180||days>420)throw Error('单张图纸最多绘制 420 天、180 行。请改用 DXF 或导出明细。')
    const col=Math.max(24,Math.min(76,Math.floor(960/days)))
    const left=Math.max(166,Math.ceil(Math.max(...rows.map(row=>units(row.name)))*15+32))
    const margin=36,top=106,rowH=50,w=Math.max(740,left+col*days+margin*2),h=top+n*rowH+90
    const width=w-2*margin-left,step=width/days,ex=w-margin,end=top+n*rowH,ox=margin+left
    const parts=[]
    const line=(x,y,x2,y2,c='#adbac0',sw=1)=>parts.push(`<path d="M${x} ${y}L${x2} ${y2}" stroke="${c}" stroke-width="${sw}"/>`)
    const text=(s,x,y,sz=14,c='#172931',a='middle',bold=400)=>parts.push(`<text x="${x}" y="${y}" text-anchor="${a}" font-size="${sz}" font-weight="${bold}" fill="${c}">${xml(s)}</text>`)
    text(p.title,w/2,40,Math.min(24,(w-72)/Math.max(1,units(p.title))),'#15272e','middle',700)
    parts.push(`<rect x="${margin}" y="66" width="${ex-margin}" height="40" fill="${bw?'white':'#edf4f1'}"/>`)
    text('工序 / 天',margin+left/2,91)
    for(let j=0;j<days;j++){
      let x=ox+step*j
      line(x,66,x,end,j%7===0?'#849598':'#c7d0d1')
      text(j+1,x+step/2,91,days>99?10:12)
    }
    rows.forEach((row,i)=>{
      const y=top+i*rowH
      line(margin,y,ex,y)
      text(row.name,margin+left/2,y+30,14)
      row.segments.forEach(({j,start,duration})=>{
        const x=ox+start*step,len=duration*step
        const label=segName(p.labels[j],p.labels)
        if(bw)line(x,y+34+(j%2)*4,x+len,y+34+(j%2)*4,'#101010',4)
        else parts.push(`<rect x="${x+1}" y="${y+10}" width="${len-2}" height="30" rx="4" fill="${colors[j%colors.length]}"/>`)
        text(label,x+len/2,y+(bw?24:30),Math.min(14,(len-6)/Math.max(1,units(label))),bw?'#111':'white')
      })
    })
    parts.push(`<rect x="${margin}" y="66" width="${ex-margin}" height="${end-66}" fill="none" stroke="#304349" stroke-width="1.5"/>`)
    text(note(r),margin,end+32,Math.min(14,(w-230)/Math.max(1,units(note(r)))),'#27383a','start')
    text('总工期  '+days+' 天',ex,end+32,15,'#172931','end',700)
    text('CivilPlan  /  连续工作日',margin,end+63,12,'#5b6e78','start')
    const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" font-family="Microsoft YaHei UI, Microsoft YaHei, SimSun, sans-serif"><rect width="100%" height="100%" fill="white"/>${parts.join('')}</svg>`
    return {svg,w,h}
  }
  async function png(p,r,bw){
    const {svg,w,h}=figure(p,r,bw)
    const scale=Math.min(2.5,14500/w,14500/h,Math.sqrt(27000000/(w*h)))
    if(scale<.75)throw Error('图纸尺寸超出位图容量，请使用 DXF。')
    const img=new Image()
    img.src=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml'}))
    try{
      await img.decode()
      const canvas=document.createElement('canvas')
      canvas.width=Math.ceil(w*scale);canvas.height=Math.ceil(h*scale)
      canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height)
      const file=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'))
      if(!file)throw Error('无法生成位图')
      return file
    }finally{URL.revokeObjectURL(img.src)}
  }
  return {dxf,csv,png,figure}
})()
