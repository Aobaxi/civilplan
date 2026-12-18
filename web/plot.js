// One sheet per DXF. ZIP "store" keeps multi-sheet sets completely offline.
function drawingZip(sheets){
  const encoder=new TextEncoder(),entries=[],contents=[]
  const crcTable=Uint32Array.from({length:256},(_,n)=>{
    for(let j=0;j<8;j++)n=(n>>>1)^((n&1)?0xedb88320:0)
    return n
  })
  const header=length=>{
    const a=new Uint8Array(length),v=new DataView(a.buffer)
    return {a,u:(i,n)=>v.setUint16(i,n,true),d:(i,n)=>v.setUint32(i,n,true)}
  }
  let offset=0,central=0
  sheets.forEach((s,i)=>{
    const name=encoder.encode('A3-'+String(i+1).padStart(2,'0')+'.dxf'),data=encoder.encode(CadWriter.dxf(s))
    let c=0xffffffff
    for(const b of data)c=crcTable[(c^b)&255]^(c>>>8)
    const local=header(30),record=header(46)
    local.d(0,0x04034b50);local.u(4,20);local.u(12,0x21)
    local.d(14,~c);local.d(18,data.length);local.d(22,data.length);local.u(26,name.length)
    record.d(0,0x02014b50);record.u(4,20);record.a.set(local.a.subarray(4),6);record.d(42,offset)
    entries.push(record.a,name);contents.push(local.a,name,data)
    offset+=30+data.length+name.length;central+=46+name.length
  })
  const end=header(22)
  end.d(0,0x06054b50);end.u(8,sheets.length);end.u(10,sheets.length);end.d(12,central);end.d(16,offset)
  return new Blob([...contents,...entries,end.a],{type:'application/zip'})
}
let sheetIndex=0,largeSheet=false
function drawCad(){
  const area=$('cad')
  let plot
  try{plot=Sheets.build(p,r)}catch(e){
    area.innerHTML=`<div class="paper empty"><p>${esc(e.message)}</p>${btn('sheet-settings','Settings2','出图设置','','outline')} ${btn('roll','DraftingCompass','导出长卷 DXF','','outline')}</div>`
    return
  }
  const {pages,first,last,m,span}=plot,n=pages.length
  sheetIndex=Math.min(n-1,Math.max(0,sheetIndex))
  const buttons=btn('sheet-settings','Settings2','图签与日历','','outline')+btn('plot-print','Printer','打印 / PDF','','outline')+btn('dxf','FileDown',n===1?'导出 DXF':'导出全套 DXF','','primary')
  area.innerHTML=`<section class="paper printdesk">
    <div class="heading"><h2>A3 横向图纸</h2><span class="cadmeta">420 × 297 mm　·　布局 1∶1</span><div class="tools">${buttons}</div></div>
    <div class="cadbar">
      <span>${ic('CalendarDays',16)} ${m.start&&first!==m.start?'起算 '+esc(m.start)+'，首作业日 ':''}${esc(first)} 至 ${esc(last)}　${m.start?span+' 日历天，含 '+(span-r.days)+' 天停工':'未指定日期，按连续工作日编排'}</span>
      <div class="tools">${n>1?btn('page-prev','ChevronLeft','','上一张')+'<span>'+(sheetIndex+1)+' / '+n+'</span>'+btn('page-next','ChevronRight','','下一张')+btn('page-one','Download','下载本张'):''}
      ${btn('page-size',largeSheet?'Minimize':'Expand',largeSheet?'适应宽度':'放大查看')}</div>
    </div>
    <div class="cadstage${largeSheet?' magnified':''}">${Sheets.svg(pages[sheetIndex])}</div>
    <div class="cadfoot">${ic('Info',15)}<span>${m.unit&&m.number&&m.date&&m.job&&m.basis?'打印前核对图号、版次和编制依据。':'图签有留白，送审前请补齐工程资料和编制依据。'}签审栏留给责任人签署。${plot.key?'段号详见末尾对照表。':''}${n>1?'全部图纸按图序打包为 ZIP。':''}</span></div>
    </section>`
  if(n>1){
    area.querySelector('[data-act="page-prev"]').disabled=sheetIndex===0
    area.querySelector('[data-act="page-next"]').disabled=sheetIndex===n-1
  }
}
function plotOptions(){
  const m=Sheets.config(p.sheet)
  const field=(key,label,hint='',type='text',wide=false)=>`<label ${wide?'class="wide"':''}>${label}<input type="${type}" maxlength="${Sheets.fields[key]}" data-field="${key}" value="${esc(m[key])}" placeholder="${esc(hint)}"></label>`
  dialog('图签与工作日历',`<div class="cadform">
    ${field('job','工程名称','未填时沿用工程标题或留白')}${field('contract','合同段','按合同填写')}
    ${field('name','图名','默认采用横道图名称')}${field('unit','编制单位')}
    ${field('number','图号','多张时附加序号')}${field('rev','版次')}
    ${field('date','制图日期','','date')}${field('basis','编制依据','文件名称或编号')}
    ${field('start','计划起算日','','date')}
    <label>每周安排<select data-field="week">${[['all','连续施工'],['sun','周日休息'],['both','周六、周日休息']].map(([key,v])=>`<option value="${key}" ${key===m.week?'selected':''}>${v}</option>`).join('')}</select></label>
    ${field('stops','另设停工日','YYYY-MM-DD，多个日期以逗号隔开','text',true)}
    ${field('note','图上备注','简述适用范围、变更或现场条件','text',true)}
    </div><p>日历对所有工序生效。休息日顺延日历完工日期，节拍和步距仍按工作日计。图纸资料随工程 JSON 保存。</p>`,'更新图纸',()=>{
      const fields=Object.fromEntries($$('#dialog [data-field]').map(a=>[a.dataset.field,a.value]))
      const sheet=Sheets.config(fields)
      if(sheet.start&&r.days<=1920)Sheets.calendar(sheet,r.days)
      sheetIndex=0
      change({...p,sheet})
    })
}
function printDrawing(){
  const {pages}=Sheets.build(p,r)
  $('paperPrint').className='cadprint'
  $('paperPrint').innerHTML='<style media="print">@page{size:420mm 297mm;margin:0}</style>'+pages.map(s=>'<section>'+Sheets.svg(s)+'</section>').join('')
}
function dateDetails(data,plan){
  const csv=CivilOutput.csv(data,plan,true)
  if(!data.sheet?.start)return csv
  const {dates,work}=Sheets.calendar(data.sheet,plan.days,50000)
  const lines=csv.split('\r\n')
  lines[0]+=',"计划开工日期","计划完工日期"'
  let i=0
  for(const row of plan.rows)for(const s of row.segments){
    lines[++i]+=',"'+dates[work[s.start]].date+'","'+dates[work[s.start+s.duration-1]].date+'"'
  }
  return lines.join('\r\n')
}
