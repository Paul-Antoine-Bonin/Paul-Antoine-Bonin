// The performance: everything the body, the blocks and the camera do, simulated at 240 Hz.
export const P = 0.23, FPS = 30, HZ = 240, G = 17;
const { sin, cos, PI, min, max, abs, sqrt, exp, floor } = Math, TAU = 2 * PI;
const clamp = (v, a, b) => max(a, min(b, v)), lerp = (a, b, k) => a + (b - a) * k;
export const ss = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const pulse = (a, b, c, d, x) => ss(a, b, x) * (1 - ss(c, d, x));
const spr = (w, z, x = 0) => ({ x, v: 0, k: w * w, c: 2 * z * w });
const step = (s, target, dt, f = 0) => { s.v += (s.k * (target - s.x) - s.c * s.v + f) * dt; s.x += s.v * dt; return s.x; };

export function simulate(weeks) {
  const n = weeks.length, X = (i) => (i - (n - 1) / 2) * P;
  const H = (i) => (weeks[i] ? weeks[i].length * P : 0), first = weeks.findIndex((w) => w.length);
  // he stands across two neighbouring weeks at most one block apart; his weight levels them
  const low = (i) => min(weeks[i].length, weeks[i + 1].length), ok = (i) => i >= 0 && i + 1 < n && abs(weeks[i].length - weeks[i + 1].length) <= 1;
  const best = (a, b) => { let r = -1; for (let i = a; i <= b; i++) if (ok(i) && (r < 0 || low(i) >= low(r))) r = i; return r; };

  /* ---- plan: drop in, run the quiet months, climb the busy ones, wave, leap out ---- */
  const x0 = X(4), tLand = 0.75, tGo = 1.95, V = 3.5, ramp = 0.4;
  const jumpFrom = X(first - 3), tRunEnd = tGo + ramp / 2 + (jumpFrom - x0) / V;
  const last = best(n - 8, n - 4), stops = []; let at0 = first + 1;
  for (;;) { let s = best(at0, min(at0 + 3, last - 3)); if (stops.length && s >= 0 && low(s) < 2) s = best(at0, min(at0 + 5, last - 3)); /* skip the dips */ if (s < 0) { if (at0 + 3 >= last - 3) break; at0 += 1; continue; } stops.push(s); at0 = s + 3; }
  stops.push(last);
  const hops = []; let t = tRunEnd, a = { x: jumpFrom, y: 0 };
  stops.forEach((i, k) => {
    const b = { x: X(i + 0.5), y: low(i) * P }, end = k === stops.length - 1;
    const apex = max(a.y, b.y) + (end ? 0.5 : 0.3), up = sqrt(2 * (apex - a.y) / G), down = sqrt(2 * (apex - b.y) / G);
    hops.push({ t0: t, t1: t + up + down, a, b, vy: G * up, end, col: i });
    t += up + down + (end ? 0 : 0.15); a = b;
  });
  const tTop = hops.at(-1).t1, tWave = tTop + 0.75, tWaveEnd = tWave + 2.1, tOut = tWaveEnd + 0.75, vOut = 11.5, tEnd = tOut + 1.35;
  const T = Math.ceil(tEnd * FPS) / FPS, N = Math.round(T * HZ), top = a;

  /* ---- where the soles are at time t ---- */
  const sole = (t) => {
    if (t < tLand) { const d = tLand - t; return { x: x0, y: 0.5 * G * d * d, air: 1, vy: -G * t }; }
    if (t < tGo) return { x: x0, y: 0, air: 0, vx: 0 };
    if (t < tRunEnd) { const u = t - tGo, x = u < ramp ? 0.5 * V * u * u / ramp : V * (u - ramp / 2); return { x: x0 + x, y: 0, air: 0, run: 1, vx: V * min(1, u / ramp) }; }
    for (const h of hops) {
      if (t < h.t0) return { x: h.a.x, y: h.a.y, air: 0, vx: 0 };
      if (t < h.t1) { const u = t - h.t0, k = u / (h.t1 - h.t0); return { x: lerp(h.a.x, h.b.x, k), y: h.a.y + h.vy * u - 0.5 * G * u * u, air: 1, k, vy: h.vy - G * u, vx: (h.b.x - h.a.x) / (h.t1 - h.t0), hop: h }; }
    }
    if (t < tOut) return { x: top.x, y: top.y, air: 0, vx: 0 };
    const u = t - tOut; return { x: top.x + 0.5 * u, y: top.y + vOut * u - 0.35 * G * u * u, air: 1, vy: vOut, out: u };
  };

  /* ---- springs ---- */
  const S = { crouch: spr(17, 0.42), lean: spr(12, 0.55), roll: spr(9, 0.5), yaw: spr(10, 0.8), twist: spr(13, 0.6), hy: spr(10, 0.62), hx: spr(12, 0.34), hz: spr(10, 0.4),
    hairX: spr(19, 0.16), hairZ: spr(19, 0.16), lx: spr(17, 0.5), lz: spr(15, 0.45), le: spr(16, 0.45), lew: spr(20, 0.6), rx: spr(17, 0.5), rz: spr(15, 0.45), re: spr(16, 0.45),
    cx: spr(4.2, 1, 0), cy: spr(6.5, 1, 2.3), cz: spr(3.6, 1, 1) };
  const blocks = weeks.map(() => spr(21, 0.24)), glow = new Float64Array(n), bits = [];
  const hits = [{ t: tLand, col: 4, y: 0, power: 1.5 }, ...hops.map((h) => ({ t: h.t1, col: h.col, y: h.b.y, power: h.end ? 1.35 : 0.85 }))];
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const steps = []; const Lam = 1.42, duty = 0.36; let vyPrev = 0, vxPrev = 0, foot = -1;
  const states = [], dt = 1 / HZ, feet = {};

  for (let f = 0; f <= N; f++) {
    const t = f * dt, s = sole(t), vy = s.vy ?? 0, vx = s.vx ?? 0;
    const o = { t, x: s.x, y: s.y, air: s.air };
    /* impacts */
    for (const h of hits) if (t >= h.t && t - dt < h.t) {
      S.crouch.v += 2.9 * h.power; S.hx.v += 3.4 * h.power; S.lz.v += 5 * h.power; S.rz.v -= 5 * h.power; S.lean.v += 1.1 * h.power;
      for (let i = 0; i < n; i++) { const d = abs(i - h.col - (h.t === tLand ? 0 : 0.5)); if (d < 9) steps.push({ t: h.t + d * 0.028, i, v: -1.75 * h.power * exp(-d * 0.5), g: 1.1 * exp(-d * 0.55) }); }
      for (let k = 0; k < 10; k++) { const sd = k % 2 ? 1 : -1; bits.push({ t: h.t, x: s.x + sd * (0.14 + rnd() * 0.16), y: h.y + 0.02, z: 0.1 + rnd() * 0.24, vx: sd * (0.5 + rnd() * 1.3), vy: 1.4 + rnd() * 1.9, vz: 0.2 + rnd() * 0.9, r: rnd() * 6, w: (rnd() - 0.5) * 16, s: 0.028 + rnd() * 0.034, floor: h.y }); }
    }
    for (const p of steps) if (t >= p.t && t - dt < p.t) { blocks[p.i].v += p.v; glow[p.i] = max(glow[p.i], p.g); }
    const press = new Float64Array(n);
    hops.forEach((h, k) => { const off = hops[k + 1]?.t0 ?? tOut; if (t >= h.t1 && t < off) for (const i of [h.col, h.col + 1]) press[i] = -max(0, H(i) - h.b.y); });
    for (let i = 0; i < n; i++) { step(blocks[i], press[i], dt); glow[i] *= exp(-dt * 2.6); }
    o.blocks = blocks.map((b) => b.x); o.glow = Array.from(glow);

    /* run cycle: the phase follows the distance, so a planted foot stays planted */
    const runW = s.run ? ss(0, 0.22, t - tGo) * (1 - ss(tRunEnd - 0.1, tRunEnd, t)) : 0;
    const ph = s.run ? (s.x - x0) / Lam + 0.1 : 0;
    const path = (p) => { p -= floor(p); const reach = duty * Lam / 2;
      if (p < duty) { const k = p / duty; return { z: lerp(reach, -reach, k), y: 0, a: lerp(-0.22, 0.55, ss(0.35, 1, k)) }; }
      const k = (p - duty) / (1 - duty); return { z: lerp(-reach, reach, ss(0, 1, k)) - 0.1 * sin(PI * k) * (1 - k), y: 0.3 * sin(PI * min(1, k * 1.08)) * (1 - 0.35 * k), a: lerp(0.55, -0.22, ss(0.1, 0.92, k)) + 0.5 * sin(PI * min(1, k * 1.7)) }; };
    const idleL = { z: 0.0, y: 0, a: 0 }, idleR = { z: 0.0, y: 0, a: 0 };
    const mix = (a, b, k) => ({ z: lerp(a.z, b.z, k), y: lerp(a.y, b.y, k), a: lerp(a.a, b.a, k) });
    let L = mix(idleL, path(ph), runW), R = mix(idleR, path(ph + 0.5), runW);
    if (runW > 0.5) { const w = floor(ph * 2); if (w !== foot) { foot = w; const i = Math.round((s.x + 0.2) / P + (n - 1) / 2); [[0, -0.42, 0.85], [-1, -0.2, 0.4], [1, -0.2, 0.4]].forEach(([d, v, g]) => weeks[i + d] && steps.push({ t: t + dt, i: i + d, v, g })); S.crouch.v += 0.32; S.hx.v += 0.5; } }
    if (s.air && s.hop) { const k = s.k, tuck = pulse(0, 0.32, 0.5, 0.92, k), kick = 1 - ss(0, 0.3, k), reach = ss(0.6, 0.95, k);
      L = { z: 0.2 * tuck - 0.1 * kick + 0.07 * reach, y: 0.24 * tuck, a: 0.7 * kick - 0.25 * tuck - 0.18 * reach * (1 - ss(0.95, 1, k)) };
      R = { z: -0.2 * tuck - 0.16 * kick + 0.02 * reach, y: 0.15 * tuck, a: 0.9 * kick + 0.55 * tuck - 0.12 * reach * (1 - ss(0.95, 1, k)) }; }
    else if (s.air && s.out !== undefined) { const k = ss(0.02, 0.22, s.out); L = { z: 0.05 * k, y: 0.17 * k, a: 0.7 * (1 - k) + 0.2 }; R = { z: -0.09 * k, y: 0.09 * k, a: 0.7 }; }
    else if (s.air) { const k = 1 - ss(tLand - 0.16, tLand, t); L = { z: 0.09 * k, y: 0.13 * k, a: 0.3 * k }; R = { z: -0.09 * k, y: 0.05 * k, a: 0.55 * k }; }
    // feet ease between poses everywhere but in the run, where a planted foot must not drift
    const kf = lerp(1 - exp(-dt / 0.03), 1, ss(0.5, 1, runW) ** 3);
    [["L", L], ["R", R]].forEach(([s, v]) => { feet[s] = [v.z, v.y, v.a].map((x, i) => (feet[s] ? lerp(feet[s][i], x, kf) : x)); o[s] = feet[s]; });

    /* body targets */
    const crouches = [[tGo - 0.26, tGo - 0.1, tGo, tGo + 0.12, 0.09], [tRunEnd - 0.12, tRunEnd - 0.03, tRunEnd, tRunEnd + 0.05, 0.1], [tOut - 0.42, tOut - 0.12, tOut - 0.05, tOut + 0.02, 0.2]];
    let cr = 0; for (const [a, b, c, d, m] of crouches) cr += m * pulse(a, b, c, d, t);
    for (const h of hops.slice(1)) cr += 0.11 * pulse(h.t0 - 0.13, h.t0 - 0.06, h.t0 - 0.03, h.t0 + 0.02, t);
    if (s.air) cr -= 0.05;
    const bob = runW * 0.034 * cos(2 * TAU * (ph - duty / 2)); // lowest at mid-stance
    o.crouch = clamp(step(S.crouch, cr, dt), -0.1, 0.25) + bob;
    const facing = ss(tGo - 0.5, tGo - 0.12, t) * (1 - ss(tTop + 0.12, tTop + 0.5, t));
    o.yaw = step(S.yaw, 1.36 * facing, dt) + (s.out !== undefined ? TAU * ss(0, 0.62, s.out) : 0);
    const wv = pulse(tWave, tWave + 0.3, tWaveEnd - 0.12, tWaveEnd + 0.25, t);
    o.wave = wv;
    o.lean = step(S.lean, 0.24 * runW + (s.hop ? lerp(0.24, -0.05, s.k) : 0) + 0.3 * pulse(tOut - 0.4, tOut - 0.12, tOut - 0.04, tOut, t), dt);
    o.roll = step(S.roll, 0.13 * wv, dt);
    const swing = sin(TAU * (ph + 0.08));
    o.twist = step(S.twist, -0.24 * runW * swing - 0.26 * facing, dt);
    /* gaze: a look at us, down the road, up at the climb, back to us */
    const peekUs = pulse(1.05, 1.2, 1.45, 1.6, t), glance = pulse(tGo + 0.75, tGo + 0.95, tGo + 1.3, tGo + 1.5, t);
    o.hy = step(S.hy, (-0.16 - 0.55 * glance) * facing + 0.12 * runW * swing, dt);
    o.hx = step(S.hx, -0.16 * runW + 0.045 * (s.air ? clamp(vy, -5, 5) : 0) * (s.hop ? 0.7 : 0.4) - 0.05 * wv - 0.42 * pulse(tOut - 0.3, tOut - 0.1, tOut + 0.3, tOut + 0.6, t) + 0.04 * peekUs, dt);
    o.hz = step(S.hz, -0.15 * wv + 0.1 * peekUs + 0.05 * runW * swing, dt);
    /* hair keeps going when the head stops */
    const ay = clamp((vy - vyPrev) / dt, -60, 60), ax = clamp((vx - vxPrev) / dt, -40, 40); vyPrev = vy; vxPrev = vx;
    o.hairX = clamp(step(S.hairX, -0.035 * vx * facing, dt, -S.hx.v * 5 + ay * 0.12), -0.16, 0.16); o.hairZ = clamp(step(S.hairZ, 0, dt, -S.hz.v * 5 - ax * 0.05), -0.13, 0.13);
    /* arms: x swings (minus is forward), z lifts sideways, e bends the elbow, w swings the raised forearm */
    const up = s.hop ? pulse(0, 0.25, 0.55, 1, s.k) : 0, fall = s.air && !s.hop && s.out === undefined ? 1 : 0, out = s.out !== undefined ? 1 : 0;
    const wind = pulse(tOut - 0.42, tOut - 0.14, tOut - 0.05, tOut + 0.02, t) + 0.6 * pulse(tRunEnd - 0.12, tRunEnd - 0.03, tRunEnd, tRunEnd + 0.04, t);
    o.lx = step(S.lx, runW * (0.95 * swing) - 0.5 * up + 0.8 * wind - 0.22 * wv, dt);
    o.rx = step(S.rx, -runW * (0.95 * swing) - 0.9 * up + 0.8 * wind, dt);
    o.lz = step(S.lz, 0.1 + 0.06 * runW + 1.0 * up + 1.7 * fall + 2.5 * out + 1.22 * wv, dt);
    o.rz = step(S.rz, -0.06 - 0.06 * runW - 0.8 * up - 1.7 * fall - 2.5 * out - 0.06 * wv, dt);
    o.le = step(S.le, 1.35 * runW + 0.5 * up + 0.12, dt); o.re = step(S.re, 1.35 * runW + 0.5 * up + 0.12, dt);
    o.lew = step(S.lew, wv * (0.8 + 0.5 * sin((t - tWave) * TAU * 1.55)), dt);
    /* eyes */
    const bl = (at) => max(0, 1 - abs(t - at) / 0.075); o.lid = max(bl(1.02), bl(1.55), bl(tGo + 1.4), bl(tTop + 0.32), bl(tWaveEnd + 0.3), bl(tLand + 0.03));
    o.happy = pulse(tWave + 0.32, tWave + 0.42, tWaveEnd - 0.35, tWaveEnd - 0.25, t);
    /* camera: wide, close while he runs, wide again for the wave */
    const close = ss(1.25, 1.9, t) * (1 - ss(tWaveEnd - 0.1, tOut - 0.05, t));
    o.cx = step(S.cx, close * clamp(s.x + 1.25, X(0) + 3.9, X(n - 1) - 3.9), dt);
    o.cy = step(S.cy, lerp(2.3, 1.62 + 0.9 * min(s.y, 1.75), close), dt);
    o.cz = step(S.cz, 1 - 0.33 * close, dt);
    o.bits = bits.filter((b) => t >= b.t && t < b.t + 0.75).map((b) => { const u = t - b.t; let y = b.vy * u - 5.5 * u * u; const tt = b.vy / 5.5; if (u > tt) y = max(0, 0.35 * b.vy * (u - tt) - 5.5 * (u - tt) ** 2); return [b.x + b.vx * u * (1 - 0.35 * u), b.floor + y, b.z + b.vz * u, b.r + b.w * u * (1 - 0.5 * u), b.s * (1 - ss(0.45, 0.75, u))]; });
    states.push(o);
  }
  // the last half second eases into the first frame, so the loop has no seam
  const z = states[0]; for (const o of states) { const k = ss(T - 0.6, T, o.t); if (k > 0) { for (const c of ["cx", "cy", "cz"]) o[c] = lerp(o[c], z[c], k); o.blocks = o.blocks.map((v) => v * (1 - k)); o.glow = o.glow.map((v) => v * (1 - k)); } }
  return { T, frames: Math.round(T * FPS), states, X, poster: Math.round((tWave + 0.95) * FPS), marks: { tLand, tGo, tRunEnd, tTop, tWave, tOut } };
}

const mixv = (a, b, k) => (Array.isArray(a) ? a.map((v, i) => mixv(v, b[i] ?? v, k)) : typeof a === "number" ? a + (b - a) * k : a);
export function at(sim, t) {
  const f = clamp(t * HZ, 0, sim.states.length - 1.001), i = floor(f), k = f - i, a = sim.states[i], b = sim.states[i + 1], o = {};
  for (const key in a) o[key] = key === "bits" ? (a.bits.length === b.bits.length ? mixv(a.bits, b.bits, k) : a.bits) : mixv(a[key], b[key], k);
  return o;
}
