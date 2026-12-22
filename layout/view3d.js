import * as THREE from 'three';

const COL = {
  floor: 0x55575b, surface: 0xcdb89c, zone: 0x8fa27f, wall: 0xece6da, frame: 0x34343a,
  rail: 0x8a6a52, glass: 0xb8d4e0, block: 0xd8d0c2, pot: 0x5e4939, soil: 0x3a3028,
  trunk: 0x6b5644, leaf: [0x5c8c46, 0x4f7f3f, 0x6a9550, 0x587f44], grass: 0x8c9a58, mat: 0x6f9a52,
  sel: 0x1b1a17, warn: 0xb85a3d, sky: 0xbfd2de
};

function lambert(color, extra) {
  return new THREE.MeshLambertMaterial(Object.assign({ color }, extra || {}));
}

const PROFILES = {
  bowl: [[0, 0], [0.62, 0], [0.8, 0.15], [0.95, 0.45], [1, 0.75], [0.97, 0.96], [0.93, 1], [0.88, 1], [0.88, 0.93]],
  egg: [[0, 0], [0.5, 0], [0.78, 0.12], [0.97, 0.4], [1, 0.6], [0.9, 0.85], [0.78, 1], [0.72, 1], [0.72, 0.94]],
  taper: [[0, 0], [0.75, 0], [1, 1], [0.92, 1], [0.92, 0.95]],
  cylinder: [[0, 0], [1, 0], [1, 1], [0.92, 1], [0.92, 0.95]]
};
const SOIL = { bowl: [0.88, 0.93], egg: [0.72, 0.94], taper: [0.92, 0.95], cylinder: [0.92, 0.95] };

function box(group, mat, cx, cy, cz, lx, ly, lz, angle) {
  if (lx <= 0.01 || ly <= 0.01 || lz <= 0.01) return;
  const m = new THREE.Mesh(new THREE.BoxGeometry(lx, ly, lz), mat);
  m.position.set(cx, cy, cz);
  m.rotation.z = angle || 0;
  group.add(m);
}

function flatPoly(group, poly, z, mat) {
  if (!poly || poly.length < 3) return;
  const shape = new THREE.Shape(poly.map(p => new THREE.Vector2(p[0], p[1])));
  const m = new THREE.Mesh(new THREE.ShapeGeometry(shape), mat);
  m.position.z = z;
  group.add(m);
}

function buildWall(group, w, mats) {
  const dx = w.b[0] - w.a[0], dy = w.b[1] - w.a[1], L = Math.hypot(dx, dy);
  if (L < 0.1) return;
  const ux = dx / L, uy = dy / L, ang = Math.atan2(dy, dx), t = w.thick || 20, H = w.h || 280;
  const at = (s, len, z0, z1, depth, mat) => {
    const c = s + len / 2;
    box(group, mat || mats.wall, w.a[0] + ux * c, w.a[1] + uy * c, (z0 + z1) / 2, len, depth || t, z1 - z0, ang);
  };
  const ops = (w.openings || []).map(o => ({
    o, from: Math.max(0, Math.min(o.from, o.to)), to: Math.min(L, Math.max(o.from, o.to)),
    sill: Math.max(0, o.sill || 0), head: Math.min(H, o.head || H)
  })).sort((a, b) => a.from - b.from);
  if (!ops.some(op => op.from < t)) at(-t / 2, t / 2, 0, H);
  if (!ops.some(op => op.to > L - t)) at(L, t / 2, 0, H);
  let s = 0;
  ops.forEach(op => {
    if (op.from > s) at(s, op.from - s, 0, H);
    const len = op.to - op.from;
    if (op.sill > 0) at(op.from, len, 0, op.sill);
    if (op.head < H) at(op.from, len, op.head, H);
    const f = op.o.frame || 0, fd = t * 0.55;
    if (f > 0) {
      const skip = op.o.noJamb || [];
      if (skip.indexOf('from') < 0) at(op.from, f, op.sill, op.head, fd, mats.frame);
      if (skip.indexOf('to') < 0) at(op.to - f, f, op.sill, op.head, fd, mats.frame);
      at(op.from, len, op.sill, op.sill + f, fd, mats.frame);
      at(op.from, len, op.head - f, op.head, fd, mats.frame);
    }
    (op.o.mullions || []).forEach(m => {
      if (m > op.from && m < op.to) at(m - 2.5, 5, op.sill, op.head, fd * 0.8, mats.frame);
    });
    (op.o.transoms || []).forEach(z => {
      if (z > op.sill && z < op.head) at(op.from, len, z - 2.5, z + 2.5, fd * 0.8, mats.frame);
    });
    s = Math.max(s, op.to);
  });
  if (s < L) at(s, L - s, 0, H);
}

function buildRailing(group, r, mats) {
  const dx = r.b[0] - r.a[0], dy = r.b[1] - r.a[1], L = Math.hypot(dx, dy);
  if (L < 0.1) return;
  const ang = Math.atan2(dy, dx), H = r.h || 110, t = r.thick || 5;
  if (r.glass) {
    box(group, mats.glass, (r.a[0] + r.b[0]) / 2, (r.a[1] + r.b[1]) / 2, H / 2, L, Math.max(1.5, t), H, ang);
    box(group, mats.frame, (r.a[0] + r.b[0]) / 2, (r.a[1] + r.b[1]) / 2, H + 2, L, Math.max(4, t), 4, ang);
  } else {
    box(group, mats.rail, (r.a[0] + r.b[0]) / 2, (r.a[1] + r.b[1]) / 2, H / 2, L, t, H, ang);
  }
}

function potMesh(scene, pot, typeOf) {
  const g = new THREE.Group();
  const pt = typeOf(pot.type), R = pt.d / 2, H = pt.h, shape = PROFILES[pt.shape] ? pt.shape : 'cylinder';
  const pts = PROFILES[shape].map(p => new THREE.Vector2(p[0] * R, p[1] * H));
  const lathe = new THREE.LatheGeometry(pts, 36);
  lathe.rotateX(Math.PI / 2);
  g.add(new THREE.Mesh(lathe, lambert(COL.pot, { side: THREE.DoubleSide })));
  const sr = SOIL[shape][0] * R, sz = SOIL[shape][1] * H;
  const soil = new THREE.Mesh(new THREE.CircleGeometry(sr, 32), lambert(COL.soil));
  soil.position.z = sz;
  g.add(soil);
  const pl = pot.plant || {}, form = pl.form || '', idn = String(pot.id).split('').reduce((a, c) => a + c.charCodeAt(0), 0);
  const leaf = COL.leaf[idn % COL.leaf.length];
  const top = Math.max(Number(pl.h) || 0, sz + 4), w = Math.max(Number(pl.w) || pt.d * 0.8, 10);
  if (form === 'tree') {
    const trunkTop = sz + (top - sz) * 0.45;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 3.5, trunkTop - sz + 10, 10), lambert(COL.trunk));
    trunk.rotation.x = Math.PI / 2;
    trunk.position.z = (sz + trunkTop + 10) / 2;
    g.add(trunk);
    const crownBot = sz + (top - sz) * 0.3, ch = top - crownBot;
    const crown = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), lambert(leaf, { transparent: true, opacity: 0.82 }));
    crown.scale.set(w / 2, w / 2, ch / 2);
    crown.position.z = crownBot + ch / 2;
    g.add(crown);
  } else if (form === 'shrub') {
    const ch = top - sz + 6;
    const s = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), lambert(leaf));
    s.scale.set(w / 2, w / 2, ch / 2);
    s.position.z = sz - 6 + ch / 2;
    g.add(s);
  } else if (form === 'grass') {
    const ch = top - sz;
    const c = new THREE.Mesh(new THREE.CylinderGeometry(w / 2, Math.min(w * 0.18, sr), ch, 20), lambert(COL.grass));
    c.rotation.x = Math.PI / 2;
    c.position.z = sz + ch / 2;
    g.add(c);
  } else if (form === 'mat') {
    const ch = Math.max(3, top - sz);
    const s = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), lambert(COL.mat));
    s.rotation.x = Math.PI / 2;
    s.scale.set(Math.max(w / 2, sr + 2), ch, Math.max(w / 2, sr + 2));
    s.position.z = sz;
    g.add(s);
  }
  const ring = new THREE.Mesh(new THREE.RingGeometry(R + 3, R + 8, 40), new THREE.MeshBasicMaterial({ color: COL.sel, side: THREE.DoubleSide }));
  ring.position.z = 0.6;
  ring.visible = false;
  ring.name = 'ring';
  g.add(ring);
  return g;
}

function disposeTree(obj) {
  obj.traverse(o => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => m.dispose());
  });
}

export function create3D(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(COL.sky);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8270, 1.8));
  scene.add(new THREE.AmbientLight(0xffffff, 1.1));
  const sun = new THREE.DirectionalLight(0xffffff, 1.4);
  sun.position.set(-300, -500, 900);
  scene.add(sun);
  const staticGroup = new THREE.Group(), potGroup = new THREE.Group();
  scene.add(staticGroup, potGroup);
  renderer.localClippingEnabled = true;
  // 只裁掉建築（牆、欄杆、物件），盆和植栽不裁，跟出圖時只藏屋頂的做法一致。
  const cut = new THREE.Plane(new THREE.Vector3(0, 0, -1), 1e6);
  const archMat = (color, extra) => lambert(color, Object.assign({ clippingPlanes: [cut], clipShadows: false }, extra || {}));
  const mats = {
    wall: archMat(COL.wall, { side: THREE.DoubleSide }), frame: archMat(COL.frame), rail: archMat(COL.rail), block: archMat(COL.block),
    glass: archMat(COL.glass, { transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide })
  };
  let sc = null, typeOf = () => ({ d: 40, h: 40, shape: 'cylinder' });
  const cache = new Map();
  const cam = new THREE.PerspectiveCamera(60, 1.6, 5, 8000);
  cam.up.set(0, 0, 1);
  let cssW = 0, cssH = 0;

  function setScene(s, potTypeFn) {
    sc = s;
    typeOf = potTypeFn;
    staticGroup.children.slice().forEach(c => { staticGroup.remove(c); disposeTree(c); });
    cache.forEach(c => { potGroup.remove(c.mesh); disposeTree(c.mesh); });
    cache.clear();
    (s.surfaces || []).forEach(f => flatPoly(staticGroup, f.poly, (f.z || 0) - 0.3, lambert(f.color ? new THREE.Color(f.color) : COL.surface, { side: THREE.DoubleSide })));
    flatPoly(staticGroup, s.floor, 0, lambert(COL.floor, { side: THREE.DoubleSide }));
    (s.zones || []).forEach(z => flatPoly(staticGroup, z.poly, 0.3, lambert(z.color ? new THREE.Color(z.color) : COL.zone, { side: THREE.DoubleSide })));
    (s.walls || []).forEach(w => buildWall(staticGroup, w, mats));
    (s.railings || []).forEach(r => buildRailing(staticGroup, r, mats));
    (s.blocks || []).forEach(b => box(staticGroup, b.color ? archMat(new THREE.Color(b.color)) : mats.block, b.x, b.y, (b.z || 0) + b.h / 2, b.w, b.d, b.h, (b.rot || 0) * Math.PI / 180));
  }

  function setPots(pots, selectedId, warnIds) {
    const seen = new Set();
    pots.forEach(p => {
      const key = p.type + '|' + JSON.stringify(p.plant || {});
      let c = cache.get(p.id);
      if (!c || c.key !== key) {
        if (c) { potGroup.remove(c.mesh); disposeTree(c.mesh); }
        c = { key, mesh: potMesh(sc, p, typeOf) };
        cache.set(p.id, c);
        potGroup.add(c.mesh);
      }
      c.mesh.position.set(p.x, p.y, 0);
      const ring = c.mesh.getObjectByName('ring'), warn = warnIds && warnIds.has(p.id);
      ring.visible = p.id === selectedId || !!warn;
      ring.material.color.setHex(warn ? COL.warn : COL.sel);
      seen.add(p.id);
    });
    cache.forEach((c, id) => { if (!seen.has(id)) { potGroup.remove(c.mesh); disposeTree(c.mesh); cache.delete(id); } });
  }

  function setSize(w, h) {
    cssW = w; cssH = h;
    renderer.setSize(w, h, false);
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';
  }

  // parts: [{view, x, y, w, h}]，座標是畫布上的 CSS 像素（y 從上往下）
  function render(parts) {
    renderer.setScissorTest(true);
    parts.forEach(pt => {
      const v = pt.view, y = cssH - pt.y - pt.h;
      renderer.setViewport(pt.x, y, pt.w, pt.h);
      renderer.setScissor(pt.x, y, pt.w, pt.h);
      cam.fov = v.fov || 60;
      cam.aspect = pt.w / pt.h;
      cam.position.set(v.eye[0], v.eye[1], v.eye[2]);
      cam.lookAt(v.target[0], v.target[1], v.target[2]);
      cam.updateProjectionMatrix();
      cut.constant = v.cutAbove != null ? Number(v.cutAbove) : 1e6;
      renderer.render(scene, cam);
    });
    renderer.setScissorTest(false);
  }

  return { setScene, setPots, setSize, render, renderer };
}
