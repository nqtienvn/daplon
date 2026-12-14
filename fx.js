// Âm thanh tổng hợp bằng Web Audio (không cần file) + hệ hạt instanced chạy trên GPU.
import * as THREE from 'three';

// ---------- Âm thanh ----------
// Mức chỉnh của người chơi (bảng phím G), lưu trong localStorage. 1 = mặc định.
const DEFAULTS = { master: 0.8, thump: 1, crinkle: 1, clank: 1, pitch: 1 };
export const sound = { ...DEFAULTS, ...JSON.parse(localStorage.getItem('dapLon.sound') || '{}') };
export function saveSound() {
  localStorage.setItem('dapLon.sound', JSON.stringify(sound));
  if (out) out.gain.value = sound.master;
}
export function resetSound() { Object.assign(sound, DEFAULTS); saveSound(); }

let ctx, out, noiseBuf;
function ac() {
  if (!ctx) {
    ctx = new AudioContext();
    out = ctx.createGain();
    out.gain.value = sound.master;
    out.connect(ctx.createDynamicsCompressor()).connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
const rnd = (a, b) => a + Math.random() * (b - a);
function env(t, peak, attack, decay) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  g.connect(out);
  return g;
}
function noiseBurst(t, peak, decay, type, freq, q) {
  const s = ctx.createBufferSource();
  s.buffer = noiseBuf;
  const f = ctx.createBiquadFilter();
  f.type = type; f.frequency.value = freq * sound.pitch; f.Q.value = q;
  s.connect(f).connect(env(t, peak, 0.002, decay));
  s.start(t, rnd(0, 0.5));
  s.stop(t + decay + 0.05);
}
// Tiếng đập khô: sóng trầm hạ tần số nhanh, không ngân (người chơi không muốn tiếng rung kim loại)
function thud(t, vol, from, to, decay) {
  const o = ctx.createOscillator();
  o.frequency.setValueAtTime(from * sound.pitch, t);
  o.frequency.exponentialRampToValueAtTime(to * sound.pitch, t + decay * 0.8);
  o.connect(env(t, vol, 0.003, decay));
  o.start(t); o.stop(t + decay + 0.05);
}

export const sfx = {
  unlock: () => ac(),
  // Búa ép lon: tiếng "cộp" trầm + chuỗi tiếng nhôm nhăn "rắc rắc"
  crush(strength = 1) {
    const t = ac().currentTime;
    const th = strength * sound.thump, cr = strength * sound.crinkle;
    if (th > 0) {
      thud(t, 0.9 * th, rnd(95, 125), 40, 0.18);
      noiseBurst(t, 0.5 * th, 0.05, 'lowpass', 900, 0.7);
    }
    if (cr > 0) {
      const n = 5 + Math.floor(Math.random() * 5);
      for (let i = 0; i < n; i++) {
        noiseBurst(t + rnd(0, 0.11), rnd(0.2, 0.55) * cr, rnd(0.015, 0.05), 'bandpass', rnd(1500, 6500), rnd(1.5, 5));
      }
    }
  },
  // Búa nện vào chặn (hụt) hoặc vào lon đã dẹt: tiếng "cạch" khô, không ngân
  clank(vol = 1) {
    const v = vol * sound.clank;
    if (v <= 0) return;
    const t = ac().currentTime;
    thud(t, 0.7 * v, rnd(160, 200), 60, 0.1);
    noiseBurst(t, 0.45 * v, 0.03, 'bandpass', 1800, 1);
  },
};

// ---------- Hệ hạt ----------
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3();
export class Particles {
  constructor(scene, geometry, material, max, { drag = 0.5, shadows = false } = {}) {
    this.mesh = new THREE.InstancedMesh(geometry, material, max);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = shadows;
    this.max = max;
    this.drag = drag;
    this.list = [];
    scene.add(this.mesh);
  }
  spawn(pos, vel, life, size, spin = 0, color = null) {
    if (this.list.length >= this.max) this.list.shift();
    this.list.push({
      p: pos.clone(), v: vel.clone(), life, size, color,
      r: new THREE.Vector3(rnd(0, 6), rnd(0, 6), rnd(0, 6)),
      w: new THREE.Vector3(rnd(-spin, spin), rnd(-spin, spin), rnd(-spin, spin)),
    });
  }
  // floorY(p): độ cao mặt đỡ tại vị trí hạt; chạm thì hạt biến mất
  update(dt, floorY) {
    const keep = [];
    for (const a of this.list) {
      a.life -= dt;
      a.v.y -= 9.81 * dt;
      a.v.multiplyScalar(1 - this.drag * dt);
      a.p.addScaledVector(a.v, dt);
      a.r.addScaledVector(a.w, dt);
      if (a.life > 0 && a.p.y > floorY(a.p)) keep.push(a);
    }
    this.list = keep;
    keep.forEach((a, i) => {
      _s.setScalar(a.size * Math.min(1, a.life * 5));
      _m.compose(a.p, _q.setFromEuler(_e.setFromVector3(a.r)), _s);
      this.mesh.setMatrixAt(i, _m);
      if (a.color) this.mesh.setColorAt(i, a.color);
    });
    this.mesh.count = keep.length;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
