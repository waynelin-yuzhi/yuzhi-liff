// 盆位調整頁的純函式測試：node bin/layout-geom-test.js
const G = require('../layout/geom.js');
let pass = 0, fail = 0;
function ok(cond, name) { if (cond) pass++; else { fail++; console.log('FAIL', name); } }
function near(a, b, eps, name) { ok(Math.abs(a - b) <= (eps || 0.01), name + ' (' + a + ' vs ' + b + ')'); }

const scene = {
  floor: [[0, 0], [600, 0], [600, 220], [0, 220]],
  walls: [
    { id: 'w1', name: '屋牆', a: [-20, -10], b: [620, -10], thick: 20, h: 280, openings: [] },
    { id: 'w2', name: '側牆', a: [-10, 0], b: [-10, 220], thick: 20, h: 280, openings: [] }
  ],
  railings: [{ id: 'r1', a: [0, 222.5], b: [600, 222.5], thick: 5, h: 110 }],
  blocks: [{ id: 'b1', name: '柱子', x: 585, y: 15, w: 30, d: 30, h: 280 }],
  potTypes: [{ id: 'A', name: 'A', d: 60, h: 40, shape: 'bowl' }, { id: 'B', name: 'B', d: 40, h: 40, shape: 'egg' }],
  rules: { minPotGap: 10, keepClear: [{ name: '走道', wall: 'w1', from: 200, to: 400, width: 90 }] }
};

// 座標換算
ok(G.roundHalf(10.26) === 10.5 && G.roundHalf(10.24) === 10 && G.roundHalf(-3.3) === -3.5, 'roundHalf');
ok(G.snapTo(12.4, 5) === 10 && G.snapTo(12.6, 5) === 15, 'snapTo 5');
const view = { minX: 100, maxY: 500, scale: 2 };
const s = G.worldToScreen(view, 150, 400);
ok(s[0] === 100 && s[1] === 200, 'worldToScreen 翻 y');
const w = G.screenToWorld(view, s[0], s[1]);
ok(w[0] === 150 && w[1] === 400, 'screenToWorld 來回一致');

// 點選盆：可按範圍重疊時選圓心最近的
const pk = [{ id: 'a', x: 0, y: 0 }, { id: 'b', x: 30, y: 0 }];
const r22 = () => 22;
ok(G.pickPot(pk, [10, 0], r22) === 'a', 'pickPot 重疊時選近的（前面那盆）');
ok(G.pickPot(pk, [20, 0], r22) === 'b', 'pickPot 重疊時選近的（後面那盆）');
ok(G.pickPot(pk, [15, 30], r22) === null, 'pickPot 範圍外回 null');
ok(G.pickPot(pk, [-21, 0], p => p.id === 'a' ? 22 : 5) === 'a', 'pickPot 依各盆半徑');
ok(G.labelPlacement(20, 11, 1) === 'in' && G.labelPlacement(5, 11, 1) === 'out' && G.labelPlacement(8, 11, 2) === 'out', 'labelPlacement');

// 幾何
near(G.segClosest([5, 5], [0, 0], [10, 0]).d, 5, 0.001, 'segClosest 垂足');
near(G.segClosest([15, 0], [0, 0], [10, 0]).d, 5, 0.001, 'segClosest 端點');
ok(G.pointInPoly([10, 10], scene.floor) && !G.pointInPoly([-1, 10], scene.floor), 'pointInPoly');
near(G.circleInsideMargin([100, 100], 30, scene.floor), 70, 0.001, '圓在地板內餘裕');
near(G.circleInsideMargin([10, 100], 30, scene.floor), -20, 0.001, '圓超出地板');
near(G.horizontalFov(60, 1.6), 85.4, 0.2, '水平視角');

// 走道多邊形（沿牆 from 到 to、寬 90，在露臺那一側）
const kp = G.keepClearPoly(scene, scene.rules.keepClear[0]);
ok(kp && kp.length === 4, 'keepClearPoly 有四點');
near(kp[0][0], 180, 0.001, '走道起點 x');
near(kp[0][1], 0, 0.001, '走道貼牆面');
near(kp[2][1], 90, 0.001, '走道寬 90');

function pots(list) { return list.map((p, i) => Object.assign({ id: 'p' + (i + 1), label: String(i + 1) }, p)); }

// 淨距：盆緣到牆面、欄杆內面、另一盆
let P = pots([{ type: 'A', x: 100, y: 150 }, { type: 'B', x: 200, y: 150 }]);
let m = G.measurePot(scene, P, 0);
near(m.wall.gap, 70, 0.001, '盆 1 離側牆（100 減 30 半徑）');
near(m.railing.gap, 220 - 150 - 30, 0.001, '盆 1 離欄杆內面');
near(m.pot.gap, 100 - 30 - 20, 0.001, '盆 1 離盆 2');
ok(m.warn.length === 0, '盆 1 沒有警示');
ok(m.zones.length === 1 && m.zones[0].gap > 0, '盆 1 沒佔走道');

// 重疊
P = pots([{ type: 'A', x: 100, y: 150 }, { type: 'B', x: 140, y: 150 }]);
m = G.measurePot(scene, P, 0);
ok(m.pot.gap < 0 && m.warn.some(x => x.kind === 'pot' && x.text.indexOf('重疊') >= 0), '重疊要警示');

// 太近（小於 minPotGap 10）
P = pots([{ type: 'A', x: 100, y: 150 }, { type: 'B', x: 155, y: 150 }]);
m = G.measurePot(scene, P, 0);
ok(m.pot.gap === 5 && m.warn.some(x => x.text.indexOf('太近') >= 0), '太近要警示');

// 走道檢查：盆緣進入走道
P = pots([{ type: 'A', x: 300, y: 110 }]);
m = G.measurePot(scene, P, 0);
near(m.zones[0].gap, 110 - 30 - 90, 0.001, '走道淨距為負');
ok(m.warn.some(x => x.kind === 'zone'), '佔到走道要警示');
P = pots([{ type: 'A', x: 300, y: 120 }]);
m = G.measurePot(scene, P, 0);
ok(Math.abs(m.zones[0].gap) < 0.001 && !m.warn.some(x => x.kind === 'zone'), '剛好貼齊走道不警示');

// 超出地板、壓到柱子
P = pots([{ type: 'A', x: 590, y: 150 }]);
m = G.measurePot(scene, P, 0);
ok(m.warn.some(x => x.kind === 'floor'), '超出地板要警示');
P = pots([{ type: 'B', x: 560, y: 30 }]);
m = G.measurePot(scene, P, 0);
ok(m.block && m.block.gap < 0 && m.warn.some(x => x.kind === 'block'), '壓到柱子要警示');

// 存檔資料整理與備註
const c = G.cleanPot({ id: 1, label: 1, type: 'A', x: 10.26, y: '20.74', plant: { name: '樹', h: '200', w: '' }, extra: 1 });
ok(c.id === '1' && c.x === 10.5 && c.y === 20.5 && c.plant.h === 200 && !('w' in c.plant) && !('extra' in c), 'cleanPot');
ok(G.potsKey([{ id: 'a', label: 'a', type: 'A', x: 1, y: 2 }]) === G.potsKey([{ id: 'a', label: 'a', type: 'A', x: 1.1, y: 2 }]), 'potsKey 以 0.5 為單位比較');
ok(G.diffNote(pots([{ type: 'A', x: 1, y: 1 }, { type: 'A', x: 5, y: 5 }]), pots([{ type: 'A', x: 1, y: 1 }, { type: 'A', x: 6, y: 5 }])) === '移動 2 號', 'diffNote');
ok(G.diffNote(pots([{ type: 'A', x: 1, y: 1 }]), pots([{ type: 'A', x: 1, y: 1 }])) === '位置沒變', 'diffNote 沒變');

ok(G.diffNote(pots([{ type: 'A', x: 1, y: 1 }, { type: 'A', x: 5, y: 5 }]), pots([{ type: 'A', x: 1, y: 1 }])) === '移除 2 號', 'diffNote 移除');

// 判斷旗標跟警示同一套標準（容差 0.01）
P = pots([{ type: 'A', x: 100, y: 150 }, { type: 'B', x: 159.995, y: 150 }]);
m = G.measurePot(scene, P, 0);
ok(m.pot.bad === false && !m.warn.some(x => x.kind === 'pot'), '差 0.005 在容差內：不標不足也不警示');
P = pots([{ type: 'A', x: 100, y: 150 }, { type: 'B', x: 159.9, y: 150 }]);
m = G.measurePot(scene, P, 0);
ok(m.pot.bad === true && m.warn.some(x => x.kind === 'pot'), '差 0.1 超過容差：同時標不足與警示');
P = pots([{ type: 'A', x: 300, y: 119.995 }]);
m = G.measurePot(scene, P, 0);
ok(m.zones[0].bad === false && !m.warn.some(x => x.kind === 'zone'), '走道容差一致');
P = pots([{ type: 'A', x: 29.995, y: 150 }]);
m = G.measurePot(scene, P, 0);
ok(m.floorBad === false && m.wall.bad === false && m.warn.length === 0, '地板與牆容差一致');

// 網址 hash
ok(G.validHash('a'.repeat(24)) && G.validHash('0123456789abcdef'.repeat(4)), 'validHash 合法');
ok(!G.validHash('A'.repeat(24)) && !G.validHash('a'.repeat(23)) && !G.validHash('a'.repeat(65)) && !G.validHash('g'.repeat(30)), 'validHash 擋掉不合法');

// 尺寸白板轉場景（假資料）
const ITEMS = [
  { id: 'A1', cat: 'wall', label: '', x1: 2.15, y1: 0.25, x2: 2.15, y2: 3.6, real: 3.35 },
  { id: 'A2', cat: 'wall', label: '主牆', x1: 2.15, y1: 3.6, x2: 7.15, y2: 3.6, real: 5.2 },
  { id: 'D1', cat: 'door', label: '', real: null, realW: null, realH: null, x1: 5.95, y1: 3.6, x2: 4.15, y2: 3.6 },
  { id: 'D2', cat: 'door', label: '孤門', x1: 9, y1: 1, x2: 9, y2: 2 },
  { id: 'G1', cat: 'grille', label: '', real: null, x1: 7.15, y1: -2.4, x2: 7.3, y2: -0.25 },
  { id: 'L1', cat: 'low', label: '', x1: 2.15, y1: 0.25, x2: 7.15, y2: 0.25, real: 5.03 },
  { id: 'Q1', cat: 'glass', label: '', x1: 7.15, y1: 0.25, x2: 7.15, y2: 3.6, real: 3.35 },
  { id: 'C1', cat: 'col', label: '', x1: 7.0, y1: 3.5, x2: 6.7, y2: 3.2, realW: 0.3, realH: 0.3 },
  { id: 'P1', cat: 'plant', label: '花台', x1: 3, y1: 1.2, x2: 2.4, y2: 0.4, realW: 0.6, realH: 0.9 },
  { id: 'O1', cat: 'open', label: '', x1: 7.15, y1: 3.6, x2: 2.15, y2: 0.25 },
  { id: 'V1', cat: 'cov', label: '', x1: 2.15, y1: 0.25, x2: 4, y2: 1.5, realW: 1.85, realH: 1.25 },
  { id: 'N1', cat: 'dim', label: '5.0m', x1: 2.15, y1: 4, x2: 7.15, y2: 4, real: 5 },
  { id: 'N2', cat: 'dim', label: '4.8m', x1: 2.15, y1: 4.3, x2: 7.15, y2: 4.3 },
  { id: 'T1', cat: 'note', label: '水龍頭', t: 3, x1: 2.3, y1: 0.4, x2: 2.3, y2: 0.4 },
  { id: 'Z0', cat: 'wall', label: '', x1: 1, y1: 1, x2: 1, y2: 1 }
];
const wb = G.fromWhiteboard({ id: 'B-test', name: '測試板', t: 1, bg: { id: 'img1', x: -1, y: -3, w: 10 } }, ITEMS);
const sc2 = wb.scene, W = id => sc2.walls.find(w => w.id === id), R = id => sc2.railings.find(r => r.id === id);
ok(sc2.meta.boardId === 'B-test', '板子 id 存進 meta.boardId');
ok(W('w_A1') && W('w_A1').a[0] === 215 && W('w_A1').a[1] === -25 && W('w_A1').b[1] === -360 && W('w_A1').srcId === 'A1', '牆翻 y、公分、id 由原 id 衍生並帶 srcId');
ok(W('w_A1').h === 300 && W('w_A1').thick === 20, '牆用預設高與厚');
const op = W('w_A2').openings;
ok(op.length === 1 && op[0].id === 'w_A2_o_D1' && op[0].srcId === 'D1' && op[0].from === 200 && op[0].to === 380 && op[0].sill === 0 && op[0].head === 210, '門對到牆、沿牆 from 200 到 380');
ok(sc2.marks.length === 1 && sc2.marks[0].id === 'm_D2' && wb.warnings.some(w => w.kind === 'door_no_wall' && w.text.indexOf('孤門') >= 0), '找不到牆的門留記號並列 warning');
ok(R('r_G1').kind === 'grille' && R('r_L1').kind === 'low' && R('r_Q1').glass === true, '三種欄杆 kind 與 glass');
ok(R('r_L1').thick === 15 && R('r_G1').thick === 8 && R('r_Q1').thick === 6 && R('r_G1').h === 110, '欄杆厚度依種類');
ok(R('r_G1').a[1] === 240 && R('r_G1').b[1] === 25, '格柵翻 y');
const col = sc2.blocks[0];
ok(col.id === 'b_C1' && col.x === 685 && col.y === -335 && col.w === 30 && col.d === 30 && col.h === 300 && !col.approx, '柱子對角順序不固定也算對');
const z = sc2.zones[0];
ok(z.id === 'z_P1' && z.name === '花台' && z.poly[0][0] === 240 && z.poly[0][1] === -120 && z.poly[2][0] === 300 && z.poly[2][1] === -40, '植栽區取最小最大值');
ok(z.real.w === 60 && z.real.d === 90 && wb.warnings.some(w => w.ref === 'z_P1' && /差 10 公分/.test(w.text)) && !wb.warnings.some(w => w.ref === 'z_P1' && w.text.indexOf('寬') >= 0), '植栽區深差 10 列 warning、寬相同不列');
ok(W('w_A2').real.len === 520 && wb.warnings.some(w => w.ref === 'w_A2' && /差 20 公分/.test(w.text)) && W('w_A2').b[0] === 715, '牆長差 20 列 warning 且不縮放');
ok(R('r_L1').real.len === 503 && !wb.warnings.some(w => w.ref === 'r_L1'), '差 3 公分不列 warning');
// approx 與 needs
ok(R('r_G1').approx === true && op[0].approx === true && sc2.surfaces.find(s => s.id === 's_O1').approx === true, '沒輸入尺寸的物件標 approx');
ok(!W('w_A1').approx && !R('r_L1').approx && !sc2.surfaces.find(s => s.id === 's_V1').approx, '有輸入尺寸的不標 approx');
const needOf = (ref, f) => wb.needs.some(n => n.ref === ref && n.fields.indexOf(f) >= 0);
ok(needOf('r_G1', 'size') && needOf('w_A2_o_D1', 'size') && needOf('s_O1', 'size') && !needOf('w_A1', 'size'), 'needs 列出尺寸未確認');
ok(['w_A1', 'w_A2', 'r_G1', 'r_L1', 'r_Q1', 'b_C1'].every(id => wb.needs.some(n => n.ref === id && (n.fields.indexOf('h') >= 0))) && needOf('r_L1', 'thick') && needOf('w_A2_o_D1', 'sill') && needOf('underlay', 'src') && needOf('views', 'views'), 'needs 列出預設值與要補的資料');
ok(sc2.surfaces.length === 2 && sc2.surfaces[1].covered === true && !sc2.surfaces[0].covered, '露天與有頂區轉 surfaces');
ok(JSON.stringify(sc2.floor) === JSON.stringify([[215, -360], [715, -360], [715, -25], [215, -25]]), '地板用露天與有頂區的外框');
const ann = sc2.meta.annotations;
ok(ann.length === 3 && ann[0].srcId === 'N1' && ann[0].a[1] === -400 && ann[0].real === 500 && !ann[0].approx && ann[1].approx === true && ann[2].label === '水龍頭' && ann[2].t === 3, '尺寸線與文字放 annotations');
ok(wb.warnings.some(w => w.kind === 'dim_label_mismatch' && w.srcId === 'N2') && !wb.warnings.some(w => w.kind === 'dim_label_mismatch' && w.srcId === 'N1'), '尺寸線文字跟長度不符列 warning');
ok(sc2.underlay.src === '' && sc2.underlay.opacity === 0.55 && sc2.underlay.x0 === -100 && sc2.underlay.x1 === 900 && sc2.underlay.y1 === 300 && sc2.underlay.y0 === -450, '底圖缺高寬比用 0.75、範圍翻 y');
ok(wb.warnings.some(w => w.kind === 'zero_length' && w.srcId === 'Z0') && !sc2.walls.some(w => w.srcId === 'Z0'), '零長度的線略過並列 warning');
ok(G.parseLen('500cm') === 500 && G.parseLen('3.2') === 320 && G.parseLen('1200mm') === 120 && G.parseLen('水龍頭') === null, 'parseLen');
// 以 id 為鍵的物件、多畫一道牆再轉，原有 id 不變
const asObj = {}; ITEMS.forEach(it => { const c = Object.assign({}, it); delete c.id; asObj[it.id] = c; });
const wbo = G.fromWhiteboard({ name: 'x' }, asObj);
ok(wbo.scene.walls.some(w => w.id === 'w_A2' && w.srcId === 'A2'), '物件清單是以 id 為鍵的物件也帶 srcId');
const wbMore = G.fromWhiteboard({ name: 'x' }, [{ id: 'NEW', cat: 'wall', x1: 0, y1: 0, x2: 1, y2: 0 }].concat(ITEMS));
const ids = a => a.map(x => x.id).sort().join();
ok(ids(wbMore.scene.walls.filter(w => w.srcId !== 'NEW')) === ids(sc2.walls) && ids(wbMore.scene.railings) === ids(sc2.railings) && wbMore.scene.walls.find(w => w.id === 'w_A2').openings[0].id === 'w_A2_o_D1', '多加一道牆再轉，原有 id 不變');
// 門三種漏接
const mg = G.fromWhiteboard({}, [
  { id: 'a', cat: 'wall', x1: 0, y1: 0, x2: 2, y2: 0, real: 2 },
  { id: 'd', cat: 'door', x1: 2.01, y1: 0, x2: 3, y2: 0 },
  { id: 'b', cat: 'wall', x1: 3, y1: 0.02, x2: 5, y2: 0.02 }
]);
ok(mg.scene.walls.length === 1 && mg.scene.walls[0].id === 'w_a' && mg.scene.walls[0].srcIds.join() === 'a,b' && mg.scene.walls[0].srcId === 'a' && mg.scene.walls[0].openings.length === 1 && mg.scene.walls[0].openings[0].from === 201 && mg.scene.walls[0].openings[0].to === 300 && mg.warnings.some(w => w.kind === 'merged_wall'), '牆門牆共線相接併成一道牆');
// 1. A 牆穿過門：遠端不在門的另一側，不可併
const thru = G.fromWhiteboard({}, [
  { id: 'A', cat: 'wall', x1: 2, y1: 0, x2: 4, y2: 0 },
  { id: 'd', cat: 'door', x1: 2, y1: 0, x2: 3, y2: 0 },
  { id: 'B', cat: 'wall', x1: 3, y1: 0, x2: 6, y2: 0 }
]);
const tA = thru.scene.walls.find(w => w.id === 'w_A'), tB = thru.scene.walls.find(w => w.id === 'w_B');
ok(thru.scene.walls.length === 2 && tA && tB && tA.a[0] === 200 && tA.b[0] === 400 && !thru.warnings.some(w => w.kind === 'merged_wall'), '牆穿過門時不併，A 牆整段保留');
ok(tA.openings.length === 1 && tA.openings[0].from === 0 && tA.openings[0].to === 100 && thru.scene.walls.every(w => w.openings.every(o => o.to - o.from > 0.5)), '不併時門照一般方式對到 A 牆、開口長度為正');
// 2. 併後的牆 id 依原清單順序，跟門的畫線方向無關
const mk2 = flip => G.fromWhiteboard({}, [
  { id: 'A', cat: 'wall', x1: 0, y1: 0, x2: 2, y2: 0 },
  { id: 'B', cat: 'wall', x1: 3, y1: 0, x2: 5, y2: 0 },
  flip ? { id: 'd', cat: 'door', x1: 3, y1: 0, x2: 2, y2: 0 } : { id: 'd', cat: 'door', x1: 2, y1: 0, x2: 3, y2: 0 }
]).scene.walls;
const m1 = mk2(false), m2 = mk2(true);
ok(m1.length === 1 && m2.length === 1 && m1[0].id === 'w_A' && m2[0].id === 'w_A' && JSON.stringify(m1[0].a) === JSON.stringify(m2[0].a) && m1[0].openings[0].from === m2[0].openings[0].from, '併後 id 與方向跟門的畫線方向無關');
const mk3 = G.fromWhiteboard({}, [
  { id: 'B', cat: 'wall', x1: 3, y1: 0, x2: 5, y2: 0 },
  { id: 'A', cat: 'wall', x1: 0, y1: 0, x2: 2, y2: 0 },
  { id: 'd', cat: 'door', x1: 2, y1: 0, x2: 3, y2: 0 }
]).scene.walls;
ok(mk3.length === 1 && mk3[0].id === 'w_B' && mk3[0].openings[0].from === 200 && mk3[0].openings[0].to === 300, '先出現的牆決定 id 與起點');
// 3. 牆沒有 id、門有 id：併後不可拿門的 id 當牆的來源，也不可出現假的長度不符
const noid = G.fromWhiteboard({}, [
  { cat: 'wall', x1: 0, y1: 0, x2: 2, y2: 0, real: 2 },
  { id: 'd', cat: 'door', x1: 2, y1: 0, x2: 3, y2: 0 },
  { cat: 'wall', x1: 3, y1: 0, x2: 5, y2: 0, real: 2 }
]);
const nw0 = noid.scene.walls[0];
ok(noid.scene.walls.length === 1 && nw0.srcId === undefined && nw0.srcIds === undefined && nw0.approx === true && !noid.warnings.some(w => w.kind === 'real_mismatch'), '牆無 id 時併後不帶門的 id、不出現假的長度不符');
ok(nw0.openings[0].srcId === 'd', '開口仍帶門的 id');
// 5. id 重複
const dupR = G.fromWhiteboard({}, [
  { id: 'X', cat: 'wall', x1: 0, y1: 0, x2: 1, y2: 0 },
  { id: 'X', cat: 'wall', x1: 0, y1: 1, x2: 1, y2: 1 },
  { id: 'X', cat: 'low', x1: 0, y1: 2, x2: 1, y2: 2 }
]);
const dIds = dupR.scene.walls.map(w => w.id).concat(dupR.scene.railings.map(r => r.id));
ok(dIds.join() === 'w_X,w_X_2,r_X_3' && dupR.warnings.filter(w => w.kind === 'dup_id').length === 2, 'id 重複時第二筆起加尾碼並列 warning（' + dIds.join() + '）');
// 6. 文字說明只有一個點
const one = G.fromWhiteboard({}, [{ id: 'n', cat: 'note', label: '排水孔', x1: 1, y1: 2 }]);
const oa1 = one.scene.meta.annotations[0];
ok(oa1 && oa1.a[0] === 100 && oa1.a[1] === -200 && oa1.b[0] === 100 && oa1.b[1] === -200 && !one.warnings.some(w => w.kind === 'bad_item'), '文字說明只有一個點時用 x1、y1 當位置');
const dimOne = G.fromWhiteboard({}, [{ id: 'm', cat: 'dim', x1: 1, y1: 2 }]);
ok(dimOne.scene.meta.annotations.length === 0 && dimOne.warnings.some(w => w.kind === 'bad_item'), '尺寸線缺終點仍略過並列 warning');
const nomg = G.fromWhiteboard({}, [
  { id: 'a', cat: 'wall', x1: 0, y1: 0, x2: 2, y2: 0 },
  { id: 'd', cat: 'door', x1: 2, y1: 0, x2: 3, y2: 0 },
  { id: 'b', cat: 'wall', x1: 3, y1: 0.1, x2: 5, y2: 0.1 }
]);
ok(nomg.scene.walls.length === 2 && !nomg.warnings.some(w => w.kind === 'merged_wall'), '不共線（差 10 公分）不併');
const sl = G.fromWhiteboard({}, [
  { id: 'w', cat: 'wall', x1: 0, y1: 0, x2: 4, y2: 3 },
  { id: 'd', cat: 'door', x1: 0.8, y1: 0.66, x2: 2.4, y2: 1.86 }
]);
const so = sl.scene.walls[0].openings;
ok(so.length === 1 && so[0].from === 103.5 && so[0].to === 303.5 && sl.warnings.some(w => w.kind === 'door_offset'), '斜牆上偏 4 到 6 公分的門投影到牆上並列偏移（' + (so[0] && so[0].from) + '、' + (so[0] && so[0].to) + '）');
const sp = G.fromWhiteboard({}, [
  { id: 'a', cat: 'wall', x1: 0, y1: 0, x2: 2, y2: 0 },
  { id: 'b', cat: 'wall', x1: 2, y1: 0, x2: 4, y2: 0.1 },
  { id: 'd', cat: 'door', x1: 1.5, y1: 0, x2: 3, y2: 0.05 }
]);
const oa = sp.scene.walls.find(w => w.id === 'w_a').openings, ob = sp.scene.walls.find(w => w.id === 'w_b').openings;
ok(oa.length === 1 && ob.length === 1 && oa[0].from === 150 && oa[0].to === 200 && oa[0].noJamb.join() === 'to' && ob[0].from === 0 && Math.abs(ob[0].to - 100) <= 1 && ob[0].noJamb.join() === 'from' && sp.warnings.some(w => w.kind === 'door_split'), '一樘門跨兩道牆各得一段、接縫 noJamb');
// 牆線基準 center 與 face
const base = [{ id: 'w', cat: 'wall', x1: 0, y1: 0, x2: 4, y2: 0 }, { id: 'o', cat: 'open', x1: 0, y1: 0, x2: 4, y2: 2 }];
const c1 = G.fromWhiteboard({}, base).scene.walls[0], f1 = G.fromWhiteboard({}, base, { wallLine: 'face' }).scene.walls[0];
ok(c1.a[1] === 0 && f1.a[1] === 10 && f1.b[1] === 10, 'face 時牆中心線往遠離地板的一側退半個牆厚（' + f1.a[1] + '）');
const f2 = G.fromWhiteboard({}, [{ id: 'w', cat: 'wall', x1: 0, y1: 0, x2: 4, y2: 0 }], { wallLine: 'face' });
ok(f2.scene.walls[0].a[1] === 0 && f2.warnings.some(w => w.kind === 'wall_line_center'), '沒有地板區域時維持中心線並列 warning');
const wb2 = G.fromWhiteboard({ name: 'x' }, [{ cat: 'wall', x1: 0, y1: 0, x2: 1, y2: 0 }, { cat: 'low', x1: 0, y1: 2, x2: 1, y2: 2 }], { wallHeight: 260, railHeight: 100, railThick: { low: 12 } });
ok(wb2.scene.walls[0].h === 260 && wb2.scene.railings[0].h === 100 && wb2.scene.railings[0].thick === 12 && wb2.scene.walls[0].id === 'w1', '預設值可傳入、沒有原 id 時依序編號');
ok(JSON.stringify(wb2.scene.floor) === JSON.stringify([[0, -200], [100, -200], [100, 0], [0, 0]]) && wb2.needs.some(n => n.ref === 'floor'), '沒有區域時地板用所有物件外框');
ok(G.fromWhiteboard({}, [{ cat: 'wall', x1: 0.123, y1: 0, x2: 1, y2: 0 }]).scene.walls[0].a[0] === 12.5, '座標四捨五入到 0.5 公分');

// 場景範圍
const b = G.sceneBounds(Object.assign({}, scene, { views: [{ eye: [100, -300, 120], plan: true }, { eye: [0, -900, 0], plan: false }] }));
ok(b.minY === -300 && b.maxY === 222.5, 'sceneBounds 含視點、不含 plan:false 的視點');

console.log('通過 ' + pass + '，失敗 ' + fail);
process.exit(fail ? 1 : 0);
