import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { simulate, at, P, FPS, ss } from "./motion.js";
const q = new URLSearchParams(location.search), num = (k, d) => Number(q.get(k) ?? d);
const W = num("w", 1400), HH = Math.round(W * 0.46), SAMPLES = num("n", 24), theme = q.get("theme") ?? "dark", every = num("every", 1), tag = q.get("tag") ?? "0";
const log = (m) => fetch("/log?" + tag, { method: "POST", body: String(m) });
window.onerror = (m, u, l) => log("ERR " + m + " " + l); window.onunhandledrejection = (e) => log("ERR " + (e.reason?.stack || e.reason));
const V3 = THREE.Vector3;

/* ---------- renderer: many cheap samples per frame, averaged in linear light ---------- */
const r = new THREE.WebGLRenderer({ alpha: true, antialias: false, preserveDrawingBuffer: true, premultipliedAlpha: true });
r.setPixelRatio(1); r.setSize(W, HH); r.setClearColor(0, 0); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.autoClear = false;
const rt = new THREE.WebGLRenderTarget(W, HH, { type: THREE.HalfFloatType, samples: 4 }), acc = new THREE.WebGLRenderTarget(W, HH, { type: THREE.FloatType, depthBuffer: false });
const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), qs = new THREE.Scene(), qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); quad.frustumCulled = false; qs.add(quad);
const vs = "varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}";
const add = new THREE.ShaderMaterial({ uniforms: { t: { value: rt.texture }, k: { value: 1 } }, vertexShader: vs, fragmentShader: "uniform sampler2D t;uniform float k;varying vec2 u;void main(){vec4 c=texture2D(t,u);gl_FragColor=vec4(min(c.rgb,vec3(12.)),c.a)*k;}", blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor, depthTest: false, depthWrite: false });
const fin = new THREE.ShaderMaterial({ uniforms: { t: { value: acc.texture } }, vertexShader: vs, depthTest: false, depthWrite: false, blending: THREE.NoBlending, fragmentShader: `uniform sampler2D t;varying vec2 u;
vec3 neutral(vec3 c){float s=.76,d=.15;float x=min(c.r,min(c.g,c.b));float o=x<.08?x-6.25*x*x:.04;c-=o;float p=max(c.r,max(c.g,c.b));if(p<s)return c;float e=1.-s;float n=1.-e*e/(p+e-s);c*=n/p;float g=1.-1./(d*(p-n)+1.);return mix(c,vec3(n),g);}
void main(){vec4 c=texture2D(t,u);float a=clamp(c.a,0.,1.);vec3 l=a>0.001?c.rgb/a:vec3(0.);l=neutral(l);vec3 s=mix(1.055*pow(max(l,0.),vec3(1./2.4))-.055,l*12.92,step(l,vec3(.0031308)));gl_FragColor=vec4(s*a,a);}` });

/* ---------- light: a large soft key, a bright rim, and a sky sampled one direction at a time ---------- */
const scene = new THREE.Scene(), pm = new THREE.PMREMGenerator(r);
scene.environment = pm.fromScene(new RoomEnvironment(), 0.03).texture; scene.environmentIntensity = 0.42;
const mk = (c, i, size) => { const l = new THREE.DirectionalLight(c, i); l.castShadow = true; l.shadow.mapSize.set(size, size); l.shadow.bias = -0.0006; l.shadow.normalBias = 0.012; l.shadow.radius = 1.5; Object.assign(l.shadow.camera, { left: -3.2, right: 3.2, top: 3.4, bottom: -2.6, near: 0.5, far: 24 }); scene.add(l, l.target); return l; };
const key = mk(0xfff0e0, 2.5, 2048), sky = mk(0xe9f1ff, 1.75, 1024), rim = new THREE.DirectionalLight(0xffffff, theme === "dark" ? 2.6 : 1.5); scene.add(rim, rim.target);
let rot = 0; const halton = (i, b) => { let f = 1, x = 0; while (i > 0) { f /= b; x += f * (i % b); i = Math.floor(i / b); } return x; };

/* ---------- skeleton ---------- */
const g = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync("paul-funko.glb"); g.scene.updateMatrixWorld(true);
const EXT = 0.16, SOLE = -1 - EXT, CX = -0.015, HIPX = 0.128;
const B = {}, order = [], bone = (n, parent, x, y, z) => { const b = new THREE.Bone(); b.name = n; b.userData.at = new V3(x, y, z); b.position.copy(b.userData.at); if (parent) { b.position.sub(B[parent].userData.at); B[parent].add(b); } B[n] = b; order.push(b); };
bone("pelvis", null, CX, -0.62, 0.05); bone("chest", "pelvis", CX, -0.42, 0.05); bone("head", "chest", -0.01, -0.1, 0.07); bone("hair", "head", -0.01, 0.3, 0);
bone("uaL", "chest", 0.215, -0.17, 0.06); bone("faL", "uaL", 0.305, -0.4, 0.06); bone("uaR", "chest", -0.25, -0.17, 0.05); bone("faR", "uaR", -0.335, -0.4, 0.06);
for (const [s, x] of [["L", CX + HIPX], ["R", CX - HIPX]]) { bone("th" + s, "pelvis", x, -0.66, 0.06); bone("sh" + s, "th" + s, x, -0.855, 0.065); bone("ft" + s, "sh" + s, x, SOLE + 0.11, 0.05); }
const I = Object.fromEntries(order.map((b, i) => [b.name, i])), skeletonRoot = new THREE.Group(), figure = new THREE.Group();
skeletonRoot.add(B.pelvis); figure.add(skeletonRoot); scene.add(figure); figure.updateMatrixWorld(true);
const skeleton = new THREE.Skeleton(order);
const M = THREE.MeshPhysicalMaterial, tint = new THREE.Color(0.98, 0.92, 0.86), warm = new THREE.Color(0xffc7a8);
const mats = {
  skin: new M({ vertexColors: true, color: tint, roughness: 0.5, clearcoat: 0.18, clearcoatRoughness: 0.45, sheen: 0.5, sheenRoughness: 0.55, sheenColor: warm }),
  hair: new M({ vertexColors: true, roughness: 0.42, clearcoat: 0.4, clearcoatRoughness: 0.3 }),
  suit: new M({ vertexColors: true, roughness: 0.78, sheen: 0.9, sheenRoughness: 0.5, sheenColor: new THREE.Color(0x5d78c8) }),
  shirt: new M({ vertexColors: true, roughness: 0.7, sheen: 0.4 }), gold: new M({ color: 0xd9a84e, metalness: 1, roughness: 0.25, envMapIntensity: 2.4 }),
  shoe: new M({ vertexColors: true, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 1.8 }), cap: new M({ vertexColors: true, roughness: 0.7 }) };
for (const m of Object.values(mats)) m.side = THREE.DoubleSide;
let suitCol = [0.03, 0.05, 0.16], eyes = []; const skinPts = [];
g.scene.traverse((o) => { if (o.userData?.eyes) eyes = o.userData.eyes; });
g.scene.traverse((o) => { if (o.isMesh && o.material.name === "suit" && o.name.startsWith("body")) { const c = o.geometry.attributes.color, v = [0, 0, 0]; for (let i = 0; i < c.count; i++) { v[0] += c.getX(i); v[1] += c.getY(i); v[2] += c.getZ(i); } suitCol = v.map((x) => x / c.count); } });
const todo = []; g.scene.traverse((o) => o.isMesh && todo.push(o));
for (const o of todo) {
  const part = o.name.split("_")[0], mat = o.material.name, src = o.geometry, n = src.attributes.position.count, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), v = new V3(), nm = new THREE.Matrix3().getNormalMatrix(o.matrixWorld);
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(src.attributes.position, i).applyMatrix4(o.matrixWorld); const x = v.x, y0 = v.y, z = v.z;
    if (part === "body" && y0 < -0.66) v.y -= EXT * Math.min(1, (-0.66 - y0) / 0.2);
    const y = v.y, c = src.attributes.color; let cc = c ? [c.getX(i), c.getY(i), c.getZ(i)] : [1, 1, 1];
    if (part === "body" && mat === "skin" && y < -0.26) cc = suitCol; // paint left on the jacket by the hands
    if (mat === "cap" || (mat === "skin" && ((part === "body" && Math.abs(x - CX) > 0.12) || (part.startsWith("arm") && y > -0.53)))) cc = suitCol;
    if (part.startsWith("arm") && mat === "suit" && y <= -0.53) cc = [0.66, 0.36, 0.2]; // and paint left on the hands by the sleeves
    if (part === "body" && mat === "suit" && y0 < -0.88 && (y0 < -0.93 || z > 0.12)) cc = [0.012, 0.012, 0.014];
    if (mat === "shoe") cc = [0.012, 0.012, 0.014];
    if (part === "head" && mat === "skin") skinPts.push([x, y, z, ...cc]);
    let w = [];
    if (part === "head") { const k = mat === "hair" ? 0.85 * ss(0.1, 0.95, y) : 0; w = [["head", 1 - k], ["hair", k]]; }
    else if (part.startsWith("arm")) { const s = part.at(-1), k = ss(-0.33, -0.47, y) || 0, kk = 1 - ss(-0.47, -0.33, y); w = [["ua" + s, 1 - kk], ["fa" + s, kk]]; }
    else { const leg = 1 - ss(-0.76, -0.63, y), L = y > -0.76 ? ss(CX - 0.05, CX + 0.05, x) : x > CX ? 1 : 0, foot = mat === "shoe" ? 1 : 1 - ss(SOLE + 0.08, SOLE + 0.17, y), shin = (1 - ss(-0.92, -0.79, y)) * (1 - foot), thigh = 1 - shin - foot, chest = (1 - leg) * ss(-0.6, -0.36, y);
      const s = L >= 0.5 ? "L" : "R", l = Math.max(L, 1 - L); w = leg > 0.999 && l > 0.999 ? [["th" + s, thigh], ["sh" + s, shin], ["ft" + s, foot]] : [["pelvis", 1 - leg - chest], ["chest", chest], ["thL", leg * L], ["thR", leg * (1 - L)]]; }
    v.toArray(pos, i * 3); new V3().fromBufferAttribute(src.attributes.normal, i).applyMatrix3(nm).normalize().toArray(nor, i * 3); col.set(cc, i * 3);
    const tot = w.reduce((a, b) => a + b[1], 0) || 1; w.forEach(([b, k], j) => { si[i * 4 + j] = I[b]; sw[i * 4 + j] = k / tot; });
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.BufferAttribute(pos, 3)); geo.setAttribute("normal", new THREE.BufferAttribute(nor, 3)); geo.setAttribute("color", new THREE.BufferAttribute(col, 3)); geo.setAttribute("skinIndex", new THREE.BufferAttribute(si, 4)); geo.setAttribute("skinWeight", new THREE.BufferAttribute(sw, 4)); geo.setIndex(src.index);
  const m = new THREE.SkinnedMesh(geo, mats[mat] ?? mats.suit); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; figure.add(m); m.bind(skeleton, new THREE.Matrix4());
}
/* eyes: glossy domes, a lid, and the curved line of a smiling eye */
const dark = new M({ color: 0x050506, roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 3.2 }), lash = new M({ color: 0x1d120c, roughness: 0.6 });
const HEADPOS = g.scene.getObjectByName("head").getWorldPosition(new V3()); // eye positions are stored relative to the head
const face = eyes.map((e) => {
  const n = new V3(...e.n).normalize(), p = new V3(...e.p).add(HEADPOS), near = skinPts.filter((s) => { const d = Math.hypot(s[0] - p.x, s[1] - p.y, s[2] - p.z); return d > e.r * 1.35 && d < e.r * 2 && s[1] < p.y; }), avg = [3, 4, 5].map((i) => near.reduce((a, s) => a + s[i], 0) / near.length);
  const s = new THREE.Group(); s.position.copy(p).addScaledVector(n, -0.004).sub(B.head.userData.at); B.head.add(s); s.quaternion.setFromUnitVectors(new V3(0, 0, 1), n);
  const R = e.r * 1.1, dome = (k, m, flat) => { const o = new THREE.Mesh(new THREE.SphereGeometry(k, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2), m), h = new THREE.Group(); o.rotation.x = Math.PI / 2; h.add(o); h.scale.z = flat; o.castShadow = o.receiveShadow = true; s.add(h); return h; };
  const ball = dome(R, dark, 0.32), skin = mats.skin.clone(); skin.vertexColors = false; skin.color = new THREE.Color(...avg).multiply(tint);
  const lid = dome(R * 1.16, skin, 0.3), arc = new THREE.Mesh(new THREE.TorusGeometry(R * 0.8, R * 0.15, 12, 40, Math.PI * 0.86), lash); arc.rotation.z = Math.PI * 0.07; arc.position.set(0, -R * 0.35, R * 0.1); s.add(arc);
  return { ball, lid, arc, R };
});

/* ---------- pose ---------- */
const armX = B.uaL.position.x;
const L1 = 0.195, L2 = Math.abs(SOLE + 0.11 + 0.855), HIP = -0.66 - SOLE, m4 = new THREE.Matrix4(), tv = new V3();
function pose(o) {
  const st = Math.max(0, -o.crouch), dn = Math.max(0, o.crouch), sy = 1 - dn * 0.42 + st * 0.5, sx = 1 / Math.sqrt(sy);
  figure.position.set(o.x, o.y, 0); figure.rotation.y = o.yaw; figure.scale.set(sx, sy, sx);
  B.pelvis.position.set(CX, HIP + 0.04 - dn * 0.95 + st * 0.15, 0.05 - dn * 0.25); B.pelvis.rotation.set(o.lean * 0.45 + dn * 0.7, 0, o.roll * 0.5);
  B.chest.rotation.set(o.lean * 0.55 - dn * 0.25, o.twist, o.roll * 0.5); B.head.rotation.set(o.hx - o.lean * 0.7 - dn * 0.35, o.hy, o.hz - o.roll); B.hair.rotation.set(o.hairX, 0, o.hairZ);
  B.uaL.rotation.set(o.lx, -0.25 * o.wave, o.lz); B.uaR.rotation.set(o.rx, 0, o.rz); B.faL.rotation.set(-o.le, 0, o.lew); B.faR.rotation.set(-o.re, 0, 0); B.uaL.scale.setScalar(1 + 0.42 * o.wave); B.uaL.position.x = armX + 0.05 * o.wave; B.faL.scale.setScalar(1 + 0.12 * o.wave);
  B.pelvis.updateMatrix(); m4.copy(B.pelvis.matrix).invert();
  for (const [s, f] of [["L", o.L], ["R", o.R]]) {
    const hx = s === "L" ? HIPX : -HIPX, a = f[2], lift = 0.11 + Math.max(0, a) * 0.1; // the heel rises around the toes
    tv.set(CX + hx, f[1] + lift, 0.05 + f[0] + Math.max(0, a) * 0.03).applyMatrix4(m4).sub(B["th" + s].position);
    const d = Math.min(L1 + L2 - 0.002, Math.hypot(tv.y, tv.z)), base = Math.atan2(-tv.z, -tv.y), ca = (L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), cb = (L1 * L1 + L2 * L2 - d * d) / (2 * L1 * L2);
    const th = base - Math.acos(Math.min(1, Math.max(-1, ca))), kn = Math.PI - Math.acos(Math.min(1, Math.max(-1, cb)));
    B["th" + s].rotation.x = th; B["sh" + s].rotation.x = kn; B["ft" + s].rotation.x = a - (B.pelvis.rotation.x + th + kn);
  }
  for (const e of face) { const c = Math.max(o.lid, o.happy); e.ball.visible = c < 0.97; e.lid.visible = c > 0.03; e.lid.scale.y = Math.max(0.01, c); e.lid.position.y = e.R * 1.03 * (1 - c); e.arc.visible = o.happy > 0.5 || o.lid > 0.93; e.arc.scale.y = o.happy > 0.5 ? 1 : -0.35; e.arc.position.set(0, o.happy > 0.5 ? -e.R * 0.35 : -e.R * 0.1, e.R * 0.32); }
  figure.updateMatrixWorld(true);
}

/* ---------- the year ---------- */
const data = await (await fetch("weeks.json")).json(), sim = simulate(data), nW = data.length;
const LV = (theme === "dark" ? ["#1c242e", "#12543f", "#1f8463", "#35b98c", "#5fe3b1"] : ["#d5dbe1", "#6cc7a2", "#41ad86", "#1f8a67", "#0f6249"]).map((c) => new THREE.Color(c)), HOT = new THREE.Color(theme === "dark" ? "#8dffd2" : "#12c98d");
const cells = []; data.forEach((w, i) => { cells.push({ i, j: -1, lv: 0 }); w.forEach((lv, j) => cells.push({ i, j, lv })); });
const box = new RoundedBoxGeometry(P * 0.9, P * 0.9, 0.62, 4, 0.032), cubes = new THREE.InstancedMesh(box, new M({ roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.35 }), cells.length); cubes.castShadow = cubes.receiveShadow = true; cubes.frustumCulled = false; scene.add(cubes);
const crumbs = new THREE.InstancedMesh(new RoundedBoxGeometry(1, 1, 1, 2, 0.18), new M({ color: HOT, roughness: 0.45 }), 40); crumbs.castShadow = true; crumbs.frustumCulled = false; scene.add(crumbs);
const cM = new THREE.Matrix4(), cQ = new THREE.Quaternion(), cE = new THREE.Euler(), cS = new V3(1, 1, 1), cC = new THREE.Color();
function world(o) {
  cells.forEach((c, k) => { const top = Math.max(0, data[c.i].length), depth = c.j < 0 ? 0.35 : (c.j + 1) / top; // a landing presses the top blocks most
    cM.makeTranslation(sim.X(c.i), (c.j + 0.5) * P + o.blocks[c.i] * (0.25 + 0.75 * depth), 0); cubes.setMatrixAt(k, cM);
    const reach = c.j < 0 && top ? 0 : Math.max(0, 1 - (top - 1 - c.j) * 0.3), gl = Math.min(1, o.glow[c.i] * reach); cC.copy(LV[c.lv]).lerp(HOT, 0.85 * gl); cubes.setColorAt(k, cC); });
  cubes.instanceMatrix.needsUpdate = true; cubes.instanceColor.needsUpdate = true;
  for (let i = 0; i < 40; i++) { const b = o.bits[i]; if (b) { cE.set(b[3], b[3] * 0.7, b[3] * 0.4); cM.compose(tv.set(b[0], b[1] + b[4] / 2, b[2]), cQ.setFromEuler(cE), cS.setScalar(Math.max(1e-4, b[4]))); } else cM.makeScale(0, 0, 0); crumbs.setMatrixAt(i, cM); }
  crumbs.instanceMatrix.needsUpdate = true;
}
const cam = new THREE.PerspectiveCamera(15, W / HH, 1, 80);
function shoot(o, jx, jy) {
  const wide = 12.75 * o.cz, dist = wide / 2 / (Math.tan((15 * Math.PI) / 360) * (W / HH)); cam.position.set(o.cx - dist * 0.025, o.cy + dist * 0.15, dist * 0.985); cam.lookAt(o.cx, o.cy, 0); cam.setViewOffset(W, HH, jx, jy, W, HH); cam.updateMatrixWorld();
}
const page = new OffscreenCanvas(W, HH), c2 = page.getContext("2d"), u = W / 900, ink = theme === "dark" ? ["#f0f6fc", "#9198a1"] : ["#1f2328", "#59636e"];
function title() { // the name sits behind him, so he drops in and jumps in front of it
  c2.clearRect(0, 0, W, HH); c2.textBaseline = "alphabetic"; c2.fillStyle = ink[0]; c2.font = `800 ${50 * u}px "Avenir Next"`; c2.letterSpacing = `${-1.1 * u}px`; c2.fillText("Paul-Antoine Bonin", 18 * u, 58 * u);
  c2.fillStyle = ink[1]; c2.font = `500 ${19 * u}px "Avenir Next"`; c2.letterSpacing = "0px"; c2.fillText("Formal maths, ML and useful tools", 21 * u, 90 * u);
}
async function frame(f) {
  r.setRenderTarget(acc); r.clear(); // the same light samples every frame, so still things stay still
  for (let s = 0; s < SAMPLES; s++) {
    const a = halton(s + 1, 2), b = halton(s + 1, 3), c = (halton(s + 1, 5) + rot) % 1, d = (halton(s + 1, 7) + rot) % 1, o = at(sim, (f + (s + 0.5) / SAMPLES * 0.5) / FPS);
    pose(o); world(o); shoot(o, a - 0.5, b - 0.5);
    const cx = o.x, cy = Math.min(o.y, 3) + 0.7;
    const aim = (l, x, y, z) => { l.target.position.set(cx, cy, 0); l.position.set(cx + x, cy + y, z); l.target.updateMatrixWorld(); l.updateMatrixWorld(); };
    aim(key, 3.6 + (c - 0.5) * 3.4, 7.6 + (d - 0.5) * 2.4, 6.2 + (b - 0.5) * 2.6);
    const ph = c * Math.PI * 2, el = Math.sqrt(1 - d * 0.92), rr = Math.sqrt(1 - el * el); aim(sky, Math.cos(ph) * rr * 10, el * 10, Math.sin(ph) * rr * 10 * (Math.sin(ph) < 0 ? 0.55 : 1)); sky.intensity = 1.75;
    aim(rim, -5, 4.2, -6);
    r.setRenderTarget(rt); r.clear(); r.render(scene, cam);
    add.uniforms.k.value = 1 / SAMPLES; quad.material = add; r.setRenderTarget(acc); r.render(qs, qc);
  }
  quad.material = fin; r.setRenderTarget(null); r.clear(); r.render(qs, qc);
  title(); c2.drawImage(r.domElement, 0, 0); const im = c2.getImageData(0, 0, W, HH), px = im.data; for (let i = 3; i < px.length; i += 4) { const a = px[i]; px[i] = a > 246 ? 255 : a < 9 ? 0 : Math.round(a / 15) * 15; } c2.putImageData(im, 0, 0); // 16 levels of edge: half the file
  const b = await page.convertToBlob({ type: "image/png" }); await fetch(`/save/${theme}-${String(f).padStart(4, "0")}.png`, { method: "POST", body: b });
}
const list = q.get("f") ? q.get("f").split(",").map(Number) : Array.from({ length: Math.ceil(sim.frames / every) }, (_, i) => i * every).filter((_, i) => i % num("of", 1) === num("part", 0));
await log(`frames=${sim.frames} T=${sim.T.toFixed(2)} poster=${sim.poster} ${JSON.stringify(sim.marks)}`); const t0 = performance.now();
for (const f of list) await frame(f);
await log(`rendered ${list.length} in ${((performance.now() - t0) / 1000).toFixed(1)}s`); await log("done");
