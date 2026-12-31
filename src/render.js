import * as THREE from 'three';
export const MAX_SPOTS = 12, MAX_PROJ = 3;
const TILE = 1024, GRID = 4;

export const U = {   // uniforms shared by every lit material
  uGen: { value: new THREE.Color() }, uDay: { value: new THREE.Color() }, uAmb: { value: new THREE.Color() },
  uSN: { value: 0 }, uSPos: { value: arr(MAX_SPOTS, () => new THREE.Vector3()) }, uSDir: { value: arr(MAX_SPOTS, () => new THREE.Vector3(0, -1, 0)) },
  uSCol: { value: arr(MAX_SPOTS, () => new THREE.Color()) }, uSCone: { value: arr(MAX_SPOTS, () => new THREE.Vector2()) }, uSMat: { value: arr(MAX_SPOTS, () => new THREE.Matrix4()) },
  uPN: { value: 0 }, uPPos: { value: arr(MAX_PROJ, () => new THREE.Vector3()) }, uPMat: { value: arr(MAX_PROJ, () => new THREE.Matrix4()) }, uPGain: { value: arr(MAX_PROJ, () => 0) },
  uPTex0: { value: null }, uPTex1: { value: null }, uPTex2: { value: null },
  uAtlas: { value: null }, uDetail: { value: null }, uFogD: { value: 0 },
};
function arr(n, f) { return Array.from({ length: n }, f); }

const LIGHTS = /* glsl */`
precision highp float; precision highp sampler2D;
uniform int uSN; uniform vec3 uSPos[${MAX_SPOTS}]; uniform vec3 uSDir[${MAX_SPOTS}]; uniform vec3 uSCol[${MAX_SPOTS}]; uniform vec2 uSCone[${MAX_SPOTS}]; uniform mat4 uSMat[${MAX_SPOTS}];
uniform int uPN; uniform vec3 uPPos[${MAX_PROJ}]; uniform mat4 uPMat[${MAX_PROJ}]; uniform float uPGain[${MAX_PROJ}];
uniform sampler2D uPTex0, uPTex1, uPTex2; uniform sampler2D uAtlas;
float shTile(int tile, vec3 c, float bias, float soft){   // c: 0..1 light clip space
  vec2 o = vec2(float(tile % ${GRID}), float(tile / ${GRID}));
  vec2 uv = clamp(c.xy, .002, .998); float z = c.z - bias; float s = 0.;
  vec2 px = vec2(soft / ${(TILE).toFixed(1)});
  for (int i = 0; i < 4; i++) { vec2 k = vec2(float(i & 1) - .5, float(i >> 1) - .5) * 2.; vec2 q = (clamp(uv + k * px * .75, .002, .998) + o) / ${GRID.toFixed(1)};
    s += step(z, textureLod(uAtlas, q, 0.).r); }
  return s * .25;
}
vec3 clipOf(mat4 m, vec3 p, out float w){ vec4 q = m * vec4(p, 1.); w = q.w; return q.xyz / q.w * .5 + .5; }
vec3 spotAt(int i, vec3 p, out vec3 l, float soft){
  vec3 d = uSPos[i] - p; float r2 = dot(d, d); l = d * inversesqrt(r2);
  float c = dot(-l, uSDir[i]); float k = smoothstep(uSCone[i].y, uSCone[i].x, c); if (k <= 0.) return vec3(0.);
  float w; vec3 q = clipOf(uSMat[i], p, w); float s = w <= 0. ? 0. : shTile(i, q, .0008, soft);
  return uSCol[i] * (k * s / (r2 + .08));
}
vec3 projTex(int i, vec2 uv){ if (i == 0) return texture(uPTex0, uv).rgb; if (i == 1) return texture(uPTex1, uv).rgb; return texture(uPTex2, uv).rgb; }
vec3 projAt(int i, vec3 p, out vec3 l, float soft){
  vec3 d = uPPos[i] - p; float r2 = dot(d, d); l = d * inversesqrt(r2);
  float w; vec3 q = clipOf(uPMat[i], p, w); if (w <= 0.) return vec3(0.);
  vec2 e = smoothstep(vec2(0.), vec2(.004), q.xy) * smoothstep(vec2(0.), vec2(.004), 1. - q.xy); float k = e.x * e.y; if (k <= 0.) return vec3(0.);
  return projTex(i, q.xy) * (uPGain[i] * k * shTile(${MAX_SPOTS} + i, q, .0008, soft) / (r2 + .08));
}`;

const VERT = /* glsl */`
in vec3 aBake; out vec3 vP; out vec3 vN; out vec2 vUv2; out vec3 vB;
void main(){ vec4 w = modelMatrix * vec4(position, 1.); vP = w.xyz; vN = mat3(modelMatrix) * normal; vUv2 = uv;
#ifdef BAKED
  vB = aBake;
#else
  vB = vec3(.16, .03, .9);
#endif
  gl_Position = projectionMatrix * viewMatrix * w; }`;

const FRAG = LIGHTS + /* glsl */`
in vec3 vP; in vec3 vN; in vec2 vUv2; in vec3 vB; out vec4 oC;
uniform vec3 uGen, uDay, uAmb; uniform sampler2D map; uniform sampler2D uDetail; uniform vec3 uTint; uniform vec2 uTexel; uniform float uBump, uRough, uSpec, uDet; uniform vec3 uEmit;
float H(vec2 uv){ return sqrt(dot(texture(map, uv).rgb, vec3(.333))); }
void main(){
  vec3 Ng = normalize(vN); if (!gl_FrontFacing) Ng = -Ng; vec3 N = Ng; vec3 alb = uTint;
#ifdef USE_MAP
  vec4 t = texture(map, vUv2); if (t.a < .5) discard; alb *= t.rgb;
#endif
#ifdef STONE
  vec3 dpx = dFdx(vP), dpy = dFdy(vP); vec2 dux = dFdx(vUv2), duy = dFdy(vUv2);
  vec3 a1 = cross(dpy, Ng), a2 = cross(Ng, dpx); vec3 T = a1 * dux.x + a2 * duy.x, B = a1 * dux.y + a2 * duy.y;
  float im = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-12)); T *= im; B *= im;
  vec2 e = uTexel * 1.6; vec2 g = vec2(H(vUv2 + vec2(e.x, 0.)) - H(vUv2 - vec2(e.x, 0.)), H(vUv2 + vec2(0., e.y)) - H(vUv2 - vec2(0., e.y)));
  N = normalize(Ng - (T * g.x + B * g.y) * uBump);
  // fine grain, projected on the dominant axis
  vec3 an = abs(Ng); vec2 q = an.y > an.x && an.y > an.z ? vP.xz : (an.x > an.z ? vP.zy : vP.xy);
  float d0 = texture(uDetail, q * 1.9).r, dx = texture(uDetail, q * 1.9 + vec2(.003, 0.)).r - d0, dy = texture(uDetail, q * 1.9 + vec2(0., .003)).r - d0;
  alb *= 1. + (d0 - .5) * uDet; vec3 tu = an.y > an.x && an.y > an.z ? vec3(1, 0, 0) : (an.x > an.z ? vec3(0, 0, 1) : vec3(1, 0, 0)); vec3 tv = an.y > an.x && an.y > an.z ? vec3(0, 0, 1) : vec3(0, 1, 0);
  N = normalize(N - (tu * dx + tv * dy) * uDet * 2.2);
#endif
  vec3 V = normalize(cameraPosition - vP);
  float rel = clamp(1. + .95 * (N.y - Ng.y) , .25, 1.8);
  vec3 E = (vB.x * uGen) * rel + vB.y * uDay * rel + uAmb * vB.z * vB.z; vec3 S = vec3(0.);
  float nv = max(dot(N, V), .02), gl = exp2(10. * (1. - uRough) + 1.);
  vec3 P = vP + Ng * .012;
  for (int i = 0; i < ${MAX_SPOTS}; i++) { if (i >= uSN) break; vec3 l; vec3 c = spotAt(i, P, l, 1.); float n = dot(N, l); if (n <= 0. || dot(Ng, l) <= 0.) continue; E += c * n; vec3 h = normalize(l + V); S += c * n * pow(max(dot(N, h), 0.), gl) * (gl + 2.) * .04 * uSpec * (1. + 9. * pow(1. - max(dot(V, h), 0.), 5.) * 2.5); }
  for (int i = 0; i < ${MAX_PROJ}; i++) { if (i >= uPN) break; vec3 l; vec3 c = projAt(i, P, l, .6); float n = dot(N, l); if (n <= 0. || dot(Ng, l) <= 0.) continue; E += c * n; vec3 h = normalize(l + V); S += c * n * pow(max(dot(N, h), 0.), gl) * (gl + 2.) * .04 * uSpec; }
  oC = vec4(alb * E + S + uEmit, 1.);
}`;

const white = (() => { const t = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); t.needsUpdate = true; return t; })();
const black = (() => { const t = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); t.needsUpdate = true; return t; })();
U.uPTex0.value = U.uPTex1.value = U.uPTex2.value = black; U.uDetail.value = white;

export function litMaterial({ map = null, tint = 0xffffff, bump = 0, rough = .9, spec = .3, stone = false, baked = false, side = THREE.FrontSide, emit = 0x000000, detail = .22 } = {}) {
  const defines = {}; if (map) defines.USE_MAP = 1; if (stone) defines.STONE = 1; if (baked) defines.BAKED = 1;
  const img = map?.image;
  return new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: FRAG, defines, side,
    uniforms: { ...U, map: { value: map || white }, uTint: { value: new THREE.Color(tint) }, uTexel: { value: new THREE.Vector2(1 / (img?.width || 1), 1 / (img?.height || 1)) }, uBump: { value: bump }, uRough: { value: rough }, uSpec: { value: spec }, uEmit: { value: new THREE.Color(emit) }, uDet: { value: detail } } });
}
export function emitMaterial(color = 0xffffff, side = THREE.FrontSide) { return new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side, uniforms: { c: { value: new THREE.Color(color) } }, vertexShader: `void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`, fragmentShader: `precision highp float;uniform vec3 c;out vec4 o;void main(){o=vec4(c,1.);}` }); }

const FSV = `out vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }`;
const FOG = LIGHTS + /* glsl */`
in vec2 v; out vec4 o; uniform sampler2D tD; uniform mat4 uInv; uniform vec3 uCam; uniform float uFogD; uniform vec3 uFogA; uniform int uSteps; uniform float uT;
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
float n3(vec3 p){ return .5 + .5 * sin(p.x * .9 + uT * .11) * sin(p.y * 1.3 - uT * .07 + p.x * .4) * sin(p.z * .8 + uT * .05 + p.y * .5); }
void main(){
  float z = textureLod(tD, v, 0.).r; vec4 w = uInv * vec4(v * 2. - 1., z * 2. - 1., 1.); vec3 e = w.xyz / w.w - uCam; float L = min(length(e), 45.); vec3 rd = e / length(e);
  float ds = L / float(uSteps), t = ds * ign(gl_FragCoord.xy); vec3 acc = vec3(0.);
  for (int k = 0; k < 64; k++) { if (k >= uSteps) break; vec3 p = uCam + rd * t; float den = uFogD * (.72 + .56 * n3(p)); float T = exp(-uFogD * t); vec3 c = uFogA; vec3 l;
    for (int i = 0; i < ${MAX_SPOTS}; i++) { if (i >= uSN) break; vec3 s = spotAt(i, p, l, 1.); float g = dot(rd, l); c += s * (.07 + .10 * pow(.5 + .5 * g, 4.)); }
    for (int i = 0; i < ${MAX_PROJ}; i++) { if (i >= uPN) break; vec3 s = projAt(i, p, l, 1.); float g = dot(rd, l); c += s * (.028 + .065 * pow(.5 + .5 * g, 5.)); }
    acc += c * den * T * ds; t += ds; }
  o = vec4(acc, exp(-uFogD * L * .8));
}`;
const COMP = /* glsl */`
precision highp float; in vec2 v; out vec4 o; uniform sampler2D tC, tF, tD; uniform float uFog, uExp, uBloom, uT; uniform vec2 uFpx; uniform float uFade;
float lin(float d){ return .05 * 120. / (120. - d * (120. - .05)); }
// tone curve on the brightest channel, so dark tones and coloured light keep their hue
float cv(float x){ return clamp((x * (2.51 * x + .06)) / (x * (2.43 * x + .59) + .14), 0., 1.); }
vec3 tm(vec3 x){ x *= uExp; float l = max(max(x.r, x.g), max(x.b, 1e-5)); x = mix(x, vec3(l), smoothstep(1.0, 10., l) * .7); return x * (cv(l) / l); }
float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233)) + uT) * 43758.5453); }
void main(){
  vec3 c = textureLod(tC, v, 0.).rgb;
  if (uFog > 0.) { float z = lin(textureLod(tD, v, 0.).r); vec4 a = vec4(0.); float W = 0.;
    for (int i = -2; i <= 2; i++) for (int j = -2; j <= 2; j++) { vec2 q = v + vec2(i, j) * uFpx; float zz = lin(textureLod(tD, q, 0.).r); float k = exp(-float(i * i + j * j) * .22) * (1e-3 + exp(-abs(zz - z) / (.06 * z + .05))); a += textureLod(tF, q, 0.) * k; W += k; }
    a /= W; c = c * a.a + a.rgb; }
  vec3 b = vec3(0.); for (int i = 0; i < 4; i++) { vec2 j = vec2(float(i & 1) - .5, float(i >> 1) - .5); b += textureLod(tC, v + j * .012, 4.).rgb * .5 + textureLod(tC, v + j * .04, 6.).rgb * .5; }
  c += max(b * .25 - .25, 0.) * uBloom;
  c = pow(tm(c), vec3(1. / 2.2)); c += (h(v * 913.) - .5) / 255. * 1.5; o = vec4(c * uFade, 1.);
}`;

export class Pipeline {
  constructor(canvas) {
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); r.autoClear = false; r.outputColorSpace = THREE.LinearSRGBColorSpace; r.toneMapping = THREE.NoToneMapping;
    this.scene = new THREE.Scene(); this.overlay = new THREE.Scene();
    this.atlas = new THREE.WebGLRenderTarget(TILE * GRID, TILE * GRID, { format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false });
    this.atlas.depthTexture = new THREE.DepthTexture(TILE * GRID, TILE * GRID, THREE.FloatType); U.uAtlas.value = this.atlas.depthTexture;
    this.depthMat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, colorWrite: false });
    this.shCam = new THREE.PerspectiveCamera(50, 1, .12, 60);
    this.q = 1; this.steps = 28; this.rtScale = 1;
    const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); tri.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
    const pass = (f, u) => { const m = new THREE.Mesh(tri, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: FSV, fragmentShader: f, uniforms: u, depthTest: false, depthWrite: false })); m.frustumCulled = false; const s = new THREE.Scene(); s.add(m); return { s, u: m.material.uniforms }; };
    this.fog = pass(FOG, { ...U, tD: { value: null }, uInv: { value: new THREE.Matrix4() }, uCam: { value: new THREE.Vector3() }, uFogA: { value: new THREE.Color() }, uSteps: { value: 28 }, uT: { value: 0 } });
    this.comp = pass(COMP, { tC: { value: null }, tF: { value: null }, tD: { value: null }, uFog: { value: 0 }, uExp: { value: 1 }, uBloom: { value: .5 }, uT: { value: 0 }, uFpx: { value: new THREE.Vector2() }, uFade: { value: 1 } });
    this.oCam = new THREE.Camera();
  }
  size(w, h) {
    const r = this.r; const pr = Math.min(window.devicePixelRatio || 1, 2) * this.q; r.setPixelRatio(pr); r.setSize(w, h, false);
    const W = Math.max(2, Math.floor(w * pr)), H = Math.max(2, Math.floor(h * pr)); this.main?.dispose(); this.main?.depthTexture?.dispose(); this.half?.dispose();
    this.main = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: this.q >= 1 ? 4 : 2, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); this.main.depthTexture = new THREE.DepthTexture(W, H, THREE.UnsignedIntType);
    this.half = new THREE.WebGLRenderTarget(W >> 1, H >> 1, { type: THREE.HalfFloatType, depthBuffer: false });
    this.comp.u.tC.value = this.main.texture; this.comp.u.tF.value = this.half.texture; this.comp.u.tD.value = this.main.depthTexture; this.fog.u.tD.value = this.main.depthTexture; this.comp.u.uFpx.value.set(2 / W, 2 / H);
  }
  // Render the depth of one lamp into its tile. slot: 0..11 spots, 12..14 projectors
  shadow(slot, pos, quat, fov, aspect, outMat, hide) {
    const c = this.shCam; c.fov = fov; c.aspect = aspect; c.updateProjectionMatrix(); c.position.copy(pos); c.quaternion.copy(quat).multiply(FLIP); c.updateMatrixWorld(true);
    outMat.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
    const r = this.r, x = (slot % GRID) * TILE, y = Math.floor(slot / GRID) * TILE; const vis = hide.map(o => o.visible); hide.forEach(o => o.visible = false);
    this.atlas.viewport.set(x, y, TILE, TILE); this.atlas.scissor.set(x, y, TILE, TILE); this.atlas.scissorTest = true; r.setRenderTarget(this.atlas); r.clear(true, true, false);
    this.scene.overrideMaterial = this.depthMat; c.layers.set(0); r.render(this.scene, c); this.scene.overrideMaterial = null; hide.forEach((o, i) => o.visible = vis[i]); r.setRenderTarget(null);
  }
  render(cam, t, showOverlay) {
    const r = this.r; cam.layers.enable(1); r.setRenderTarget(this.main); r.setClearColor(0x000000, 1); r.clear(); r.render(this.scene, cam);
    const d = U.uFogD.value; this.comp.u.uFog.value = d;
    if (d > 0) { const f = this.fog.u; f.uInv.value.multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse); f.uCam.value.copy(cam.position); f.uSteps.value = this.steps; f.uT.value = t; r.setRenderTarget(this.half); r.render(this.fog.s, this.oCam); }
    this.comp.u.uT.value = t % 10; r.setRenderTarget(null); r.clear(); r.render(this.comp.s, this.oCam);
    if (showOverlay) { r.clearDepth(); r.render(this.overlay, cam); }
  }
}
const FLIP = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);   // items face +z, cameras look down -z
