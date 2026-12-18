const host=window.chrome?.webview
const clone=x=>JSON.parse(JSON.stringify(x))
const KEY='civilplan.v2.1.'
const pref=(k,v)=>{try{if(v!==undefined)localStorage.setItem(KEY+k,v);return localStorage.getItem(KEY+k)}catch{return null}}
const sys=matchMedia('(prefers-color-scheme: dark)')
let theme=pref('theme')||'system',p,r,view='plan',problem='',zoom=0,storage=true,undo=[],redo=[],savePoint='',editing=null
let timer,submit,menuOrigin
let disk=pref('project'),conflict=false,restored=false,previous=''
function needsBackup(){
  return dirty()&&(!r||!storage||pref('project')!==disk)
}
function checkDraft(){
  if(pref('project')!==disk){
    storage=false;conflict=true
    summary()
  }
}
window.addEventListener('storage',e=>{if(!e.key||e.key===KEY+'project')checkDraft()})
function notify(s){
  $('toast').textContent=s;$('toast').hidden=false
  clearTimeout(timer);timer=setTimeout(()=>$('toast').hidden=true,3300)
}
function paint(mode=theme){
  theme=mode;pref('theme',theme)
  const names={light:['Sun','浅色'],dark:['Moon','深色'],system:['Monitor','跟随系统']}
  const node=document.querySelector('[data-act="theme"]')
  const [ico,text]=names[mode]||names.system
  node.innerHTML=ic(ico);node.title='外观 · '+text
  document.documentElement.dataset.theme=(mode==='system'?sys.matches:mode==='dark')?'dark':'light'
}
const validName=(s,n)=>{const x=s.trim();if(!x||x.length>n||/[\u0000-\u001f]/.test(x))throw Error('请检查名称是否为空、过长或含换行。');return x}
function checked(project){
  CivilEngine.plan(project)
  const name=validName
  const a={title:name(project.title||'未命名工程',80),mode:project.mode||'nonrhythmic',
    labels:project.labels?project.labels.map(v=>name(v,48)):project.processes[0].durations.map((_,i)=>String(i+1)),
    processes:project.processes.map(x=>({name:name(x.name,48),durations:x.durations.slice()}))}
  if(project.sheet!==undefined)a.sheet=Sheets.config(project.sheet)
  return a
}
function calculate(){
  try{
    validName(p.title,80)
    for(const s of p.labels)validName(s,48)
    for(const row of p.processes)validName(row.name,48)
    r=CivilEngine.plan(p);problem=''
  }
  catch(e){r=null;problem=e.message}
  if(r){
    const s=JSON.stringify(p)
    if(previous===s)return
    previous=s
    if(conflict||pref('project')!==disk){conflict=true;storage=false;return}
    storage=pref('project',s)===s
    if(storage)disk=s
  }
}
function render(){
  calculate()
  if(!r)view='plan'
  for(const id of ['plan','process','compare','cad']){
    $(id).hidden=id!==view
    document.querySelector('nav [data-act="'+id+'"]').setAttribute('aria-current',String(id===view))
    if(id!=='plan')$(id).replaceChildren()
  }
  $('mode').value=p.mode
  $('editTitle').innerHTML=`<h1>${esc(p.title)}</h1>${ic('Pencil',16)}`
  summary()
  if(view==='plan'){renderSheet();draw()}
  else if(view==='process')$('process').innerHTML=`<section class="paper calculation">${btn('print','Printer','打印 / 存为 PDF','','outline')}${report()}</section>`
  else if(view==='cad')drawCad()
  else $('compare').innerHTML=compare()
}
function jump(x){
  if(x!==view){sheetIndex=0;largeSheet=false}
  view=x;render();window.scrollTo(0,0)
}
function push(a,x){a.push(clone(x));if(a.length>80)a.shift()}
function change(next,msg=''){
  if(JSON.stringify(next)===JSON.stringify(p))return
  push(undo,p);redo=[];p=next;editing=null;render()
  if(msg)notify(msg)
}
function historyMove(back){
  const a=back?undo:redo;if(!a.length)return
  push(back?redo:undo,p);p=a.pop();editing=null;render()
}
function dirty(){return JSON.stringify(p)!==savePoint}
function openProject(data,fromFile=false){
  const next=checked(data)
  function apply(){
    const prev=clone(p)
    restored=false;p=next;undo=[prev];redo=[];zoom=0;editing=null
    if(fromFile)savePoint=JSON.stringify(p)
    else savePoint=''
    jump('plan')
    $('sheet').scrollLeft=0
    $('drawing').firstElementChild.scrollLeft=0
    notify('已载入 '+p.title)
  }
  if(restored||dirty()) ask('切换工程','当前草稿会被替换。需要保留时，请先另存工程文件。','切换工程',apply)
  else apply()
}
function dialog(title,html,confirm,fn,cancel='取消'){
  if($('dialog').open)$('dialog').close()
  $('dialog').classList.toggle('cad-modal',title==='图签与工作日历')
  $('dialog').innerHTML=`<div class="heading"><h2 id="prompt">${esc(title)}</h2>${btn('dismiss','X','','关闭')}</div><div class="content">${html}<div id="error" role="alert"></div></div><div class="foot">${confirm?btn('dismiss','',cancel,'','outline')+btn('confirm','',confirm,'','primary'):btn('dismiss','','知道了','','primary')}</div>`
  submit=fn;$('dialog').showModal()
  const first=$('dialog').querySelector('input,textarea')
  if(first){first.focus();first.select()}
}
const ask=(title,text,yes,fn)=>dialog(title,`<p>${esc(text)}</p>`,yes,fn)
function error(e){
  const message=e.message||String(e)
  if($('dialog').open)$('error').textContent=message
  else notify(message)
}
function menu(target,items){
  const box=$('pop');menuOrigin=target
  box.innerHTML=items.map(item=>typeof item==='string'?`<p>${esc(item)}</p>`:btn(...item)).join('')
  box.hidden=false
  const a=target.getBoundingClientRect(),w=box.offsetWidth,h=box.offsetHeight
  box.style.left=Math.max(8,Math.min(innerWidth-w-8,a.right-w))+'px'
  box.style.top=Math.max(8,a.bottom+h+8<innerHeight?a.bottom+5:a.top-h-6)+'px'
}
function popClose(){
  $('pop').hidden=true
}
function editMatrix(kind,i,action){
  const col=kind==='col',m=col?p.labels.length:p.processes.length
  if(action==='delete'&&m===1)throw Error('至少保留一道工序和一个施工段。')
  if((action==='insert'||action==='duplicate')&&m>=50)throw Error('每个工程最多 50 道工序、50 个施工段。')
  let next=clone(p)
  function apply(){
    const at=i+1
    if(action==='delete'){
      if(col){next.labels.splice(i,1);for(const row of next.processes)row.durations.splice(i,1)}
      else next.processes.splice(i,1)
    }else if(action==='insert'||action==='duplicate'){
      const copy=action==='duplicate'
      if(col){
        let n=m+1;while(next.labels.includes(String(n)))n++
        next.labels.splice(at,0,String(n))
        next.processes.forEach(row=>row.durations.splice(at,0,copy||p.mode!=='nonrhythmic'?row.durations[i]:1))
      }else{
        let n=m+1;while(next.processes.some(a=>a.name==='工序 '+n))n++
        next.processes.splice(at,0,{name:'工序 '+n,durations:copy?p.processes[i].durations.slice():p.labels.map(()=>p.mode==='fixed'?p.processes[0].durations[0]:1)})
      }
    }else{
      const j=action==='prev'?i-1:action==='next'?i+1:Number(action)
      if(j===i||j<0||j>=m)return
      const move=a=>a.splice(j,0,...a.splice(i,1))
      if(col){move(next.labels);next.processes.forEach(row=>move(row.durations))}
      else move(next.processes)
    }
    change(next)
    if(action==='insert'||action==='duplicate'){
      const q=$('sheet').querySelector(col?`input[data-i="-1"][data-j="${at}"]`:`input[data-i="${at}"][data-j="-1"]`)
      if(q){q.focus();q.select()}
    }
  }
  if(action==='delete')ask('删除'+(col?'施工段':'工序'),'将删除「'+(col?p.labels[i]:p.processes[i].name)+'」及其全部节拍，操作后可撤销。','删除',apply)
  else apply()
}
function matrixMenu(target,kind,i){
  const col=kind==='col',items=[],pre='edit:'+kind+':'+i+':'
  if(i>0)items.push([pre+'prev',col?'ArrowLeft':'ArrowUp',col?'向左移':'向上移'])
  if(i<(col?p.labels.length:p.processes.length)-1)items.push([pre+'next',col?'ArrowRight':'ArrowDown',col?'向右移':'向下移'])
  items.push([pre+'insert','Plus',col?'右侧插入施工段':'下方插入工序'],[pre+'duplicate','Copy','复制节拍'],[pre+'delete','Trash2',col?'删除施工段':'删除工序','','danger'])
  menu(target,items)
}
function parseRows(raw){
  if(typeof raw!=='string'||raw.length>200000)throw Error('表格过大，请检查数据。')
  const text=raw.replace(/^\ufeff/,'').replace(/\r\n?/g,'\n').replace(/\n+$/,'')
  const sep=text.includes('\t')?'\t':','
  let quote=false,cell='',row=[],rows=[]
  for(let i=0;i<=text.length;i++){
    let ch=i===text.length?'\n':text[i]
    if(quote&&ch==='"'&&text[i+1]==='"'){i++;cell+='"'}
    else if(ch==='"'&&(quote||!cell))quote=!quote
    else if(!quote&&(ch===sep||ch==='\n')){
      row.push(cell.trim());cell=''
      if(ch==='\n'){rows.push(row);row=[]}
    }else cell+=ch
  }
  if(quote||!rows.length||rows.length>51||rows.some(row=>row.length>51||row.length!==rows[0].length))throw Error('请检查引号和列数，最多 50 道工序、50 个施工段。')
  return rows
}
function days(v){
  if(!/^[1-9]\d{0,3}$/.test(v))throw Error('节拍必须是 1 至 9999 的整数。')
  return Number(v)
}
function whole(text,name=p.title){
  const [head,...rows]=parseRows(text)
  if(head.length<2||rows.length===0)throw Error('请提供列名和至少一行工序。')
  return checked({title:name,mode:'nonrhythmic',labels:head.slice(1),processes:rows.map(([name,...durations])=>({name,durations:durations.map(days)}))})
}
function pasteCells(text,i,j){
  const rows=parseRows(text),next=clone(p)
  if(i<0||i+rows.length>p.processes.length||j+rows[0].length>p.labels.length)throw Error('粘贴区域超出节拍表。请先增加行列，或使用「粘贴」整表导入。')
  rows.forEach((a,y)=>a.forEach((v,x)=>{
    const row=next.processes[i+y]
    if(j+x<0)row.name=v
    else row.durations[j+x]=days(v)
  }))
  change(checked(next),'已粘贴 '+rows.length+' 行数据')
}
function download(blob,name){
  const a=document.createElement('a')
  a.href=URL.createObjectURL(blob)
  a.download=name.replace(/[\\/:*?"<>|\x00-\x1f]/g,'_').slice(0,130)
  document.body.appendChild(a);a.click();a.remove()
  setTimeout(()=>URL.revokeObjectURL(a.href),60000)
  notify('已请求保存 '+a.download)
}
async function output(type){
  if(!r)throw Error('请先修正节拍表。')
  const data=checked(p),plan=r
  const file='CivilPlan-'+data.title
  const blob=(text,mime)=>new Blob([text],{type:mime+';charset=utf-8'})
  if(type==='save'){
    download(blob(JSON.stringify(data,null,2)+'\n','application/json'),file+'.json')
  }else if(type==='csv'||type==='details'){
    download(blob(type==='details'?dateDetails(data,plan):CivilOutput.csv(data,plan,false),'text/csv'),file+(type==='csv'?'-节拍.csv':'-进度明细.csv'))
  }else if(type==='roll')download(blob(CivilOutput.dxf(data,plan),'application/dxf'),file+'-工作日长卷.dxf')
  else if(type==='dxf'||type==='page-one'){
    const {pages}=Sheets.build(data,plan)
    if(type==='page-one'||pages.length===1){
      const i=type==='page-one'?sheetIndex:0
      download(blob(CadWriter.dxf(pages[i]),'application/dxf'),file+'-A3-'+String(i+1).padStart(2,'0')+'.dxf')
    }else download(drawingZip(pages),file+'-A3.zip')
  }
  else if(type==='png'||type==='bw')download(await CivilOutput.png(data,plan,type==='bw'),file+(type==='bw'?'-黑白':'')+'.png')
}
function preparePrint(){
  const page=$('paperPrint')
  page.replaceChildren()
  page.className=''
  if(view==='cad'&&r){
    try{printDrawing()}catch(e){page.textContent=e.message}
    return
  }
  if(!r){page.textContent='当前工程数据不完整，请修正节拍表后再打印。';return}
  const svg=r.days<=420&&r.rows.length<=180?CivilOutput.figure(p,r,true).svg:''
  page.innerHTML=svg+report()
  const heading=page.querySelectorAll('.report h2')
  const compact=svg&&r.rows.length<=5&&p.labels.length<=10&&r.details.length>0&&r.details.length<=3
  page.classList.toggle('compact',!!compact)
  if(compact){
    const split=heading[1]
    split.classList.add('next-page')
    split.before(heading[2],heading[2].nextElementSibling,heading[3],heading[3].nextElementSibling)
  }
  // Split wide reports in print only. Repeat the row caption for each block.
  for(const table of page.querySelectorAll('table')){
    const n=table.rows[0].cells.length
    if(n<=13)continue
    for(let j=1;j<n;j+=11){
      const copy=table.cloneNode(true)
      for(const row of copy.rows)for(let k=n-1;k>0;k--)if(k<j||k>=j+11)row.deleteCell(k)
      table.before(copy)
    }
    table.remove()
  }
}
window.addEventListener('beforeprint',preparePrint)
function printPage(){
  if(!r)throw Error('请先修正节拍表。')
  if(view==='cad')Sheets.build(p,r)
  preparePrint()
  window.print()
}
function decide(act,target){
  const [cmd,arg,index,value]=act.split(':')
  switch(cmd){
    case 'plan':case 'process':case 'compare':case 'cad':jump(cmd);break
    case 'sheet-settings':plotOptions();break
    case 'page-prev':case 'page-next':sheetIndex+=cmd==='page-prev'?-1:1;drawCad();break
    case 'page-size':largeSheet=!largeSheet;drawCad();break
    case 'plot-print':if(view!=='cad')jump('cad');printPage();break
    case 'report-print':if(view==='cad')jump('process');printPage();break
    case 'undo':case 'redo':historyMove(cmd==='undo');break
    case 'theme':menu(target,[['style:light','Sun','浅色'],['style:dark','Moon','深色'],['style:system','Monitor','跟随系统']]);break
    case 'style':paint(arg);break
    case 'files':menu(target,[['new','FilePlus2','新建工程'],['open','FolderOpen','打开 JSON / CSV'],['save','Save','另存工程 JSON'],'教学算例',...samples.map((s,i)=>['example:'+i,'BookOpen',s.title]),['help','CircleHelp','使用说明']]);break
    case 'example':openProject(samples[+arg]);break
    case 'open':$('file').click();break
    case 'new':dialog('新建工程',`<label>工程名称<input id="name" maxlength="80" value="未命名工程"></label><div class="fields"><label>工序数<input id="nr" value="4" type="number" min="1" max="50"></label><label>施工段数<input id="nc" value="4" type="number" min="1" max="50"></label></div><p>初始节拍为 1 天，可随时调整。新建后可撤销，替换前请另存重要工程。</p>`,'新建',()=>{
      const nr=days($('nr').value),nc=days($('nc').value)
      if(nr>50||nc>50)throw Error('工序和施工段各不超过 50。')
      const next=checked({title:$('name').value,processes:Array.from({length:nr},(_,i)=>({name:'工序 '+(i+1),durations:Array(nc).fill(1)}))})
      view='plan';zoom=0;change(next)
    });break
    case 'title':dialog('工程名称',`<input aria-label="工程名称" id="name" maxlength="80" value="${esc(p.title)}">`,'确定',()=>{
      const title=$('name').value.trim()
      if(!title)throw Error('请输入工程名称。')
      change({...p,title:validName(title,80)})
    });break
    case 'export':menu(target,[['cad','DraftingCompass','CAD 出图与图签'],['dxf','FileDown','A3 图纸 DXF'],['plot-print','Printer','A3 打印 / PDF'],['report-print','FileText','计算书 / 打印 PDF'],'工作日图表',['png','Image','彩色横道图 PNG'],['bw','Image','黑白横道图 PNG'],['roll','Ruler','长卷 DXF'],['csv','FileSpreadsheet','节拍表 CSV'],['details','ListChecks','进度明细 CSV']]);break
    case 'roll':case 'page-one':case 'save':case 'png':case 'bw':case 'csv':case 'details':case 'dxf':output(cmd).catch(error);break
    case 'minus':case 'plus':case 'fit':zoom=cmd==='fit'?0:Math.max(0,Math.min(6,zoom+(cmd==='plus'?1:-1)));draw();break
    case 'col':case 'row':if(arg!==undefined)matrixMenu(target,cmd,+arg);else editMatrix('row',p.processes.length-1,'insert');break
    case 'column':editMatrix('col',p.labels.length-1,'insert');break
    case 'edit':editMatrix(arg,+index,value);break
    case 'paste':dialog('粘贴整张节拍表',`<p>复制 Excel 单元格，保留首行施工段名和首列工序名。支持制表符或逗号分隔。导入后替换当前表格，按无节奏流水计算，可撤销。</p><textarea id="raw" spellcheck="false" aria-label="节拍数据" placeholder="工序名称　甲　乙　丙&#10;挖基坑　　4　 3　 5&#10;砌基础　　4　 5　 4"></textarea>`,'导入表格',()=>change({...whole($('raw').value),...(p.sheet?{sheet:p.sheet}:{})},'已更新节拍表'));break
    case 'apply':{
      const opt=CivilEngine.optimize(p)
      ask('确认更换施工顺序',`将按 ${opt.order.map(j=>p.labels[j]).join(' → ')} 施工，总工期 ${opt.days} 天。请确认现场允许调整段序，工序的先后关系保持不变。`,'允许换序并应用',()=>{
        view='plan';change(CivilEngine.reorder(p,opt.order),'已应用推荐顺序，可撤销')
      });break
    }
    case 'print':printPage();break
    case 'help':dialog('CivilPlan 2.1 · 使用说明',`<p><b>编排施工</b>　单击表格修改名称或天数。方向键切换天数，回车向下。点击行尾或列头菜单调整顺序，也可以拖动行号和列头箭头。点击图中进度条会定位到相应节拍。</p><p><b>三种排程</b>　固定节拍要求所有格相同，成倍节拍要求每行相同。修改这种排程的一格会联动相应范围，需逐格输入时先切到无节奏流水。</p><p><b>工程文件</b>　本机只记住最近的有效草稿，重要项目请用 Ctrl+S 导出 JSON，Ctrl+O 重新打开。Ctrl+Z 撤销，Ctrl+Y 重做。UTF-8 CSV 支持首行段名、首列工序名，按无节奏流水导入。</p><p><b>图纸</b>　连续工作日从第 1 天开始。PNG 最多 420 天、180 行，长卷 DXF 最多 5000 天。CAD 出图页可填图签和日历，Ctrl+P 打印 A3 图纸，其他页面打印计算书。分幅图纸每张最多 40 天、10 行，整套最多 48 张。用于初排与教学。</p>`);break
    case 'dismiss':$('dialog').close();break
    case 'confirm':submit?.();if($('dialog').open)$('dialog').close();break
  }
}
