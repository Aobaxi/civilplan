const $=id=>document.getElementById(id)
const $$=(sel,from=document)=>Array.from(from.querySelectorAll(sel))
const colors=['#138575','#477ad0','#ce7834','#8565bc','#ad5164','#347b99','#637b46','#9b6a49']
const modes={nonrhythmic:'无节奏流水',fixed:'固定节拍流水',multiple:'成倍节拍流水'}
const color=j=>colors[j%colors.length]
const sum=arr=>arr.reduce((a,b)=>a+b,0)
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;')
const ic=(name,n=17)=>name?`<svg width="${n}" height="${n}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]||''}</svg>`:''
const btn=(act,ico,label='',hint='',cls='')=>`<button type="button" data-act="${act}" class="${cls} ${label?'':'icon'}" title="${esc(hint||label)}" aria-label="${esc(hint||label)}">${ic(ico)}${label?`<span>${esc(label)}</span>`:''}</button>`
const dot=j=>`<i class="dot" style="--bar:${color(j)}"></i>`
const fmt=(value,unit='天')=>`<b>${value}</b><small>${unit}</small>`
const last=a=>a[a.length-1]
const segName=(s,labels=p.labels)=>!String(s).endsWith('段')&&!labels.includes(s+'段')?s+'段':s
const ref=(p,t)=>p.labels.map((l,j)=>`<span>${dot(j)}${esc(t?segName(l):l)}</span>`).join('')
const cells=(arr,cls='')=>arr.map(x=>`<td class="${cls}">${x}</td>`).join('')
function setup(){
  $('nav').innerHTML=btn('plan','ChartGantt','进度计划')+btn('process','Calculator','计算过程')+btn('compare','Shuffle','顺序比选')+btn('cad','DraftingCompass','CAD 出图')
  $('actions').innerHTML=btn('undo','Undo2','','撤销 Ctrl+Z')+btn('redo','Redo2','','重做 Ctrl+Y')+btn('theme','Monitor','','外观')+'<i class="sep"></i>'+btn('files','FolderOpen','文件','工程文件','more')+btn('save','Save','保存','另存工程 Ctrl+S','outline')+btn('export','Download','导出','导出图纸或表格','primary more')
  $('modeIcon').innerHTML=ic('Layers3',15)
  $('modeArrow').innerHTML=ic('ChevronDown',14)
  $('zoom').innerHTML=btn('minus','Minus','','缩小时间轴')+btn('fit','Maximize','','适应宽度')+btn('plus','Plus','','放大时间轴')
  $('edtools').innerHTML=btn('paste','ClipboardPaste','粘贴','从 Excel 粘贴整表')+'<i class="sep"></i>'+btn('column','Columns3','新增段','在末尾增加施工段')+btn('row','Plus','新增工序','在末尾增加工序','outline')
  $('edfoot').innerHTML=`<span>${ic('GripVertical',14)} 拖动列头或行号换序</span><span>${ic('ClipboardPaste',14)} 选中单元格可粘贴多行数据</span>`
}
function summary(){
  $('count').textContent=p.processes.length+' 道工序　'+p.labels.length+' 个施工段'
  $('summary').innerHTML=`<div class="measure"><span>${ic('CalendarDays',16)} ${p.sheet?.start?'作业工期':'总工期'}</span>${fmt(r?r.days:'—')}</div>`
  $('draftIssue').hidden=storage
  $('draftIssue').textContent=conflict?'本机草稿已被其他窗口更新或无法读取。当前窗口已暂停自动保存，请另存 JSON 保留修改。':'当前环境未能保存草稿，请另存 JSON 保留修改。'
  $('alert').hidden=!!r
  if(!r)$('alert').innerHTML=ic('AlertTriangle')+esc(problem)+'。请调整节拍或切换流水方式。'
  $('legend').innerHTML=ref(p,true)
  $('legend').title=p.labels.map(l=>segName(l)).join('、')
  $('state').innerHTML=ic(storage?'Check':'AlertTriangle',14)+(!r?'修改未保存':storage?'草稿已保存':'草稿未保存')
  for(const a of ['save','export','process','compare','cad'])document.querySelector('[data-act="'+a+'"]').disabled=!r
  for(const a of ['undo','redo'])document.querySelector('[data-act="'+a+'"]').disabled=!(a==='undo'?undo:redo).length
}
function timeline(data,res,z=0,n=res.days,palette=null){
  const maxCols=210, unit=z<=0?Math.max(1,Math.ceil(n*Math.pow(1.45,-z)/Math.max(7,Math.floor((innerWidth*.92-(innerWidth<740?116:238))/(n>99?30:20))))):n<=maxCols?1:Math.ceil(n/maxCols)
  const ticks=Math.ceil(n/unit),weeks=unit===1?7:unit*4
  let header='',nums=''
  for(let i=0;i<n;i+=weeks){
    const len=Math.min(weeks,n-i)
    header+=`<span style="width:${100*len/n}%">${len<weeks*.37?'':unit===1?'第 '+(1+i/7)+' 周':(i+1)+'–'+(i+len)}</span>`
  }
  for(let i=0;i<ticks;i++)nums+=`<span class="${i*unit%weeks?'':'week'}" style="width:${100*Math.min(unit,n-i*unit)/n}%">${1+i*unit}</span>`
  const cols=n<=99?24:n<=210?30:48
  const min=Math.min(24000,z<=0?0:Math.max(210,ticks*cols*Math.pow(1.32,z)))
  const stretch=z>0?Math.pow(1.24,z)*100:100
  const rows=res.rows.map((row,i)=>{
    const start=row.segments[0].start,end=last(row.segments),span=end.start+end.duration-start
    return `<div class="track tr" data-pi="${row.pi}">
      <div class="frozen"><span class="index">${String(i+1).padStart(2,'0')}</span><b title="${esc(row.name)}">${esc(row.name)}</b><span>${span}</span></div>
      <div class="lane">${row.segments.map(s=>{
        const j=s.j,d=s.duration,range=`第 ${s.start+1} – ${s.start+d} 天`
        const description=`${row.name} · ${segName(data.labels[j],data.labels)}　${range}　共 ${d} 天`
        return `<button class="bar" data-i="${row.pi}" data-j="${j}" aria-label="${esc(description)}" style="--bar:${color(palette?palette[j]:j)};left:${100*s.start/n}%;width:${100*d/n}%"><span>${esc(segName(data.labels[j],data.labels))}</span><small>${d}天</small></button>`
      }).join('')}</div>
    </div>`
  }).join('')
  return `<div class="canvas" tabindex="0" aria-label="横道图时间轴"><div class="tracks" style="--stride:${100*unit/n}%;--week:${100*weeks/n}%;min-width:calc(var(--sticky) + ${min}px);width:${stretch}%">
    <div class="tr axis"><div class="frozen"><span class="index">序</span><b>工序 / 班组</b><span>天数</span></div><div class="ruler"><div>${header}</div><div>${nums}</div></div></div>${rows}
    </div></div>`
}
function draw(){
  const prev=$('drawing').firstElementChild, sy=prev?.scrollTop||0, sx=prev?.scrollLeft||0
  $('drawing').innerHTML=r?timeline(p,r,zoom):'<div class="empty">修正数据后，将在这里恢复横道图</div>'
  if(prev&&r){
    $('drawing').firstElementChild.scrollLeft=sx
    $('drawing').firstElementChild.scrollTop=sy
  }
  const z=$('zoom').querySelector('[data-act="fit"]')
  z.innerHTML=zoom?ic('Maximize',15)+'<span>适应</span>':'<span>自适应</span>'
  $('zoom').querySelector('[data-act="minus"]').disabled=zoom<=0
  $('zoom').querySelector('[data-act="plus"]').disabled=zoom>=6
  const end=r?last(p.processes).durations:[]
  $('steps').innerHTML=`<div class="heading"><h2>流水步距</h2>${r?btn('process','ArrowUpRight','查看计算','','link reverse'):''}</div>`+(r?
    `<div class="pairs">${r.steps.map((k,i)=>`<div><em>K${r.steps.length>1?'<sub>'+(i+1)+'</sub>':''}</em><span>${p.mode==='multiple'?'各工序节拍的最大公约数':esc(p.processes[i].name)+' '+ic('ArrowRight',14)+' '+esc(p.processes[i+1].name)}</span><strong>${k} 天</strong></div>`).join('')||'<p>单工序无需计算相邻工序步距。</p>'}</div>
    <div class="formula"><span>${p.mode==='nonrhythmic'?'步距之和 + 末工序工期':p.mode==='multiple'?'（施工段数 + 理论队数 − 1）× 步距':'（施工段数 + 工序数 − 1）× 节拍'}</span>
    <b>${p.mode==='nonrhythmic'?sum(r.steps)+' + '+sum(end):'('+p.labels.length+' + '+sum(r.crews)+' − 1) × '+p.processes[0].durations[0]/r.crews[0]} = ${r.days} 天</b></div>`:'<div class="empty">等待有效节拍</div>')
}
function renderSheet(){
  const x=$('sheet').scrollLeft,y=$('sheet').scrollTop
  const field=(i,j,v,desc)=>`<input value="${esc(v)}" data-i="${i}" data-j="${j}" ${i<0||j<0?'maxlength="48"':'inputmode="numeric"'} aria-label="${esc(desc)}" autocomplete="off" spellcheck="false">`
  $('sheet').innerHTML=`<table class="matrix" style="min-width:${270+p.labels.length*80}px"><thead><tr><th class="seq">序</th><th class="name">工序名称</th>${p.labels.map((l,j)=>`<th data-col="${j}"><div>${dot(j)}${field(-1,j,l,'施工段 '+(j+1)+' 名称')}<button title="施工段菜单 · 可拖动换序" draggable="true" data-act="col:${j}">${ic('ChevronDown',13)}</button></div></th>`).join('')}<th class="total">合计</th><th class="options"></th></tr></thead>
  <tbody>${p.processes.map((proc,i)=>`<tr data-row="${i}" data-pi="${i}"><td class="seq"><button title="拖动工序" draggable="true" data-act="row:${i}">${ic('GripVertical',14)}${i+1}</button></td><td class="name">${field(i,-1,proc.name,'工序 '+(i+1)+' 名称')}</td>${proc.durations.map((v,j)=>`<td>${field(i,j,v,proc.name+' · '+segName(p.labels[j])+' 天数')}</td>`).join('')}<td class="total" id="sum${i}">${sum(proc.durations)}</td><td class="options">${btn('row:'+i,'MoreHorizontal','','工序操作 '+(i+1))}</td></tr>`).join('')}</tbody></table>`
  $('sheet').scrollLeft=x;$('sheet').scrollTop=y
}
function report(){
  const names=p.processes.map(x=>esc(x.name)),m=p.labels.length,crew=sum(r.crews)
  const header=`<thead><tr><th>工序名称</th>${p.labels.map(l=>`<th>${esc(segName(l))}</th>`).join('')}<th>合计</th></tr></thead>`
  const table=`<div class="scroll"><table>${header}<tbody>${p.processes.map((a,i)=>`<tr><td>${names[i]}</td>${cells(a.durations)}<td>${sum(a.durations)}</td></tr>`).join('')}</tbody></table></div>`
  const steps=r.details.map(({left,right,diff,k},i)=>`<article><h3>K<sub>${i+1}</sub>　${names[i]} → ${names[i+1]}</h3>
    <div class="scroll"><table><thead><tr><th>施工段</th>${p.labels.map(l=>`<th>${esc(l)}</th>`).join('')}</tr></thead><tbody>
    <tr><td>前工序累加</td>${cells(left)}</tr><tr><td>后工序累加</td>${cells(right)}</tr>
    <tr><td>右移一位，首项补零</td>${cells([0,...right.slice(0,-1)])}</tr>
    <tr><td>相减</td>${diff.map(v=>`<td class="${v===k?'peak':''}">${v}</td>`).join('')}</tr></tbody></table></div>
    <p class="math">K<sub>${i+1}</sub> = max ( ${diff.join('，')} ) = ${k} 天</p></article>`).join('')
  const formula=p.mode==='nonrhythmic'?`T = ΣK + Σt<sub>末</sub> = ${r.steps.length?'('+r.steps.join(' + ')+') + ':''}(${last(p.processes).durations.join(' + ')})`:
    `T = (${m} + ${crew} − 1) × ${p.processes[0].durations[0]/r.crews[0]}`
  const detail=p.mode==='nonrhythmic'?(steps?'<p>将相邻两道工序的累加时间错位相减，最大差值为两道工序的最小开工间隔。</p>'+steps:'<p>只有一道工序，工期为各段天数之和。</p>'):
    p.mode==='fixed'?`<p>每个施工段的各道工序均耗时 ${p.processes[0].durations[0]} 天。相邻工序间隔一个节拍开工，${m} 段、${names.length} 道工序共需 ${m+names.length-1} 个节拍。</p>`:
    `<p>流水步距 K = gcd(${p.processes.map(a=>a.durations[0]).join(', ')}) = ${r.steps[0]} 天。按工序节拍除以 K 得各工序理论队数，班组在施工段之间轮换。</p>
    ${names.map((name,i)=>`<div>${name}　${p.processes[i].durations[0]} ÷ ${r.steps[0]} = ${r.crews[i]} 队</div>`).join('')}<p>理论合计 ${crew} 队，横道图只列出分配到任务的 ${r.rows.length} 队。</p>`
  return `<div class="report"><h2>${esc(p.title)} · 工期计算书</h2><p>${modes[p.mode]}，共 ${names.length} 道工序、${m} 个施工段。以下时间均以工作日序号计。${p.sheet?.start?'具体日历日期见 A3 进度计划图。':''}</p>
    ${table}<h2>流水步距计算</h2>${detail}<h2>总工期</h2><p class="math">${formula} = ${r.days} 天</p><h2>各工序开完工时间</h2>
    <div class="scroll"><table><thead><tr><th>工序 / 班组</th><th>开工</th><th>完工</th><th>作业天数</th></tr></thead><tbody>${r.rows.map(a=>`<tr><td>${esc(a.name)}</td><td>第 ${a.segments[0].start+1} 天</td><td>第 ${last(a.segments).start+last(a.segments).duration} 天</td><td>${sum(a.segments.map(s=>s.duration))}</td></tr>`).join('')}</tbody></table></div>
    <p>开工日从第 1 天起算。未计入节假日、养护、技术间歇、额外搭接和跨工序资源冲突。结果用于教学与初排。</p></div>`
}
function compare(){
  if(p.labels.length>8)return '<div class="paper empty">当前工程超过 8 段。请在节拍表中手动调整顺序，系统不会将未穷举的结果当作最优解。</div>'
  const opt=CivilEngine.optimize(p),candidate=CivilEngine.reorder(p,opt.order)
  const diff=r.days-opt.days,proposed=CivilEngine.plan(candidate)
  const changes=r.steps.map((v,i)=>v===proposed.steps[i]?'':`<span>${esc(p.processes[i].name)} → ${esc(p.processes[i+1].name)}　<b>${v} 天 → ${proposed.steps[i]} 天</b></span>`).filter(Boolean)
  const explanation=diff?`<div class="step-change">${changes.join('')}</div>`:''
  const show=(name,data,plan)=>`<article><div class="heading"><h2>${name}</h2><div class="order">${data.labels.map(l=>esc(segName(l,data.labels))).join('　→　')}</div><b>${plan.days} 天</b></div>${timeline(data,plan,0,r.days,data===candidate?opt.order:null)}</article>`
  return `<section class="paper comparisons"><div class="intro"><div><h2>${diff?'按段序调整，工期可缩短 '+diff+' 天':'当前顺序已达到最短工期'}</h2>
  <p>已枚举 ${opt.count.toLocaleString()} 种段序，${opt.ties.toLocaleString()} 种并列最短。保持每个施工段的各道工序用时不变，未约束进场次序、工作面与运输条件。</p>${explanation}</div>
  ${diff?btn('apply','Check','采用推荐顺序','','primary'):''}</div>${show('当前方案',p,r)}${diff?show('推荐方案',candidate,proposed):''}</section>`
}
