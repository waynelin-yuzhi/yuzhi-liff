// 佈置白板：正面圖上拖木板與植物、增刪、改大小、圈起來寫字。資料與盆位調整頁同一套（盆資料清單），開法 stage.html#h=通行碼；沒帶通行碼＝示範模式（只存在這台裝置）
const GW = 'https://ytlakkxrbookftluulbo.supabase.co/functions/v1/api';
const NS = 'http://www.w3.org/2000/svg';
const $ = id => document.getElementById(id);
// 相機要跟出正式圖的模型一致，這裡看到的位置才會等於正式圖的位置（單位公分，原點在地塊左前角）
const CAM = { eye: [150, -560, 140], target: [150, 150, 118], fov: 36.5, w: 1950, h: 2600, ox: 52, oy: 926, vw: 1846, vh: 1092 };
const fy0 = CAM.target[1] - CAM.eye[1], fz0 = CAM.target[2] - CAM.eye[2], fn = Math.hypot(fy0, fz0), FY = fy0 / fn, FZ = fz0 / fn;
const F = (CAM.w / 2) / Math.tan(CAM.fov * Math.PI / 360);
function depth(y, z) { return (y - CAM.eye[1]) * FY + (z - CAM.eye[2]) * FZ; }
function proj(x, y, z) {
  const d = depth(y, z), u = (z - CAM.eye[2]) * FY - (y - CAM.eye[1]) * FZ;
  return [CAM.w / 2 + F * (x - CAM.eye[0]) / d - CAM.ox, CAM.h / 2 - F * u / d - CAM.oy];
}
function floorAt(px, py) {   // 畫面上的點落在地面哪裡；看向地平線以上回 null
  const a = (px + CAM.ox - CAM.w / 2) / F, b = -(py + CAM.oy - CAM.h / 2) / F;
  const dy = FY - b * FZ, dz = FZ + b * FY;
  if (dz >= -0.02) return null;
  const t = -CAM.eye[2] / dz;
  return [CAM.eye[0] + a * t, CAM.eye[1] + dy * t];
}
const D0 = depth(150, 0);
const KINDS = {
  strel: { n: '白花天堂鳥', add: 1 }, palm: { n: '夏威夷椰子', add: 1 }, varmon: { n: '斑葉龜背芋', add: 1 }, monstera: { n: '龜背芋', add: 1 },
  bigmac: { n: '大麥克蔓綠絨', add: 1 }, glori: { n: '錦緞蔓綠絨', add: 1 }, mamei: { n: '白雲蔓綠絨', add: 1 }, dieff: { n: '黛粉葉', add: 1 },
  aglao: { n: '粗肋草', add: 1 }, fern: { n: '蕨類', add: 1 }, aspar: { n: '垂葉武竹', add: 1 },
  bench: { n: '長凳' }, table: { n: '方桌' }, sign: { n: '指路牌' }, basketL: { n: '大籃' }, basketS: { n: '小籃' },
  board: { n: '木板', add: 1 }, mark: { n: '圈註' }
};
const TONES = { light: ['淺木色', '#EFD3A2'], mid: ['中木色', '#C99A66'], dark: ['深木色', '#96694A'], grey: ['淺暖灰', '#CBBCA5'], grey2: ['暖灰', '#B6A68E'] };
const DEMO = [
  { id: 'b1', type: 'board', x: 30, y: 276, note: 'grey', plant: { name: '木板', form: 'N', w: 40, h: 165 } }, { id: 'p1', type: 'strel', x: 148, y: 240 },
  { id: 'p2', type: 'fern', x: 74, y: 188 }, { id: 'n1', type: 'bench', x: 150, y: 183 }
];
const S = { items: [], sel: null, base: 0, saved: '', undo: [], img: {}, meta: {}, vb: [0, 0, CAM.vw, CAM.vh], mark: false, h: '', busy: false };
window.__stage = S;

function el(tag, at, ...kids) {
  const e = document.createElement(tag);
  for (const k in at || {}) { if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), at[k]); else if (at[k] != null) e.setAttribute(k, at[k]); }
  kids.forEach(c => e.append(c)); return e;
}
function sv(tag, at) { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); return e; }
function toast(m, bad) { const t = el('div', { class: 'toast' + (bad ? ' bad' : '') }, m); document.body.append(t); setTimeout(() => t.remove(), 2600); }
const copy = o => JSON.parse(JSON.stringify(o));
const key = () => JSON.stringify(S.items);
const scaleOf = it => (it.plant && it.plant.h > 0 && S.meta[it.type]) ? it.plant.h / S.meta[it.type].cm : 1;
const cur = () => S.items.find(i => i.id === S.sel) || null;
function push() { S.undo.push(key()); if (S.undo.length > 60) S.undo.shift(); }
function newId() { let n = 1; const has = new Set(S.items.map(i => i.id)); while (has.has('i' + n)) n++; return 'i' + n; }
function labels() { const c = {}, out = {}; S.items.forEach(i => { c[i.type] = (c[i.type] || 0) + 1; out[i.id] = KINDS[i.type].n + ' ' + c[i.type]; }); S.items.forEach(i => { if (c[i.type] === 1) out[i.id] = KINDS[i.type].n; }); return out; }

async function call(action, body) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 20000);
  try { return await (await fetch(GW + '?action=' + action, { method: 'POST', cache: 'no-store', signal: ctl.signal, body: JSON.stringify(Object.assign({ h: S.h }, body)) })).json(); }
  finally { clearTimeout(t); }
}

// ---------- 畫面 ----------
let svg, gBg, gIt, gMk, gSel, panel, list, tip, btnMark;
function build() {
  const app = $('app'); app.className = 'lay'; app.textContent = '';
  svg = sv('svg', { role: 'img', 'aria-label': '佈置正面圖' }); gBg = sv('g', {}); gIt = sv('g', {}); gMk = sv('g', {}); gSel = sv('g', { 'pointer-events': 'none' });
  svg.append(gBg, gIt, gMk, gSel);
  tip = el('div', { class: 'tip', hidden: '' });
  const stage = el('div', { class: 'stage' }, svg, tip);
  panel = el('div', { class: 'box' }); list = el('div', { class: 'scroll' });
  btnMark = el('button', { type: 'button', onclick: () => { S.mark = !S.mark; S.sel = null; draw(); } }, '圈起來寫字');
  const add = el('div', { class: 'scroll add' });
  Object.keys(KINDS).filter(k => KINDS[k].add).sort((a, b) => (b === 'board') - (a === 'board')).forEach(k => {
    const pic = k === 'board' ? sv('svg', { viewBox: '0 0 40 50', width: 40, height: 50 }) : el('img', { src: 'stage-img/' + k + '.webp', alt: '' });
    if (k === 'board') pic.append(sv('path', { d: 'M8 48V6H22L32 16V48Z', fill: TONES.light[1], stroke: '#6B5A40' }));
    add.append(el('button', { type: 'button', 'data-add': k, onclick: () => addItem(k) }, pic, KINDS[k].n));
  });
  const tools = el('div', { class: 'row tools' }, btnMark, el('button', { type: 'button', onclick: () => zoom(1.5) }, '放大'), el('button', { type: 'button', onclick: () => zoom(1 / 1.5) }, '縮小'), el('button', { type: 'button', onclick: () => { S.vb = [0, 0, CAM.vw, CAM.vh]; view(); } }, '全圖'));
  app.append(stage, el('div', {}, tools, panel, el('div', { class: 'box' }, el('h2', {}, '新增'), add), el('div', { class: 'box' }, el('h2', {}, '全部物件（點名字可以選到被擋住的）'), list)));
  const wall = proj(150, 386, -3)[1];
  gBg.append(sv('rect', { x: -400, y: -900, width: 2700, height: wall + 900, fill: '#D6D8DB' }), sv('rect', { x: -400, y: wall, width: 2700, height: 1600, fill: '#FFFFFF' }));
  const pt = a => a.map(p => p.map(v => v.toFixed(1)).join(',')).join(' ');
  gBg.append(sv('polygon', { points: pt([proj(0, 0, 0), proj(300, 0, 0), proj(300, 300, 0), proj(0, 300, 0)]), fill: '#FCFCFA', stroke: '#B9B6AE' }));
  for (let g = 30; g < 300; g += 30) for (const [a, b] of [[proj(g, 0, 0), proj(g, 300, 0)], [proj(0, g, 0), proj(300, g, 0)]]) gBg.append(sv('line', { x1: a[0], y1: a[1], x2: b[0], y2: b[1], stroke: '#DEDBD3', 'stroke-width': 1.5 }));
  bind(); view(); draw();
}
function view() { svg.setAttribute('viewBox', S.vb.join(' ')); svg.style.aspectRatio = CAM.vw + '/' + CAM.vh; }
function clampView() { const v = S.vb; v[2] = Math.min(CAM.vw, Math.max(CAM.vw / 5, v[2])); v[3] = v[2] * CAM.vh / CAM.vw; v[0] = Math.min(CAM.vw - v[2], Math.max(0, v[0])); v[1] = Math.min(CAM.vh - v[3], Math.max(0, v[1])); }
function zoom(k, cx, cy) { const v = S.vb; if (cx == null) { cx = v[0] + v[2] / 2; cy = v[1] + v[3] / 2; } const w = Math.min(CAM.vw, Math.max(CAM.vw / 5, v[2] / k)), r = w / v[2]; S.vb = [cx - (cx - v[0]) * r, cy - (cy - v[1]) * r, w, w * CAM.vh / CAM.vw]; clampView(); view(); }

function boxOf(it) {   // 物件在畫面上的外框
  if (it.type === 'mark') return [it.x - it.plant.w / 2, it.y - it.plant.h / 2, it.plant.w, it.plant.h];
  if (it.type === 'board') { const p = boardPts(it), xs = p.map(q => q[0]), ys = p.map(q => q[1]); return [Math.min(...xs), Math.min(...ys), Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)]; }
  const m = S.meta[it.type], k = scaleOf(it) * D0 / depth(it.y, 0), b = proj(it.x, it.y, 0);
  return [b[0] - m.ax * k, b[1] - m.ay * k, m.w * k, m.h * k];
}
function boardPts(it) {
  const w = it.plant.w, h = it.plant.h, l = it.x - w / 2, r = it.x + w / 2, c = Math.min(w * 0.64, h * 0.4), f = it.plant.form, q = (x, z) => proj(x, it.y, z);
  return f === 'R' ? [q(l, 0), q(r, 0), q(r, h - c), q(r - c, h), q(l, h)] : f === 'L' ? [q(l, 0), q(r, 0), q(r, h), q(l + c, h), q(l, h - c)] : [q(l, 0), q(r, 0), q(r, h), q(l, h)];
}
const order = () => S.items.filter(i => i.type !== 'mark').sort((a, b) => b.y - a.y);
function draw() {
  gIt.textContent = ''; gMk.textContent = ''; gSel.textContent = '';
  order().forEach(it => {
    if (it.type === 'board') {
      const t = TONES[it.note] || TONES.light;
      gIt.append(sv('polygon', { points: boardPts(it).map(p => p.join(',')).join(' '), fill: t[1], stroke: '#7A6A52', 'stroke-width': 2 })); return;
    }
    const b = boxOf(it), p = proj(it.x, it.y, 0), r = b[2] * 0.3;
    gIt.append(sv('ellipse', { cx: p[0] + r * 0.4, cy: p[1], rx: r, ry: r * 0.2, fill: 'rgba(60,60,60,.13)' }));
    const im = sv('image', { x: b[0], y: b[1], width: b[2], height: b[3] }); im.setAttribute('href', 'stage-img/' + it.type + '.webp'); gIt.append(im);
  });
  S.items.filter(i => i.type === 'mark').forEach(it => {
    gMk.append(sv('ellipse', { cx: it.x, cy: it.y, rx: it.plant.w / 2, ry: it.plant.h / 2, fill: 'none', stroke: '#D0342C', 'stroke-width': 7 }));
    if (it.plant.name) {
      const fs = 34, w = Array.from(it.plant.name).length * fs + 20, x = Math.min(CAM.vw - w - 4, Math.max(4, it.x - w / 2)), y = it.y - it.plant.h / 2 > 60 ? it.y - it.plant.h / 2 - 54 : it.y + it.plant.h / 2 + 8;
      gMk.append(sv('rect', { x, y, width: w, height: 46, fill: '#D0342C' })); const t = sv('text', { x: x + 10, y: y + 35, fill: '#fff', 'font-size': fs }); t.textContent = it.plant.name; gMk.append(t);
    }
  });
  const c = cur(); if (c) { const b = boxOf(c); gSel.append(sv('rect', { x: b[0] - 5, y: b[1] - 5, width: b[2] + 10, height: b[3] + 10, fill: 'none', stroke: '#1F6FEB', 'stroke-width': 4, 'stroke-dasharray': '14 9' })); }
  btnMark.className = S.mark ? 'on' : ''; tip.hidden = !S.mark; tip.textContent = '在圖上拖出一個圈';
  drawPanel(); drawList(); status();
}
function drawList() {
  list.textContent = ''; const L = labels();
  S.items.forEach(i => list.append(el('button', { type: 'button', class: i.id === S.sel ? 'on' : '', onclick: () => { S.sel = i.id; S.mark = false; draw(); } }, L[i.id])));
}
function edit(fn) { const c = cur(); if (!c) return; push(); fn(c); fit(c); draw(); }
function fit(i) { if (i.type === 'mark') return; i.x = Math.round(Math.min(300, Math.max(0, i.x))); i.y = Math.round(Math.min(298, Math.max(0, i.y))); }
function btn(t, fn, cls) { return el('button', { type: 'button', class: cls || '', onclick: fn }, t); }
function num(v, lo, hi, set) { const i = el('input', { type: 'number', inputmode: 'numeric', value: Math.round(v), min: lo, max: hi }); i.addEventListener('change', () => { const n = Number(i.value); if (!Number.isFinite(n)) return draw(); edit(c => set(c, Math.min(hi, Math.max(lo, n)))); }); return i; }
function pick(v, opts, set) { const s = el('select', {}); opts.forEach(([k, t]) => { const o = el('option', { value: k }, t); if (k === v) o.selected = true; s.append(o); }); s.addEventListener('change', () => edit(c => set(c, s.value))); return s; }
function drawPanel() {
  panel.textContent = ''; const c = cur();
  if (!c) { panel.append(el('div', { class: 'muted' }, S.mark ? '在圖上拖出圈，再寫要改什麼。' : '點圖上的東西就能拖。左右拖是左右移，上下拖是往後或往前。')); return; }
  panel.append(el('h2', {}, labels()[c.id]));
  if (c.type === 'mark') {
    const t = el('input', { type: 'text', maxlength: 60, placeholder: '寫要改什麼，例如：加兩盆蕨類', value: c.plant.name || '' });
    t.addEventListener('change', () => edit(k => { k.plant.name = t.value.trim(); }));
    panel.append(el('div', { class: 'row' }, t), el('div', { class: 'row' }, btn('刪除', del, 'del'))); if (S.focusText) { S.focusText = false; t.focus(); } return;
  }
  const mv = (dx, dy) => () => edit(k => { k.x += dx; k.y += dy; });
  panel.append(el('div', { class: 'row' }, btn('往左', mv(-5, 0)), btn('往右', mv(5, 0)), btn('往後', mv(0, 5)), btn('往前', mv(0, -5))));
  if (c.type === 'board') panel.append(el('div', { class: 'row' },
    el('label', {}, '寬', num(c.plant.w, 20, 120, (k, v) => { k.plant.w = v; })), el('label', {}, '高', num(c.plant.h, 60, 240, (k, v) => { k.plant.h = v; })),
    pick(c.plant.form, [['N', '平頂'], ['L', '左上斜角'], ['R', '右上斜角']], (k, v) => { k.plant.form = v; }), pick(c.note || 'light', Object.keys(TONES).map(k => [k, TONES[k][0]]), (k, v) => { k.note = v; })));
  else if (KINDS[c.type].add) { const base = S.meta[c.type].cm; panel.append(el('div', { class: 'row' }, el('label', {}, '連盆高約', num(base * scaleOf(c), 20, 240, (k, v) => { k.plant = { name: KINDS[k.type].n, h: v }; }), '公分'), btn('大一點', () => edit(k => { k.plant = { name: KINDS[k.type].n, h: Math.min(240, Math.round(base * scaleOf(k) * 1.1)) }; })), btn('小一點', () => edit(k => { k.plant = { name: KINDS[k.type].n, h: Math.max(20, Math.round(base * scaleOf(k) / 1.1)) }; })))); }
  panel.append(el('div', { class: 'row' }, KINDS[c.type].add ? btn('再複製一個', () => { push(); const n = copy(c); n.id = newId(); n.x += 25; fit(n); S.items.push(n); S.sel = n.id; draw(); }) : '', btn('刪除', del, 'del'), el('span', { class: 'muted' }, `左起 ${c.x}、離前緣 ${c.y} 公分`)));
}
function del() { if (!cur()) return; push(); S.items = S.items.filter(i => i.id !== S.sel); S.sel = null; draw(); }
function addItem(k) {
  push(); const it = { id: newId(), type: k, x: 150, y: k === 'board' ? 276 : 120 };
  if (k === 'board') { it.note = 'light'; it.plant = { name: '木板', form: 'N', w: 40, h: 160 }; }
  S.items.push(it); S.sel = it.id; S.mark = false; draw(); svg.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); toast('已加在中間，拖到你要的位置');
}

// ---------- 拖曳 ----------
function at(e) { const r = svg.getBoundingClientRect(); return [S.vb[0] + (e.clientX - r.left) / r.width * S.vb[2], S.vb[1] + (e.clientY - r.top) / r.height * S.vb[3]]; }
function inPoly(p, a) { let c = false; for (let i = 0, j = a.length - 1; i < a.length; j = i++) if ((a[i][1] > p[1]) !== (a[j][1] > p[1]) && p[0] < (a[j][0] - a[i][0]) * (p[1] - a[i][1]) / (a[j][1] - a[i][1]) + a[i][0]) c = !c; return c; }
function solid(it, p, pad) {   // 點到的是不是東西本身（透明處不算）；pad＝手指容許的範圍
  if (it.type === 'mark') { const d = Math.hypot((p[0] - it.x) / (it.plant.w / 2), (p[1] - it.y) / (it.plant.h / 2)); return d > 0.72 && d < 1.25; }
  if (it.type === 'board') return inPoly(p, boardPts(it));
  const b = boxOf(it), m = S.meta[it.type], a = S.img[it.type]; if (!a) return false;
  for (const [ox, oy] of [[0, 0], [-pad, 0], [pad, 0], [0, -pad], [0, pad]]) {
    const u = Math.floor((p[0] + ox - b[0]) / b[2] * a.w), v = Math.floor((p[1] + oy - b[1]) / b[3] * a.h);
    if (u >= 0 && v >= 0 && u < a.w && v < a.h && a.d[(v * a.w + u) * 4 + 3] > 40) return true;
  }
  return false;
}
function hit(p, pad) {
  const c = cur(); if (c && solid(c, p, pad * 1.5)) return c;
  return S.items.filter(i => i.type === 'mark').reverse().find(i => solid(i, p, pad)) || order().reverse().find(i => solid(i, p, pad)) || null;
}
function bind() {
  const P = new Map(); let g = null;
  svg.addEventListener('pointerdown', e => {
    if (e.button) return; e.preventDefault(); try { svg.setPointerCapture(e.pointerId); } catch (_) { /* 有些瀏覽器不支援 */ }
    P.set(e.pointerId, [e.clientX, e.clientY]);
    if (P.size === 2) { if (g && g.kind === 'move' && g.moved) { S.items = JSON.parse(S.undo.pop()); draw(); } const a = [...P.values()]; g = { kind: 'pinch', d: Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]) }; return; }
    if (P.size > 2) return;
    const p = at(e), pad = 10 * S.vb[2] / svg.getBoundingClientRect().width;
    if (S.mark) { g = { kind: 'mark', p, q: p, before: key() }; return; }
    const it = hit(p, pad);
    if (!it) { g = { kind: 'pan', c: [e.clientX, e.clientY], v: S.vb.slice(), tap: true }; return; }
    const same = S.sel === it.id; S.sel = it.id;
    g = { kind: 'move', id: it.id, p, base: it.type === 'mark' ? [it.x, it.y] : proj(it.x, it.y, 0), before: key(), moved: false }; if (!same) draw();
  });
  svg.addEventListener('pointermove', e => {
    if (!P.has(e.pointerId) || !g) return; P.set(e.pointerId, [e.clientX, e.clientY]);
    if (g.kind === 'pinch') { if (P.size < 2) return; const a = [...P.values()], d = Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]); if (d > 10 && g.d > 10) { const m = at({ clientX: (a[0][0] + a[1][0]) / 2, clientY: (a[0][1] + a[1][1]) / 2 }); zoom(d / g.d, m[0], m[1]); g.d = d; } return; }
    if (g.kind === 'pan') { const r = svg.getBoundingClientRect(), dx = e.clientX - g.c[0], dy = e.clientY - g.c[1]; if (Math.hypot(dx, dy) > 6) g.tap = false; S.vb = [g.v[0] - dx / r.width * g.v[2], g.v[1] - dy / r.height * g.v[3], g.v[2], g.v[3]]; clampView(); view(); return; }
    const p = at(e);
    if (g.kind === 'mark') { g.q = p; gSel.textContent = ''; gSel.append(sv('ellipse', { cx: (g.p[0] + p[0]) / 2, cy: (g.p[1] + p[1]) / 2, rx: Math.abs(p[0] - g.p[0]) / 2, ry: Math.abs(p[1] - g.p[1]) / 2, fill: 'none', stroke: '#D0342C', 'stroke-width': 7 })); return; }
    const dx = p[0] - g.p[0], dy = p[1] - g.p[1], r = svg.getBoundingClientRect();
    if (!g.moved) { if (Math.hypot(dx, dy) * r.width / S.vb[2] < 5) return; g.moved = true; S.undo.push(g.before); }
    const it = cur(); if (!it) return;
    if (it.type === 'mark') { it.x = Math.round(g.base[0] + dx); it.y = Math.round(g.base[1] + dy); }
    else { const f = floorAt(g.base[0] + dx, Math.max(proj(0, 298, 0)[1], g.base[1] + dy)); if (f) { it.x = f[0]; it.y = f[1]; fit(it); } }
    draw();
  });
  const end = e => {
    if (!P.delete(e.pointerId)) return; const k = g; if (P.size) return; g = null; if (!k) return;
    if (k.kind === 'pan' && k.tap && S.sel) { S.sel = null; draw(); }
    if (k.kind === 'mark') {
      const w = Math.abs(k.q[0] - k.p[0]), h = Math.abs(k.q[1] - k.p[1]); if (e.type === 'pointercancel' || w < 25 || h < 25) { draw(); return; }
      S.undo.push(k.before); const it = { id: newId(), type: 'mark', x: Math.round((k.p[0] + k.q[0]) / 2), y: Math.round((k.p[1] + k.q[1]) / 2), plant: { form: 'mark', name: '', w: Math.round(w), h: Math.round(h) } };
      S.items.push(it); S.sel = it.id; S.mark = false; S.focusText = true; draw();
    }
  };
  svg.addEventListener('pointerup', end); svg.addEventListener('pointercancel', end);
  svg.addEventListener('wheel', e => { e.preventDefault(); const p = at(e); zoom(e.deltaY < 0 ? 1.15 : 1 / 1.15, p[0], p[1]); }, { passive: false });
}

// ---------- 存檔 ----------
function status() {
  const d = key() !== S.saved, s = $('st'); s.className = 'st' + (d ? ' dirty' : '');
  s.textContent = S.busy ? '存檔中' : (d ? '有還沒存的變更' : '第 ' + S.base + ' 版，已存') + (S.h ? '' : '（示範）'); $('save').disabled = S.busy || !d; $('undo').disabled = !S.undo.length;
}
async function save(force) {
  if (S.busy) return; S.busy = true; status(); const sent = key(); let r;
  try {
    if (!S.h) { localStorage.setItem('stage-demo', sent); r = { ok: true, rev: S.base + 1 }; }
    else r = await call('layoutSave', { pots: JSON.parse(sent), baseRev: S.base, force: force ? true : undefined });
  } catch (e) { r = null; }
  S.busy = false;
  if (r && r.ok) { S.base = Number(r.rev) || S.base; S.saved = sent; status(); toast('存好了'); return; }
  status();
  if (r && r.error === 'conflict') { if (window.confirm('有另一個畫面也存過這張。要用你現在這份蓋過去嗎？（舊的那版還留著）')) return save(true); return; }
  toast(r && r.detail ? '沒存成功：' + r.detail : '沒存成功，你的變更還在，請再按一次存檔', true);
}
$('save').onclick = () => save(false);
$('undo').onclick = () => { if (!S.undo.length) return; S.items = JSON.parse(S.undo.pop()); if (!cur()) S.sel = null; draw(); };
window.addEventListener('beforeunload', e => { if (S.saved && key() !== S.saved) { e.preventDefault(); e.returnValue = ''; } });

function loadImg(k) {
  return new Promise((ok, no) => { const i = new Image(); i.onload = () => { const c = document.createElement('canvas'), w = 160, h = Math.max(1, Math.round(160 * i.naturalHeight / i.naturalWidth)); c.width = w; c.height = h; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(i, 0, 0, w, h); S.img[k] = { w, h, d: x.getImageData(0, 0, w, h).data }; ok(); }; i.onerror = () => no(new Error('img')); i.src = 'stage-img/' + k + '.webp'; });
}
(async function () {
  S.h = new URLSearchParams(location.hash.slice(1)).get('h') || '';   // 通行碼放 # 後面：不會送到網站主機、不進存取紀錄；留在網址列，重新整理才開得回來
  try {
    S.meta = await (await fetch('stage-img/meta.json', { cache: 'no-store' })).json();
    let items;
    if (S.h) { const r = await call('layoutView', {}); if (!r || !r.ok) { $('app').textContent = '打不開這張白板，請確認連結是不是完整。'; $('st').textContent = ''; return; } items = r.scene.pots || []; S.base = Number(r.rev) || 0; }
    else { try { items = JSON.parse(localStorage.getItem('stage-demo') || 'null'); } catch (e) { items = null; } items = items || copy(DEMO); S.base = 1; }
    S.items = items.filter(i => KINDS[i.type]); if (S.items.length !== items.length) toast('有 ' + (items.length - S.items.length) + ' 個物件看不懂，沒有顯示', true);
    await Promise.all(Object.keys(S.meta).map(loadImg));
    S.saved = key(); build();
  } catch (e) { $('app').className = 'full'; $('app').textContent = '讀取失敗，請重新整理再試一次。'; $('st').textContent = ''; }
})();
