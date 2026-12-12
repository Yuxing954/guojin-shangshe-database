(() => {
  const storage='sinolink:appearance';
  const system=matchMedia('(prefers-color-scheme: dark)');
  const root=document.documentElement;
  function sync() {
    let mode='auto';
    try {mode=localStorage.getItem(storage)||mode;}catch{}
    if(!['light','dark','auto'].includes(mode))mode='auto';
    root.dataset.appearance=mode==='auto'?(system.matches?'dark':'light'):mode;
    root.dataset.choice=mode;
    for(const node of document.querySelectorAll('.appearance-select'))node.value=mode;
  }
  sync();
  addEventListener('storage',sync);
  system.addEventListener('change',sync);
  document.addEventListener('change',event=>{
    if(!event.target.matches('.appearance-select'))return;
    try{localStorage.setItem(storage,event.target.value);sync();}
    catch{root.dataset.appearance=event.target.value==='auto'?(system.matches?'dark':'light'):event.target.value;}
  });
})();

// Translate fixed colors in legacy, same-origin component styles once. CSS then
// follows color-scheme, including light-only print surfaces. No row observers.
(() => {
  if(!CSS.supports('color','light-dark(white, black)'))return;
  function palette(prop,value){
    if(!value||!/(color|background|border|outline|shadow|^--)/.test(prop)||/url\(|light-dark\(/.test(value))return value;
    return value.replace(/\brgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?\)|#([\da-f]{6}|[\da-f]{3})\b|\b(white|black)\b/gi,(raw,r,g,b,a,hex,name)=>{
      if(name)hex=name==='white'?'fff':'000';
      if(hex)[r,g,b]=(hex.length===3?[...hex].map(x=>x+x):hex.match(/../g)).map(x=>parseInt(x,16));
      const luminance=.21*r+.72*g+.07*b;
      const neutral=Math.max(r,g,b)-Math.min(r,g,b)<52;
      let to;
      if(/border|outline/.test(prop)&&neutral)to='var(--site-line)';
      else if(prop==='color'){
        if(luminance>220)return raw;
        to=neutral?(luminance>90?'var(--site-muted)':'var(--site-ink)'):
          r>g*1.4&&r>b?'var(--site-up)':g>b&&g>r?'var(--site-down)':'var(--site-accent)';
      }else if(luminance>203)to=luminance>250?'var(--site-surface)':neutral?'#25272c':'var(--site-soft)';
      else if(luminance>135&&neutral)to='var(--site-line)';
      else if(prop.startsWith('--')&&luminance<128)to=neutral?'var(--site-ink)':'var(--site-accent)';
      else return raw;
      if(a!=null)to='color-mix(in srgb, '+to+' '+Number(a)*100+'%, transparent)';
      return 'light-dark('+raw+', '+to+')';
    });
  }
  function convert(rules){
    for(const rule of rules){
      if(rule instanceof CSSMediaRule&&!rule.conditionText.includes('print'))convert(rule.cssRules);
      if(!(rule instanceof CSSStyleRule))continue;
      const s=rule.style;
      for(const k of [...s]){
        if(k.startsWith('--site-')||k.startsWith('--')&&/up|down|red|green/.test(k))continue;
        const v=s.getPropertyValue(k),adapted=palette(k,v);
        if(v!==adapted)s.setProperty(k,adapted,s.getPropertyPriority(k));
      }
    }
  }
  function apply(){
    if(document.documentElement.dataset.appearance!=='dark')return;
    for(const sheet of document.styleSheets){
      if(!sheet.href||new URL(sheet.href).origin!==location.origin||/\/(terminal|desk|vendor[^/]*)\.css/.test(sheet.href))continue;
      try{convert(sheet.cssRules);}catch{/* A redirected cross-origin sheet remains unmodified. */}
    }
    observer.disconnect();
  }
  const observer=new MutationObserver(apply);
  document.addEventListener('DOMContentLoaded',()=>{
    observer.observe(document.documentElement,{attributes:true,attributeFilter:['data-appearance']});
    apply();
  },{once:true});
})();