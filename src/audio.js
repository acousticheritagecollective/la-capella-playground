// Real-time auralisation.
//   dry path : loudspeaker -> propagation delay -> air/occlusion filter -> THREE.PositionalAudio (HRTF) -> master
//   wet path : loudspeaker -> same delay -> shared bus -> convolution with the measured 1st-order ambisonic IR (W Y Z X)
//              -> rotation with the listener's head -> binaural decoding -> master
import * as THREE from 'three';
import { blocked } from './space.js';
const C = 343;
export const dB = v => v <= -60 ? 0 : Math.pow(10, v / 20);

export class Engine {
  constructor(camera, meta) { this.camera = camera; this.meta = meta; this.ready = false; this.hp = true; this.roomDb = 0; this.stepDb = 0; this.stepI = 0; this.foot = 1; this.flat = true; }
  async init(assets) {
    const li = this.listener = new THREE.AudioListener(); this.camera.add(li); const ctx = this.ctx = li.context; li.setMasterVolume(dB(-4));
    const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -3; lim.knee.value = 2; lim.ratio.value = 20; lim.attack.value = .002; lim.release.value = .15; li.setFilter(lim); this.lim = lim;
    this.master = li.getInput(); this.meter = ctx.createAnalyser(); this.meter.fftSize = 1024; lim.connect(this.meter);
    const [ir, steps] = await Promise.all([ctx.decodeAudioData(assets.ir), ctx.decodeAudioData(assets.steps)]); this.steps = steps;
    if (ir.numberOfChannels < 4) throw new Error('This browser could not decode the four-channel impulse response.');
    const k = this.meta.irScale; this.ir = ir;
    // W-Y-Z-X (AmbiX, SN3D). Front of the array faces the end wall: X -> world z, Y -> world x, Z -> world y
    const pair = (a, b) => { const B = ctx.createBuffer(2, ir.length, ctx.sampleRate); [a, b].forEach((s, c) => { const d = B.getChannelData(c), q = ir.getChannelData(s); for (let i = 0; i < d.length; i++) d[i] = q[i] * k; }); return B; };
    const conv = buf => { const c = ctx.createConvolver(); c.normalize = false; c.buffer = buf; return c; };
    const bus = this.bus = ctx.createGain(); bus.channelCount = 1; bus.channelCountMode = 'explicit';
    this.eqBuf = ctx.createBuffer(1, assets.eq.length, ctx.sampleRate); this.eqBuf.getChannelData(0).set(assets.eq); this.eqOff = ctx.createBuffer(1, 64, ctx.sampleRate); this.eqOff.getChannelData(0)[0] = 1;
    this.eq = conv(this.eqBuf); bus.connect(this.eq);
    const cA = conv(pair(0, 1)), cB = conv(pair(2, 3)); this.eq.connect(cA); this.eq.connect(cB);
    const sA = ctx.createChannelSplitter(2), sB = ctx.createChannelSplitter(2); cA.connect(sA); cB.connect(sB);
    const g = v => { const n = ctx.createGain(); n.gain.value = v; n.channelCount = 1; n.channelCountMode = 'explicit'; return n; };
    this.rot = [0, 1, 2].map(() => [g(0), g(0), g(0)]); const head = [g(1), g(1), g(1), g(1)]; sA.connect(head[0], 0);
    for (let h = 0; h < 3; h++) { sA.connect(this.rot[h][0], 1); sB.connect(this.rot[h][1], 0); sB.connect(this.rot[h][2], 1); this.rot[h].forEach(n => n.connect(head[h + 1])); }
    this.wet = ctx.createGain(); this.wet.connect(this.master);
    this.dec = { hp: await this.binaural(), sp: this.stereo() }; this.hrir = head.map((n, i) => { const c = conv(this.dec.hp[i]); n.connect(c); c.connect(this.wet); return c; });
    this.stepBus = ctx.createGain(); const pan = this.stepPan = ctx.createStereoPanner(); this.stepBus.connect(pan); pan.connect(this.master); this.stepSend = ctx.createGain(); this.stepSend.gain.value = 1; this.stepBus.connect(this.stepSend); this.stepSend.connect(bus);
    this.ready = true;
  }
  // First-order decoder measured from the browser's own HRTF set, equalised for a diffuse field
  async binaural() {
    const sr = this.ctx.sampleRate, N = 512, dirs = []; for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) dirs.push([x, y, z].map(v => v / Math.sqrt(3)));
    const h = []; for (const d of dirs) { const o = new OfflineAudioContext(2, N, sr), b = o.createBuffer(1, N, sr); b.getChannelData(0)[0] = 1; const s = o.createBufferSource(); s.buffer = b; const p = o.createPanner(); p.panningModel = 'HRTF'; p.refDistance = 1; p.rolloffFactor = 0; if (p.positionX) { p.positionX.value = d[0]; p.positionY.value = d[1]; p.positionZ.value = d[2]; } else p.setPosition(...d); s.connect(p); p.connect(o.destination); s.start(); const r = await o.startRendering(); h.push([r.getChannelData(0).slice(), r.getChannelData(1).slice()]); }
    let en = 0; for (const q of h) for (const c of q) for (const v of c) en += v * v; if (en < 1e-3) return this.stereo();
    const g = 3 * .75, F = [0, 1, 2, 3].map(c => [0, 1].map(e => { const a = new Float32Array(N); dirs.forEach((d, i) => { const w = (c ? g * d[c - 1] : 1) / 8; const q = h[i][e]; for (let n = 0; n < N; n++) a[n] += w * q[n]; }); return a; }));
    // diffuse-field equaliser, linear phase
    const K = N / 2 + 1, cs = new Float64Array(N), sn = new Float64Array(N); for (let i = 0; i < N; i++) { cs[i] = Math.cos(2 * Math.PI * i / N); sn[i] = Math.sin(2 * Math.PI * i / N); }
    const pw = a => { const o = new Float64Array(K); for (let k = 0; k < K; k++) { let x = 0, y = 0; for (let n = 0; n < N; n++) { const j = k * n % N; x += a[n] * cs[j]; y -= a[n] * sn[j]; } o[k] = x * x + y * y; } return o; };
    const tgt = new Float64Array(K), act = new Float64Array(K); h.forEach(q => q.forEach(a => pw(a).forEach((v, k) => tgt[k] += v / 16))); F.forEach((f, c) => f.forEach(a => pw(a).forEach((v, k) => act[k] += v * (c ? 1 / 3 : 1) / 2)));
    const eq = new Float64Array(K); for (let k = 0; k < K; k++) { const w = Math.max(1, Math.round(k * .12)); let a = 0, b = 0; for (let j = Math.max(0, k - w); j <= Math.min(K - 1, k + w); j++) { a += tgt[j]; b += act[j]; } eq[k] = Math.min(4, Math.max(.3, Math.sqrt(a / (b + 1e-9)))); }
    const M = 128, fir = new Float32Array(M); for (let n = 0; n < M; n++) { let s = eq[0] + eq[K - 1] * Math.cos(Math.PI * (n - M / 2)); for (let k = 1; k < K - 1; k++) s += 2 * eq[k] * Math.cos(2 * Math.PI * k * (n - M / 2) / N); fir[n] = s / N * (.5 - .5 * Math.cos(2 * Math.PI * n / M)); }
    return F.map(f => { const B = this.ctx.createBuffer(2, N + M, sr); f.forEach((a, e) => { const o = B.getChannelData(e); for (let i = 0; i < N; i++) if (a[i]) for (let j = 0; j < M; j++) o[i + j] += a[i] * fir[j]; }); return B; });
  }
  stereo() { return [[.6, .6], [-.6, .6], [0, 0], [0, 0]].map(([l, r]) => { const B = this.ctx.createBuffer(2, 64, this.ctx.sampleRate); B.getChannelData(0)[0] = l; B.getChannelData(1)[0] = r; return B; }); }
  setHeadphones(on) { this.hp = on; const d = on ? this.dec.hp : this.dec.sp; this.hrir.forEach((c, i) => c.buffer = d[i]); this.chains?.forEach(c => c.pa.panner.panningModel = on ? 'HRTF' : 'equalpower'); }
  setFlat(on) { this.flat = on; this.eq.buffer = on ? this.eqBuf : this.eqOff; }
  setRoom(v) { this.roomDb = v; this.wet.gain.setTargetAtTime(dB(v), this.ctx.currentTime, .05); }
  setMaster(v) { this.listener.setMasterVolume(dB(v)); }

  // ---- loudspeakers
  chain(object) {
    const ctx = this.ctx, g = (v = 1) => { const n = ctx.createGain(); n.gain.value = v; return n; };
    const c = { in: g(), level: g(), delay: ctx.createDelay(.5), lp: ctx.createBiquadFilter(), send: g(.0), src: null, occ: 0, d: -1 };
    c.in.channelCount = 1; c.in.channelCountMode = 'explicit'; c.lp.type = 'lowpass'; c.lp.frequency.value = 20000; c.lp.Q.value = .5;
    c.in.connect(c.level); c.level.connect(c.delay); c.delay.connect(c.lp); c.delay.connect(c.send); c.send.connect(this.bus);
    const pa = c.pa = new THREE.PositionalAudio(this.listener); pa.setNodeSource(c.lp); pa.setRefDistance(1); pa.setRolloffFactor(1); pa.setMaxDistance(1000); pa.setDistanceModel('inverse'); pa.setDirectionalCone(100, 300, .28); pa.panner.panningModel = this.hp ? 'HRTF' : 'equalpower'; object.add(pa);
    (this.chains ||= new Set()).add(c); return c;
  }
  dropChain(c) { this.stop(c); this.chains.delete(c); try { c.pa.parent?.remove(c.pa); c.pa.disconnect(); } catch { } c.send.disconnect(); c.delay.disconnect(); c.lp.disconnect(); }
  // buffer -> loudspeaker. channel 'mix' or 0..n. len: loop length shared by linked loudspeakers
  play(c, buffer, { channel = 'mix', loop = false, when = 0, len = 0, onended } = {}) {
    this.stop(c); const ctx = this.ctx, s = ctx.createBufferSource(); let b = buffer;
    if (loop && len > buffer.length) { b = ctx.createBuffer(buffer.numberOfChannels, len, buffer.sampleRate); for (let k = 0; k < buffer.numberOfChannels; k++) b.copyToChannel(buffer.getChannelData(k), k); }
    s.buffer = b; s.loop = loop; if (channel !== 'mix' && channel < b.numberOfChannels) { const sp = ctx.createChannelSplitter(b.numberOfChannels); s.connect(sp); sp.connect(c.in, +channel); c.split = sp; } else s.connect(c.in);
    s.onended = () => { if (c.src === s) { this.stop(c); onended?.(); } }; s.start(when); c.src = s;
  }
  // ---- live audio inputs: audio interfaces, BlackHole, Loopback, VB-Cable... One stream per device, shared by every loudspeaker
  async input(id) {
    const k = id || 'default'; this.inputs ||= new Map(); let x = this.inputs.get(k); if (x) return x;
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { deviceId: id ? { exact: id } : undefined, echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: { ideal: 16 }, sampleRate: { ideal: this.ctx.sampleRate } } });
    const tr = stream.getAudioTracks()[0], src = this.ctx.createMediaStreamSource(stream), n = Math.max(1, tr.getSettings().channelCount || src.channelCount || 2), sp = this.ctx.createChannelSplitter(n); src.connect(sp);
    x = { id: k, stream, src, sp, n, label: tr.label }; this.inputs.set(k, x); return x;
  }
  live(c, x, channel) { this.stop(c); const g = this.ctx.createGain(); const one = channel !== 'mix' && channel < x.n; if (one) x.sp.connect(g, channel); else x.src.connect(g); g.connect(c.in); c.live = g; c.liveFrom = one ? [x.sp, channel] : [x.src]; }
  prune(keep) { this.inputs?.forEach((x, k) => { if (!keep.includes(x)) { x.stream.getTracks().forEach(t => t.stop()); x.src.disconnect(); this.inputs.delete(k); } }); }
  stop(c) { if (c.live) { const [n, ch] = c.liveFrom; try { ch === undefined ? n.disconnect(c.live) : n.disconnect(c.live, ch); } catch { } c.live.disconnect(); c.live = null; }
    if (c.src) { const s = c.src; c.src = null; s.onended = null; try { s.stop(); } catch { } s.disconnect(); c.split?.disconnect(); c.split = null; } }
  // ---- video sound
  media(el) { const s = el ? this.ctx.createMediaElementSource(el) : null, sp = this.ctx.createChannelSplitter(2), g = this.ctx.createGain(); g.channelCount = 2; g.channelCountMode = 'explicit'; s?.connect(g); g.connect(sp); return { s, g, sp, routes: [] }; }
  route(m, list) { m.routes.forEach(r => { try { r.disconnect(); } catch { } }); try { m.sp.disconnect(); } catch { } m.routes = []; for (const { chain, ch } of list) { const g = this.ctx.createGain(); g.gain.value = ch === 'mix' ? .5 : 1; if (ch !== 1) m.sp.connect(g, 0); if (ch !== 0) m.sp.connect(g, 1); g.connect(chain.in); m.routes.push(g); } }
  dropMedia(m) { this.route(m, []); m.s?.disconnect(); m.live?.disconnect(); m.g.disconnect(); }

  footstep(speed) {
    if (!this.ready || this.ctx.state !== 'running') return; const s = this.ctx.createBufferSource(), g = this.ctx.createGain(); s.buffer = this.steps; let i; do i = Math.floor(Math.random() * this.meta.steps); while (i === this.stepI); this.stepI = i; this.foot *= -1;
    s.playbackRate.value = .94 + Math.random() * .12; g.gain.value = dB(this.stepDb - 9) * (.8 + Math.random() * .3) * (speed > 2 ? 1.25 : 1); if (this.stepDb <= -40) g.gain.value = 0; this.stepPan.pan.value = this.foot * .12; s.connect(g); g.connect(this.stepBus); s.start(0, i * this.meta.stepLen, this.meta.stepLen); s.onended = () => g.disconnect();
  }
  update(dt) {
    if (!this.ready) return; const t = this.ctx.currentTime, e = this.camera.matrixWorld.elements, f = Number.isFinite;
    for (let h = 0; h < 3; h++) for (let a = 0; a < 3; a++) this.rot[h][a].gain.setTargetAtTime(e[h * 4 + a], t, .02);
    const p = this.camera.position, T = this.meta.T; this.chains?.forEach(c => { const o = c.pa.parent; if (!o) return; const q = o.position, d = Math.max(.3, p.distanceTo(q)); if (!f(d)) return;
      const tau = d / C; if (c.d < 0) c.delay.delayTime.value = tau; else c.delay.delayTime.setTargetAtTime(tau, t, .07); c.d = d;   // moving changes the arrival time, as it does in the room
      const occ = blocked(p.x, p.z, q.x, q.z); c.occ += (occ - c.occ) * Math.min(1, dt * 8);
      c.lp.frequency.setTargetAtTime(Math.min(20000, 20000 * Math.exp(-d * .018)) * Math.pow(.035, c.occ), t, .03); c.pa.setVolume(1 - .65 * c.occ);
      /* Barron: the reverberant level falls slightly with distance */ c.send.gain.setTargetAtTime(Math.exp(-.02 * d / T) * (1 - .15 * c.occ), t, .05); });
  }
  castStream() { if (!this.dest) { this.dest = this.ctx.createMediaStreamDestination(); this.lim.connect(this.dest); } return this.dest.stream; }
  level() { if (!this.meter) return 0; const a = this._a ||= new Float32Array(1024); this.meter.getFloatTimeDomainData(a); let m = 0; for (const v of a) m = Math.max(m, Math.abs(v)); return m; }
}
