'use strict';

function logNonFatal(scope, err){
  if(typeof console!=='undefined'&&console.warn){
    console.warn('[PolicyBuilder]', scope, err);
  }
}
/* ══════════════════════════════════════════════════
   STATE
══════════════════════════════════════════════════ */
let jsonData=null, originalData=null, fileName='untitled.json', isDirty=false, viewMode='dashboard', modalTarget=null;
let touchedPaths=new Set();
let cardMode='nested';
let advancedMode=false;
let themeMode='dark';
const THEME_ICON_MOON='<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>';
const THEME_ICON_SUN='<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M19.1 4.9 17 7M7 17l-2.1 2.1"/></svg>';
let cachedSize=0;
let searchDebounce=null;

/* undo/redo */
let undoStack=[], redoStack=[];
const MAX_UNDO=50;
function snapshotUndo(){
  undoStack.push({data:cloneJSON(jsonData),touched:new Set(touchedPaths)});
  if(undoStack.length>MAX_UNDO)undoStack.shift();
  redoStack=[];
  updateUndoUI();
}
function undo(){
  if(!undoStack.length)return;
  redoStack.push({data:cloneJSON(jsonData),touched:new Set(touchedPaths)});
  const snap=undoStack.pop();
  jsonData=snap.data;
  touchedPaths=snap.touched;
  isDirty=!isSameDocumentState();
  cachedSize=JSON.stringify(jsonData).length;
  updateUndoUI();
  rerenderStructuredViews();
  updateSB();
  setStatus(isDirty?'Modified':'Loaded',isDirty);
}
function redo(){
  if(!redoStack.length)return;
  undoStack.push({data:cloneJSON(jsonData),touched:new Set(touchedPaths)});
  const snap=redoStack.pop();
  jsonData=snap.data;
  touchedPaths=snap.touched;
  isDirty=!isSameDocumentState();
  cachedSize=JSON.stringify(jsonData).length;
  updateUndoUI();
  rerenderStructuredViews();
  updateSB();
  setStatus(isDirty?'Modified':'Loaded',isDirty);
}
function updateUndoUI(){
  const ub=document.getElementById('undo-btn'),rb=document.getElementById('redo-btn');
  if(ub)ub.disabled=!undoStack.length;
  if(rb)rb.disabled=!redoStack.length;
}
try{
  const saved=localStorage.getItem('policybuilder.cardMode');
  if(saved==='classic'||saved==='nested')cardMode=saved;
}catch(err){logNonFatal('localStorage.getItem(policybuilder.cardMode)',err);}
try{
  advancedMode=localStorage.getItem('policybuilder.advancedMode')==='true';
}catch(err){logNonFatal('localStorage.getItem(policybuilder.advancedMode)',err);}
try{
  const savedTheme=localStorage.getItem('policybuilder.theme');
  if(savedTheme==='light'||savedTheme==='dark')themeMode=savedTheme;
}catch(err){logNonFatal('localStorage.getItem(policybuilder.theme)',err);}
applyTheme();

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
  r.onload=ev=>{
    try{
      jsonData=JSON.parse(ev.target.result);
      originalData=cloneJSON(jsonData);
      touchedPaths.clear();
      undoStack=[];redoStack=[];
      updateUndoUI();
      onLoaded();
    }catch(err){
      openAlertModal('Invalid JSON:\n'+err.message);
    }
  };
  r.readAsText(file);
}
function newDocument(){jsonData={};originalData=cloneJSON(jsonData);touchedPaths.clear();undoStack=[];redoStack=[];updateUndoUI();fileName='untitled.json';isDirty=false;onLoaded();}
function onLoaded(){isDirty=false;cachedSize=JSON.stringify(jsonData).length;diagramCollapsed.clear();diagramExpanded.clear();updateUI();setStatus('Loaded',false);}
function saveFile(){
  const blob=new Blob([JSON.stringify(jsonData,null,2)],{type:'application/json'});
  const url=URL.createObjectURL(blob);
  const a=document.createElement('a');
  a.href=url;a.download=fileName;
  document.body.appendChild(a);a.click();document.body.removeChild(a);
  URL.revokeObjectURL(url);
  originalData=cloneJSON(jsonData);touchedPaths.clear();undoStack=[];redoStack=[];updateUndoUI();isDirty=false;setStatus('Saved',false);
}
function copyJson(){
  navigator.clipboard.writeText(JSON.stringify(jsonData,null,2)).then(()=>{
    setStatus('Copied!',false);
    flashCopyButton();
  }).catch(err=>{
    logNonFatal('clipboard.writeText',err);
    setStatus('Copy failed. Check clipboard permissions.',false);
  });
}
let copyFlashTimer=null;
function flashCopyButton(){
  const btn=document.getElementById('copy-btn');
  if(!btn)return;
  btn.classList.add('copied');
  if(copyFlashTimer)clearTimeout(copyFlashTimer);
  copyFlashTimer=setTimeout(()=>{btn.classList.remove('copied');copyFlashTimer=null;},700);
}
function resetDocument(){
  if(originalData===null)return;
  openConfirmModal('Reset all changes to the loaded version?',()=>{
    jsonData=cloneJSON(originalData);
    touchedPaths.clear();
    isDirty=false;
    undoStack=[];redoStack=[];updateUndoUI();
    diagramCollapsed.clear();
    diagramExpanded.clear();
    updateUI();
    setStatus('Reset to loaded version',false);
  });
}

/* ══════════════════════════════════════════════════
   CONFIRM / ALERT MODAL
══════════════════════════════════════════════════ */
let _confirmCallback=null;
function configureConfirmModal(cfg){
  const opts=cfg||{};
  const ov=document.getElementById('confirm-ov');
  const msgEl=document.getElementById('confirm-msg');
  const cancelBtn=document.getElementById('confirm-cancel-btn');
  const okBtn=document.getElementById('confirm-ok-btn');
  const inputWrap=document.getElementById('confirm-input-wrap');
  const inputEl=document.getElementById('confirm-input');

  _confirmCallback=typeof opts.onOk==='function'?opts.onOk:null;
  ov.dataset.mode=String(opts.mode||'confirm');
  msgEl.textContent=String(opts.message||'');
  cancelBtn.style.display=opts.showCancel===false?'none':'';
  okBtn.textContent=opts.okText||'OK';
  inputWrap.style.display=opts.showInput?'':'none';
  inputEl.value='';
  inputEl.placeholder=opts.placeholder||'';

  ov.classList.add('open');
  requestAnimationFrame(()=>{(opts.showInput?inputEl:okBtn).focus();});
}
function openConfirmModal(msg,onOk){
  configureConfirmModal({mode:'confirm',message:msg,showCancel:true,showInput:false,okText:'OK',onOk});
}
function openAlertModal(msg){
  configureConfirmModal({mode:'alert',message:msg,showCancel:false,showInput:false,okText:'OK',onOk:null});
}
/* prompt replacement: shows confirm modal with an input field */
function openPromptModal(msg,placeholder,onOk){
  configureConfirmModal({
    mode:'prompt',
    message:msg,
    showCancel:true,
    showInput:true,
    okText:'OK',
    placeholder:placeholder||'',
    onOk:()=>{
      if(typeof onOk!=='function')return;
      onOk(document.getElementById('confirm-input').value);
    }
  });
}
function closeConfirmModal(){
  const ov=document.getElementById('confirm-ov');
  ov.classList.remove('open');
  delete ov.dataset.mode;
  document.getElementById('confirm-msg').textContent='';
  document.getElementById('confirm-cancel-btn').style.display='';
  document.getElementById('confirm-ok-btn').textContent='OK';
  document.getElementById('confirm-input-wrap').style.display='none';
  const inputEl=document.getElementById('confirm-input');
  inputEl.value='';
  inputEl.placeholder='';
  _confirmCallback=null;
}
document.getElementById('confirm-ok-btn').addEventListener('click',()=>{
  const cb=_confirmCallback;
  closeConfirmModal();
  if(cb)cb();
});
document.getElementById('confirm-ov').addEventListener('click',e=>{
  if(e.target===document.getElementById('confirm-ov'))closeConfirmModal();
});
document.getElementById('confirm-input').addEventListener('keydown',e=>{
  if(e.key==='Enter'){e.preventDefault();document.getElementById('confirm-ok-btn').click();}
  if(e.key==='Escape'){e.preventDefault();closeConfirmModal();}
});

/* beforeunload guard */
window.addEventListener('beforeunload',e=>{
  if(isDirty){e.preventDefault();e.returnValue='';}
});

/* ══════════════════════════════════════════════════
   UI ROUTING
══════════════════════════════════════════════════ */
function updateUI(){
  const has=jsonData!==null;
  updateAdvancedModeUI();
  updateUndoUI();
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
  ['dashboard','diagram','tree','raw'].forEach(v=>{
    const btn=document.getElementById('vbtn-'+v);
    const selected=viewMode===v;
    btn.classList.toggle('active',selected);
    btn.setAttribute('aria-selected',selected?'true':'false');
    btn.setAttribute('tabindex',selected?'0':'-1');
  });
  if(!has)return;
  if(viewMode==='dashboard') renderDashboard();
  else if(viewMode==='diagram') renderDiagram();
  else if(viewMode==='tree') renderTree();
  else syncRaw();
  updateSB();
  const _si=document.getElementById('search-input');
  if(_si&&_si.value.trim())doSearch(_si.value);
}
function switchView(mode){
  if(viewMode==='raw'&&mode!=='raw'&&jsonData!==null){
    const rawText=document.getElementById('raw-ed').value;
    let testParse=false;
    try{JSON.parse(rawText);testParse=true;}
    catch(err){logNonFatal('raw parse probe',err);}
    if(!testParse){
      openConfirmModal('Raw JSON has errors. Switch anyway and discard raw edits?',()=>{viewMode=mode;updateUI();});
      return;
    }
    applyRaw(true);
  }
  viewMode=mode; updateUI();
}
function setCardMode(mode){
  if(mode!=='classic'&&mode!=='nested')return;
  cardMode=mode;
  try{localStorage.setItem('policybuilder.cardMode',mode);}
  catch(err){logNonFatal('localStorage.setItem(policybuilder.cardMode)',err);}
  updateCardModeUI();
  if(jsonData&&viewMode==='dashboard')renderDashboard();
}
function toggleAdvancedMode(){
  advancedMode=!advancedMode;
  try{localStorage.setItem('policybuilder.advancedMode',String(advancedMode));}
  catch(err){logNonFatal('localStorage.setItem(policybuilder.advancedMode)',err);}
  updateAdvancedModeUI();
  if(jsonData)rerenderStructuredViews();
}
function applyTheme(){
  document.body.setAttribute('data-theme',themeMode);
  updateThemeUI();
}
function updateThemeUI(){
  const btn=document.getElementById('theme-btn');
  if(!btn)return;
  const isLight=themeMode==='light';
  btn.innerHTML=isLight?THEME_ICON_SUN:THEME_ICON_MOON;
  const nextLabel=isLight?'Switch to dark theme':'Switch to light theme';
  btn.setAttribute('aria-label',nextLabel);
  btn.setAttribute('title',nextLabel);
  btn.classList.toggle('active',isLight);
  btn.setAttribute('aria-pressed',isLight?'true':'false');
}
function toggleTheme(){
  themeMode=themeMode==='light'?'dark':'light';
  applyTheme();
  try{localStorage.setItem('policybuilder.theme',themeMode);}
  catch(err){logNonFatal('localStorage.setItem(policybuilder.theme)',err);}
}
function updateAdvancedModeUI(){
  ['advanced-mode-btn','dash-advanced-btn','tree-advanced-btn'].forEach(id=>{
    const btn=document.getElementById(id);
    if(!btn)return;
    btn.textContent='Advanced: '+(advancedMode?'On':'Off');
    btn.classList.toggle('active',advancedMode);
  });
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
  const info=t==='array'?`Array · ${jsonData.length} items · ${cachedSize.toLocaleString()} B`
    :`Object · ${Object.keys(jsonData||{}).length} keys · ${cachedSize.toLocaleString()} B`;
  document.getElementById('sinfo').textContent=info;
}
let _sizeTimer=null;
function markDirty(skipSnapshot){
  if(!skipSnapshot)snapshotUndo();
  isDirty=true;
  setStatus('Modified');
  if(!_sizeTimer)_sizeTimer=setTimeout(()=>{cachedSize=JSON.stringify(jsonData).length;_sizeTimer=null;updateSB();},400);
}

/* ══════════════════════════════════════════════════
   CORE HELPERS
══════════════════════════════════════════════════ */
function typeOf(v){if(v===null)return 'null';if(Array.isArray(v))return 'array';return typeof v;}
function getP(path){let o=jsonData;for(const k of path){if(isUnsafeKeyName(k))return undefined;o=o[k];}return o;}
function setP(path,val){
  if(!path.length){jsonData=val;return;}
  let o=jsonData;
  for(let i=0;i<path.length-1;i++){if(isUnsafeKeyName(path[i]))return;o=o[path[i]];}
  const _lk=path[path.length-1];if(isUnsafeKeyName(_lk))return;
  o[_lk]=val;
}
function delP(path){
  if(!path.length)return;
  for(const k of path)if(isUnsafeKeyName(k))return;
  const par=getP(path.slice(0,-1));
  const k=path[path.length-1];
  if(Array.isArray(par))par.splice(k,1);else delete par[k];
}
function el(tag,cls){const e=document.createElement(tag);if(cls)e.className=cls;return e;}
function div(cls){return el('div',cls);}
function span(cls,txt){const s=el('span',cls);if(txt!==undefined)s.textContent=txt;return s;}
function cloneJSON(v){return typeof structuredClone==='function'?structuredClone(v):JSON.parse(JSON.stringify(v));}
function isSameDocumentState(){
  if(originalData===null)return false;
  try{return JSON.stringify(jsonData)===JSON.stringify(originalData);}
  catch(err){logNonFatal('state compare',err);return false;}
}
function pathKey(path){return path.map(k=>String(k)).join('\u0001');}
function touchPath(path){
  for(let i=0;i<=path.length;i++)touchedPaths.add(pathKey(path.slice(0,i)));
}
function isPathTouched(path){return touchedPaths.has(pathKey(path));}
const UNSAFE_OBJECT_KEYS=new Set(['__proto__','constructor','prototype']);
function isUnsafeKeyName(key){return UNSAFE_OBJECT_KEYS.has(String(key));}
function validateObjectKey(rawKey,targetObj,opts){
  opts=opts||{};
  const key=String(rawKey==null?'':rawKey).trim();
  if(!key)return{ok:false,error:'Please enter a key name.'};
  if(isUnsafeKeyName(key))return{ok:false,error:`Key "${key}" is blocked for security reasons.`};
  const allowSameKey=opts.allowSameKey==null?null:String(opts.allowSameKey);
  if(targetObj&&typeof targetObj==='object'&&!Array.isArray(targetObj)){
    if(key!==allowSameKey&&Object.prototype.hasOwnProperty.call(targetObj,key)){
      return{ok:false,error:'Key already exists.'};
    }
  }
  return{ok:true,key};
}
function showValidationError(msg){
  openAlertModal(msg);
  setStatus(msg,false);
}
function nextCopyKey(obj,key){
  const base=String(key)+' Copy';
  if(!(base in obj))return base;
  let i=2;
  while((base+' '+i) in obj)i++;
  return base+' '+i;
}
function insertObjectEntryAfter(obj,afterKey,newKey,newValue){
  const out={};
  let inserted=false;
  Object.keys(obj).forEach(k=>{
    out[k]=obj[k];
    if(k===afterKey){
      out[newKey]=newValue;
      inserted=true;
    }
  });
  if(!inserted)out[newKey]=newValue;
  return out;
}
function rerenderStructuredViews(){
  if(viewMode==='dashboard')renderDashboard();
  else if(viewMode==='tree')renderTree();
  else if(viewMode==='diagram')renderDiagram();
  else if(viewMode==='raw')syncRaw();
}
function duplicatePath(path){
  if(!path.length)return;
  const parentPath=path.slice(0,-1);
  const key=path[path.length-1];
  const parent=parentPath.length?getP(parentPath):jsonData;
  if(Array.isArray(parent)){
    const idx=Number(key);
    if(!Number.isInteger(idx)||idx<0||idx>=parent.length)return;
    parent.splice(idx+1,0,cloneJSON(parent[idx]));
  }else if(parent&&typeof parent==='object'){
    const src=cloneJSON(parent[key]);
    const copyKey=nextCopyKey(parent,String(key));
    const ordered=insertObjectEntryAfter(parent,String(key),copyKey,src);
    if(parentPath.length)setP(parentPath,ordered);else jsonData=ordered;
  }else{return;}
  touchPath(parentPath);
  markDirty();
  rerenderStructuredViews();
}
function addSiblingPath(path){
  if(!path.length)return;
  const parentPath=path.slice(0,-1);
  const key=path[path.length-1];
  const parent=parentPath.length?getP(parentPath):jsonData;
  if(Array.isArray(parent)){
    const idx=Number(key);
    if(!Number.isInteger(idx)||idx<0||idx>=parent.length)return;
    parent.splice(idx+1,0,null);
  }else if(parent&&typeof parent==='object'){
    openPromptModal('New key name:','field_name',rawKey=>{
      if(!rawKey)return;
      const v=validateObjectKey(rawKey,parent);
      if(!v.ok){showValidationError(v.error);return;}
      const newKey=v.key;
      const ordered=insertObjectEntryAfter(parent,String(key),newKey,null);
      if(parentPath.length)setP(parentPath,ordered);else jsonData=ordered;
      touchPath(parentPath);
      markDirty();
      rerenderStructuredViews();
    });
    return;
  }else{return;}
  touchPath(parentPath);
  markDirty();
  rerenderStructuredViews();
}
let arrayDragContext=null;
function moveArrayItem(arrayPath,fromIndex,toIndex){
  const arr=arrayPath.length?getP(arrayPath):jsonData;
  if(!Array.isArray(arr))return;
  if(fromIndex===toIndex)return;
  if(fromIndex<0||toIndex<0||fromIndex>=arr.length||toIndex>=arr.length)return;
  const [moved]=arr.splice(fromIndex,1);
  const insertAt=fromIndex<toIndex?toIndex-1:toIndex;
  arr.splice(insertAt,0,moved);
  touchPath(arrayPath);
  markDirty();
  rerenderStructuredViews();
}
function moveObjectKey(parentPath,fromKey,toKey){
  const obj=parentPath.length?getP(parentPath):jsonData;
  if(!obj||typeof obj!=='object'||Array.isArray(obj))return;
  const keys=Object.keys(obj);
  const fromIdx=keys.indexOf(String(fromKey));
  const toIdx=keys.indexOf(String(toKey));
  if(fromIdx<0||toIdx<0||fromIdx===toIdx)return;
  const [moved]=keys.splice(fromIdx,1);
  keys.splice(toIdx,0,moved);
  const out={};
  keys.forEach(k=>{out[k]=obj[k];});
  if(parentPath.length)setP(parentPath,out);else jsonData=out;
  touchPath(parentPath);
  markDirty();
  rerenderStructuredViews();
}
function moveSibling(parentPath,fromKey,toKey){
  const parent=parentPath.length?getP(parentPath):jsonData;
  if(Array.isArray(parent)){moveArrayItem(parentPath,Number(fromKey),Number(toKey));return;}
  if(parent&&typeof parent==='object'){moveObjectKey(parentPath,fromKey,toKey);}
}
function makeReorderHandle(path,rowEl){
  if(!advancedMode||!path.length||!rowEl)return null;
  const parentPath=path.slice(0,-1);
  const parent=parentPath.length?getP(parentPath):jsonData;
  if(!(Array.isArray(parent)||(parent&&typeof parent==='object')))return null;
  const key=Array.isArray(parent)?Number(path[path.length-1]):String(path[path.length-1]);
  const handle=el('button','reorder-handle');
  handle.type='button';
  handle.textContent='☰';
  handle.title='Drag to reorder';
  handle.setAttribute('aria-label','Drag to reorder');
  handle.draggable=true;
  handle.addEventListener('mousedown',e=>e.stopPropagation());
  handle.addEventListener('click',e=>e.stopPropagation());
  handle.addEventListener('dragstart',e=>{
    arrayDragContext={parentPath:[...parentPath],key};
    rowEl.classList.add('arr-dragging');
    if(e.dataTransfer){
      e.dataTransfer.effectAllowed='move';
      try{e.dataTransfer.setData('text/plain',JSON.stringify(arrayDragContext));}
      catch(err){logNonFatal('drag dataTransfer.setData',err);}
    }
  });
  handle.addEventListener('dragend',()=>{
    rowEl.classList.remove('arr-dragging');
    arrayDragContext=null;
    document.querySelectorAll('.arr-drag-over').forEach(n=>n.classList.remove('arr-drag-over'));
  });
  rowEl.addEventListener('dragover',e=>{
    if(!arrayDragContext)return;
    if(pathKey(arrayDragContext.parentPath)!==pathKey(parentPath))return;
    if(String(arrayDragContext.key)===String(key))return;
    e.preventDefault();
    if(e.dataTransfer)e.dataTransfer.dropEffect='move';
    rowEl.classList.add('arr-drag-over');
  });
  rowEl.addEventListener('dragleave',()=>rowEl.classList.remove('arr-drag-over'));
  rowEl.addEventListener('drop',e=>{
    if(!arrayDragContext)return;
    if(pathKey(arrayDragContext.parentPath)!==pathKey(parentPath))return;
    e.preventDefault();
    rowEl.classList.remove('arr-drag-over');
    moveSibling(parentPath,arrayDragContext.key,key);
  });
  return handle;
}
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
  // unknown icon — return empty SVG (no recursion)
  return svg;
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
function primEditor(key,val,path,opts){
  opts=opts||{};
  const wrap=div('pv-row');
  if(isPathTouched(path))wrap.classList.add('edited');
  const reorderHandle=opts.enableReorderHandle?makeReorderHandle(path,wrap):null;
  if(reorderHandle)wrap.classList.add('pv-row-reorder');
  const name=span('pv-name',keyLabel(key==null||key===''?'value':key));
  let currentType=(()=>{const t=typeOf(val);return t==='string'||t==='number'||t==='boolean'||t==='null'?t:'string';})();
  const typeSel=makePrimTypeSelect(currentType);
  const valueWrap=div('');
  let control=makePrimValueControl(currentType,val);
  valueWrap.appendChild(control);
  const acts=div('pv-acts');
  const applyBtn=el('button','pv-btn apply');applyBtn.type='button';applyBtn.textContent='Apply';
  const remBtn=el('button','pv-btn remove');remBtn.type='button';remBtn.textContent='Remove';
  const canSibling=opts.allowSiblingActions&&path.length&&advancedMode;
  const dupBtn=el('button','pv-btn');dupBtn.type='button';dupBtn.textContent='Duplicate';
  const addBtn=el('button','pv-btn');addBtn.type='button';addBtn.textContent='Add';
  if(!path.length)remBtn.disabled=true;
  acts.appendChild(applyBtn);
  if(canSibling){
    dupBtn.addEventListener('click',()=>duplicatePath(path));
    addBtn.addEventListener('click',()=>addSiblingPath(path));
    acts.appendChild(dupBtn);
    acts.appendChild(addBtn);
  }
  acts.appendChild(remBtn);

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

  if(reorderHandle)wrap.appendChild(reorderHandle);
  wrap.appendChild(name);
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
  const resolveArray=()=>{
    const live=path.length?getP(path):jsonData;
    if(Array.isArray(live))return live;
    if(Array.isArray(arr))return arr;
    return null;
  };
  const render=()=>{
    const liveArr=resolveArray();
    wrap.innerHTML='';
    if(!liveArr)return;
    if(!liveArr.length)wrap.appendChild(span('chip-empty','empty'));
    liveArr.forEach((item,i)=>{
      const c=div('chip');
      const txt=span('chip-text',String(item));
      txt.contentEditable='true';
      txt.spellcheck=false;
      txt.addEventListener('blur',()=>{
        const activeArr=resolveArray();
        if(!activeArr||i>=activeArr.length)return;
        const nv=txt.textContent.trim();
        if(nv!==String(activeArr[i])){activeArr[i]=nv;setP(path,activeArr);touchPath(path);markDirty();}
      });
      txt.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();txt.blur();}});
      const del=el('button','chip-del');del.title='Remove';
      del.setAttribute('aria-label','Remove item '+(i+1));
      del.appendChild(iconEl('trash','ico'));
      del.addEventListener('click',()=>{
        const activeArr=resolveArray();
        if(!activeArr||i>=activeArr.length)return;
        activeArr.splice(i,1);
        setP(path,activeArr);
        touchPath(path);
        markDirty();
        render();
      });
      c.appendChild(txt);c.appendChild(del);wrap.appendChild(c);
    });
    const add=el('button','chip-add');add.title='Add item';
    add.setAttribute('aria-label','Add item');
    add.appendChild(iconEl('plus','ico'));
    add.addEventListener('click',()=>{
      openPromptModal('New value:','value',rawVal=>{
        const activeArr=resolveArray();
        if(!activeArr)return;
        activeArr.push(parseTreeLiteral(rawVal));
        setP(path,activeArr);
        touchPath(path);
        markDirty();
        render();
      });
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
      const del=el('button','icard-del');del.title='Delete';del.setAttribute('aria-label','Delete item '+i);
      del.appendChild(iconEl('trash','ico'));
      del.addEventListener('click',e=>{e.stopPropagation();openConfirmModal('Delete item #'+i+'?',()=>{arr.splice(i,1);setP(path,arr);touchPath(path);markDirty();render();});});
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
    if(advancedMode){
      const addRow=div('icl-toolbar');addRow.style.justifyContent='flex-end';
      const addBtn=el('button','btn');
      addBtn.appendChild(iconEl('plus','ico'));
      addBtn.appendChild(document.createTextNode(' Add item'));
      addBtn.addEventListener('click',()=>openModal(path,true));
      addRow.appendChild(addBtn);container.appendChild(addRow);
    }
  };
  render();return container;
}

function makeNestedNode(label,val,path,depth){
  const t=typeOf(val);
  if(t!=='object'&&t!=='array'){
    return primEditor(label||'Value',val,path,{allowSiblingActions:true,enableReorderHandle:true});
  }
  const node=div('nv-node'+(depth? ' nv-sub':''));
  const head=div('nv-head');
  const tog=span('nv-tog open','\u203a');
  const title=span('nv-title',label===null?'Item':keyLabel(label));
  const badge=span('nv-badge',t==='array'?val.length+' items':Object.keys(val).length+' keys');
  const rh=makeReorderHandle(path,head);
  const dup=el('button','card-add-btn');
  dup.appendChild(iconEl('copy','ico'));
  dup.title='Duplicate';
  dup.addEventListener('click',e=>{e.stopPropagation();duplicatePath(path);});
  const sib=el('button','card-add-btn');
  sib.appendChild(iconEl('plus','ico'));
  sib.title='Add sibling';
  sib.addEventListener('click',e=>{e.stopPropagation();addSiblingPath(path);});
  const add=el('button','card-add-btn');
  add.appendChild(iconEl('plus','ico'));
  add.title='Add';
  add.addEventListener('click',e=>{e.stopPropagation();openModal(path,t==='array');});
  head.appendChild(tog);
  if(rh)head.appendChild(rh);
  head.appendChild(title);head.appendChild(badge);
  if(advancedMode&&path.length){head.appendChild(dup);head.appendChild(sib);}
  if(advancedMode)head.appendChild(add);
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
      const rh=makeReorderHandle([...path,i],head);
      const dup=el('button','icard-del');
      dup.appendChild(iconEl('copy','ico'));
      dup.title='Duplicate';
      dup.addEventListener('click',e=>{e.stopPropagation();duplicatePath([...path,i]);});
      const sib=el('button','icard-del');
      sib.appendChild(iconEl('plus','ico'));
      sib.title='Add sibling';
      sib.addEventListener('click',e=>{e.stopPropagation();addSiblingPath([...path,i]);});
      const del=el('button','icard-del');
      del.appendChild(iconEl('trash','ico'));
      del.title='Delete';
      del.addEventListener('click',e=>{e.stopPropagation();openConfirmModal('Delete item #'+i+'?',()=>{arr.splice(i,1);setP(path,arr);touchPath(path);markDirty();render();});});
      head.appendChild(chev);if(rh)head.appendChild(rh);head.appendChild(title);head.appendChild(meta);
      if(advancedMode){head.appendChild(dup);head.appendChild(sib);}
      head.appendChild(del);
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
    if(advancedMode){
      const addRow=div('icl-toolbar');
      addRow.style.justifyContent='flex-end';
      const addBtn=el('button','btn');
      addBtn.appendChild(iconEl('plus','ico'));
      addBtn.appendChild(document.createTextNode(' Add item'));
      addBtn.addEventListener('click',()=>openModal(path,true));
      addRow.appendChild(addBtn);
      container.appendChild(addRow);
    }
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
  if(advancedMode)head.appendChild(addBtn);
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
  const advBtn=el('button','btn');
  advBtn.id='dash-advanced-btn';
  advBtn.addEventListener('click',toggleAdvancedMode);
  controls.appendChild(advBtn);
  const dExpBtn=el('button','btn');dExpBtn.textContent='↕ Expand all';dExpBtn.addEventListener('click',dashExpandAll);controls.appendChild(dExpBtn);
  const dColBtn=el('button','btn');dColBtn.textContent='↕ Collapse all';dColBtn.addEventListener('click',dashCollapseAll);controls.appendChild(dColBtn);
  inner.appendChild(controls);
  updateCardModeUI();
  updateAdvancedModeUI();
  const t=typeOf(jsonData);

  if(t==='array'){
    const banner=div('root-banner');
    const title=span('root-banner-title',fileName.replace(/\.json$/i,''));
    banner.appendChild(title);
    banner.appendChild(span('count-badge',jsonData.length+' items'));
    // global add btn
    if(advancedMode){
      const addBtn=el('button','btn');addBtn.style.marginLeft='auto';
      addBtn.appendChild(iconEl('plus','ico'));
      addBtn.appendChild(document.createTextNode(' Add item'));
      addBtn.addEventListener('click',()=>openModal([],true));
      banner.appendChild(addBtn);
    }
    inner.appendChild(banner);
    if(!jsonData.length){inner.appendChild(span('chip-empty','Empty array'));return;}
    const kind=classify(jsonData,'');
    const card=div('card');const sec=div('card-section');
    if(kind==='arr-prim')sec.appendChild(chipList(jsonData,[]));
    else sec.appendChild(arrObjView(jsonData,[]));
    card.appendChild(sec);inner.appendChild(card);
    return;
  }

  if(t!=='object'){
    const msg=el('p');
    msg.style.padding='40px';
    msg.style.color='var(--text2)';
    msg.textContent='Unsupported root type: '+t;
    inner.appendChild(msg);
    return;
  }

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
    if(advancedMode){
      const addBtn=el('button','card-add-btn');
      addBtn.appendChild(iconEl('plus','ico'));
      addBtn.appendChild(document.createTextNode(' Add'));
      addBtn.title='Add field to root';
      addBtn.addEventListener('click',e=>{e.stopPropagation();openModal([],false);});
      head.appendChild(addBtn);
    }
    head.appendChild(chev);card.appendChild(head);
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
    body.appendChild(addBtn);
    card.appendChild(body);inner.appendChild(card);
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
let diagramTransform={x:40,y:20,k:1};

const TYPE_COLORS={string:'#86efac',number:'#fbbf24',boolean:'#f472b6',null:'#94a3b8',object:'#7dd3fc',array:'#4cde96'};

/* build tree data from jsonData */
function buildDiagramTree(val,key,path,depth){
  const t=typeOf(val);
  const id=path.join('\x00');
  const node={id,key,type:t,path,depth,children:[],h:NODE_H};
  if(depth>=diagramMaxDepth)return node;
  if(t==='object'&&val){
    node.collapsed=diagramCollapsed.has(id)&&!diagramExpanded.has('*');
    if(!node.collapsed){
      Object.keys(val).forEach(k=>node.children.push(buildDiagramTree(val[k],String(k),[...path,k],depth+1)));
    }
  } else if(t==='array'&&val){
    node.collapsed=diagramCollapsed.has(id)&&!diagramExpanded.has('*');
    if(!node.collapsed){
      val.slice(0,30).forEach((item,i)=>node.children.push(buildDiagramTree(item,String(i),[...path,i],depth+1)));
      if(val.length>30){
        node.children.push({id:id+'__more',key:`...and ${val.length-30} more`,type:'null',path:[],depth:depth+1,children:[],more:true,h:NODE_H});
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
function tooltipLine(txt,color){
  const line=document.createElement('div');
  if(color)line.style.color=color;
  line.textContent=txt;
  return line;
}
function setDiagramTooltipContent(node,val){
  const tt=document.getElementById('diagram-tooltip');
  tt.replaceChildren();
  const keyLine=document.createElement('div');
  const keySpan=document.createElement('span');
  keySpan.style.color='var(--key)';
  keySpan.style.fontWeight='700';
  keySpan.textContent=String(node.key);
  keyLine.appendChild(keySpan);
  keyLine.appendChild(document.createTextNode(' '));
  const typeSpan=document.createElement('span');
  const displayType=typeOf(val);
  typeSpan.style.color=TYPE_COLORS[displayType]||'#fff';
  typeSpan.textContent=displayType;
  keyLine.appendChild(typeSpan);
  tt.appendChild(keyLine);
  const t=displayType;
  if(t!=='object'&&t!=='array'){
    tt.appendChild(tooltipLine(String(val).substring(0,200),'var(--str)'));
  }else{
    const len=t==='array'?val.length:Object.keys(val||{}).length;
    tt.appendChild(tooltipLine(`${len} ${t==='array'?'items':'keys'}`));
  }
  return tt;
}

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
    ng.setAttribute('data-key',String(n.key));
    const nodeVal=n.path.length?getP(n.path):jsonData;
    const nodeType=typeOf(nodeVal);
    ng.style.cursor=!n.more&&(nodeType==='object'||nodeType==='array')?'pointer':'default';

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
    if(n.collapsed&&!n.more){
      const ci=document.createElementNS('http://www.w3.org/2000/svg','text');
      ci.setAttribute('x',n.x+NODE_W-12);ci.setAttribute('y',n.y+((n.h||NODE_H)/2)+4);
      ci.setAttribute('fill','#5b7cf6');ci.setAttribute('font-size','12');ci.setAttribute('text-anchor','middle');
      ci.textContent='▸';ng.appendChild(ci);
    }

    // click: toggle collapse
    ng.addEventListener('click',e=>{
      e.stopPropagation();
      if(n.more)return;
      const val=n.path.length?getP(n.path):jsonData;
      const vt=typeOf(val);
      if(vt!=='object'&&vt!=='array')return;
      if(diagramExpanded.has('*'))diagramExpanded.delete('*');
      if(diagramCollapsed.has(n.id))diagramCollapsed.delete(n.id);else diagramCollapsed.add(n.id);
      renderDiagram();
    });

    // tooltip on hover
    ng.addEventListener('mouseenter',e=>{
      const val=n.path.length?getP(n.path):jsonData;
      const tt=setDiagramTooltipContent(n,val);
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
  if(t==='object'){
    const src=n.path.length?getP(n.path):jsonData;
    if(!src||typeof src!=='object')return null;
    const len=Object.keys(src).length;
    return{text:`{${len} keys}`,color:'#7dd3fc'};
  }
  if(t==='array'){
    const src=n.path.length?getP(n.path):jsonData;
    if(!Array.isArray(src))return null;
    const len=src.length;
    return{text:`[${len} items]`,color:'#4cde96'};
  }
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
  // renderDiagram builds the tree internally; collect collapsible ids from it
  // by iterating after render so we only traverse once
  function collectCollapsible(node){
    if(node.id!==''){
      const vt=typeOf(node.path.length?getP(node.path):jsonData);
      if(vt==='object'||vt==='array')diagramCollapsed.add(node.id);
    }
    node.children.forEach(collectCollapsible);
  }
  const tmpRoot=buildDiagramTree(jsonData,'root',[],0);
  collectCollapsible(tmpRoot);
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
  const tb=div('tree-toolbar');
  const advBtn=el('button','btn');
  advBtn.id='tree-advanced-btn';
  advBtn.addEventListener('click',toggleAdvancedMode);
  tb.appendChild(advBtn);
  const expBtn=el('button','btn');expBtn.title='Expand all';expBtn.textContent='↕ Expand all';expBtn.addEventListener('click',treeExpandAll);tb.appendChild(expBtn);
  const colBtn=el('button','btn');colBtn.title='Collapse all';colBtn.textContent='↕ Collapse all';colBtn.addEventListener('click',treeCollapseAll);tb.appendChild(colBtn);
  c.appendChild(tb);
  const root=div('tree-root');
  root.setAttribute('role','tree');
  c.appendChild(root);
  updateAdvancedModeUI();
  drawTreeNode(jsonData,null,[],root,0,true);
}
function drawTreeNode(val,key,path,parentEl,depth,isRoot){
  const t=typeOf(val);
  const isC=t==='object'||t==='array';
  const node=div('node');
  const row=div('node-row');
  row.setAttribute('role','treeitem');
  row.setAttribute('aria-level',String(depth+1));
  row.setAttribute('aria-label',key===null?'root':String(key));
  if(isC)row.setAttribute('aria-expanded','true');
  for(let i=0;i<depth;i++){const ind=span('indent');row.appendChild(ind);}
  if(isC){const tog=el('button','tog-btn');tog.textContent='▾';tog.title='Collapse';tog.onclick=()=>togTreeNode(node,tog);row.appendChild(tog);}
  else{row.appendChild(span('tog-ph'));}
  if(key!==null){
    const rh=makeReorderHandle(path,row);
    if(rh)row.appendChild(rh);
    const ke=span('nkey',key);ke.title='Click to rename';ke.onclick=()=>renameKey(ke,path,key);row.appendChild(ke);
    row.appendChild(span('ncolon',':'));
  }
  const badge=span('tbadge b'+t.charAt(0)+(t==='null'?'nu':''),t);
  badge.style.cursor='pointer';
  badge.title='Click to change type';
  badge.onclick=e=>{e.stopPropagation();editTreeType(badge,path,t);};
  row.appendChild(badge);
  if(isC){
    const br=span('bracket',t==='object'?'{':'[');row.appendChild(br);
    const meta=span('nmeta');const len=t==='array'?val.length:Object.keys(val).length;meta.textContent=len+' '+(len===1?'item':'items');row.appendChild(meta);
  } else {
    const nv=span('nval t'+(t==='null'?'nu':t.charAt(0)));
    nv.textContent=treeValueDisplay(val,t);
    nv.title='Click to edit';
    nv.onclick=e=>{e.stopPropagation();editTreeVal(nv,path,val,t);};
    row.appendChild(nv);
  }
  const acts=div('node-acts');
  if(isC&&(advancedMode||isRoot)){const ab=el('button','act add');ab.textContent='＋';ab.title='Add field';ab.setAttribute('aria-label','Add field');ab.onclick=e=>{e.stopPropagation();openModal(path,t==='array');};acts.appendChild(ab);}
  if(!isRoot){
    if(advancedMode){
      const sb=el('button','act add');sb.textContent='⊕';sb.title='Add sibling';sb.setAttribute('aria-label','Add sibling');sb.onclick=e=>{e.stopPropagation();addSiblingPath(path);};acts.appendChild(sb);
      const cp=el('button','act');cp.textContent='⧉';cp.title='Duplicate';cp.setAttribute('aria-label','Duplicate node');cp.onclick=e=>{e.stopPropagation();duplicatePath(path);};acts.appendChild(cp);
    }
    const db=el('button','act del');db.textContent='✕';db.title='Delete';db.setAttribute('aria-label','Delete node');db.onclick=e=>{e.stopPropagation();openConfirmModal('Delete this node?',()=>{delP(path);touchPath(path.slice(0,-1));markDirty();renderTree();});};acts.appendChild(db);
  }
  row.appendChild(acts);
  node.appendChild(row);
  if(isC){
    const ch=div('nchildren');
    ch.setAttribute('role','group');
    if(t==='array')val.forEach((item,i)=>drawTreeNode(item,String(i),[...path,i],ch,depth+1,false));
    else Object.keys(val).forEach(k=>drawTreeNode(val[k],k,[...path,k],ch,depth+1,false));
    const cr=div('node-row');for(let i=0;i<depth;i++)cr.appendChild(span('indent'));
    cr.setAttribute('role','none');
    cr.appendChild(span('bracket',t==='object'?'}':']'));ch.appendChild(cr);
    node.appendChild(ch);
  }
  parentEl.appendChild(node);
}
function togTreeNode(node,btn){
  const ch=node.querySelector('.nchildren');
  if(!ch)return;
  const c=ch.classList.toggle('collapsed');
  const row=node.querySelector(':scope>.node-row');
  if(row)row.setAttribute('aria-expanded',c?'false':'true');
  btn.textContent=c?'▸':'▾';
}
function treeValueDisplay(v,t){return t==='string'?'"'+String(v)+'"':String(v);}
function parseTreeLiteral(raw){
  const txt=String(raw||'').trim();
  if(!txt.length)return '';
  if(txt==='null')return null;
  if(txt==='true')return true;
  if(txt==='false')return false;
  if(numLiteral(txt))return Number(txt);
  if((txt.startsWith('"')&&txt.endsWith('"'))||(txt.startsWith("'")&&txt.endsWith("'"))){
    try{return JSON.parse(txt.replace(/^'/,'"').replace(/'$/,'"'));}catch{return txt.slice(1,-1);}
  }
  return txt;
}
function editTreeType(badge,path,currentType){
  if(badge.parentNode?.querySelector('.tree-type-sel'))return;
  const sel=document.createElement('select');
  sel.className='pv-type tree-type-sel';
  ['string','number','boolean','null','object','array'].forEach(t=>{
    const o=document.createElement('option');
    o.value=t;
    o.textContent=t;
    sel.appendChild(o);
  });
  sel.value=currentType;
  badge.style.display='none';
  badge.parentNode.insertBefore(sel,badge.nextSibling);
  sel.focus();
  const commit=()=>{
    if(!sel.isConnected)return;
    const nextType=sel.value;
    sel.remove();
    badge.style.display='';
    if(nextType===currentType)return;
    const cur=path.length?getP(path):jsonData;
    let nextVal;
    if(nextType==='null')nextVal=null;
    else if(nextType==='object')nextVal=(cur&&typeof cur==='object'&&!Array.isArray(cur))?cur:{};
    else if(nextType==='array')nextVal=Array.isArray(cur)?cur:[];
    else if(nextType==='boolean'){
      if(typeof cur==='boolean')nextVal=cur;
      else if(typeof cur==='number')nextVal=cur!==0;
      else nextVal=/^(true|1|yes|on)$/i.test(String(cur||'').trim());
    } else if(nextType==='number'){
      const n=Number(cur);
      nextVal=Number.isFinite(n)?n:0;
    } else {
      nextVal=cur===undefined||cur===null?'':String(cur);
    }
    setP(path,nextVal);
    touchPath(path);
    markDirty();
    renderTree();
  };
  const cancel=()=>{
    if(!sel.isConnected)return;
    sel.remove();
    badge.style.display='';
  };
  sel.onblur=commit;
  sel.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();commit();}if(e.key==='Escape'){e.preventDefault();cancel();}};
}
function editTreeVal(nv,path,cv,type){
  if(nv.contentEditable==='true')return;
  nv.contentEditable='true';
  nv.textContent=type==='string'?String(cv):String(cv);
  nv.focus();
  const sel=window.getSelection();const rng=document.createRange();rng.selectNodeContents(nv);sel.removeAllRanges();sel.addRange(rng);
  let done=false;
  const commit=()=>{
    if(done)return;
    done=true;
    nv.contentEditable='false';
    const raw=nv.textContent;
    let nVal;
    if(type==='string')nVal=raw;
    else if(type==='number'){const n=Number(raw);nVal=Number.isFinite(n)?n:cv;}
    else if(type==='boolean')nVal=String(raw).trim().toLowerCase()==='true';
    else if(type==='null'){nVal=parseTreeLiteral(raw);}
    else nVal=raw;
    setP(path,nVal);
    touchPath(path);
    nv.className='nval t'+(typeOf(nVal)==='null'?'nu':typeOf(nVal).charAt(0));
    nv.textContent=treeValueDisplay(nVal,typeOf(nVal));
    markDirty();
    renderTree();
  };
  nv.onblur=commit;
  nv.onkeydown=e=>{
    if(e.key==='Enter'){e.preventDefault();commit();}
    if(e.key==='Escape'){done=true;nv.contentEditable='false';nv.textContent=treeValueDisplay(cv,type);}
  };
}
function renameKey(ke,path,oldKey){
  if(ke.querySelector('input'))return;
  const pp=path.slice(0,-1);const par=pp.length?getP(pp):jsonData;if(Array.isArray(par))return;
  const inp=el('input','key-inp');inp.value=oldKey;ke.style.display='none';ke.parentNode.insertBefore(inp,ke.nextSibling);inp.focus();inp.select();
  const commit=()=>{
    const nk=inp.value.trim();
    if(!nk||nk===oldKey){inp.remove();ke.style.display='';return;}
    const p=pp.length?getP(pp):jsonData;
    const v=validateObjectKey(nk,p,{allowSameKey:oldKey});
    if(!v.ok){
      showValidationError(v.error);
      setTimeout(()=>{if(inp.isConnected){inp.focus();inp.select();}},0);
      return;
    }
    const no={};
    Object.entries(p).forEach(([k,val])=>{no[k===oldKey?v.key:k]=val;});
    if(pp.length)setP(pp,no);else jsonData=no;
    inp.remove();
    ke.style.display='';
    touchPath(pp);
    markDirty();
    renderTree();
  };
  inp.onblur=commit;inp.onkeydown=e=>{if(e.key==='Enter')commit();if(e.key==='Escape'){inp.remove();ke.style.display='';}};
}

/* ══════════════════════════════════════════════════
   SEARCH
══════════════════════════════════════════════════ */
function handleSearch(term){
  if(searchDebounce)clearTimeout(searchDebounce);
  searchDebounce=setTimeout(()=>doSearch(term),180);
}
function doSearch(term){
  document.querySelectorAll('.smatch').forEach(m=>m.classList.remove('smatch'));
  document.querySelectorAll('.search-dim').forEach(m=>m.classList.remove('search-dim'));
  const countEl=document.getElementById('search-count');
  const t=term.trim().toLowerCase();
  if(!t||!jsonData){
    if(countEl)countEl.textContent='';
    if(viewMode==='diagram')highlightDiagram('');
    return;
  }
  let matchCount=0;
  if(viewMode==='tree'){
    document.querySelectorAll('.nkey,.nval,.tbadge').forEach(domEl=>{
      if(domEl.textContent.toLowerCase().includes(t)){
        domEl.classList.add('smatch');
        matchCount++;
        let p=domEl.closest('.nchildren');
        while(p){p.classList.remove('collapsed');const tog=p.closest('.node')?.querySelector(':scope>.node-row>.tog-btn');if(tog){tog.textContent='▾';}p=p.parentElement?.closest('.nchildren');}
      }
    });
  } else if(viewMode==='dashboard'){
    matchCount=highlightDashboard(t);
  } else if(viewMode==='diagram'){
    matchCount=highlightDiagram(t);
  }
  if(countEl)countEl.textContent=matchCount?matchCount+' match'+(matchCount===1?'':'es'):'No matches';
}
function highlightDashboard(t){
  let count=0;
  document.querySelectorAll('.pv-name,.card-title,.oi-prop-label,.section-label,.nv-title').forEach(el=>{
    if(el.textContent.toLowerCase().includes(t)){el.classList.add('smatch');count++;}
  });
  document.querySelectorAll('#dashboard-view .card').forEach(card=>{
    if(!card.querySelector('.smatch'))card.classList.add('search-dim');
  });
  return count;
}
function highlightDiagram(t){
  let count=0;
  document.querySelectorAll('#dg g[data-key]').forEach(ng=>{
    const rect=ng.querySelector('rect');
    if(!rect)return;
    const matched=t&&(ng.getAttribute('data-key')||'').toLowerCase().includes(t);
    if(matched){
      rect.setAttribute('stroke','#5b7cf6');
      rect.setAttribute('stroke-width','2.5');
      count++;
    }else{
      // restore original stroke from TYPE_COLORS or default
      rect.removeAttribute('stroke-width');
      rect.setAttribute('stroke-width','1');
    }
  });
  return count;
}

/* ══════════════════════════════════════════════════
   RAW VIEW
══════════════════════════════════════════════════ */
function onRawInput(){document.getElementById('raw-status').textContent='Unsaved';document.getElementById('raw-status').style.color='var(--warning)';}
function applyRaw(silent){
  try{
    const parsed=JSON.parse(document.getElementById('raw-ed').value);
    snapshotUndo(); // snapshot before overwriting
    jsonData=parsed;
    if(!silent){touchPath([]);document.getElementById('raw-status').textContent='Applied';document.getElementById('raw-status').style.color='var(--success)';markDirty(true);updateSB();}
    return true;
  }catch(e){if(!silent){document.getElementById('raw-status').textContent='Error: '+e.message;document.getElementById('raw-status').style.color='var(--danger)';}return false;}
}
function formatRaw(){if(applyRaw(true)){document.getElementById('raw-ed').value=JSON.stringify(jsonData,null,2);document.getElementById('raw-status').textContent='Formatted';document.getElementById('raw-status').style.color='var(--success)';}}
function minifyRaw(){if(applyRaw(true)){document.getElementById('raw-ed').value=JSON.stringify(jsonData);document.getElementById('raw-status').textContent='Minified';document.getElementById('raw-status').style.color='var(--success)';}}
function rawKD(e){
  if(e.key==='Tab'){
    e.preventDefault();
    const ta=e.target,s=ta.selectionStart,end=ta.selectionEnd;
    if(s===end){
      // no selection: insert 2 spaces at cursor
      ta.value=ta.value.substring(0,s)+'  '+ta.value.substring(end);
      ta.selectionStart=ta.selectionEnd=s+2;
    }else{
      // selection: indent all selected lines by 2 spaces
      const before=ta.value.substring(0,s),selected=ta.value.substring(s,end),after=ta.value.substring(end);
      const indented=selected.split('\n').map((l,i)=>(i===0&&!before.endsWith('\n'))?'  '+l:'  '+l).join('\n');
      ta.value=before+indented+after;
      ta.selectionStart=s;
      ta.selectionEnd=s+indented.length;
    }
  }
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
  requestAnimationFrame(()=>document.getElementById(isArray?'m-val':'m-key').focus());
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
  let key=document.getElementById('m-key').value;
  let value;
  if(type==='object')value={};else if(type==='array')value=[];else if(type==='null')value=null;
  else if(type==='number'){
    const trimmed=String(raw).trim();
    if(!numLiteral(trimmed)){showValidationError('Please enter a valid number.');document.getElementById('m-val').focus();return;}
    value=Number(trimmed);
    if(!Number.isFinite(value)){showValidationError('Please enter a finite number.');document.getElementById('m-val').focus();return;}
  }else if(type==='boolean')value=raw.toLowerCase()==='true'||raw==='1';
  else value=raw;
  const p=path.length?getP(path):jsonData;
  if(isArray)p.push(value);
  else{
    if(!p||typeof p!=='object'||Array.isArray(p)){showValidationError('Cannot add a field to a non-object target.');return;}
    const v=validateObjectKey(key,p);
    if(!v.ok){showValidationError(v.error);document.getElementById('m-key').focus();return;}
    key=v.key;
    p[key]=value;
  }
  touchPath(path);
  closeModal();markDirty();
  if(viewMode==='dashboard')renderDashboard();
  else if(viewMode==='tree')renderTree();
  else if(viewMode==='diagram')renderDiagram();
}

/* ══════════════════════════════════════════════════
   MODAL FOCUS TRAP
══════════════════════════════════════════════════ */
function trapFocus(modalEl,e){
  const focusable=modalEl.querySelectorAll('button:not([disabled]),input,select,textarea,[tabindex]:not([tabindex="-1"])');
  const first=focusable[0],last=focusable[focusable.length-1];
  if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}
  else if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}
}
document.getElementById('modal').addEventListener('keydown',e=>{
  if(e.key==='Tab')trapFocus(document.getElementById('modal'),e);
});
document.getElementById('confirm-box').addEventListener('keydown',e=>{
  if(e.key==='Tab')trapFocus(document.getElementById('confirm-box'),e);
  if(e.key==='Escape')closeConfirmModal();
});

/* ══════════════════════════════════════════════════
   KEYBOARD SHORTCUTS
══════════════════════════════════════════════════ */
document.addEventListener('keydown',e=>{
  if((e.ctrlKey||e.metaKey)&&e.key==='s'){e.preventDefault();if(jsonData)saveFile();}
  if((e.ctrlKey||e.metaKey)&&e.key==='o'){e.preventDefault();document.getElementById('file-input').click();}
  if((e.ctrlKey||e.metaKey)&&!e.shiftKey&&e.key==='z'){e.preventDefault();undo();}
  if((e.ctrlKey||e.metaKey)&&(e.key==='y'||(e.shiftKey&&e.key==='z'))){e.preventDefault();redo();}
  if(e.key==='Escape'){closeModal();closeConfirmModal();}
});

/* ══════════════════════════════════════════════════
   TREE / DASHBOARD EXPAND-COLLAPSE ALL
══════════════════════════════════════════════════ */
function treeExpandAll(){document.querySelectorAll('#tree-view .nchildren.collapsed').forEach(el=>{el.classList.remove('collapsed');const tog=el.closest('.node')?.querySelector(':scope>.node-row>.tog-btn');if(tog)tog.textContent='▾';});}
function treeCollapseAll(){document.querySelectorAll('#tree-view .nchildren:not(.collapsed)').forEach(el=>{el.classList.add('collapsed');const tog=el.closest('.node')?.querySelector(':scope>.node-row>.tog-btn');if(tog)tog.textContent='▸';});}
function dashExpandAll(){document.querySelectorAll('#dashboard-view .card-body.hidden,.nv-item-body.hidden,.oi-group-body.hidden,.nv-body.hidden').forEach(el=>{el.classList.remove('hidden');const h=el.previousElementSibling;if(h){const chev=h.querySelector('.chevron,.icard-chev,.nv-tog');if(chev)chev.classList.add('open');}});}
function dashCollapseAll(){document.querySelectorAll('#dashboard-view .card-body:not(.hidden),.nv-item-body:not(.hidden),.oi-group-body:not(.hidden),.nv-body:not(.hidden)').forEach(el=>{el.classList.add('hidden');const h=el.previousElementSibling;if(h){const chev=h.querySelector('.chevron,.icard-chev,.nv-tog');if(chev)chev.classList.remove('open');}});}

updateUI();
