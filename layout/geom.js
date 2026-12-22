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

  // 公尺座標的物件清單轉成場景（公分）。輸入格式見 SCENE_FORMAT 說明。
  function fromMeters(items, opts) {
    opts = opts || {};
    var k = 100, out = { walls: [], railings: [], blocks: [], zones: [] }, n = { wall: 0, railing: 0, block: 0, zone: 0 };
    function pt(p) { return [roundHalf(p[0] * k), roundHalf(p[1] * k)]; }
    function m(v, d) { return v == null || v === '' ? d : roundHalf(Number(v) * k); }
    (items || []).forEach(function (it) {
      var kind = String(it.kind || '').toLowerCase();
      if (kind === 'wall') {
        n.wall++;
        out.walls.push({
          id: it.id || 'w' + n.wall, name: it.name || '', a: pt(it.a), b: pt(it.b),
          thick: m(it.thick, opts.wallThick || 20), h: m(it.h, opts.wallHeight || 280),
          openings: (it.openings || []).map(function (o, i) {
            var r = { id: o.id || 'o' + n.wall + '_' + (i + 1), name: o.name || '', kind: o.kind === 'door' ? 'door' : 'window', from: m(o.from, 0), to: m(o.to, 0), sill: m(o.sill, o.kind === 'door' ? 0 : 90), head: m(o.head, 210) };
            if (o.frame != null) r.frame = m(o.frame, 0);
            return r;
          })
        });
      } else if (kind === 'railing' || kind === 'glassrailing') {
        n.railing++;
        var r = { id: it.id || 'r' + n.railing, name: it.name || '', a: pt(it.a), b: pt(it.b), thick: m(it.thick, 5), h: m(it.h, 110) };
        if (it.glass || kind === 'glassrailing') r.glass = true;
        out.railings.push(r);
      } else if (kind === 'column' || kind === 'block') {
        n.block++;
        var b = { id: it.id || 'b' + n.block, name: it.name || (kind === 'column' ? '柱子' : ''), x: m(it.x, 0), y: m(it.y, 0), w: m(it.w, 30), d: it.d != null ? m(it.d, 30) : m(it.w, 30), h: m(it.h, 280) };
        if (it.rot) b.rot = Number(it.rot);
        if (it.z) b.z = m(it.z, 0);
        out.blocks.push(b);
      } else if (kind === 'zone') {
        n.zone++;
        out.zones.push({ id: it.id || 'z' + n.zone, name: it.name || '植栽區', poly: (it.poly || []).map(pt) });
      }
    });
    return out;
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
    fromMeters: fromMeters, horizontalFov: horizontalFov
  };
});
