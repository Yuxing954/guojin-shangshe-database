/* Hotel monthly trend curve selection. Changes in the dialog remain a draft until applied. */
(() => {
  'use strict';

  function mount(host, {tiers, fields, labels, initialKeys, onChange}) {
    const indexedFields = fields.filter(field => field !== 'investment');
    const fieldKeys = field => field === 'investment' ? ['investment:0'] : tiers.map((_, i) => field + ':' + i);
    const allKeys = fields.flatMap(fieldKeys);
    const tierLabel = i => i === 0 ? '全部酒店' : tiers[i];
    const fieldLabel = field => Array.isArray(labels[field]) ? labels[field][0] : labels[field] || field;
    const keySet = keys => {
      const requested = new Set(keys);
      return new Set(allKeys.filter(key => requested.has(key)));
    };
    let selected = keySet(initialKeys);
    let draft = new Set();
    let tierField = indexedFields.includes('revpar') ? 'revpar' : indexedFields[0];
    const presets = [
      {id:'overview', title:'全国总览', keys:() => fields.map(field => field + ':0')},
      {id:'price', title:'量价拆分', keys:() => ['revpar:0','adr:0','occ:0']},
      {id:'supply', title:'供需对照', keys:() => ['rooms:0','demand:0','revpar:0']},
      {id:'tier', title:'分档次对比', keys:() => fieldKeys(tierField)},
      {id:'investment', title:'供给与投资', keys:() => ['rooms:0','investment:0']}
    ];

    const doc = host.ownerDocument;
    function element(tag, className, text) {
      const el = doc.createElement(tag);
      if (className) el.className = className;
      if (text != null) el.textContent = text;
      return el;
    }
    function button(text, className) {
      const el = element('button', className, text);
      el.type = 'button';
      return el;
    }
    function matches(keys) {
      return keys.length === selected.size && keys.every(key => selected.has(key));
    }
    function commit(keys) {
      selected = keySet(keys);
      paintToolbar();
      onChange([...selected], viewSelect.value);
    }

    const toolbar = element('div', 'hmc-toolbar');
    const viewLabel = element('label','hmc-preset-label','对比视图');
    const viewSelect = element('select','hmc-preset');
    viewSelect.id = 'hm-view-preset';
    viewSelect.setAttribute('aria-label','对比视图');
    for (const {id, title} of [...presets, {id:'custom', title:'自定义'}]) {
      const option = element('option', null, title);
      option.value = id;
      viewSelect.append(option);
    }
    viewLabel.append(viewSelect);
    const tierSelect = element('select','hmc-metric');
    tierSelect.setAttribute('aria-label','分档次对比指标');
    indexedFields.forEach(field => {
      const option = element('option', null, fieldLabel(field));
      option.value = field;
      tierSelect.append(option);
    });
    tierSelect.onchange = () => { tierField = tierSelect.value; commit(fieldKeys(tierField)); };

    const open = button('选曲线','hmc-open');
    open.setAttribute('aria-haspopup','dialog');
    toolbar.append(viewLabel, tierSelect, open);
    host.replaceChildren(toolbar);

    const dialog = element('dialog','hmc-dialog');
    dialog.setAttribute('aria-label','选择对比曲线');
    const header = element('header','hmc-head');
    const close = button('×','hmc-close');
    close.setAttribute('aria-label','关闭选曲线');
    close.onclick = () => dialog.close();
    header.append(element('h2',null,'选曲线'),close);
    const body = element('div','hmc-body');
    const globalActions = element('div','hmc-global');
    const all = button('全选','hmc-action'), none = button('清空','hmc-action');
    globalActions.append(all,none);
    body.append(globalActions);
    const boxes = [];
    function checkbox(text, keys, group=false) {
      const label = element('label','hmc-check');
      const input = element('input');
      input.type = 'checkbox';
      input.setAttribute('aria-label', text);
      if (!group) input.dataset.curve = keys[0];
      else input.dataset.batch = keys.join(' ');
      input.onchange = () => {
        for (const key of keys) {
          if(input.checked) draft.add(key);
          else draft.delete(key);
        }
        paintDraft();
      };
      label.append(input);
      boxes.push({input, keys});
      return label;
    }
    const matrix = element('table','hmc-matrix');
    const top = matrix.createTHead().insertRow();
    top.append(element('th',null,'指标'));
    tiers.forEach((_, i) => {
      const heading = element('th');
      heading.scope='col';
      const group = checkbox('选择或取消整列：'+tierLabel(i),indexedFields.map(field => field+':'+i).concat(i===0 && fields.includes('investment') ? ['investment:0'] : []),true);
      group.append(doc.createTextNode(tierLabel(i)));
      heading.append(group);
      top.append(heading);
    });
    const matrixBody = matrix.createTBody();
    const mobile = element('div','hmc-mobile');
    const mobileCounts = [];
    for (const field of fields) {
      const keys = fieldKeys(field);
      const name = fieldLabel(field);
      const row = matrixBody.insertRow();
      const heading = element('th'); heading.scope='row';
      if(field === 'investment') heading.textContent = name;
      else {
        const batch = checkbox('选择或取消整行：'+name,keys,true);
        batch.append(doc.createTextNode(name));heading.append(batch);
      }
      row.append(heading);
      tiers.forEach((_, i) => {
        const cell = row.insertCell();
        if (field==='investment' && i!==0) {
          if(i===1) { cell.colSpan=tiers.length-1; cell.textContent='仅全国口径'; cell.className='hmc-na'; }
          else cell.remove();
          return;
        }
        const text = field==='investment'?'全国':tierLabel(i);
        const control = checkbox(name+' · '+text,[keys[i]]);
        if(field==='investment') control.append(doc.createTextNode('全国'));
        cell.append(control);
      });
      const detail = element('details','hmc-field');
      const summary = element('summary');
      const count = element('span','hmc-count');
      mobileCounts.push({count,keys});
      summary.append(doc.createTextNode(name), count);
      const choices = element('div','hmc-choices');
      if(keys.length>1) {
        const batch = checkbox('选择或取消'+name+'所有档次',keys,true);
        batch.append(doc.createTextNode('所有档次')); choices.append(batch);
      }
      keys.forEach((key,i) => {
        const label = field==='investment'?'全国':tierLabel(i);
        const control = checkbox(name+' · '+label,[key]);
        control.append(doc.createTextNode(label)); choices.append(control);
      });
      detail.append(summary,choices);
      mobile.append(detail);
    }
    body.append(matrix,mobile);
    const footer = element('footer','hmc-footer');
    const cancel = button('取消','hmc-cancel'), apply = button('应用','hmc-apply');
    cancel.onclick = () => dialog.close();
    apply.onclick = () => {commit(draft); dialog.close();};
    footer.append(cancel, apply);
    dialog.append(header,body,footer);
    host.append(dialog);
    function paintDraft() {
      for (const {input,keys} of boxes) {
        const activeCount = keys.filter(key=>draft.has(key)).length;
        input.checked = activeCount===keys.length;
        input.indeterminate = activeCount>0 && activeCount<keys.length;
      }
      mobileCounts.forEach(({count,keys})=>{
        count.textContent=keys.filter(key=>draft.has(key)).length+' / '+keys.length;
      });
      apply.textContent='应用（'+draft.size+'条）';
    }
    all.onclick = () => {draft = new Set(allKeys); paintDraft();};
    none.onclick = () => {draft.clear(); paintDraft();};

    function paintToolbar() {
      const matchingField = indexedFields.find(field=>matches(fieldKeys(field)));
      if(matchingField) tierField=matchingField;
      tierSelect.value=tierField;
      const activePreset = presets.find(preset => matches(preset.keys()));
      viewSelect.value=activePreset?.id || 'custom';
      tierSelect.hidden=!matchingField;
      open.textContent='选曲线（'+selected.size+'）';
    }
    // In the industry hub the child frame grows to the full dashboard height.
    // Place the modal inside the part of that frame visible in the browser.
    const win=doc.defaultView;
    let outer=null;
    try { if(win.frameElement && win.parent.document) outer=win.parent; } catch {}
    function positionDialog() {
      let top=0, bottom=win.innerHeight;
      if(outer) {
        const rect=win.frameElement.getBoundingClientRect();
        top=Math.max(0,-rect.top);
        bottom=Math.min(bottom,outer.innerHeight-rect.top);
      }
      const height=Math.max(1,bottom-top);
      dialog.style.setProperty('--hmc-center',(top+height/2)+'px');
      dialog.style.setProperty('--hmc-height',Math.max(1,height-24)+'px');
    }
    let dialogTrigger = open;
    function openDialog(trigger) {
      dialogTrigger = trigger;
      draft = new Set(selected);
      paintDraft();
      positionDialog();
      dialog.showModal();
      close.focus({preventScroll:true});
      win.addEventListener('resize',positionDialog);
      if(outer) {
        outer.addEventListener('scroll',positionDialog,{passive:true});
        outer.addEventListener('resize',positionDialog);
      }
    }
    open.onclick = () => openDialog(open);
    viewSelect.onchange = () => {
      const preset = presets.find(item => item.id === viewSelect.value);
      if (preset) commit(preset.keys());
      else {
        paintToolbar();
        openDialog(viewSelect);
      }
    };
    dialog.addEventListener('click',event=>{
      if(event.target!==dialog)return;
      const r=dialog.getBoundingClientRect();
      if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)dialog.close();
    });
    dialog.addEventListener('close',()=>{
      win.removeEventListener('resize',positionDialog);
      if(outer) {
        outer.removeEventListener('scroll',positionDialog);
        outer.removeEventListener('resize',positionDialog);
      }
      dialogTrigger.focus({preventScroll:true});
    });
    paintToolbar();
    return {setKeys(keys) {
      selected=keySet(keys);
      paintToolbar();
      if(dialog.open) {draft=new Set(selected); paintDraft();}
    }};
  }
  window.HotelCurvePicker={mount};
})();
