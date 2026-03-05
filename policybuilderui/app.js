/* ══════════════════════════════════════════════════
   STATE
══════════════════════════════════════════════════ */
let jsonData=null, originalData=null, fileName='untitled.json', isDirty=false, viewMode='dashboard', modalTarget=null;
let touchedPaths=new Set();
let cardMode='nested';
try{
  const saved=localStorage.getItem('policybuilder.cardMode');
  if(saved==='classic'||saved==='nested')cardMode=saved;
}catch{}

/* ══════════════════════════════════════════════════
   FILE I/O
══════════════════════════════════════════════════ */
document.getElementById('file-input').addEventListener('change', e=>{
  if(e.target.files.length) loadFile(e.target.files[0]); e.target.value='';
});
['dragover','dragleave','drop'].forEach(ev=>document.body.addEventListener(ev, e=>{
  e.preventDefault();
  const dz=document.getElementById('drop-zone');
  if(ev==='dragover') dz.classList.add('drag-over');
  else if(ev==='dragleave') dz.classList.remove('drag-over');
  else{dz.classList.remove('drag-over'); if(e.dataTransfer.files[0]) loadFile(e.dataTransfer.files[0]);}
}));
function loadFile(file){
  fileName=file.name;
  const r=new FileReader();
  r.onload=ev=>{try{jsonData=JSON.parse(ev.target.result);originalData=cloneJSON(jsonData);touchedPaths.clear();onLoaded();}catch(err){alert('Invalid JSON:\n'+err.message);}};
  r.readAsText(file);
}
function newDocument(){jsonData={};originalData=cloneJSON(jsonData);touchedPaths.clear();fileName='untitled.json';isDirty=false;onLoaded();}
function onLoaded(){isDirty=false;diagramCollapsed.clear();diagramExpanded.clear();updateUI();setStatus('Loaded',false);}
function saveFile(){
  const a=Object.assign(document.createElement('a'),{
    href:URL.createObjectURL(new Blob([JSON.stringify(jsonData,null,2)],{type:'application/json'})),
    download:fileName
  });
  a.click();URL.revokeObjectURL(a.href);originalData=cloneJSON(jsonData);touchedPaths.clear();isDirty=false;setStatus('Saved',false);
}
function copyJson(){
  navigator.clipboard.writeText(JSON.stringify(jsonData,null,2)).then(()=>setStatus('Copied!',false));
}
function resetDocument(){
  if(originalData===null)return;
  jsonData=cloneJSON(originalData);
  touchedPaths.clear();
  isDirty=false;
  diagramCollapsed.clear();
  diagramExpanded.clear();
  updateUI();
  setStatus('Reset to loaded version',false);
}

/* ══════════════════════════════════════════════════
   UI ROUTING
══════════════════════════════════════════════════ */
function updateUI(){
  const has=jsonData!==null;
  document.getElementById('drop-zone').style.display=has?'none':'flex';
  ['dashboard','diagram','tree','raw'].forEach(v=>{
    const el=document.getElementById(v+'-view');
    el.classList.toggle('visible',has&&viewMode===v);
  });
  document.getElementById('file-label').textContent=has?fileName:'No file';
  document.getElementById('save-btn').disabled=!has;
  document.getElementById('copy-btn').disabled=!has;
  updateResetButtonState();
  updateCardModeUI();
  ['dashboard','diagram','tree','raw'].forEach(v=>
    document.getElementById('vbtn-'+v).classList.toggle('active',viewMode===v));
  if(!has)return;
  if(viewMode==='dashboard') renderDashboard();
  else if(viewMode==='diagram') renderDiagram();
  else if(viewMode==='tree') renderTree();
  else syncRaw();
  updateSB();
}
function switchView(mode){
  if(viewMode==='raw'&&mode!=='raw') applyRaw(true);
  viewMode=mode; updateUI();
}
function setCardMode(mode){
  if(mode!=='classic'&&mode!=='nested')return;
  cardMode=mode;
  try{localStorage.setItem('policybuilder.cardMode',mode);}catch{}
  updateCardModeUI();
  if(jsonData&&viewMode==='dashboard')renderDashboard();
}
function updateCardModeUI(){
  document.querySelectorAll('[data-card-mode]').forEach(btn=>{
    btn.classList.toggle('active',btn.dataset.cardMode===cardMode);
  });
}
function syncRaw(){
  document.getElementById('raw-ed').value=JSON.stringify(jsonData,null,2);
  document.getElementById('raw-status').textContent='';
}
function updateResetButtonState(){
  const btn=document.getElementById('reset-btn');
  if(!btn)return;
  const has=jsonData!==null;
  btn.disabled=!has||originalData===null||!isDirty;
}
function setStatus(msg,mod){
  if(mod!==false) isDirty=true;
  document.getElementById('stext').textContent=msg;
  document.getElementById('sdot').className='sdot '+(isDirty?'mod':'ok');
  updateResetButtonState();
}
function updateSB(){
  const t=typeOf(jsonData);
  const sz=JSON.stringify(jsonData).length;
  const info=t==='array'?`Array · ${jsonData.length} items · ${sz.toLocaleString()} B`
    :`Object · ${Object.keys(jsonData||{}).length} keys · ${sz.toLocaleString()} B`;
  document.getElementById('sinfo').textContent=info;
}
function markDirty(){isDirty=true;setStatus('Modified');updateSB();}

/* ══════════════════════════════════════════════════
   CORE HELPERS
══════════════════════════════════════════════════ */
function typeOf(v){if(v===null)return 'null';if(Array.isArray(v))return 'array';return typeof v;}
function getP(path){let o=jsonData;for(const k of path)o=o[k];return o;}
function setP(path,val){
  if(!path.length){jsonData=val;return;}
  let o=jsonData;for(let i=0;i<path.length-1;i++)o=o[path[i]];
  o[path[path.length-1]]=val;
}
function delP(path){
  if(!path.length)return;
  const par=getP(path.slice(0,-1));
  const k=path[path.length-1];
  if(Array.isArray(par))par.splice(k,1);else delete par[k];
}
function el(tag,cls){const e=document.createElement(tag);if(cls)e.className=cls;return e;}
function div(cls){return el('div',cls);}
function span(cls,txt){const s=el('span',cls);if(txt!==undefined)s.textContent=txt;return s;}
function cloneJSON(v){return JSON.parse(JSON.stringify(v));}
function pathKey(path){return path.map(k=>String(k)).join('\u0001');}
function touchPath(path){
  for(let i=0;i<=path.length;i++)touchedPaths.add(pathKey(path.slice(0,i)));
}
function isPathTouched(path){return touchedPaths.has(pathKey(path));}
function iconEl(name,cls){
  const ns='http://www.w3.org/2000/svg';
  const svg=document.createElementNS(ns,'svg');
  svg.setAttribute('viewBox','0 0 24 24');
  svg.setAttribute('aria-hidden','true');
  svg.setAttribute('class',cls||'ico');
  const p=d=>{const n=document.createElementNS(ns,'path');n.setAttribute('d',d);svg.appendChild(n);};
  const c=(x,y,r)=>{const n=document.createElementNS(ns,'circle');n.setAttribute('cx',x);n.setAttribute('cy',y);n.setAttribute('r',r);svg.appendChild(n);};
  const r=(x,y,w,h,rx)=>{const n=document.createElementNS(ns,'rect');n.setAttribute('x',x);n.setAttribute('y',y);n.setAttribute('width',w);n.setAttribute('height',h);if(rx)n.setAttribute('rx',rx);svg.appendChild(n);};
  if(name==='user'){c('12','8','3');p('M5 20c1.8-3.8 4.2-5 7-5s5.2 1.2 7 5');return svg;}
  if(name==='users'){c('9','9','2.5');c('16.5','8','2.2');p('M3.5 20c1.5-3 3.5-4 5.5-4s4 .9 5.5 4');p('M12.5 20c1.2-2.2 2.8-3.2 4.5-3.2');return svg;}
  if(name==='shield'){p('M12 3l7 3v5c0 5-2.8 8-7 10-4.2-2-7-5-7-10V6z');return svg;}
  if(name==='app'){r('4','4','16','16','2');p('M8 8h8M8 12h8M8 16h5');return svg;}
  if(name==='file'){p('M7 3h8l4 4v14H7z');p('M15 3v4h4');p('M10 12h6M10 16h6');return svg;}
  if(name==='ruler'){p('M4 16l10-10 6 6-10 10H4z');p('M9 11l4 4M12 8l4 4');return svg;}
  if(name==='pin'){p('M12 21s6-6.2 6-10a6 6 0 0 0-12 0c0 3.8 6 10 6 10z');c('12','11','2.2');return svg;}
  if(name==='settings'){c('12','12','2.8');p('M12 4v2M12 18v2M4 12h2M18 12h2M6.3 6.3l1.4 1.4M16.3 16.3l1.4 1.4M17.7 6.3l-1.4 1.4M7.7 16.3l-1.4 1.4');return svg;}
  if(name==='key'){c('8','12','2.6');p('M10.5 12H20');p('M16 12v2M18.5 12v2');return svg;}
  if(name==='building'){r('5','4','14','16','1.2');p('M9 8h1M12 8h1M15 8h1M9 11h1M12 11h1M15 11h1M11 20v-4h2v4');return svg;}
  if(name==='bell'){p('M12 4a4 4 0 0 1 4 4v3.5l1.8 2.8H6.2L8 11.5V8a4 4 0 0 1 4-4z');p('M10 17.8a2 2 0 0 0 4 0');return svg;}
  if(name==='alert'){p('M12 3 21 20H3z');p('M12 9v5M12 17h.01');return svg;}
  if(name==='bolt'){p('M13 3 6 13h5l-1 8 8-11h-5z');return svg;}
  if(name==='tag'){p('M4 10V4h6l10 10-6 6L4 10z');c('8','8','1');return svg;}
  if(name==='folder'){p('M3 7h6l2 2h10v9H3z');p('M3 9h18');return svg;}
  if(name==='plus'){r('4','4','16','16','2');p('M12 8v8M8 12h8');return svg;}
  if(name==='trash'){p('M4 7h16M9 7V5h6v2M8 7l1 12h6l1-12');return svg;}
  if(name==='copy'){r('9','9','10','10','1.5');p('M6 15H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v1');return svg;}
  if(name==='document'){p('M7 3h8l4 4v14H7z');p('M15 3v4h4');p('M10 12h6M10 16h6');return svg;}
  return iconEl('folder',cls);
}

/* key → human label */
function keyLabel(key){
  return String(key)
    .replace(/([a-z])([A-Z])/g,'$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g,'$1 $2')
    .replace(/[_\-]+/g,' ')
    .trim()
    .replace(/\b\w/g,c=>c.toUpperCase());
}

/* ══════════════════════════════════════════════════
   VALUE CLASSIFICATION
══════════════════════════════════════════════════ */
const RE_DATE=/^\d{4}-\d{2}-\d{2}(T[\d:.+Z-]+)?$/;
const RE_UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const RE_URL=/^https?:\/\//i;
const RE_STATUS=/^(state|status|mode|type|priority|enforcement|phase|visibility|disposition|action|result|outcome|severity)$/i;
const RE_BLOB=/(_raw|_json|rawValue|xmlBody|script|body|template|content)$/i;

function classify(val,key){
  const t=typeOf(val);
  if(t==='null')return 'null';
  if(t==='boolean')return 'boolean';
  if(t==='number')return 'number';
  if(t==='array'){
    if(!val.length)return 'arr-empty';
    const types=[...new Set(val.map(typeOf))];
    return types.every(x=>x!=='object'&&x!=='array')?'arr-prim':'arr-obj';
  }
  if(t==='object')return 'object';
  // string
  if(RE_URL.test(val))return 'url';
  if(RE_DATE.test(val))return 'date';
  if(RE_UUID.test(val))return 'uuid';
  if(RE_STATUS.test(key||''))return 'status';
  if(RE_BLOB.test(key||'')||val.length>300)return 'textarea';
  if(val.length>80)return 'str-long';
  return 'string';
}

/* ══════════════════════════════════════════════════
   WIDGET FACTORIES
══════════════════════════════════════════════════ */
function wNull(){return span('w-null','null');}
function wDate(str){
  const w=span('w-date');
  try{const d=new Date(str);const abbr=el('abbr');abbr.title=str;abbr.textContent=d.toLocaleString('en-GB',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'});w.appendChild(abbr);}
  catch{w.textContent=str;}
  return w;
}
function wBadge(val){
  const slug=String(val).toLowerCase().replace(/[^a-z0-9]/g,'');
  const s=span('w-badge wb-'+slug);s.textContent=val;
  // fallback if no specific class matched
  const style=getComputedStyle(s);
  if(style.backgroundColor==='rgba(0, 0, 0, 0)'){s.classList.add('wb-default');}
  return s;
}
function wBoolSel(val,path){
  // val can be true, false, or null
  const s=document.createElement('select');
  const valCls=val===null?'val-null':val?'val-true':'val-false';
  s.className='w-boolsel '+valCls;
  [{v:'true',t:'true'},{v:'false',t:'false'},{v:'null',t:'null'}].forEach(opt=>{
    const o=document.createElement('option');o.value=opt.v;o.textContent=opt.t;
    if(String(val)===opt.v||(val===null&&opt.v==='null'))o.selected=true;
    s.appendChild(o);
  });
  s.addEventListener('change',()=>{
    const nv=s.value==='null'?null:s.value==='true';
    s.className='w-boolsel '+(nv===null?'val-null':nv?'val-true':'val-false');
    setP(path,nv);touchPath(path);markDirty();
  });
  return s;
}
function wBool(val,path){return wBoolSel(val,path);} // compat
function wText(val,path,css){
  const isLong=css==='long'||css==='str-long';
  let el;
  if(isLong){
    el=document.createElement('textarea');
    el.className='w-text '+(css||'');el.value=val;el.rows=3;
    el.addEventListener('change',()=>{setP(path,el.value);touchPath(path);markDirty();});
  } else {
    el=document.createElement('input');el.type='text';
    el.className='w-text '+(css||'');el.value=val;
    el.addEventListener('change',()=>{setP(path,el.value);touchPath(path);markDirty();});
  }
  return el;
}
function wNum(val,path){
  const inp=document.createElement('input');inp.type='number';inp.className='w-num';inp.value=val;
  inp.addEventListener('change',()=>{setP(path,Number(inp.value));touchPath(path);markDirty();});
  return inp;
}
function wUrl(val){
  const a=el('a','w-url');a.href=val;a.target='_blank';a.rel='noopener';a.textContent=val;return a;
}
function wUuid(val,path){return wText(val,path,'muted');}

function numLiteral(txt){return /^[-+]?\d+(\.\d+)?([eE][-+]?\d+)?$/.test(String(txt||'').trim());}
function makePrimTypeSelect(typeVal){
  const s=document.createElement('select');
  s.className='pv-type';
  ['string','number','boolean','null'].forEach(t=>{const o=document.createElement('option');o.value=t;o.textContent=t;s.appendChild(o);});
  s.value=typeVal;
  return s;
}
function makePrimValueControl(type,val){
  if(type==='boolean'){
    const s=document.createElement('select');
    s.className='pv-bool';
    ['true','false'].forEach(v=>{const o=document.createElement('option');o.value=v;o.textContent=v;s.appendChild(o);});
    s.value=String(val)==='true'?'true':'false';
    return s;
  }
  const i=document.createElement('input');
  i.type='text';
  i.className='pv-input'+(type==='number'?' number':'');
  if(type==='null'){
    i.value='null';
    i.classList.add('readonly');
    i.readOnly=true;
    return i;
  }
  i.value=val===null||val===undefined?'':String(val);
  i.placeholder=type==='number'?'Numeric value':'String value';
  return i;
}
function parsePrimValue(type,control){
  if(type==='null')return{ok:true,value:null};
  if(type==='boolean')return{ok:true,value:String(control.value)==='true'};
  const raw=String(control.value||'');
  if(type==='number'){
    if(!numLiteral(raw))return{ok:false,error:'Invalid number'};
    return{ok:true,value:Number(raw)};
  }
  return{ok:true,value:raw};
}
function refreshDashboardIfVisible(){if(viewMode==='dashboard')renderDashboard();}
function primEditor(key,val,path){
  const wrap=div('pv-row');
  if(isPathTouched(path))wrap.classList.add('edited');
  const name=span('pv-name',keyLabel(key==null||key===''?'value':key));
  let currentType=(()=>{const t=typeOf(val);return t==='string'||t==='number'||t==='boolean'||t==='null'?t:'string';})();
  const typeSel=makePrimTypeSelect(currentType);
  const valueWrap=div('');
  let control=makePrimValueControl(currentType,val);
  valueWrap.appendChild(control);
  const acts=div('pv-acts');
  const applyBtn=el('button','pv-btn apply');applyBtn.type='button';applyBtn.textContent='Apply';
  const remBtn=el('button','pv-btn remove');remBtn.type='button';remBtn.textContent='Remove';
  if(!path.length)remBtn.disabled=true;
  acts.appendChild(applyBtn);acts.appendChild(remBtn);

  const apply=()=>{
    const parsed=parsePrimValue(currentType,control);
    if(!parsed.ok){
      if(control.classList)control.classList.add('err');
      control.title=parsed.error||'Invalid value';
      return;
    }
    if(control.classList)control.classList.remove('err');
    control.title='';
    setP(path,parsed.value);
    touchPath(path);
    markDirty();
    refreshDashboardIfVisible();
  };

  typeSel.addEventListener('change',()=>{
    const prevRaw=control.value;
    currentType=typeSel.value;
    const seed=currentType==='boolean'?(String(prevRaw)==='false'?false:true):prevRaw;
    const next=makePrimValueControl(currentType,seed);
    valueWrap.innerHTML='';
    valueWrap.appendChild(next);
    control=next;
    if(control.tagName!=='SELECT')control.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();apply();}});
  });

  applyBtn.addEventListener('click',apply);
  remBtn.addEventListener('click',()=>{
    if(!path.length)return;
    delP(path);
    touchPath(path.slice(0,-1));
    markDirty();
    refreshDashboardIfVisible();
  });
  if(control.tagName!=='SELECT')control.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();apply();}});

  wrap.appendChild(name);
  wrap.appendChild(typeSel);
  wrap.appendChild(valueWrap);
  wrap.appendChild(acts);
  return wrap;
}
function treePrimEditor(path,val,opts){
  opts=opts||{};
  const wrap=div('tree-pe');
  let currentType=(()=>{const t=typeOf(val);return t==='string'||t==='number'||t==='boolean'||t==='null'?t:'string';})();
  const typeSel=makePrimTypeSelect(currentType);
  const valueWrap=div('');
  let control=makePrimValueControl(currentType,val);
  valueWrap.appendChild(control);
  const acts=div('pv-acts');
  const applyBtn=el('button','pv-btn apply');applyBtn.type='button';applyBtn.textContent='Apply';
  const cancelBtn=el('button','pv-btn cancel');cancelBtn.type='button';cancelBtn.textContent='Cancel';
  const remBtn=el('button','pv-btn remove');remBtn.type='button';remBtn.textContent='Remove';
  if(!path.length)remBtn.disabled=true;
  acts.appendChild(applyBtn);acts.appendChild(cancelBtn);acts.appendChild(remBtn);

  const apply=()=>{
    const parsed=parsePrimValue(currentType,control);
    if(!parsed.ok){
      if(control.classList)control.classList.add('err');
      control.title=parsed.error||'Invalid value';
      return;
    }
    if(control.classList)control.classList.remove('err');
    control.title='';
    setP(path,parsed.value);
    touchPath(path);
    markDirty();
    if(typeof opts.onDone==='function')opts.onDone('apply');
    renderTree();
  };

  typeSel.addEventListener('change',()=>{
    const prevRaw=control.value;
    currentType=typeSel.value;
    const seed=currentType==='boolean'?(String(prevRaw)==='false'?false:true):prevRaw;
    const next=makePrimValueControl(currentType,seed);
    valueWrap.innerHTML='';
    valueWrap.appendChild(next);
    control=next;
    if(control.tagName!=='SELECT')control.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();apply();}});
  });

  applyBtn.addEventListener('click',apply);
  cancelBtn.addEventListener('click',()=>{
    if(typeof opts.onCancel==='function')opts.onCancel();
  });
  remBtn.addEventListener('click',()=>{
    if(!path.length)return;
    delP(path);
    touchPath(path.slice(0,-1));
    markDirty();
    if(typeof opts.onDone==='function')opts.onDone('remove');
    renderTree();
  });
  if(control.tagName!=='SELECT')control.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();apply();}});

  wrap.appendChild(typeSel);
  wrap.appendChild(valueWrap);
  wrap.appendChild(acts);
  return wrap;
}

/* pick widget for a primitive or known value */
function primWidget(val,key,path){
  return primEditor(key,val,path);
}

/* ══════════════════════════════════════════════════
   CHIP LIST
══════════════════════════════════════════════════ */
function chipList(arr,path){
  const wrap=div('chip-list');
  const render=()=>{
    wrap.innerHTML='';
    if(!arr.length)wrap.appendChild(span('chip-empty','empty'));
    arr.forEach((item,i)=>{
      const c=div('chip');
      const txt=span('chip-text',String(item));
      txt.contentEditable='true';
      txt.spellcheck=false;
      txt.addEventListener('blur',()=>{
        const nv=txt.textContent.trim();
        if(nv!==String(item)){arr[i]=nv;setP(path,arr);touchPath(path);markDirty();}
      });
      txt.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();txt.blur();}});
      const del=el('button','chip-del');del.title='Remove';
      del.appendChild(iconEl('trash','ico'));
      del.addEventListener('click',()=>{arr.splice(i,1);setP(path,arr);touchPath(path);markDirty();render();});
      c.appendChild(txt);c.appendChild(del);wrap.appendChild(c);
    });
    const add=el('button','chip-add');add.title='Add item';
    add.appendChild(iconEl('plus','ico'));
    add.addEventListener('click',()=>{
      const v=prompt('New value:');if(v===null)return;
      arr.push(v);setP(path,arr);touchPath(path);markDirty();render();
    });
    wrap.appendChild(add);
  };
  render();return wrap;
}

/* ══════════════════════════════════════════════════
   SMART ARRAY CARD RENDERERS
══════════════════════════════════════════════════ */
const SUMMARY_KEYS=/^(name|displayName|display_name|title|label|subject|description|identifier|DisplayName|displayLabel)$/i;
const ID_KEYS=/^(id|identifier|guid|uuid|objectid|object_id|policyid|policy_id)$/i;
const PRIORITY_KEYS=/^priority$/i;
const DISABLED_KEYS=/^(disabled|isdisabled)$/i;
const ENABLED_KEYS=/^(enabled|isenabled|active|isactive)$/i;

function arrCols(arr){
  const freq={};
  arr.forEach(row=>{if(row&&typeof row==='object'&&!Array.isArray(row))Object.keys(row).forEach(k=>freq[k]=(freq[k]||0)+1);});
  return Object.entries(freq).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])).map(([k])=>k);
}

function arrObjView(arr,path){
  const cols=arrCols(arr);
  const wrap=div('');
  const tb=div('icl-toolbar');
  tb.appendChild(span('icl-toolbar-info',arr.length+' items \u00b7 '+cols.length+' fields'));
  tb.appendChild(span('card-count',cardMode==='nested'?'Nested mode':'Card mode'));
  wrap.appendChild(tb);
  const inner=cardMode==='nested'?buildNestedCardList(arr,path):buildClassicCardList(arr,path);
  inner.classList.add('arr-inner',cardMode==='nested'?'arr-inner-nested':'arr-inner-classic');
  wrap.appendChild(inner);
  return wrap;
}

function primaryLabel(item,i){
  let primary='(item '+i+')';
  if(item&&typeof item==='object'){
    const keys=Object.keys(item);
    const sk=keys.find(k=>SUMMARY_KEYS.test(k))||keys.find(k=>typeOf(item[k])==='string'&&item[k]&&item[k].length<80);
    if(sk&&item[sk]!=null)primary=String(item[sk]).substring(0,70);
  }
  return primary;
}

function objectIdentifier(item,index){
  const fallback='#'+index;
  if(!item||typeof item!=='object'||Array.isArray(item))return fallback;
  const key=Object.keys(item).find(k=>ID_KEYS.test(k)&&item[k]!=null&&String(item[k]).trim()!=='');
  if(!key)return fallback;
  const raw=String(item[key]).trim();
  if(RE_UUID.test(raw))return raw;
  return fallback+' · '+raw.substring(0,48);
}

function objectMetadataBadges(item){
  const out=[];
  if(!item||typeof item!=='object'||Array.isArray(item))return out;
  Object.keys(item).forEach(k=>{
    const val=item[k];
    if(val===undefined||val===null)return;
    if(PRIORITY_KEYS.test(k))out.push({text:'Priority: '+String(val),tone:'priority'});
    else if(DISABLED_KEYS.test(k))out.push({text:val?'Disabled':'Enabled',tone:val?'danger':'ok'});
    else if(ENABLED_KEYS.test(k))out.push({text:val?'Enabled':'Disabled',tone:val?'ok':'danger'});
  });
  return out.slice(0,3);
}

function objectValuePreview(val){
  const t=typeOf(val);
  if(t==='array')return '['+val.length+' items]';
  if(t==='object')return '{'+Object.keys(val||{}).length+' keys}';
  return String(val);
}

function makeTypeBadge(type){
  const b=span('oi-type-badge',type);
  b.classList.add('oi-type-'+type);
  return b;
}

function makeBoolToggle(val,path){
  const wrap=div('oi-bool-wrap');
  const tog=el('label','toggle');
  const inp=document.createElement('input');
  inp.type='checkbox';
  inp.checked=Boolean(val);
  const slider=span('tslider');
  tog.appendChild(inp);
  tog.appendChild(slider);
  const txt=span('oi-bool-text',val?'true':'false');
  inp.addEventListener('change',()=>{
    const nv=inp.checked;
    txt.textContent=nv?'true':'false';
    setP(path,nv);
    touchPath(path);
    markDirty();
  });
  wrap.appendChild(tog);
  wrap.appendChild(txt);
  return wrap;
}

function makeObjectPropertyCard(key,val,path){
  const card=div('oi-prop-card');
  if(isPathTouched(path))card.classList.add('edited');
  card.appendChild(span('oi-prop-label',keyLabel(key)));
  const main=div('oi-prop-main');
  const valueEl=div('oi-prop-value');
  const side=div('oi-prop-side');
  const t=typeOf(val);

  if(t==='null'){
    valueEl.appendChild(span('oi-null-pill','null'));
    side.appendChild(makeTypeBadge('null'));
  } else if(t==='boolean'){
    valueEl.appendChild(span('oi-prop-value-text',val?'Enabled':'Disabled'));
    side.appendChild(makeBoolToggle(val,path));
  } else if(t==='number'){
    const inp=wNum(val,path);
    inp.classList.add('oi-inline-input');
    valueEl.appendChild(inp);
    side.appendChild(makeTypeBadge('number'));
  } else if(t==='string'){
    const longVal=String(val).length>120||String(val).includes('\n');
    const inp=wText(val,path,longVal?'long':'');
    inp.classList.add('oi-inline-input');
    if(longVal)inp.classList.add('oi-inline-area');
    valueEl.appendChild(inp);
    side.appendChild(makeTypeBadge('string'));
  } else {
    valueEl.appendChild(span('oi-prop-value-text',objectValuePreview(val)));
    side.appendChild(makeTypeBadge(t));
  }

  main.appendChild(valueEl);
  main.appendChild(side);
  card.appendChild(main);
  return card;
}

function renderObjectInspectorCards(item,itemPath){
  const grid=div('oi-prop-grid');
  if(item&&typeof item==='object'&&!Array.isArray(item)){
    const keys=Object.keys(item);
    if(!keys.length){grid.appendChild(span('chip-empty','Empty object {}'));return grid;}
    keys.forEach(k=>grid.appendChild(makeObjectPropertyCard(k,item[k],[...itemPath,k])));
    return grid;
  }
  grid.appendChild(makeObjectPropertyCard('value',item,itemPath));
  return grid;
}

function renderObjectInspectorTable(item,itemPath){
  const wrap=div('oi-table-wrap');
  if(item&&typeof item==='object'&&!Array.isArray(item)){
    Object.keys(item).forEach(k=>{
      const fp=[...itemPath,k];
      const t=typeOf(item[k]);
      if(t!=='object'&&t!=='array'){
        wrap.appendChild(primWidget(item[k],k,fp));
      } else {
        const row=div('field');
        row.appendChild(span('field-label',keyLabel(k)));
        const fb=div('field-body');
        const preview=t==='array'?'['+item[k].length+']':(item[k]&&Object.keys(item[k]).length?'{'+Object.keys(item[k]).slice(0,3).join(', ')+'\u2026}':'{}');
        const s=span('obj-preview',preview);s.title=JSON.stringify(item[k],null,2);
        fb.appendChild(s);
        row.appendChild(fb);
        wrap.appendChild(row);
      }
    });
    return wrap;
  }
  wrap.appendChild(primWidget(item,'Value',itemPath));
  return wrap;
}

function buildClassicCardList(arr,path){
  const container=div('');
  const render=()=>{
    container.innerHTML='';
    arr.forEach((item,i)=>{
      const itemPath=[...path,i];
      const icard=div('oi-group-card');
      if(isPathTouched(itemPath))icard.classList.add('edited');
      const head=div('oi-group-head');
      const left=div('oi-group-head-left');
      const titleRow=div('oi-title-row');
      titleRow.appendChild(span('oi-group-title',objectIdentifier(item,i)));
      const badges=objectMetadataBadges(item);
      if(badges.length){
        const badgeWrap=div('oi-meta-badges');
        badges.forEach(meta=>{
          const badge=span('oi-meta-badge oi-meta-'+meta.tone,meta.text);
          badgeWrap.appendChild(badge);
        });
        titleRow.appendChild(badgeWrap);
      }
      left.appendChild(titleRow);
      left.appendChild(span('oi-group-subtitle',primaryLabel(item,i)));
      head.appendChild(left);

      const right=div('oi-group-head-right');
      const del=el('button','icard-del');del.title='Delete';
      del.appendChild(iconEl('trash','ico'));
      del.addEventListener('click',e=>{e.stopPropagation();if(!confirm('Delete item #'+i+'?'))return;arr.splice(i,1);setP(path,arr);touchPath(path);markDirty();render();});
      right.appendChild(del);
      const chev=span('icard-chev open','\u203a');
      right.appendChild(chev);
      head.appendChild(right);
      icard.appendChild(head);
      const body=div('oi-group-body');
      body.appendChild(renderObjectInspectorCards(item,itemPath));
      icard.appendChild(body);
      head.addEventListener('click',e=>{
        const target=e.target;
        if(target&&target.closest&&target.closest('.icard-del'))return;
        const c=body.classList.toggle('hidden');
        chev.classList.toggle('open',!c);
      });
      container.appendChild(icard);
    });
    const addRow=div('icl-toolbar');addRow.style.justifyContent='flex-end';
    const addBtn=el('button','btn');
    addBtn.appendChild(iconEl('plus','ico'));
    addBtn.appendChild(document.createTextNode(' Add item'));
    addBtn.addEventListener('click',()=>openModal(path,true));
    addRow.appendChild(addBtn);container.appendChild(addRow);
  };
  render();return container;
}

function makeNestedNode(label,val,path,depth){
  const t=typeOf(val);
  if(t!=='object'&&t!=='array'){
    return primWidget(val,label||'Value',path);
  }
  const node=div('nv-node'+(depth? ' nv-sub':''));
  const head=div('nv-head');
  const tog=span('nv-tog open','\u203a');
  const title=span('nv-title',label===null?'Item':keyLabel(label));
  const badge=span('nv-badge',t==='array'?val.length+' items':Object.keys(val).length+' keys');
  const add=el('button','card-add-btn');
  add.appendChild(iconEl('plus','ico'));
  add.title='Add';
  add.addEventListener('click',e=>{e.stopPropagation();openModal(path,t==='array');});
  head.appendChild(tog);head.appendChild(title);head.appendChild(badge);head.appendChild(add);
  const body=div('nv-body');
  if(t==='array'){
    if(!val.length)body.appendChild(span('chip-empty','Empty array'));
    else val.forEach((item,i)=>body.appendChild(makeNestedNode('#'+i,item,[...path,i],depth+1)));
  } else {
    const keys=Object.keys(val);
    if(!keys.length)body.appendChild(span('chip-empty','Empty object {}'));
    else keys.forEach(k=>body.appendChild(makeNestedNode(k,val[k],[...path,k],depth+1)));
  }
  head.addEventListener('click',()=>{const c=body.classList.toggle('hidden');tog.classList.toggle('open',!c);});
  node.appendChild(head);
  node.appendChild(body);
  return node;
}

function buildNestedCardList(arr,path){
  const container=div('');
  const render=()=>{
    container.innerHTML='';
    arr.forEach((item,i)=>{
      const card=div('nv-item');
      if(isPathTouched([...path,i]))card.classList.add('edited');
      const head=div('nv-item-head');
      const chev=span('icard-chev open','\u203a');
      const title=span('nv-item-title','#'+i+'  '+primaryLabel(item,i));
      const meta=span('nv-item-meta',typeOf(item));
      const del=el('button','icard-del');
      del.appendChild(iconEl('trash','ico'));
      del.title='Delete';
      del.addEventListener('click',e=>{e.stopPropagation();if(!confirm('Delete item #'+i+'?'))return;arr.splice(i,1);setP(path,arr);touchPath(path);markDirty();render();});
      head.appendChild(chev);head.appendChild(title);head.appendChild(meta);head.appendChild(del);
      const body=div('nv-item-body');
      const t=typeOf(item);
      if(t==='object'){
        const keys=Object.keys(item);
        if(!keys.length)body.appendChild(span('chip-empty','Empty object {}'));
        else keys.forEach(k=>body.appendChild(makeNestedNode(k,item[k],[...path,i,k],0)));
      } else if(t==='array'){
        if(!item.length)body.appendChild(span('chip-empty','Empty array'));
        else item.forEach((entry,idx)=>body.appendChild(makeNestedNode('#'+idx,entry,[...path,i,idx],0)));
      } else {
        body.appendChild(primWidget(item,'Value',[...path,i]));
      }
      head.addEventListener('click',()=>{const c=body.classList.toggle('hidden');chev.classList.toggle('open',!c);});
      card.appendChild(head);
      card.appendChild(body);
      container.appendChild(card);
    });
    const addRow=div('icl-toolbar');
    addRow.style.justifyContent='flex-end';
    const addBtn=el('button','btn');
    addBtn.appendChild(iconEl('plus','ico'));
    addBtn.appendChild(document.createTextNode(' Add item'));
    addBtn.addEventListener('click',()=>openModal(path,true));
    addRow.appendChild(addBtn);
    container.appendChild(addRow);
  };
  render();
  return container;
}

/* ══════════════════════════════════════════════════
   NESTED OBJECT → list of field rows
══════════════════════════════════════════════════ */
function objFields(obj,path){
  const wrap=div('nv-nested-root');
  const keys=Object.keys(obj);
  if(!keys.length){wrap.appendChild(span('chip-empty','Empty object {}'));return wrap;}
  keys.forEach(k=>wrap.appendChild(makeNestedNode(k,obj[k],[...path,k],0)));
  return wrap;
}
function objCards(obj,path){
  const wrap=div('');
  const keys=Object.keys(obj);
  if(!keys.length){wrap.appendChild(span('chip-empty','Empty object {}'));return wrap;}
  const prim=keys.filter(k=>{const t=typeOf(obj[k]);return t!=='object'&&t!=='array';});
  const complex=keys.filter(k=>{const t=typeOf(obj[k]);return t==='object'||t==='array';});
  if(prim.length){
    const card=div('card');
    const head=div('card-head');
    const chev=span('chevron open','›');
    const ic=span('card-icon');ic.appendChild(iconEl('app','ico'));head.appendChild(ic);
    head.appendChild(span('card-title','Details'));
    head.appendChild(chev);
    const body=div('overview-body');
    prim.forEach(k=>{
      body.appendChild(primWidget(obj[k],k,[...path,k]));
    });
    head.addEventListener('click',()=>{const c=body.classList.toggle('hidden');chev.classList.toggle('open',!c);});
    card.appendChild(head);card.appendChild(body);wrap.appendChild(card);
  }
  complex.forEach(k=>wrap.appendChild(makeCard(k,obj[k],[...path,k],false)));
  return wrap;
}
function subValue(val,key,path){
  const t=typeOf(val);
  if(t==='array'){
    if(!val.length)return span('chip-empty','Empty array');
    const kind=classify(val,key);
    if(kind==='arr-prim')return chipList(val,path);
    return arrObjView(val,path);
  }
  return cardMode==='classic'?objCards(val,path):objFields(val,path);
}

/* ══════════════════════════════════════════════════
   CARD
══════════════════════════════════════════════════ */
function cardIcon(key){
  const lo=String(key).toLowerCase();
  if(/users?|groups?/.test(lo))return'users';
  if(/role/.test(lo))return'shield';
  if(/app|application/.test(lo))return'app';
  if(/policy|content|rule/.test(lo))return'file';
  if(/location/.test(lo))return'pin';
  if(/condition|control|setting|config|session/.test(lo))return'settings';
  if(/grant|permission|scope/.test(lo))return'key';
  if(/tenant/.test(lo))return'building';
  if(/notification/.test(lo))return'bell';
  if(/alert/.test(lo))return'alert';
  if(/action/.test(lo))return'bolt';
  if(/label/.test(lo))return'tag';
  return'folder';
}

function makeCard(key,val,path,open=true){
  const card=div('card');
  if(isPathTouched(path))card.classList.add('edited');
  const head=div('card-head');
  const chev=span('chevron'+(open?' open':''),'›');
  const t=typeOf(val);
  const cnt=t==='array'?val.length:t==='object'?Object.keys(val).length:null;
  const ic=span('card-icon');ic.appendChild(iconEl(cardIcon(key),'ico'));head.appendChild(ic);
  head.appendChild(span('card-title',keyLabel(key)));
  if(cnt!==null)head.appendChild(span('card-count',String(cnt)+(t==='array'?' items':' keys')));
  // add-field button on card
  const addBtn=el('button','card-add-btn');
  addBtn.appendChild(iconEl('plus','ico'));
  addBtn.appendChild(document.createTextNode(' Add'));
  addBtn.title='Add field';
  addBtn.addEventListener('click',e=>{e.stopPropagation();openModal(path,t==='array');});
  head.appendChild(addBtn);
  head.appendChild(chev);
  card.appendChild(head);
  const body=div('card-body'+(open?'':' hidden'));
  const fill=()=>{body.innerHTML='';renderCardBody(val,key,path,body);};
  fill();
  card.appendChild(body);
  head.addEventListener('click',()=>{const c=body.classList.toggle('hidden');chev.classList.toggle('open',!c);if(!c)fill();});
  return card;
}

function renderCardBody(val,key,path,body){
  const t=typeOf(val);
  if(t==='array'){
    if(!val.length){body.appendChild(span('chip-empty','Empty array'));return;}
    const kind=classify(val,key);
    const sec=div('card-section');
    if(kind==='arr-prim')sec.appendChild(chipList(val,path));
    else sec.appendChild(arrObjView(val,path));
    body.appendChild(sec);
    return;
  }
  if(t==='object'){
    const prims=[],complex=[];
    Object.keys(val).forEach(k=>{const t2=typeOf(val[k]);(t2!=='object'&&t2!=='array'?prims:complex).push(k);});
    if(prims.length){
      const g=div('overview-body');
      prims.forEach(k=>{
        g.appendChild(primWidget(val[k],k,[...path,k]));
      });
      body.appendChild(g);
    }
    complex.forEach(k=>{
      const childPath=[...path,k];const childVal=val[k];const childType=typeOf(childVal);
      const sec=div('card-section');
      const slbl=div('section-label');slbl.textContent=keyLabel(k);sec.appendChild(slbl);
      if(childType==='array'){
        if(!childVal.length){sec.appendChild(span('chip-empty','Empty array'));}
        else{const kind=classify(childVal,k);if(kind==='arr-prim')sec.appendChild(chipList(childVal,childPath));else sec.appendChild(arrObjView(childVal,childPath));}
      } else sec.appendChild(cardMode==='classic'?objCards(childVal,childPath):objFields(childVal,childPath));
      body.appendChild(sec);
    });
    if(!Object.keys(val).length)body.appendChild(span('chip-empty','Empty object {}'));
  }
}

/* ══════════════════════════════════════════════════
   ████  DASHBOARD RENDERER  ████
══════════════════════════════════════════════════ */
function renderDashboard(){
  const view=document.getElementById('dashboard-view');
  view.innerHTML='';
  const inner=div('');inner.id='dashboard-inner';view.appendChild(inner);
  if(!jsonData)return;
  const controls=div('dash-controls');
  const modeWrap=div('mode-group');
  modeWrap.appendChild(span('mode-label','Card Mode'));
  const classicBtn=el('button','btn');classicBtn.textContent='Card';classicBtn.dataset.cardMode='classic';classicBtn.addEventListener('click',()=>setCardMode('classic'));
  const nestedBtn=el('button','btn');nestedBtn.textContent='Nested';nestedBtn.dataset.cardMode='nested';nestedBtn.addEventListener('click',()=>setCardMode('nested'));
  modeWrap.appendChild(classicBtn);modeWrap.appendChild(nestedBtn);
  controls.appendChild(modeWrap);
  inner.appendChild(controls);
  updateCardModeUI();
  const t=typeOf(jsonData);

  if(t==='array'){
    const banner=div('root-banner');
    const title=span('root-banner-title',fileName.replace(/\.json$/i,''));
    banner.appendChild(title);
    banner.appendChild(span('count-badge',jsonData.length+' items'));
    // global add btn
    const addBtn=el('button','btn');addBtn.style.marginLeft='auto';
    addBtn.appendChild(iconEl('plus','ico'));
    addBtn.appendChild(document.createTextNode(' Add item'));
    addBtn.addEventListener('click',()=>openModal([],true));
    banner.appendChild(addBtn);
    inner.appendChild(banner);
    if(!jsonData.length){inner.appendChild(span('chip-empty','Empty array'));return;}
    const kind=classify(jsonData,'');
    const card=div('card');const sec=div('card-section');
    if(kind==='arr-prim')sec.appendChild(chipList(jsonData,[]));
    else sec.appendChild(arrObjView(jsonData,[]));
    card.appendChild(sec);inner.appendChild(card);
    return;
  }

  if(t!=='object'){inner.innerHTML='<p style="padding:40px;color:var(--text2)">Unsupported root type: '+t+'</p>';return;}

  const keys=Object.keys(jsonData);
  const primKeys=keys.filter(k=>{const t2=typeOf(jsonData[k]);return t2!=='object'&&t2!=='array';});
  const complexKeys=keys.filter(k=>{const t2=typeOf(jsonData[k]);return t2==='object'||t2==='array';});

  // Overview card
  if(primKeys.length){
    const card=div('card overview-card');
    const head=div('card-head');
    const chev=span('chevron open','›');
    const ovIc=span('card-icon');ovIc.appendChild(iconEl('file','ico'));head.appendChild(ovIc);
    head.appendChild(span('card-title','Overview'));
    const addBtn=el('button','card-add-btn');
    addBtn.appendChild(iconEl('plus','ico'));
    addBtn.appendChild(document.createTextNode(' Add'));
    addBtn.title='Add field to root';
    addBtn.addEventListener('click',e=>{e.stopPropagation();openModal([],false);});
    head.appendChild(addBtn);head.appendChild(chev);card.appendChild(head);
    const body=div('overview-body');
    primKeys.forEach(k=>{
      body.appendChild(primWidget(jsonData[k],k,[k]));
    });
    card.appendChild(body);
    head.addEventListener('click',()=>{const c=body.classList.toggle('hidden');chev.classList.toggle('open',!c);});
    inner.appendChild(card);
  }

  // Complex keys: always full-width cards for consistent layout
  complexKeys.forEach(k=>inner.appendChild(makeCard(k,jsonData[k],[k])));

  // If absolutely no keys
  if(!keys.length){
    const card=div('card');const body=div('card-body');
    body.appendChild(span('chip-empty','Empty object {}'));
    const addBtn=el('button','btn primary');addBtn.style.margin='10px';
    addBtn.appendChild(iconEl('plus','ico'));
    addBtn.appendChild(document.createTextNode(' Add field'));
    addBtn.addEventListener('click',()=>openModal([],false));
    body.appendChild(addBtn);card.appendChild(body);inner.appendChild(card);
  }
}

/* ══════════════════════════════════════════════════
   ████  DIAGRAM VIEW  ████
   Horizontal tree: root → left, leaves → right
   SVG with pan/zoom, collapsible nodes
══════════════════════════════════════════════════ */
let diagramCollapsed=new Set();
let diagramExpanded=new Set();
let diagramMaxDepth=5;
let diagramGroupLimit=8;
let diagramTransform={x:40,y:20,k:1};

const TYPE_COLORS={string:'#86efac',number:'#fbbf24',boolean:'#f472b6',null:'#94a3b8',object:'#7dd3fc',array:'#4cde96',group:'#7e9dff'};

/* build tree data from jsonData */
function shouldAutoGroupNode(val,t,depth){
  // Grouping disabled: keep classic per-key node expansion.
  // This restores one box per key/item with standard edges.
  return false;
}
function shortPreview(v){
  const t=typeOf(v);
  if(t==='null')return'null';
  if(t==='boolean'||t==='number')return String(v);
  if(t==='string')return '"'+String(v).substring(0,24)+(String(v).length>24?'...':'')+'"';
  if(t==='array')return '['+v.length+']';
  return '{'+Object.keys(v||{}).length+'}';
}
function buildGroupItems(val,t){
  const items=[], complex=[];
  if(t==='object'){
    Object.keys(val||{}).forEach(k=>{
      const v=val[k], vt=typeOf(v);
      items.push(keyLabel(k)+': '+shortPreview(v));
      if(vt==='object'||vt==='array')complex.push({key:k,value:v,pathKey:k});
    });
    return{items,complex,total:Object.keys(val||{}).length};
  }
  const list=val||[];
  for(let i=0;i<list.length;i++){
    const v=list[i], vt=typeOf(v);
    if(i<20)items.push('#'+i+': '+shortPreview(v));
    if(vt==='object'||vt==='array')complex.push({key:String(i),value:v,pathKey:i});
  }
  if(list.length>20)items.push('... '+(list.length-20)+' more');
  return{items,complex,total:list.length};
}
function buildGroupNode(val,t,path,depth,id){
  const {items,complex,total}=buildGroupItems(val,t);
  const node={
    id:id+'__group',
    key:t==='object'?'keys':'items',
    type:'group',
    path,
    depth,
    groupBox:true,
    groupItems:items,
    groupHint:total+' '+(t==='object'?'keys':'items'),
    children:[],
    h:NODE_H+Math.min(items.length,10)*12
  };
  if(depth<diagramMaxDepth){
    complex.slice(0,30).forEach(entry=>{
      node.children.push(buildDiagramTree(entry.value,entry.key,[...path,entry.pathKey],depth+1));
    });
    if(complex.length>30)node.children.push({id:node.id+'__more',key:'...and '+(complex.length-30)+' more',type:'null',path:[],depth:depth+1,children:[],more:true,h:NODE_H});
  }
  return node;
}
function buildDiagramTree(val,key,path,depth){
  const t=typeOf(val);
  const id=path.join('\x00');
  const node={id,key,type:t,path,depth,children:[],h:NODE_H};
  if(depth>=diagramMaxDepth)return node;
  if(t==='object'&&val){
    node.group=shouldAutoGroupNode(val,t,depth);
    if(node.group){
      node.groupExpanded=diagramExpanded.has('*')||diagramExpanded.has(id);
      if(node.groupExpanded)node.children.push(buildGroupNode(val,t,path,depth+1,id));
    } else {
      node.collapsed=diagramCollapsed.has(id)&&!diagramExpanded.has('*');
      if(!node.collapsed){
        Object.keys(val).forEach(k=>node.children.push(buildDiagramTree(val[k],String(k),[...path,k],depth+1)));
      }
    }
  } else if(t==='array'&&val){
    node.group=shouldAutoGroupNode(val,t,depth);
    if(node.group){
      node.groupExpanded=diagramExpanded.has('*')||diagramExpanded.has(id);
      if(node.groupExpanded)node.children.push(buildGroupNode(val,t,path,depth+1,id));
    } else {
      node.collapsed=diagramCollapsed.has(id)&&!diagramExpanded.has('*');
      if(!node.collapsed){
        val.slice(0,30).forEach((item,i)=>node.children.push(buildDiagramTree(item,String(i),[...path,i],depth+1)));
        if(val.length>30){node.children.push({id:id+'__more',key:`...and ${val.length-30} more`,type:'null',path:[],depth:depth+1,children:[],more:true,h:NODE_H});}
      }
    }
  } else {
    // leaf: store preview value
    node.value=val;
  }
  return node;
}

/* compute subtree height (count of visible leaf rows) */
function subtreeH(node){
  if(!node.children.length)return 1;
  return node.children.reduce((s,c)=>s+subtreeH(c),0);
}

/* layout: assign x,y to each node */
const NODE_W=160,NODE_H=36,X_GAP=200,Y_GAP=10;
function layout(node,xOffset,yStart){
  node.x=xOffset;
  const h=node.h||NODE_H;
  if(!node.children.length){node.y=yStart;return yStart+h+Y_GAP;}
  let cy=yStart;
  node.children.forEach(c=>{cy=layout(c,xOffset+X_GAP+NODE_W,cy);});
  // center parent on its children span
  const fc=node.children[0],lc=node.children[node.children.length-1];
  const fcy=fc.y+((fc.h||NODE_H)/2), lcy=lc.y+((lc.h||NODE_H)/2);
  node.y=(fcy+lcy)/2-(h/2);
  return cy;
}

/* flatten tree to array */
function flatNodes(node,out=[]){out.push(node);node.children.forEach(c=>flatNodes(c,out));return out;}

function renderDiagram(){
  const wrap=document.getElementById('diagram-svg-wrap');
  const svg=document.getElementById('diagram-svg');
  svg.innerHTML='';

  if(!jsonData){return;}

  const root=buildDiagramTree(jsonData,'root',[],0);
  layout(root,0,0);
  const nodes=flatNodes(root);
  const totalH=subtreeH(root)*(NODE_H+Y_GAP);
  const totalW=nodes.reduce((m,n)=>Math.max(m,n.x),0)+NODE_W+40;

  // group for transform
  const g=document.createElementNS('http://www.w3.org/2000/svg','g');
  g.id='dg';

  // draw edges first (behind nodes)
  const edgeG=document.createElementNS('http://www.w3.org/2000/svg','g');
  nodes.forEach(n=>{
    n.children.forEach(c=>{
      const x1=n.x+NODE_W,y1=n.y+((n.h||NODE_H)/2),x2=c.x,y2=c.y+((c.h||NODE_H)/2);
      const mx=(x1+x2)/2;
      const path=document.createElementNS('http://www.w3.org/2000/svg','path');
      path.setAttribute('d',`M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}`);
      path.setAttribute('fill','none');path.setAttribute('stroke','#2a3050');path.setAttribute('stroke-width','1.5');
      edgeG.appendChild(path);
    });
  });
  g.appendChild(edgeG);

  // draw nodes
  nodes.forEach(n=>{
    const ng=document.createElementNS('http://www.w3.org/2000/svg','g');
    ng.style.cursor=n.groupBox?'default':(n.children.length||n.group||(typeOf(getP(n.path))!=='null'&&(typeOf(getP(n.path))==='object'||typeOf(getP(n.path))==='array'))&&!n.more?'pointer':'default');

    // rect
    const rect=document.createElementNS('http://www.w3.org/2000/svg','rect');
    rect.setAttribute('x',n.x);rect.setAttribute('y',n.y);
    rect.setAttribute('width',NODE_W);rect.setAttribute('height',n.h||NODE_H);
    rect.setAttribute('rx','5');rect.setAttribute('ry','5');
    rect.setAttribute('fill',n.id===''&&n.key==='root'?'#1e2235':'#161927');
    rect.setAttribute('stroke',TYPE_COLORS[n.type]||'#2a3050');
    rect.setAttribute('stroke-width','1');
    ng.appendChild(rect);

    // type dot
    const dot=document.createElementNS('http://www.w3.org/2000/svg','circle');
    dot.setAttribute('cx',n.x+10);dot.setAttribute('cy',n.y+((n.h||NODE_H)/2));dot.setAttribute('r','4');
    dot.setAttribute('fill',TYPE_COLORS[n.type]||'#5a6380');
    ng.appendChild(dot);

    // key label
    const kTxt=document.createElementNS('http://www.w3.org/2000/svg','text');
    kTxt.setAttribute('x',n.x+20);kTxt.setAttribute('y',n.y+13);
    kTxt.setAttribute('fill',n.more?'#5a6380':'#7dd3fc');
    kTxt.setAttribute('font-size','11');kTxt.setAttribute('font-family','monospace');kTxt.setAttribute('font-weight','bold');
    kTxt.textContent=n.more?n.key:truncSvg(n.key,16);
    ng.appendChild(kTxt);

    // value / type preview
    const preview=svgPreview(n);
    if(preview){
      const vTxt=document.createElementNS('http://www.w3.org/2000/svg','text');
      vTxt.setAttribute('x',n.x+20);vTxt.setAttribute('y',n.y+26);
      vTxt.setAttribute('fill',preview.color);
      vTxt.setAttribute('font-size','10');vTxt.setAttribute('font-family','monospace');
      vTxt.textContent=truncSvg(preview.text,22);
      ng.appendChild(vTxt);
    }

    // collapse indicator
    if((n.collapsed||n.group)&&!n.more){
      const ci=document.createElementNS('http://www.w3.org/2000/svg','text');
      ci.setAttribute('x',n.x+NODE_W-12);ci.setAttribute('y',n.y+((n.h||NODE_H)/2)+4);
      ci.setAttribute('fill','#5b7cf6');ci.setAttribute('font-size','12');ci.setAttribute('text-anchor','middle');
      ci.textContent=n.group?(n.groupExpanded?'▾':'▸'):'▸';ng.appendChild(ci);
    }

    if(n.groupBox&&n.groupItems&&n.groupItems.length){
      const maxLines=10;
      n.groupItems.slice(0,maxLines).forEach((line,i)=>{
        const t=document.createElementNS('http://www.w3.org/2000/svg','text');
        t.setAttribute('x',n.x+20);
        t.setAttribute('y',n.y+28+i*12);
        t.setAttribute('fill','#8892ab');
        t.setAttribute('font-size','9');
        t.setAttribute('font-family','monospace');
        t.textContent=truncSvg(line,24);
        ng.appendChild(t);
      });
      if(n.groupItems.length>maxLines){
        const more=document.createElementNS('http://www.w3.org/2000/svg','text');
        more.setAttribute('x',n.x+20);
        more.setAttribute('y',n.y+28+maxLines*12);
        more.setAttribute('fill','#5a6380');
        more.setAttribute('font-size','9');
        more.setAttribute('font-family','monospace');
        more.textContent='... '+(n.groupItems.length-maxLines)+' more';
        ng.appendChild(more);
      }
    }

    // click: toggle collapse
    ng.addEventListener('click',e=>{
      e.stopPropagation();
      if(n.more||n.groupBox)return;
      const val=n.path.length?getP(n.path):jsonData;
      const vt=typeOf(val);
      if(vt!=='object'&&vt!=='array')return;
      if(diagramExpanded.has('*'))diagramExpanded.delete('*');
      if(n.group){
        if(n.groupExpanded)diagramExpanded.delete(n.id);else diagramExpanded.add(n.id);
      } else {
        if(diagramCollapsed.has(n.id))diagramCollapsed.delete(n.id);else diagramCollapsed.add(n.id);
      }
      renderDiagram();
    });

    // tooltip on hover
    ng.addEventListener('mouseenter',e=>{
      const tt=document.getElementById('diagram-tooltip');
      if(n.groupBox){
        tt.innerHTML=`<b style="color:var(--key)">${n.key}</b> <span style="color:${TYPE_COLORS.group}">group</span><br/>${n.groupHint||''}`;
        const wr=wrap.getBoundingClientRect();
        tt.style.left=(e.clientX-wr.left+12)+'px';tt.style.top=(e.clientY-wr.top+12)+'px';
        tt.style.display='block';
        return;
      }
      const val=n.path.length?getP(n.path):jsonData;
      const t=typeOf(val);
      let content=`<b style="color:var(--key)">${n.key}</b>  <span style="color:${TYPE_COLORS[t]||'#fff'}">${t}</span>`;
      if(t!=='object'&&t!=='array'){content+=`<br/><span style="color:var(--str)">${String(val).substring(0,200)}</span>`;}
      else{
        const len=t==='array'?val.length:Object.keys(val||{}).length;
        content+=`<br/>${len} ${t==='array'?'items':'keys'}`;
        if(n.group&&!n.groupExpanded)content+='<br/>Grouped node';
        if(n.group&&n.groupExpanded)content+='<br/>Expanded to keys box';
      }
      tt.innerHTML=content;
      const wr=wrap.getBoundingClientRect();
      tt.style.left=(e.clientX-wr.left+12)+'px';tt.style.top=(e.clientY-wr.top+12)+'px';
      tt.style.display='block';
    });
    ng.addEventListener('mouseleave',()=>{document.getElementById('diagram-tooltip').style.display='none';});

    g.appendChild(ng);
  });

  svg.appendChild(g);
  applyDgTransform();
}

function svgPreview(n){
  const t=n.type;
  if(t==='string')return{text:'"'+String(n.value||'').substring(0,25)+'"',color:'#86efac'};
  if(t==='number')return{text:String(n.value),color:'#fbbf24'};
  if(t==='boolean')return{text:String(n.value),color:'#f472b6'};
  if(t==='null')return{text:'null',color:'#94a3b8'};
  if(t==='group')return{text:n.groupHint||'group',color:'#7e9dff'};
  if(t==='object'){const len=Object.keys(n.path.length?getP(n.path):jsonData||{}).length;return{text:n.group?(n.groupExpanded?`{${len} keys box}`:`{${len} keys grouped}`):`{${len} keys}`,color:'#7dd3fc'};}
  if(t==='array'){const len=(n.path.length?getP(n.path):jsonData||[]).length;return{text:n.group?(n.groupExpanded?`[${len} items box}`:`[${len} items grouped]`):`[${len} items]`,color:'#4cde96'};}
  return null;
}
function truncSvg(s,max){return String(s).length>max?String(s).substring(0,max)+'…':String(s);}

/* pan + zoom */
function applyDgTransform(){
  const g=document.getElementById('dg');if(!g)return;
  g.setAttribute('transform',`translate(${diagramTransform.x},${diagramTransform.y}) scale(${diagramTransform.k})`);
}
function diagramReset(){
  diagramTransform={x:40,y:20,k:1};applyDgTransform();
}
function diagramExpandAll(){diagramCollapsed.clear();diagramExpanded=new Set(['*']);renderDiagram();}
function diagramCollapseAll(){
  diagramExpanded.clear();
  const nodes=flatNodes(buildDiagramTree(jsonData,'root',[],0));
  nodes.forEach(n=>{if((n.children.length||typeOf(n.path.length?getP(n.path):jsonData)==='object'||typeOf(n.path.length?getP(n.path):jsonData)==='array')&&!n.group&&n.id!=='')diagramCollapsed.add(n.id);});
  renderDiagram();
}
function onDepthChange(v){
  diagramMaxDepth=parseInt(v);document.getElementById('depth-val').textContent=v;
  if(viewMode==='diagram')renderDiagram();
}

/* pan events */
(()=>{
  const wrap=document.getElementById('diagram-svg-wrap');
  let dragging=false,sx=0,sy=0,tx=0,ty=0;
  wrap.addEventListener('mousedown',e=>{if(e.target===wrap||e.target.id==='diagram-svg'||e.target.tagName==='g'){dragging=true;sx=e.clientX-diagramTransform.x;sy=e.clientY-diagramTransform.y;}});
  window.addEventListener('mousemove',e=>{if(!dragging)return;diagramTransform.x=e.clientX-sx;diagramTransform.y=e.clientY-sy;applyDgTransform();});
  window.addEventListener('mouseup',()=>{dragging=false;});
  wrap.addEventListener('wheel',e=>{
    e.preventDefault();
    const rect=wrap.getBoundingClientRect();
    const mx=e.clientX-rect.left,my=e.clientY-rect.top;
    const delta=e.deltaY>0?0.85:1.18;
    const newK=Math.max(0.1,Math.min(5,diagramTransform.k*delta));
    diagramTransform.x=mx-(mx-diagramTransform.x)*newK/diagramTransform.k;
    diagramTransform.y=my-(my-diagramTransform.y)*newK/diagramTransform.k;
    diagramTransform.k=newK;
    applyDgTransform();
  },{passive:false});
})();

/* ══════════════════════════════════════════════════
   TREE VIEW
══════════════════════════════════════════════════ */
function renderTree(){
  const c=document.getElementById('tree-view');c.innerHTML='';
  drawTreeNode(jsonData,null,[],c,0,true);
}
function drawTreeNode(val,key,path,parentEl,depth,isRoot){
  const t=typeOf(val);
  const isC=t==='object'||t==='array';
  const node=div('node');
  const row=div('node-row');
  for(let i=0;i<depth;i++){const ind=span('indent');row.appendChild(ind);}
  if(isC){const tog=el('button','tog-btn');tog.textContent='▾';tog.title='Collapse';tog.onclick=()=>togTreeNode(node,tog);row.appendChild(tog);}
  else{row.appendChild(span('tog-ph'));}
  if(key!==null){
    const ke=span('nkey',key);ke.title='Click to rename';ke.onclick=()=>renameKey(ke,path,key);row.appendChild(ke);
    row.appendChild(span('ncolon',':'));
  }
  const badge=span('tbadge b'+t.charAt(0)+(t==='null'?'nu':''),t);row.appendChild(badge);
  if(isC){
    const br=span('bracket',t==='object'?'{':'[');row.appendChild(br);
    const meta=span('nmeta');const len=t==='array'?val.length:Object.keys(val).length;meta.textContent=len+' '+(len===1?'item':'items');row.appendChild(meta);
  } else {
    const nv=span('nval t'+(t==='null'?'nu':t.charAt(0)));
    nv.textContent=t==='string'?'"'+val+'"':String(val);
    nv.title='Click to edit';
    nv.onclick=e=>{e.stopPropagation();openTreeValueEditor(row,nv,path,val);};
    row.appendChild(nv);
  }
  const acts=div('node-acts');
  if(isC){
    const ab=el('button','act add');ab.title='Add field';ab.appendChild(iconEl('plus','ico'));ab.onclick=e=>{e.stopPropagation();openModal(path,t==='array');};acts.appendChild(ab);
  }
  if(!isRoot){
    const db=el('button','act del');db.title='Delete';db.appendChild(iconEl('trash','ico'));db.onclick=e=>{e.stopPropagation();if(confirm('Delete?')){delP(path);touchPath(path.slice(0,-1));markDirty();renderTree();}};acts.appendChild(db);
  }
  if(isC||!isRoot){
    row.appendChild(acts);
  }
  node.appendChild(row);
  if(isC){
    const ch=div('nchildren');
    if(t==='array')val.forEach((item,i)=>drawTreeNode(item,String(i),[...path,i],ch,depth+1,false));
    else Object.keys(val).forEach(k=>drawTreeNode(val[k],k,[...path,k],ch,depth+1,false));
    const cr=div('node-row');for(let i=0;i<depth;i++)cr.appendChild(span('indent'));
    cr.appendChild(span('bracket',t==='object'?'}':']'));ch.appendChild(cr);
    node.appendChild(ch);
  }
  parentEl.appendChild(node);
}
function openTreeValueEditor(row,nv,path,val){
  if(!row||row.querySelector('.tree-pe'))return;
  let cleaned=false;
  let onDocClick;
  const cleanup=()=>{
    if(cleaned)return;
    cleaned=true;
    if(onDocClick)document.removeEventListener('mousedown',onDocClick,true);
  };
  const cancel=()=>{
    cleanup();
    if(nv.isConnected)nv.style.display='';
    const ex=row.querySelector('.tree-pe');
    if(ex)ex.remove();
  };
  const editor=treePrimEditor(path,val,{onCancel:cancel,onDone:cleanup});
  nv.style.display='none';
  const acts=row.querySelector('.node-acts');
  row.insertBefore(editor,acts||null);
  onDocClick=e=>{
    if(!row.isConnected){cleanup();return;}
    if(!row.contains(e.target))cancel();
  };
  document.addEventListener('mousedown',onDocClick,true);
  const focusEl=editor.querySelector('.pv-input,.pv-bool,.pv-type');
  if(focusEl)focusEl.focus();
}
function togTreeNode(node,btn){const ch=node.querySelector('.nchildren');if(!ch)return;const c=ch.classList.toggle('collapsed');btn.textContent=c?'▸':'▾';}
function renameKey(ke,path,oldKey){
  if(ke.querySelector('input'))return;
  const pp=path.slice(0,-1);const par=pp.length?getP(pp):jsonData;if(Array.isArray(par))return;
  const inp=el('input','key-inp');inp.value=oldKey;ke.style.display='none';ke.parentNode.insertBefore(inp,ke.nextSibling);inp.focus();inp.select();
  const commit=()=>{const nk=inp.value.trim();if(nk&&nk!==oldKey){const p=pp.length?getP(pp):jsonData;const no={};Object.entries(p).forEach(([k,v])=>{no[k===oldKey?nk:k]=v;});if(pp.length)setP(pp,no);else jsonData=no;touchPath(pp);markDirty();renderTree();}else{inp.remove();ke.style.display='';}};
  inp.onblur=commit;inp.onkeydown=e=>{if(e.key==='Enter')commit();if(e.key==='Escape'){inp.remove();ke.style.display='';}};
}

/* ══════════════════════════════════════════════════
   SEARCH
══════════════════════════════════════════════════ */
function handleSearch(term){
  if(viewMode!=='tree'||!jsonData)return;
  document.querySelectorAll('.smatch').forEach(m=>m.classList.remove('smatch'));
  const t=term.trim().toLowerCase();if(!t)return;
  document.querySelectorAll('.nkey,.nval,.tree-pe .pv-input,.tree-pe .pv-bool,.tree-pe .pv-type').forEach(el=>{
    const raw=('value' in el)?String(el.value||''):el.textContent;
    if(raw.toLowerCase().includes(t)){
      el.classList.add('smatch');
      let p=el.closest('.nchildren');
      while(p){p.classList.remove('collapsed');const tog=p.closest('.node')?.querySelector(':scope>.node-row>.tog-btn');if(tog){tog.textContent='▾';}p=p.parentElement?.closest('.nchildren');}
    }
  });
}

/* ══════════════════════════════════════════════════
   RAW VIEW
══════════════════════════════════════════════════ */
function onRawInput(){document.getElementById('raw-status').textContent='Unsaved';document.getElementById('raw-status').style.color='var(--warning)';}
function applyRaw(silent){
  try{jsonData=JSON.parse(document.getElementById('raw-ed').value);
    if(!silent){touchPath([]);document.getElementById('raw-status').textContent='Applied';document.getElementById('raw-status').style.color='var(--success)';markDirty();updateSB();}
    return true;
  }catch(e){if(!silent){document.getElementById('raw-status').textContent='Error: '+e.message;document.getElementById('raw-status').style.color='var(--danger)';}return false;}
}
function formatRaw(){if(applyRaw(true)){document.getElementById('raw-ed').value=JSON.stringify(jsonData,null,2);document.getElementById('raw-status').textContent='Formatted';document.getElementById('raw-status').style.color='var(--success)';}}
function minifyRaw(){if(applyRaw(true)){document.getElementById('raw-ed').value=JSON.stringify(jsonData);document.getElementById('raw-status').textContent='Minified';document.getElementById('raw-status').style.color='var(--success)';}}
function rawKD(e){
  if(e.key==='Tab'){e.preventDefault();const ta=e.target,s=ta.selectionStart;ta.value=ta.value.substring(0,s)+'  '+ta.value.substring(ta.selectionEnd);ta.selectionStart=ta.selectionEnd=s+2;}
  if((e.ctrlKey||e.metaKey)&&e.key==='s'){e.preventDefault();if(applyRaw())saveFile();}
}

/* ══════════════════════════════════════════════════
   MODAL
══════════════════════════════════════════════════ */
function openModal(path,isArray){
  modalTarget={path,isArray};
  document.getElementById('modal-title').textContent=isArray?'Add Array Item':'Add Field';
  document.getElementById('mf-key').style.display=isArray?'none':'flex';
  document.getElementById('m-key').value='';
  document.getElementById('m-type').value='string';
  document.getElementById('m-val').value='';
  document.getElementById('mf-val').style.display='flex';
  document.getElementById('modal-ov').classList.add('open');
  setTimeout(()=>document.getElementById(isArray?'m-val':'m-key').focus(),50);
}
function closeModal(){document.getElementById('modal-ov').classList.remove('open');}
document.getElementById('modal-ov').addEventListener('click',e=>{if(e.target===document.getElementById('modal-ov'))closeModal();});
document.getElementById('m-val').addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();commitModal();}});
document.getElementById('m-key').addEventListener('keydown',e=>{if(e.key==='Enter')document.getElementById('m-val').focus();});
function mTypeChange(){const t=document.getElementById('m-type').value;document.getElementById('mf-val').style.display=(t==='object'||t==='array'||t==='null')?'none':'flex';}
function commitModal(){
  const{path,isArray}=modalTarget;
  const type=document.getElementById('m-type').value;
  const raw=document.getElementById('m-val').value;
  const key=document.getElementById('m-key').value.trim();
  if(!isArray&&!key){alert('Please enter a key name.');return;}
  let value;
  if(type==='object')value={};else if(type==='array')value=[];else if(type==='null')value=null;
  else if(type==='number')value=Number(raw);else if(type==='boolean')value=raw.toLowerCase()==='true'||raw==='1';
  else value=raw;
  const p=path.length?getP(path):jsonData;
  if(isArray)p.push(value);else p[key]=value;
  touchPath(path);
  closeModal();markDirty();
  if(viewMode==='dashboard')renderDashboard();
  else if(viewMode==='tree')renderTree();
  else if(viewMode==='diagram')renderDiagram();
}

/* ══════════════════════════════════════════════════
   KEYBOARD SHORTCUTS
══════════════════════════════════════════════════ */
document.addEventListener('keydown',e=>{
  if((e.ctrlKey||e.metaKey)&&e.key==='s'){e.preventDefault();if(jsonData)saveFile();}
  if((e.ctrlKey||e.metaKey)&&e.key==='o'){e.preventDefault();document.getElementById('file-input').click();}
  if(e.key==='Escape')closeModal();
});
updateUI();
