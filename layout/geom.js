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
    (scene.marks || []).forEach(function (m) { add(m.a); add(m.b); });
    ((scene.meta && scene.meta.annotations) || []).forEach(function (an) { if (an.a) add(an.a); if (an.b) add(an.b); });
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
  // board = {id?, name, t, bg?}；items = 陣列或以 id 為鍵的物件，每筆 {id?, cat, x1, y1, x2, y2, label, t, real?, realW?, realH?}
  // opts：wallHeight、wallThick、railHeight、railThick（數字或 {low, grille, glass}）、sill、head、colHeight、wallLine（'center'|'face'）
  function fromWhiteboard(board, items, opts) {
    board = board || {};
    items = items || board.items || [];
    opts = opts || {};
    var list = Array.isArray(items) ? items.slice() : Object.keys(items).map(function (k) { return Object.assign({ id: k }, items[k]); });
    function pick(v, d) { return v != null ? v : d; }
    var RT = { low: 15, grille: 8, glass: 6 };
    if (opts.railThick != null) {
      if (typeof opts.railThick === 'object') ['low', 'grille', 'glass'].forEach(function (k) { if (opts.railThick[k] != null) RT[k] = opts.railThick[k]; });
      else RT = { low: opts.railThick, grille: opts.railThick, glass: opts.railThick };
    }
    var D = {
      wallHeight: pick(opts.wallHeight, 300), wallThick: pick(opts.wallThick, 20), railHeight: pick(opts.railHeight, 110),
      sill: pick(opts.sill, 0), head: pick(opts.head, 210), colHeight: pick(opts.colHeight, pick(opts.wallHeight, 300))
    };
    var wallLine = opts.wallLine === 'face' ? 'face' : 'center';
    var TOL = 3, DOOR_TOL = 10, REAL_TOL = 5;
    var warnings = [], needs = [];
    var scene = {
      version: 1, name: board.name || '白板匯入', units: 'cm', floor: [], surfaces: [], walls: [], railings: [],
      blocks: [], zones: [], marks: [], views: [], potTypes: [], pots: [], rules: {},
      meta: { source: 'whiteboard', boardT: board.t == null ? null : board.t, annotations: [] }
    };
    if (board.id != null && board.id !== '') scene.meta.boardId = String(board.id);
    function X(v) { return roundHalf(Number(v) * 100); }
    function Y(v) { return roundHalf(-Number(v) * 100); }
    function num(v) { return v != null && v !== '' && isFinite(Number(v)); }
    function dist(p, q) { return hypot(q[0] - p[0], q[1] - p[1]); }
    function nm(o, fallback) { return o.label ? String(o.label) : fallback; }
    var seq = {};
    function makeId(prefix, src) {
      if (src != null && src !== '') return prefix + '_' + String(src);
      seq[prefix] = (seq[prefix] || 0) + 1;
      return prefix + seq[prefix];
    }
    function need(ref, label, fields, text) { needs.push({ ref: ref, label: label, fields: fields, text: text }); }
    function realLine(o, obj, drawn) {
      if (num(o.real)) {
        var real = roundHalf(Number(o.real) * 100);
        obj.real = { len: real };
        if (Math.abs(real - drawn) > REAL_TOL) warnings.push({ kind: 'real_mismatch', ref: obj.id, text: obj.id + (o.label ? '（' + o.label + '）' : '') + ' 畫的長度 ' + drawn + '，輸入尺寸 ' + real + '，差 ' + roundHalf(real - drawn) + ' 公分', drawn: drawn, real: real });
      } else {
        obj.approx = true;
        need(obj.id, obj.name || '', ['size'], obj.id + ' 尺寸未確認（白板上是「約」）');
      }
    }
    function realRect(o, obj, w, d) {
      var any = false;
      [['w', 'realW', w, '寬'], ['d', 'realH', d, '深']].forEach(function (f) {
        if (!num(o[f[1]])) return;
        any = true;
        var real = roundHalf(Number(o[f[1]]) * 100);
        obj.real = obj.real || {};
        obj.real[f[0]] = real;
        if (Math.abs(real - f[2]) > REAL_TOL) warnings.push({ kind: 'real_mismatch', ref: obj.id, text: obj.id + (o.label ? '（' + o.label + '）' : '') + ' 畫的' + f[3] + ' ' + f[2] + '，輸入尺寸 ' + real + '，差 ' + roundHalf(real - f[2]) + ' 公分', drawn: f[2], real: real });
      });
      if (!num(o.realW) || !num(o.realH)) {
        obj.approx = true;
        need(obj.id, obj.name || '', ['size'], obj.id + ' 尺寸未確認（白板上是「約」）');
      }
      return any;
    }

    var lines = [], doors = [], areas = [], xs = [], ys = [], seenSrc = {};
    list.forEach(function (o, order) {
      // 白板的文字說明存成兩點同一位置；萬一只有一個點，就用 x1、y1 當位置。
      if (o && String(o.cat) === 'note' && num(o.x1) && num(o.y1) && (!num(o.x2) || !num(o.y2))) o = Object.assign({}, o, { x2: o.x1, y2: o.y1 });
      if (!o || !num(o.x1) || !num(o.y1) || !num(o.x2) || !num(o.y2)) {
        warnings.push({ kind: 'bad_item', text: '有一筆座標不完整，已略過', srcId: o && o.id != null ? o.id : null });
        return;
      }
      var cat = String(o.cat || ''), a = [X(o.x1), Y(o.y1)], b = [X(o.x2), Y(o.y2)], src = o.id == null || o.id === '' ? null : String(o.id);
      if (src != null) {
        if (seenSrc[src]) {
          seenSrc[src]++;
          var dup = src + '_' + seenSrc[src];
          while (seenSrc[dup]) dup += '_' + seenSrc[src];
          warnings.push({ kind: 'dup_id', srcId: src, text: '白板有兩筆以上物件的 id 都是 ' + src + '，第 ' + seenSrc[src] + ' 筆改用 ' + dup });
          src = dup;
          seenSrc[dup] = 1;
        } else seenSrc[src] = 1;
      }
      var isLine = ['wall', 'low', 'grille', 'glass', 'door', 'dim'].indexOf(cat) >= 0;
      if (isLine && dist(a, b) < 0.5) {
        warnings.push({ kind: 'zero_length', srcId: src, text: '有一條長度為 0 的線（' + cat + (o.label ? '，' + o.label : '') + '），已略過' });
        return;
      }
      if (cat !== 'dim' && cat !== 'note' && cat !== '') { xs.push(a[0], b[0]); ys.push(a[1], b[1]); }
      if (cat === 'wall') lines.push({ cat: cat, o: o, src: src, a: a, b: b, srcIds: src ? [src] : [], segs: 1, order: order, ops: [] });
      else if (cat === 'low' || cat === 'grille' || cat === 'glass') lines.push({ cat: cat, o: o, src: src, a: a, b: b });
      else if (cat === 'door') doors.push({ o: o, src: src, a: a, b: b, used: false });
      else if (cat === 'col' || cat === 'cov' || cat === 'open' || cat === 'plant') {
        var x0 = Math.min(a[0], b[0]), x1 = Math.max(a[0], b[0]), y0 = Math.min(a[1], b[1]), y1 = Math.max(a[1], b[1]);
        var rw = roundHalf(x1 - x0), rd = roundHalf(y1 - y0), poly = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], obj;
        if (cat === 'col') {
          obj = { id: makeId('b', src), name: nm(o, '柱子'), x: roundHalf((x0 + x1) / 2), y: roundHalf((y0 + y1) / 2), w: rw, d: rd, h: D.colHeight };
          scene.blocks.push(obj);
          need(obj.id, obj.name, ['h'], obj.id + ' 柱高用預設值');
        } else if (cat === 'plant') {
          obj = { id: makeId('z', src), name: nm(o, '植栽區'), poly: poly };
          scene.zones.push(obj);
        } else {
          obj = { id: makeId('s', src), name: nm(o, cat === 'cov' ? '有頂區' : '露天區'), poly: poly, z: 0 };
          if (cat === 'cov') obj.covered = true;
          scene.surfaces.push(obj);
          areas.push([x0, y0, x1, y1]);
        }
        if (src) obj.srcId = src;
        realRect(o, obj, rw, rd);
      } else if (cat === 'dim' || cat === 'note') {
        var an = { cat: cat, label: o.label == null ? '' : String(o.label), a: a, b: b };
        if (src) { an.srcId = src; an.id = makeId('n', src); }
        if (o.t != null) an.t = o.t;
        if (cat === 'dim') {
          var drawnD = roundHalf(dist(a, b));
          if (num(o.real)) an.real = roundHalf(Number(o.real) * 100); else an.approx = true;
          var lv = parseLen(an.label), actual = an.real != null ? an.real : drawnD;
          if (lv != null && Math.abs(lv - actual) > REAL_TOL) warnings.push({ kind: 'dim_label_mismatch', srcId: src, text: '尺寸線「' + an.label + '」跟' + (an.real != null ? '輸入尺寸 ' : '畫的長度 ') + actual + ' 公分差 ' + roundHalf(lv - actual) + ' 公分' });
        }
        scene.meta.annotations.push(an);
      } else {
        warnings.push({ kind: 'unknown_cat', srcId: src, text: '不認得的種類「' + cat + '」，已略過' });
      }
    });

    var walls = lines.filter(function (l) { return l.cat === 'wall'; });
    function offLine(p, a, b) {
      var dx = b[0] - a[0], dy = b[1] - a[1], L = hypot(dx, dy) || 1;
      return Math.abs((p[0] - a[0]) * dy - (p[1] - a[1]) * dx) / L;
    }
    function along(p, a, b) {
      var dx = b[0] - a[0], dy = b[1] - a[1], L = hypot(dx, dy) || 1;
      return ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L;
    }
    function lenOf(l) { return dist(l.a, l.b); }

    // (a) 牆、門、牆首尾相接且共線：併成一道牆，門成為這道牆的開口。
    // 兩道牆的遠端必須在門的兩側（a 端那道在門起點之前、b 端那道在門終點之後），否則不併。
    var merged = true;
    while (merged) {
      merged = false;
      for (var i = 0; i < doors.length && !merged; i++) {
        var d = doors[i];
        if (d.used || d.noMerge) continue;
        var DLm = dist(d.a, d.b), ends = [d.a, d.b], hit = [null, null];
        walls.forEach(function (w) {
          if (offLine(w.a, d.a, d.b) > TOL || offLine(w.b, d.a, d.b) > TOL || offLine(d.a, w.a, w.b) > TOL || offLine(d.b, w.a, w.b) > TOL) return;
          ends.forEach(function (e, k) {
            if (hit[k]) return;
            var far = dist(w.a, e) <= TOL ? w.b : dist(w.b, e) <= TOL ? w.a : null;
            if (!far) return;
            var t = along(far, d.a, d.b);
            if (k === 0 ? t <= TOL : t >= DLm - TOL) hit[k] = { w: w, far: far };
          });
        });
        if (hit[0] && hit[1] && hit[0].w !== hit[1].w) {
          var first = hit[0].w.order <= hit[1].w.order ? 0 : 1, F = hit[first], S2 = hit[1 - first];
          var na = F.far, nb = S2.far, A = F.w, B = S2.w;
          var LL = dist(na, nb), s0 = along(d.a, na, nb), s1 = along(d.b, na, nb);
          var lo = Math.max(0, Math.min(s0, s1)), hi = Math.min(LL, Math.max(s0, s1));
          if (hi - lo > 0.5) {
            var nw = { cat: 'wall', o: A.o, src: A.src, a: na, b: nb, srcIds: A.srcIds.concat(B.srcIds), segs: A.segs + B.segs, order: A.order, ops: A.ops.concat(B.ops, [{ d: d, pa: d.a, pb: d.b }]) };
            walls.splice(walls.indexOf(A), 1);
            walls.splice(walls.indexOf(B), 1);
            walls.push(nw);
            d.used = true;
            merged = true;
            warnings.push({ kind: 'merged_wall', text: '牆 ' + (A.src || '?') + '、開口 ' + (d.src || '?') + '、牆 ' + (B.src || '?') + ' 首尾共線，併成一道牆（開口上方畫門楣）' });
          } else {
            d.noMerge = true;
            warnings.push({ kind: 'merge_rejected', srcId: d.src, text: '開口 ' + (d.src || '?') + ' 兩端貼著牆，但併起來開口長度不成立，改用一般方式對牆' });
          }
        } else if (hit[0] || hit[1]) {
          // 一端貼著牆但另一端沒有符合條件的牆：照一般方式對牆
          d.noMerge = true;
        }
      }
    }

    // (b)(c) 其餘的門：兩端點到牆線都在 10 公分內就對上；跨兩道牆時各給一段
    doors.forEach(function (d) {
      if (d.used) return;
      var DL = dist(d.a, d.b), cands = [];
      walls.forEach(function (w) {
        var o1 = offLine(d.a, w.a, w.b), o2 = offLine(d.b, w.a, w.b);
        if (o1 > DOOR_TOL || o2 > DOOR_TOL) return;
        var L = lenOf(w), s0 = along(d.a, w.a, w.b), s1 = along(d.b, w.a, w.b);
        var lo = Math.max(0, Math.min(s0, s1)), hi = Math.min(L, Math.max(s0, s1));
        if (hi - lo <= 0.5) return;
        var t0 = (lo - s0) / (s1 - s0), t1 = (hi - s0) / (s1 - s0);
        cands.push({ w: w, off: Math.max(o1, o2), lo: lo, hi: hi, L: L, t: [Math.min(t0, t1), Math.max(t0, t1)], s0: s0, s1: s1 });
      });
      cands.sort(function (p, q) { return p.off - q.off; });
      var taken = [], parts = [];
      cands.forEach(function (c) {
        if (taken.some(function (t) { return c.t[0] < t[1] - 0.01 && c.t[1] > t[0] + 0.01; })) return;
        taken.push(c.t);
        parts.push(c);
      });
      if (!parts.length) {
        var mk = { id: makeId('m', d.src), cat: 'door', name: nm(d.o, '開口'), a: d.a, b: d.b };
        if (d.src) mk.srcId = d.src;
        realLine(d.o, mk, roundHalf(DL));
        scene.marks.push(mk);
        warnings.push({ kind: 'door_no_wall', ref: mk.id, text: '開口 ' + mk.id + (d.o.label ? '（' + d.o.label + '）' : '') + ' 找不到共線的牆（兩端離牆線 ' + DOOR_TOL + ' 公分內），先留成獨立記號' });
        return;
      }
      var cover = parts.reduce(function (s, c) { return s + (c.t[1] - c.t[0]); }, 0);
      if (cover < 1 - TOL / DL) warnings.push({ kind: 'door_partial', srcId: d.src, text: '開口 ' + (d.src || '?') + ' 只有部分落在牆上（約 ' + Math.round(cover * 100) + '%），其餘沒轉' });
      parts.forEach(function (c) {
        if (c.off > TOL) warnings.push({ kind: 'door_offset', srcId: d.src, text: '開口 ' + (d.src || '?') + ' 離牆線偏 ' + roundHalf(c.off) + ' 公分，已投影到牆上' });
        var noJamb = [];
        if (parts.length > 1) {
          if (c.lo <= TOL) noJamb.push('from');
          if (c.hi >= c.L - TOL) noJamb.push('to');
        }
        c.w.ops.push({ d: d, pa: null, lo: c.lo, hi: c.hi, noJamb: noJamb, part: parts.length > 1 });
      });
      if (parts.length > 1) warnings.push({ kind: 'door_split', srcId: d.src, text: '開口 ' + (d.src || '?') + ' 跨 ' + parts.length + ' 道牆，拆成各自一段' });
    });

    // 牆線基準：face 時往遠離地板重心的一側退半個牆厚
    var cen = null;
    if (areas.length) {
      var cx = 0, cy = 0, ca = 0;
      areas.forEach(function (r) { var ar = (r[2] - r[0]) * (r[3] - r[1]) || 1; cx += (r[0] + r[2]) / 2 * ar; cy += (r[1] + r[3]) / 2 * ar; ca += ar; });
      cen = [cx / ca, cy / ca];
    }
    if (wallLine === 'face' && !cen) warnings.push({ kind: 'wall_line_center', text: '沒有露天或有頂區，無法判斷牆外側，牆線先當中心線' });
    function shift(l, t) {
      if (wallLine !== 'face' || !cen) return [l.a, l.b];
      var dx = l.b[0] - l.a[0], dy = l.b[1] - l.a[1], L = hypot(dx, dy), nx = -dy / L, ny = dx / L;
      var m = [(l.a[0] + l.b[0]) / 2, (l.a[1] + l.b[1]) / 2], s = ((cen[0] - m[0]) * nx + (cen[1] - m[1]) * ny) > 0 ? -1 : 1, k = s * t / 2;
      return [[roundHalf(l.a[0] + nx * k), roundHalf(l.a[1] + ny * k)], [roundHalf(l.b[0] + nx * k), roundHalf(l.b[1] + ny * k)]];
    }

    walls.forEach(function (l) {
      var ab = shift(l, D.wallThick);
      var w = { id: makeId('w', l.src), name: nm(l.o, '外牆'), a: ab[0], b: ab[1], thick: D.wallThick, h: D.wallHeight, openings: [] };
      if (l.src) w.srcId = l.src;
      if (l.segs > 1 && l.srcIds.length) w.srcIds = l.srcIds;
      if (l.segs > 1) {
        w.approx = true;
        need(w.id, w.name, ['size'], w.id + ' 由多段併成，長度請確認');
      } else realLine(l.o, w, roundHalf(dist(l.a, l.b)));
      need(w.id, w.name, ['h', 'thick'], w.id + ' 牆高與牆厚用預設值');
      var L = dist(l.a, l.b);
      l.ops.forEach(function (op, j) {
        var lo, hi;
        if (op.pa) { var s0 = along(op.pa, l.a, l.b), s1 = along(op.pb, l.a, l.b); lo = Math.max(0, Math.min(s0, s1)); hi = Math.min(L, Math.max(s0, s1)); }
        else { lo = op.lo; hi = op.hi; }
        var d = op.d, oid = w.id + '_o_' + (d.src != null ? d.src : String(j + 1));
        if (w.openings.some(function (x) { return x.id === oid; })) oid += '_' + (j + 1);
        var o = { id: oid, name: nm(d.o, '開口'), kind: 'door', from: roundHalf(lo), to: roundHalf(hi), sill: D.sill, head: D.head };
        if (d.src) o.srcId = d.src;
        if (op.noJamb && op.noJamb.length) o.noJamb = op.noJamb;
        if (op.part) { o.approx = true; } else realLine(d.o, o, roundHalf(dist(d.a, d.b)));
        w.openings.push(o);
        need(o.id, o.name, ['kind', 'sill', 'head'], o.id + ' 門或窗、窗台高、開口頂高用預設值');
      });
      w.openings.sort(function (p, q) { return p.from - q.from; });
      scene.walls.push(w);
    });
    lines.filter(function (l) { return l.cat !== 'wall'; }).forEach(function (l) {
      var t = RT[l.cat], ab = shift(l, t);
      var r = { id: makeId('r', l.src), name: nm(l.o, l.cat === 'glass' ? '玻璃欄杆' : l.cat === 'grille' ? '格柵圍籬' : '矮牆欄杆'), kind: l.cat, a: ab[0], b: ab[1], thick: t, h: D.railHeight };
      if (l.src) r.srcId = l.src;
      if (l.cat === 'glass') r.glass = true;
      realLine(l.o, r, roundHalf(dist(l.a, l.b)));
      scene.railings.push(r);
      need(r.id, r.name, ['h', 'thick'], r.id + ' 高度與厚度用預設值');
    });

    var fx = areas.length ? [] : xs, fy = areas.length ? [] : ys;
    areas.forEach(function (r) { fx.push(r[0], r[2]); fy.push(r[1], r[3]); });
    if (areas.length > 1) warnings.push({ kind: 'floor_bbox', text: '有 ' + areas.length + ' 個露天或有頂區，地板先用它們的外框，請確認' });
    if (fx.length) {
      var mnx = Math.min.apply(null, fx), mxx = Math.max.apply(null, fx), mny = Math.min.apply(null, fy), mxy = Math.max.apply(null, fy);
      scene.floor = [[mnx, mny], [mxx, mny], [mxx, mxy], [mnx, mxy]];
    }
    if (!areas.length) need('floor', '地板', ['floor'], '沒有露天或有頂區，地板先用所有物件的外框');
    if (board.bg && num(board.bg.x) && num(board.bg.y) && num(board.bg.w)) {
      var ar = num(board.bg.ar) && Number(board.bg.ar) > 0 ? Number(board.bg.ar) : 0.75;
      scene.underlay = { src: '', bgId: board.bg.id == null ? null : board.bg.id, x0: X(board.bg.x), x1: X(Number(board.bg.x) + Number(board.bg.w)), y1: Y(board.bg.y), y0: Y(Number(board.bg.y) + Number(board.bg.w) * ar), opacity: 0.55 };
      need('underlay', '底圖', ['src'], '底圖網址要另外指定');
    }
    need('views', '視角', ['views'], '白板沒有視點，要補 views');
    need('potTypes', '盆型與盆', ['potTypes', 'pots'], '白板沒有盆型與盆，要補 potTypes 與 pots');
    return { scene: scene, warnings: warnings, needs: needs };
  }

  // 尺寸線文字轉公分：「5.0m」「500cm」「1200mm」「3.2」（沒寫單位時 50 以下當公尺、以上當公分）。讀不出數字回傳 null。
  function parseLen(s) {
    var m = String(s == null ? '' : s).replace(/,/g, '').match(/(-?\d+(?:\.\d+)?)\s*(mm|cm|m|公分|公尺|米)?/i);
    if (!m) return null;
    var v = Number(m[1]), u = (m[2] || '').toLowerCase();
    if (u === 'mm') return roundHalf(v / 10);
    if (u === 'cm' || u === '公分') return roundHalf(v);
    if (u === 'm' || u === '公尺' || u === '米') return roundHalf(v * 100);
    return roundHalf(v <= 50 ? v * 100 : v);
  }

  // 視點在平面上的水平視角（場景 fov 是垂直視角，畫面比例固定 aspect）。
  function horizontalFov(fovDeg, aspect) {
    var v = fovDeg * Math.PI / 180;
    return 2 * Math.atan(Math.tan(v / 2) * aspect) * 180 / Math.PI;
  }

  // 點選盆：落點在可按半徑內的盆裡，選圓心最近的那一盆（可按範圍重疊時不看誰後畫）。
  // radiusOf(pot) 回傳該盆可按半徑；都不在範圍內回傳 null。
  function pickPot(pots, pt, radiusOf) {
    var best = null, bestD = Infinity;
    (pots || []).forEach(function (p) {
      var d = hypot(pt[0] - p.x, pt[1] - p.y);
      if (d <= radiusOf(p) && d < bestD) { best = p.id; bestD = d; }
    });
    return best;
  }

  // 盆編號要畫在盆裡還是盆外：盆的螢幕直徑放不下編號就畫在外面。
  function labelPlacement(rPx, fontPx, chars) {
    var need = fontPx * (0.62 * Math.max(1, chars || 1) + 0.5);
    return rPx * 2 >= need ? 'in' : 'out';
  }

  return {
    pickPot: pickPot, labelPlacement: labelPlacement,
    roundHalf: roundHalf, snapTo: snapTo, segClosest: segClosest, pointInPoly: pointInPoly,
    circlePolyGap: circlePolyGap, circleInsideMargin: circleInsideMargin, wallDir: wallDir, wallPoly: wallPoly,
    rectCorners: rectCorners, potType: potType, potRadius: potRadius, wallAlongPoint: wallAlongPoint,
    keepClearPoly: keepClearPoly, measurePot: measurePot, measureAll: measureAll,
    worldToScreen: worldToScreen, screenToWorld: screenToWorld, sceneBounds: sceneBounds,
    cleanPot: cleanPot, potsKey: potsKey, diffNote: diffNote, validHash: validHash,
    fromWhiteboard: fromWhiteboard, parseLen: parseLen, horizontalFov: horizontalFov
  };
});
