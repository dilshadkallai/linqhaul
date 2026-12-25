// The world: one cyan container, from the pit to the sea. Units are metres.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const C = { navy: '#0b1440', ink: '#050c31', blue: '#26346f', mid: '#3e528c', sky: '#5a70a8', road: '#6c80a6', steel: '#8297b2', grey: '#afc0d2', pale: '#d3dee9', white: '#ffffff', mist: '#edf4f7', cyan: '#2af6ff', deep: '#0e1845' };
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const ease = v => v * v * (3 - 2 * v);
const lerp = (a, b, k) => a + (b - a) * k;
const span = (t, a, b) => ease(clamp((t - a) / (b - a)));
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

// Collects simple shapes into one mesh, coloured per vertex
class Kit {
  parts = [];
  add(geo, color, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    g.deleteAttribute('uv');
    g.applyMatrix4(new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(1, 1, 1)));
    const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(a, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    this.parts.push(g);
    return this;
  }
  box(w, h, d, color, x = 0, y = 0, z = 0, ry = 0) { return this.add(new THREE.BoxGeometry(w, h, d), color, x, y + h / 2, z, ry); }
  cyl(r1, r2, h, color, x, y, z, seg = 18) { return this.add(new THREE.CylinderGeometry(r1, r2, h, seg), color, x, y + h / 2, z); }
  wheel(r, w, x, y, z) { this.add(new THREE.CylinderGeometry(r, r, w, 16), C.ink, x, y, z, 0, Math.PI / 2); return this.add(new THREE.CylinderGeometry(r * .45, r * .45, w + .06, 10), C.steel, x, y, z, 0, Math.PI / 2); }
  geometry() { return mergeGeometries(this.parts); }
}

export function createWorld(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(C.ink);
  scene.fog = new THREE.Fog(C.ink, 150, 420);
  const camera = new THREE.PerspectiveCamera(26, 1, 5, 900);

  const hemi = new THREE.HemisphereLight('#ffffff', '#b9c8dc', 1.6);
  const sun = new THREE.DirectionalLight('#ffffff', 2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -75, right: 75, top: 75, bottom: -75, near: 10, far: 320 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.12;
  scene.add(hemi, sun, sun.target);

  const paint = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const build = (kit, parent = scene, cast = true, receive = true) => {
    const m = new THREE.Mesh(kit.geometry(), paint);
    m.castShadow = cast; m.receiveShadow = receive;
    parent.add(m);
    return m;
  };
  const group = (parent = scene) => { const g = new THREE.Group(); parent.add(g); return g; };

  /* ---------- Ground: one flat colour that is also the sky, plus soft shadows ---------- */
  const PIT = 36, QUAY = 392;
  const land = new THREE.Shape([new THREE.Vector2(-900, -900), new THREE.Vector2(QUAY, -900), new THREE.Vector2(QUAY, 900), new THREE.Vector2(-900, 900)]);
  const hole = new THREE.Path();
  for (let i = 0; i <= 14; i++) { const a = -i / 14 * Math.PI * 2; hole[i ? 'lineTo' : 'moveTo'](Math.cos(a) * PIT, Math.sin(a) * PIT); }
  land.holes.push(hole);
  const flat = new THREE.ShapeGeometry(land).rotateX(-Math.PI / 2);
  const ground = new THREE.Mesh(flat, new THREE.MeshBasicMaterial({ color: C.ink, fog: false }));
  const shade = new THREE.Mesh(flat, new THREE.ShadowMaterial({ color: '#0b1440', opacity: .16 }));
  shade.position.y = .03; shade.receiveShadow = true;
  scene.add(ground, shade);

  /* ---------- Pit ---------- */
  const DEPTH = 15, STEPS = 5;
  {
    const ringColors = ['#141f50', '#1c2960', '#253472', '#2e3f82', '#384a90', '#4358a0'];
    const kit = new Kit();
    const ring = (r1, y1, r2, y2, color) => kit.add(new THREE.LatheGeometry([new THREE.Vector2(r1, y1), new THREE.Vector2(r2, y2)], 14, Math.PI / 2), color);
    kit.add(new THREE.CircleGeometry(12.2, 14), ringColors[0], 0, -DEPTH, 0, 0, -Math.PI / 2);
    for (let k = 0; k < STEPS; k++) {
      const r = 12 + k * 4.6, y = -DEPTH + k * 3;
      ring(r, y, r + .8, y + 3, new THREE.Color(ringColors[k]).multiplyScalar(.78));
      ring(r + .8, y + 3, k === STEPS - 1 ? PIT + .1 : r + 4.6, y + 3 + (k === STEPS - 1 ? .02 : 0), ringColors[k + 1]);
    }
    const m = build(kit, scene, false, true);
    m.material = paint.clone(); m.material.side = THREE.DoubleSide;
    const rim = new Kit();
    rim.add(new THREE.RingGeometry(PIT - 1, PIT + .8, 14), '#5a70a8', 0, .05, 0, 0, -Math.PI / 2);
    build(rim, scene, false, true);
  }

  /* ---------- The haul road: a spiral out of the pit, then on to the railhead ---------- */
  const pts = [];
  {
    // the road must clear the terrace under its outer edge, so take the higher of the two and smooth it
    const N = 160, wall = r => { let y = -DEPTH; for (let k = 0; k < STEPS; k++) if (r > 11.4 + k * 4.6) y = -DEPTH + (k + 1) * 3; return y; };
    const rs = [], as = []; let ys = [];
    for (let i = 0; i <= N; i++) { const k = i / N; as.push(lerp(-2.62 * Math.PI, 0, k)); rs.push(lerp(7.6, PIT + .4, k * .85 + k * k * .15)); ys.push(wall(rs[i] + 3.6)); }
    for (let pass = 0; pass < 260; pass++) ys = ys.map((y, i) => i === 0 || i === N ? y : Math.max(wall(rs[i] + 3.3) - .02, (ys[i - 1] + ys[i + 1]) / 2));
    for (let i = 0; i <= N; i += 5) pts.push(V(Math.cos(as[i]) * rs[i], ys[i] + .14, Math.sin(as[i]) * rs[i]));
  }
  pts.push(V(39.5, .12, 9), V(47, .12, 16.5), V(60, .12, 18), V(80, .12, 18), V(110, .12, 18), V(140, .12, 18), V(168, .12, 18));
  const road = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  road.arcLengthDivisions = 1200;
  const uAtX = x => { let a = .5, b = 1; for (let i = 0; i < 30; i++) { const m = (a + b) / 2; road.getPointAt(m).x < x ? a = m : b = m; } return a; };
  const ribbon = (curve, half, color, lift, n, skirt = 0, from = 0, to = 1) => {
    const pos = [];
    let prev;
    for (let i = 0; i <= n; i++) {
      const u = lerp(from, to, i / n), p = curve.getPointAt(u), t = curve.getTangentAt(u);
      const s = V(-t.z, 0, t.x).normalize();
      const l = p.clone().addScaledVector(s, -half).setY(p.y + lift), r = p.clone().addScaledVector(s, half).setY(p.y + lift);
      if (prev) {
        const quad = (a, b, c, d) => pos.push(...a, ...b, ...c, ...a, ...c, ...d);
        quad(prev.l, prev.r, r, l);
        if (skirt) { const dn = v => v.clone().setY(v.y - skirt); quad(prev.r, dn(prev.r), dn(r), r); quad(dn(prev.l), prev.l, l, dn(l)); }
      }
      prev = { l, r };
    }
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    g.setAttribute('uv', new THREE.Float32BufferAttribute(pos.length / 3 * 2, 2));
    return new Kit().add(g, color);
  };
  const dbl = paint.clone(); dbl.side = THREE.DoubleSide;
  build(ribbon(road, 3.1, C.grey, 0, 420, 5), scene, false).material = dbl;
  build(ribbon(road, 2.7, C.road, .05, 420), scene, false).material = dbl;
  {
    const kit = new Kit(), len = road.getLength();
    for (let d = 3; d < len - 3; d += 5) { const u = d / len, p = road.getPointAt(u), t = road.getTangentAt(u); kit.add(new THREE.BoxGeometry(2, .04, .16), C.white, p.x, p.y + .1, p.z, -Math.atan2(t.z, t.x), 0, Math.atan2(t.y, Math.hypot(t.x, t.z))); }
    build(kit, scene, false);
  }

  /* ---------- Containers ---------- */
  const boxGeo = (() => {
    const k = new Kit().box(6.06, 2.59, 2.44, '#ffffff');
    for (let i = 0; i < 14; i++) for (const s of [-1, 1]) k.box(.17, 2.2, .07, '#c4cedb', -2.75 + i * .423, .2, s * 1.24);
    for (const z of [-.75, -.3, .3, .75]) k.box(.07, 2.3, .07, '#c4cedb', -3.05, .15, z);
    return k.geometry();
  })();
  const tones = [C.white, C.pale, C.grey, C.sky, C.mid, C.white, C.mid, C.blue];
  const stack = (list, parent = scene) => {
    const m = new THREE.InstancedMesh(boxGeo, paint, list.length), o = new THREE.Object3D();
    list.forEach((b, i) => { o.position.set(b.x, b.y, b.z); o.rotation.y = b.ry || 0; o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, new THREE.Color(b.c || tones[Math.floor(rnd() * tones.length)])); });
    m.castShadow = m.receiveShadow = true; m.frustumCulled = false;
    parent.add(m);
    return m;
  };
  const cyan = new THREE.MeshLambertMaterial({ color: C.cyan, vertexColors: true, flatShading: true, emissive: C.cyan, emissiveIntensity: .22 });
  const load = new THREE.Mesh(boxGeo, cyan);
  load.castShadow = true;
  scene.add(load);
  const glow = new THREE.PointLight(C.cyan, 0, 34, 1.4);
  scene.add(glow);

  /* ---------- Trucks ---------- */
  const DECK = 1.32;
  const truckGeo = (() => {
    const k = new Kit().box(9.6, .34, 2.1, C.navy, .75, .92).box(2.1, 2.55, 2.4, C.white, 4.75, .85).box(.5, .7, 2.3, C.pale, 5.95, .75)
      .box(.08, 1.05, 2.05, C.navy, 5.8, 2.05).box(1, .85, 2.46, C.navy, 5.1, 2.2).box(1.5, .5, 2.2, C.pale, 4.6, 3.4);
    for (const x of [-2.6, -1.55, -.5, 3.1, 5.2]) for (const z of [-.95, .95]) k.wheel(.52, .42, x, .52, z);
    for (const z of [-.8, .8]) k.box(.06, .22, .4, '#fff6cf', 6.22, 1, z);
    return k.geometry();
  })();
  const beam = new THREE.MeshBasicMaterial({ color: '#dff6ff', vertexColors: true, transparent: true, opacity: .2, depthWrite: false, side: THREE.DoubleSide, fog: false, blending: THREE.AdditiveBlending });
  const beamGeo = new THREE.ConeGeometry(2.4, 13, 24, 6, true).rotateZ(Math.PI / 2).translate(12.6, .9, 0);
  { // bright at the lamps, gone at the far end
    const p = beamGeo.attributes.position, c = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) c.fill(clamp(1 - (p.getX(i) - 6.1) / 13), i * 3, i * 3 + 3);
    beamGeo.setAttribute('color', new THREE.BufferAttribute(c, 3));
  }
  const makeTruck = (color, parent = scene) => {
    const g = group(parent), m = new THREE.Mesh(truckGeo, paint);
    m.castShadow = m.receiveShadow = true;
    g.add(m, new THREE.Mesh(beamGeo, beam));
    if (color) { const b = stack([{ x: 0, y: DECK, z: 0, c: color }], g); b.receiveShadow = false; }
    return g;
  };
  const basis = new THREE.Matrix4();
  const LANE_OFF = 1.36, uA = uAtX(47), uB = uAtX(62);
  const onRoad = (g, u, down = false) => {
    const p = road.getPointAt(clamp(u)), t = road.getTangentAt(clamp(u)), side = V(-t.z, 0, t.x).normalize(), up = side.clone().cross(t).negate().normalize();
    if (up.y < 0) up.negate();
    g.quaternion.setFromRotationMatrix(basis.makeBasis(t, up, t.clone().cross(up)));
    g.position.copy(p).addScaledVector(side, down ? LANE_OFF : -LANE_OFF * (1 - span(u, uA, uB))); g.position.y += .1;
    if (down) g.rotateY(Math.PI);
  };
  const truck = makeTruck(null);
  // empties on their way down to queue at the shovel: [where they stop, where they start, seconds]
  const empties = [[.05, .3, 17], [.09, .47, 25], [.13, .64, 34], [.17, .74, 44]].map(way => ({ g: makeTruck(null), way }));
  const followers = [C.white, C.sky, C.pale].map(c => makeTruck(c));

  /* ---------- Excavator ---------- */
  const digger = group(); digger.position.set(-3.4, -DEPTH, 5.2); digger.rotation.y = .5;
  build(new Kit().box(4.6, .9, .8, C.ink, 0, 0, -1.3).box(4.6, .9, .8, C.ink, 0, 0, 1.3).box(2.6, .4, 2, C.navy, 0, .7), digger);
  const house = group(digger);
  build(new Kit().box(3.8, 1.7, 2.7, C.white, -.4, 1.15).box(1.3, 1.5, 1.1, C.pale, 1, 1.5, .8).box(.06, 1, .9, C.navy, 1.67, 1.85, .8).box(1.2, .7, 2.5, C.grey, -1.9, 2.85), house);
  const boom = group(house); boom.position.set(1.3, 2, -.4);
  build(new Kit().add(new THREE.BoxGeometry(6, .62, .6), C.white, 2.9, 0, 0), boom);
  const stick = group(boom); stick.position.set(5.8, 0, 0);
  build(new Kit().add(new THREE.BoxGeometry(4.2, .46, .5), C.pale, 1.9, 0, 0), stick);
  const bucket = group(stick); bucket.position.set(4, 0, 0);
  build(new Kit().box(1.3, 1.1, 1.5, C.grey, .3, -.6), bucket);
  {
    const k = new Kit();
    [[7, -5, 2.6], [5, -8, 1.9], [-8, -3, 2.2], [9.6, 1, 1.4]].forEach(([x, z, r]) => k.add(new THREE.ConeGeometry(r, r * .95, 7), '#3a4c92', x, -DEPTH + r * .47, z, rnd() * 3));
    build(k);
  }

  /* ---------- Night shift: floodlights, dust and the shape of the land ---------- */
  const night = group();
  const conesMat = new THREE.MeshBasicMaterial({ color: '#cfe6ff', vertexColors: true, transparent: true, opacity: .1, depthWrite: false, side: THREE.DoubleSide, fog: false, blending: THREE.AdditiveBlending });
  const lampMat = new THREE.MeshBasicMaterial({ color: '#ffffff', fog: false });
  {
    const k = new Kit(), H = 15, aim = V(0, -11, 0);
    for (const a of [.6, 1.5, 5]) {
      const x = Math.cos(a) * (PIT + 5.5), z = Math.sin(a) * (PIT + 5.5), head = V(x, H, z);
      k.box(2.6, .6, 2.6, C.mid, x, 0, z).box(.42, H, .42, C.steel, x, 0, z).box(3.4, .3, .5, C.grey, x, H - .9, z, -a + Math.PI / 2);
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.2, .3), lampMat);
      lamp.position.copy(head); lamp.lookAt(aim); night.add(lamp);
      const L = 40, g = new THREE.CylinderGeometry(1.2, 13, L, 28, 8, true).translate(0, -L / 2, 0), p = g.attributes.position, c = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count; i++) c.fill(Math.pow(1 + p.getY(i) / L, 1.7), i * 3, i * 3 + 3); // fades with distance
      g.setAttribute('color', new THREE.BufferAttribute(c, 3));
      const cone = new THREE.Mesh(g, conesMat);
      cone.position.copy(head); cone.quaternion.setFromUnitVectors(V(0, -1, 0), aim.clone().sub(head).normalize());
      night.add(cone);
    }
    build(k, night);
  }
  const flood = new THREE.PointLight('#d8e8ff', 0, 75, 1.1); flood.position.set(0, 16, 0); night.add(flood);
  const lines = (() => { // contour lines, closer together where the ground is steep, fading into the dark
    const pos = [], col = [], near = new THREE.Color('#31428a'), dark = new THREE.Color(C.ink), c = new THREE.Color();
    for (let k = 0; k < 17; k++) {
      const r0 = PIT + 9 + k * 6 + k * k * .32, at = a => { const r = r0 * (1 + (.035 + k * .009) * Math.sin(a * 2 + 1 + k * .13) + (.02 + k * .005) * Math.sin(a * 5 + k * .24) + .008 * k * Math.sin(a * 3 - k * .1)); return [Math.cos(a) * r, .05, Math.sin(a) * r]; };
      c.copy(near).lerp(dark, Math.min(1, k / 17));
      for (let i = 0; i < 160; i++) { pos.push(...at(i / 160 * Math.PI * 2), ...at((i + 1) / 160 * Math.PI * 2)); col.push(c.r, c.g, c.b, c.r, c.g, c.b); }
    }
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    const l = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, fog: false }));
    night.add(l); return l;
  })();
  const DUST = 260, dustHome = Array.from({ length: DUST }, () => { const a = rnd() * 6.283, r = Math.sqrt(rnd()) * 34; return [Math.cos(a) * r, rnd() * 28, Math.sin(a) * r, rnd() * 6.283]; });
  const dust = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(DUST * 3), 3)), new THREE.PointsMaterial({ color: '#bfe4ff', size: .34, transparent: true, opacity: .6, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
  dust.frustumCulled = false; night.add(dust);

  /* ---------- Gate and plant ---------- */
  const GATE = 96;
  {
    const k = new Kit();
    k.box(16, .12, 7.4, C.white, GATE, .1, 18);
    for (const z of [12.8, 23.2]) k.box(1, 8.4, 1, C.white, GATE, 0, z);
    k.box(1.3, 1.2, 11.6, C.white, GATE, 8, 18).box(.2, .7, 7, C.navy, GATE - .68, 8.25, 18);
    k.box(3.6, 3.2, 3.2, C.white, GATE + 1, 0, 27).box(3.9, .3, 3.5, C.grey, GATE + 1, 3.2, 27).box(1.6, 1.1, .1, C.navy, GATE + 1, 1.4, 25.4);
    // plant
    const bx = 104, bz = -14;
    k.box(38, 9, 20, C.pale, bx, 0, bz);
    for (let i = 0; i < 5; i++) {
      const s = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(7.6, 0), new THREE.Vector2(0, 5)]);
      k.add(new THREE.ExtrudeGeometry(s, { depth: 20.4, bevelEnabled: false }), C.white, bx - 19 + i * 7.6, 9, bz - 10.2);
      k.box(.12, 3.6, 18.6, C.sky, bx - 19.05 + i * 7.6, 9.4, bz);
    }
    for (let i = 0; i < 4; i++) k.box(4.6, 5.4, .14, C.blue, bx - 13 + i * 8.6, 0, bz + 10.05);
    for (let i = 0; i < 4; i++) { const x = 76, z = 4 - i * 8.4; k.cyl(3.5, 3.5, 14, C.white, x, 0, z, 22).cyl(1.3, 3.5, 2.2, C.pale, x, 14, z, 22).cyl(1.3, 1.3, .8, C.steel, x, 16.2, z, 14); if (i) k.box(.8, .5, 8.4, C.steel, x, 15.6, z + 4.2); }
    k.cyl(1.3, 1.9, 30, C.white, 130, 0, -20, 18).cyl(1.42, 1.5, 3, C.blue, 130, 24, -20, 18);
    build(k);
  }
  const scan = new THREE.Mesh(new THREE.BoxGeometry(.14, 7.6, 9.4), new THREE.MeshBasicMaterial({ color: C.cyan, transparent: true, opacity: 0, depthWrite: false, fog: false }));
  scan.position.set(GATE, 4, 18);
  scene.add(scan);
  const puffs = Array.from({ length: 7 }, (_, i) => { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(1.8, 1), new THREE.MeshLambertMaterial({ color: '#ffffff', transparent: true, flatShading: true })); m.userData.k = i / 7; scene.add(m); return m; });

  /* ---------- Cranes ---------- */
  // Beam runs along z (or x). hook(p) puts the spreader on a load at p, or parks it when p is null.
  const crane = ({ x, z, length, height, along = 'z', legs, reach = 0, wide = 9 }) => {
    const g = group(); g.position.set(x, 0, z);
    const r = group(g); if (along === 'x') r.rotation.y = Math.PI / 2; // local z becomes world x
    const k = new Kit(), h = height;
    for (const lz of legs) { for (const lx of [-wide / 2, wide / 2]) k.box(.9, h, .9, C.white, lx, .4, lz); k.box(wide + 1.6, .9, 1.3, C.pale, 0, 0, lz).box(wide, .8, .8, C.white, 0, h * .55, lz); }
    for (const lx of [-1.7, 1.7]) k.box(.75, 1.3, length, C.white, lx, h, reach);
    k.box(3.4, .7, .7, C.grey, 0, h + .3, reach - length / 2 + .4).box(3.4, .7, .7, C.grey, 0, h + .3, reach + length / 2 - .4);
    build(k, r);
    const trolley = group(r); trolley.position.y = h;
    build(new Kit().box(4.4, 1.2, 3.2, C.mid, 0, 1.2).box(1.6, 1.8, 1.6, C.white, 2.6, -1.4, .4).box(1.64, .8, 1.3, C.navy, 2.62, -.8, .4), trolley);
    const cables = group(trolley);
    build(new Kit().box(.09, 1, .09, C.steel, -1.4, 0, -.8).box(.09, 1, .09, C.steel, 1.4, 0, -.8).box(.09, 1, .09, C.steel, -1.4, 0, .8).box(.09, 1, .09, C.steel, 1.4, 0, .8), cables, false);
    const spreader = group(scene);
    build(new Kit().box(6, .34, 2.3, C.sky, 0, 0).box(2.4, .5, 1.6, C.mid, 0, .3), spreader);
    let tz = legs[0] * .3, drop = 5;
    return {
      g,
      hook(p, q) {
        if (p) { tz = along === 'x' ? p.x - g.position.x : p.z - g.position.z; drop = h - (p.y + 2.59); } else drop = lerp(drop, 4.4, .06);
        trolley.position.z = tz;
        cables.scale.y = Math.max(.1, drop - .6); cables.position.y = -Math.max(.1, drop - .6);
        const wx = along === 'x' ? g.position.x + tz : g.position.x, wz = along === 'x' ? g.position.z : g.position.z + tz;
        spreader.position.set(wx, h - drop, wz);
        q ? spreader.quaternion.copy(q) : spreader.quaternion.identity();
      }
    };
  };
  const railCrane = crane({ x: 168, z: 24, length: 34, height: 14.5, legs: [-12.4, 12.4] });

  /* ---------- Railway ---------- */
  const RZ = 30, WAGON = 7.7;
  {
    const k = new Kit();
    k.box(272, .22, 5, C.pale, 258, 0, RZ);
    for (let x = 124; x < 392; x += 1.7) k.box(.6, .16, 3.4, C.steel, x, .2, RZ);
    for (const z of [-.85, .85]) k.box(268, .22, .16, C.navy, 256, .36, RZ + z);
    // terminal shed
    k.box(26, 6.4, 9, C.pale, 143, 0, 44).box(28, .7, 11.4, C.white, 143, 6.4, 44);
    for (let i = 0; i < 5; i++) k.box(3.4, 4.4, .12, C.blue, 133 + i * 5, 0, 39.46);
    // a low bridge over the line, hills and trees
    for (const z of [24, 36]) k.box(2, 9, 1.6, C.white, 262, 0, z);
    k.box(7, 1.2, 60, C.white, 262, 9, 20).box(5.6, .1, 60, C.road, 262, 10.2, 20);
    for (let i = 0; i < 70; i++) { const x = 185 + rnd() * 125, z = rnd() < .75 ? 8 - rnd() * 60 : 46 + rnd() * 12, s = 1.6 + rnd() * 1.7; if (Math.abs(x - 262) < 6) continue; k.add(new THREE.ConeGeometry(s, s * 2.7, 6), rnd() < .5 ? C.grey : '#bccbdb', x, s * 1.35 + .7, z).box(.35, .9, .35, C.steel, x, 0, z); }
    for (let i = 0; i < 9; i++) { const r = 16 + rnd() * 20; k.add(new THREE.ConeGeometry(r, r * .55, 6), '#dfe8ef', 170 + i * 19, r * .27, -72 - rnd() * 34, rnd() * 3); }
    build(k);
  }
  const train = group();
  {
    const k = new Kit(), boxes = [];
    for (let i = -3; i <= 3; i++) {
      const x = i * WAGON;
      k.box(7.1, .4, 2.3, C.navy, x, 1).box(.9, .2, .5, C.ink, x + WAGON / 2, 1.05);
      for (const w of [-2.6, -1.7, 1.7, 2.6]) for (const z of [-.85, .85]) k.wheel(.45, .22, x + w, .95 - .4, z);
      if (i) boxes.push({ x, y: 1.4, z: 0, c: [C.white, C.grey, C.mid, 0, C.white, C.sky, C.pale][i + 3] });
    }
    const lx = 4 * WAGON + 1.6;
    k.box(10.6, .6, 2.6, C.navy, lx, .85).box(6.4, 2.3, 2.1, C.blue, lx - 1.7, 1.45).box(2.8, 3.1, 2.6, C.white, lx + 2.7, 1.45).box(1.4, 1.4, 2.2, C.blue, lx + 4.7, 1.45).box(.08, 1.1, 2.1, C.navy, lx + 4.12, 3).box(1.3, .9, 2.66, C.navy, lx + 2.8, 3.1);
    for (const w of [-3.8, -2.6, 2.6, 3.8]) for (const z of [-.85, .85]) k.wheel(.5, .22, lx + w, .6, z);
    build(k, train);
    stack(boxes, train);
  }
  train.position.set(168, .36, RZ);

  /* ---------- Yard ---------- */
  const H = 2.62, SLOT = V(343, H * 2 + .2, 14.6), yardList = [];
  for (let b = 0; b < 7; b++) for (const [r, z] of [20.6, 17.6, 14.6, 11.6, 2, -1, -4, -7, -10].entries()) {
    const x = 322 + b * 7, target = b === 3 && r === 2;
    const n = target ? 2 : b > 2 && (r === 2 || r === 3) ? 1 : r < 2 && b > 2 ? 1 + Math.floor(rnd() * 2) : 1 + Math.floor(rnd() * 3);
    for (let h = 0; h < n; h++) yardList.push({ x, y: .2 + h * H, z, id: ['CMAU', 'MSKU', 'TRHU', 'HLXU', 'OOLU'][Math.floor(rnd() * 5)] + String(1000000 + Math.floor(rnd() * 8999999)), slot: `${'ABCDEFG'[b]}-0${r + 1}-${h + 1}`, days: 1 + Math.floor(rnd() * 20), top: h === n - 1 });
  }
  build(new Kit().box(62, .18, 36, C.pale, 343, 0, 6), scene, false);
  const yard = stack(yardList);
  const yardCrane = crane({ x: 330, z: 21, length: 34, height: 15.5, legs: [-13.4, 12.6] });

  /* ---------- Port ---------- */
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(1500, 2600).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: C.deep, fog: false }));
  sea.position.set(QUAY + 750, -3, 0);
  scene.add(sea);
  {
    const k = new Kit();
    k.box(3, 3.4, 900, C.sky, QUAY - 1.4, -3.3, 0).box(11, .16, 900, C.grey, QUAY - 5.5, 0, 0).box(44, .06, 5.4, C.road, 365, .16, 5);
    for (const x of [QUAY - 10, QUAY - 2.4]) k.box(.3, .2, 220, C.navy, x, .14, 0);
    for (let z = -100; z <= 100; z += 12) k.cyl(.45, .5, .9, C.navy, QUAY - .8, .1, z, 10);
    build(k, scene, false);
  }
  const LANE = 5, SHIPX = 405;
  const quayCrane = crane({ x: QUAY - 6, z: LANE, length: 56, height: 25, along: 'x', legs: [-4.2, 3.6], reach: 9, wide: 15 });
  const carrier = makeTruck(null);

  const ship = group();
  {
    const hull = new THREE.Shape();
    hull.moveTo(-8.4, 44); hull.lineTo(8.4, 44); hull.lineTo(8.4, -26); hull.quadraticCurveTo(8, -42, 0, -52); hull.quadraticCurveTo(-8, -42, -8.4, -26); hull.closePath();
    const slab = (h, y, color, s) => k.add(new THREE.ExtrudeGeometry(hull, { depth: h, bevelEnabled: false }).rotateX(Math.PI / 2).scale(s, 1, s), color, 0, y + h, 0);
    const k = new Kit();
    slab(3, -3.6, C.mid, .965); slab(6, -.6, C.pale, 1); slab(.7, 5.3, C.white, 1.012);
    k.box(15, 13, 7, C.white, 0, 5.6, 37).box(17, 1.2, 5, C.white, 0, 17, 36).box(15.2, 1.5, .12, C.navy, 0, 15.4, 33.46).box(3.4, 5, 3.4, C.blue, 0, 18, 39.4).box(.35, 7, .35, C.grey, 0, 6, -43);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 6; j++) k.box(1.3, .9, .1, C.navy, -5.8 + j * 2.32, 7 + i * 2, 33.46);
    build(k, ship);
    const list = [];
    for (let b = 0; b < 9; b++) for (let r = 0; r < 6; r++) {
      const z = -30.5 + b * 7, x = -6.35 + r * 2.54; if (b < 1 && (r === 0 || r === 5)) continue;
      const slot = b === 5 && r === 3, n = slot || (b > 3 && b < 7) ? 2 : 2 + Math.floor(rnd() * 2.4);
      for (let h = 0; h < n; h++) list.push({ x, y: 6 + h * H, z, ry: Math.PI / 2 });
    }
    stack(list, ship);
  }
  const SHIPSLOT = V(-6.35 + 3 * 2.54, 6 + 2 * H, -30.5 + 35); // in ship space
  ship.position.set(SHIPX - SHIPSLOT.x, 0, LANE - SHIPSLOT.z);
  const shipHome = ship.position.clone();
  const wake = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-7, 0, 42, 7, 0, 42, 24, 0, 190, -7, 0, 42, 24, 0, 190, -24, 0, 190], 3)), new THREE.MeshBasicMaterial({ color: '#5a70a8', transparent: true, opacity: 0, fog: false, side: THREE.DoubleSide }));
  wake.position.y = -2.9; ship.add(wake);
  const waves = new THREE.InstancedMesh(new THREE.BoxGeometry(5, .05, .28), new THREE.MeshBasicMaterial({ color: '#33448a', fog: false }), 420);
  waves.frustumCulled = false;
  const waveAt = Array.from({ length: 420 }, () => [QUAY + 10 + rnd() * 300, -420 + rnd() * 620, rnd() * 6]);
  scene.add(waves);

  /* ---------- The line the load leaves behind ---------- */
  const trailMax = 900, trailPos = new Float32Array(trailMax * 3);
  const trailGeo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(trailPos, 3));

  /* ---------- Where the load is at time t (0 to 7) ---------- */
  const uGate = uAtX(GATE - .5), uOut = uAtX(62);
  const roadU = t => t < 2 ? lerp(0, uOut, clamp((t - .12) / 1.88)) : t < 2.42 ? lerp(uOut, uGate, ease(clamp((t - 2) / .42)) * .5 + (t - 2) / .42 * .5) : t < 2.58 ? uGate : lerp(uGate, 1, span(t, 2.58, 3));
  const QX = new THREE.Quaternion(), QZ = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), Math.PI / 2);
  const lift = (a, b, top, k) => { // up, across, down
    const up = span(k, 0, .3), over = span(k, .24, .76), down = span(k, .7, 1);
    return V(lerp(a.x, b.x, over), lerp(lerp(a.y, top, up), b.y, down), lerp(a.z, b.z, over));
  };
  const deck = V(0, DECK, 0);
  const railEnd = 330, onWagon = x => V(x, .36 + 1.4, RZ);
  const truckStop = V(168, .22 + DECK, 18), yardTruck = V(343, .2 + DECK, LANE), quayTruck = V(QUAY - 6 + -1, .2 + DECK, LANE), shipTop = V(SHIPX, SHIPSLOT.y, LANE);
  const place = (t, out) => {
    out.q.identity(); out.on = '';
    if (t < 3) { onRoad(truck, roadU(t)); out.p.copy(deck).applyQuaternion(truck.quaternion).add(truck.position); out.q.copy(truck.quaternion); out.on = 'truck'; }
    else if (t < 3.34) { out.p.copy(lift(truckStop, onWagon(168), 9.4, (t - 3) / .34)); out.on = 'rail'; }
    else if (t < 4) { const k = clamp((t - 3.36) / .64); out.p.copy(onWagon(lerp(168, railEnd, k * k * .5 + ease(k) * .5))); }
    else if (t < 4.5) { out.p.copy(lift(onWagon(railEnd), SLOT, 11.2, (t - 4) / .5)); out.on = 'yard'; }
    else if (t < 4.86) out.p.copy(SLOT);
    else if (t < 5.1) { out.p.copy(lift(SLOT, yardTruck, 11.2, (t - 4.86) / .24)); out.on = 'yard'; }
    else if (t < 5.36) { out.p.copy(yardTruck).lerp(quayTruck, span(t, 5.1, 5.36)); out.on = 'carrier'; }
    else if (t < 5.82) { const k = (t - 5.36) / .46; out.p.copy(lift(quayTruck, shipTop, 19.5, k)); out.q.slerpQuaternions(QX, QZ, span(k, .3, .7)); out.on = 'quay'; }
    else { out.q.copy(QZ); out.p.copy(shipTop).add(sail(t)); }
    return out;
  };
  const sail = t => { const k = clamp((t - 5.86) / 1.14); return V(k * k * 46, 0, -(k * k * .55 + k * .45) * 210); };

  /* ---------- Camera and light, by time ---------- */
  // [t, azimuth, elevation, distance, look x, look y, look z, how much to follow the load, screen shift x]
  const CAM = [
    [0, .5, .6, 140, 0, -6, 0, 0, .245], [.45, .45, .62, 128, 2, -6, 0, .35, .17], [1, .2, .6, 98, 0, 0, 0, 1, .16], [1.55, -.25, .56, 84, 0, 1, 0, 1, .17], [1.95, -.3, .46, 80, 0, 2, 0, 1, .12],
    [2.5, .42, .42, 82, 0, 4, 0, 1, -.17], [3.0, .5, .44, 78, 0, 3, 0, 1, -.08], [3.3, .36, .44, 74, 0, 3, 0, 1, .12], [3.65, -.42, .34, 78, 2, 2, 0, 1, .18], [4.0, -.2, .5, 90, 0, 2, 0, 1, .02],
    [4.5, .52, .72, 92, 0, 0, -4, 1, -.17], [4.86, .5, .7, 92, 0, 0, -4, 1, -.15], [5.25, -.5, .62, 104, 4, 3, 0, 1, .15], [5.6, -.6, .42, 98, 0, 1, 0, 1, .24], [6.0, -.72, .44, 112, 0, 0, 0, 1, .22], [6.6, -.5, .5, 160, 0, 0, 0, 1, .2], [7, -.3, .62, 215, 0, 0, 0, 1, .2]
  ];
  // [t, sky and ground, sun, fill, shadow, headlights]
  const LIGHT = [
    [0, '#050c31', 1.5, 1.0, .3, 1], [1.55, '#050c31', 1.5, 1.0, .3, 1], [1.74, '#1d2c6c', 1.6, 1.15, .28, .8], [1.86, '#7d95cc', 1.9, 1.6, .2, .3], [2.02, '#edf4f7', 2.05, 2.05, .17, 0],
    [5.02, '#edf4f7', 2.05, 2.05, .17, 0], [5.14, '#8ea2cc', 1.95, 1.7, .2, .3], [5.3, '#0e1845', 1.7, 1.2, .28, .8], [7, '#0e1845', 1.7, 1.2, .28, .8]
  ];
  const key = (table, t) => { let i = 0; while (i < table.length - 2 && t >= table[i + 1][0]) i++; const a = table[i], b = table[i + 1]; return [a, b, clamp((t - a[0]) / (b[0] - a[0]))]; };
  // smooth through the points (monotone enough for these gentle values)
  const spline = (col, t) => {
    let i = 0; while (i < CAM.length - 2 && t >= CAM[i + 1][0]) i++;
    const p = j => CAM[clamp(j, 0, CAM.length - 1)], a = p(i), b = p(i + 1), h = b[0] - a[0], k = clamp((t - a[0]) / h);
    const m = j => { const l = p(j - 1), r = p(j + 1); return r[0] === l[0] ? 0 : (r[col] - l[col]) / (r[0] - l[0]); };
    const k2 = k * k, k3 = k2 * k;
    return (2 * k3 - 3 * k2 + 1) * a[col] + (k3 - 2 * k2 + k) * h * m(i) + (3 * k2 - 2 * k3) * b[col] + (k3 - k2) * h * m(i + 1);
  };

  const state = { p: V(0, 0, 0), q: new THREE.Quaternion(), on: '' }, look = V(0, 0, 0), sky = new THREE.Color(), skyB = new THREE.Color(), o = new THREE.Object3D(), tmp = V(0, 0, 0);
  let W = 1, Hh = 1, narrow = false;
  const size = (w, h) => {
    W = w; Hh = h; narrow = w < 960 && w / h < .85;
    renderer.setPixelRatio(Math.min(devicePixelRatio, narrow ? 2 : 1.75));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
  };

  let hot = -1;
  const ray = new THREE.Raycaster(), white = new THREE.Color();
  const setBox = (i, up) => { const b = yardList[i]; o.position.set(b.x, b.y + up, b.z); o.rotation.set(0, 0, 0); o.updateMatrix(); yard.setMatrixAt(i, o.matrix); yard.instanceMatrix.needsUpdate = true; };

  // t: place in the story. now: seconds, for things that never stop. mx, my: pointer, -1 to 1. intro: 0 to 1 on page load
  function pose(t, now, mx = 0, my = 0, intro = 1) {
    place(t, state);
    load.position.copy(state.p); load.quaternion.copy(state.q);

    // trucks behind the load, and what each carrier does when the load is not on it
    const u = roadU(Math.min(t, 3));
    if (t >= 3) onRoad(truck, 1);
    followers.forEach((f, i) => { const v = u - .05 * (i + 1) - (t > 2.4 ? 0 : .012 * i); f.visible = v > .004; if (f.visible) onRoad(f, v); });
    for (const { g, way: [end, from, secs] } of empties) { g.visible = t < 2.2; if (g.visible) { const k = 1 - clamp((now + t * 40) / secs); /* scrolling hurries them, so the road is clear for the load */ onRoad(g, end + (from - end) * k * k, true); } }
    train.position.x = t < 3.36 ? 168 : t < 4 ? state.p.x : railEnd;
    carrier.position.set(t < 5.1 ? yardTruck.x : t < 5.36 ? state.p.x : quayTruck.x, .2, LANE);
    if (t > 5.82) ship.position.copy(shipHome).add(sail(t)); else ship.position.copy(shipHome);
    ship.position.y = Math.sin(now * .7) * .12;
    wake.material.opacity = .5 * span(t, 5.95, 6.4);

    yardCrane.g.position.x = t < 4 ? railEnd : t < 5.1 ? state.p.x + 21 * span(t, 4.5, 4.6) * (1 - span(t, 4.76, 4.86)) : yardTruck.x - 14 * span(t, 5.1, 5.2);
    railCrane.hook(state.on === 'rail' ? state.p : null);
    yardCrane.hook(state.on === 'yard' ? state.p : null);
    quayCrane.hook(state.on === 'quay' ? state.p : null, state.on === 'quay' ? state.q : null);

    // machines that keep working
    const dig = now * .55;
    house.rotation.y = Math.sin(dig) * .9 + .5; boom.rotation.z = .62 + Math.sin(dig * 2) * .16; stick.rotation.z = -1.75 + Math.cos(dig * 2) * .32; bucket.rotation.z = -.2 + Math.sin(dig * 2 + 1) * .5;
    for (const m of puffs) { const k = (m.userData.k + now * .07) % 1; m.position.set(130 + k * 13, 31 + k * 15, -20 + Math.sin(k * 5 + m.userData.k * 9)); m.scale.setScalar(.5 + k * 1.7); m.material.opacity = (1 - k) * .75; }
    const nearGate = 1 - clamp(Math.abs(t - 2.5) / .14);
    scan.material.opacity = nearGate * .42; scan.position.x = GATE + Math.sin(now * 2.2) * 5;
    if (t > 4.8) waveAt.forEach(([x, z, f], i) => { const k = Math.sin(now * .8 + f); o.position.set(x + k * .7, -2.92, z + now * .7 % 40); o.rotation.set(0, Math.PI / 2 - .16, 0); o.scale.set(.6 + .4 * k, 1, 1); o.updateMatrix(); waves.setMatrixAt(i, o.matrix); o.scale.set(1, 1, 1); });
    waves.visible = t > 4.8; waves.instanceMatrix.needsUpdate = true;

    // light
    const [a, b, k] = key(LIGHT, t);
    sky.set(a[1]).lerp(skyB.set(b[1]), ease(k));
    scene.background.copy(sky); scene.fog.color.copy(sky); ground.material.color.copy(sky);
    const L = i => lerp(a[i], b[i], k);
    sun.intensity = L(2); hemi.intensity = L(3); shade.material.opacity = L(4); beam.opacity = .3 * L(5); beam.visible = L(5) > .02;
    glow.intensity = 95 * L(5); glow.position.copy(state.p).add(tmp.set(0, 5, 0));
    night.visible = t < 2.2;
    if (night.visible) {
      const n = L(5);
      conesMat.opacity = .12 * n; flood.intensity = 48 * n; lines.material.opacity = n; dust.material.opacity = .6 * n;
      lampMat.color.set('#ffffff').multiplyScalar(.55 + .45 * n);
      const d = dust.geometry.attributes.position;
      dustHome.forEach(([x, y, z, f], i) => d.setXYZ(i, x + Math.sin(now * .22 + f) * 1.6, -DEPTH + (y + now * .5) % 28, z + Math.cos(now * .18 + f) * 1.6));
      d.needsUpdate = true;
    }
    cyan.emissiveIntensity = lerp(.16, .5, L(5));

    // camera
    const c = CAM[0].map((_, i) => i ? spline(i, t) : 0);
    const follow = clamp(c[7]);
    look.set(c[4], c[5], c[6]).add(tmp.copy(state.p).multiplyScalar(follow));
    const far = narrow ? lerp(1.45, 1.28, span(t, .5, 1.05)) : lerp(Math.max(1, 1.78 / (W / Hh)) * 1.04, W / Hh < 1.35 ? 1.18 : 1, span(t, .5, 1.05)); // in the hero the mine scales with the window's width, so it stays clear of the words
    scene.fog.near = 150 * Math.max(1, far); scene.fog.far = 420 * Math.max(1, far); // keep the haze where it was when the camera steps back
    const start = 1 - ease(clamp(intro));
    const hero = 1 - span(t, 0, .4); // in the hero the view follows the pointer further and never quite stands still
    const az = c[1] + mx * (.05 + .11 * hero) + Math.sin(now * .13) * .05 * hero + start * 1.1, el = clamp(c[2] - my * (.025 + .045 * hero) + start * .5, .12, 1.45), dist = c[3] * far * (1 + start * .5);
    camera.position.set(look.x + Math.sin(az) * Math.cos(el) * dist, look.y + Math.sin(el) * dist, look.z + Math.cos(az) * Math.cos(el) * dist);
    camera.lookAt(look);
    // put the load beside the words: right or left on wide screens, above them on phones
    const sx = narrow ? 0 : -c[8], sy = narrow ? lerp(-.2, .2, span(t, .5, 1.05)) : 0;
    camera.setViewOffset(W, Hh, sx * W, sy * Hh, W, Hh);
    camera.updateMatrixWorld();
    sun.position.set(look.x - 46, look.y + 92, look.z + 40); sun.target.position.copy(look);
  }
  const render = (...at) => { extras.visible = false; if (camera.fov !== FOV) { camera.fov = FOV; camera.aspect = W / Hh; } pose(...at); renderer.render(scene, camera); };

  /* ---------- The five agent cards: the same world, seen by other cameras ---------- */
  const FOV = camera.fov, extras = group(), wrap = (v, n) => ((v % n) + n) % n;
  const spare = [C.white, C.navy, C.sky, C.steel].map(c => makeTruck(c, extras));
  const lanes = group(extras), dashes = (() => {
    const k = new Kit(), d = new Kit();
    for (const z of [-8, 0, 8]) { k.box(190, .1, 6.2, C.grey, -300, 0, z).box(190, .14, 5.4, C.road, -300, 0, z); for (let x = -390; x < -205; x += 5) d.box(2, .18, .16, C.white, x, 0, z); }
    build(k, lanes, false);
    return build(d, lanes, false);
  })();
  extras.visible = false;
  const convoy = [truck, ...followers, ...spare];
  const drive = (i, u) => { convoy[i].visible = true; onRoad(convoy[i], u); if (!i) { load.position.copy(deck).applyQuaternion(truck.quaternion).add(truck.position); load.quaternion.copy(truck.quaternion); glow.position.copy(load.position).add(tmp.set(0, 5, 0)); } };
  const day = () => { sun.intensity = 2.05; hemi.intensity = 2.05; shade.material.opacity = .17; beam.visible = false; glow.intensity = 0; cyan.emissiveIntensity = .16; };
  const CARDS = [
    { // dispatch planning: trucks climb out of the pit
      from: V(34, 118, 62), at: V(-1, -7, 1), sky: C.ink, fov: 30,
      act(now) { pose(1.2, now); night.visible = false; for (const e of empties) e.g.visible = false; convoy.forEach((g, i) => { g.scale.setScalar(1); const u = wrap(.43 - i * .11 + now * .011, .88); g.scale.setScalar(clamp(u / .012, .001)); drive(i, u); }); }
    },
    { // carrier bidding: three carriers trade places
      from: V(-248, 40, 52), at: V(-299, 1, 0), sky: C.cyan, fov: 26,
      act(now) { pose(2.2, now); day(); dashes.position.x = -wrap(now * 7, 5); [[0, -306, -8, .43], [1, -292, 0, .31], [2, -313, 8, .37]].forEach(([i, x, z, f]) => { spare[i].visible = true; spare[i].quaternion.identity(); spare[i].position.set(x + Math.sin(now * f + i * 2) * 5, .15, z); }); spare[3].visible = false; }
    },
    { // invoicing and audit: the scanner passes over the load
      from: V(122, 20, 62), at: V(97, 3.6, 17), sky: '#ffffff', fov: 24,
      act(now) { pose(2.5, now * .55); day(); spare.forEach(g => { g.visible = false; }); scan.material.opacity = .5; }
    },
    { // actionable intelligence: the queue moves up, one truck at a time
      from: V(128, 34, 66), at: V(74, 1, 16), sky: C.blue, fov: 25,
      act(now) { pose(2.42, now); const step = now / 4.6, n = Math.floor(step), part = (step - n) * 4.6; convoy.forEach((g, i) => { const q = wrap(6 - i + n, 8); drive(i, uGate + .036 * (q - 6 + ease(clamp((part - (7 - q) * .22) / 1.7)))); }); scan.material.opacity = 0; }
    },
    { // smart contracts: the crane lowers the box
      from: V(355, 44, 52), at: V(400, 13, 3), sky: '#dce7ee', fov: 27,
      act(now) { pose(5.715 + Math.sin(now * .42) * .045, now); day(); spare.forEach(g => { g.visible = false; }); }
    }
  ];
  // Draws card i into a corner of the page's canvas, then copies it to the card. Call it before render().
  function card(i, now, target) {
    const w = Math.min(target.width / renderer.getPixelRatio(), W), h = Math.min(target.height / renderer.getPixelRatio(), Hh), c = CARDS[i], still = 900 / 662;
    extras.visible = true; lanes.visible = i === 1;
    c.act(now);
    convoy.forEach(g => { if (i) g.scale.setScalar(1); });
    ground.material.color.set(c.sky); scene.background.set(c.sky); scene.fog.color.set(c.sky); scene.fog.near = 400; scene.fog.far = 900;
    camera.clearViewOffset(); camera.aspect = w / h;
    camera.fov = 2 * Math.atan(Math.tan(c.fov * Math.PI / 360) * Math.min(1, still / camera.aspect)) * 180 / Math.PI; // same crop as the picture under it
    camera.position.copy(c.from); camera.lookAt(c.at); camera.updateProjectionMatrix();
    sun.position.set(c.at.x - 46, c.at.y + 92, c.at.z + 40); sun.target.position.copy(c.at); sun.target.updateMatrixWorld();
    renderer.setViewport(0, 0, w, h); renderer.setScissor(0, 0, w, h); renderer.setScissorTest(true);
    renderer.render(scene, camera);
    renderer.setScissorTest(false); renderer.setViewport(0, 0, W, Hh);
    convoy.forEach(g => g.scale.setScalar(1)); truck.visible = true;
    const pw = Math.floor(w * renderer.getPixelRatio()), ph = Math.floor(h * renderer.getPixelRatio());
    target.getContext('2d').drawImage(canvas, 0, canvas.height - ph, pw, ph, 0, 0, target.width, target.height);
  }

  const project = v => { tmp.copy(v).project(camera); return [(tmp.x + 1) / 2 * W, (1 - tmp.y) / 2 * Hh]; };
  return {
    size, render, card,
    ratio: () => renderer.getPixelRatio(),
    skyColor: () => `#${sky.getHexString()}`,
    loadOnScreen: () => project(V(state.p.x, state.p.y + 3.1, state.p.z)),
    dev: { THREE, scene, camera, renderer, makeTruck, ground, sun, hemi, beam, truck, followers, load, onRoad, shade, build, Kit, V, road, scan, roadU },
    // the yard: which box is under the pointer
    pick(x, y, t) {
      let id = -1;
      if (t > 4.3 && t < 5.05) { ray.setFromCamera(new THREE.Vector2(x / W * 2 - 1, 1 - y / Hh * 2), camera); const hit = ray.intersectObject(yard)[0]; if (hit && yardList[hit.instanceId].top) id = hit.instanceId; }
      if (id !== hot) { if (hot >= 0) setBox(hot, 0); if (id >= 0) setBox(id, .9); hot = id; }
      if (id < 0) return null;
      const b = yardList[id], s = project(V(b.x, b.y + 4, b.z));
      return { id: b.id, slot: b.slot, days: b.days, x: s[0], y: s[1] };
    }
  };
}
