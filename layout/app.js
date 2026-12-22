const G = window.LayoutGeom;
const GW = 'https://ytlakkxrbookftluulbo.supabase.co/functions/v1/api';
const VER = 'v1';
const ASPECT = 1.6;
const SVGNS = 'http://www.w3.org/2000/svg';

const DEMO_SCENE = {
  version: 1, name: '示範陽台', units: 'cm',
  floor: [[0, 0], [600, 0], [600, 220], [0, 220]],
  surfaces: [{ name: '室內地板', poly: [[-10, -400], [610, -400], [610, -20], [-10, -20]], z: 0, color: '#CDB89C' }],
  walls: [
    { id: 'w1', name: '屋牆', a: [-20, -10], b: [620, -10], thick: 20, h: 280, openings: [
      { id: 'd1', name: '落地門', kind: 'door', from: 170, to: 350, sill: 0, head: 225, frame: 6, mullions: [260] },
      { id: 'n1', name: '臥室窗', kind: 'window', from: 440, to: 560, sill: 88, head: 212, frame: 5 }
    ] },
    { id: 'w2', name: '左側牆', a: [-10, 0], b: [-10, 220], thick: 20, h: 280, openings: [] }
  ],
  railings: [
    { id: 'r1', name: '前欄杆', a: [0, 222.5], b: [600, 222.5], thick: 5, h: 110 },
    { id: 'r2', name: '右側玻璃欄杆', a: [602, 0], b: [602, 220], thick: 2, h: 110, glass: true }
  ],
  blocks: [{ id: 'b1', name: '柱子', x: 585, y: 15, w: 30, d: 30, h: 280 }],
  zones: [{ id: 'z1', name: '植栽區', poly: [[10, 150], [230, 150], [230, 215], [10, 215]] }],
  views: [
    { id: 'v1', name: '客廳坐著', eye: [260, -250, 115], target: [270, 150, 100], fov: 60 },
    { id: 'v2', name: '臥室窗', eye: [500, -200, 160], target: [480, 150, 90], fov: 60 },
    { id: 'all', name: '全景', eye: [300, -280, 620], target: [300, 140, 0], fov: 50, cutAbove: 230 }
  ],
  potTypes: [
    { id: 'BW60', name: '碗型 60', d: 60, h: 40, shape: 'bowl' },
    { id: 'EG45', name: '蛋型 45', d: 45, h: 40, shape: 'egg' },
    { id: 'CY35', name: '圓筒 35', d: 35, h: 35, shape: 'cylinder' }
  ],
  pots: [
    { id: 'p1', label: '1', type: 'BW60', x: 60, y: 175, plant: { name: '示範小樹', form: 'tree', h: 230, w: 130 } },
    { id: 'p2', label: '2', type: 'EG45', x: 190, y: 180, plant: { name: '示範灌木', form: 'shrub', h: 120, w: 60 } },
    { id: 'p3', label: '3', type: 'CY35', x: 420, y: 180, plant: { name: '示範草', form: 'grass', h: 90, w: 50 } },
    { id: 'p4', label: '4', type: 'BW60', x: 520, y: 170, plant: { name: '示範灌木', form: 'shrub', h: 140, w: 80 } }
  ],
  rules: { minPotGap: 10, minWallGap: 0, minRailGap: 0, keepClear: [{ name: '門前走道', wall: 'w1', from: 190, to: 370, width: 80 }] }
};

const qs = new URLSearchParams(location.search);
const app = document.getElementById('app');
const $ = id => document.getElementById(id);
// 手機或窄螢幕（含橫拿的手機）才放大可按範圍、加距離列；桌機滑鼠版面不變。
const TOUCH_MQ = window.matchMedia('(max-width:899px), (pointer:coarse)');
function touchUI() { return TOUCH_MQ.matches; }
function syncTouchClass() { document.body.classList.toggle('touch', touchUI()); }
syncTouchClass();
const onTouchMq = () => { syncTouchClass(); if (S.scene && S.vb) { drawPlan(); drawReadout(); } };
// Safari 13 以下的 MediaQueryList 沒有 addEventListener。
if (TOUCH_MQ.addEventListener) TOUCH_MQ.addEventListener('change', onTouchMq); else if (TOUCH_MQ.addListener) TOUCH_MQ.addListener(onTouchMq);

function el(tag, attrs, text) {
  const e = document.createElement(tag);
  if (attrs) Object.keys(attrs).forEach(k => {
    if (k === 'class') e.className = attrs[k];
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), attrs[k]);
    else e.setAttribute(k, attrs[k]);
  });
  if (text != null) e.textContent = text;
  return e;
}
function sv(tag, attrs, text) {
  const e = document.createElementNS(SVGNS, tag);
  if (attrs) Object.keys(attrs).forEach(k => e.setAttribute(k, attrs[k]));
  if (text != null) e.textContent = text;
  return e;
}
function fmt(v) { const r = G.roundHalf(v); return (Number.isInteger(r) ? String(r) : r.toFixed(1)); }
function fmtGap(v) { return v == null ? '' : String(Math.round(v)); }
function full(msg) { $('acts').hidden = true; app.textContent = ''; app.appendChild(el('div', { class: 'full' }, msg)); }

function toast(msg, bad) {
  const t = el('div', { class: 'toast' + (bad ? ' bad' : '') }, msg);
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 2800);
}

function dialog(build) {
  return new Promise(resolve => {
    const ov = el('div', { class: 'ov' }), box = el('div', { class: 'dlg', role: 'dialog' });
    ov.appendChild(box);
    const close = v => { ov.remove(); resolve(v); };
    ov.addEventListener('click', e => { if (e.target === ov) close(false); });
    build(box, close);
    document.body.appendChild(ov);
  });
}
function confirmBox(msg, okText, cancelText) {
  return dialog((box, close) => {
    box.appendChild(el('p', null, msg));
    const row = el('div', { class: 'row' });
    row.appendChild(el('button', { type: 'button', onclick: () => close(false) }, cancelText || '先不要'));
    row.appendChild(el('button', { type: 'button', class: 'main', onclick: () => close(true) }, okText || '確定'));
    box.appendChild(row);
  });
}

async function fetchJSON(url, opts, ms) {
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), ms || 15000);
  try {
    const res = await fetch(url, Object.assign({ cache: 'no-store', signal: ctl.signal }, opts || {}));
    return await res.json();
  } finally { clearTimeout(timer); }
}

// ---------- 資料來源：正式後端或本機示範 ----------
function remoteApi(h) {
  // 動作名放網址、其餘放 body，一律 POST、不帶自訂標頭（免預檢），hash 不出現在網址。狀態碼不看，一律讀 body 的 ok 與 error。
  const post = (action, body, ms) => fetchJSON(GW + '?action=' + action, { method: 'POST', body: JSON.stringify(Object.assign({ h }, body)) }, ms);
  return {
    demo: false,
    view: rev => post('layoutView', rev ? { rev: Number(rev) } : {}, 15000),
    revs: () => post('layoutView', { revs: true }, 15000),
    save: body => post('layoutSave', body, 20000)
  };
}

function isLocalHost(host) { return host === 'localhost' || host === '127.0.0.1' || host === '[::1]'; }

async function demoApi() {
  const src = qs.get('src');
  let scene = DEMO_SCENE, srcUrl = null;
  if (src) {
    const u = new URL(src, location.href);
    if (!(u.origin === location.origin || isLocalHost(u.hostname))) throw new Error('src_not_allowed');
    srcUrl = u.href;
    const j = await fetchJSON(u.href, null, 15000);
    scene = j && j.scene ? j.scene : j;
  }
  const key = 'layout-demo:' + (srcUrl || 'builtin');
  const load = () => { try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch (e) { return null; } };
  let db = load();
  if (!db || !Array.isArray(db.revs) || !db.revs.length) {
    db = { revs: [{ rev: 1, savedAt: new Date().toISOString(), note: '初始配置', pots: scene.pots || [] }] };
    try { localStorage.setItem(key, JSON.stringify(db)); } catch (e) { /* 無痕模式存不了就只留在記憶體 */ }
  }
  const latest = () => db.revs[db.revs.length - 1];
  const pack = r => ({ ok: true, name: scene.name || '示範', rev: r.rev, updatedAt: r.savedAt, scene: Object.assign({}, scene, { pots: r.pots }) });
  return {
    demo: true, srcUrl,
    view: async rev => {
      const r = rev ? db.revs.find(x => String(x.rev) === String(rev)) : latest();
      return r ? pack(r) : { ok: false, error: 'not_found' };
    },
    revs: async () => ({ ok: true, revs: db.revs.slice().reverse().slice(0, 30).map(r => ({ rev: r.rev, savedAt: r.savedAt, note: r.note })) }),
    save: async body => {
      const cur = latest();
      if (!body.force && Number(body.baseRev) !== cur.rev) return { ok: false, error: 'conflict', rev: cur.rev };
      const r = { rev: cur.rev + 1, savedAt: new Date().toISOString(), note: body.note || '', pots: body.pots };
      db.revs.push(r);
      try { localStorage.setItem(key, JSON.stringify(db)); } catch (e) { return { ok: false, error: 'storage' }; }
      return { ok: true, rev: r.rev, updatedAt: r.savedAt };
    }
  };
}

// ---------- 狀態 ----------
const S = {
  api: null, scene: null, pots: [], openPots: [], savedKey: '', baseRev: 0, savedPots: [],
  sel: null, viewA: null, viewB: null, dual: false, snap: true, underlay: true, showDims: !touchUI(),
  meas: [], vb: null, saving: false, three: null
};
window.__layout = S;

function typeOf(id) { return G.potType(S.scene, id); }
function isDirty() { return G.potsKey(S.pots) !== S.savedKey; }

function setStatus() {
  const st = $('status'), d = isDirty();
  st.className = 'st' + (d ? ' dirty' : '');
  st.textContent = (S.baseRev ? '第 ' + S.baseRev + ' 版' : '') + (d ? '｜有未存的變更' : '｜已存') + (S.api && S.api.demo ? '｜示範模式' : '');
  $('btnSave').disabled = S.saving;
}

window.addEventListener('beforeunload', e => { if (S.scene && isDirty()) { e.preventDefault(); e.returnValue = ''; } });

// ---------- 版面 ----------
let readout, planSvg, gUnder, gStatic, gAnno, gDyn, selBox, chkBox, cvWrap, canvas, labA, labB, vbtns, selB, dualChk;

function buildLayout() {
  app.textContent = '';
  const wrap = el('main', { class: 'wrap' });
  const plan = el('section', { class: 'plan box' });
  planSvg = sv('svg', { role: 'img', 'aria-label': '俯視平面圖' });
  gUnder = sv('g'); gStatic = sv('g'); gAnno = sv('g', { 'pointer-events': 'none' }); gDyn = sv('g');
  planSvg.append(gUnder, gStatic, gAnno, gDyn);
  plan.appendChild(planSvg);
  readout = el('div', { class: 'readout', 'aria-live': 'polite' });
  plan.appendChild(readout);
  const tools = el('div', { class: 'tools' });
  tools.appendChild(el('button', { type: 'button', onclick: () => zoomBy(1 / 1.4) }, '放大'));
  tools.appendChild(el('button', { type: 'button', onclick: () => zoomBy(1.4) }, '縮小'));
  tools.appendChild(el('button', { type: 'button', onclick: () => { fitPlan(); drawPlan(); } }, '全圖'));
  const snapL = el('label'), snapC = el('input', { type: 'checkbox' });
  snapC.checked = S.snap;
  snapC.addEventListener('change', () => { S.snap = snapC.checked; });
  snapL.append(snapC, document.createTextNode('拖曳吸附 5 公分'));
  tools.appendChild(snapL);
  if (S.scene.underlay && S.scene.underlay.src) {
    const ul = el('label'), uc = el('input', { type: 'checkbox' });
    uc.checked = S.underlay;
    uc.addEventListener('change', () => { S.underlay = uc.checked; drawUnderlay(); });
    ul.append(uc, document.createTextNode('底圖'));
    tools.appendChild(ul);
  }
  const dimL = el('label'), dimC = el('input', { type: 'checkbox' });
  dimC.checked = S.showDims;
  dimC.addEventListener('change', () => { S.showDims = dimC.checked; drawAnno(); });
  dimL.append(dimC, document.createTextNode('顯示尺寸'));
  tools.appendChild(dimL);
  tools.appendChild(el('span', { class: 'hint' }, '單位公分｜兩指或滾輪縮放'));
  plan.appendChild(tools);

  const view = el('section', { class: 'view box' });
  vbtns = el('div', { class: 'vbtns' });
  view.appendChild(vbtns);
  const dr = el('div', { class: 'dualrow' });
  dualChk = el('input', { type: 'checkbox', id: 'dualChk' });
  dualChk.addEventListener('change', () => { S.dual = dualChk.checked; selB.disabled = !S.dual; sizeCanvas(); request3D(); });
  const dl = el('label', { for: 'dualChk' }, '同時看第二個視角');
  selB = el('select');
  selB.disabled = true;
  (S.scene.views || []).forEach(v => selB.appendChild(el('option', { value: v.id }, v.name)));
  selB.addEventListener('change', () => { S.viewB = selB.value; request3D(); drawPlan(); });
  dr.append(dualChk, dl, selB);
  view.appendChild(dr);
  cvWrap = el('div', { class: 'cvwrap' });
  canvas = el('canvas');
  labA = el('div', { class: 'cvlab' }); labB = el('div', { class: 'cvlab' });
  cvWrap.append(canvas, labA, labB);
  view.appendChild(cvWrap);

  selBox = el('section', { class: 'sel box panel' });
  chkBox = el('section', { class: 'chk box panel' });
  wrap.append(plan, view, selBox, chkBox, el('div', { class: 'ft' }, '植間設計 盆位調整 ' + VER));
  app.appendChild(wrap);
  drawViewButtons();
  bindPlanInput();
}

function drawViewButtons() {
  vbtns.textContent = '';
  (S.scene.views || []).forEach(v => {
    const b = el('button', { type: 'button', class: v.id === S.viewA ? 'on' : '' }, v.name);
    b.addEventListener('click', () => { S.viewA = v.id; drawViewButtons(); request3D(); drawPlan(); });
    vbtns.appendChild(b);
  });
  if (selB) selB.value = S.viewB || '';
}

// ---------- 平面圖 ----------
let planH = 0;
function svgPxPerUnit() { return planSvg.clientWidth / S.vb.w; }
function px(n) { return n / svgPxPerUnit(); }

function fitPlan() {
  const b = G.sceneBounds(S.scene), pad = Math.max(30, (b.maxX - b.minX) * 0.04);
  const w = planSvg.clientWidth || 600;
  if (!planH) planH = Math.round(Math.max(180, Math.min(window.innerWidth < 900 ? 420 : 560, w * (b.maxY - b.minY + pad * 2) / (b.maxX - b.minX + pad * 2))));
  // 橫拿手機時畫面矮，俯視圖加距離列要在一個畫面內看得到。
  const h = touchUI() ? Math.min(planH, Math.max(180, window.innerHeight - 170)) : planH;
  planSvg.style.height = h + 'px';
  let vw = b.maxX - b.minX + pad * 2, vh = b.maxY - b.minY + pad * 2;
  const ar = w / h;
  if (vw / vh > ar) vh = vw / ar; else vw = vh * ar;
  S.vb = { x: (b.minX + b.maxX) / 2 - vw / 2, y: -(b.minY + b.maxY) / 2 - vh / 2, w: vw, h: vh };
  applyVB();
}
function applyVB() { planSvg.setAttribute('viewBox', [S.vb.x, S.vb.y, S.vb.w, S.vb.h].join(' ')); }

function zoomAt(f, cx, cy) {
  const v = S.vb, nw = Math.max(40, Math.min(20000, v.w * f)), k = nw / v.w;
  S.vb = { x: cx - (cx - v.x) * k, y: cy - (cy - v.y) * k, w: nw, h: v.h * k };
  applyVB();
  drawPlan();
}
function zoomBy(f) { zoomAt(f, S.vb.x + S.vb.w / 2, S.vb.y + S.vb.h / 2); }

function toSvg(clientX, clientY) {
  const pt = planSvg.createSVGPoint();
  pt.x = clientX; pt.y = clientY;
  const p = pt.matrixTransform(planSvg.getScreenCTM().inverse());
  return [p.x, p.y];
}

function poly2pts(poly) { return poly.map(p => p[0] + ',' + (-p[1])).join(' '); }

function safeImageUrl(src) {
  try {
    const base = S.api && S.api.srcUrl ? S.api.srcUrl : location.href;
    const u = new URL(src, base);
    return (u.protocol === 'https:' || u.protocol === 'http:') ? u.href : null;
  } catch (e) { return null; }
}

function drawUnderlay() {
  gUnder.textContent = '';
  const u = S.scene.underlay;
  if (!u || !u.src || !S.underlay) return;
  const href = safeImageUrl(u.src);
  if (!href) return;
  const img = sv('image', { x: u.x0, y: -u.y1, width: u.x1 - u.x0, height: u.y1 - u.y0, preserveAspectRatio: 'none', opacity: u.opacity == null ? 0.5 : u.opacity });
  img.setAttribute('href', href);
  gUnder.appendChild(img);
}

function drawStatic() {
  const sc = S.scene, g = gStatic, lw = px(1);
  g.textContent = '';
  (sc.surfaces || []).forEach(f => g.appendChild(sv('polygon', { points: poly2pts(f.poly), fill: '#EFE8DA', stroke: 'none' })));
  if (sc.floor) g.appendChild(sv('polygon', { points: poly2pts(sc.floor), fill: '#E4DED2', 'fill-opacity': S.underlay && sc.underlay ? 0.55 : 1, stroke: '#8E877A', 'stroke-width': lw }));
  (sc.zones || []).forEach(z => {
    g.appendChild(sv('polygon', { points: poly2pts(z.poly), fill: '#C9D3BE', 'fill-opacity': 0.55, stroke: '#9AA58E', 'stroke-width': lw, 'stroke-dasharray': px(4) + ' ' + px(3) }));
    const c = centroid(z.poly);
    g.appendChild(sv('text', { x: c[0], y: -c[1], 'font-size': px(11), 'text-anchor': 'middle', fill: '#5A5750' }, z.name || ''));
  });
  ((sc.rules || {}).keepClear || []).forEach(k => {
    const poly = G.keepClearPoly(sc, k);
    if (!poly) return;
    g.appendChild(sv('polygon', { points: poly2pts(poly), fill: '#B85A3D', 'fill-opacity': 0.08, stroke: '#B85A3D', 'stroke-opacity': 0.6, 'stroke-width': lw, 'stroke-dasharray': px(5) + ' ' + px(3) }));
    const c = centroid(poly);
    g.appendChild(sv('text', { x: c[0], y: -c[1] + px(4), 'font-size': px(11), 'text-anchor': 'middle', fill: '#B85A3D' }, (k.name || '保留通道') + (k.width ? ' ' + k.width : '')));
  });
  (sc.walls || []).forEach(w => {
    const d = G.wallDir(w), t = (w.thick || 20) / 2, nx = -d.uy * t, ny = d.ux * t;
    const ops = (w.openings || []).slice().sort((a, b) => a.from - b.from);
    let s = 0;
    const seg = (s0, s1, fill) => {
      const p0 = G.wallAlongPoint(w, s0), p1 = G.wallAlongPoint(w, s1);
      g.appendChild(sv('polygon', { points: poly2pts([[p0[0] + nx, p0[1] + ny], [p1[0] + nx, p1[1] + ny], [p1[0] - nx, p1[1] - ny], [p0[0] - nx, p0[1] - ny]]), fill, stroke: fill === '#fff' ? '#1B1A17' : 'none', 'stroke-width': lw }));
    };
    ops.forEach(o => {
      if (o.from > s) seg(s, o.from, '#3D3B36');
      seg(o.from, o.to, '#fff');
      const p0 = G.wallAlongPoint(w, o.from), p1 = G.wallAlongPoint(w, o.to);
      g.appendChild(sv('line', { x1: p0[0], y1: -p0[1], x2: p1[0], y2: -p1[1], stroke: o.kind === 'door' ? '#1B1A17' : '#6E8FA3', 'stroke-width': px(o.kind === 'door' ? 1 : 2) }));
      s = Math.max(s, o.to);
    });
    if (s < d.L) seg(s, d.L, '#3D3B36');
  });
  (sc.railings || []).forEach(r => {
    g.appendChild(sv('polygon', { points: poly2pts(G.wallPoly({ a: r.a, b: r.b, thick: Math.max(r.thick || 5, px(3)) })), fill: r.glass ? '#B8D4E0' : '#8A6A52', stroke: r.glass ? '#6E8FA3' : 'none', 'stroke-width': lw }));
  });
  (sc.blocks || []).forEach(b => {
    g.appendChild(sv('polygon', { points: poly2pts(G.rectCorners(b.x, b.y, b.w, b.d, b.rot)), fill: '#CFC7B8', stroke: '#6B675E', 'stroke-width': lw }));
  });
}

function centroid(poly) {
  let x = 0, y = 0;
  poly.forEach(p => { x += p[0]; y += p[1]; });
  return [x / poly.length, y / poly.length];
}

function drawViews(g) {
  (S.scene.views || []).forEach(v => {
    if (v.plan === false) return;
    const on = v.id === S.viewA || (S.dual && v.id === S.viewB);
    const dx = v.target[0] - v.eye[0], dy = v.target[1] - v.eye[1], a = Math.atan2(dy, dx);
    const hf = G.horizontalFov(v.fov || 60, ASPECT) * Math.PI / 360, L = Math.max(120, Math.hypot(dx, dy) * 1.3);
    const p1 = [v.eye[0] + Math.cos(a - hf) * L, v.eye[1] + Math.sin(a - hf) * L], p2 = [v.eye[0] + Math.cos(a + hf) * L, v.eye[1] + Math.sin(a + hf) * L];
    const col = on ? '#1B1A17' : '#8E877A';
    g.appendChild(sv('polygon', { points: poly2pts([v.eye, p1, p2]), fill: col, 'fill-opacity': on ? 0.08 : 0.04, stroke: col, 'stroke-opacity': on ? 0.7 : 0.4, 'stroke-width': px(1) }));
    const ah = [v.eye[0] + Math.cos(a) * px(26), v.eye[1] + Math.sin(a) * px(26)];
    g.appendChild(sv('line', { x1: v.eye[0], y1: -v.eye[1], x2: ah[0], y2: -ah[1], stroke: col, 'stroke-width': px(2) }));
    const hl = [ah[0] - Math.cos(a - 0.5) * px(8), ah[1] - Math.sin(a - 0.5) * px(8)], hr = [ah[0] - Math.cos(a + 0.5) * px(8), ah[1] - Math.sin(a + 0.5) * px(8)];
    g.appendChild(sv('polygon', { points: poly2pts([ah, hl, hr]), fill: col }));
    g.appendChild(sv('circle', { cx: v.eye[0], cy: -v.eye[1], r: px(5), fill: col, stroke: '#fff', 'stroke-width': px(1.5) }));
    g.appendChild(sv('text', { x: v.eye[0] + px(8), y: -v.eye[1] - px(8), 'font-size': px(11), fill: col }, v.name));
  });
}

// 標註層：只畫不接收指標，畫在盆與量測線底下，不影響拖盆、量測、存檔。
function polyBox(poly) {
  const xs = poly.map(p => p[0]), ys = poly.map(p => p[1]);
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
}
function annoText(g, x, y, txt, col, angDeg) {
  const fs = px(10);
  let a = angDeg || 0;
  if (a > 90) a -= 180; else if (a < -90) a += 180;
  g.appendChild(sv('text', { x, y: -y, 'font-size': fs, 'text-anchor': 'middle', 'dominant-baseline': 'middle', fill: col || '#6B675E', transform: 'rotate(' + (-a) + ' ' + x + ' ' + (-y) + ')', 'paint-order': 'stroke', stroke: '#FBF9F4', 'stroke-width': px(2.5) }, txt));
}
function sideLabel(g, a, b, txt, off, col) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L;
  annoText(g, (a[0] + b[0]) / 2 + nx * off, (a[1] + b[1]) / 2 + ny * off, txt, col, Math.atan2(dy, dx) * 180 / Math.PI);
}
function lenText(v, approx) { return (approx ? '約 ' : '') + Math.round(v); }
function drawAnno() {
  const g = gAnno, sc = S.scene;
  if (!g || !sc || !S.vb) return;
  g.textContent = '';
  const meta = sc.meta || {};
  (meta.annotations || []).forEach(an => {
    if (!an || !an.a || !an.b) return;
    if (an.cat === 'note') { annoText(g, an.a[0], an.a[1], an.label || '', '#1B1A17'); return; }
    if (an.cat !== 'dim' || !S.showDims) return;
    const dx = an.b[0] - an.a[0], dy = an.b[1] - an.a[1], L = Math.hypot(dx, dy) || 1, nx = -dy / L * px(5), ny = dx / L * px(5);
    const st = { stroke: '#6B675E', 'stroke-width': px(1) };
    g.appendChild(sv('line', Object.assign({ x1: an.a[0], y1: -an.a[1], x2: an.b[0], y2: -an.b[1] }, st)));
    [an.a, an.b].forEach(p => g.appendChild(sv('line', Object.assign({ x1: p[0] - nx, y1: -(p[1] - ny), x2: p[0] + nx, y2: -(p[1] + ny) }, st))));
    sideLabel(g, an.a, an.b, an.label || lenText(an.real != null ? an.real : L, an.real == null), px(8), '#1B1A17');
  });
  (sc.marks || []).forEach(m => {
    g.appendChild(sv('line', { x1: m.a[0], y1: -m.a[1], x2: m.b[0], y2: -m.b[1], stroke: '#B85A3D', 'stroke-width': px(2), 'stroke-dasharray': px(5) + ' ' + px(3) }));
    sideLabel(g, m.a, m.b, (m.name || '開口') + '（沒對到牆）', px(9), '#B85A3D');
  });
  if (!S.showDims) return;
  (sc.walls || []).forEach(w => {
    const L = w.real && w.real.len != null ? w.real.len : Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
    sideLabel(g, w.a, w.b, lenText(L, w.approx), (w.thick || 20) / 2 + px(8));
  });
  (sc.railings || []).forEach(r => {
    const L = r.real && r.real.len != null ? r.real.len : Math.hypot(r.b[0] - r.a[0], r.b[1] - r.a[1]);
    sideLabel(g, r.a, r.b, lenText(L, r.approx), -((r.thick || 5) / 2 + px(8)));
  });
  const area = (o, poly) => {
    const b = polyBox(poly), w = o.real && o.real.w != null ? o.real.w : b.x1 - b.x0, d = o.real && o.real.d != null ? o.real.d : b.y1 - b.y0;
    annoText(g, (b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, (o.approx ? '約 ' : '') + Math.round(w) + ' x ' + Math.round(d));
  };
  (sc.zones || []).forEach(z => { if (z.poly && z.poly.length >= 3) area(z, z.poly); });
  (sc.surfaces || []).forEach(f => { if ((f.srcId != null || f.approx || f.real) && f.poly && f.poly.length >= 3) area(f, f.poly); });
  (sc.blocks || []).forEach(b => area(b, G.rectCorners(b.x, b.y, b.w, b.d, b.rot)));
}

function drawPlan() {
  if (!S.vb) return;
  if (S.meas.length !== S.pots.length) S.meas = G.measureAll(S.scene, S.pots);
  drawStatic();
  drawAnno();
  drawDyn();
}

function drawDyn() {
  const g = gDyn, sc = S.scene;
  g.textContent = '';
  drawViews(g);
  const warnSet = new Set(S.meas.filter(m => m.warn.length).map(m => m.id));
  S.pots.forEach(p => {
    const pt = typeOf(p.type), r = pt.d / 2, sel = p.id === S.sel, warn = warnSet.has(p.id);
    const grp = sv('g', { 'data-id': p.id, style: 'cursor:grab' });
    if (p.plant && p.plant.w) grp.appendChild(sv('circle', { cx: p.x, cy: -p.y, r: p.plant.w / 2, fill: '#7C9468', 'fill-opacity': 0.12, stroke: '#7C9468', 'stroke-opacity': 0.6, 'stroke-width': px(1), 'stroke-dasharray': px(3) + ' ' + px(2) }));
    grp.appendChild(sv('circle', { cx: p.x, cy: -p.y, r, fill: warn ? '#B85A3D' : '#6B5444', stroke: sel ? '#1B1A17' : '#fff', 'stroke-width': px(sel ? 3 : 1.5) }));
    grp.appendChild(sv('circle', { cx: p.x, cy: -p.y, r: hitR(p), fill: 'transparent', class: 'hit' }));
    if (touchUI()) {
      const rPx = r * svgPxPerUnit(), fsPx = Math.max(11, Math.min(rPx * 1.1, 13)), fs = px(fsPx);
      if (G.labelPlacement(rPx, fsPx, String(p.label).length) === 'in') {
        grp.appendChild(sv('text', { x: p.x, y: -p.y + fs * 0.36, 'font-size': fs, 'text-anchor': 'middle', fill: '#fff', 'font-weight': 600, 'pointer-events': 'none' }, p.label));
      } else {
        grp.appendChild(sv('text', { x: p.x + r + px(3), y: -p.y - r - px(1), 'font-size': fs, 'text-anchor': 'start', fill: '#1B1A17', 'font-weight': 600, 'paint-order': 'stroke', stroke: '#fff', 'stroke-width': px(3), 'pointer-events': 'none' }, p.label));
      }
    } else {
      const fs = Math.min(r * 1.1, px(13));
      grp.appendChild(sv('text', { x: p.x, y: -p.y + fs * 0.36, 'font-size': fs, 'text-anchor': 'middle', fill: '#fff', 'font-weight': 600, 'pointer-events': 'none' }, p.label));
    }
    g.appendChild(grp);
  });
  const i = S.pots.findIndex(p => p.id === S.sel);
  if (i >= 0 && S.meas[i]) {
    const m = S.meas[i], p = S.pots[i], c = [p.x, p.y];
    const line = (from, to, txt, bad) => {
      const col = bad ? '#B85A3D' : '#1B1A17';
      g.appendChild(sv('line', { x1: from[0], y1: -from[1], x2: to[0], y2: -to[1], stroke: col, 'stroke-width': px(1.5), 'stroke-dasharray': px(4) + ' ' + px(2) }));
      // 手機上數字改寫在俯視圖下方的距離列，圖上只畫線，免得蓋到盆編號。
      if (touchUI()) return;
      const mx = (from[0] + to[0]) / 2, my = (from[1] + to[1]) / 2;
      const t = sv('text', { x: mx + px(4), y: -my - px(3), 'font-size': px(12), fill: col, 'font-weight': 600, 'paint-order': 'stroke', stroke: '#fff', 'stroke-width': px(3) }, txt);
      g.appendChild(t);
    };
    const edge = q => { const d = Math.hypot(q[0] - c[0], q[1] - c[1]) || 1; return [c[0] + (q[0] - c[0]) / d * m.r, c[1] + (q[1] - c[1]) / d * m.r]; };
    if (m.wall) line(edge(m.wall.q), m.wall.q, fmtGap(m.wall.gap), m.wall.bad);
    if (m.railing) line(edge(m.railing.q), m.railing.q, fmtGap(m.railing.gap), m.railing.bad);
    if (m.pot) line(m.pot.from, m.pot.q, fmtGap(m.pot.gap), m.pot.bad);
  }
}

// 手機上可按範圍至少 44px 寬（半徑 22px），桌機維持 36px。
function hitR(p) { return Math.max(typeOf(p.type).d / 2, px(touchUI() ? 22 : 18)); }

function drawReadout() {
  if (!readout) return;
  readout.textContent = '';
  const i = S.pots.findIndex(p => p.id === S.sel), m = S.meas[i];
  if (i < 0 || !m) { readout.appendChild(el('span', { class: 'muted' }, '點盆可拖曳，這裡會顯示距離')); return; }
  const items = [];
  if (m.wall) items.push(['離牆', m.wall.gap, m.wall.bad]);
  if (m.railing) items.push(['離欄杆', m.railing.gap, m.railing.bad]);
  if (m.pot) items.push(['離 ' + m.pot.label + ' 號', m.pot.gap, m.pot.bad]);
  if (m.block && m.block.bad) items.push(['離' + (m.block.name || '物件'), m.block.gap, true]);
  m.zones.filter(z => z.bad).forEach(z => items.push([z.gap < 0 ? '壓進' + z.name : '離' + z.name, z.gap, true]));
  if (m.floorBad) items.push(['超出地板', -m.inFloor, true]);
  readout.appendChild(el('b', null, S.pots[i].label + ' 號'));
  items.forEach(([name, gap, bad]) => {
    const it = el('span', { class: 'ri' + (bad ? ' warn' : '') }, name + ' ');
    it.appendChild(el('b', null, fmtGap(gap)));
    readout.appendChild(it);
  });
}

// 拖曳、平移、縮放
function bindPlanInput() {
  const ptrs = new Map();
  let drag = null, pan = null, pinch = null;
  let blocked = false;
  const DRAG_PX = 4;
  planSvg.addEventListener('pointerdown', e => {
    ptrs.set(e.pointerId, [e.clientX, e.clientY]);
    try { planSvg.setPointerCapture(e.pointerId); } catch (err) { /* 合成事件沒有真的指標 */ }
    if (ptrs.size >= 2) {
      // 第二指落下：取消拖盆並放回起點，改成縮放；手指全放開前不再拖盆或平移。
      if (drag && drag.active) {
        const p = S.pots.find(q => q.id === drag.id);
        if (p) { p.x = drag.x0; p.y = drag.y0; update(true); }
      }
      drag = null; pan = null; blocked = true;
      const [a, b] = [...ptrs.values()];
      pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), vb: Object.assign({}, S.vb), mid: toSvg((a[0] + b[0]) / 2, (a[1] + b[1]) / 2) };
      return;
    }
    if (blocked) return;
    let id = null;
    if (touchUI() || e.pointerType === 'touch') {
      const sp = toSvg(e.clientX, e.clientY);
      id = G.pickPot(S.pots, [sp[0], -sp[1]], hitR);
    } else {
      const hitG = e.target.closest && e.target.closest('g[data-id]');
      if (hitG) id = hitG.getAttribute('data-id');
    }
    if (id) {
      const p = S.pots.find(q => q.id === id);
      S.sel = id;
      drag = { id, sx: e.clientX, sy: e.clientY, x0: p.x, y0: p.y, active: false };
      update(false);
      e.preventDefault();
    } else {
      pan = { x: e.clientX, y: e.clientY, vb: Object.assign({}, S.vb), moved: false };
    }
  });
  planSvg.addEventListener('pointermove', e => {
    if (!ptrs.has(e.pointerId)) return;
    ptrs.set(e.pointerId, [e.clientX, e.clientY]);
    if (pinch && ptrs.size >= 2) {
      const [a, b] = [...ptrs.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (d < 10) return;
      const k = pinch.d / d, v = pinch.vb, nw = Math.max(40, Math.min(20000, v.w * k)), kk = nw / v.w;
      S.vb = { x: pinch.mid[0] - (pinch.mid[0] - v.x) * kk, y: pinch.mid[1] - (pinch.mid[1] - v.y) * kk, w: nw, h: v.h * kk };
      const midNow = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      applyVB();
      const m2 = toSvg(midNow[0], midNow[1]);
      S.vb.x += pinch.mid[0] - m2[0]; S.vb.y += pinch.mid[1] - m2[1];
      applyVB();
      schedule(() => drawPlan());
      return;
    }
    if (blocked) return;
    if (drag) {
      if (!drag.active && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < DRAG_PX) return;
      drag.active = true;
      // 以拖曳起點的盆位為基準，只把移動量吸附，不把盆拉到固定格點。
      const s0 = toSvg(drag.sx, drag.sy), s1 = toSvg(e.clientX, e.clientY), step = S.snap ? 5 : 0;
      const p = S.pots.find(q => q.id === drag.id);
      const nx = G.roundHalf(drag.x0 + G.snapTo(s1[0] - s0[0], step)), ny = G.roundHalf(drag.y0 + G.snapTo(s0[1] - s1[1], step));
      if (p && (nx !== p.x || ny !== p.y)) { p.x = nx; p.y = ny; schedule(() => update(true)); }
    } else if (pan) {
      const k = S.vb.w / planSvg.clientWidth, ddx = e.clientX - pan.x, ddy = e.clientY - pan.y;
      if (Math.abs(ddx) + Math.abs(ddy) > 3) pan.moved = true;
      S.vb = Object.assign({}, pan.vb, { x: pan.vb.x - ddx * k, y: pan.vb.y - ddy * k });
      applyVB();
    }
  });
  const end = e => {
    ptrs.delete(e.pointerId);
    if (ptrs.size < 2) pinch = null;
    if (!blocked && pan && !pan.moved && e.type === 'pointerup' && ptrs.size === 0) { S.sel = null; update(false); }
    if (ptrs.size === 0) { drag = null; pan = null; blocked = false; }
  };
  planSvg.addEventListener('pointerup', end);
  planSvg.addEventListener('pointercancel', end);
  planSvg.addEventListener('wheel', e => {
    e.preventDefault();
    const p = toSvg(e.clientX, e.clientY);
    zoomAt(Math.exp(e.deltaY * 0.0015), p[0], p[1]);
  }, { passive: false });
  document.addEventListener('keydown', e => {
    if (!S.sel || !S.scene) return;
    const tag = (document.activeElement && document.activeElement.tagName) || '';
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || document.querySelector('.ov')) return;
    const st = e.shiftKey ? 10 : 1, mv = { ArrowLeft: [-st, 0], ArrowRight: [st, 0], ArrowUp: [0, st], ArrowDown: [0, -st] }[e.key];
    if (!mv) return;
    e.preventDefault();
    nudge(mv[0], mv[1]);
  });
}

let rafPending = null;
function schedule(fn) {
  if (rafPending) { rafPending.fn = fn; return; }
  rafPending = { fn };
  requestAnimationFrame(() => { const f = rafPending.fn; rafPending = null; f(); });
}

function nudge(dx, dy) {
  const p = S.pots.find(q => q.id === S.sel);
  if (!p) return;
  p.x = G.roundHalf(p.x + dx); p.y = G.roundHalf(p.y + dy);
  update(true);
}

// ---------- 被選的盆與檢查 ----------
function drawSel() {
  selBox.textContent = '';
  const i = S.pots.findIndex(p => p.id === S.sel);
  if (i < 0) {
    selBox.appendChild(el('h2', null, '選一個盆'));
    selBox.appendChild(el('div', { class: 'muted' }, '點平面圖上的盆就能拖曳；選了之後可以用方向鍵或下面的按鈕一次移 1 公分（按住 Shift 一次 10 公分）。'));
    return;
  }
  const p = S.pots[i], m = S.meas[i], pt = typeOf(p.type);
  const head = el('div', { class: 'selhead' });
  head.appendChild(el('b', null, p.label + ' 號' + (p.plant && p.plant.name ? '｜' + p.plant.name : '')));
  head.appendChild(el('span', { class: 'muted' }, pt.name + '（口徑 ' + pt.d + '、高 ' + pt.h + '）' + (p.plant && p.plant.h ? '｜植栽離地約 ' + p.plant.h : '')));
  selBox.appendChild(head);
  const body = el('div', { class: 'selbody' }), left = el('div');
  const coord = el('div', { class: 'coord' });
  ['x', 'y'].forEach(k => {
    const lab = el('label'), inp = el('input', { type: 'number', step: '0.5', inputmode: 'decimal', 'aria-label': k + ' 座標' });
    inp.value = fmt(p[k]);
    inp.addEventListener('change', () => {
      const v = Number(inp.value);
      if (!isFinite(v) || inp.value === '') { inp.value = fmt(p[k]); return; }
      p[k] = G.roundHalf(v);
      update(true);
    });
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') inp.blur(); });
    lab.append(document.createTextNode(k + ' '), inp);
    coord.appendChild(lab);
  });
  coord.appendChild(el('span', { class: 'muted' }, '公分'));
  left.appendChild(coord);
  const pad = el('div', { class: 'pad' });
  [['u', '上 1', 0, 1], ['l', '左 1', -1, 0], ['d', '下 1', 0, -1], ['r', '右 1', 1, 0]].forEach(b => {
    pad.appendChild(el('button', { type: 'button', class: b[0], 'aria-label': '往' + b[1][0] + '移 1 公分', onclick: () => nudge(b[2], b[3]) }, b[1]));
  });
  left.appendChild(pad);
  body.appendChild(left);
  const tb = el('table', { class: 'm' });
  const row = (name, val, bad) => {
    const tr = el('tr', { class: bad ? 'warn' : '' });
    tr.append(el('td', null, name), el('td', { class: 'n' }, val), el('td', null, bad ? '不足' : ''));
    tb.appendChild(tr);
  };
  if (m.wall) row('離牆' + (m.wall.name ? '（' + m.wall.name + '）' : ''), fmtGap(m.wall.gap), m.wall.bad);
  if (m.railing) row('離欄杆', fmtGap(m.railing.gap), m.railing.bad);
  if (m.pot) row('離最近的盆（' + m.pot.label + ' 號）', fmtGap(m.pot.gap), m.pot.bad);
  if (m.block) row('離' + (m.block.name || '物件'), fmtGap(m.block.gap), m.block.bad);
  m.zones.forEach(z => row(z.gap < 0 ? '壓進' + z.name : '離' + z.name, fmtGap(z.gap), z.bad));
  if (m.floorBad) row('超出地板', fmtGap(-m.inFloor), true);
  body.appendChild(tb);
  selBox.appendChild(body);
  selBox.appendChild(el('div', { class: 'muted', style: 'margin-top:6px;font-size:12px' }, '距離都是盆緣到牆面、欄杆內面或另一盆盆緣的淨距，單位公分。'));
}

function drawChecks() {
  chkBox.textContent = '';
  chkBox.appendChild(el('h2', null, '全部檢查'));
  const bad = S.meas.map((m, i) => ({ m, p: S.pots[i] })).filter(x => x.m.warn.length);
  if (!bad.length) { chkBox.appendChild(el('div', { class: 'muted' }, '每一盆都在地板內、沒有重疊，也沒有佔到走道。')); return; }
  const ul = el('ul');
  bad.forEach(x => {
    const li = el('li', { class: 'warn' }, x.p.label + ' 號：' + x.m.warn.map(w => w.text).join('、'));
    li.addEventListener('click', () => { S.sel = x.p.id; update(false); });
    ul.appendChild(li);
  });
  chkBox.appendChild(ul);
}

// ---------- 3D ----------
let cssW3 = 0;
function sizeCanvas() {
  if (!S.three) return;
  const w = Math.floor(cvWrap.clientWidth);
  if (!w) return;
  cssW3 = w;
  const h1 = Math.round(w / ASPECT), n = S.dual ? 2 : 1;
  S.three.setSize(w, h1 * n);
  labA.style.top = '8px';
  labB.style.top = (h1 + 8) + 'px';
  labB.style.display = S.dual ? '' : 'none';
}
function viewById(id) { return (S.scene.views || []).find(v => v.id === id) || null; }
function request3D() { schedule3D(); }
let r3 = false;
function schedule3D() {
  if (r3) return;
  r3 = true;
  requestAnimationFrame(() => { r3 = false; render3D(); });
}
function render3D() {
  if (!S.three || !cssW3) return;
  const warnSet = new Set(S.meas.filter(m => m.warn.length).map(m => m.id));
  S.three.setPots(S.pots, S.sel, warnSet);
  const h1 = Math.round(cssW3 / ASPECT), parts = [];
  const a = viewById(S.viewA), b = viewById(S.viewB);
  if (a) parts.push({ view: a, x: 0, y: 0, w: cssW3, h: h1 });
  if (S.dual && b) parts.push({ view: b, x: 0, y: h1, w: cssW3, h: h1 });
  labA.textContent = a ? a.name : '';
  labB.textContent = b ? b.name : '';
  if (parts.length) S.three.render(parts);
}

async function init3D() {
  try {
    const mod = await import('./view3d.js?v=1');
    S.three = mod.create3D(canvas);
    S.three.setScene(S.scene, typeOf);
    sizeCanvas();
    let lastW = cvWrap.clientWidth;
    new ResizeObserver(() => {
      if (Math.abs(cvWrap.clientWidth - lastW) < 2) return;
      lastW = cvWrap.clientWidth;
      sizeCanvas(); render3D();
    }).observe(cvWrap);
    render3D();
  } catch (e) {
    cvWrap.textContent = '';
    cvWrap.appendChild(el('div', { class: 'cvmsg' }, '3D 預覽載不出來（可能是網路或瀏覽器不支援），平面圖照常可以用。'));
  }
}

// ---------- 主流程 ----------
function update(changed) {
  S.meas = G.measureAll(S.scene, S.pots);
  drawDyn();
  drawReadout();
  drawSel();
  drawChecks();
  setStatus();
  schedule3D();
}

function applyLoaded(r) {
  S.scene = r.scene || {};
  S.scene.name = S.scene.name || r.name;
  S.pots = (S.scene.pots || []).map(G.cleanPot);
  S.openPots = S.pots.map(p => Object.assign({}, p));
  S.savedPots = S.pots.map(p => Object.assign({}, p));
  S.savedKey = G.potsKey(S.pots);
  S.baseRev = Number(r.rev) || 0;
  const views = S.scene.views || [];
  const want = qs.get('view');
  S.viewA = (views.find(v => v.id === want) || views[0] || {}).id || null;
  S.viewB = (views.find(v => v.id !== S.viewA) || {}).id || S.viewA;
  if (qs.get('dual') === '1') S.dual = true;
  const wantSel = qs.get('sel');
  if (wantSel && S.pots.some(p => p.id === wantSel)) S.sel = wantSel;
}

async function doSave(force) {
  if (S.saving) return;
  S.saving = true; setStatus();
  const pots = S.pots.map(G.cleanPot);
  const note = G.diffNote(S.savedPots, pots).slice(0, 200);
  let r = null;
  try {
    r = await S.api.save({ pots, baseRev: S.baseRev, note, force: force ? true : undefined });
  } catch (e) { r = null; }
  S.saving = false;
  if (r && r.ok === true && r.rev != null) {
    S.baseRev = Number(r.rev);
    S.savedPots = pots;
    S.savedKey = G.potsKey(pots);
    setStatus();
    toast(r.unchanged ? '沒有變更，仍是第 ' + r.rev + ' 版' : '已存第 ' + r.rev + ' 版');
    return;
  }
  setStatus();
  if (r && r.error === 'conflict' && !force) {
    // 可能是上一次逾時其實已經存進去：伺服器最新版跟手上要存的一樣，就當作已存。
    let latest = null;
    try { latest = await S.api.view(); } catch (e) { latest = null; }
    if (latest && latest.ok === true && latest.scene && latest.rev != null && G.potsKey(latest.scene.pots || []) === G.potsKey(pots)) {
      S.baseRev = Number(latest.rev);
      S.savedPots = pots;
      S.savedKey = G.potsKey(pots);
      setStatus();
      toast('已存第 ' + latest.rev + ' 版');
      return;
    }
  }
  if (r && r.error === 'conflict') {
    const ok = await confirmBox('你打開之後，已經有人存了第 ' + (r.rev || '新') + ' 版。要用你現在的位置蓋過去嗎？', '用我的位置覆蓋', '先不要');
    if (ok) return doSave(true);
    toast('沒有存，你的變更還在畫面上');
    return;
  }
  if (r && r.error === 'rate_limited') { toast('操作太頻繁，請稍等一下再存', true); return; }
  if (r && r.error === 'bad_pots' && r.detail) { toast('存檔失敗：' + String(r.detail), true); return; }
  toast('存檔失敗，請再試一次', true);
}

async function showVersions() {
  let r = null;
  try { r = await S.api.revs(); } catch (e) { r = null; }
  if (!r || r.ok !== true || !Array.isArray(r.revs)) { toast('版本清單讀不到，請再試一次', true); return; }
  await dialog((box, close) => {
    box.appendChild(el('p', null, '載入舊版後畫面會換成那一版的位置，按存檔才會真的還原。'));
    const ul = el('ul'), wrapV = el('div', { class: 'vers' });
    r.revs.forEach(v => {
      const li = el('li');
      const when = v.savedAt ? new Date(v.savedAt) : null;
      const ts = when && !isNaN(when) ? (when.getMonth() + 1) + '/' + when.getDate() + ' ' + String(when.getHours()).padStart(2, '0') + ':' + String(when.getMinutes()).padStart(2, '0') : '';
      li.appendChild(el('span', null, '第 ' + v.rev + ' 版　' + ts + (v.note ? '　' + v.note : '')));
      li.appendChild(el('button', { type: 'button', onclick: async () => { close(true); await loadRev(v.rev); } }, '載入'));
      ul.appendChild(li);
    });
    if (!r.revs.length) ul.appendChild(el('li', null, '還沒有存過的版本'));
    wrapV.appendChild(ul);
    box.appendChild(wrapV);
    const row = el('div', { class: 'row' });
    row.appendChild(el('button', { type: 'button', onclick: () => close(false) }, '關閉'));
    box.appendChild(row);
  });
}

async function loadRev(rev) {
  if (isDirty()) {
    const ok = await confirmBox('畫面上有還沒存檔的移動，載入第 ' + rev + ' 版會蓋掉這些移動。要載入嗎？', '載入第 ' + rev + ' 版', '先不要');
    if (!ok) return;
  }
  let r = null;
  try { r = await S.api.view(rev); } catch (e) { r = null; }
  if (!r || r.ok !== true || !r.scene) { toast('第 ' + rev + ' 版讀不到，請再試一次', true); return; }
  S.pots = (r.scene.pots || []).map(G.cleanPot);
  if (!S.pots.some(p => p.id === S.sel)) S.sel = null;
  update(true);
  toast('已載入第 ' + rev + ' 版，按存檔就會還原成這版');
}

async function main() {
  const demo = qs.get('demo') === '1', h = String(qs.get('h') || '').trim();
  if (demo) {
    try { S.api = await demoApi(); } catch (e) { full('示範資料讀不到，請確認 src 網址'); return; }
  } else {
    if (!G.validHash(h)) { full('連結無效，請確認連結是否完整'); return; }
    S.api = remoteApi(h);
  }
  let r = null;
  try { r = await S.api.view(); } catch (e) { r = null; }
  if (!r) { full('載入失敗，請重新整理再試一次'); return; }
  if (r.ok !== true || !r.scene) { full(r.error === 'not_found' || r.error === 'token_invalid' ? '找不到這個配置，請確認連結是否正確' : '載入失敗，請重新整理再試一次'); return; }
  try {
    applyLoaded(r);
    $('title').textContent = (S.scene.name || '盆位調整');
    document.title = (S.scene.name || '盆位調整') + ' ｜ 植間設計';
    buildLayout();
    $('acts').hidden = false;
    fitPlan();
    drawUnderlay();
    drawPlan();
    update(false);
  } catch (e) {
    S.scene = null;
    ['btnSave', 'btnVers', 'btnReset'].forEach(id => { $(id).disabled = true; });
    full('場景資料不完整，請回報');
    return;
  }
  $('btnSave').addEventListener('click', () => doSave(false));
  $('btnVers').addEventListener('click', showVersions);
  $('btnReset').addEventListener('click', async () => {
    if (G.potsKey(S.pots) === G.potsKey(S.openPots)) { toast('已經是開啟時的位置'); return; }
    const ok = await confirmBox('把所有盆放回這次打開頁面時的位置？（還沒存檔的移動會不見）', '放回去', '先不要');
    if (!ok) return;
    S.pots = S.openPots.map(p => Object.assign({}, p));
    update(true);
  });
  dualChk.checked = S.dual; selB.disabled = !S.dual;
  init3D();
}

main();
