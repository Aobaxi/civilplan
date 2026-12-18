// Run with Node.js 20+. The output is a complete offline application.
const fs=require('node:fs'),path=require('node:path')
const root=__dirname, read=file=>fs.readFileSync(path.join(root,file),'utf8').replace(/\r\n/g,'\n')
const samples=['culverts','pavement','drainage'].map(id=>JSON.parse(read('examples/'+id+'.json')))
const js=['engine/engine.js','web/icons.js','web/dxf-base.js','web/output.js','web/views.js','cad/base.js','cad/writer.js','web/sheet.js','web/plot.js','web/app.js','web/actions.js'].map(read).join('\n;\n')
const script="'use strict';\nconst samples="+JSON.stringify(samples)+';\n'+js
new Function(script)
const html=read('web/shell.html').replace('/*STYLE*/',()=>read('web/design.css')+'\n'+read('web/plot.css')).replace('/*APP*/',()=>script.replace(/<\/script/gi,'<\\/script')).replace('<!--LICENSE-->',()=>['LICENSE','Lucide-LICENSE.txt'].map(f=>'<!--\n'+read(f).replace(/--/g,'—')+'\n-->').join('\n'))
const folder=path.join(root,'dist'),file=path.join(folder,'CivilPlan.html')
fs.mkdirSync(folder,{recursive:true})
if(fs.existsSync(file))fs.copyFileSync(file,file+'.'+Date.now()+'.bak',fs.constants.COPYFILE_EXCL)
fs.writeFileSync(file,html)
if(read('dist/CivilPlan.html')!==html)throw Error('Readback failed')
console.log(file,Buffer.byteLength(html))
