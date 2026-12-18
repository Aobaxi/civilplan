// All paper coordinates in mm. The plot and CAD writer consume the same geometry.
const Sheets=(()=>{
  const sizes={FRAME:.7,BORDER:.5,MAJOR:.35,GRID:.18,FINE:.13,NOTE:.25,TEXT:.25,TITLE:.35,BAR:1,LEGEND:1,OFF:.18}
  const fields={job:36,contract:18,unit:38,name:32,number:16,rev:6,date:10,start:10,week:6,stops:600,note:68,basis:36}
  const two=x=>String(x).padStart(2,'0')
  const width=s=>Array.from(s).reduce((n,c)=>n+(c.codePointAt(0)>255?1:.61),0)
  const plus=(day,n)=>new Date(Date.parse(day+'T00:00:00Z')+86400000*n)
  const iso=d=>d.toISOString().slice(0,10)
  const valid=s=>/^\d{4}-\d\d-\d\d$/.test(s)&&+s.slice(0,4)>=1900&&+s.slice(0,4)<9999&&!isNaN(plus(s,0).getTime())&&iso(plus(s,0))===s
  function config(raw={}){
    if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('图签数据格式错误。')
    const m={}
    for(const [key,limit] of Object.entries(fields)){
      let v=raw[key]??''
      if(typeof v!=='string')throw Error('图签字段应为文本。')
      v=v.trim()
      if(v.length>limit||/[\u0000-\u001f]/.test(v))throw Error('请缩短图签文字，删除换行或制表符。')
      m[key]=v
    }
    if(m.date&&!valid(m.date)||m.start&&!valid(m.start))throw Error('请填写有效的日期。')
    if(!['','all','sun','both'].includes(m.week))throw Error('请选择工作日历。')
    m.week=m.week||'all'
    if(!m.start&&(m.week!=='all'||m.stops))throw Error('设置休息日之前，请先填计划起算日。')
    const stops=m.stops.split(/[,，、\s]+/).filter(Boolean)
    if(stops.some(d=>!valid(d)))throw Error('停工日期请用 YYYY-MM-DD，多个日期以逗号隔开。')
    m.stops=Array.from(new Set(stops)).sort().join(',')
    return m
  }
  function calendar(m,total,limit=1920){
    const dates=[],work=[],pause=new Set(m.stops.split(','))
    if(total>limit&&limit>1920)throw Error('超出日期明细的范围，请按阶段拆分工程。')
    if(total>limit)throw Error('超出 A3 逐日分幅范围，请按阶段拆分工程，或导出长卷 DXF。')
    while(work.length<total){
      if(dates.length>=limit)throw Error('含停工日的日历跨度超过 '+limit+' 天，请按阶段拆分工程。')
      const i=dates.length,day=m.start?plus(m.start,i):null
      if(day&&day.getUTCFullYear()>9999)throw Error('日期超出范围。')
      const date=day?iso(day):'',weekday=day?.getUTCDay()
      const off=!!day&&(pause.has(date)||m.week!=='all'&&weekday===0||m.week==='both'&&weekday===6)
      dates.push({date,off,num:day?day.getUTCDate():i+1})
      if(!off)work.push(i)
    }
    return {dates,work}
  }
  function build(p,r){
    const m=config(p.sheet),{dates,work}=calendar(m,r.days),span=dates.length
    const nx=Math.ceil(span/40),ny=Math.ceil(r.rows.length/10)
    const key=p.labels.some(s=>width(s)>1.8)||width(p.labels.join(' → '))>67
    const keys=key?Math.ceil(p.labels.length/24):0
    const count=nx*ny+keys
    if(count>48)throw Error('A3 图纸超过 48 张，请按阶段拆分工程。')
    const jobTitle=m.name||(/横道图|进度计划图/.test(p.title)&&p.title.length<=32?p.title:'施工进度计划横道图')
    const title=m.job||(p.title!==jobTitle&&p.title.length<=36?p.title:'')
    const display=i=>m.start?dates[i].date:'第 '+(i+1)+' 天'
    const cross=m.start&&m.start.slice(0,4)!==dates[span-1].date.slice(0,4)
    const short=i=>m.start?dates[i].date.slice(cross?2:5).replaceAll('-','/'):(i+1)
    const pages=[]
    for(let page=0;page<count;page++){
      const isKey=page>=nx*ny, xPage=page%nx,yPage=Math.floor(page/nx)
      const from=Math.ceil(xPage*span/nx),until=Math.ceil((xPage+1)*span/nx)
      const begin=Math.floor(yPage*r.rows.length/ny),end=Math.floor((yPage+1)*r.rows.length/ny)
      const items=[],number=(m.number||'')+(m.number&&count>1?'-'+two(page+1):'')
      const name=isKey?'施工段编号对照表':jobTitle
      const line=(x,y,x2,y2,layer='GRID')=>items.push({kind:'line',x,y,x2,y2,layer})
      const bar=(x,y,x2)=>items.push({kind:'bar',x,y,x2,y2:y,layer:'BAR'})
      const box=(x,y,X,Y,l='BORDER')=>{line(x,y,X,y,l);line(X,y,X,Y,l);line(x,Y,X,Y,l);line(x,y,x,Y,l)}
      function txt(text,x,y,h=3.2,w=40,align='middle',layer='TEXT'){
        text=String(text)
        if(text)items.push({kind:'text',x,y,text,h,w,align,layer})
      }
      const left=(s,x,y,h,w,layer='TEXT')=>txt(s,x,y,h,w,'start',layer)
      const cell=(s,a,b,y,h=3.1,layer='TEXT')=>txt(s,(a+b)/2,y,h,b-a-2,'middle',layer)
      const dashed=(x,t,b)=>{for(let y=t;y<b;y+=4.5)line(x,y,x,Math.min(y+3,b),'MAJOR')}
      const note=(s,x,y,w)=>left(s,x,y,3,w,'NOTE')
      const wrap=(s,limit)=>{const a=[''];for(const c of s){if(width(a[a.length-1]+c)>limit)a.push('');a[a.length-1]+=c}return a}
      box(25,10,410,287,'FRAME')
      for(const x of [210]){line(x,6,x,10,'MAJOR');line(x,287,x,291,'MAJOR')}
      for(const x of [25,410])line(x,148.5,x+(x===25?-4:4),148.5,'MAJOR')
      const top=217.5,tw=Math.min(302,Math.max(90,width(name)*7.7+12))
      txt(name,top,21.6,6.8,tw-6,'middle','TITLE')
      line(top-tw/2,27.4,top+tw/2,27.4,'BORDER')
      line(top-tw/2,28.6,top+tw/2,28.6,'GRID')
      left(modes[p.mode]+'    '+p.processes.length+' 道工序 / '+p.labels.length+' 个施工段',33,36,3.45,100)
      cell(m.start?(work[0]?'起算 '+m.start+'   首作业日 '+display(work[0])+'   完工 '+display(span-1):'计划开工  '+display(work[0])+'     计划完工  '+display(span-1)):'工期起算    第 1 天     至     第 '+r.days+' 天',136,298,36,3.5)
      txt('总工期   '+r.days+' 工作日'+(m.start?'  /  '+span+' 日历天':''),402,36,3.65,100,'end','TITLE')
      if(!isKey){
        const cols=[33,44,91,105,123,141],X=141,N=until-from,step=261/Math.ceil(span/nx),Xi=k=>X+(k-from)*step,right=Xi(until)
        const rows=r.rows.slice(begin,end),rh=124/rows.length
        const a=43,b=61,c=185
        line(33,a,right,a,'BORDER');line(33,c,right,c,'BORDER')
        line(right,a,right,b,'BORDER')
        if(until===span)dashed(right,b,c)
        else line(right,b,right,c,'BORDER')
        cols.forEach((x,j)=>line(x,a,x,c,j===0||x===X?'BORDER':'MAJOR'))
        line(33,b,right,b,'BORDER');line(X,52,right,52,'MAJOR')
        cell('序号',33,44,52)
        line(44,a,91,b,'MAJOR')
        cell('工序 / 班组',44,74,55.5,3.25)
        cell(m.start?'日期':'天数',70,91,48.1,3.15)
        cell('作业',91,105,49.6);cell('天数',91,105,54.5)
        cell('开工',105,123,49.6);cell('完工',123,141,49.6)
        for(const x of [105,123])cell(m.start?(cross?'年/月/日':'月 / 日'):'工作日',x,x+18,54.5,2.75)
        const group=i=>m.start?dates[i].date.slice(0,7):Math.floor(i/5)
        for(let i=from;i<until;){
          let j=i+1
          while(j<until&&group(j)===group(i))j++
          const len=Xi(j)-Xi(i)
          let label=m.start?group(i).replace('-',' 年 ')+' 月':j===i+1?'':'第 '+(i+1)+' ～ '+j+' 天'
          if(len<width(label)*2.75)label=m.start?Number(group(i).slice(-2))+'月':j===i+1?'':(i+1)+'–'+j
          cell(label,Xi(i),Xi(j),47.7,3.3)
          if(i!==from)line(Xi(i),a,Xi(i),52,'MAJOR')
          i=j
        }
        const gaps=Array.from({length:N+1},()=>[])
        for(let i=from;i<until;i++){
          const d=dates[i],x=Xi(i)
          const h=d.num>999?2.55:3.05
          txt(d.num,x+step/2,d.off?55:56.6,h,step-.8)
          if(d.off)txt('休',x+step/2,59,2.4,step-.6)
          if(i>from)line(x,52,x,b,group(i)!==group(i-1)?'MAJOR':'GRID')
        }
        rows.forEach((row,k)=>{
          const y=b+k*rh,cy=y+rh/2,seq=begin+k+1
          const first=work[row.segments[0].start],lastSeg=row.segments.at(-1),lastDay=work[lastSeg.start+lastSeg.duration-1]
          if(k)line(33,y,right,y,'MAJOR')
          cell(two(seq),33,44,cy,3.3)
          const names=wrap(row.name,14)
          names.forEach((s,j)=>cell(s,44,91,cy+(j-(names.length-1)/2)*Math.min(4.8,(rh-1)/names.length),Math.min(3.5,(rh-1.8)/names.length)))
          cell(row.segments.reduce((t,s)=>t+s.duration,0),91,105,cy,3.25)
          cell(short(first),105,123,cy,3.2);cell(short(lastDay),123,141,cy,3.2)
          let prev=null
          row.segments.forEach(({start,duration,j},idx)=>{
            const high=idx%2===0
            const sy=y+rh*(high?.44:.78)
            const hh=Math.min(3.35,rh*.224)
            const ty=sy-hh*.5-1.2
            let n=start
            while(n<start+duration){
              let z=n+1
              while(z<start+duration&&work[z]===work[z-1]+1)z++
              const lo=Math.max(from,work[n]),hi=Math.min(until,work[z-1]+1)
              if(hi>lo){
                const x=Xi(lo),u=Xi(hi),center=(x+u)/2
                const label=key?two(j+1):p.labels[j]
                const w=Math.min(u-x-.75,width(label)*hh*1.12)
                if(prev&&prev.hi===lo&&prev.y!==sy)line(x,prev.y,x,sy,'BORDER')
                bar(x,sy,u)
                txt(label,center,ty,hh,w,'middle','TITLE')
                for(let t=lo+1;t<hi;t++)if(Math.abs(Xi(t)-center)<w/2+.6)gaps[t-from].push([ty-hh*.6-.4,ty+hh*.6+.4])
                prev={hi,y:sy}
              }
              n=z
            }
          })
        })
        for(let t=1;t<N;t++){
          const i=t+from,x=Xi(i),l=group(i)!==group(i-1)?'MAJOR':i%5?'FINE':'GRID'
          let prev=b
          for(const [lo,hi] of gaps[t]){if(lo>prev)line(x,prev,x,lo,l);prev=hi}
          if(prev<c)line(x,prev,x,c,l)
        }
      }else{
        const base=(page-nx*ny)*24
        box(33,43,402,185)
        line(33,53,402,53,'MAJOR')
        for(let i=1;i<12;i++)line(33,53+i*11,402,53+i*11)
        line(217.5,43,217.5,185,'MAJOR')
        for(let side=0;side<2;side++){
          const x=33+side*184.5
          line(x+24,43,x+24,185)
          cell('代号',x,x+24,48);cell('施工段名称',x+24,x+184.5,48)
          for(let k=0;k<12;k++){
            const j=base+k+12*side
            if(j>=p.labels.length)break
            cell(two(j+1),x,x+24,58.5+11*k,3.3);left(p.labels[j],x+28,58.5+11*k,3.35,152)
          }
        }
      }
      const K=r.steps.length?(p.mode==='nonrhythmic'&&r.steps.length<=12?r.steps.join(' / '):p.mode==='nonrhythmic'?'合计 '+sum(r.steps):r.steps[0])+' 天':'单工序'
      const formula=p.mode==='nonrhythmic'?sum(r.steps)+' + '+sum(p.processes.at(-1).durations):'('+p.labels.length+' + '+sum(r.crews)+' - 1) × '+p.processes[0].durations[0]/r.crews[0]
      left((r.steps.length?'流水步距  K = ':'流水步距    ')+K,33,192,3.4,149)
      cell('T = '+formula+' = '+r.days+' 天',186,293,192,3.45,'TITLE')
      txt(isKey?'对应前 '+(nx*ny)+' 张进度图':'本页  '+display(from)+' 至 '+display(until-1)+'   /   第 '+(begin+1)+' 至 '+end+' 行',402,192,3.2,108,'end')
      line(33,198,402,198,'MAJOR')
      const order=p.labels.map((s,j)=>key?two(j+1):s).join(' → ')
      left('施工顺序    '+(width(order)>67?'按施工段编号递增，详见对照表':order),33,205,3.4,236)
      txt('日历    '+({all:'连续施工',sun:'周日休息',both:'周六、周日休息'}[m.week])+(m.stops?'，另设停工日':''),402,205,3.3,120,'end')
      left('编制依据    '+m.basis,33,215,3.2,174)
      if(!m.basis)line(54,217.8,202,217.8,'GRID')
      left('备注    '+m.note,212,215,3.15,190)
      if(!m.note)line(225,217.8,402,217.8,'GRID')
      line(25,224,410,224,'BORDER')
      // Legend and drawing notes, distinct from the unfilled approval cells.
      line(25,240,230,240,'MAJOR')
      left('图  例',33,232,3.7,20,'TITLE')
      line(58,232,77,232,'LEGEND');txt('1',67.5,228.4,2.5,8)
      left('作业线及段号',81,232,3.15,38)
      line(119,230.5,129,230.5,'LEGEND');line(129,230.5,129,234,'BORDER');line(129,234,139,234,'LEGEND')
      left('连续换段',143,232,3.15,29)
      dashed(172,227,237)
      left('计划完成界线',177,232,3.15,48)
      left('说  明',33,247,3.65,22,'TITLE')
      const notes=[
        '1. 开完工与作业天数按整行统计。K、T 以工作日计，日历天自起算日计。',
        key?'2. 线上的代号对应施工段编号对照表，编号按本版施工次序编排。':'2. 粗线端点按日格边界定位。上下错台区分施工段，不表示停工。',
        m.start?'3. 表头为日历日期，标“休”的日期不作业，跨休息日的作业线断开。':'3. 未指定日期，按连续工作日编排。开工日期及现场工作面需确认。',
        '4. 未计工序间技术间歇、资源冲突及额外搭接。工程使用前应逐项核定。'
      ]
      notes.forEach((s,j)=>note(s,33,255+j*8,191))
      // 180 x 63 mm title block. No assumed unit, drawing number or signatures.
      line(230,224,230,287,'BORDER')
      for(const y of [235,246,257,267,277])line(230,y,410,y,'MAJOR')
      const split=(x,y,b)=>line(x,y,x,b,'GRID')
      split(250,224,257);split(347,235,246);split(365,235,246)
      cell('编制单位',230,250,229.5);cell(m.unit,250,410,229.5,4.3,'TITLE')
      cell('工程名称',230,250,240.5);cell(title,250,347,240.5,3.6)
      cell('合同段',347,365,240.5);cell(m.contract,365,410,240.5,3.3)
      cell('图  名',230,250,251.5);cell(name,250,410,251.5,4.4,'TITLE')
      for(const x of [245,287,302,344,360])split(x,257,287)
      ;['编制','复核','审核','批准'].forEach((s,i)=>{
        const x=i%2?287:230,y=262+10*Math.floor(i/2)
        cell(s,x,x+15,y)
      })
      cell('图号',344,360,262);cell(number,360,410,262,3.35)
      cell('版次',344,360,272);cell(m.rev,360,410,272,3.35)
      cell('日期',230,245,282);cell(m.date,245,287,282)
      cell('图幅',287,302,282);cell('A3 横向',302,344,282)
      cell('图序',344,360,282);cell('第 '+(page+1)+' 张   共 '+count+' 张',360,410,282)
      pages.push({items,name,number,isKey})
    }
    return {pages,span,m,first:display(work[0]),last:display(span-1),key}
  }
  function svg(sheet){
    const a=['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 297" width="420mm" height="297mm" role="img" aria-label="A3 图纸" style="background:white">']
    for(const s of sheet.items){
      if(s.kind==='text'){
        const h=s.h*1.07,limit=width(s.text)*h>s.w?` textLength="${s.w}" lengthAdjust="spacingAndGlyphs"`:''
        const font=s.layer==='TITLE'?'SimHei, Microsoft YaHei, sans-serif':'FangSong, SimSun, serif'
        a.push(`<text x="${s.x}" y="${s.y+s.h*.36}" font-size="${h}" text-anchor="${s.align}" font-family="${font}" fill="black"${limit}>${esc(s.text)}</text>`)
      }else a.push(`<path d="M${s.x} ${s.y}L${s.x2} ${s.y2}" fill="none" stroke="black" stroke-width="${sizes[s.layer]}"/>`)
    }
    return a.join('')+'</svg>'
  }
  return {fields,config,calendar,build,svg}
})()
