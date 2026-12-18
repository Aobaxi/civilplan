const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const out=fs.mkdtempSync(path.join(process.env.CIVILPLAN_TEST_ROOT||os.tmpdir(),'paper-'))
const url=require('url').pathToFileURL(process.argv[2]||path.join(__dirname,'dist/CivilPlan.html')).href
console.log(out)
;(async()=>{
 const browser=await chromium.launch({headless:true})
 try{
  const p=await browser.newPage({viewport:{width:1366,height:900},offline:true})
  p.setDefaultTimeout(4500)
  const err=[]
  p.on('pageerror',e=>err.push(e.message))
  p.on('console',m=>{if(m.type()==='error')err.push(m.text().slice(0,140))})
  await p.addInitScript(()=>{window.print=()=>window.printCount=(window.printCount||0)+1})
  const act=(a,sel='')=>p.locator(sel+' [data-act="'+a+'"]').first().click()
  const field=k=>p.locator('#dialog [data-field="'+k+'"]')
  const file=k=>path.join(out,k)
  const snap=n=>p.screenshot({path:file(n+'.png'),fullPage:true})
  const save=async(a,name,s='#cad')=>{
    const [d]=await Promise.all([p.waitForEvent('download'),act(a,s)])
    assert.equal(path.extname(d.suggestedFilename()),path.extname(name))
    await d.saveAs(file(name))
  }
  const print=async(name)=>{
    await act('plot-print','#cad')
    await p.emulateMedia({media:'print'})
    assert.ok(await p.locator('#paperPrint.cadprint').isVisible())
    await p.pdf({path:file(name+'.pdf'),preferCSSPageSize:true,printBackground:true})
    await p.emulateMedia({media:'screen'})
  }
  await p.goto(url)
  await act('cad','nav')
  await snap('main');await print('a3')
  await save('dxf','a3.dxf')
  await act('sheet-settings','#cad')
  await field('week').selectOption('both')
  await act('confirm','#dialog')
  assert.match(await p.locator('#error').innerText(),/起算/)
  const input={job:'涵洞施工组织示例（非实际工程）',contract:'演示合同段',number:'EX-JD-01',rev:'A',basis:'内置四座涵洞算例',note:'仅作工作日历演示，不作为现场施工依据。',start:'2027-01-01',stops:'2027-01-04,2027-01-09'}
  for(const k in input)await field(k).fill(input[k])
  await snap('options')
  await act('confirm','#dialog')
  console.log(await p.locator('.cadbar').innerText())
  assert.equal(await p.locator('.cadstage svg').count(),1)
  await act('page-next','#cad')
  await save('page-one','part2.dxf')
  await act('page-prev','#cad')
  await save('dxf','dates.zip')
  await save('save','dates.json','#actions')
  await act('export','#actions');await save('details','dates.csv','#pop')
  await print('dates')
  await p.reload()
  await act('cad','nav')
  assert.match(await p.locator('#cad').innerText(),/2027-01-01/)
  await act('process','nav')
  await p.emulateMedia({media:'print'})
  await p.pdf({path:file('book.pdf'),preferCSSPageSize:true,printBackground:true})
  assert.equal(await p.locator('#top').isVisible(),false)
  await p.emulateMedia({media:'screen'})
  await act('cad','nav')
  for(const width of [320,390,760,810,941,1032,1100,1230,1440]){
    await p.setViewportSize({width,height:805})
    await p.waitForTimeout(125)
    const w=await p.evaluate(()=>document.documentElement.scrollWidth)
    assert.equal(w,width,'overflow '+width+' -> '+w)
  }
  await act('plan','nav')
  await p.locator('#sheet input[data-i="-1"][data-j="0"]').fill('K12+500 至 K13+000')
  await act('cad','nav')
  await act('page-next','#cad');await act('page-next','#cad')
  assert.match(await p.locator('.cadstage').textContent(),/K12\+500/)
  await save('dxf','register.zip')
  const result=await p.evaluate(()=>{
    const a=Sheets.calendar(Sheets.config({start:'2028-02-27',week:'sun'}),3)
    const data={mode:'nonrhythmic',title:'长表测试',labels:['甲','乙'],processes:Array.from({length:23},(_,i)=>({name:'工序'+i,durations:[2,3]}))}
    const sheets=Sheets.build(data,CivilEngine.plan(data))
    return {leap:a.work.map(t=>a.dates[t].date),pages:sheets.pages.length,bars:sheets.pages.reduce((n,s)=>n+s.items.filter(a=>a.kind==='bar').length,0)}
  })
  console.log(result)
  assert.deepEqual(result.leap,['2028-02-28','2028-02-29','2028-03-01'])
  assert.equal(result.pages,6)
  const edge=await p.evaluate(()=>{
    const labels=['一']
    const values=[[37,{}],[3,{start:'2026-12-19',week:'both'}],[5,{start:'2027-12-30'}]]
    return values.map(([days,sheet])=>{
      const project={title:'审核',mode:'nonrhythmic',labels,sheet,processes:[{name:'作业',durations:[days]}]}
      const out=Sheets.build(project,CivilEngine.plan(project))
      return out.pages[0].items.filter(e=>e.kind==='text').map(e=>e.text).join(' ')
    })
  })
  assert.match(edge[0],/36–37/)
  assert.match(edge[1],/起算 2026-12-19.*首作业日 2026-12-21/)
  assert.match(edge[2],/27\/12\/30 28\/01\/03/)
  assert.deepEqual(err,[])
  console.log('A3, calendar, date CSV, print modes, multi DXF, segment key and responsive widths OK')
 } finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
