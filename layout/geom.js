(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.LayoutGeom = api;
})(this, function () {
  'use strict';

  function roundHalf(v) { return Math.round(Number(v) * 2) / 2; }
  function snapTo(v, step) { return step > 0 ? Math.round(Number(v) / step) * step : roundHalf(v); }
  function hypot(x, y) { return Math.sqrt(x * x + y * y); }

  function segClosest(p, a, b) {
    var dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy;
    var t = L2 > 0 ? ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2 : 0;
    t = Math.max(0, Math.min(1, t));
    var q = [a[0] + dx * t, a[1] + dy * t];
    return { d: hypot(p[0] - q[0], p[1] - q[1]), q: q, t: t };
  }

  function pointInPoly(p, poly) {
    var inside = false;
    for (var i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      var xi = poly[i][0], yi = poly[i][1], xj = poly[j][0], yj = poly[j][1];
      if (((yi > p[1]) !== (yj > p[1])) && (p[0] < (xj - xi) * (p[1] - yi) / (yj - yi) + xi)) inside = !inside;
    }
    return inside;
  }

  function polyEdgeClosest(p, poly) {
    var best = null;
    for (var i = 0; i < poly.length; i++) {
      var c = segClosest(p, poly[i], poly[(i + 1) % poly.length]);
      if (!best || c.d < best.d) best = c;
    }
    return best;
  }

  // 圓（盆）跟多邊形的淨距：圓完全在外為正，碰到或壓進去為負。
  function circlePolyGap(p, r, poly) {
    var c = polyEdgeClosest(p, poly);
    if (pointInPoly(p, poly)) return { gap: -(c.d + r), q: c.q };
    return { gap: c.d - r, q: c.q };
  }

  // 圓在多邊形內時，離邊界的餘裕；負值代表有一部分超出。
  function circleInsideMargin(p, r, poly) {
    var c = polyEdgeClosest(p, poly);
    if (!pointInPoly(p, poly)) return -(c.d + r);
    return c.d - r;
  }

  function wallDir(w) {
    var dx = w.b[0] - w.a[0], dy = w.b[1] - w.a[1], L = hypot(dx, dy) || 1;
    return { ux: dx / L, uy: dy / L, L: L };
  }

  function rectCorners(cx, cy, w, d, rotDeg) {
    var a = (rotDeg || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), hw = w / 2, hd = d / 2;
    return [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(function (v) {
      return [cx + v[0] * c - v[1] * s, cy + v[0] * s + v[1] * c];
    });
  }

  function wallPoly(w) {
    var u = wallDir(w), t = (w.thick || 0) / 2, nx = -u.uy * t, ny = u.ux * t;
    return [[w.a[0] + nx, w.a[1] + ny], [w.b[0] + nx, w.b[1] + ny], [w.b[0] - nx, w.b[1] - ny], [w.a[0] - nx, w.a[1] - ny]];
  }

  function potType(scene, typeId) {
    var list = (scene && scene.potTypes) || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === typeId) return list[i];
    return { id: typeId, name: String(typeId || ''), d: 40, h: 40, shape: 'cylinder' };
  }
  function potRadius(scene, pot) { return potType(scene, pot.type).d / 2; }

  function wallAlongPoint(w, s) {
    var u = wallDir(w);
    return [w.a[0] + u.ux * s, w.a[1] + u.uy * s];
  }

  // keepClear 可寫多邊形，或寫成「沿某道牆 from 到 to、寬 width」的走道，這裡統一轉成多邊形。
  function keepClearPoly(scene, k) {
    if (k.poly && k.poly.length >= 3) return k.poly;
    var w = null, walls = scene.walls || [];
    for (var i = 0; i < walls.length; i++) if (walls[i].id === k.wall) w = walls[i];
    if (!w) return null;
    var u = wallDir(w), side = k.side === 'right' ? -1 : 1;
    var nx = -u.uy * side, ny = u.ux * side, t = (w.thick || 0) / 2, W = Number(k.width) || 0;
    var p0 = wallAlongPoint(w, k.from), p1 = wallAlongPoint(w, k.to);
    return [
      [p0[0] + nx * t, p0[1] + ny * t], [p1[0] + nx * t, p1[1] + ny * t],
      [p1[0] + nx * (t + W), p1[1] + ny * (t + W)], [p0[0] + nx * (t + W), p0[1] + ny * (t + W)]
    ];
  }

  function nearestSegGap(p, r, items) {
    var best = null;
    (items || []).forEach(function (it) {
      var c = segClosest(p, it.a, it.b), g = c.d - (it.thick || 0) / 2 - r;
      if (!best || g < best.gap) {
        var k = c.d > 0 ? ((it.thick || 0) / 2) / c.d : 0;
        best = { id: it.id, name: it.name || '', gap: g, q: [c.q[0] + (p[0] - c.q[0]) * k, c.q[1] + (p[1] - c.q[1]) * k] };
      }
    });
    return best;
  }

  function measurePot(scene, pots, idx) {
    var pot = pots[idx], r = potRadius(scene, pot), p = [pot.x, pot.y], rules = scene.rules || {};
    var out = { id: pot.id, r: r, wall: null, railing: null, pot: null, block: null, zones: [], inFloor: null, warn: [] };
    out.wall = nearestSegGap(p, r, scene.walls);
    out.railing = nearestSegGap(p, r, scene.railings);
    pots.forEach(function (o, j) {
      if (j === idx) return;
      var ro = potRadius(scene, o), dd = hypot(o.x - p[0], o.y - p[1]), g = dd - r - ro;
      if (!out.pot || g < out.pot.gap) {
        var ux = dd > 0 ? (o.x - p[0]) / dd : 1, uy = dd > 0 ? (o.y - p[1]) / dd : 0;
        out.pot = { id: o.id, label: o.label, gap: g, from: [p[0] + ux * r, p[1] + uy * r], q: [o.x - ux * ro, o.y - uy * ro] };
      }
    });
    (scene.blocks || []).forEach(function (b) {
      var poly = rectCorners(b.x, b.y, b.w, b.d, b.rot), c = circlePolyGap(p, r, poly);
      if (!out.block || c.gap < out.block.gap) out.block = { id: b.id, name: b.name || '', gap: c.gap, q: c.q };
    });
    if (scene.floor && scene.floor.length >= 3) out.inFloor = circleInsideMargin(p, r, scene.floor);
    (rules.keepClear || []).forEach(function (k) {
      var poly = keepClearPoly(scene, k);
      if (!poly) return;
      var c = circlePolyGap(p, r, poly);
      out.zones.push({ name: k.name || '保留通道', gap: c.gap, q: c.q, min: Number(k.min) || 0 });
    });

    var minWall = Number(rules.minWallGap) || 0, minRail = Number(rules.minRailGap) || 0, minPot = Number(rules.minPotGap) || 0, TOL = 0.01;
    // 表格、量測線與全部檢查都讀這裡的 bad，判斷標準只有一套。
    if (out.wall) out.wall.bad = out.wall.gap < minWall - TOL;
    if (out.railing) out.railing.bad = out.railing.gap < minRail - TOL;
    if (out.pot) out.pot.bad = out.pot.gap < 0 || out.pot.gap < minPot - TOL;
    if (out.block) out.block.bad = out.block.gap < 0;
    out.floorBad = out.inFloor != null && out.inFloor < -TOL;
    out.zones.forEach(function (z) { z.bad = z.gap < z.min - TOL; });
    if (out.floorBad) out.warn.push({ kind: 'floor', text: '超出地板' });
    if (out.wall && out.wall.bad) out.warn.push({ kind: 'wall', text: out.wall.gap < 0 ? '壓到牆' : '離牆不足 ' + minWall });
    if (out.railing && out.railing.bad) out.warn.push({ kind: 'railing', text: out.railing.gap < 0 ? '壓到欄杆' : '離欄杆不足 ' + minRail });
    if (out.pot && out.pot.gap < 0) out.warn.push({ kind: 'pot', text: '跟 ' + out.pot.label + ' 號重疊' });
    else if (out.pot && out.pot.bad) out.warn.push({ kind: 'pot', text: '跟 ' + out.pot.label + ' 號太近' });
    if (out.block && out.block.bad) out.warn.push({ kind: 'block', text: '壓到' + (out.block.name || '物件') });
    out.zones.forEach(function (z) {
      if (z.bad) out.warn.push({ kind: 'zone', text: '佔到' + z.name });
    });
    return out;
  }

  function measureAll(scene, pots) {
    return pots.map(function (_, i) { return measurePot(scene, pots, i); });
  }

  // 平面座標（y 向上）跟螢幕座標（y 向下）互換。view = {minX, maxY, scale}
  function worldToScreen(view, x, y) { return [(x - view.minX) * view.scale, (view.maxY - y) * view.scale]; }
  function screenToWorld(view, sx, sy) { return [sx / view.scale + view.minX, view.maxY - sy / view.scale]; }

  function sceneBounds(scene) {
    var xs = [], ys = [];
    function add(p) { xs.push(p[0]); ys.push(p[1]); }
    (scene.floor || []).forEach(add);
    (scene.walls || []).forEach(function (w) { add(w.a); add(w.b); });
    (scene.railings || []).forEach(function (w) { add(w.a); add(w.b); });
    (scene.zones || []).forEach(function (z) { (z.poly || []).forEach(add); });
    (scene.views || []).forEach(function (v) { if (v.plan !== false) add(v.eye); });
    (scene.pots || []).forEach(function (p) { add([p.x, p.y]); });
    if (!xs.length) return { minX: 0, minY: 0, maxX: 100, maxY: 100 };
    return { minX: Math.min.apply(null, xs), minY: Math.min.apply(null, ys), maxX: Math.max.apply(null, xs), maxY: Math.max.apply(null, ys) };
  }

  function cleanPot(p) {
    var o = { id: String(p.id), label: String(p.label == null ? p.id : p.label), type: String(p.type || ''), x: roundHalf(p.x), y: roundHalf(p.y) };
    if (p.rot != null && p.rot !== '') o.rot = Number(p.rot) || 0;
    if (p.plant && typeof p.plant === 'object') {
      var pl = {};
      ['name', 'form'].forEach(function (k) { if (p.plant[k] != null && p.plant[k] !== '') pl[k] = String(p.plant[k]); });
      ['h', 'w'].forEach(function (k) { if (p.plant[k] != null && p.plant[k] !== '') pl[k] = Number(p.plant[k]); });
      o.plant = pl;
    }
    if (p.note) o.note = String(p.note);
    return o;
  }

  function potsKey(pots) { return JSON.stringify((pots || []).map(cleanPot)); }

  // 存檔備註：列出跟上一版比移動過的盆。
  function diffNote(before, after) {
    var map = {};
    (before || []).forEach(function (p) { map[p.id] = p; });
    var moved = [], added = [], removed = [], kept = {};
    (after || []).forEach(function (p) { kept[p.id] = true; });
    (before || []).forEach(function (p) { if (!kept[p.id]) removed.push(p.label); });
    (after || []).forEach(function (p) {
      var o = map[p.id];
      if (!o) added.push(p.label);
      else if (roundHalf(o.x) !== roundHalf(p.x) || roundHalf(o.y) !== roundHalf(p.y) || o.type !== p.type) moved.push(p.label);
    });
    var parts = [];
    if (moved.length) parts.push('移動 ' + moved.join('、') + ' 號');
    if (added.length) parts.push('新增 ' + added.join('、') + ' 號');
    if (removed.length) parts.push('移除 ' + removed.join('、') + ' 號');
    return parts.join('；') || '位置沒變';
  }

  function validHash(h) { return /^[0-9a-f]{24,64}$/.test(String(h || '')); }

  // 尺寸白板（公尺、y 向下）轉成場景（公分、y 向上）。回傳 {scene, warnings, needs}。
  // board = {name, t, bg?}；items = [{cat, x1, y1, x2, y2, label, t, real?, realW?, realH?}]
  function fromWhiteboard(board, items, opts) {
    board = board || {};
    items = items || board.items || [];
    opts = opts || {};
    var D = {
      wallHeight: opts.wallHeight != null ? opts.wallHeight : 300,
      wallThick: opts.wallThick != null ? opts.wallThick : 20,
      railHeight: opts.railHeight != null ? opts.railHeight : 110,
      railThick: opts.railThick != null ? opts.railThick : 5,
      sill: opts.sill != null ? opts.sill : 0,
      head: opts.head != null ? opts.head : 210,
      colHeight: opts.colHeight != null ? opts.colHeight : (opts.wallHeight != null ? opts.wallHeight : 300)
    };
    var TOL = 3, REAL_TOL = 5;
    var warnings = [], needs = [];
    var scene = {
      version: 1, name: board.name || '白板匯入', units: 'cm', floor: [], surfaces: [], walls: [], railings: [],
      blocks: [], zones: [], marks: [], views: [], potTypes: [], pots: [], rules: {},
      meta: { source: 'whiteboard', boardT: board.t == null ? null : board.t, annotations: [] }
    };
    function X(v) { return roundHalf(Number(v) * 100); }
    function Y(v) { return roundHalf(-Number(v) * 100); }
    function num(v) { return v != null && v !== '' && isFinite(Number(v)); }
    function name(it, fallback) { return it.label ? String(it.label) : fallback; }
    function realCheck(it, obj, what, drawn, key, ref) {
      if (!num(it[key])) return;
      var real = roundHalf(Number(it[key]) * 100);
      obj.real = obj.real || {};
      obj.real[what] = real;
      if (Math.abs(real - drawn) > REAL_TOL) {
        warnings.push({ kind: 'real_mismatch', ref: ref, text: ref + (it.label ? '（' + it.label + '）' : '') + ' 畫的' + (what === 'len' ? '長度' : what === 'w' ? '寬' : '深') + ' ' + drawn + '，輸入尺寸 ' + real + '，差 ' + roundHalf(real - drawn) + ' 公分', drawn: drawn, real: real });
      }
    }
    var count = {}, doors = [], areas = [], xs = [], ys = [];
    function nextId(prefix) { count[prefix] = (count[prefix] || 0) + 1; return prefix + count[prefix]; }
    items.forEach(function (it) {
      if (!it || !num(it.x1) || !num(it.y1) || !num(it.x2) || !num(it.y2)) {
        warnings.push({ kind: 'bad_item', text: '有一筆座標不完整，已略過', item: it });
        return;
      }
      var cat = String(it.cat || ''), a = [X(it.x1), Y(it.y1)], b = [X(it.x2), Y(it.y2)];
      var lenDrawn = roundHalf(hypot(b[0] - a[0], b[1] - a[1]));
      if (cat !== 'dim' && cat !== 'note') { xs.push(a[0], b[0]); ys.push(a[1], b[1]); }
      if (cat === 'wall') {
        var w = { id: nextId('w'), name: name(it, '外牆'), a: a, b: b, thick: D.wallThick, h: D.wallHeight, openings: [] };
        realCheck(it, w, 'len', lenDrawn, 'real', w.id);
        scene.walls.push(w);
        needs.push({ ref: w.id, label: w.name, fields: ['h', 'thick'], text: w.id + ' 牆高與牆厚用預設值' });
      } else if (cat === 'low' || cat === 'grille' || cat === 'glass') {
        var r = { id: nextId('r'), name: name(it, cat === 'glass' ? '玻璃欄杆' : cat === 'grille' ? '格柵圍籬' : '矮牆欄杆'), kind: cat, a: a, b: b, thick: D.railThick, h: D.railHeight };
        if (cat === 'glass') r.glass = true;
        realCheck(it, r, 'len', lenDrawn, 'real', r.id);
        scene.railings.push(r);
        needs.push({ ref: r.id, label: r.name, fields: ['h'], text: r.id + ' 高度用預設值' });
      } else if (cat === 'door') {
        doors.push({ it: it, a: a, b: b, len: lenDrawn });
      } else if (cat === 'col' || cat === 'cov' || cat === 'open' || cat === 'plant') {
        var x0 = Math.min(a[0], b[0]), x1 = Math.max(a[0], b[0]), y0 = Math.min(a[1], b[1]), y1 = Math.max(a[1], b[1]);
        var rw = roundHalf(x1 - x0), rd = roundHalf(y1 - y0), poly = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], obj;
        if (cat === 'col') {
          obj = { id: nextId('b'), name: name(it, '柱子'), x: roundHalf((x0 + x1) / 2), y: roundHalf((y0 + y1) / 2), w: rw, d: rd, h: D.colHeight };
          scene.blocks.push(obj);
          needs.push({ ref: obj.id, label: obj.name, fields: ['h'], text: obj.id + ' 柱高用預設值' });
        } else if (cat === 'plant') {
          obj = { id: nextId('z'), name: name(it, '植栽區'), poly: poly };
          scene.zones.push(obj);
        } else {
          obj = { id: nextId('s'), name: name(it, cat === 'cov' ? '有頂區' : '露天區'), poly: poly, z: 0 };
          if (cat === 'cov') obj.covered = true;
          scene.surfaces.push(obj);
          areas.push([x0, y0, x1, y1]);
        }
        realCheck(it, obj, 'w', rw, 'realW', obj.id);
        realCheck(it, obj, 'd', rd, 'realH', obj.id);
      } else if (cat === 'dim' || cat === 'note') {
        var an = { cat: cat, label: it.label == null ? '' : it.label, a: a, b: b };
        if (it.t != null) an.t = it.t;
        if (num(it.real)) an.real = roundHalf(Number(it.real) * 100);
        scene.meta.annotations.push(an);
      } else {
        warnings.push({ kind: 'unknown_cat', text: '不認得的種類「' + cat + '」，已略過', item: it });
      }
    });
    doors.forEach(function (d) {
      var best = null;
      scene.walls.forEach(function (w) {
        var u = wallDir(w);
        var off = function (p) { return Math.abs((p[0] - w.a[0]) * u.uy - (p[1] - w.a[1]) * u.ux); };
        if (off(d.a) > TOL || off(d.b) > TOL) return;
        var s0 = (d.a[0] - w.a[0]) * u.ux + (d.a[1] - w.a[1]) * u.uy, s1 = (d.b[0] - w.a[0]) * u.ux + (d.b[1] - w.a[1]) * u.uy;
        var lo = Math.min(s0, s1), hi = Math.max(s0, s1);
        if (hi < -TOL || lo > u.L + TOL) return;
        var ov = Math.min(hi, u.L) - Math.max(lo, 0);
        if (!best || ov > best.ov) best = { w: w, lo: Math.max(0, lo), hi: Math.min(u.L, hi), ov: ov };
      });
      if (best && best.ov > 0) {
        var w = best.w, o = { id: w.id + '_o' + (w.openings.length + 1), name: name(d.it, '開口'), kind: 'door', from: roundHalf(best.lo), to: roundHalf(best.hi), sill: D.sill, head: D.head };
        realCheck(d.it, o, 'len', d.len, 'real', o.id);
        w.openings.push(o);
        needs.push({ ref: o.id, label: o.name, fields: ['kind', 'sill', 'head'], text: o.id + ' 門或窗、窗台高、開口頂高用預設值' });
      } else {
        var mk = { id: nextId('m'), cat: 'door', name: name(d.it, '開口'), a: d.a, b: d.b };
        realCheck(d.it, mk, 'len', d.len, 'real', mk.id);
        scene.marks.push(mk);
        warnings.push({ kind: 'door_no_wall', ref: mk.id, text: '開口 ' + mk.id + (d.it.label ? '（' + d.it.label + '）' : '') + ' 找不到共線重疊的牆（容差 ' + TOL + ' 公分），先留成獨立記號' });
      }
    });
    scene.walls.forEach(function (w) { w.openings.sort(function (p, q) { return p.from - q.from; }); });
    var fx = areas.length ? [] : xs, fy = areas.length ? [] : ys;
    areas.forEach(function (r) { fx.push(r[0], r[2]); fy.push(r[1], r[3]); });
    if (areas.length > 1) warnings.push({ kind: 'floor_bbox', text: '有 ' + areas.length + ' 個露天或有頂區，地板先用它們的外框，請確認' });
    if (fx.length) {
      var mnx = Math.min.apply(null, fx), mxx = Math.max.apply(null, fx), mny = Math.min.apply(null, fy), mxy = Math.max.apply(null, fy);
      scene.floor = [[mnx, mny], [mxx, mny], [mxx, mxy], [mnx, mxy]];
    }
    if (!areas.length) needs.push({ ref: 'floor', label: '地板', fields: ['floor'], text: '沒有露天或有頂區，地板先用所有物件的外框' });
    if (board.bg && num(board.bg.x) && num(board.bg.y) && num(board.bg.w)) {
      var ar = num(board.bg.ar) ? Number(board.bg.ar) : 1;
      scene.underlay = { src: '', bgId: board.bg.id == null ? null : board.bg.id, x0: X(board.bg.x), x1: X(Number(board.bg.x) + Number(board.bg.w)), y1: Y(board.bg.y), y0: Y(Number(board.bg.y) + Number(board.bg.w) * ar), opacity: 0.5 };
      needs.push({ ref: 'underlay', label: '底圖', fields: ['src'], text: '底圖網址要另外指定' });
    }
    needs.push({ ref: 'views', label: '視角', fields: ['views'], text: '白板沒有視點，要補 views' });
    needs.push({ ref: 'potTypes', label: '盆型與盆', fields: ['potTypes', 'pots'], text: '白板沒有盆型與盆，要補 potTypes 與 pots' });
    return { scene: scene, warnings: warnings, needs: needs };
  }

  // 視點在平面上的水平視角（場景 fov 是垂直視角，畫面比例固定 aspect）。
  function horizontalFov(fovDeg, aspect) {
    var v = fovDeg * Math.PI / 180;
    return 2 * Math.atan(Math.tan(v / 2) * aspect) * 180 / Math.PI;
  }

  return {
    roundHalf: roundHalf, snapTo: snapTo, segClosest: segClosest, pointInPoly: pointInPoly,
    circlePolyGap: circlePolyGap, circleInsideMargin: circleInsideMargin, wallDir: wallDir, wallPoly: wallPoly,
    rectCorners: rectCorners, potType: potType, potRadius: potRadius, wallAlongPoint: wallAlongPoint,
    keepClearPoly: keepClearPoly, measurePot: measurePot, measureAll: measureAll,
    worldToScreen: worldToScreen, screenToWorld: screenToWorld, sceneBounds: sceneBounds,
    cleanPot: cleanPot, potsKey: potsKey, diffNote: diffNote, validHash: validHash,
    fromWhiteboard: fromWhiteboard, horizontalFov: horizontalFov
  };
});
