// ═══════════════════════════════════════════════════════
//  Policy Builder — app.js
// ═══════════════════════════════════════════════════════

// ── State ────────────────────────────────────────────
let jsonData = null;
let fileName = 'untitled.json';
let isDirty = false;
let currentView = 'dashboard';
let modalTarget = null;

// Diagram state
let diagramCollapsed = new Set();
let diagramMaxDepth = 5;
let diagramTransform = { x: 40, y: 20, k: 1 };

// ── DOM References ────────────────────────────────────
const $ = id => document.getElementById(id);
const els = {
  fileInput:    $('file-input'),
  dropZone:     $('drop-zone'),
  dashboard:    $('dashboard-view'),
  diagram:      $('diagram-view'),
  tree:         $('tree-view'),
  raw:          $('raw-view'),
  rawEditor:    $('raw-editor'),
  rawStatus:    $('raw-status'),
  statusDot:    $('status-dot'),
  statusText:   $('status-text'),
  statusInfo:   $('status-info'),
  fileLabel:    $('file-label'),
  searchInput:  $('search-input'),
  saveBtn:      $('save-btn'),
  copyBtn:      $('copy-btn'),
  depthSlider:  $('depth-slider'),
  depthVal:     $('depth-val'),
  diagramSvg:   $('diagram-svg'),
  diagramWrap:  $('diagram-svg-wrap'),
  diagramTooltip: $('diagram-tooltip'),
  modalOverlay: $('modal-overlay'),
  modalTitle:   $('modal-title'),
  modalKeyField: $('modal-key-field'),
  modalKey:     $('modal-key'),
  modalType:    $('modal-type'),
  modalValField: $('modal-val-field'),
  modalVal:     $('modal-val'),
};

// ── Init ─────────────────────────────────────────────
function init() {
  bindToolbar();
  bindFileDrop();
  bindDiagramPanZoom();
  bindModal();
  bindKeyboard();
}

// ── Toolbar Bindings ──────────────────────────────────
function bindToolbar() {
  $('open-btn').addEventListener('click', () => els.fileInput.click());
  $('new-btn').addEventListener('click', newDocument);
  $('save-btn').addEventListener('click', saveFile);
  $('copy-btn').addEventListener('click', copyJson);

  els.fileInput.addEventListener('change', e => {
    if (e.target.files.length) loadFile(e.target.files[0]);
    e.target.value = '';
  });

  document.querySelectorAll('.view-group .btn').forEach(btn => {
    btn.addEventListener('click', () => switchView(btn.dataset.view));
  });

  els.searchInput.addEventListener('input', e => doSearch(e.target.value));

  $('raw-apply').addEventListener('click', () => applyRaw());
  $('raw-format').addEventListener('click', formatRaw);
  $('raw-minify').addEventListener('click', minifyRaw);
  els.rawEditor.addEventListener('input', onRawInput);
  els.rawEditor.addEventListener('keydown', rawKeyDown);

  $('diagram-reset').addEventListener('click', diagramReset);
  $('diagram-expand').addEventListener('click', diagramExpandAll);
  $('diagram-collapse').addEventListener('click', diagramCollapseAll);
  els.depthSlider.addEventListener('input', e => {
    diagramMaxDepth = parseInt(e.target.value);
    els.depthVal.textContent = e.target.value;
    if (currentView === 'diagram') renderDiagram();
  });
}

// ── File I/O ──────────────────────────────────────────
function bindFileDrop() {
  ['dragover', 'dragleave', 'drop'].forEach(ev => {
    document.body.addEventListener(ev, e => {
      e.preventDefault();
      if (ev === 'dragover') els.dropZone.classList.add('over');
      else if (ev === 'dragleave') els.dropZone.classList.remove('over');
      else {
        els.dropZone.classList.remove('over');
        if (e.dataTransfer.files[0]) loadFile(e.dataTransfer.files[0]);
      }
    });
  });
}

function loadFile(file) {
  fileName = file.name;
  const reader = new FileReader();
  reader.onload = e => {
    try {
      jsonData = JSON.parse(e.target.result);
      onLoaded();
    } catch (err) {
      alert('Invalid JSON:\n' + err.message);
    }
  };
  reader.readAsText(file);
}

function newDocument() {
  jsonData = {};
  fileName = 'untitled.json';
  isDirty = false;
  onLoaded();
}

function onLoaded() {
  isDirty = false;
  updateUI();
  setStatus('Loaded', false);
}

function saveFile() {
  const blob = new Blob([JSON.stringify(jsonData, null, 2)], { type: 'application/json' });
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: fileName });
  a.click();
  URL.revokeObjectURL(a.href);
  isDirty = false;
  setStatus('Saved', false);
}

function copyJson() {
  navigator.clipboard.writeText(JSON.stringify(jsonData, null, 2))
    .then(() => setStatus('Copied!', false));
}

// ── UI Routing ────────────────────────────────────────
function updateUI() {
  const hasData = jsonData !== null;

  els.dropZone.style.display = hasData ? 'none' : 'flex';
  ['dashboard', 'diagram', 'tree', 'raw'].forEach(v => {
    document.getElementById(v + '-view').classList.toggle('visible', hasData && currentView === v);
  });

  els.fileLabel.textContent = hasData ? fileName : 'No file';
  els.saveBtn.disabled = !hasData;
  els.copyBtn.disabled = !hasData;

  document.querySelectorAll('.view-group .btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.view === currentView);
  });

  if (!hasData) return;

  switch (currentView) {
    case 'dashboard': renderDashboard(); break;
    case 'diagram':   renderDiagram();   break;
    case 'tree':      renderTree();       break;
    case 'raw':       syncRaw();         break;
  }
  updateStatusInfo();
}

function switchView(view) {
  if (currentView === 'raw' && view !== 'raw') applyRaw(true);
  currentView = view;
  updateUI();
}

function syncRaw() {
  els.rawEditor.value = JSON.stringify(jsonData, null, 2);
  els.rawStatus.textContent = '';
}

function setStatus(msg, modified = true) {
  if (modified !== false) isDirty = true;
  els.statusText.textContent = msg;
  els.statusDot.className = 'status-dot ' + (isDirty ? 'modified' : 'saved');
}

function updateStatusInfo() {
  const type = typeOf(jsonData);
  const size = JSON.stringify(jsonData).length;
  els.statusInfo.textContent = type === 'array'
    ? `Array · ${jsonData.length} items · ${size.toLocaleString()} B`
    : `Object · ${Object.keys(jsonData || {}).length} keys · ${size.toLocaleString()} B`;
}

function markDirty() {
  isDirty = true;
  setStatus('Modified');
  updateStatusInfo();
}

// ── Core Helpers ──────────────────────────────────────
function typeOf(v) {
  if (v === null) return 'null';
  if (Array.isArray(v)) return 'array';
  return typeof v;
}

function getAtPath(path) {
  let obj = jsonData;
  for (const key of path) obj = obj[key];
  return obj;
}

function setAtPath(path, value) {
  if (!path.length) { jsonData = value; return; }
  let obj = jsonData;
  for (let i = 0; i < path.length - 1; i++) obj = obj[path[i]];
  obj[path[path.length - 1]] = value;
}

function deleteAtPath(path) {
  if (!path.length) return;
  const parent = getAtPath(path.slice(0, -1));
  const key = path[path.length - 1];
  Array.isArray(parent) ? parent.splice(key, 1) : delete parent[key];
}

function createElement(tag, className) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  return el;
}
function createDiv(className) { return createElement('div', className); }
function createSpan(className, text) {
  const s = createElement('span', className);
  if (text !== undefined) s.textContent = text;
  return s;
}

function humanKey(key) {
  return String(key)
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .trim()
    .replace(/\b\w/g, c => c.toUpperCase());
}

// ── Value Classification ──────────────────────────────
const RE_DATE = /^\d{4}-\d{2}-\d{2}(T[\d:.+Z-]+)?$/;
const RE_UUID  = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const RE_URL   = /^https?:\/\//i;
const RE_STATUS = /^(state|status|mode|type|priority|enforcement|phase|visibility|disposition|action|result|outcome|severity)$/i;
const RE_BLOB  = /(_raw|_json|rawValue|xmlBody|script|body|template|content)$/i;

function classify(value, key) {
  const t = typeOf(value);
  if (t === 'null')    return 'null';
  if (t === 'boolean') return 'boolean';
  if (t === 'number')  return 'number';
  if (t === 'array') {
    if (!value.length) return 'arr-empty';
    const types = [...new Set(value.map(typeOf))];
    return types.every(x => x !== 'object' && x !== 'array') ? 'arr-prim' : 'arr-obj';
  }
  if (t === 'object') return 'object';
  if (RE_URL.test(value))    return 'url';
  if (RE_DATE.test(value))   return 'date';
  if (RE_UUID.test(value))   return 'uuid';
  if (RE_STATUS.test(key || '')) return 'status';
  if (RE_BLOB.test(key || '') || value.length > 300) return 'textarea';
  if (value.length > 80) return 'str-long';
  return 'string';
}

// ── Widgets ───────────────────────────────────────────
function wNull() {
  return createSpan('w-null', 'null');
}

function wDate(str) {
  const wrap = createSpan('w-date');
  try {
    const d = new Date(str);
    const abbr = document.createElement('abbr');
    abbr.title = str;
    abbr.textContent = d.toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    wrap.appendChild(abbr);
  } catch { wrap.textContent = str; }
  return wrap;
}

function wBadge(value) {
  const slug = String(value).toLowerCase().replace(/[^a-z0-9]/g, '');
  const span = createSpan('w-badge wb-' + slug);
  span.textContent = value;
  if (getComputedStyle(span).backgroundColor === 'rgba(0, 0, 0, 0)') span.classList.add('wb-default');
  return span;
}

function wBoolSelect(value, path) {
  const select = document.createElement('select');
  const cls = value === null ? 'val-null' : value ? 'val-true' : 'val-false';
  select.className = 'w-boolsel ' + cls;
  [{ v: 'true', t: '✓  true' }, { v: 'false', t: '✗  false' }, { v: 'null', t: '—  null' }].forEach(opt => {
    const o = document.createElement('option');
    o.value = opt.v; o.textContent = opt.t;
    if (String(value) === opt.v || (value === null && opt.v === 'null')) o.selected = true;
    select.appendChild(o);
  });
  select.addEventListener('change', () => {
    const nv = select.value === 'null' ? null : select.value === 'true';
    select.className = 'w-boolsel ' + (nv === null ? 'val-null' : nv ? 'val-true' : 'val-false');
    setAtPath(path, nv); markDirty();
  });
  return select;
}

function wText(value, path, variant) {
  const isLong = variant === 'long' || variant === 'str-long';
  let input;
  if (isLong) {
    input = document.createElement('textarea');
    input.className = 'w-text ' + (variant || '');
    input.value = value; input.rows = 3;
    input.addEventListener('change', () => { setAtPath(path, input.value); markDirty(); });
  } else {
    input = document.createElement('input');
    input.type = 'text';
    input.className = 'w-text ' + (variant || '');
    input.value = value;
    input.addEventListener('change', () => { setAtPath(path, input.value); markDirty(); });
  }
  return input;
}

function wNumber(value, path) {
  const input = document.createElement('input');
  input.type = 'number'; input.className = 'w-number'; input.value = value;
  input.addEventListener('change', () => { setAtPath(path, Number(input.value)); markDirty(); });
  return input;
}

function wUrl(value) {
  const a = createElement('a', 'w-url');
  a.href = value; a.target = '_blank'; a.rel = 'noopener'; a.textContent = value;
  return a;
}

function primitiveWidget(value, key, path) {
  const kind = classify(value, key);
  if (kind === 'null')     return wNull();
  if (kind === 'boolean')  return wBoolSelect(value, path);
  if (kind === 'number')   return wNumber(value, path);
  if (kind === 'date')     return wDate(value);
  if (kind === 'url')      return wUrl(value);
  if (kind === 'uuid')     return wText(value, path, 'mono');
  if (kind === 'status')   return wBadge(value);
  if (kind === 'textarea') return wText(value, path, 'long');
  if (kind === 'str-long') return wText(value, path, 'str-long');
  return wText(value, path, '');
}

// ── Chip List (primitive arrays) ──────────────────────
function buildChipList(arr, path) {
  const wrap = createDiv('chip-list');
  const render = () => {
    wrap.innerHTML = '';
    if (!arr.length) wrap.appendChild(createSpan('empty-label', 'empty'));
    arr.forEach((item, i) => {
      const chip = createDiv('chip');
      const text = createSpan('chip-text', String(item));
      text.contentEditable = 'true'; text.spellcheck = false;
      text.addEventListener('blur', () => {
        const newVal = text.textContent.trim();
        if (newVal !== String(item)) { arr[i] = newVal; setAtPath(path, arr); markDirty(); }
      });
      text.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); text.blur(); } });
      const del = createElement('button', 'chip-delete');
      del.textContent = '×'; del.title = 'Remove'; del.type = 'button';
      del.addEventListener('click', () => { arr.splice(i, 1); setAtPath(path, arr); markDirty(); render(); });
      chip.appendChild(text); chip.appendChild(del); wrap.appendChild(chip);
    });
    const addBtn = createElement('button', 'chip-add');
    addBtn.textContent = '＋'; addBtn.title = 'Add item'; addBtn.type = 'button';
    addBtn.addEventListener('click', () => {
      const v = prompt('New value:');
      if (v === null) return;
      arr.push(v); setAtPath(path, arr); markDirty(); render();
    });
    wrap.appendChild(addBtn);
  };
  render();
  return wrap;
}

// ── Card List (array of objects) ──────────────────────
const SUMMARY_KEYS = /^(name|displayName|display_name|title|label|subject|description|identifier|DisplayName|displayLabel)$/i;
const PILL_KEYS    = /^(state|status|mode|enabled|disabled|active|type|priority|severity)$/i;

function buildArrayView(arr, path) {
  const wrap = createDiv('');
  const toolbar = createDiv('icl-toolbar');
  toolbar.appendChild(createSpan('icl-info', arr.length + ' item' + (arr.length !== 1 ? 's' : '')));
  const addBtn = createElement('button', 'btn'); addBtn.textContent = '＋ Add item'; addBtn.type = 'button';
  addBtn.addEventListener('click', () => openModal(path, true));
  toolbar.appendChild(addBtn);
  wrap.appendChild(toolbar);
  wrap.appendChild(buildCardList(arr, path));
  return wrap;
}

function buildCardList(arr, path) {
  const container = createDiv('');
  const render = () => {
    container.innerHTML = '';
    arr.forEach((item, i) => {
      const card = createDiv('item-card');
      const header = createDiv('item-card-header');
      const chevron = createSpan('item-chevron', '›');

      header.appendChild(createSpan('item-index', '#' + i));

      const summary = createDiv('item-summary');
      let primary = '(item ' + i + ')';
      if (item && typeof item === 'object') {
        const keys = Object.keys(item);
        const sk = keys.find(k => SUMMARY_KEYS.test(k)) || keys.find(k => typeOf(item[k]) === 'string' && item[k] && item[k].length < 80);
        if (sk && item[sk] != null) primary = String(item[sk]).substring(0, 70);
      }
      summary.appendChild(createSpan('item-primary', primary));
      if (item && typeof item === 'object') {
        const pills = createDiv('item-pills');
        Object.keys(item).forEach(k => {
          if (!PILL_KEYS.test(k)) return;
          const v = item[k]; if (v == null) return;
          pills.appendChild(createSpan('item-pill', humanKey(k) + ': ' + String(v)));
        });
        summary.appendChild(pills);
      }
      header.appendChild(summary);

      const delBtn = createElement('button', 'item-delete');
      delBtn.textContent = '✕'; delBtn.title = 'Delete'; delBtn.type = 'button';
      delBtn.addEventListener('click', e => {
        e.stopPropagation();
        if (!confirm('Delete item #' + i + '?')) return;
        arr.splice(i, 1); setAtPath(path, arr); markDirty(); render();
      });
      header.appendChild(delBtn); header.appendChild(chevron);
      card.appendChild(header);

      // Card body: value squares grid
      const body = createDiv('item-card-body collapsed');
      if (item && typeof item === 'object') {
        const grid = createDiv('val-grid');
        Object.keys(item).forEach(k => {
          const v = item[k], t = typeOf(v);
          const cell = createDiv('val-cell');
          const valEl = createSpan('val-cell-value');
          if (t === 'null')        { valEl.textContent = 'null';                       valEl.classList.add('vc-null'); }
          else if (t === 'boolean'){ valEl.textContent = String(v);                    valEl.classList.add('vc-bool'); }
          else if (t === 'number') { valEl.textContent = String(v);                    valEl.classList.add('vc-num');  }
          else if (t === 'object') { valEl.textContent = '{' + Object.keys(v).length + '}'; valEl.classList.add('vc-obj'); }
          else if (t === 'array')  { valEl.textContent = '[' + v.length + ']';         valEl.classList.add('vc-obj'); }
          else { const s = String(v); valEl.textContent = s.length > 28 ? s.slice(0, 26) + '…' : s; valEl.classList.add('vc-str'); }
          cell.appendChild(valEl);
          cell.appendChild(createSpan('val-cell-key', humanKey(k)));
          grid.appendChild(cell);
        });
        body.appendChild(grid);
      } else {
        const cell = createDiv('val-cell');
        const valEl = createSpan('val-cell-value vc-str', item == null ? 'null' : String(item));
        cell.appendChild(valEl);
        body.appendChild(cell);
      }
      card.appendChild(body);

      header.addEventListener('click', () => {
        const collapsed = body.classList.toggle('collapsed');
        chevron.classList.toggle('open', !collapsed);
      });
      container.appendChild(card);
    });

  };
  render(); return container;
}

// ── Nested Object ─────────────────────────────────────
function buildObjectFields(obj, path) {
  const wrap = createDiv('nested-obj');
  Object.keys(obj).forEach(k => {
    const childPath = [...path, k];
    const t = typeOf(obj[k]);
    if (t !== 'object' && t !== 'array') {
      const row = createDiv('field'); row.appendChild(createSpan('field-label', humanKey(k)));
      const body = createDiv('field-body'); body.appendChild(primitiveWidget(obj[k], k, childPath));
      row.appendChild(body); wrap.appendChild(row);
    } else {
      wrap.appendChild(createSpan('sub-heading', humanKey(k)));
      wrap.appendChild(buildSubValue(obj[k], k, childPath));
    }
  });
  if (!Object.keys(obj).length) wrap.appendChild(createSpan('empty-label', 'Empty object {}'));
  return wrap;
}

function buildSubValue(value, key, path) {
  const t = typeOf(value);
  if (t === 'array') {
    if (!value.length) return createSpan('empty-label', 'Empty array');
    return classify(value, key) === 'arr-prim' ? buildChipList(value, path) : buildArrayView(value, path);
  }
  return buildObjectFields(value, path);
}

// ── Card Component ────────────────────────────────────
const ICON_MAP = {
  user:'👤', users:'👥', group:'👥', groups:'👥', role:'🎭', roles:'🎭',
  app:'🔷', application:'🔷', applications:'🔷', policy:'📋', policies:'📋',
  rule:'📐', rules:'📐', location:'📍', locations:'📍', condition:'⚙️', conditions:'⚙️',
  grant:'🔒', session:'⏱', control:'🎛', controls:'🎛', label:'🏷', labels:'🏷',
  setting:'⚙️', settings:'⚙️', config:'⚙️', permission:'🔑', permissions:'🔑',
  scope:'🎯', tenant:'🏢', action:'⚡', actions:'⚡'
};

function getIcon(key) {
  const lo = String(key).toLowerCase();
  for (const [k, v] of Object.entries(ICON_MAP)) if (lo === k || lo.includes(k)) return v;
  return '📁';
}

function makeCard(key, value, path, open = true) {
  const card = createDiv('card');
  const header = createDiv('card-header');
  const chevron = createSpan('chevron' + (open ? ' open' : ''), '›');
  const t = typeOf(value);
  const count = t === 'array' ? value.length : t === 'object' ? Object.keys(value).length : null;

  header.appendChild(createSpan('card-icon', getIcon(key)));
  header.appendChild(createSpan('card-title', humanKey(key)));
  if (count !== null) header.appendChild(createSpan('card-count', String(count) + (t === 'array' ? ' items' : ' keys')));

  const addBtn = createElement('button', 'card-add-btn');
  addBtn.textContent = '＋ Add'; addBtn.title = 'Add field'; addBtn.type = 'button';
  addBtn.addEventListener('click', e => { e.stopPropagation(); openModal(path, t === 'array'); });
  header.appendChild(addBtn); header.appendChild(chevron);
  card.appendChild(header);

  const body = createDiv('card-body' + (open ? '' : ' collapsed'));
  const fill = () => { body.innerHTML = ''; renderCardBody(value, key, path, body); };
  fill(); card.appendChild(body);

  header.addEventListener('click', () => {
    const isCollapsed = body.classList.toggle('collapsed');
    chevron.classList.toggle('open', !isCollapsed);
    if (!isCollapsed) fill();
  });
  return card;
}

function renderCardBody(value, key, path, body) {
  const t = typeOf(value);
  if (t === 'array') {
    if (!value.length) { body.appendChild(createSpan('empty-label', 'Empty array')); return; }
    const sec = createDiv('card-section');
    if (classify(value, key) === 'arr-prim') sec.appendChild(buildChipList(value, path));
    else sec.appendChild(buildArrayView(value, path));
    body.appendChild(sec); return;
  }
  if (t === 'object') {
    const prims = [], complex = [];
    Object.keys(value).forEach(k => { const t2 = typeOf(value[k]); (t2 !== 'object' && t2 !== 'array' ? prims : complex).push(k); });

    if (prims.length) {
      const grid = createDiv('overview-grid');
      prims.forEach(k => {
        const row = createDiv('field'), lbl = createDiv('field-label'); lbl.textContent = humanKey(k);
        row.appendChild(lbl); const fb = createDiv('field-body'); fb.appendChild(primitiveWidget(value[k], k, [...path, k]));
        row.appendChild(fb); grid.appendChild(row);
      });
      body.appendChild(grid);
    }
    complex.forEach(k => {
      const cp = [...path, k], cv = value[k], ct = typeOf(cv);
      const sec = createDiv('card-section');
      sec.appendChild(createSpan('section-label', humanKey(k)));
      if (ct === 'array') {
        if (!cv.length) sec.appendChild(createSpan('empty-label', 'Empty array'));
        else if (classify(cv, k) === 'arr-prim') sec.appendChild(buildChipList(cv, cp));
        else sec.appendChild(buildArrayView(cv, cp));
      } else {
        sec.appendChild(buildObjectFields(cv, cp));
      }
      body.appendChild(sec);
    });
    if (!Object.keys(value).length) body.appendChild(createSpan('empty-label', 'Empty object {}'));
  }
}

// ── Dashboard ─────────────────────────────────────────
function renderDashboard() {
  els.dashboard.innerHTML = '';
  if (!jsonData) return;

  const inner = createDiv(''); inner.id = 'dashboard-inner'; els.dashboard.appendChild(inner);
  const t = typeOf(jsonData);

  if (t === 'array') {
    const banner = createDiv('root-banner');
    banner.appendChild(createSpan('root-banner-title', fileName.replace(/\.json$/i, '')));
    banner.appendChild(createSpan('count-badge', jsonData.length + ' items'));
    const addBtn = createElement('button', 'btn'); addBtn.textContent = '＋ Add item'; addBtn.type = 'button'; addBtn.style.marginLeft = 'auto';
    addBtn.addEventListener('click', () => openModal([], true)); banner.appendChild(addBtn); inner.appendChild(banner);
    if (!jsonData.length) { inner.appendChild(createSpan('empty-label', 'Empty array')); return; }
    const card = createDiv('card'), sec = createDiv('card-section');
    if (classify(jsonData, '') === 'arr-prim') sec.appendChild(buildChipList(jsonData, []));
    else sec.appendChild(buildArrayView(jsonData, []));
    card.appendChild(sec); inner.appendChild(card); return;
  }

  if (t !== 'object') { inner.innerHTML = '<p style="padding:40px;color:var(--tx2)">Unsupported root type: ' + t + '</p>'; return; }

  const keys = Object.keys(jsonData);
  const primKeys = keys.filter(k => { const t2 = typeOf(jsonData[k]); return t2 !== 'object' && t2 !== 'array'; });
  const complexKeys = keys.filter(k => { const t2 = typeOf(jsonData[k]); return t2 === 'object' || t2 === 'array'; });

  // Overview card for primitive fields
  if (primKeys.length) {
    const card = createDiv('card'), header = createDiv('card-header'), chevron = createSpan('chevron open', '›');
    header.appendChild(createSpan('card-icon', '📋')); header.appendChild(createSpan('card-title', 'Overview'));
    const addBtn = createElement('button', 'card-add-btn'); addBtn.textContent = '＋ Add'; addBtn.type = 'button';
    addBtn.addEventListener('click', e => { e.stopPropagation(); openModal([], false); });
    header.appendChild(addBtn); header.appendChild(chevron); card.appendChild(header);
    const grid = createDiv('overview-grid');
    primKeys.forEach(k => {
      const row = createDiv('field'); row.appendChild(createSpan('field-label', humanKey(k)));
      const fb = createDiv('field-body'); fb.appendChild(primitiveWidget(jsonData[k], k, [k]));
      row.appendChild(fb); grid.appendChild(row);
    });
    card.appendChild(grid);
    header.addEventListener('click', () => { const col = grid.classList.toggle('collapsed'); chevron.classList.toggle('open', !col); });
    inner.appendChild(card);
  }

  // Complex keys: all full-width cards
  complexKeys.forEach(k => inner.appendChild(makeCard(k, jsonData[k], [k])));

  if (!keys.length) {
    const card = createDiv('card'), body = createDiv('card-body');
    body.appendChild(createSpan('empty-label', 'Empty object {}'));
    const addBtn = createElement('button', 'btn primary'); addBtn.textContent = '＋ Add field'; addBtn.type = 'button'; addBtn.style.margin = '10px';
    addBtn.addEventListener('click', () => openModal([], false));
    body.appendChild(addBtn); card.appendChild(body); inner.appendChild(card);
  }
}

// ── Diagram ───────────────────────────────────────────
const TYPE_COLORS = { string: '#86efac', number: '#fbbf24', boolean: '#f472b6', null: '#94a3b8', object: '#7dd3fc', array: '#4cde96' };
const NODE_W = 160, NODE_H = 36, X_GAP = 200, Y_GAP = 10;

function buildDiagramTree(value, key, path, depth) {
  const t = typeOf(value);
  const id = path.join('\x00');
  const node = { id, key, type: t, path, depth, children: [] };
  if (depth >= diagramMaxDepth) return node;
  if (t === 'object' && value && !diagramCollapsed.has(id))
    Object.keys(value).forEach(k => node.children.push(buildDiagramTree(value[k], String(k), [...path, k], depth + 1)));
  else if (t === 'array' && value && !diagramCollapsed.has(id)) {
    value.slice(0, 30).forEach((item, i) => node.children.push(buildDiagramTree(item, String(i), [...path, i], depth + 1)));
    if (value.length > 30) node.children.push({ id: id + '__more', key: `…+${value.length - 30}`, type: 'null', path: [], depth: depth + 1, children: [], more: true });
  } else { node.value = value; }
  return node;
}

function diagramLayout(node, x, y) {
  node.x = x;
  if (!node.children.length) { node.y = y; return y + NODE_H + Y_GAP; }
  let cy = y;
  node.children.forEach(c => { cy = diagramLayout(c, x + X_GAP + NODE_W, cy); });
  const fc = node.children[0], lc = node.children[node.children.length - 1];
  node.y = fc.y + (lc.y - fc.y) / 2;
  return cy;
}

function flattenNodes(node, out = []) { out.push(node); node.children.forEach(c => flattenNodes(c, out)); return out; }

function svgPreview(node) {
  const t = node.type;
  if (t === 'string')  return { text: '"' + String(node.value || '').substring(0, 25) + '"', color: '#86efac' };
  if (t === 'number')  return { text: String(node.value), color: '#fbbf24' };
  if (t === 'boolean') return { text: String(node.value), color: '#f472b6' };
  if (t === 'null')    return { text: 'null', color: '#94a3b8' };
  if (t === 'object')  { const len = Object.keys(node.path.length ? getAtPath(node.path) : jsonData || {}).length; return { text: `{${len} keys}`, color: '#7dd3fc' }; }
  if (t === 'array')   { const len = (node.path.length ? getAtPath(node.path) : jsonData || []).length; return { text: `[${len} items]`, color: '#4cde96' }; }
  return null;
}

function truncate(s, max) { return String(s).length > max ? String(s).substring(0, max) + '…' : String(s); }

function applyDiagramTransform() {
  const g = document.getElementById('dg-group'); if (!g) return;
  g.setAttribute('transform', `translate(${diagramTransform.x},${diagramTransform.y}) scale(${diagramTransform.k})`);
}

function diagramReset() { diagramTransform = { x: 40, y: 20, k: 1 }; applyDiagramTransform(); }
function diagramExpandAll() { diagramCollapsed.clear(); renderDiagram(); }
function diagramCollapseAll() {
  flattenNodes(buildDiagramTree(jsonData, 'root', [], 0)).forEach(n => {
    const val = n.path.length ? getAtPath(n.path) : jsonData;
    const vt = typeOf(val);
    if (n.children.length || vt === 'object' || vt === 'array') diagramCollapsed.add(n.id);
  });
  renderDiagram();
}

function renderDiagram() {
  const svg = els.diagramSvg; svg.innerHTML = ''; if (!jsonData) return;
  const root = buildDiagramTree(jsonData, 'root', [], 0);
  diagramLayout(root, 0, 0);
  const nodes = flattenNodes(root);

  const g = document.createElementNS('http://www.w3.org/2000/svg', 'g'); g.id = 'dg-group';
  const edgeGroup = document.createElementNS('http://www.w3.org/2000/svg', 'g');

  // Draw edges
  nodes.forEach(n => n.children.forEach(c => {
    const x1 = n.x + NODE_W, y1 = n.y + NODE_H / 2, x2 = c.x, y2 = c.y + NODE_H / 2, mx = (x1 + x2) / 2;
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', `M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}`);
    path.setAttribute('fill', 'none'); path.setAttribute('stroke', '#2a3050'); path.setAttribute('stroke-width', '1.5');
    edgeGroup.appendChild(path);
  }));
  g.appendChild(edgeGroup);

  // Draw nodes
  nodes.forEach(n => {
    const ng = document.createElementNS('http://www.w3.org/2000/svg', 'g'); ng.style.cursor = 'pointer';

    const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    rect.setAttribute('x', n.x); rect.setAttribute('y', n.y); rect.setAttribute('width', NODE_W); rect.setAttribute('height', NODE_H);
    rect.setAttribute('rx', '5'); rect.setAttribute('ry', '5');
    rect.setAttribute('fill', n.id === '' && n.key === 'root' ? '#1e2235' : '#161927');
    rect.setAttribute('stroke', TYPE_COLORS[n.type] || '#2a3050'); rect.setAttribute('stroke-width', '1');
    ng.appendChild(rect);

    const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    dot.setAttribute('cx', n.x + 10); dot.setAttribute('cy', n.y + NODE_H / 2); dot.setAttribute('r', '4');
    dot.setAttribute('fill', TYPE_COLORS[n.type] || '#5a6380');
    ng.appendChild(dot);

    const keyText = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    keyText.setAttribute('x', n.x + 20); keyText.setAttribute('y', n.y + 13);
    keyText.setAttribute('fill', n.more ? '#5a6380' : '#7dd3fc');
    keyText.setAttribute('font-size', '11'); keyText.setAttribute('font-family', 'monospace'); keyText.setAttribute('font-weight', 'bold');
    keyText.textContent = truncate(n.key, 16); ng.appendChild(keyText);

    const preview = svgPreview(n);
    if (preview) {
      const valText = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      valText.setAttribute('x', n.x + 20); valText.setAttribute('y', n.y + 26);
      valText.setAttribute('fill', preview.color); valText.setAttribute('font-size', '10'); valText.setAttribute('font-family', 'monospace');
      valText.textContent = truncate(preview.text, 22); ng.appendChild(valText);
    }

    if (diagramCollapsed.has(n.id) && !n.more) {
      const marker = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      marker.setAttribute('x', n.x + NODE_W - 12); marker.setAttribute('y', n.y + NODE_H / 2 + 4);
      marker.setAttribute('fill', '#5b7cf6'); marker.setAttribute('font-size', '12'); marker.setAttribute('text-anchor', 'middle');
      marker.textContent = '▸'; ng.appendChild(marker);
    }

    ng.addEventListener('click', e => {
      e.stopPropagation(); if (n.more) return;
      const val = n.path.length ? getAtPath(n.path) : jsonData;
      if (typeOf(val) !== 'object' && typeOf(val) !== 'array') return;
      if (diagramCollapsed.has(n.id)) diagramCollapsed.delete(n.id); else diagramCollapsed.add(n.id);
      renderDiagram();
    });

    ng.addEventListener('mouseenter', e => {
      const val = n.path.length ? getAtPath(n.path) : jsonData;
      const t = typeOf(val);
      let content = `<b style="color:var(--key)">${n.key}</b> <span style="color:${TYPE_COLORS[t] || '#fff'}">${t}</span>`;
      if (t !== 'object' && t !== 'array') content += `<br/><span style="color:var(--str)">${String(val).substring(0, 200)}</span>`;
      else { const len = t === 'array' ? val.length : Object.keys(val || {}).length; content += `<br/>${len} ${t === 'array' ? 'items' : 'keys'}`; }
      els.diagramTooltip.innerHTML = content;
      const wr = els.diagramWrap.getBoundingClientRect();
      els.diagramTooltip.style.left = (e.clientX - wr.left + 12) + 'px';
      els.diagramTooltip.style.top = (e.clientY - wr.top + 12) + 'px';
      els.diagramTooltip.style.display = 'block';
    });
    ng.addEventListener('mouseleave', () => { els.diagramTooltip.style.display = 'none'; });
    g.appendChild(ng);
  });

  svg.appendChild(g); applyDiagramTransform();
}

function bindDiagramPanZoom() {
  const wrap = els.diagramWrap;
  let dragging = false, startX = 0, startY = 0;
  wrap.addEventListener('mousedown', e => {
    if (e.target === wrap || e.target.id === 'diagram-svg' || e.target.tagName === 'g') {
      dragging = true; startX = e.clientX - diagramTransform.x; startY = e.clientY - diagramTransform.y;
    }
  });
  window.addEventListener('mousemove', e => { if (!dragging) return; diagramTransform.x = e.clientX - startX; diagramTransform.y = e.clientY - startY; applyDiagramTransform(); });
  window.addEventListener('mouseup', () => { dragging = false; });
  wrap.addEventListener('wheel', e => {
    e.preventDefault();
    const r = wrap.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
    const delta = e.deltaY > 0 ? 0.85 : 1.18;
    const newK = Math.max(0.1, Math.min(5, diagramTransform.k * delta));
    diagramTransform.x = mx - (mx - diagramTransform.x) * newK / diagramTransform.k;
    diagramTransform.y = my - (my - diagramTransform.y) * newK / diagramTransform.k;
    diagramTransform.k = newK; applyDiagramTransform();
  }, { passive: false });
}

// ── Tree View ─────────────────────────────────────────
function renderTree() {
  els.tree.innerHTML = '';
  drawTreeNode(jsonData, null, [], els.tree, 0, true);
}

function drawTreeNode(value, key, path, parentEl, depth, isRoot) {
  const t = typeOf(value);
  const isContainer = t === 'object' || t === 'array';
  const node = createDiv('tree-node');
  const row = createDiv('tree-row');

  for (let i = 0; i < depth; i++) row.appendChild(createSpan('tree-indent'));

  if (isContainer) {
    const toggle = createElement('button', 'tree-toggle');
    toggle.textContent = '▾'; toggle.title = 'Collapse'; toggle.type = 'button';
    toggle.onclick = () => collapseTreeNode(node, toggle);
    row.appendChild(toggle);
  } else {
    row.appendChild(createSpan('tree-toggle-ph'));
  }

  if (key !== null) {
    const keyEl = createSpan('tree-key', key);
    keyEl.title = 'Rename'; keyEl.onclick = () => renameTreeKey(keyEl, path, key);
    row.appendChild(keyEl);
    row.appendChild(createSpan('tree-colon', ':'));
  }

  // Type badge
  const badgeSuffix = t === 'null' ? 'nu' : t === 'array' ? 'a' : t === 'object' ? 'o' : t.charAt(0);
  row.appendChild(createSpan('tree-badge tbadge-' + badgeSuffix, t));

  if (isContainer) {
    row.appendChild(createSpan('tree-bracket', t === 'object' ? '{' : '['));
    const meta = createSpan('tree-meta');
    const len = t === 'array' ? value.length : Object.keys(value).length;
    meta.textContent = len + ' ' + (len === 1 ? 'item' : 'items');
    row.appendChild(meta);
  } else {
    const valEl = createSpan('tree-value t' + (t === 'null' ? 'nu' : t.charAt(0)));
    valEl.textContent = t === 'string' ? '"' + value + '"' : String(value);
    if (t !== 'null') { valEl.title = 'Click to edit'; valEl.onclick = () => editTreeValue(valEl, path, value, t); }
    row.appendChild(valEl);
  }

  const actions = createDiv('tree-actions');
  if (isContainer) {
    const addBtn = createElement('button', 'tree-action add');
    addBtn.textContent = '＋'; addBtn.title = 'Add'; addBtn.type = 'button';
    addBtn.onclick = e => { e.stopPropagation(); openModal(path, t === 'array'); };
    actions.appendChild(addBtn);
  }
  if (!isRoot) {
    const delBtn = createElement('button', 'tree-action delete');
    delBtn.textContent = '✕'; delBtn.title = 'Delete'; delBtn.type = 'button';
    delBtn.onclick = e => { e.stopPropagation(); if (confirm('Delete?')) { deleteAtPath(path); markDirty(); renderTree(); } };
    actions.appendChild(delBtn);
  }
  row.appendChild(actions); node.appendChild(row);

  if (isContainer) {
    const children = createDiv('tree-children');
    if (t === 'array') value.forEach((item, i) => drawTreeNode(item, String(i), [...path, i], children, depth + 1, false));
    else Object.keys(value).forEach(k => drawTreeNode(value[k], k, [...path, k], children, depth + 1, false));
    const closeRow = createDiv('tree-row');
    for (let i = 0; i < depth; i++) closeRow.appendChild(createSpan('tree-indent'));
    closeRow.appendChild(createSpan('tree-bracket', t === 'object' ? '}' : ']'));
    children.appendChild(closeRow); node.appendChild(children);
  }
  parentEl.appendChild(node);
}

function collapseTreeNode(node, btn) {
  const children = node.querySelector('.tree-children'); if (!children) return;
  const collapsed = children.classList.toggle('collapsed');
  btn.textContent = collapsed ? '▸' : '▾';
}

function editTreeValue(el, path, currentVal, type) {
  if (el.contentEditable === 'true') return;
  el.contentEditable = 'true'; el.textContent = type === 'string' ? currentVal : String(currentVal); el.focus();
  const sel = window.getSelection(), range = document.createRange();
  range.selectNodeContents(el); sel.removeAllRanges(); sel.addRange(range);
  let done = false;
  const commit = () => {
    if (done) return; done = true; el.contentEditable = 'false';
    const raw = el.textContent; let newVal;
    if (type === 'string') newVal = raw;
    else if (type === 'number') { newVal = Number(raw); if (isNaN(newVal)) newVal = raw; }
    else if (type === 'boolean') newVal = raw.trim() === 'true';
    else newVal = raw;
    setAtPath(path, newVal); el.textContent = type === 'string' ? '"' + newVal + '"' : String(newVal); markDirty();
  };
  el.onblur = commit;
  el.onkeydown = e => {
    if (e.key === 'Enter') { e.preventDefault(); commit(); }
    if (e.key === 'Escape') { el.contentEditable = 'false'; el.textContent = type === 'string' ? '"' + currentVal + '"' : String(currentVal); done = true; }
  };
}

function renameTreeKey(keyEl, path, oldKey) {
  if (keyEl.querySelector('input')) return;
  const parentPath = path.slice(0, -1), parent = parentPath.length ? getAtPath(parentPath) : jsonData;
  if (Array.isArray(parent)) return;
  const input = createElement('input', 'tree-key-input');
  input.value = oldKey; keyEl.style.display = 'none'; keyEl.parentNode.insertBefore(input, keyEl.nextSibling);
  input.focus(); input.select();
  const commit = () => {
    const newKey = input.value.trim();
    if (newKey && newKey !== oldKey) {
      const p2 = parentPath.length ? getAtPath(parentPath) : jsonData, reordered = {};
      Object.entries(p2).forEach(([k, v]) => { reordered[k === oldKey ? newKey : k] = v; });
      if (parentPath.length) setAtPath(parentPath, reordered); else jsonData = reordered;
      markDirty(); renderTree();
    } else { input.remove(); keyEl.style.display = ''; }
  };
  input.onblur = commit;
  input.onkeydown = e => { if (e.key === 'Enter') commit(); if (e.key === 'Escape') { input.remove(); keyEl.style.display = ''; } };
}

// ── Search ────────────────────────────────────────────
function doSearch(term) {
  if (currentView !== 'tree' || !jsonData) return;
  els.tree.querySelectorAll('.search-match').forEach(m => m.classList.remove('search-match'));
  const t = term.trim().toLowerCase(); if (!t) return;
  els.tree.querySelectorAll('.tree-key,.tree-value').forEach(el => {
    if (el.textContent.toLowerCase().includes(t)) {
      el.classList.add('search-match');
      let parent = el.closest('.tree-children');
      while (parent) {
        parent.classList.remove('collapsed');
        const toggle = parent.closest('.tree-node')?.querySelector(':scope > .tree-row > .tree-toggle');
        if (toggle) toggle.textContent = '▾';
        parent = parent.parentElement?.closest('.tree-children');
      }
    }
  });
}

// ── Raw View ──────────────────────────────────────────
function onRawInput() {
  els.rawStatus.textContent = '● Unsaved'; els.rawStatus.style.color = 'var(--warn)';
}

function applyRaw(silent = false) {
  try {
    jsonData = JSON.parse(els.rawEditor.value);
    if (!silent) { els.rawStatus.textContent = '✓ Applied'; els.rawStatus.style.color = 'var(--ok)'; markDirty(); updateStatusInfo(); }
    return true;
  } catch (e) {
    if (!silent) { els.rawStatus.textContent = '✗ ' + e.message; els.rawStatus.style.color = 'var(--err)'; }
    return false;
  }
}

function formatRaw() {
  if (applyRaw(true)) { els.rawEditor.value = JSON.stringify(jsonData, null, 2); els.rawStatus.textContent = '✓ Formatted'; els.rawStatus.style.color = 'var(--ok)'; }
}

function minifyRaw() {
  if (applyRaw(true)) { els.rawEditor.value = JSON.stringify(jsonData); els.rawStatus.textContent = '✓ Minified'; els.rawStatus.style.color = 'var(--ok)'; }
}

function rawKeyDown(e) {
  if (e.key === 'Tab') {
    e.preventDefault(); const ta = e.target, s = ta.selectionStart;
    ta.value = ta.value.substring(0, s) + '  ' + ta.value.substring(ta.selectionEnd);
    ta.selectionStart = ta.selectionEnd = s + 2;
  }
  if ((e.ctrlKey || e.metaKey) && e.key === 's') { e.preventDefault(); if (applyRaw()) saveFile(); }
}

// ── Modal ─────────────────────────────────────────────
function bindModal() {
  $('modal-cancel').addEventListener('click', closeModal);
  $('modal-confirm').addEventListener('click', commitModal);
  els.modalOverlay.addEventListener('click', e => { if (e.target === els.modalOverlay) closeModal(); });
  els.modalType.addEventListener('change', () => {
    const t = els.modalType.value;
    els.modalValField.style.display = (t === 'object' || t === 'array' || t === 'null') ? 'none' : 'flex';
  });
  els.modalVal.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); commitModal(); } });
  els.modalKey.addEventListener('keydown', e => { if (e.key === 'Enter') els.modalVal.focus(); });
}

function openModal(path, isArray) {
  modalTarget = { path, isArray };
  els.modalTitle.textContent = isArray ? 'Add Array Item' : 'Add Field';
  els.modalKeyField.style.display = isArray ? 'none' : 'flex';
  els.modalKey.value = ''; els.modalType.value = 'string'; els.modalVal.value = '';
  els.modalValField.style.display = 'flex';
  els.modalOverlay.classList.add('open');
  setTimeout(() => (isArray ? els.modalVal : els.modalKey).focus(), 50);
}

function closeModal() { els.modalOverlay.classList.remove('open'); }

function commitModal() {
  const { path, isArray } = modalTarget;
  const type = els.modalType.value, raw = els.modalVal.value, key = els.modalKey.value.trim();
  if (!isArray && !key) { alert('Please enter a key name.'); return; }
  let value;
  if (type === 'object') value = {};
  else if (type === 'array') value = [];
  else if (type === 'null') value = null;
  else if (type === 'number') value = Number(raw);
  else if (type === 'boolean') value = raw.toLowerCase() === 'true' || raw === '1';
  else value = raw;
  const target = path.length ? getAtPath(path) : jsonData;
  if (isArray) target.push(value); else target[key] = value;
  closeModal(); markDirty();
  if (currentView === 'dashboard') renderDashboard();
  else if (currentView === 'tree') renderTree();
  else if (currentView === 'diagram') renderDiagram();
}

// ── Keyboard Shortcuts ────────────────────────────────
function bindKeyboard() {
  document.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key === 's') { e.preventDefault(); if (jsonData) saveFile(); }
    if ((e.ctrlKey || e.metaKey) && e.key === 'o') { e.preventDefault(); els.fileInput.click(); }
    if (e.key === 'Escape') closeModal();
  });
}

// ── Start ─────────────────────────────────────────────
init();
