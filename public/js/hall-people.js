/* 3D 전시장의 사람들 (다른 방문자)
   사람 모델은 도현의 WithAI-for-Mac 작업실에서 쓰던 character_stickman 그대로 (js/stickman.js, 키 1 · 정면 +z).
   모델에는 애니메이션이 없어서 걷기·서 있기·앉기 자세를 뼈대로 직접 만듦 (WithAI-for-Mac 의 makeStick 을 옮겨 옴).
   실시간 연결: 각자 자기 위치만 보내고, 서버(친구 서버의 hall-presence)는 그대로 다른 사람에게 전달. */
import * as THREE from 'three';

let STICK = null;
export async function loadModel(url) {
  if (STICK) return STICK;
  if (!window.STICKMAN) await import(url);                 // window.STICKMAN = {...} 를 실행
  const D = window.STICKMAN;
  const dec = (s, T) => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new T(u.buffer); };
  const p = dec(D.pos, Int16Array), q = dec(D.nor, Int16Array);
  const pos = new Float32Array(p.length), nor = new Float32Array(q.length);
  for (let i = 0; i < p.length; i++) { pos[i] = p[i] * D.posScale; nor[i] = q[i] / 32767; }
  STICK = {
    D,
    inv: D.inv.map((e) => new THREE.Matrix4().fromArray(e)),
    attrs: {
      position: new THREE.BufferAttribute(pos, 3), normal: new THREE.BufferAttribute(nor, 3),
      skinIndex: new THREE.Uint16BufferAttribute(Uint16Array.from(dec(D.si, Uint8Array)), 4),
      skinWeight: new THREE.Float32BufferAttribute(Float32Array.from(dec(D.sw, Uint8Array), (v) => v / 255), 4),
    },
    HC: new THREE.Vector3(0, 1 - D.head.r, 0), HR: D.head.r,
  };
  return STICK;
}

/* ---------- 생김새: 사람마다 옷 색 · 머리 · 겨울 소품을 무작위로 (이 기기에서는 계속 같은 모습) ---------- */
const SKINS = [0xf6d7b8, 0xeec39a, 0xe0ac7e, 0xc68a5e, 0x9b6a45, 0xfbe1a6];
const TOPS = [0xf1ece2, 0x2d3a5a, 0x8c2f2f, 0x2f5a46, 0xd8b26a, 0x5b8def, 0x3b3b3f, 0xc9a48a, 0x6f4e7c, 0xe7d9c4];
const BOTTOMS = [0x2b3140, 0x1d1d20, 0x4a3f35, 0x5a5f6b, 0x2c3b52, 0xd9d2c5];
const SHOES = [0xf3f3f1, 0x1b1b1d, 0x6b4a33, 0x9a9a9e];
const HAIR = [0x1f1a17, 0x2b211b, 0x4a3224, 0x6b4a2e, 0x111111];
const WINTER = [0xf1ece2, 0x8c2f2f, 0x2f5a46, 0xd8b26a, 0x2d3a5a, 0xc8c2b8];
const pickOf = (a) => a[Math.floor(Math.random() * a.length)];
export function randomLook() {
  const top = pickOf(TOPS);
  const look = { skin: pickOf(SKINS), shirt: top, pants: pickOf(BOTTOMS), shoes: pickOf(SHOES), eyes: Math.random() < 0.5 ? 'oval' : 'dot', mouth: Math.random() < 0.85 ? 'smile' : 'grin', blush: Math.random() < 0.3 };
  const hs = Math.random();
  if (hs < 0.45) look.hair = { style: 'short', color: pickOf(HAIR) };
  else if (hs < 0.8) look.hair = { style: 'bob', color: pickOf(HAIR) };
  const extra = Math.random();
  if (extra < 0.3) look.hat = { style: 'beanie', color: pickOf(WINTER) };
  else if (extra < 0.42) look.hat = { style: 'cap', color: pickOf(BOTTOMS) };
  if (Math.random() < 0.4) look.scarf = pickOf(WINTER.filter((c) => c !== top));
  else if (Math.random() < 0.3) look.hood = top;
  if (Math.random() < 0.18) look.glasses = 0x1d1d1f;
  return look;
}
// 서버에서 온 생김새는 아는 값만 받아들임
const COL = (v, d) => (Number.isInteger(v) && v >= 0 && v <= 0xffffff ? v : d);
export function cleanLook(o) {
  o = o && typeof o === 'object' ? o : {};
  const look = { skin: COL(o.skin, 0xeec39a) };
  ['shirt', 'pants', 'shoes', 'scarf', 'hood', 'glasses'].forEach((k) => { if (o[k] !== undefined) look[k] = COL(o[k], 0x777777); });
  look.eyes = ['oval', 'dot', 'bar'].includes(o.eyes) ? o.eyes : 'oval';
  look.mouth = ['smile', 'grin'].includes(o.mouth) ? o.mouth : 'smile';
  look.blush = !!o.blush;
  if (o.hair && ['short', 'bob'].includes(o.hair.style)) look.hair = { style: o.hair.style, color: COL(o.hair.color, 0x1f1a17) };
  if (o.hat && ['beanie', 'cap'].includes(o.hat.style)) look.hat = { style: o.hat.style, color: COL(o.hat.color, 0x2b3140) };
  return look;
}
export function myLook() {
  try { const s = localStorage.getItem('doster-hall-look'); if (s) return cleanLook(JSON.parse(s)); } catch (e) { /* 새로 만듦 */ }
  const look = randomLook();
  try { localStorage.setItem('doster-hall-look', JSON.stringify(look)); } catch (e) { /* 저장 못 해도 괜찮음 */ }
  return look;
}

/* ---------- 모델 + 옷 ---------- */
const STICK_FRAG = `
  float ax = abs(vRest.x), y = vRest.y;
  vec3 base = cShirt;
  if (y > 0.703) base = cSkin;
  else if (ax > 0.125 && y < 0.66) {
    vec2 sw = vec2(0.122, -0.257);
    float u = dot(vec2(ax - 0.142, y - 0.63), sw) / dot(sw, sw);
    base = u > sleeve ? cSkin : cShirt;
  }
  else if (y < 0.055) base = cShoes;
  else if (y < 0.40) base = cPants;
  vec4 diffuseColor = vec4( base, opacity );`;
function stickMat(o) {
  const skin = o.skin, shirt = o.shirt ?? skin, pants = o.pants ?? shirt, shoes = o.shoes ?? pants;
  const U = {
    cSkin: { value: new THREE.Color(skin) }, cShirt: { value: new THREE.Color(shirt) },
    cPants: { value: new THREE.Color(pants) }, cShoes: { value: new THREE.Color(shoes) },
    sleeve: { value: o.shortSleeves ? 0.42 : 0.97 },
  };
  const m = new THREE.MeshStandardMaterial({ roughness: 0.78, metalness: 0, envMapIntensity: 0.4 });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = 'varying vec3 vRest;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vRest = position;');
    sh.fragmentShader = 'varying vec3 vRest;\nuniform vec3 cSkin, cShirt, cPants, cShoes;\nuniform float sleeve;\n' +
      sh.fragmentShader.replace('vec4 diffuseColor = vec4( diffuse, opacity );', STICK_FRAG);
  };
  m.customProgramCacheKey = () => 'doster-stick';
  return m;
}
const matCache = new Map();
function mat(color, opts) {
  const key = color + '|' + JSON.stringify(opts || {});
  if (!matCache.has(key)) matCache.set(key, new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.85, metalness: 0, envMapIntensity: 0.35 }, opts)));
  return matCache.get(key);
}
const INK = () => mat(0x141414, { roughness: 0.6 });
function part(geo, color, x, y, z, parent, o) { const m = new THREE.Mesh(geo, color.isMaterial ? color : mat(color, o)); m.position.set(x, y, z); parent.add(m); return m; }
function onFace(parent, x, y, obj, lift) {
  const c = STICK.HC, r = STICK.HR;
  const dz = Math.sqrt(Math.max(0.0001, r * r - x * x - (y - c.y) * (y - c.y)));
  obj.position.set(x, y, dz + (lift || 0.002));
  obj.lookAt(x * 3, c.y + (y - c.y) * 3, dz * 3 + 0.3);
  parent.add(obj);
  return obj;
}
function dressHead(o) {
  const g = new THREE.Group(), c = STICK.HC, r = STICK.HR;
  for (const sx of [-1, 1]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.014, 12, 10), INK());
    if (o.eyes === 'bar') e.scale.set(0.75, 2.0, 0.4);
    else if (o.eyes === 'oval') e.scale.set(0.9, 1.45, 0.4);
    else e.scale.set(1, 1.1, 0.4);
    onFace(g, sx * 0.048, c.y + 0.012, e);
  }
  if (o.mouth) {
    const m = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.0055, 6, 16, o.mouth === 'grin' ? 2.4 : 1.7), INK());
    onFace(g, 0, c.y - 0.045, m); m.rotateZ(-Math.PI / 2 - (o.mouth === 'grin' ? 1.2 : 0.85));
  }
  if (o.blush) for (const sx of [-1, 1]) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.018, 10, 8), mat(0xf2a0a0, { roughness: 1 })); b.scale.set(1.3, 0.7, 0.3); onFace(g, sx * 0.085, c.y - 0.025, b); }
  const hairMat = o.hair ? mat(o.hair.color, { roughness: 0.8 }) : null;
  if (o.hair && o.hair.style === 'short' && !(o.hat && o.hat.style === 'beanie')) {
    const cap = part(new THREE.SphereGeometry(r * 1.06, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.45), hairMat, 0, c.y + 0.004, -0.008, g);
    cap.rotation.x = -0.32;
    const fringe = part(new THREE.SphereGeometry(r * 1.07, 20, 8, Math.PI * 0.15, Math.PI * 0.7, Math.PI * 0.22, Math.PI * 0.12), hairMat, 0, c.y, 0, g);
    fringe.rotation.y = Math.PI;
  }
  if (o.hair && o.hair.style === 'bob') {
    part(new THREE.SphereGeometry(r * 1.07, 28, 14, 0, Math.PI * 2, 0, Math.PI * 0.36), hairMat, 0, c.y + 0.002, 0, g);
    part(new THREE.SphereGeometry(r * 1.1, 28, 16, Math.PI / 2 + Math.PI / 3.2, Math.PI * 2 - Math.PI / 1.6, Math.PI * 0.2, Math.PI * 0.5), mat(o.hair.color, { roughness: 0.8, side: THREE.DoubleSide }), 0, c.y, 0, g);
  }
  if (o.hat && o.hat.style === 'cap') {
    part(new THREE.SphereGeometry(r * 1.08, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.42), o.hat.color, 0, c.y + 0.012, -0.004, g);
    const brim = part(new THREE.CylinderGeometry(r * 0.7, r * 0.7, 0.012, 20, 1, false, -Math.PI / 2, Math.PI), o.hat.color, 0, c.y + r * 0.42, r * 0.62, g);
    brim.rotation.x = 0.12;
  }
  if (o.hat && o.hat.style === 'beanie') {
    part(new THREE.SphereGeometry(r * 1.09, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.4), o.hat.color, 0, c.y + 0.012, 0, g);
    part(new THREE.TorusGeometry(r * 0.93, 0.016, 8, 28), o.hat.color, 0, c.y + r * 0.42, 0, g).rotation.x = Math.PI / 2;
    part(new THREE.SphereGeometry(0.026, 10, 8), o.hat.color, 0, c.y + r * 1.12, 0, g);
  }
  if (o.glasses) {
    const gm = mat(o.glasses, { roughness: 0.4 });
    for (const sx of [-1, 1]) onFace(g, sx * 0.05, c.y + 0.012, new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.0045, 6, 20), gm), 0.012);
    onFace(g, 0, c.y + 0.016, new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.004, 0.004), gm), 0.014);
  }
  return g;
}
function dressBody(o) {
  const g = new THREE.Group(), t = STICK.D.torso, zf = t.max[2], zb = t.min[2];
  if (o.hood) {
    const h = part(new THREE.SphereGeometry(0.1, 18, 12), o.hood, 0, 0.705, zb - 0.01, g); h.scale.set(1.15, 0.6, 0.55);
    for (const sx of [-1, 1]) part(new THREE.CylinderGeometry(0.004, 0.004, 0.09, 6), 0xffffff, sx * 0.025, 0.63, zf + 0.004, g);
  }
  if (o.scarf) {
    const s = part(new THREE.TorusGeometry(0.052, 0.02, 8, 20), o.scarf, 0, 0.705, 0, g); s.rotation.x = Math.PI / 2 + 0.15;
    part(new THREE.BoxGeometry(0.035, 0.1, 0.014), o.scarf, 0.025, 0.65, zf + 0.008, g).rotation.z = 0.1;
  }
  return g;
}

const LIMBS = ['thigh_stretchl', 'thigh_stretchr', 'leg_stretchl', 'leg_stretchr', 'arm_stretchl', 'arm_stretchr', 'forearm_stretchl', 'forearm_stretchr', 'spine_02x', 'headx', 'rootx'];
const AX = { x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 1, 0), z: new THREE.Vector3(0, 0, 1) };
const _q = new THREE.Quaternion(), _r = new THREE.Quaternion();

export function makeStick(o) {
  const D = STICK.D, H = o.height || 1.72;
  const g = new THREE.Group(), body = new THREE.Group(), rig = new THREE.Group();
  g.add(body); body.add(rig);
  const geo = new THREE.BufferGeometry();
  for (const k in STICK.attrs) geo.setAttribute(k, STICK.attrs[k]);
  const bones = D.bones.map((b) => {
    const x = new THREE.Bone(); x.name = b.n;
    if (b.w) new THREE.Matrix4().fromArray(b.w).decompose(x.position, x.quaternion, x.scale);
    else { x.position.fromArray(b.t); x.quaternion.fromArray(b.r); }
    return x;
  });
  D.bones.forEach((b, i) => { if (b.p >= 0) bones[b.p].add(bones[i]); });
  const skin = new THREE.SkinnedMesh(geo, stickMat(o));
  bones.forEach((b, i) => { if (D.bones[i].p < 0) skin.add(b); });
  skin.bind(new THREE.Skeleton(bones, STICK.inv), new THREE.Matrix4());
  skin.frustumCulled = false;
  rig.add(skin);
  rig.updateMatrixWorld(true);
  const B = {}; for (const b of bones) B[b.name] = b;
  const inv = new THREE.Matrix4();
  const attach = (bone, obj) => {
    inv.copy(bone.matrixWorld).invert();
    obj.updateMatrix(); obj.matrix.premultiply(inv); obj.matrix.decompose(obj.position, obj.quaternion, obj.scale);
    bone.add(obj);
  };
  attach(B.headx, dressHead(o));
  attach(B.spine_02x, dressBody(o));
  const rest = {};
  for (const n of LIMBS) {
    const b = B[n], pp = new THREE.Quaternion();
    b.parent.getWorldQuaternion(pp);
    rest[n] = { q: b.quaternion.clone(), pp, ppi: pp.clone().invert() };
  }
  rig.scale.setScalar(H);
  function set(n, rots) {
    const R = rest[n];
    _q.identity();
    for (const [ax, a] of rots) if (a) _q.premultiply(_r.setFromAxisAngle(AX[ax], a));
    B[n].quaternion.copy(R.ppi).multiply(_q).multiply(R.pp).multiply(R.q);
  }
  const HIP = 0.368 * H;
  // s: { t, walk(0~1 걷는 빠르기), sit, seatY, look(고개 위아래) }
  function animate(s) {
    const t = s.t, ph = s.phase ?? t * 11, w = Math.min(1, s.walk || 0);
    let thL = 0, thR = 0, knL = 0.06, knR = 0.06, arL = 0, arR = 0, faL = -0.18, faR = -0.18, lean = 0, nod = Math.sin(t * 0.8) * 0.05, y = 0;
    const downL = -0.26, downR = 0.26;                                // 팔을 몸 쪽으로 (모델은 A자세)
    if (s.sit) {
      thL = thR = -1.45; knL = knR = 1.4;
      y = (s.seatY || 0.46) - HIP; lean = 0.08;
      arL = arR = -0.25; faL = faR = -0.5;
    } else if (w > 0.02) {
      const v = Math.sin(ph);
      thL = -0.5 * v * w; thR = 0.5 * v * w;
      knL = 0.08 + 0.75 * Math.max(0, v) * w; knR = 0.08 + 0.75 * Math.max(0, -v) * w;
      arL = 0.42 * v * w; arR = -0.42 * v * w; faL = faR = -0.18 - 0.17 * w;
      y = Math.abs(Math.cos(ph)) * 0.025 * H * w; lean = 0.06 * w;
    } else {
      y = Math.sin(t * 2) * 0.004 * H;                               // 숨쉬기
    }
    if (s.look !== undefined) nod = THREE.MathUtils.clamp(-s.look * 0.6, -0.4, 0.35) + nod * 0.4;
    set('thigh_stretchl', [['x', thL]]); set('thigh_stretchr', [['x', thR]]);
    set('leg_stretchl', [['x', knL]]); set('leg_stretchr', [['x', knR]]);
    set('arm_stretchl', [['z', downL], ['x', arL]]); set('arm_stretchr', [['z', downR], ['x', arR]]);
    set('forearm_stretchl', [['x', faL]]); set('forearm_stretchr', [['x', faR]]);
    set('spine_02x', [['x', lean]]);
    set('headx', [['x', nod]]);
    body.position.y = y;
  }
  animate({ t: 0 });
  return { g, animate, height: H };
}

/* ---------- 다른 방문자 한 명: 받은 위치로 부드럽게 따라가며 걷기 ---------- */
export class Visitor {
  constructor(look) {
    this.fig = makeStick(look); this.g = this.fig.g;
    this.t = Math.random() * 10; this.phase = 0; this.walk = 0; this.inited = false;
    this.tgt = { x: 0, y: 0, z: 0, h: 0, p: 0 }; this.seen = performance.now();
    this.ox = 0; this.oz = 0; this.seed = Math.random() * Math.PI * 2;   // 다른 사람과 겹치지 않게 옆으로 비켜선 만큼 (전시장이 정함)
    // 발밑 그림자 (조명 계산 없이 동그란 그늘)
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 0.75), SHADOW()); sh.rotation.x = -Math.PI / 2; sh.position.y = 0.006; sh.renderOrder = 1;
    this.g.add(sh); this.shadow = sh;
  }
  // p: [x, 눈 높이 y, z, 바라보는 방향(카메라 heading), 고개(pitch)]
  set(p, eye) {
    const [x, y, z, h, pt] = p;
    this.tgt.x = x; this.tgt.z = z; this.tgt.h = h + Math.PI; this.tgt.p = pt || 0;
    this.tgt.sit = y < eye - 0.3;                                    // 눈높이가 낮으면 소파·벤치에 앉은 것
    this.tgt.lift = this.tgt.sit ? 0 : Math.max(0, y - eye);         // 점프
    this.seen = performance.now();
    if (!this.inited) { this.inited = true; this.g.position.set(x, 0, z); this.g.rotation.y = this.tgt.h; }
  }
  update(dt) {
    this.t += dt;
    const p = this.g.position, T = this.tgt, tx = T.x + this.ox, tz = T.z + this.oz;
    const dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz);
    if (d > 6) { p.x = tx; p.z = tz; }                                // 순간이동(VR·다시 접속): 바로
    else { const k = 1 - Math.exp(-dt * 7); p.x += dx * k; p.z += dz * k; }
    const sp = Math.min(d, 6) * 7;                                    // 대략 걷는 빠르기 (m/s)
    this.walk += ((T.sit ? 0 : Math.min(1, sp / 1.4)) - this.walk) * Math.min(1, dt * 6);
    this.phase += dt * (6 + Math.min(sp, 4) * 2.2) * (this.walk > 0.02 ? 1 : 0);
    p.y += ((T.lift || 0) - p.y) * Math.min(1, dt * 14);
    let a = T.h - this.g.rotation.y; a = Math.atan2(Math.sin(a), Math.cos(a));
    this.g.rotation.y += a * Math.min(1, dt * 8);
    this.fig.animate({ t: this.t, phase: this.phase, walk: this.walk, sit: T.sit, look: T.p });
    this.shadow.visible = !T.sit;
    return d > 0.01 || this.walk > 0.02 || Math.abs(a) > 0.01;
  }
}
let shadowMat = null;
function SHADOW() {
  if (shadowMat) return shadowMat;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(0,0,0,.42)'); r.addColorStop(0.6, 'rgba(0,0,0,.18)'); r.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  shadowMat = new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false });
  return shadowMat;
}

/* ---------- 실시간 연결 ----------
   보내는 것: {t:'hi', look}, {t:'p', p:[x,y,z,heading,pitch]}
   받는 것: {t:'init', id, peers:[{id, look, p}]}, {t:'join', id, look}, {t:'p', id, p}, {t:'bye', id} */
export function connectPresence(url, look, on) {
  let ws = null, tries = 0, closed = false, last = '', lastSent = 0, timer = 0;
  function open() {
    if (closed) return;
    try { ws = new WebSocket(url); } catch (e) { return retry(); }
    ws.onopen = () => { tries = 0; last = ''; ws.send(JSON.stringify({ t: 'hi', look })); on.open && on.open(); };
    ws.onmessage = (e) => {
      let m; try { m = JSON.parse(e.data); } catch (err) { return; }
      if (!m || typeof m !== 'object') return;
      if (m.t === 'init' && Array.isArray(m.peers)) { on.reset(); m.peers.forEach((q) => { on.join(q.id, cleanLook(q.look)); if (okP(q.p)) on.move(q.id, q.p); }); }
      else if (m.t === 'join') on.join(m.id, cleanLook(m.look));
      else if (m.t === 'p' && okP(m.p)) on.move(m.id, m.p);
      else if (m.t === 'bye') on.leave(m.id);
    };
    ws.onclose = () => { ws = null; on.reset(); retry(); };
    ws.onerror = () => { /* onclose 가 이어서 옴 */ };
  }
  function retry() { if (closed) return; tries++; clearTimeout(timer); timer = setTimeout(open, Math.min(60000, 1500 * 2 ** Math.min(tries, 6))); }
  const okP = (p) => Array.isArray(p) && p.length >= 4 && p.every((v) => typeof v === 'number' && isFinite(v));
  open();
  return {
    send(p, now) {                                                   // 바뀌었을 때만, 1초에 최대 10번 (가만히 있으면 20초마다 한 번)
      if (!ws || ws.readyState !== 1) return;
      const r = p.map((v, i) => (i < 3 ? Math.round(v * 100) / 100 : Math.round(v * 1000) / 1000));
      const s = JSON.stringify(r);
      if (now - lastSent < 100 || (s === last && now - lastSent < 20000)) return;
      last = s; lastSent = now; ws.send('{"t":"p","p":' + s + '}');
    },
    close() { closed = true; clearTimeout(timer); if (ws) ws.close(); },
  };
}
