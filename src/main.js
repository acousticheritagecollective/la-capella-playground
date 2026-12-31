import * as THREE from 'three';
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
import { Pipeline, U, litMaterial, emitMaterial, MAX_SPOTS, MAX_PROJ } from './render.js';
import { Engine, dB } from './audio.js';
import * as space from './space.js';
import { buildUI } from './ui.js';
import { saveProject, openProject } from './project.js';
import { startCast, endCast, casting, watch } from './cast.js';
const $ = id => document.getElementById(id);

const A = window.__ASSETS__;   // base64 strings injected by build.mjs
const bytes = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer;
const D2R = Math.PI / 180;

// ------------------------------------------------------------------ app state
export const app = {
  mode: 'intro', items: [], sel: null, gizmo: 'translate', aiming: false, count: { speaker: 0, spot: 0, projector: 0, image: 0 },
  env: { color: '#fff4e6', power: 60, day: 35, fog: 0, room: 0, steps: 0, master: -4, headphones: true, flat: true, partition: false, quality: 'high' }, dev: { audioinput: [], videoinput: [] },
};
window.__app = app;
export const LIMIT = { speaker: 8, projector: MAX_PROJ, spot: MAX_SPOTS, image: 24 };
export const NAME = { speaker: 'Loudspeaker', spot: 'Spotlight', projector: 'Projector', image: 'Image' };
const canvas = document.getElementById('view');
const pipe = new Pipeline(canvas), scene = pipe.scene, cam = new THREE.PerspectiveCamera(68, 1, .05, 120); app.pipe = pipe; app.cam = cam;
const look = { yaw: Math.PI, pitch: .04 }; cam.rotation.order = 'YXZ'; cam.position.set(0, 1.65, -15.5); app.look = look;
const audio = app.audio = new Engine(cam, A.audio);
const venue = []; let gizmo, ui; let dirty = true; app.touch = () => { dirty = true; };
let panes = [];

// ------------------------------------------------------------------ venue
async function texture(name, { srgb = true, repeat = false } = {}) {
  const im = new Image(); im.src = 'data:image/webp;base64,' + A[name]; await im.decode(); const t = new THREE.Texture(im); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.flipY = false; t.anisotropy = 8; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.needsUpdate = true; return t;
}
async function loadVenue() {
  const stream = new Response(new Blob([bytes(A.geo)]).stream().pipeThrough(new DecompressionStream('gzip'))); const raw = await stream.arrayBuffer();
  const hl = new DataView(raw).getUint32(0, true), H = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, hl))), off = 4 + hl;
  const [face, infill, ends, floor, plaster, detail] = await Promise.all([texture('face'), texture('infill'), texture('ends'), texture('floor', { repeat: true }), texture('plaster', { repeat: true }), texture('detail', { srgb: false, repeat: true })]);
  U.uDetail.value = detail;
  const M = {
    face: litMaterial({ map: face, tint: 0xf3f7ff, bump: 1.9, stone: true, baked: true, rough: .88 }), infill: litMaterial({ map: infill, tint: 0xf3f7ff, bump: 2.3, stone: true, baked: true, rough: .9 }), ends: litMaterial({ map: ends, tint: 0xf3f7ff, bump: 2.0, stone: true, baked: true, rough: .88 }),
    floor: litMaterial({ map: floor, bump: 1.4, stone: true, baked: true, rough: .52, spec: .8, tint: 0xe6e6e6 }), plaster: litMaterial({ map: plaster, tint: 0xeef2fb, bump: 1.2, stone: true, baked: true, rough: .95, spec: .15, detail: .16 }), chapel: litMaterial({ map: plaster, tint: 0xf6f3ee, bump: .2, stone: true, baked: true, rough: .95, spec: .12, detail: .035 }),
    metal: litMaterial({ tint: 0x24262a, baked: true, rough: .5, spec: .7 }), sky: emitMaterial(0xffffff), sky_win: emitMaterial(0xffffff), led: emitMaterial(0xffffff),
  }; app.mats = M;
  const { lo, hi } = H, ex = hi.map((v, i) => v - lo[i]);
  for (const [name, o] of Object.entries(H.mats)) {
    const g = new THREE.BufferGeometry(), at = (T, k) => new T(raw, off + o[k][0], o[k][1]); const q = at(Uint16Array, 'p'), n = o.p[1] / 4, p = new Float32Array(n * 3), b = new Float32Array(n * 3), qb = at(Uint16Array, 'b');
    for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) p[i * 3 + k] = lo[k] + q[i * 4 + k] / 65535 * ex[k]; b[i * 3] = (qb[i * 4] / 65535) ** 2 * 24; b[i * 3 + 1] = (qb[i * 4 + 1] / 65535) ** 2 * 24; b[i * 3 + 2] = qb[i * 4 + 2] / 65535; }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); const nq = at(Int8Array, 'n'), nn = new Float32Array(n * 3); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) nn[i * 3 + k] = nq[i * 4 + k] / 127; g.setAttribute('normal', new THREE.BufferAttribute(nn, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(at(Float32Array, 'u').slice(), 2)); g.setAttribute('aBake', new THREE.BufferAttribute(b, 3)); g.setIndex(new THREE.BufferAttribute(at(Uint16Array, 'i').slice(), 1));
    const m = new THREE.Mesh(g, M[name]); m.name = name; if (['sky', 'sky_win', 'led'].includes(name)) m.layers.set(1); else venue.push(m); scene.add(m);
  }
  // removable lobby partition, present in the scan and in the SketchUp model
  const pm = litMaterial({ tint: 0xd8d4cc, rough: .95, spec: .1 }); for (const [x0, x1, z0, z1] of space.PARTITION) { const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, 3.65, z1 - z0), pm); m.position.set((x0 + x1) / 2, 1.825, (z0 + z1) / 2); m.visible = false; m.name = 'partition'; panes.push(m); venue.push(m); scene.add(m); }
}

// ------------------------------------------------------------------ equipment
const dark = () => litMaterial({ tint: 0x1b1c1e, rough: .45, spec: .6 }), grey = () => litMaterial({ tint: 0x3a3c3f, rough: .5, spec: .6 });
const mesh = (g, m, x = 0, y = 0, z = 0) => { const k = new THREE.Mesh(g, m); k.position.set(x, y, z); return k; };
const cylZ = (r0, r1, h, n = 24) => new THREE.CylinderGeometry(r0, r1, h, n).rotateX(Math.PI / 2);
function model(type) {
  const g = new THREE.Group(), b = new THREE.Group(); g.add(b); g.userData.body = b;
  if (type === 'speaker') {
    b.add(mesh(new THREE.BoxGeometry(.27, .46, .28), dark())); b.add(mesh(cylZ(.098, .098, .012), grey(), 0, -.08, .142), mesh(cylZ(.07, .045, .02), dark(), 0, -.08, .15), mesh(cylZ(.032, .032, .012), grey(), 0, .13, .142));
    const pole = mesh(new THREE.CylinderGeometry(.016, .016, 1, 10), dark()); const foot = mesh(new THREE.CylinderGeometry(.2, .2, .012, 24), dark()); g.add(pole, foot); g.userData.stand = [pole, foot];
  } else if (type === 'spot') {
    b.add(mesh(cylZ(.075, .06, .2), dark(), 0, 0, -.06)); const l = mesh(new THREE.CircleGeometry(.062, 24), emitMaterial(0xffffff), 0, 0, .043); l.layers.set(1); b.add(l); g.userData.lens = l; b.add(mesh(new THREE.BoxGeometry(.18, .014, .03), dark(), 0, .09, -.06));
  } else if (type === 'projector') {
    b.add(mesh(new THREE.BoxGeometry(.42, .15, .34), litMaterial({ tint: 0xb9bbbb, rough: .5 }), 0, 0, -.2)); b.add(mesh(cylZ(.05, .055, .05), dark(), .0, 0, -.02)); const l = mesh(new THREE.CircleGeometry(.038, 24), emitMaterial(0xffffff), 0, 0, .007); l.layers.set(1); b.add(l); g.userData.lens = l;
  } else { const m = mesh(new THREE.PlaneGeometry(1, 1), litMaterial({ side: THREE.DoubleSide })); b.add(m); g.userData.plane = m; }
  return g;
}
const testCard = (() => { let t; return () => { if (t) return t; const c = document.createElement('canvas'); c.width = 1280; c.height = 720; const x = c.getContext('2d'); x.fillStyle = '#26333a'; x.fillRect(0, 0, 1280, 720); x.strokeStyle = '#dfe9ea'; x.lineWidth = 3; for (let i = 0; i <= 16; i++) { x.beginPath(); x.moveTo(i * 80, 0); x.lineTo(i * 80, 720); x.stroke(); } for (let i = 0; i <= 9; i++) { x.beginPath(); x.moveTo(0, i * 80); x.lineTo(1280, i * 80); x.stroke(); } x.lineWidth = 6; x.beginPath(); x.arc(640, 360, 320, 0, 7); x.stroke(); x.strokeRect(5, 5, 1270, 710); x.fillStyle = '#f4f8f8'; x.fillRect(400, 310, 480, 100); x.fillStyle = '#12232a'; x.font = '600 50px Archivo, sans-serif'; x.textAlign = 'center'; x.fillText('Choose a video', 640, 378); t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }; })();

const DEF = {
  speaker: { level: 0, loop: true, channel: 'mix', group: '', src: 'file', device: '' }, spot: { power: 60, angle: 32, soft: 35, color: '#ffd9a6' },
  projector: { power: 70, angle: 38, roll: 0, loop: true, level: 0, routes: {}, src: 'file', device: '' }, image: { width: 2, roll: 0 },
};
export function add(type, opt = {}) {
  if (app.items.filter(i => i.type === type).length >= LIMIT[type]) { ui.toast(`You can place up to ${LIMIT[type]} ${NAME[type].toLowerCase()}s.`); return null; }
  const used = new Set(app.items.filter(i => i.type === type).map(i => i.n)); let n = 1; while (used.has(n)) n++;
  const it = { id: opt.id || crypto.randomUUID(), type, n, pos: new THREE.Vector3(), yaw: 0, pitch: 0, ...structuredClone(DEF[type]) }; const { pos, file, ...rest } = opt; Object.assign(it, rest); it.n = n;
  const g = it.obj = model(type); g.userData.item = it; g.rotation.order = 'YXZ'; scene.add(g);
  if (pos) it.pos.copy(pos); else {
    const f = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion).setY(0).normalize();
    if (type === 'image') { const h = hitVenue(null, -panelShare(), 0); if (h) snap(it, h); else it.pos.set(0, 2, 18.9); }
    else { const d = { speaker: 3.2, spot: 2.6, projector: 1.2 }[type]; it.pos.copy(cam.position).addScaledVector(f, d); for (let k = 0; k < 20 && !space.fits(it.pos.x, it.pos.z, .25); k++) it.pos.addScaledVector(f, -.2); it.pos.y = { speaker: 1.3, spot: 5.1, projector: 3.4 }[type]; const back = type === 'speaker' ? -1 : 1; it.yaw = Math.atan2(f.x * back, f.z * back) / D2R; if (type === 'spot') it.pitch = 55; if (type === 'projector') it.pitch = 4; }
  }
  if (type === 'speaker') it.chain = audio.ready ? audio.chain(g) : null;
  app.items.push(it); place(it); if (file) setFile(it, file); select(it); ui.refresh(); return it;
}
export function remove(it) {
  if (!it) return; if (app.sel === it) select(null); stopLive(it); if (it.chain) audio.dropChain(it.chain); if (it.media) audio.dropMedia(it.media); if (it.video) { it.video.pause(); it.video.removeAttribute('src'); it.video.load(); } if (it.url) URL.revokeObjectURL(it.url); it.tex?.dispose(); it.obj.traverse(o => { o.geometry?.dispose(); }); scene.remove(it.obj); app.items.splice(app.items.indexOf(it), 1);
  if (it.type === 'speaker') for (const p of app.items) if (p.routes) { delete p.routes[it.id]; route(p); } audio.prune?.(app.items.filter(i => i.inp).map(i => i.inp)); dirty = true; ui.refresh();
}
export function duplicate(it) { if (!it) return; const { type, yaw, pitch, file } = it, o = { yaw, pitch, file }; for (const k of Object.keys(DEF[type])) o[k] = structuredClone(it[k]); add(type, { ...o, pos: it.pos.clone().add(new THREE.Vector3(type === 'image' ? 0 : .7, 0, type === 'image' && Math.abs(Math.sin(it.yaw * D2R)) > .7 ? it.width + .2 : 0)) }); }
// Push the data of one item to its 3D object
export function place(it) {
  const g = it.obj; g.position.copy(it.pos); g.rotation.set(it.pitch * D2R, it.yaw * D2R, (it.roll || 0) * D2R, 'YXZ'); const ud = g.userData;
  if (ud.stand) { const h = it.pos.y - space.floorAt(it.pos.x, it.pos.z), show = h > .3 && h < 2.4; ud.stand.forEach(s => s.visible = show); if (show) { const inv = g.quaternion.clone().invert(), down = new THREE.Vector3(0, -1, 0).applyQuaternion(inv); ud.stand[0].scale.y = h - .23; ud.stand[0].position.copy(down).multiplyScalar(.23 + (h - .23) / 2); ud.stand[0].quaternion.copy(inv); ud.stand[1].position.copy(down).multiplyScalar(h - .006); ud.stand[1].quaternion.copy(inv); } }
  if (it.type === 'image') { const a = it.aspect || 1; ud.body.scale.set(it.width, it.width / a, 1); }
  g.updateMatrixWorld(true); dirty = true;
}
export async function setFile(it, file) {
  const fail = m => ui.toast(m);
  try {
    if (it.type === 'speaker') { it.busy = true; ui.refresh(); const buf = await audio.ctx.decodeAudioData(await file.arrayBuffer()); it.buffer = buf; it.file = file; it.busy = false; if (it.channel !== 'mix' && it.channel >= buf.numberOfChannels) it.channel = 'mix'; }
    if (it.type === 'image') { const b = await createImageBitmap(file), m = Math.min(1, 2048 / Math.max(b.width, b.height)), c = document.createElement('canvas'); c.width = Math.round(b.width * m); c.height = Math.round(b.height * m); c.getContext('2d').drawImage(b, 0, 0, c.width, c.height); it.aspect = c.width / c.height; it.tex?.dispose(); it.tex = new THREE.CanvasTexture(c); it.tex.colorSpace = THREE.SRGBColorSpace; it.tex.anisotropy = 8; const pm = it.obj.userData.plane; pm.material = litMaterial({ map: it.tex, side: THREE.DoubleSide, rough: .8 }); it.file = file; place(it); }
    if (it.type === 'projector') {
      if (it.url) URL.revokeObjectURL(it.url); const v = it.video || Object.assign(document.createElement('video'), { playsInline: true, preload: 'auto' }); it.url = URL.createObjectURL(file); await new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = () => no(new Error('video')); v.src = it.url; v.load(); }); v.loop = it.loop; it.file = file;
      if (!it.video) { it.video = v; if (it.media) audio.dropMedia(it.media); it.media = audio.media(v); } it.aspect = v.videoWidth / v.videoHeight || 16 / 9; it.tex?.dispose(); it.tex = new THREE.VideoTexture(v); it.tex.colorSpace = THREE.SRGBColorSpace; v.currentTime = .01; if (!Object.keys(it.routes).length) { const s = app.items.find(i => i.type === 'speaker' && !i.buffer); if (s) it.routes[s.id] = 'mix'; } route(it); place(it);
    }
  } catch (e) { it.busy = false; fail(it.type === 'speaker' ? `${file.name} could not be decoded. Try WAV, MP3, OGG or FLAC.` : it.type === 'projector' ? `${file.name} could not be played. Try MP4 (H.264) or WebM.` : `${file.name} could not be opened. Try JPG, PNG or WebP.`); }
  ui.refresh();
}
export function route(p) { if (!p.media) return; p.media.g.gain.value = dB(p.level); audio.route(p.media, Object.entries(p.routes).map(([id, ch]) => { const s = app.items.find(i => i.id === id); return s?.chain ? { chain: s.chain, ch } : null; }).filter(Boolean)); }

// ------------------------------------------------------------------ live inputs
const liveError = e => window.self !== window.top ? 'Live inputs are blocked while this page runs inside another page. Open the downloaded page on its own in Chrome, Edge or Firefox.' : e?.name === 'NotAllowedError' ? 'The browser was not allowed to use this input. Allow it in the site settings and try again.' : e?.name === 'NotFoundError' ? 'This input is not connected.' : 'This input could not be opened: ' + (e?.message || e);
export async function listDevices(kind) {
  try { const md = navigator.mediaDevices; if (!md?.enumerateDevices) throw new Error('this browser has no live inputs'); let d = await md.enumerateDevices();
    if (!d.some(x => x.kind === kind && x.label)) { const s = await md.getUserMedia(kind === 'audioinput' ? { audio: true } : { video: true }); s.getTracks().forEach(t => t.stop()); d = await md.enumerateDevices(); }
    app.dev[kind] = d.filter(x => x.kind === kind && x.deviceId).map(x => ({ id: x.deviceId, label: x.label || 'Unnamed input' })); if (!app.dev[kind].length) ui.toast(kind === 'audioinput' ? 'No audio inputs found.' : 'No cameras or capture devices found.');
  } catch (e) { ui.toast(liveError(e)); } ui.refresh();
}
function stopLive(it) { if (it.stream) { it.stream.getTracks().forEach(t => t.stop()); it.stream = null; } if (it.media?.live) { it.media.live.disconnect(); it.media.live = null; } if (it.lv) { it.lv.srcObject = null; it.lv = null; } }
const vtex = (it, v) => { it.tex?.dispose(); it.tex = v ? new THREE.VideoTexture(v) : null; if (v) { it.tex.colorSpace = THREE.SRGBColorSpace; it.aspect = v.videoWidth / v.videoHeight || 16 / 9; } };
// src: speaker 'file' | 'input'; projector 'file' | 'camera' | 'screen'. open=false only switches the mode
export async function setSource(it, src, device = it.device, open = true) {
  it.src = src; it.device = device || '';
  if (it.type === 'speaker') {
    if (it.chain) audio.stop(it.chain); it.inp = null;
    if (src === 'input' && open) { try { it.inp = await audio.input(it.device); it.deviceLabel = it.inp.label; if (it.channel !== 'mix' && it.channel >= it.inp.n) it.channel = 'mix'; if (app.mode === 'show') start([it]); } catch (e) { ui.toast(liveError(e)); } }
    audio.prune(app.items.filter(i => i.inp).map(i => i.inp));
  } else {
    stopLive(it);
    if (src === 'file') vtex(it, it.video); else if (!open) vtex(it, null);
    else try {
      const md = navigator.mediaDevices, st = src === 'screen' ? await md.getDisplayMedia({ video: { frameRate: { ideal: 30 } }, audio: true }) : await md.getUserMedia({ video: { deviceId: it.device ? { exact: it.device } : undefined, width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 30 } } });
      it.video?.pause(); it.stream = st; const v = it.lv = Object.assign(document.createElement('video'), { muted: true, playsInline: true }); v.srcObject = st; await v.play(); it.deviceLabel = st.getVideoTracks()[0]?.label || ''; vtex(it, v);
      st.getVideoTracks()[0].onended = () => { if (it.stream === st) { stopLive(it); vtex(it, null); ui.toast(`P${it.n}: the live video stopped.`); ui.refresh(); } };
      if (st.getAudioTracks().length) { it.media ||= audio.media(null); it.media.live = audio.ctx.createMediaStreamSource(st); it.media.live.connect(it.media.g); if (!Object.keys(it.routes).length) { const s = app.items.find(i => i.type === 'speaker' && !i.buffer && !i.inp); if (s) it.routes[s.id] = 'mix'; } route(it); }
    } catch (e) { vtex(it, null); ui.toast(liveError(e)); }
    place(it);
  }
  ui.refresh();
}

// ------------------------------------------------------------------ playback
const groupOf = it => it.group ? app.items.filter(i => i.type === 'speaker' && i.group === it.group) : [it];
function loopLen(it) { return it.group ? Math.max(...groupOf(it).filter(i => i.buffer && i.loop).map(i => i.buffer.length), 0) : 0; }
export function start(list, when) { for (const s of list) if (s.chain && (s.src === 'input' ? s.inp : s.buffer)) { s.chain.in.gain.value = 1; s.chain.level.gain.value = dB(s.level); if (s.src === 'input') { audio.live(s.chain, s.inp, s.channel); continue; } audio.play(s.chain, s.buffer, { channel: s.channel, loop: s.loop, len: s.loop ? loopLen(s) : 0, when, onended: () => ui.refresh() }); } }
export async function preview(it) {
  await audio.ctx.resume(); if (it.type === 'projector') { if (!it.video) return; if (it.video.paused) { it.video.play(); } else it.video.pause(); }
  else { const g = groupOf(it), on = g.some(i => i.chain?.src || i.chain?.live); if (on) g.forEach(i => audio.stop(i.chain)); else start(g, audio.ctx.currentTime + .08); } ui.refresh();
}
export function applyLevel(it) { if (it.chain) it.chain.level.gain.setTargetAtTime(dB(it.level), audio.ctx.currentTime, .02); if (it.media) it.media.g.gain.setTargetAtTime(dB(it.level), audio.ctx.currentTime, .02); }
function silence() { for (const i of app.items) { if (i.chain) audio.stop(i.chain); if (i.video && i.src === 'file') { i.video.pause(); i.video.currentTime = .01; } } }
let fade = 1, fadeTo = 1, fadeT = .5; const wait = ms => new Promise(r => setTimeout(r, ms));
let token = 0;
export async function show() {
  if (app.mode !== 'install') return; const k = ++token; select(null); silence(); app.mode = 'show'; ui.mode(); lock(); fadeTo = 0; fadeT = .35; await audio.ctx.resume(); await wait(700); if (k !== token) return;
  const t0 = audio.ctx.currentTime + .25; app.showAt = t0; start(app.items.filter(i => i.type === 'speaker'), t0);   // every loudspeaker shares one sample-accurate start
  setTimeout(() => { if (k === token) for (const i of app.items) if (i.video && i.src === 'file') { i.video.currentTime = 0; i.video.loop = i.loop; i.video.play().catch(() => { }); } }, 240); fadeTo = 1; fadeT = 1.4;
}
export function stop() { castOff(); token++; silence(); app.mode = 'install'; document.exitPointerLock?.(); fadeTo = 1; fadeT = .3; ui.mode(); ui.refresh(); }

// ------------------------------------------------------------------ cast
const people = n => n === 0 ? 'Nobody watching yet' : n === 1 ? '1 person watching' : `${n} people watching`;
function castOff() { if (!casting()) return; endCast(); $('castbox').hidden = true; $('cast').textContent = 'CAST'; }
async function cast() {
  const b = $('cast'); if (casting()) return castOff();
  if (window.self !== window.top) return ui.toast('Casting does not work while this page runs inside another page. Open it from your website.');
  b.disabled = true; b.textContent = 'Connecting';
  try { const link = await startCast(canvas, audio.castStream(), n => { $('castn').textContent = people(n); }); $('castlink').value = link; $('castbox').hidden = false; b.textContent = 'END CAST'; $('castn').textContent = location.protocol === 'file:' ? 'This link only opens on this computer. Start the cast from your website to share it.' : people(0); }
  catch (e) { console.error(e); b.textContent = 'CAST'; ui.toast('The connection service could not be reached. Check the internet connection and try again.'); }
  b.disabled = false;
}
$('cast').addEventListener('click', cast);
$('castcopy').addEventListener('click', () => { const l = $('castlink'); navigator.clipboard?.writeText(l.value).then(() => ui.toast('Link copied'), () => { l.select(); ui.toast('Press Ctrl+C or Cmd+C to copy the link'); }) ?? l.select(); });

// ------------------------------------------------------------------ selection, dragging, aiming
const ray = new THREE.Raycaster(); ray.layers.enable(0); const ndc = new THREE.Vector2();
const setRay = (e, x, y) => { if (e) { const r = canvas.getBoundingClientRect(); ndc.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1); } else ndc.set(x, y); ray.setFromCamera(ndc, cam); };
function hitVenue(e, x, y) { setRay(e, x, y); return ray.intersectObjects(venue.filter(v => v.visible), false).find(h => h.face) || null; }
function hitItem(e) { setRay(e); const v = ray.intersectObjects(venue.filter(v => v.visible), false)[0], h = ray.intersectObjects(app.items.map(i => i.obj), true)[0]; if (!h || (v && v.distance < h.distance - .05)) return null; let o = h.object; while (o && !o.userData.item) o = o.parent; return o?.userData.item || null; }
function snap(it, h) { const n = h.face.normal.clone().transformDirection(h.object.matrixWorld); if (n.dot(ray.ray.direction) > 0) n.negate(); it.pos.copy(h.point).addScaledVector(n, .025); if (Math.abs(n.y) < .8) { it.yaw = Math.atan2(n.x, n.z) / D2R; it.pitch = -Math.asin(n.y) / D2R; } else it.pitch = -90 * Math.sign(n.y); }
export function select(it) { app.sel = it; app.aiming = false; if (it) { gizmo?.attach(it.obj); gizmo?.setMode(app.gizmo); } else gizmo?.detach(); ui?.refresh(); }
export function setGizmo(m) { app.gizmo = m; gizmo.setMode(m); ui.refresh(); }
export function aimAt(it, p) { const d = p.clone().sub(it.pos); it.yaw = Math.round(Math.atan2(d.x, d.z) / D2R * 10) / 10; it.pitch = Math.round(-Math.atan2(d.y, Math.hypot(d.x, d.z)) / D2R * 10) / 10; place(it); ui.refresh(); }
const helper = new THREE.Group(); pipe.overlay.add(helper); const lineMat = new THREE.LineBasicMaterial({ color: 0xffd08a, transparent: true, opacity: .8, depthTest: false });
function drawHelper() {
  helper.children.forEach(c => c.geometry.dispose()); helper.clear(); const it = app.sel; if (!it || app.mode !== 'install' || it.type === 'image') return;
  const f = new THREE.Vector3(0, 0, 1).applyQuaternion(it.obj.quaternion); ray.set(it.pos, f); const h = ray.intersectObjects(venue.filter(v => v.visible), false).find(h => h.distance > .3), L = it.type === 'speaker' ? 1.1 : Math.min(h?.distance || 10, 30), p = []; const put = (x, y, z) => p.push(new THREE.Vector3(x, y, z).applyQuaternion(it.obj.quaternion).add(it.pos)); const seg = (a, b) => { put(...a); put(...b); };
  if (it.type === 'speaker') { seg([0, 0, .2], [0, 0, L]); seg([0, 0, L], [.1, 0, L - .16]); seg([0, 0, L], [-.1, 0, L - .16]); }
  else if (it.type === 'spot') { const r = Math.tan(it.angle / 2 * D2R) * L; for (let i = 0; i < 32; i++) { const a = i / 16 * Math.PI, b = (i + 1) / 16 * Math.PI; seg([r * Math.cos(a), r * Math.sin(a), L], [r * Math.cos(b), r * Math.sin(b), L]); if (i % 8 === 0) seg([0, 0, 0], [r * Math.cos(a), r * Math.sin(a), L]); } }
  else { const w = Math.tan(it.angle / 2 * D2R) * L, q = w / (it.aspect || 16 / 9), c = [[-w, -q, L], [w, -q, L], [w, q, L], [-w, q, L]]; c.forEach((k, i) => { seg(k, c[(i + 1) % 4]); seg([0, 0, 0], k); }); }
  helper.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(p), lineMat));
}
let drag = null; const lock = () => { try { const p = canvas.requestPointerLock?.(); p?.catch?.(() => { }); } catch { } }, locked = () => document.pointerLockElement === canvas;
function pointerDown(e) {
  if (app.mode === 'intro') return; document.activeElement?.blur?.(); if (app.mode === 'show') { if (e.pointerType === 'mouse') lock(); drag = { look: true, x: e.clientX, y: e.clientY }; canvas.setPointerCapture?.(e.pointerId); return; }
  if (app.aiming && app.sel) { const h = hitVenue(e); if (h) aimAt(app.sel, h.point); app.aiming = false; ui.refresh(); return; }
  if (gizmo.axis && gizmo.axis !== 'XYZ') return; const it = e.button === 0 ? hitItem(e) : null; drag = { x: e.clientX, y: e.clientY, moved: 0 }; if (it) { gizmo.enabled = false; if (app.sel !== it) select(it); drag.item = it; const n = new THREE.Vector3(0, 1, 0); drag.plane = new THREE.Plane().setFromNormalAndCoplanarPoint(n, it.pos); setRay(e); const p = ray.ray.intersectPlane(drag.plane, new THREE.Vector3()); drag.off = p && p.distanceTo(it.pos) < 5 ? it.pos.clone().sub(p) : new THREE.Vector3(); } else drag.look = true; canvas.setPointerCapture?.(e.pointerId);
}
function pointerMove(e) {
  if (locked()) { turn(e.movementX, e.movementY, .0022); return; } if (!drag || gizmo?.dragging) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; drag.moved += Math.abs(dx) + Math.abs(dy);
  if (drag.look) return turn(-dx, -dy, .0032); if (drag.moved < 4) return; const it = drag.item;
  if (it.type === 'image') { const h = hitVenue(e); if (h) snap(it, h); } else if (e.shiftKey) { it.pos.y = clamp(it.pos.y - dy * .012, .25, 10); drag.plane.setFromNormalAndCoplanarPoint(new THREE.Vector3(0, 1, 0), it.pos); } else { setRay(e); const p = ray.ray.intersectPlane(drag.plane, new THREE.Vector3()); if (p) { p.add(drag.off); if (p.distanceTo(cam.position) < 45 && space.inside(p.x, p.z)) { it.pos.x = p.x; it.pos.z = p.z; } } } place(it); ui.values();
}
function pointerUp() { if (drag && drag.look && drag.moved < 4 && app.mode === 'install' && app.sel) select(null); drag = null; if (gizmo) gizmo.enabled = true; }
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)); const turn = (dx, dy, k) => { look.yaw -= dx * k; look.pitch = clamp(look.pitch - dy * k, -1.45, 1.45); };
canvas.addEventListener('pointerdown', pointerDown); canvas.addEventListener('pointermove', pointerMove); canvas.addEventListener('pointerup', pointerUp); canvas.addEventListener('pointercancel', pointerUp); canvas.addEventListener('contextmenu', e => e.preventDefault());

const keys = new Set(), typing = e => /INPUT|SELECT|TEXTAREA/.test(e.target.tagName) && !/range|checkbox|color/.test(e.target.type);
addEventListener('keydown', e => {
  if (app.mode === 'intro' || typing(e)) return; const k = e.code; if (/^(Key[WASD]|Arrow)/.test(k)) { if ((e.ctrlKey || e.metaKey)) { if (k === 'KeyD' && app.sel && app.mode === 'install') { e.preventDefault(); duplicate(app.sel); } return; } if (e.target.type === 'range' && k.startsWith('Arrow')) return; keys.add(k); if (k.startsWith('Arrow')) e.preventDefault(); } if (k.startsWith('Shift')) keys.add('Shift');
  if (e.repeat) return; if (k === 'KeyP') app.mode === 'show' ? stop() : show(); if (app.mode !== 'install') return; if (k === 'Delete' || k === 'Backspace') remove(app.sel); if (k === 'Escape') { if (app.aiming) { app.aiming = false; ui.refresh(); } else select(null); } if (k === 'KeyG') setGizmo('translate'); if (k === 'KeyR') setGizmo('rotate');
});
addEventListener('keyup', e => { keys.delete(e.code); if (e.code.startsWith('Shift')) keys.delete('Shift'); }); addEventListener('blur', () => keys.clear());
// drop files straight into the room
addEventListener('dragover', e => e.preventDefault()); addEventListener('drop', e => { e.preventDefault(); if (app.mode !== 'install') return; for (const f of e.dataTransfer.files) addFile(f, e); });
export function addFile(f, e) { if (/^audio/.test(f.type) || /\.(wav|mp3|ogg|flac|m4a|aiff?)$/i.test(f.name)) { const h = e && e.target === canvas && hitVenue(e); const it = add('speaker', { file: f }); if (it && h && Math.abs(h.face.normal.y) > .8) { it.pos.x = h.point.x; it.pos.z = h.point.z; place(it); } } else if (/^video/.test(f.type)) add('projector', { file: f }); else if (/^image/.test(f.type)) { const h = e && e.target === canvas && hitVenue(e); const it = add('image', { file: f }); if (it && h) { snap(it, h); place(it); ui.refresh(); } } else ui.toast(`${f.name} is not an audio, video or image file.`); }

// ------------------------------------------------------------------ light state -> shader
const col = new THREE.Color(), amb = new THREE.Color(), intro = { color: '#1f9fd0', power: 80, day: 6 }; let envMix = 1;
function pushLights() {
  const e = app.env, I = app.mode === 'intro' ? 1 : 0; envMix += ((I ? 1 : 0) - envMix) * .06; if (Math.abs(envMix - I) < .002) envMix = I;
  const g = k => (k / 100) ** 1.8; col.set(e.color).multiplyScalar(g(e.power) * 1.45).lerp(new THREE.Color(intro.color).multiplyScalar(g(intro.power) * 1.45), envMix); U.uGen.value.copy(col);
  const day = THREE.MathUtils.lerp(g(e.day), g(intro.day), envMix); U.uDay.value.setRGB(.82, .93, 1.12).multiplyScalar(day * 4.2); amb.setRGB(.0012, .0013, .0015); amb.r += col.r * .012; amb.g += col.g * .012; amb.b += col.b * .012;
  let s = 0, p = 0; const lamps = app.items.filter(i => i.type === 'spot' || i.type === 'projector'); const list = envMix > .01 && app.mode === 'intro' ? INTRO : lamps;
  for (const it of list) {
    if (it.type === 'spot') { const c = new THREE.Color(it.color), pw = g(it.power) * 130; U.uSPos.value[s].copy(it.pos); U.uSDir.value[s].set(0, 0, 1).applyQuaternion(it.obj.quaternion); U.uSCol.value[s].copy(c).multiplyScalar(pw); const o = it.angle / 2 * D2R, inn = o * (1 - .92 * it.soft / 100); U.uSCone.value[s].set(Math.cos(inn), Math.cos(o)); const fl = pw * 6.28 * (1 - Math.cos(o)) * .00055; amb.r += c.r * fl; amb.g += c.g * fl; amb.b += c.b * fl; it.obj.userData.lens?.material.uniforms.c.value.copy(c).multiplyScalar(1 + pw * .12); it.slot = s; s++; }
    else { const t = it.tex || testCard(); U['uPTex' + p].value = t; U.uPPos.value[p].copy(it.pos); const pw = g(it.power) * 420 * (38 / Math.max(10, it.angle)) ** .7; U.uPGain.value[p] = pw; const fl = pw * .0002; amb.r += fl * .3; amb.g += fl * .3; amb.b += fl * .34; it.obj.userData.lens.material.uniforms.c.value.setScalar(1 + pw * .01); it.slot = p; p++; }
  }
  U.uSN.value = s; U.uPN.value = p; U.uAmb.value.copy(amb); U.uFogD.value = (app.mode === 'intro' ? .0 : 1) * (e.fog / 100) ** 2 * .3; pipe.fog.u.uFogA.value.copy(col).multiplyScalar(.10).add(amb.clone().multiplyScalar(.25)).add(new THREE.Color(.82, .93, 1.1).multiplyScalar(day * .02));
  if (app.mats) { app.mats.sky.uniforms.c.value.setRGB(.85, .95, 1.1).multiplyScalar(day * 9 + .004); app.mats.sky_win.uniforms.c.value.setRGB(.8, .92, 1.1).multiplyScalar(day * 1.4 + .003); app.mats.led.uniforms.c.value.copy(col).multiplyScalar(6); }
  if (dirty) { for (const it of list) { if (it.type === 'spot') pipe.shadow(it.slot, it.pos, it.obj.quaternion, Math.min(150, it.angle + 4), 1, U.uSMat.value[it.slot], [it.obj]); else { const a = it.aspect || 16 / 9, v = 2 * Math.atan(Math.tan(it.angle / 2 * D2R) / a) / D2R; pipe.shadow(MAX_SPOTS + it.slot, it.pos, it.obj.quaternion, v, a, U.uPMat.value[it.slot], [it.obj]); } } dirty = false; drawHelper(); }
}
const ghost = (x, y, z, yaw, pitch, o) => { const obj = new THREE.Object3D(); obj.rotation.set(pitch * D2R, yaw * D2R, 0, 'YXZ'); obj.updateMatrixWorld(); return { type: 'spot', pos: new THREE.Vector3(x, y, z), obj, ...o }; };
const INTRO = [ghost(0, 5.15, 5.4, 0, 52, { angle: 58, soft: 80, power: 78, color: '#ffc07a' }), ghost(.4, 5.15, -5, 170, 70, { angle: 44, soft: 90, power: 30, color: '#ffc98e' })];
export function applyEnv() { const e = app.env; space.state.partition = e.partition; panes.forEach(p => p.visible = e.partition); dirty = true; if (audio.ready) { audio.setRoom(e.room); audio.stepDb = e.steps; audio.setMaster(e.master); } }
let autoQ = true, slow = 0; app.userQuality = q => { autoQ = false; quality(q); };
function watchSpeed(dt) { if (!autoQ || app.mode === 'intro' || document.hidden) return; slow = dt > .036 ? slow + 1 : Math.max(0, slow - 2); if (slow > 75) { slow = 0; const q = { high: 'medium', medium: 'low' }[app.env.quality]; if (q) { quality(q); ui.refresh(); } else autoQ = false; } }
export function quality(q) { app.env.quality = q; pipe.q = { low: .6, medium: .8, high: 1 }[q]; pipe.steps = { low: 16, medium: 24, high: 36 }[q]; resize(); }
function resize() { const w = innerWidth, h = innerHeight; pipe.size(w, h); reframe(); dirty = true; }
// keep the point you look at in the middle of the part of the view that the menu leaves free
function panelShare() { return app.mode === 'install' && !document.body.classList.contains('folded') ? Math.min(.5, 344 / innerWidth) : 0; }
function reframe() { const w = innerWidth, h = innerHeight; cam.aspect = w / h; const s = panelShare() * w / 2; if (s) cam.setViewOffset(w, h, s, 0, w, h); else cam.clearViewOffset(); cam.updateProjectionMatrix(); } addEventListener('resize', resize);

// ------------------------------------------------------------------ walking
const vel = new THREE.Vector2(); let stride = 0, bob = 0;
function walk(dt) {
  const run = keys.has('Shift') ? 3.1 : 1.45; let f = (keys.has('KeyW') || keys.has('ArrowUp')) - (keys.has('KeyS') || keys.has('ArrowDown')), r = (keys.has('KeyD')) - (keys.has('KeyA')); if (keys.has('ArrowLeft')) look.yaw += dt * 1.6; if (keys.has('ArrowRight')) look.yaw -= dt * 1.6; if (app.pad) { f += app.pad.y; r += app.pad.x; }
  const n = Math.hypot(f, r) || 1; f /= Math.max(1, n); r /= Math.max(1, n); const s = Math.sin(look.yaw), c = Math.cos(look.yaw); const tx = (-s * f + c * r) * run, tz = (-c * f - s * r) * run; vel.x += (tx - vel.x) * Math.min(1, dt * 9); vel.y += (tz - vel.y) * Math.min(1, dt * 9);
  const p = cam.position, x0 = p.x, z0 = p.z; const nx = p.x + vel.x * dt, nz = p.z + vel.y * dt, R = .28; if (space.fits(nx, p.z, R)) p.x = nx; else vel.x = 0; if (space.fits(p.x, nz, R)) p.z = nz; else vel.y = 0;
  const d = Math.hypot(p.x - x0, p.z - z0), sp = d / dt; stride += d; bob += d; const len = sp > 2 ? 1.05 : .72; if (stride >= len && sp > .25) { stride = 0; audio.footstep(sp); } if (sp < .1) stride = Math.min(stride, len * .6) || len * .55;
  const eye = space.floorAt(p.x, p.z) + 1.65 + (sp > .3 ? Math.sin(bob / len * Math.PI * 2) * .012 : 0); p.y += (eye - p.y) * Math.min(1, dt * 10);
}
app.goto = (x, z) => { if (space.fits(x, z, .28)) { cam.position.x = x; cam.position.z = z; } };

// ------------------------------------------------------------------ loop
let last = 0, time = 0;
export function frame(now) {
  const dt = Math.min(.1, Math.max(.001, (now - last) / 1000)); last = now; time += dt; watchSpeed(dt);
  if (app.mode === 'intro') { const a = time * .05; cam.position.set(Math.sin(a) * 1.1, 1.65, -9.5 + Math.sin(a * .7) * 1.6); look.yaw = Math.PI - .16 + Math.sin(a * .9) * .07; look.pitch = .13; } else walk(dt);
  cam.rotation.set(look.pitch, look.yaw, 0, 'YXZ'); cam.updateMatrixWorld(true); fade += clamp(fadeTo - fade, -dt / fadeT, dt / fadeT); pipe.comp.u.uFade.value = fade * fade * (3 - 2 * fade);
  audio.update(dt); pushLights(); pipe.render(cam, time, app.mode === 'install'); ui?.frame();
}
app.frame = frame;
function loop(t) { if (!app.paused) frame(t); requestAnimationFrame(loop); }

// ------------------------------------------------------------------ boot
export async function enter() {
  const c = audio.listener?.context || THREE.AudioContext.getContext(); c.resume?.(); if (!audio.ready) await audio.init({ ir: bytes(A.ir), steps: bytes(A.steps), eq: A.eq }); app.items.forEach(i => { if (i.type === 'speaker' && !i.chain) i.chain = audio.chain(i.obj); });
  fadeTo = 0; fadeT = .35; await wait(400); app.mode = 'install'; envMix = 0; dirty = true; look.yaw = Math.PI; look.pitch = .04; cam.position.set(0, 1.65, -13.5); applyEnv(); fadeTo = 1; fadeT = .9; ui.mode(); ui.refresh();
}
export const save = () => saveProject(app), open_ = async f => { try { const d = await openProject(f); [...app.items].forEach(remove); Object.assign(app.env, d.env); applyEnv(); quality(app.env.quality); audio.setHeadphones(app.env.headphones); audio.setFlat(app.env.flat); for (const o of d.items) { const it = add(o.type, { ...o, pos: new THREE.Vector3(...o.pos), file: undefined }); if (it && o.file) await setFile(it, o.file); if (it && (o.src === 'input' || o.src === 'camera')) { const kind = o.src === 'input' ? 'audioinput' : 'videoinput'; if (!app.dev[kind].length) await listDevices(kind); const d = app.dev[kind].find(x => x.label === o.deviceLabel) || app.dev[kind].find(x => x.id === o.device); await setSource(it, o.src, d?.id || o.device, !!d); } else if (it && o.src === 'screen') await setSource(it, 'screen', '', false); } for (const i of app.items) if (i.routes) route(i); select(null); ui.refresh(true); ui.toast('Project opened'); } catch (e) { console.error(e); ui.toast('This file is not a La Capella project.'); } };
const watching = /^#watch-([a-z0-9]{4,12})$/.exec(location.hash);
if (watching) { document.body.dataset.mode = 'watch'; watch(watching[1], $); }
else (async () => {
  try {
    ui = app.ui = buildUI(app, { add, remove, duplicate, place, setFile, route, preview, applyLevel, show, stop, select, setGizmo, aimAt, applyEnv, reframe, quality: q => app.userQuality(q), enter, save, open: open_, addFile, listDevices, setSource, LIMIT, NAME });
    quality((navigator.hardwareConcurrency || 8) <= 4 ? 'medium' : 'high'); await loadVenue();
    gizmo = new TransformControls(cam, canvas); gizmo.setSize(.75); gizmo.setSpace('world'); pipe.overlay.add(gizmo.getHelper());
    gizmo.addEventListener('objectChange', () => { const it = app.sel; if (!it) return; it.pos.copy(it.obj.position); it.pos.y = clamp(it.pos.y, .05, 10.6); const e = new THREE.Euler().setFromQuaternion(it.obj.quaternion, 'YXZ'); if (app.gizmo === 'rotate') { it.yaw = e.y / D2R; it.pitch = e.x / D2R; if ('roll' in it) it.roll = e.z / D2R; } place(it); ui.values(); });
    document.body.dataset.ready = '1'; requestAnimationFrame(loop);
  } catch (e) { console.error(e); document.getElementById('load').textContent = 'The 3D view could not start: ' + e.message; }
})();
addEventListener('beforeunload', e => { if (app.items.length) e.preventDefault(); });
