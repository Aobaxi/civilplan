// One editable model and one full-size A3 layout per file. Load base.js first.
const CadWriter=(()=>{
  const handle=n=>n.toString(16).toUpperCase()
  function mm(value){
    if(!Number.isFinite(value))throw Error('CAD 图元的尺寸或坐标无效。')
    return Number(value.toFixed(6))
  }
  function textFields(item,x,y){
    // Do not allow a label to introduce a new DXF group or a CAD control code.
    const label=String(item.text??'').replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g,' ')
    if(!label.trim())return null
    const text=label.replace(/\\(?=U\+[0-9a-f]{4})/gi,'\\U+005C').replace(/%{2,}/g,m=>'\\U+0025'.repeat(m.length))
    const align=['start','middle','end'].indexOf(item.align??'middle')
    if(align<0)throw Error('CAD 文字对齐方式无效。')
    // DXF height is Latin cap height. In SimFang and SimHei caps are about
    // 171/256 em high and typical Chinese glyphs about 230/256 em high.
    const height=mm(item.h*(/[^\x00-\x7f]/.test(label)?0.75:1))
    const limit=item.w==null?Infinity:mm(item.w)
    if(height<=0||limit<=0)throw Error('CAD 文字的高度和可用宽度须大于零。')
    let ems=0
    for(const ch of label)ems+=ch.codePointAt(0)<128?0.5:1
    const width=mm(Math.min(1,limit/(ems*height*256/171)))
    if(width<=0)throw Error('CAD 文字区域太窄。')
    return [100,'AcDbText',10,x,20,y,30,0,40,height,1,text,41,width,7,item.layer==='TITLE'?'HEI':'FANGSONG',
            72,align,11,x,21,y,31,0,100,'AcDbText',73,2]
  }
  function dxf(sheet){
    const data=[]
    let id=CadBase.first
    for(const item of sheet.items){
      const {kind,layer}=item
      if(!CadBase.layers.includes(layer))throw Error('CAD 图层无效。')
      const x=mm(item.x),y=mm(CadBase.height-mm(item.y))
      let fields,type
      if(kind==='text'){
        fields=textFields(item,x,y)
        if(!fields)continue
        type='TEXT'
      }else{
        const x2=mm(item.x2),y2=mm(CadBase.height-mm(item.y2))
        if(kind==='line'){
          type='LINE'
          fields=[100,'AcDbLine',10,x,20,y,30,0,11,x2,21,y2,31,0]
        }else if(kind==='bar'){
          type='LWPOLYLINE'
          fields=[100,'AcDbPolyline',90,2,70,0,43,1,10,x,20,y,10,x2,20,y2]
        }else throw Error('CAD 图元类型无效。')
      }
      data.push(0,type,5,handle(id++),330,CadBase.owner,100,'AcDbEntity',8,layer,...fields)
    }
    const model=data.length?data.join('\n')+'\n':''
    return (CadBase.head.replace('@NEXT@',handle(id))+model+CadBase.tail).replace(/\n/g,'\r\n')
  }
  return {dxf}
})();
