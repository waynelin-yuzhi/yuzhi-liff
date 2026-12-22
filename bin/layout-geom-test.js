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

// 公尺清單轉場景
const conv = G.fromMeters([
  { kind: 'wall', a: [0, 0], b: [6, 0], thick: 0.2, h: 2.8, openings: [{ kind: 'door', from: 1.5, to: 3.3, head: 2.2 }] },
  { kind: 'railing', a: [0, 2.2], b: [6, 2.2], h: 1.1, glass: true },
  { kind: 'column', x: 5.85, y: 0.15, w: 0.3 },
  { kind: 'zone', name: '植栽區', poly: [[0.1, 1.5], [2.3, 1.5], [2.3, 2.1]] }
]);
ok(conv.walls[0].b[0] === 600 && conv.walls[0].thick === 20 && conv.walls[0].h === 280, '牆轉公分');
ok(conv.walls[0].openings[0].from === 150 && conv.walls[0].openings[0].sill === 0 && conv.walls[0].openings[0].head === 220, '門開口轉公分');
ok(conv.railings[0].glass === true && conv.railings[0].h === 110 && conv.railings[0].a[1] === 220, '玻璃欄杆');
ok(conv.blocks[0].x === 585 && conv.blocks[0].w === 30 && conv.blocks[0].d === 30 && conv.blocks[0].h === 280, '柱子預設深度與高度');
ok(conv.zones[0].poly[2][1] === 210 && conv.zones[0].name === '植栽區', '植栽區');

// 場景範圍
const b = G.sceneBounds(Object.assign({}, scene, { views: [{ eye: [100, -300, 120], plan: true }, { eye: [0, -900, 0], plan: false }] }));
ok(b.minY === -300 && b.maxY === 222.5, 'sceneBounds 含視點、不含 plan:false 的視點');

console.log('通過 ' + pass + '，失敗 ' + fail);
process.exit(fail ? 1 : 0);
