// 佈置白板：正面圖上拖木板與植物、增刪、改大小、圈起來寫字。資料與盆位調整頁同一套（盆資料清單），開法 stage.html#h=通行碼；沒帶通行碼＝示範模式（只存在這台裝置）
const GW = 'https://ytlakkxrbookftluulbo.supabase.co/functions/v1/api';
const NS = 'http://www.w3.org/2000/svg';
const $ = id => document.getElementById(id);
const IMG_V = '?v=6';   // 換過圖就加一號，手機才不會拿到舊圖
// 相機要跟出正式圖的模型一致，這裡看到的位置才會等於正式圖的位置（單位公分，原點在地塊左前角）
const CAM = { eye: [150, -560, 140], target: [150, 150, 118], fov: 36.5, w: 1950, h: 2600, ox: 52, oy: 926, vw: 1846, vh: 1092 };
let SP = { w: 300, d: 300 };   // SP＝場地寬深，存在每張白板裡（scene.space），沒寫就是 3×3 公尺
let BF = [0, 1, 0], BR = [1, 0, 0], BU = [0, 0, 1];   // 鏡頭的前、右、上三個方向
const S35 = Math.sin(35 * Math.PI / 180), C35 = Math.cos(35 * Math.PI / 180);
// 視角：side＝鏡頭繞到哪一側，oy＝取景往下移多少，d0＝那個角度的家具圖是在多遠拍的。圈註與正式圖只用正面
const VIEWS = { f: { n: '正面', oy: 926 }, l: { n: '左側', side: -1, oy: 926 }, r: { n: '右側', side: 1, oy: 926 }, h: { n: '高處', oy: 700 } };
function setSpace(sp) { const ok = v => typeof v === 'number' && v >= 60 && v <= 3000; if (sp && ok(sp.w) && ok(sp.d)) SP = { w: sp.w, d: sp.d }; setCam(); }
function setCam() {   // 換場地大小時鏡頭跟著退遠；3×3 的正面跟出正式圖的模型完全一致
  const k = Math.max(1, SP.w / 300, SP.d / 420), v = VIEWS[S.view], cx = SP.w / 2, cy = SP.d / 2, R = (560 * k + cy) * 1.12;
  CAM.eye = v.side ? [cx + v.side * R * S35, cy - R * C35, 140] : S.view === 'h' ? [cx, cy - (480 * k + cy) * 1.36, 70 + (380 * k - 70) * 1.36] : [cx, -560 * k, 140];
  CAM.target = [cx, cy, S.view === 'h' ? 70 : 118]; CAM.oy = v.oy;
  const f = CAM.target.map((t, i) => t - CAM.eye[i]), n = Math.hypot(...f), h = Math.hypot(f[0], f[1]);
  BF = f.map(q => q / n); BR = [f[1] / h, -f[0] / h, 0]; BU = [BR[1] * BF[2], -BR[0] * BF[2], BR[0] * BF[1] - BR[1] * BF[0]];
}
const F = (CAM.w / 2) / Math.tan(CAM.fov * Math.PI / 360);
const along = (b, x, y, z) => (x - CAM.eye[0]) * b[0] + (y - CAM.eye[1]) * b[1] + (z - CAM.eye[2]) * b[2];
const depth = (x, y, z) => along(BF, x, y, z);
function proj(x, y, z) { const d = depth(x, y, z); return [CAM.w / 2 + F * along(BR, x, y, z) / d - CAM.ox, CAM.h / 2 - F * along(BU, x, y, z) / d - CAM.oy]; }
// 附加設定都存在 note，用分號隔開：z30＝離地 30、b2＝澎度 2、f＝左右翻面、t8／t-15＝往前傾 8 度／往後傾 15 度、p:ecopot＝盆器、s:上/中/下＝指路牌的字、#5F6E58＝顏色、light＝木板木色。斜放存在 rot
const OPT = new Map();
function opt(it) {
  const k = it.note || ''; if (OPT.has(k)) return OPT.get(k);
  const o = { z: 0, b: 1, f: false, p: 'jute', c: '', tone: '', t: 0, s: null };
  k.split(';').forEach(t => { let m; if (t.slice(0, 2) === 's:') o.s = t.slice(2).split('/').slice(0, 3); else if ((m = /^z(\d{1,3})$/.exec(t))) o.z = Number(m[1]); else if ((m = /^b([123])$/.exec(t))) o.b = Number(m[1]); else if ((m = /^t(-?(?:8|15))$/.exec(t))) o.t = Number(m[1]); else if (t === 'f') o.f = true; else if (t.slice(0, 2) === 'p:' && POTS[t.slice(2)]) o.p = t.slice(2); else if (/^#[0-9a-f]{6}$/i.test(t)) o.c = t; else if (TONES[t]) o.tone = t; });
  OPT.set(k, o); return o;
}
function setOpt(it, ch) {
  const o = Object.assign({}, opt(it), ch), a = [];
  if (o.tone && !o.c) a.push(o.tone); if (o.z > 0) a.push('z' + Math.round(o.z)); if (o.b > 1) a.push('b' + o.b); if (o.f) a.push('f'); if (o.t) a.push('t' + o.t); if (o.p !== 'jute') a.push('p:' + o.p); if (o.c) a.push(o.c); if (o.s) a.push('s:' + o.s.map(q => q.replace(/[;\/]/g, ' ')).join('/'));
  if (a.length) it.note = a.join(';'); else delete it.note;
}
const isPlant = it => !!POTH[it.type];
const zOf = it => it.type === 'board' || it.type === 'mark' ? 0 : opt(it).z;
const boardColor = it => { const o = opt(it); return o.c || (TONES[o.tone] || TONES.light)[1]; };
function floorAt(px, py, z) {   // 畫面上的點落在離地 z 公分的平面哪裡；看向地平線以上回 null
  const a = (px + CAM.ox - CAM.w / 2) / F, b = -(py + CAM.oy - CAM.h / 2) / F;
  const v = BF.map((q, i) => q + a * BR[i] + b * BU[i]);
  if (v[2] >= -0.02) return null;
  const t = ((z || 0) - CAM.eye[2]) / v[2];
  return [CAM.eye[0] + v[0] * t, CAM.eye[1] + v[1] * t];
}
const D0 = (710 * 710 + 140 * 22) / Math.hypot(710, 22), D0H = (630 * 630 + 380 * 310) / Math.hypot(630, 310);   // 去背圖是在這個距離拍的（正面與左右側相同、高處另計）
const KINDS = {
  // s＝平面圖短名，d＝盆徑，r＝家具寬深（公分）
  strel: { n: '白花天堂鳥', s: '天堂鳥', d: 40, add: 1 }, palm: { n: '夏威夷椰子', s: '椰子', d: 38, add: 1 }, varmon: { n: '斑葉龜背芋', s: '斑葉', d: 36, add: 1 }, monstera: { n: '龜背芋', s: '龜背', d: 34, add: 1 },
  bigmac: { n: '大麥克蔓綠絨', s: '大麥克', d: 32, add: 1 }, glori: { n: '錦緞蔓綠絨', s: '錦緞', d: 32, add: 1 }, mamei: { n: '白雲蔓綠絨', s: '白雲', d: 28, add: 1 }, dieff: { n: '黛粉葉', s: '黛粉', d: 24, add: 1 },
  aglao: { n: '粗肋草', s: '粗肋', d: 24, add: 1 }, fern: { n: '蕨類', s: '蕨', d: 26, add: 1 }, aspar: { n: '垂葉武竹', s: '武竹', d: 24, add: 1 },
  crate: { n: '木箱', s: '木箱', r: [50, 35], add: 1 }, bench: { n: '長凳', s: '長凳', r: [120, 40] }, table: { n: '方桌', s: '方桌', r: [55, 54] }, sign: { n: '指路牌', s: '牌', r: [16, 16] }, basketL: { n: '大籃', s: '大籃', d: 44 }, basketS: { n: '小籃', s: '小籃', d: 36 },
  board: { n: '木板', add: 1 }, mark: { n: '圈註' }
};
// 盆高（公分），跟出正式圖的模型一致
const POTH = { strel: 36, palm: 34, varmon: 30, monstera: 30, bigmac: 28, glori: 28, mamei: 24, dieff: 20, aglao: 20, fern: 22, aspar: 18 };
const POTS = { jute: '麻布袋', black: '黑色套盆', ecopot: 'Ecopots', white: '白瓷盆', rattanpot: '藤籃' };
const COLORS = ['#EFD3A2', '#C99A66', '#96694A', '#F4F1EA', '#CFCBC3', '#9E9285', '#5C5B59', '#2E2E30', '#ED6F20', '#B4623F', '#1F5F3A', '#5F6E58', '#E3B94F', '#3F5568'];
const TONES = { light: ['淺木色', '#EFD3A2'], mid: ['中木色', '#C99A66'], dark: ['深木色', '#96694A'], grey: ['淺暖灰', '#CBBCA5'], grey2: ['暖灰', '#B6A68E'] };
const DEMO = [
  { id: 'b1', type: 'board', x: 30, y: 276, note: 'grey', plant: { name: '木板', form: 'N', w: 40, h: 165 } }, { id: 'p1', type: 'strel', x: 148, y: 240 },
  { id: 'p2', type: 'fern', x: 74, y: 188 }, { id: 'n1', type: 'bench', x: 150, y: 183 }
];
const S = { items: [], sel: null, base: 0, saved: '', undo: [], img: {}, pic: {}, meta: {}, tab: '位置', view: 'f', vb: [0, 0, CAM.vw, CAM.vh], mark: false, h: '', busy: false };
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
const metaOf = it => S.meta[isPlant(it) ? it.type + '_1' : it.type];
const scaleOf = it => (it.plant && it.plant.h > 0 && metaOf(it)) ? it.plant.h / metaOf(it).cm : 1;
const cur = () => S.items.find(i => i.id === S.sel) || null;
const BODY = { bench: '寬 120 × 深 40 × 高 45', table: '寬 55 × 深 54 × 高 70', sign: '高 150，三塊牌各約 60 × 14', basketL: '直徑 44 × 高 38', basketS: '直徑 36 × 高 29' };
const FORMS = { N: '平頂', L: '左上斜角', R: '右上斜角' };
// 指路牌三塊牌：左右範圍與高低（離柱子中心，公分）、字的中心，跟出正式圖的模型一致
const PLATES = [[-20, 40, 135, 5.5], [-38, 22, 117, -3.5], [-24, 36, 99, 1.5]], SIGN_TEXT = ['都會園藝｜植感生活', '觀葉植栽｜辦公綠意', '我家菜園｜空間活化'];
const signText = it => { const t = opt(it).s || SIGN_TEXT; return PLATES.map((_, i) => t[i] || ''); };
const units = t => Array.from(t).reduce((n, q) => n + (q.charCodeAt(0) > 255 ? 1 : 0.6), 0);
function paintSign(x, it) {   // 字照牌面的角度貼上去，太長會自動縮小
  signText(it).forEach((t, i) => {
    if (!t) return; const px = it.x + PLATES[i][3], y = it.y - 6.5, z = PLATES[i][2] - 0.2, o = proj(px, y, z), a = proj(px + 5, y, z), b = proj(px, y, z - 5), size = Math.min(4.3, 47 / units(t));
    x.save(); x.transform((a[0] - o[0]) / 50, (a[1] - o[1]) / 50, (b[0] - o[0]) / 50, (b[1] - o[1]) / 50, o[0], o[1]);
    x.font = '600 ' + size * 10 + 'px "Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#462814'; x.fillText(t, 0, 0); x.restore();
  });
}
const highOf = it => Math.round((metaOf(it) || { cm: 0 }).cm * scaleOf(it));
function specOf(it) {   // 點到的東西是什麼規格（公分）
  const o = opt(it), q = scaleOf(it), z = o.z ? ['離地 ' + o.z] : [];
  if (it.type === 'board') return ['寬 ' + it.plant.w + ' × 高 ' + it.plant.h + ' × 厚約 1.8', FORMS[it.plant.form] || '平頂'];
  if (isPlant(it)) return ['連盆高約 ' + highOf(it), '冠幅約 ' + Math.round(S.meta[it.type + '_' + o.b].w * D0 / F * q * 0.86 / 5) * 5, POTS[o.p] + ' 直徑 ' + Math.round(KINDS[it.type].d * q) + ' × 高 ' + Math.round(POTH[it.type] * q)].concat(z);
  if (it.type === 'crate') return ['寬 ' + Math.round(50 * q) + ' × 深 ' + Math.round(35 * q) + ' × 高 ' + highOf(it)].concat(z);
  return [BODY[it.type]];
}
const tagOf = it => it.type === 'board' ? it.plant.w + '×' + it.plant.h : isPlant(it) || it.type === 'crate' ? '高 ' + highOf(it)   : it.type === 'sign' ? '高 150' : BODY[it.type];
function push() { S.undo.push(key()); if (S.undo.length > 60) S.undo.shift(); }
function newId() { let n = 1; const has = new Set(S.items.map(i => i.id)); while (has.has('i' + n)) n++; return 'i' + n; }
function labels() { const c = {}, out = {}; S.items.forEach(i => { c[i.type] = (c[i.type] || 0) + 1; out[i.id] = KINDS[i.type].n + ' ' + c[i.type]; }); S.items.forEach(i => { if (c[i.type] === 1) out[i.id] = KINDS[i.type].n; }); return out; }

async function call(action, body) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 20000);
  try { return await (await fetch(GW + '?action=' + action, { method: 'POST', cache: 'no-store', signal: ctl.signal, body: JSON.stringify(Object.assign({ h: S.h }, body)) })).json(); }
  finally { clearTimeout(t); }
}

// ---------- 畫面 ----------
let svg, cv, gMk, gSel, panel, list, tip, btnMark, plan, gPl, note, views;
function build() {
  const app = $('app'); app.className = 'lay'; app.textContent = '';
  svg = sv('svg', { role: 'img', 'aria-label': '佈置正面圖' }); cv = el('canvas', {}); gMk = sv('g', {}); gSel = sv('g', { 'pointer-events': 'none' });
  svg.append(gMk, gSel);
  tip = el('div', { class: 'tip', hidden: '' });
  const stage = el('div', { class: 'stage' }, cv, svg, tip);
  panel = el('div', { class: 'box panel' }); list = el('div', { class: 'scroll' });
  btnMark = el('button', { type: 'button', onclick: () => { S.mark = !S.mark; S.sel = null; if (S.mark && S.view !== 'f') setView('f'); else draw(); } }, '圈起來寫字');
  const add = el('div', { class: 'scroll add' });
  Object.keys(KINDS).filter(k => KINDS[k].add).sort((a, b) => (b === 'board') * 2 + (b === 'crate') - (a === 'board') * 2 - (a === 'crate')).forEach(k => {
    const pic = k === 'board' ? sv('svg', { viewBox: '0 0 40 50', width: 40, height: 50 }) : el('img', { src: 'stage-img/' + k + '.webp' + IMG_V, alt: '' });
    if (k === 'board') pic.append(sv('path', { d: 'M8 48V6H22L32 16V48Z', fill: TONES.light[1], stroke: '#6B5A40' }));
    add.append(el('button', { type: 'button', 'data-add': k, onclick: () => addItem(k) }, pic, KINDS[k].n));
  });
  views = el('div', { class: 'row tools' }, el('span', { class: 'muted' }, '視角'), ...Object.keys(VIEWS).map(k => el('button', { type: 'button', 'data-view': k, onclick: () => setView(k) }, VIEWS[k].n)));
  const tools = el('div', { class: 'row tools' }, btnMark, el('button', { type: 'button', onclick: () => zoom(1.5) }, '放大'), el('button', { type: 'button', onclick: () => zoom(1 / 1.5) }, '縮小'), el('button', { type: 'button', onclick: () => { S.vb = [0, 0, CAM.vw, CAM.vh]; view(); } }, '全圖'));
  plan = sv('svg', { role: 'img', 'aria-label': '平面圖', viewBox: `${-PM} ${-PM} ${SP.w + PM * 2} ${SP.d + PM * 2 + 12}` });
  plan.append(sv('rect', { x: 0, y: 0, width: SP.w, height: SP.d, fill: '#FCFCFA', stroke: '#8B867B', 'stroke-width': 1.2 }));
  for (let g = 30; g < SP.w; g += 30) plan.append(sv('line', { x1: g, y1: 0, x2: g, y2: SP.d, stroke: '#E4E0D6', 'stroke-width': 0.6 }));
  for (let g = SP.d - 30; g > 0; g -= 30) plan.append(sv('line', { x1: 0, y1: g, x2: SP.w, y2: g, stroke: '#E4E0D6', 'stroke-width': 0.6 }));
  const cap = sv('text', { x: SP.w / 2, y: SP.d + 14, 'text-anchor': 'middle', 'font-size': 10, fill: '#6B675E' }); cap.textContent = `前方（拍照這側）　一格 30 公分，場地 ${SP.w}×${SP.d}`; plan.append(cap);
  gPl = sv('g', {}); plan.append(gPl); bindPlan(); note = el('div', { class: 'note' });
  app.append(stage, el('div', {}, views, tools, el('div', { class: 'box plan' }, el('h2', {}, '平面圖（這裡也能拖，兩張會同步）'), plan, note), panel, el('div', { class: 'box' }, el('h2', {}, '新增'), add), el('div', { class: 'box' }, el('h2', {}, '全部物件（點名字可以選到被擋住的）'), list)));
  bind(); view(); draw();
}
function view() { svg.setAttribute('viewBox', S.vb.join(' ')); svg.style.aspectRatio = CAM.vw + '/' + CAM.vh; paint(); drawSel(); }
function setView(k) { S.view = k; const c = cur(); if (k !== 'f') { S.mark = false; if (c && c.type === 'mark') S.sel = null; } setCam(); LAY = null; S.vb = [0, 0, CAM.vw, CAM.vh]; view(); draw(); }
let painting = 0;
function paint() { if (!painting) painting = requestAnimationFrame(() => { painting = 0; paintNow(); }); }
// 場地與物件都畫在畫布上，SVG 只放圈註、選取框與觸控
function paintNow() {
  if (!svg || !S.meta) return;
  const r = svg.getBoundingClientRect(), q = Math.min(3, window.devicePixelRatio || 1), W = Math.round(r.width * q), H = Math.round(r.height * q); if (!W || !H) return;
  if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
  const x = cv.getContext('2d'), k = W / S.vb[2], fit = c => c.setTransform(k, 0, 0, k, -S.vb[0] * k, -S.vb[1] * k), all = order(), at = S.drag ? all.findIndex(i => i.id === S.drag) : -1;
  if (at < 0) { LAY = null; x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = '#FFFFFF'; x.fillRect(0, 0, W, H); fit(x); paintFloor(x); paintItems(x, all); return; }
  // 拖曳中：其他東西先畫成「後面」「前面」兩張底圖，每次只重畫手上這一件；前後順序變了才重做底圖
  const sig = [at, W, H, S.view, S.vb.join()].join('|');
  if (!LAY || LAY.sig !== sig) {
    const mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; }, a = LAY && LAY.a.width === W && LAY.a.height === H ? LAY.a : mk(), b = LAY && LAY.b.width === W && LAY.b.height === H ? LAY.b : mk(), p = a.getContext('2d'), q = b.getContext('2d');
    p.setTransform(1, 0, 0, 1, 0, 0); p.fillStyle = '#FFFFFF'; p.fillRect(0, 0, W, H); fit(p); paintFloor(p); paintItems(p, all.slice(0, at));
    q.setTransform(1, 0, 0, 1, 0, 0); q.clearRect(0, 0, W, H); fit(q); paintItems(q, all.slice(at + 1)); LAY = { sig, a, b };
  }
  x.setTransform(1, 0, 0, 1, 0, 0); x.drawImage(LAY.a, 0, 0); fit(x); paintItems(x, [all[at]]); x.setTransform(1, 0, 0, 1, 0, 0); x.drawImage(LAY.b, 0, 0);
}
let LAY = null;
function path(x, a) { x.beginPath(); a.forEach((c, i) => (i ? x.lineTo(c[0], c[1]) : x.moveTo(c[0], c[1]))); x.closePath(); }
function paintFloor(x) {
  const y = SP.d + 86, e = 1000 * Math.max(1, SP.w / 300, SP.d / 420), a = SP.w / 2 - e, b = SP.w / 2 + e, p = proj(a, y, -3), q = proj(b, y, -3);
  path(x, [p, q, [q[0], -6000], [p[0], -6000]]); x.fillStyle = '#D6D8DB'; x.fill();
  path(x, [proj(0, 0, 0), proj(SP.w, 0, 0), proj(SP.w, SP.d, 0), proj(0, SP.d, 0)]); x.fillStyle = '#FCFCFA'; x.fill(); x.lineWidth = 1.5; x.strokeStyle = '#B9B6AE'; x.stroke();
  x.strokeStyle = '#DEDBD3'; const ln = (a, b) => { x.beginPath(); x.moveTo(a[0], a[1]); x.lineTo(b[0], b[1]); x.stroke(); };
  for (let g = 30; g < SP.w; g += 30) ln(proj(g, 0, 0), proj(g, SP.d, 0));
  for (let g = 30; g < SP.d; g += 30) ln(proj(0, g, 0), proj(SP.w, g, 0));
}
function paintItems(x, list) {
  list.forEach(it => {
    if (it.type === 'board') { if (S.view !== 'f') { path(x, boardPts(it, 1.8)); x.fillStyle = '#7A6A52'; x.fill(); } path(x, boardPts(it)); x.fillStyle = boardColor(it); x.fill(); x.lineWidth = 2; x.strokeStyle = '#7A6A52'; x.stroke(); return; }
    const ls = layers(it), b = baseOf(it), e = Math.max(...ls.map(l => l.w)) * 0.3;
    x.fillStyle = 'rgba(60,60,60,.13)'; x.beginPath(); x.ellipse(b[0] + e * 0.4, b[1], e, e * 0.2, 0, 0, Math.PI * 2); x.fill();
    x.save(); x.translate(b[0], b[1]); x.rotate(rotOf(it) * Math.PI / 180); if (opt(it).f) x.scale(-1, 1);
    ls.forEach(l => { const im = picOf(l); if (im) x.drawImage(im, l.x, l.y, l.w, l.h); }); x.restore(); if (it.type === 'sign') paintSign(x, it);
  });
}
window.addEventListener('resize', () => { if (svg) paint(); });
function clampView() { const v = S.vb; v[2] = Math.min(CAM.vw, Math.max(CAM.vw / 5, v[2])); v[3] = v[2] * CAM.vh / CAM.vw; v[0] = Math.min(CAM.vw - v[2], Math.max(0, v[0])); v[1] = Math.min(CAM.vh - v[3], Math.max(0, v[1])); }
function zoom(k, cx, cy) { const v = S.vb; if (cx == null) { cx = v[0] + v[2] / 2; cy = v[1] + v[3] / 2; } const w = Math.min(CAM.vw, Math.max(CAM.vw / 5, v[2] / k)), r = w / v[2]; S.vb = [cx - (cx - v[0]) * r, cy - (cy - v[1]) * r, w, w * CAM.vh / CAM.vw]; clampView(); view(); }

function boxOf(it) {   // 物件在畫面上的外框
  if (it.type === 'mark') return [it.x - it.plant.w / 2, it.y - it.plant.h / 2, it.plant.w, it.plant.h];
  if (it.type === 'board') { const p = boardPts(it), xs = p.map(q => q[0]), ys = p.map(q => q[1]); return [Math.min(...xs), Math.min(...ys), Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)]; }
  const xs = [], ys = [], T = place(it); layers(it).forEach(l => [[l.x, l.y], [l.x + l.w, l.y], [l.x, l.y + l.h], [l.x + l.w, l.y + l.h]].forEach(c => { const q = T.out(c); xs.push(q[0]); ys.push(q[1]); }));
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)];
}
// 一件東西由幾層圖疊成（座標以盆底為原點）：植物＝盆＋葉，葉在前面才會垂下來蓋住盆
function layers(it) {
  const dz = depth(it.x, it.y, zOf(it)), o = opt(it), vs = S.view === 'f' ? '' : '_v' + S.view, k = scaleOf(it) * (S.view === 'h' && !isPlant(it) ? D0H : D0) / dz, one = (key, sx, sy, tint) => { if (!S.meta[key]) key = key.replace(/_([fr]\d+|v[lrh])$/, ''); const m = S.meta[key]; return { key, tint: tint || '', x: -m.ax * k * sx, y: -m.ay * k * sy, w: m.w * k * sx, h: m.h * k * sy }; };
  const t = S.view === 'h' ? (o.t >= 0 ? 15 : o.t === -8 ? 8 : 0) : o.t, tl = t ? (t > 0 ? '_f' : '_r') + Math.abs(t) : '';   // 高處往下看＝盆栽往前傾的那張圖
  if (isPlant(it)) return [one('pot_' + o.p + tl, KINDS[it.type].d / 30, POTH[it.type] / 26, o.c), one(it.type + '_' + o.b + tl, 1, 1)];
  return it.type === 'table' ? [one('table' + vs, 1, 1, o.c), one('tabletop' + vs, 1, 1)] : [one(it.type + vs, 1, 1, o.c)];
}
const rotOf = it => { const v = VIEWS[S.view].side, r = it.rot || 0; return v && isPlant(it) ? r * C35 - v * opt(it).t * S35 : r; };   // 從側面看，前後傾有一部分會變成左右斜
function baseOf(it) { const b = proj(it.x, it.y, zOf(it)), r = rotOf(it); if (r && isPlant(it)) b[1] -= Math.abs(Math.sin(r * Math.PI / 180)) * KINDS[it.type].d * 0.38 * scaleOf(it) * F / depth(it.x, it.y, zOf(it)); return b; }
function place(it) {   // 斜放與翻面：繞著盆底轉
  const b = baseOf(it), a = rotOf(it) * Math.PI / 180, c = Math.cos(a), n = Math.sin(a), f = opt(it).f ? -1 : 1;
  return { out: q => { const x = q[0] * f; return [b[0] + x * c - q[1] * n, b[1] + x * n + q[1] * c]; }, in: p => { const x = p[0] - b[0], y = p[1] - b[1]; return [(x * c + y * n) * f, -x * n + y * c]; } };
}
// 換色：整件去掉原色、保留明暗，再乘上選的顏色；土、籃子內襯、鐵桌腳不換
const TINT = new Map();
function picOf(l) {   // 這一層現在能畫的圖：還沒載到就先用替代的（盆用麻布袋、葉用一般澎度），不會空一塊
  let key = l.key; if (!S.pic[key]) { need(key); const flat = key.replace(/_[fr]\d+$/, ''); key = [flat, flat.replace(/_v[lrh]$/, ''), flat.slice(0, 4) === 'pot_' ? 'pot_jute' : flat.replace(/_[23]$/, '_1')].find(k => S.pic[k]); if (!key) { need(flat); return null; } }
  const im = S.pic[key]; if (!l.tint) return im;
  const id = key + l.tint; if (TINT.has(id)) return TINT.get(id);
  const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; const x = c.getContext('2d'); x.drawImage(im, 0, 0);
  const g = x.getImageData(0, 0, c.width, c.height), d = g.data, L = [], rgb = [1, 3, 5].map(i => parseInt(l.tint.slice(i, i + 2), 16));
  const keep = i => { const r = d[i], q = d[i + 1], b = d[i + 2], m = (r + q + b) / 3; return key.slice(0, 4) === 'pot_' ? r - b > 12 && m < (key.slice(0, 8) === 'pot_jute' ? 98 : 88) : /^table(_|$)/.test(l.key) ? m < 62 : l.key.slice(0, 6) === 'basket' ? r > 236 && q > 222 : false; };
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200 && !keep(i)) L.push((d[i] + d[i + 1] + d[i + 2]) / 3);
  L.sort((a, b) => a - b); const ref = Math.max(8, L[Math.floor(L.length * 0.72)] || 128), lo = key.slice(0, 9) === 'pot_black' ? 0.55 : 0.3;
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] && !keep(i)) { const v = Math.max(lo, Math.min(1.12, (d[i] + d[i + 1] + d[i + 2]) / 3 / ref)); for (let k = 0; k < 3; k++) d[i + k] = Math.min(255, rgb[k] * v); }
  x.putImageData(g, 0, 0); TINT.set(id, c); if (TINT.size > 120) TINT.delete(TINT.keys().next().value); return c;
}
function boardPts(it, back) {
  const w = it.plant.w, h = it.plant.h, l = it.x - w / 2, r = it.x + w / 2, c = Math.min(w * 0.64, h * 0.4), f = it.plant.form, q = (x, z) => proj(x, it.y + (back || 0), z);
  return f === 'R' ? [q(l, 0), q(r, 0), q(r, h - c), q(r - c, h), q(l, h)] : f === 'L' ? [q(l, 0), q(r, 0), q(r, h), q(l + c, h), q(l, h - c)] : [q(l, 0), q(r, 0), q(r, h), q(l, h)];
}
let living = 0;
function live() { if (!living) living = requestAnimationFrame(() => { living = 0; S.drag = S.sel; paintNow(); drawSel(); livePlan(); const c = cur(), t = document.getElementById('xy'); if (c && t) t.textContent = `左起 ${c.x}、離前緣 ${c.y} 公分`; }); }
function drawSel() {
  const c = cur(); if (!c) { gSel.textContent = ''; return; }
  const b = boxOf(c), set = (e, v) => { for (const k in v) e.setAttribute(k, v[k]); };
  if (gSel.childNodes.length !== 3) { gSel.textContent = ''; gSel.append(sv('rect', { fill: 'none', stroke: '#1F6FEB', 'stroke-width': 4, 'stroke-dasharray': '14 9' }), sv('rect', { fill: '#1F6FEB' }), sv('text', { fill: '#fff' })); }
  const [r, bg, t] = gSel.childNodes; set(r, { x: b[0] - 5, y: b[1] - 5, width: b[2] + 10, height: b[3] + 10 });
  if (c.type === 'mark') { bg.setAttribute('width', 0); bg.setAttribute('height', 0); t.textContent = ''; return; }
  const fs = 13 * S.vb[2] / (svg.getBoundingClientRect().width || 390), s = tagOf(c), w = units(s) * fs + fs, h = fs * 1.6;   // 字在畫面上固定 13 px
  const x = Math.max(S.vb[0] + 4, Math.min(S.vb[0] + S.vb[2] - w - 4, b[0] + b[2] / 2 - w / 2)), y = b[1] - 10 - h > S.vb[1] ? b[1] - 10 - h : Math.max(S.vb[1] + 4, b[1] + 4);
  set(bg, { x, y, width: w, height: h }); set(t, { x: x + fs / 2, y: y + fs * 1.18, 'font-size': fs }); if (t.textContent !== s) t.textContent = s;
}
const back = i => (i.x - CAM.eye[0]) * BF[0] + (i.y - CAM.eye[1]) * BF[1] - (zOf(i) ? 18 : 0);
const order = () => S.items.filter(i => i.type !== 'mark').sort((a, b) => back(b) - back(a) || zOf(a) - zOf(b));   // 墊高的排在同位置的木箱前面
function draw() {
  S.drag = null; if (living) { cancelAnimationFrame(living); living = 0; }
  gMk.textContent = ''; gSel.textContent = ''; paint();
  if (S.view === 'f') S.items.filter(i => i.type === 'mark').forEach(it => {
    gMk.append(sv('ellipse', { cx: it.x, cy: it.y, rx: it.plant.w / 2, ry: it.plant.h / 2, fill: 'none', stroke: '#D0342C', 'stroke-width': 7 }));
    if (it.plant.name) {
      const fs = 34, w = Array.from(it.plant.name).length * fs + 20, x = Math.min(CAM.vw - w - 4, Math.max(4, it.x - w / 2)), y = it.y - it.plant.h / 2 > 60 ? it.y - it.plant.h / 2 - 54 : it.y + it.plant.h / 2 + 8;
      gMk.append(sv('rect', { x, y, width: w, height: 46, fill: '#D0342C' })); const t = sv('text', { x: x + 10, y: y + 35, fill: '#fff', 'font-size': fs }); t.textContent = it.plant.name; gMk.append(t);
    }
  });
  drawSel();
  views.querySelectorAll('button').forEach(b => { b.className = b.dataset.view === S.view ? 'on' : ''; }); btnMark.className = S.mark ? 'on' : ''; tip.hidden = !S.mark; tip.textContent = '在圖上拖出一個圈';
  drawPlan(); drawPanel(); drawList(); status();
}
function drawList() {
  list.textContent = ''; const L = labels();
  S.items.forEach(i => list.append(el('button', { type: 'button', class: i.id === S.sel ? 'on' : '', onclick: () => { S.sel = i.id; S.mark = false; if (i.type === 'mark' && S.view !== 'f') setView('f'); else draw(); } }, L[i.id])));
}
function edit(fn) { const c = cur(); if (!c) return; push(); fn(c); fit(c); draw(); }
function fit(i) { if (i.type === 'mark') return; i.x = Math.round(Math.min(SP.w, Math.max(0, i.x))); i.y = Math.round(Math.min(SP.d - 2, Math.max(0, i.y))); }
function btn(t, fn, cls) { return el('button', { type: 'button', class: cls || '', onclick: fn }, t); }
function num(v, lo, hi, set) { const i = el('input', { type: 'number', inputmode: 'numeric', value: Math.round(v), min: lo, max: hi }); i.addEventListener('change', () => { const n = Number(i.value); if (!Number.isFinite(n)) return draw(); edit(c => set(c, Math.min(hi, Math.max(lo, n)))); }); return i; }
function drawPanel() {
  panel.textContent = ''; const c = cur();
  if (!c) { panel.append(el('div', { class: 'muted' }, S.mark ? '在正面圖上拖出圈，再寫要改什麼。' : '兩張圖上的東西點了就能拖。抓前後距離用平面圖比較準。')); return; }
  panel.append(el('div', { class: 'ph' }, el('h2', {}, labels()[c.id]), btn('收起', () => { S.sel = null; draw(); })));
  if (c.type !== 'mark') panel.append(el('div', { class: 'spec' }, ...specOf(c).map(t => el('span', {}, t))));
  if (c.type === 'mark') {
    const t = el('input', { type: 'text', maxlength: 60, placeholder: '寫要改什麼，例如：加兩盆蕨類', value: c.plant.name || '' });
    t.addEventListener('change', () => edit(k => { k.plant.name = t.value.trim(); }));
    panel.append(el('div', { class: 'row' }, t), el('div', { class: 'row' }, btn('刪除', del, 'del'))); if (S.focusText) { S.focusText = false; t.focus(); } return;
  }
  const mv = (dx, dy) => () => edit(k => { k.x += dx; k.y += dy; }), row = (...k) => panel.append(el('div', { class: 'row' }, ...k)), o = opt(c), plant = isPlant(c), board = c.type === 'board';
  const tabs = plant ? ['位置', '樣子', '盆器'] : board ? ['尺寸', '位置', '顏色'] : c.type === 'sign' ? ['文字', '位置', '顏色'] : ['位置', '顏色']; if ((board || c.type === 'sign') && S.kind !== c.type) S.tab = tabs[0]; S.kind = c.type; if (!tabs.includes(S.tab)) S.tab = tabs[0];
  row(...tabs.map(t => btn(t, () => { S.tab = t; drawPanel(); }, t === S.tab ? 'on' : '')));
  if (S.tab === '位置') {
    row(btn('往左', mv(-5, 0)), btn('往右', mv(5, 0)), btn('往後', mv(0, 5)), btn('往前', mv(0, -5)));
    if (KINDS[c.type].add && !board) {
      const under = S.items.find(i => i.type === 'crate' && i.id !== c.id && !zOf(i) && Math.abs(i.x - c.x) < 30 && Math.abs(i.y - c.y) < 26);
      row(el('label', {}, '離地高', num(o.z, 0, 150, (k, v) => setOpt(k, { z: v })), '公分'), under && !o.z ? btn('放到木箱上', () => edit(k => { k.x = under.x; k.y = under.y; setOpt(k, { z: Math.round(S.meta.crate.cm * scaleOf(under)) }); })) : '', o.z ? btn('放回地上', () => edit(k => setOpt(k, { z: 0 }))) : '');
    }
  }
  if (S.tab === '文字') signText(c).forEach((v, i) => {
    const t = el('input', { type: 'text', maxlength: 16, value: v, placeholder: '空白就不寫字', 'data-sign': i });
    t.addEventListener('input', () => { if (S.typing !== t) { S.typing = t; push(); } const a = signText(c); a[i] = t.value.trim(); setOpt(c, { s: a }); paint(); status(); });
    t.addEventListener('blur', () => { S.typing = null; });
    row(el('span', {}, ['上牌', '中牌', '下牌'][i]), t);
  });
  if (S.tab === '尺寸') {
    const size = (name, k, lo, hi) => { const by = d => edit(i => { i.plant[k] = Math.min(hi, Math.max(lo, i.plant[k] + d)); }); row(el('span', {}, name), btn('減 5', () => by(-5)), num(c.plant[k], lo, hi, (i, v) => { i.plant[k] = v; }), btn('加 5', () => by(5)), el('span', { class: 'muted' }, `${lo} 到 ${hi} 公分`)); };
    size('寬度', 'w', 20, 120); size('高度', 'h', 60, 240); row(el('span', {}, '上緣'), ...Object.keys(FORMS).map(k => btn(FORMS[k], () => edit(i => { i.plant.form = k; }), (c.plant.form || 'N') === k ? 'on' : '')));
  }
  if (S.tab === '樣子') {
    row(el('span', {}, '澎度'), ...['一般', '澎', '很澎'].map((t, i) => btn(t, () => edit(k => setOpt(k, { b: i + 1 })), o.b === i + 1 ? 'on' : '')));
    const LV = [-15, -8, 0, 8, 15], lean = d => edit(k => setOpt(k, { t: LV[Math.max(0, Math.min(4, LV.indexOf(o.t) + d))] }));
    const tilt = v => edit(k => { const r = Math.max(-15, Math.min(15, (k.rot || 0) + v)); if (r) k.rot = r; else delete k.rot; });
    row(el('span', {}, '左右'), btn('往左斜', () => tilt(-5)), btn('往右斜', () => tilt(5)), el('span', { class: 'muted' }, c.rot ? (c.rot > 0 ? '右 ' : '左 ') + Math.abs(c.rot) + ' 度' : '正'));
    row(el('span', {}, '前後'), btn('往前傾', () => lean(1)), btn('往後傾', () => lean(-1)), el('span', { class: 'muted' }, o.t ? (o.t > 0 ? '前 ' : '後 ') + Math.abs(o.t) + ' 度' : '正'));
    row(c.rot || o.t ? btn('放正', () => edit(k => { delete k.rot; setOpt(k, { t: 0 }); })) : '', btn('左右翻面', () => edit(k => setOpt(k, { f: !o.f })), o.f ? 'on' : ''));
  }
  if (S.tab === '盆器') {
    row(...Object.keys(POTS).map(k => btn(POTS[k], () => edit(i => setOpt(i, { p: k })), o.p === k ? 'on' : ''))); swatches(c, '盆色');
    row(btn('每一盆都用這款', () => { push(); S.items.filter(isPlant).forEach(i => setOpt(i, { p: o.p, c: o.c })); draw(); toast('全部盆栽都換成這款了，不要的話按復原'); }));
  }
  if (S.tab === '顏色') swatches(c, '顏色');
  if (KINDS[c.type].add && !board && S.tab !== '盆器' && S.tab !== '顏色') { const base = metaOf(c).cm, cm = base * scaleOf(c), set = v => edit(k => { k.plant = { name: KINDS[k.type].n, h: Math.max(20, Math.min(240, Math.round(v))) }; }); row(el('label', {}, c.type === 'crate' ? '箱高' : '連盆高約', num(cm, 20, 240, (k, v) => { k.plant = { name: KINDS[k.type].n, h: v }; }), '公分'), btn('大一點', () => set(cm * 1.1)), btn('小一點', () => set(cm / 1.1))); }
  row(KINDS[c.type].add ? btn('再複製一個', () => { push(); const n = copy(c); n.id = newId(); n.x += 25; fit(n); S.items.push(n); S.sel = n.id; draw(); }) : '', btn('刪除', del, 'del'), el('span', { class: 'muted', id: 'xy' }, `左起 ${c.x}、離前緣 ${c.y} 公分`));
}
function swatches(c, name) {
  const now = opt(c).c || (c.type === 'board' ? boardColor(c) : ''), use = v => edit(k => setOpt(k, { c: v, tone: '' })), w = el('div', { class: 'row sw' }, el('span', {}, name));
  COLORS.forEach(v => { const b = btn('', () => use(v), v.toLowerCase() === now.toLowerCase() ? 'cur' : ''); b.style.background = v; b.setAttribute('aria-label', '顏色 ' + v); w.append(b); });
  const i = el('input', { type: 'color', value: now || '#9E9285', 'aria-label': '自己調顏色' }); i.addEventListener('change', () => use(i.value.toUpperCase())); w.append(el('label', { class: 'own' }, i, '自己調'));
  if (opt(c).c) w.append(btn('原本的顏色', () => use(''))); panel.append(w);
}
function del() { if (!cur()) return; push(); S.items = S.items.filter(i => i.id !== S.sel); S.sel = null; draw(); }
function addItem(k) {
  push(); const it = { id: newId(), type: k, x: Math.round(SP.w / 2), y: Math.round(k === 'board' ? SP.d * 0.92 : SP.d * 0.4) };
  if (k === 'board') { it.note = 'light'; it.plant = { name: '木板', form: 'N', w: 40, h: 160 }; }
  S.items.push(it); S.sel = it.id; S.mark = false; draw(); svg.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); toast('已加在中間，拖到你要的位置');
}

// ---------- 平面圖：跟正面圖同一份資料，y 往後＝畫面往上 ----------
const PM = 12;
function foot(it) {   // 佔地：圓（盆）或長方形（木板連底座、家具）
  const k = KINDS[it.type];
  if (it.type === 'board') return { x0: it.x - it.plant.w / 2, x1: it.x + it.plant.w / 2, y0: it.y, y1: it.y + 2 };
  if (k.r && k.add) { const q = scaleOf(it); return { x0: it.x - k.r[0] * q / 2, x1: it.x + k.r[0] * q / 2, y0: it.y - k.r[1] * q / 2, y1: it.y + k.r[1] * q / 2 }; }
  if (k.r) return { x0: it.x - k.r[0] / 2, x1: it.x + k.r[0] / 2, y0: it.y - k.r[1] / 2, y1: it.y + k.r[1] / 2 };
  return { c: 1, r: k.d / 2 * (k.add ? scaleOf(it) : 1) };
}
function clash(a, b) {   // 盆子、木板、家具有沒有卡在一起（葉子交錯不算）；容許 1 公分
  const za = zOf(a), zb = zOf(b), h = i => i.type === 'crate' ? S.meta.crate.cm * scaleOf(i) : 999;
  if (za !== zb && (za ? za >= h(b) - 2 : zb >= h(a) - 2)) return false;   // 放在木箱上的不算卡到木箱
  const p = foot(a), q = foot(b);
  if (p.c && q.c) return Math.hypot(a.x - b.x, a.y - b.y) < p.r + q.r - 1;
  if (p.c || q.c) { const [o, f, r] = p.c ? [a, q, p.r] : [b, p, q.r]; return Math.hypot(o.x - Math.min(f.x1, Math.max(f.x0, o.x)), o.y - Math.min(f.y1, Math.max(f.y0, o.y))) < r - 1; }
  return Math.min(p.x1, q.x1) - Math.max(p.x0, q.x0) > 1 && Math.min(p.y1, q.y1) - Math.max(p.y0, q.y0) > 0.5;
}
function outside(it) { const f = foot(it), b = f.c ? { x0: it.x - f.r, x1: it.x + f.r, y0: it.y - f.r, y1: it.y + f.r } : f; return b.x0 < -1 || b.x1 > SP.w + 1 || b.y0 < -1 || b.y1 > SP.d + 1; }
let planAt = 0, planBase = null;
function livePlan() {
  const c = cur(); if (!c) return;
  if (!planBase || planBase.id !== c.id) { drawPlan(); planBase = { id: c.id, x: c.x, y: c.y, els: [...gPl.querySelectorAll('[data-i]')].filter(e => e.dataset.i === c.id) }; }
  planBase.els.forEach(e => e.setAttribute('transform', `translate(${c.x - planBase.x} ${planBase.y - c.y})`));
  clearTimeout(planAt); planAt = setTimeout(() => { if (planBase) drawPlan(); }, 140);   // 手停一下才重算有沒有卡到
}
function drawPlan() {
  planBase = null; clearTimeout(planAt);
  gPl.textContent = ''; const its = S.items.filter(i => i.type !== 'mark'), L = labels(), bad = new Set(), msg = [];
  its.forEach((a, i) => { if (outside(a)) { bad.add(a.id); msg.push(L[a.id] + ' 超出場地'); } for (let j = i + 1; j < its.length; j++) if (clash(a, its[j])) { bad.add(a.id); bad.add(its[j].id); msg.push(L[a.id] + ' 和 ' + L[its[j].id] + ' 卡在一起'); } });
  const Y = y => SP.d - y;
  its.filter(i => isPlant(i)).forEach(i => gPl.append(sv('circle', { 'data-i': i.id, cx: i.x, cy: Y(i.y), r: S.meta[i.type + '_' + opt(i).b].w / 2 * D0 / F * scaleOf(i) * 0.86, fill: 'rgba(95,130,80,.13)' })));
  its.sort((a, b) => (a.id === S.sel) - (b.id === S.sel) || zOf(a) - zOf(b)).forEach(i => {
    const f = foot(i), on = i.id === S.sel, k = KINDS[i.type], st = { 'data-i': i.id, stroke: bad.has(i.id) ? '#D0342C' : on ? '#1F6FEB' : '#6B675E', 'stroke-width': on || bad.has(i.id) ? 2.2 : 0.9 };
    if (i.type === 'board') gPl.append(sv('rect', { x: f.x0, y: Y(i.y) - 3, width: i.plant.w, height: 6, fill: boardColor(i), ...st }));
    else if (f.c) gPl.append(sv('circle', { cx: i.x, cy: Y(i.y), r: f.r, fill: k.add ? '#CFE0C2' : opt(i).c || '#E8CFA0', ...st }));
    else gPl.append(sv('rect', { x: f.x0, y: Y(f.y1), width: f.x1 - f.x0, height: f.y1 - f.y0, fill: opt(i).c || '#E3C9A2', ...st }));
    const t = sv('text', { 'data-i': i.id, x: i.x, y: i.type === 'board' ? Y(i.y) - 5 : Y(i.y) + 3.2, 'text-anchor': 'middle', 'font-size': 9, 'font-weight': on ? 700 : 400, fill: '#1B1A17' }); t.textContent = k.s || k.n; gPl.append(t);
  });
  note.textContent = msg.length ? msg.slice(0, 3).join('；') + (msg.length > 3 ? '，還有 ' + (msg.length - 3) + ' 處' : '') : '盆子、木板和家具都沒有卡到，也沒有超出場地'; note.className = 'note' + (msg.length ? ' bad' : '');
}
function bindPlan() {
  let g = null;
  const pt = e => { const r = plan.getBoundingClientRect(), v = plan.viewBox.baseVal, k = Math.min(r.width / v.width, r.height / v.height); return [v.x + (e.clientX - r.left - (r.width - v.width * k) / 2) / k, SP.d - (v.y + (e.clientY - r.top - (r.height - v.height * k) / 2) / k), k]; };
  const dist = (i, p) => { const f = foot(i); return f.c ? Math.hypot(p[0] - i.x, p[1] - i.y) - f.r : Math.hypot(p[0] - Math.min(f.x1, Math.max(f.x0, p[0])), p[1] - Math.min(f.y1, Math.max(f.y0, p[1]))); };
  plan.addEventListener('pointerdown', e => {
    if (e.button || g) return; e.preventDefault(); try { plan.setPointerCapture(e.pointerId); } catch (_) { /* 有些瀏覽器不支援 */ }
    const p = pt(e), pad = 14 / p[2], c = cur(), its = S.items.filter(i => i.type !== 'mark');
    const it = c && c.type !== 'mark' && dist(c, p) < pad ? c : its.map(i => [dist(i, p), i]).filter(q => q[0] < pad).sort((a, b) => a[0] - b[0])[0]?.[1];
    if (!it) { g = { id: e.pointerId, scroll: e.clientY }; return; }
    S.mark = false; S.sel = it.id; g = { id: e.pointerId, p, base: [it.x, it.y], before: key(), moved: false }; draw();
  });
  plan.addEventListener('pointermove', e => {
    if (!g || e.pointerId !== g.id) return;
    if (g.scroll != null) { window.scrollBy(0, g.scroll - e.clientY); g.scroll = e.clientY; return; }   // 按在空白處往上下滑＝捲動頁面
    const p = pt(e), dx = p[0] - g.p[0], dy = p[1] - g.p[1], it = cur(); if (!it) return;
    if (!g.moved) { if (Math.hypot(dx, dy) * p[2] < 4) return; g.moved = true; S.undo.push(g.before); }
    it.x = g.base[0] + dx; it.y = g.base[1] + dy; fit(it); live();
  });
  const end = e => { if (g && e.pointerId === g.id) { const m = g.moved; g = null; if (m) draw(); } };
  plan.addEventListener('pointerup', end); plan.addEventListener('pointercancel', end);
}

// ---------- 拖曳 ----------
function at(e) { const r = svg.getBoundingClientRect(); return [S.vb[0] + (e.clientX - r.left) / r.width * S.vb[2], S.vb[1] + (e.clientY - r.top) / r.height * S.vb[3]]; }
function inPoly(p, a) { let c = false; for (let i = 0, j = a.length - 1; i < a.length; j = i++) if ((a[i][1] > p[1]) !== (a[j][1] > p[1]) && p[0] < (a[j][0] - a[i][0]) * (p[1] - a[i][1]) / (a[j][1] - a[i][1]) + a[i][0]) c = !c; return c; }
function solid(it, p, pad) {   // 點到的是不是東西本身（透明處不算）；pad＝手指容許的範圍
  if (it.type === 'mark') { const d = Math.hypot((p[0] - it.x) / (it.plant.w / 2), (p[1] - it.y) / (it.plant.h / 2)); return d > 0.72 && d < 1.25; }
  if (it.type === 'board') return inPoly(p, boardPts(it));
  const q = place(it).in(p);
  return layers(it).some(l => {
    const a = S.img[l.key]; if (!a) return false;
    return [[0, 0], [-pad, 0], [pad, 0], [0, -pad], [0, pad]].some(([ox, oy]) => { const u = Math.floor((q[0] + ox - l.x) / l.w * a.w), v = Math.floor((q[1] + oy - l.y) / l.h * a.h); return u >= 0 && v >= 0 && u < a.w && v < a.h && a.d[(v * a.w + u) * 4 + 3] > 40; });
  });
}
function hit(p, pad) {
  const c = cur(); if (c && solid(c, p, 0)) return c;   // 已選的優先，但要真的點在它身上
  const top = S.items.filter(i => i.type === 'mark' && S.view === 'f').reverse().concat(order().reverse());
  return top.find(i => solid(i, p, 0)) || top.find(i => solid(i, p, pad)) || null;   // 先找正好點到的，沒有才放寬手指範圍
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
    g = { kind: 'move', id: it.id, p, base: it.type === 'mark' ? [it.x, it.y] : proj(it.x, it.y, zOf(it)), before: key(), moved: false }; if (!same) draw();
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
    else { const z = zOf(it), f = floorAt(g.base[0] + dx, VIEWS[S.view].side ? g.base[1] + dy : Math.max(proj(0, SP.d - 2, z)[1], g.base[1] + dy), z); if (f) { it.x = f[0]; it.y = f[1]; fit(it); } }
    if (it.type === 'mark') draw(); else live();
  });
  const end = e => {
    if (!P.delete(e.pointerId)) return; const k = g; if (P.size) return; g = null; if (!k) return;
    if (k.kind === 'move' && k.moved) { draw(); return; }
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

const asked = new Set();
let warned = 0;
function need(k) { if (S.pic[k] || asked.has(k)) return; asked.add(k); loadImg(k).then(() => { LAY = null; paint(); }).catch(() => { if (Date.now() - warned > 8000) { warned = Date.now(); toast('有圖沒載到，先用原本的樣子顯示，會自動再試', true); } setTimeout(() => { asked.delete(k); paint(); }, 4000); }); }
function loadImg(k) {
  return new Promise((ok, no) => { const i = new Image(); i.onload = () => { const c = document.createElement('canvas'), w = 160, h = Math.max(1, Math.round(160 * i.naturalHeight / i.naturalWidth)); c.width = w; c.height = h; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(i, 0, 0, w, h); S.img[k] = { w, h, d: x.getImageData(0, 0, w, h).data }; S.pic[k] = i; ok(); }; i.onerror = () => no(new Error('img')); i.src = 'stage-img/' + k + '.webp' + IMG_V; });
}
(async function () {
  S.h = new URLSearchParams(location.hash.slice(1)).get('h') || '';   // 通行碼放 # 後面：不會送到網站主機、不進存取紀錄；留在網址列，重新整理才開得回來
  try {
    setSpace(); S.meta = await (await fetch('stage-img/meta2.json', { cache: 'no-store' })).json();
    let items;
    if (S.h) { const r = await call('layoutView', {}); if (!r || !r.ok) { $('app').textContent = '打不開這張白板，請確認連結是不是完整。'; $('st').textContent = ''; return; } setSpace(r.scene.space); items = r.scene.pots || []; S.base = Number(r.rev) || 0; }
    else { try { items = JSON.parse(localStorage.getItem('stage-demo') || 'null'); } catch (e) { items = null; } items = items || copy(DEMO); S.base = 1; }
    S.items = items.filter(i => KINDS[i.type]); if (S.items.length !== items.length) toast('有 ' + (items.length - S.items.length) + ' 個物件看不懂，沒有顯示', true);
    await Promise.all([...new Set(S.items.filter(i => i.type !== 'board' && i.type !== 'mark').flatMap(i => layers(i).map(l => l.key)).concat(Object.keys(POTS).map(k => 'pot_' + k)))].map(k => loadImg(k)));   // 盆器全部先載好，換款才會馬上出現
    S.saved = key(); build();
  } catch (e) { $('app').className = 'full'; $('app').textContent = '讀取失敗，請重新整理再試一次。'; $('st').textContent = ''; }
})();
