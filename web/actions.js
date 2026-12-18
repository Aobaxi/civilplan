let dragFrom=null
const guarded=fn=>(...args)=>{try{fn(...args)}catch(e){error(e)}}
function focusCell(i,j){
  const cell=$('sheet').querySelector(`input[data-i="${i}"][data-j="${j}"]`)
  if(cell){cell.focus();cell.select()}
}
document.addEventListener('click',guarded(e=>{
  const target=e.target.closest('[data-act]')
  const same=target&&menuOrigin===target&&!$('pop').hidden
  popClose()
  if(target){if(!same)decide(target.dataset.act,target);return}
  const bar=e.target.closest('.bar')
  if(bar&&view==='plan')focusCell(bar.dataset.i,bar.dataset.j)
}))
$('file').addEventListener('change',async e=>{
  const file=e.target.files[0];e.target.value=''
  if(!file)return
  try{
    if(file.size>1024*1024)throw Error('只接受小于 1 MB 的 JSON 或 UTF-8 表格。')
    const text=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer())
    const isJson=/\.json$/i.test(file.name)
    openProject(isJson?JSON.parse(text):whole(text,file.name.replace(/\.[^.]+$/,'').slice(0,80)),isJson)
  }catch(err){notify(err instanceof SyntaxError?'JSON 文件格式错误，当前工程未改动。':'无法打开。'+err.message)}
})
$('mode').onchange=e=>{
  const mode=e.target.value
  change({...p,mode})
  if(mode!=='nonrhythmic')notify(mode==='fixed'?'修改一格节拍会同步整张表':'修改一格节拍会同步所在行')
}
$('sheet').addEventListener('focusin',e=>{
  if(!e.target.matches('input'))return
  editing=null
  e.target.select()
  const {i,j}=e.target.dataset
  for(const a of $$('.bar'))a.classList.toggle('picked',a.dataset.i===i&&a.dataset.j===j)
})
$('sheet').addEventListener('focusout',e=>{
  editing=null
  $$('.picked').forEach(a=>a.classList.remove('picked'))
})
$('sheet').addEventListener('input',e=>{
  const el=e.target
  if(!el.matches('input'))return
  if(editing!==el){push(undo,p);editing=el;redo=[]}
  const i=+el.dataset.i,j=+el.dataset.j
  if(i<0)p.labels[j]=el.value
  else if(j<0)p.processes[i].name=el.value
  else{
    const v=/^[1-9]\d{0,3}$/.test(el.value)?Number(el.value):0
    const sync=p.mode!=='nonrhythmic'
    p.processes.forEach((row,rowIndex)=>{
      if(i!==rowIndex&&p.mode!=='fixed')return
      if(sync)row.durations.fill(v)
      else row.durations[j]=v
      $('sum'+rowIndex).textContent=row.durations.every(Boolean)?sum(row.durations):'—'
    })
    if(sync)for(const node of $$('tbody input',$('sheet'))){
      if(node!==el&&+node.dataset.j>=0&&(p.mode==='fixed'||+node.dataset.i===i))node.value=el.value
    }
  }
  calculate()
  el.setAttribute('aria-invalid',String(!r))
  if(r)$$('[aria-invalid="true"]',$('sheet')).forEach(x=>x.removeAttribute('aria-invalid'))
  summary();draw()
  for(const b of $$('.bar'))b.classList.toggle('picked',b.dataset.i===String(i)&&b.dataset.j===String(j))
})
$('sheet').addEventListener('paste',guarded(e=>{
  const raw=e.clipboardData.getData('text/plain')
  const cell=e.target
  if(!cell.matches('input'))return
  if(!/[\t\n,]/.test(raw.replace(/[\r\n]+$/,''))){
    if(+cell.dataset.i<0||+cell.dataset.j<0)return
    e.preventDefault()
    const value=raw.trim()
    days(cell.value.slice(0,cell.selectionStart)+value+cell.value.slice(cell.selectionEnd))
    cell.setRangeText(value,cell.selectionStart,cell.selectionEnd,'end')
    cell.dispatchEvent(new Event('input',{bubbles:true}))
    return
  }
  e.preventDefault()
  pasteCells(raw,+e.target.dataset.i,+e.target.dataset.j)
}))
$('sheet').addEventListener('dragstart',e=>{
  const action=e.target.closest('[draggable="true"]')?.dataset.act
  if(!action){e.preventDefault();return}
  dragFrom=action.split(':')
  e.dataTransfer.setData('text/plain','CivilPlan')
  e.dataTransfer.effectAllowed='move'
})
function dropTarget(e){
  if(!dragFrom)return
  return e.target.closest('[data-'+dragFrom[0]+']')
}
const endDrag=()=>{dragFrom=null;$$('.drop').forEach(x=>x.classList.remove('drop'))}
$('sheet').addEventListener('dragover',e=>{
  const target=dropTarget(e)
  if(!target)return
  e.preventDefault()
  $$('.drop').forEach(x=>x.classList.remove('drop'))
  target.classList.add('drop')
})
$('sheet').addEventListener('drop',e=>{
  e.preventDefault()
  const target=dropTarget(e)
  if(target)editMatrix(dragFrom[0],+dragFrom[1],target.dataset[dragFrom[0]])
  endDrag()
})
document.addEventListener('dragend',endDrag)
function hideTip(){$('tip').hidden=true}
document.addEventListener('pointerover',e=>{
  const bar=e.target.closest('.bar')
  if(!bar){hideTip();return}
  const box=bar.getBoundingClientRect(),tip=$('tip')
  tip.textContent=bar.getAttribute('aria-label')
  tip.hidden=false
  tip.style.left=Math.max(5,Math.min(innerWidth-tip.offsetWidth-6,box.left+box.width/2-tip.offsetWidth/2))+'px'
  tip.style.top=(box.top>tip.offsetHeight+10?box.top-tip.offsetHeight-7:box.bottom+5)+'px'
})
document.addEventListener('scroll',e=>{hideTip();if(e.target!==$('pop'))popClose()},true)
let resizeTimer;window.addEventListener('resize',()=>{popClose();clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>{if(view==='plan')draw();else if(view==='compare')$('compare').innerHTML=compare()},100)})
document.addEventListener('keydown',guarded(e=>{
  if(e.isComposing)return
  if($('dialog').open){
    if(e.key==='Enter'&&e.target.tagName==='INPUT'){e.preventDefault();decide('confirm')}
    return
  }
  if(e.key==='Escape'){popClose();e.target.blur?.()}
  const key=e.key.toLowerCase()
  if(e.ctrlKey||e.metaKey){
    const cmd={z:e.shiftKey?'redo':'undo',y:'redo',s:'save',o:'open',p:'print'}[key]
    if(cmd){e.preventDefault();popClose();decide(cmd);return}
  }
  if(!e.target.matches('#sheet input'))return
  let i=+e.target.dataset.i,j=+e.target.dataset.j
  if(e.key==='Enter'||key==='arrowdown')i+=e.shiftKey?-1:1
  else if(key==='arrowup')i--
  else if(i>=0&&j>=0&&['arrowleft','arrowright'].includes(key))j+=key==='arrowleft'?-1:1
  else return
  e.preventDefault()
  if(i>=p.processes.length)e.target.blur()
  else focusCell(i,j)
}))
if(host)host.addEventListener('message',e=>{
  if(e.data==='print')guarded(printPage)()
  if(e.data==='request-close'){
    const ok=!needsBackup()||confirm('当前修改没有写入草稿，仍要退出吗？')
    host.postMessage(ok?'allow-close':'cancel-close')
  }
})
else window.addEventListener('beforeunload',e=>{if(needsBackup()){e.preventDefault();e.returnValue=true}})
setup();paint();sys.addEventListener('change',()=>paint())
if(disk!==null){
  try{p=checked(JSON.parse(disk));restored=true;previous=JSON.stringify(p)}
  catch{storage=false;conflict=true}
}
if(!p)p=checked(samples[0])
savePoint=JSON.stringify(p)
render()
