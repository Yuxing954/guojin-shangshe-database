// Chart data comes from the same attach() call as the plot; never infer numbers from an axis or SVG.
(function(root){
  'use strict';
  const finite=Number.isFinite;
  const bindings=new WeakMap();
  const clean=s=>String(s??'').replace(/[\t\r\n]+/g,' ').trim();
  const label=(v,u)=>u?v+'（'+u+'）':v;
  const number=new Intl.NumberFormat('zh-CN',{maximumSignificantDigits:10});
  const print=v=>v==null?'—':finite(v)?number.format(v):String(v);

  function dataset(svg,points,options) {
    const meta=points.paired, opt=meta?.options||{};
    const metric=svg.closest('#supply-chart')?'supply-metric':svg.closest('.online #trend')?'metric':'';
    const labelText=document.getElementById(metric)?.selectedOptions?.[0]?.textContent;
    const heading=opt.name||svg.getAttribute('aria-label')||svg.querySelector('title')?.textContent||'图表';
    const title=labelText?heading+' · '+labelText:heading;
    const sourceTag=svg.closest('#primary-chart')?.closest('#detail')?.querySelector('.macro-source-line a')
      ||svg.closest('#supply-chart')?.closest('#supply-card')?.querySelector('#supply-period')
      ||document.querySelector('#group-footer,#national-source');
    const source=options.source||[opt.source,opt.basis].filter(Boolean).join(' · ')||
      clean(sourceTag?.textContent).replace(/^来源[： ]*/,'').replace(/ ↗$/,'');
    if(options.series){
      const {name,unit,rows}=options.series;
      return {title:name,source,head:['期间',label(name,unit)],rows,columns:[{name,unit}]};
    }
    if(!meta){
      // Keep the original tooltip text, including its source and precision.
      const rows=SiteCharts.groups(points).map(p=>[p.texts.join('\n')]);
      return {title,source,head:['图中读数'],rows};
    }
    const values=r=>r.values||[{value:r.value,change:r.change}];
    const active=r=>values(r).some(v=>opt.mode!=='change'&&finite(v.value)||opt.mode!=='value'&&finite(v.change));
    let rows=meta.rows;
    if(opt.trimEmpty)rows=rows.slice(rows.findIndex(active),rows.findLastIndex(active)+1);
    const columns=[];
    const longest=rows.reduce((a,r)=>values(r).length>a.length?values(r):a,[]);
    longest.forEach((s,i)=>{
      const name=s.name||title;
      if(opt.mode!=='change')columns.push({i,key:'value',name,unit:opt.unit});
      if(opt.mode!=='value')columns.push({i,key:'change',name:(s.name?name+' · ':'')+(opt.changeLabel||'同比'),unit:opt.changeUnit||'%'});
    });
    const head=['期间',...columns.map(c=>label(c.name,c.unit))];
    const data=rows.map(r=>[r.period,...columns.map(c=>{
      const val=values(r)[c.i]?.[c.key];
      return finite(val)?val:null;
    })]);
    return {title,source,head,rows:data,columns};
  }

  function comparison(model,a,b){
    const from=model.rows[a],to=model.rows[b];
    return {head:['指标',from[0],to[0],'差额（本期减基期）','差额单位'],rows:model.columns.map((c,i)=>{
      const x=from[i+1],y=to[i+1],unit=c.unit==='%'?'百分点':c.unit;
      return [model.head[i+1],x,y,finite(x)&&finite(y)?Number((y-x).toPrecision(12)):null,unit||''];
    })};
  }

  // Only pivot unambiguous month, quarter and reporting-week keys. Do not
  // reinterpret a monthly cumulative series as a single-month amount.
  function yearGrid(model){
    if(!model.columns)return null;
    const slots=new Map(),years=new Set();
    let unit;
    for(const row of model.rows){
      const parts=String(row[0]).match(/^(\d{2}|\d{4})([QWM-])(\d{1,2})$/);
      if(!parts)return null;
      const [,year,mark,n]=parts,frequency=mark==='-'?'M':mark;
      if((unit&&frequency!==unit)||+n<1||+n>{Q:4,W:53,M:12}[frequency])return null;
      unit=frequency;
      const slot=slots.get(+n)||new Map();
      if(slot.has(year))return null;
      slot.set(year,row);slots.set(+n,slot);years.add(year);
    }
    if(years.size<2||![...slots.values()].some(v=>v.size>1)||new Set([...years].map(y=>y.length)).size>1)return null;
    const sorted=[...years].sort();
    return index=>({head:[model.head[index+1],...sorted.map(y=>y+'年')],
      rows:[...slots.keys()].sort((a,b)=>a-b).map(k=>[unit+k,...sorted.map(y=>slots.get(k).get(y)?.[index+1])])});
  }

  function tsv({head,rows},title,source){
    const safe=v=>finite(v)?String(v):clean(v).replace(/^[=+\-@]/,m=>"'"+m);
    return [[title],head,...rows,...(source?[['来源',source]]:[])].map(row=>row.map(safe).join('\t')).join('\r\n');
  }
  async function copy(doc,text){
    try{
      await doc.defaultView.navigator.clipboard.writeText(text);
    }catch{
      const box=doc.createElement('textarea');
      box.value=text;
      doc.querySelector('dialog.ct-sheet').append(box);
      box.select();
      try{if(!doc.execCommand('copy'))throw Error('copy');}finally{box.remove();}
    }
  }

  // Preserve chart styling in a standalone SVG before rasterizing at 2x or better.
  async function saveImage(svg,model){
    const clone=svg.cloneNode(true);
    const attrs=['fill','fill-opacity','stroke','stroke-opacity','stroke-width','stroke-dasharray','stroke-linecap','stroke-linejoin','paint-order','opacity','text-anchor','dominant-baseline','visibility','display','font-size','font-weight','font-family','font-style','letter-spacing','color'];
    const all=svg.querySelectorAll('*');
    clone.querySelectorAll('*').forEach((node,i)=>{
      const style=getComputedStyle(all[i]);
      for(const key of attrs)node.style.setProperty(key,style.getPropertyValue(key));
    });
    clone.querySelectorAll('.site-chart-guide,[data-hm-month-marker],script,foreignObject').forEach(n=>n.remove());
    const {width:w,height:h}=svg.viewBox.baseVal;
    clone.removeAttribute('style');
    clone.setAttribute('width',w);clone.setAttribute('height',h);
    const legend=Array.from(svg.parentElement.querySelectorAll('.site-chart-legend > span'),n=>{
      const key=n.querySelector('i');
      return {name:clean(n.textContent),color:key?getComputedStyle(key).backgroundColor:'#215d91'};
    });
    const url=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(clone)],{type:'image/svg+xml;charset=utf-8'}));
    try{
      const image=new Image();
      image.src=url;
      await image.decode();
      const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
      const width=w+48,items=[];
      let x=24,y=h+77;
      const font='14px "Microsoft YaHei", sans-serif';
      ctx.font=font;
      for(const {name,color} of legend){
        const size=ctx.measureText(name).width+40;
        if(x>24&&x+size>width-12){x=24;y+=23;}
        items.push({x,y,name,color});x+=size;
      }
      if(items.length)y+=26;
      const height=y+16+(model.source?19:0);
      const scale=Math.min(8192/Math.max(width,height),Math.sqrt(16000000/(width*height)),Math.max(2,Math.ceil(2000/width)));
      canvas.width=Math.ceil(width*scale);canvas.height=Math.ceil(height*scale);
      ctx.scale(scale,scale);ctx.fillStyle='#fff';ctx.fillRect(0,0,width,height);
      ctx.fillStyle='#1d1d1f';ctx.font='600 18px "Microsoft YaHei", sans-serif';
      ctx.fillText(model.title,24,33,w);
      ctx.drawImage(image,24,50,w,h);
      ctx.font=font;
      for(const item of items){
        ctx.fillStyle=item.color;ctx.fillRect(item.x,item.y-8,13,5);
        ctx.fillStyle='#34485e';ctx.fillText(item.name,item.x+20,item.y,w-20);
      }
      ctx.fillStyle='#526579';ctx.font='13px "Microsoft YaHei", sans-serif';
      if(model.columns)ctx.fillText(model.rows[0][0]+' — '+model.rows.at(-1)[0],24,y,w);
      if(model.source)ctx.fillText('来源  '+model.source,24,y+(model.columns?19:0),w);
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
      if(!blob)throw Error('png');
      const a=document.createElement('a');
      a.href=URL.createObjectURL(blob);a.download=clean(model.title).replace(/[\\/:*?"<>|]/g,'_')+'.png';
      a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
    }finally{URL.revokeObjectURL(url);}
  }

  function show(svg,model){
    let doc=document;
    try{if(parent.ChartTools)doc=parent.document;}catch{/* External embed. */}
    const dialog=doc.createElement('dialog');
    dialog.className='ct-sheet';dialog.setAttribute('aria-label',model.title+'明细与导出');
    function add(parent,tag,text,cls){
      const n=doc.createElement(tag);if(cls)n.className=cls;
      if(text!=null)n.textContent=text;
      parent.append(n);return n;
    }
    const heading=add(dialog,'div',null,'ct-head');
    add(heading,'strong',model.title);
    const close=add(heading,'button','关闭');
    close.onclick=()=>dialog.close();
    const bar=add(dialog,'div',null,'ct-actions');
    const compare=model.columns&&model.rows.length>1?add(bar,'button','两期对比'):null;
    const grid=yearGrid(model);
    const seasonal=grid?add(bar,'button','历年同期'):null;
    const excel=add(bar,'button','复制 Excel');
    const image=add(bar,'button','高清 PNG');
    const status=add(bar,'span',null,'ct-status');status.role='status';
    const picker=add(dialog,'div',null,'ct-pick');picker.hidden=true;
    const metric=add(dialog,'div',null,'ct-pick');metric.hidden=true;
    const frame=add(dialog,'div',null,'ct-scroll');frame.tabIndex=0;
    if(model.source)add(dialog,'p','来源  '+model.source,'ct-source');
    const table=add(frame,'table');
    function line(el,tag,values){
      const tr=add(el,'tr');
      for(const v of values)add(tr,tag,print(v));
    }
    let active=model;
    function render(data){
      active=data;status.textContent='';table.replaceChildren();
      line(table.createTHead(),'th',data.head);
      const body=table.createTBody();
      for(const row of data.rows)line(body,'td',row);
      frame.scrollTo(0,0);
    }
    if(compare){
      const dates=['基期','本期'].map((name,j)=>{
        const menu=add(add(picker,'label',name),'select');
        model.rows.forEach(([period],i)=>{const item=add(menu,'option',period);item.value=String(i);});
        menu.selectedIndex=model.rows.length-2+j;
        return menu;
      });
      function refresh(){
        const [a,b]=dates;
        if(a.selectedIndex>=b.selectedIndex){
          if(this===a&&a.selectedIndex<model.rows.length-1)b.selectedIndex=a.selectedIndex+1;
          else if(b.selectedIndex>0)a.selectedIndex=b.selectedIndex-1;
          else {a.selectedIndex=0;b.selectedIndex=1;}
        }
        render(comparison(model,a.selectedIndex,b.selectedIndex));
      }
      dates.forEach(el=>el.onchange=refresh);
      if(seasonal){
        const menu=add(add(metric,'label','指标'),'select');
        model.head.slice(1).forEach(name=>add(menu,'option',name));
        menu.onchange=()=>render(grid(menu.selectedIndex));
        seasonal.onclick=()=>{
          picker.hidden=true;compare.textContent='两期对比';
          metric.hidden=!metric.hidden;
          seasonal.textContent=metric.hidden?'历年同期':'全部明细';
          if(metric.hidden)render(model);else menu.onchange();
        };
      }
      compare.onclick=()=>{
        metric.hidden=true;
        if(seasonal)seasonal.textContent='历年同期';
        picker.hidden=!picker.hidden;
        compare.textContent=picker.hidden?'两期对比':'全部明细';
        if(picker.hidden)render(model);else refresh();
      };
    }
    excel.onclick=async()=>{
      try{await copy(doc,tsv(active,model.title,model.source));status.textContent='已复制 '+active.rows.length+' 行';}
      catch{status.textContent='复制失败，请选中表格复制';}
    };
    image.onclick=async()=>{
      if(!svg.isConnected){status.textContent='图表已刷新，请重新打开';return;}
      image.disabled=true;status.textContent='正在导出';
      try{await saveImage(svg,model);status.textContent='已生成 PNG';}
      catch{status.textContent='导出失败，请重试';}
      finally{image.disabled=false;}
    };
    dialog.addEventListener('close',()=>dialog.remove(),{once:true});
    dialog.onclick=event=>{if(event.target===dialog)dialog.close();};
    doc.body.append(dialog);render(model);dialog.showModal();
  }

  function attach(svg,points,options={}){
    if(svg.matches('.macro-spark,[aria-hidden=true]')||svg.closest('button,a')||(!options.series&&svg.closest('[data-chart-controls="minimal"]'))||
        !svg.viewBox.baseVal.width||svg.viewBox.baseVal.height<150)return;
    const host=svg.closest('.site-chart-scroll')||svg;
    const chart=host.parentElement;
    if(!chart||chart.namespaceURI!=='http://www.w3.org/1999/xhtml')return;
    let button=bindings.get(svg);
    if(!button?.isConnected){
      button=document.createElement('button');button.type='button';
      button.className='ct-open';button.textContent='明细与导出';
      button.setAttribute('aria-haspopup','dialog');
      const legend=chart.querySelector(':scope > .site-chart-legend');
      if(legend&&getComputedStyle(legend).display!=='none')legend.append(button);
      else{button.classList.add('ct-single');host.after(button);}
      bindings.set(svg,button);
    }
    button.onclick=()=>show(svg,dataset(svg,points,options));
  }
  root.ChartTools={attach};
})(window);
