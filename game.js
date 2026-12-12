// The Amber Dig v1.0.0 — 3D fossil-excavation deduction puzzle.
// Three.js 0.160.0 pinned import map, no build step. Pure sim in
// physics.js; this file is presentation, input and juice only.
// Discrete taps only: click a block / tap a tool / key taps.
import * as THREE from 'three';
import {
  VERSION, LEVELS, levelById, startRun, act as simAct, cellAt,
  markedCount, pinsPlaced, revealedCount, earthTotal, rankFor,
} from './physics.js';

const $ = (id) => document.getElementById(id);
const store = {
  get(k, d) { try { const v = localStorage.getItem('amber-dig-' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('amber-dig-' + k, JSON.stringify(v)); } catch { /* private mode */ } },
};
const params = new URLSearchParams(location.search);

const state = {
  screen: 'menu', stack: ['menu'],
  level: LEVELS[0], run: null, tool: 'brush',
  cursor: { x: 0, y: 0 }, hover: null,
  unlocked: params.has('unlock') ? LEVELS.length : Math.max(1, store.get('unlocked', 1)),
  best: store.get('best', {}), // id -> {score, rank, turns}
  muted: store.get('muted', false),
  settings: Object.assign(
    { shake: true, flash: true, music: true, text: false, contrast: false },
    store.get('settings', {})),
  trauma: 0, animating: false, flagEnergy: 0, lowLightWarned: false,
  clearedFrac: 0, ringFlash: 0,
};

// ---------- audio: all synthesized, no assets ----------
let audioCtx = null; let masterGain = null; let musicTimer = null;
function ensureAudio() {
  if (audioCtx) { if (audioCtx.state === 'suspended') audioCtx.resume(); return; }
  try {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    masterGain = audioCtx.createGain();
    masterGain.gain.value = state.muted ? 0 : 0.5;
    masterGain.connect(audioCtx.destination);
    startMusic();
  } catch { /* no audio */ }
}
function tone(freq, dur, type = 'sine', vol = 0.2, slideTo = null, delay = 0) {
  if (!audioCtx) return;
  const t = audioCtx.currentTime + delay;
  const o = audioCtx.createOscillator(); const g = audioCtx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g); g.connect(masterGain); o.start(t); o.stop(t + dur + 0.02);
}
function noiseBurst(dur, vol, freq, delay = 0) {
  if (!audioCtx) return;
  const t = audioCtx.currentTime + delay;
  const len = Math.max(1, Math.floor(audioCtx.sampleRate * dur));
  const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = audioCtx.createBufferSource(); src.buffer = buf;
  const f = audioCtx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq;
  const g = audioCtx.createGain(); g.gain.value = vol;
  src.connect(f); f.connect(g); g.connect(masterGain); src.start(t);
}
const sfx = {
  tick() { tone(880, 0.05, 'triangle', 0.05); },
  press() { tone(520, 0.09, 'triangle', 0.12, 380); },
  brush() { noiseBurst(0.22, 0.16, 2400); noiseBurst(0.18, 0.1, 3200, 0.09); },
  chisel() { noiseBurst(0.08, 0.3, 700); tone(150, 0.14, 'triangle', 0.22, 80); },
  crack() { noiseBurst(0.3, 0.4, 1600); tone(320, 0.35, 'sawtooth', 0.12, 90); noiseBurst(0.2, 0.25, 900, 0.06); },
  pin() { tone(1180, 0.08, 'sine', 0.14); tone(1560, 0.1, 'sine', 0.1, null, 0.05); },
  unpin() { tone(900, 0.08, 'sine', 0.1, 640); },
  denied() { tone(210, 0.16, 'square', 0.06, 170); },
  extract() { tone(990, 0.2, 'sine', 0.16); tone(1480, 0.3, 'sine', 0.14, null, 0.1); },
  strut() { noiseBurst(0.12, 0.3, 380); tone(120, 0.22, 'triangle', 0.26, 70); tone(240, 0.14, 'triangle', 0.12, 160, 0.07); },
  cavein() { noiseBurst(0.7, 0.42, 220); noiseBurst(0.5, 0.3, 480, 0.12); tone(70, 0.6, 'sine', 0.3, 42); },
  win() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.5, 'triangle', 0.16, null, i * 0.13)); },
  lose() { [392, 330, 262].forEach((f, i) => tone(f, 0.55, 'triangle', 0.14, null, i * 0.18)); },
  restart() { noiseBurst(0.35, 0.12, 1800); tone(392, 0.25, 'triangle', 0.1, 587); },
  cascade(i) { tone(660 + Math.min(i, 12) * 55, 0.12, 'triangle', 0.07); },
  lowLight() { tone(587, 0.3, 'triangle', 0.1); tone(440, 0.45, 'triangle', 0.1, null, 0.22); },
};
// Sparse desert plucks over a soft wind bed. The music LIFTS as the
// earth clears (M3): plucks densify, a harmony fifth joins, and a low
// root anchors the dig once half the earth is open — progress you hear.
function musicIntensity() {
  if (!state.run || state.screen === 'menu') return 0.25;
  return Math.min(1, 0.25 + state.clearedFrac * 0.75);
}
function startMusic() {
  if (musicTimer || !audioCtx) return;
  const roots = [220, 196, 175, 196]; // A G F G, one bar each
  const scale = [1, 1.189, 1.335, 1.5, 1.782, 2, 2.378];
  let step = 0;
  musicTimer = setInterval(() => {
    if (state.muted || !state.settings.music || !audioCtx) return;
    const lift = musicIntensity();
    const root = roots[Math.floor(step / 8) % roots.length];
    if (step % 8 === 0) {
      noiseBurst(1.6, 0.015, 420);
      if (lift > 0.55) tone(root / 2, 1.8, 'sine', 0.07);
    }
    if (Math.random() < 0.3 + lift * 0.55) {
      const f = root * scale[Math.floor(Math.random() * scale.length)];
      tone(f, 0.9, 'triangle', 0.035 + lift * 0.03);
      if (lift > 0.45 && Math.random() < lift - 0.3) tone(f * 1.5, 0.7, 'sine', 0.025, null, 0.12);
    }
    step++;
  }, 700);
}

// ---------- three setup ----------
const wrap = $('canvas-wrap');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
wrap.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xecc9a2, 34, 95);
const camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.1, 300);

const hemi = new THREE.HemisphereLight(0xffe3c0, 0x8a6a4a, 0.85);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffd9a3, 2.1);
sun.position.set(-14, 20, 8);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -18; sun.shadow.camera.right = 18;
sun.shadow.camera.top = 18; sun.shadow.camera.bottom = -18;
sun.shadow.bias = -0.0004;
scene.add(sun);
const fill = new THREE.DirectionalLight(0xbcc8a8, 0.35);
fill.position.set(12, 8, -10);
scene.add(fill);

let sunDiscMesh = null; let sunHaloMesh = null;
// Sky dome: dawn gradient, peach horizon to dusty blue-cream zenith.
{
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      top: { value: new THREE.Color(0x9db8b4) },
      mid: { value: new THREE.Color(0xf2d9ae) },
      low: { value: new THREE.Color(0xe8b07e) },
    },
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `varying vec3 vP; uniform vec3 top; uniform vec3 mid; uniform vec3 low;
      void main(){ float h = normalize(vP).y;
        vec3 c = h > 0.18 ? mix(mid, top, smoothstep(0.18, 0.75, h))
                          : mix(low, mid, smoothstep(-0.08, 0.18, h));
        gl_FragColor = vec4(c, 1.0); }`,
  });
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(160, 24, 16), skyMat));
  // Sun disc + halo, low in the east.
  const sunDisc = new THREE.Mesh(
    new THREE.CircleGeometry(5.5, 32),
    new THREE.MeshBasicMaterial({ color: 0xffe9bb, fog: false }));
  sunDisc.position.set(-70, 26, -95); sunDisc.lookAt(0, 4, 0);
  sunDiscMesh = sunDisc;
  scene.add(sunDisc);
  const halo = new THREE.Mesh(
    new THREE.CircleGeometry(13, 32),
    new THREE.MeshBasicMaterial({ color: 0xffd98a, transparent: true, opacity: 0.28, fog: false }));
  halo.position.copy(sunDisc.position).multiplyScalar(0.99); halo.lookAt(0, 4, 0);
  sunHaloMesh = halo;
  scene.add(halo);
}

// Procedural canvas textures: strata earth, sand, timber, canvas cloth.
function canvasTexture(size, draw) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}
function speckle(ctx, size, n, colors, rMin, rMax) {
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = colors[i % colors.length];
    ctx.globalAlpha = 0.12 + Math.random() * 0.25;
    const r = rMin + Math.random() * (rMax - rMin);
    ctx.beginPath();
    ctx.ellipse(Math.random() * size, Math.random() * size, r, r * 0.6, Math.random() * 3, 0, 7);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}
const earthTex = canvasTexture(256, (ctx, s) => {
  const bands = ['#c99a63', '#bd8a55', '#d9b380', '#b57f4e', '#caa06b'];
  let y = 0;
  for (let i = 0; y < s; i++) {
    const h = 22 + Math.random() * 30;
    ctx.fillStyle = bands[i % bands.length]; ctx.fillRect(0, y, s, h + 2); y += h;
  }
  speckle(ctx, s, 420, ['#8a5f36', '#e8cba0', '#6e4a2c'], 1, 4);
});
const earthTopTex = canvasTexture(256, (ctx, s) => {
  ctx.fillStyle = '#d9b380'; ctx.fillRect(0, 0, s, s);
  speckle(ctx, s, 650, ['#c49a63', '#ecd2a4', '#a87c4c', '#8a5f36'], 1, 5);
  ctx.strokeStyle = 'rgba(110,74,44,0.5)'; ctx.lineWidth = 7;
  ctx.strokeRect(4, 4, s - 8, s - 8);
});
const brushedTex = canvasTexture(256, (ctx, s) => {
  ctx.fillStyle = '#e6c491'; ctx.fillRect(0, 0, s, s);
  for (let i = 0; i < 90; i++) { // brush strokes
    ctx.strokeStyle = i % 2 ? 'rgba(180,138,88,0.35)' : 'rgba(250,230,190,0.4)';
    ctx.lineWidth = 2 + Math.random() * 3;
    const y = Math.random() * s;
    ctx.beginPath(); ctx.moveTo(0, y);
    ctx.quadraticCurveTo(s / 2, y + (Math.random() * 16 - 8), s, y); ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(110,74,44,0.55)'; ctx.lineWidth = 7;
  ctx.strokeRect(4, 4, s - 8, s - 8);
});
const pitTex = canvasTexture(256, (ctx, s) => {
  // Open pit floor: deep shadowed earth, far darker than standing
  // blocks so cleared earth reads at a glance (M5 readability fix).
  ctx.fillStyle = '#5f3f24'; ctx.fillRect(0, 0, s, s);
  speckle(ctx, s, 700, ['#4a3018', '#7d5836', '#8a6a42', '#3c2812'], 1, 6);
  for (let i = 0; i < 26; i++) { // rubble chunks
    ctx.fillStyle = i % 2 ? 'rgba(150,112,72,0.8)' : 'rgba(60,40,20,0.8)';
    ctx.beginPath();
    ctx.ellipse(Math.random() * s, Math.random() * s,
      4 + Math.random() * 9, 3 + Math.random() * 6, Math.random() * 3, 0, 7);
    ctx.fill();
  }
});
// Mesa strata: banded sandstone with a hard caprock line.
const mesaTex = canvasTexture(256, (ctx, s) => {
  const bands = ['#b57f4e', '#c99a63', '#a8744a', '#d9ab7c', '#9a6a42', '#caa06b'];
  let y = 0;
  for (let i = 0; y < s; i++) {
    const h = 14 + Math.random() * 26;
    ctx.fillStyle = bands[i % bands.length]; ctx.fillRect(0, y, s, h + 2); y += h;
  }
  speckle(ctx, s, 500, ['#8a5f36', '#e8cba0'], 1, 4);
  ctx.fillStyle = 'rgba(90,58,32,0.85)'; ctx.fillRect(0, 0, s, 12); // caprock
});
// Trampled apron around the dig frame: packed, darker, worked earth.
const apronTex = canvasTexture(256, (ctx, s) => {
  ctx.fillStyle = '#c49a63'; ctx.fillRect(0, 0, s, s);
  speckle(ctx, s, 1100, ['#a87c4c', '#d9b380', '#8a6238'], 1, 5);
  for (let i = 0; i < 40; i++) { // boot scuffs
    ctx.strokeStyle = 'rgba(110,74,44,0.28)'; ctx.lineWidth = 2.5;
    const x = Math.random() * s; const y = Math.random() * s;
    ctx.beginPath(); ctx.moveTo(x, y);
    ctx.lineTo(x + 14 - Math.random() * 28, y + 6 - Math.random() * 12); ctx.stroke();
  }
});
apronTex.repeat.set(4, 4);
mesaTex.repeat.set(4, 1.6);
// Earth-top variants: no two neighbouring blocks share a tint (M5).
const earthTopVariants = ['#d9b380', '#cfa66e', '#e2bc88', '#c79c60', '#d3ac74'].map((base) =>
  canvasTexture(256, (ctx, s) => {
    ctx.fillStyle = base; ctx.fillRect(0, 0, s, s);
    speckle(ctx, s, 650, ['#c49a63', '#ecd2a4', '#a87c4c', '#8a5f36'], 1, 5);
    for (let i = 0; i < 12; i++) { // hairline sun cracks
      ctx.strokeStyle = 'rgba(110,74,44,0.35)'; ctx.lineWidth = 1.4;
      const x = Math.random() * s; const y = Math.random() * s;
      ctx.beginPath(); ctx.moveTo(x, y);
      ctx.lineTo(x + 30 - Math.random() * 60, y + 18 - Math.random() * 36); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(110,74,44,0.5)'; ctx.lineWidth = 7;
    ctx.strokeRect(4, 4, s - 8, s - 8);
  }));
const sandTex = canvasTexture(512, (ctx, s) => {
  ctx.fillStyle = '#e0ba88'; ctx.fillRect(0, 0, s, s);
  speckle(ctx, s, 1600, ['#cfa672', '#f0d2a2', '#b98f5c'], 1, 4);
  for (let i = 0; i < 26; i++) { // wind ripples
    ctx.strokeStyle = 'rgba(160,118,72,0.15)'; ctx.lineWidth = 3;
    const y = (i / 26) * s;
    ctx.beginPath(); ctx.moveTo(0, y);
    for (let x = 0; x <= s; x += 32) ctx.lineTo(x, y + Math.sin(x * 0.05 + i) * 5);
    ctx.stroke();
  }
});
sandTex.repeat.set(10, 10);
const timberTex = canvasTexture(256, (ctx, s) => {
  ctx.fillStyle = '#7d5636'; ctx.fillRect(0, 0, s, s);
  for (let i = 0; i < 60; i++) {
    ctx.strokeStyle = i % 2 ? 'rgba(60,38,20,0.4)' : 'rgba(170,124,80,0.35)';
    ctx.lineWidth = 1.5 + Math.random() * 2.5;
    const y = Math.random() * s;
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(s, y + (Math.random() * 10 - 5)); ctx.stroke();
  }
});
const clothTex = canvasTexture(256, (ctx, s) => {
  ctx.fillStyle = '#e8dcc0'; ctx.fillRect(0, 0, s, s);
  ctx.fillStyle = 'rgba(180,85,45,0.75)';
  for (let x = 0; x < s; x += 64) ctx.fillRect(x, 0, 14, s);
  speckle(ctx, s, 160, ['#cbb98f', '#d8c8a4'], 1, 3);
});

// Clue number plates, one per digit, palette-coded.
const CLUE_COLORS = ['#7d8c5c', '#5c6e3e', '#b56f14', '#b4552d', '#8e3a22', '#7a2c1c', '#66241a', '#521c14', '#3f150f'];
const clueTex = [];
for (let d = 0; d <= 8; d++) {
  clueTex.push(canvasTexture(128, (ctx, s) => {
    ctx.clearRect(0, 0, s, s);
    ctx.beginPath(); ctx.arc(s / 2, s / 2, 44, 0, 7);
    ctx.fillStyle = 'rgba(242,232,213,0.92)'; ctx.fill();
    ctx.lineWidth = 5; ctx.strokeStyle = CLUE_COLORS[d]; ctx.stroke();
    ctx.fillStyle = CLUE_COLORS[d];
    ctx.font = '900 62px Georgia, serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(d), s / 2, s / 2 + 3);
  }));
}

const MAT = {
  earthSide: new THREE.MeshStandardMaterial({ map: earthTex, roughness: 0.95 }),
  earthTop: new THREE.MeshStandardMaterial({ map: earthTopTex, roughness: 0.95 }),
  brushedTop: new THREE.MeshStandardMaterial({ map: brushedTex, roughness: 0.9 }),
  pit: new THREE.MeshStandardMaterial({ map: pitTex, roughness: 1 }),
  bone: new THREE.MeshStandardMaterial({ color: 0xf2e8d5, roughness: 0.55 }),
  boneDark: new THREE.MeshStandardMaterial({ color: 0xdcc9a4, roughness: 0.65 }),
  amber: new THREE.MeshStandardMaterial({
    color: 0xe09a2b, roughness: 0.25, metalness: 0.1,
    emissive: 0x7a4405, emissiveIntensity: 0.35,
  }),
  timber: new THREE.MeshStandardMaterial({ map: timberTex, roughness: 0.9 }),
  cloth: new THREE.MeshStandardMaterial({ map: clothTex, roughness: 0.95, side: THREE.DoubleSide }),
  sage: new THREE.MeshStandardMaterial({ color: 0x7d8c5c, roughness: 1 }),
  sageDark: new THREE.MeshStandardMaterial({ color: 0x5c6e42, roughness: 1 }),
  terracotta: new THREE.MeshStandardMaterial({ color: 0xb4552d, roughness: 0.8 }),
  rock: new THREE.MeshStandardMaterial({ color: 0xa88a68, roughness: 1, flatShading: true }),
  mesaA: new THREE.MeshStandardMaterial({ map: mesaTex, color: 0xf2dcbc, roughness: 1, flatShading: true }),
  mesaB: new THREE.MeshStandardMaterial({ map: mesaTex, color: 0xdec09c, roughness: 1, flatShading: true }),
  mesaC: new THREE.MeshStandardMaterial({ map: mesaTex, color: 0xffeccf, roughness: 1, flatShading: true }),
  sand: new THREE.MeshStandardMaterial({ map: sandTex, roughness: 1 }),
  apron: new THREE.MeshStandardMaterial({ map: apronTex, roughness: 1 }),
  dryGrass: new THREE.MeshStandardMaterial({ color: 0xc9a85c, roughness: 1 }),
  lantern: new THREE.MeshStandardMaterial({
    color: 0xffc46b, roughness: 0.3, emissive: 0xcc7a1a, emissiveIntensity: 0.9,
  }),
  string: new THREE.LineBasicMaterial({ color: 0x6e4a2c }),
};
const earthTopMats = earthTopVariants.map((map) =>
  new THREE.MeshStandardMaterial({ map, roughness: 0.95 }));
// Deterministic per-cell variant so neighbours differ but a rebuild
// (restart / cave-in re-cover) keeps the same face.
const topMatFor = (x, y) => earthTopMats[(x * 3 + y * 7 + ((x + y) % 2)) % earthTopMats.length];

// ---------- world dressing (layered: foreground / dig / mesas) ----------
const world = new THREE.Group();
scene.add(world);
const flagMeshes = [];
const scrubMeshes = [];

function box(w, h, d, mat, x, y, z, parent = world) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = true; m.receiveShadow = true;
  parent.add(m);
  return m;
}

function buildEnvironment() {
  const ground = new THREE.Mesh(new THREE.CircleGeometry(90, 48), MAT.sand);
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.62;
  ground.receiveShadow = true;
  world.add(ground);

  // Layered mesas / buttes ringing the site (background silhouettes).
  const mesaDefs = [
    [-38, -56, 30, 6.5, 13, MAT.mesaB], [6, -68, 38, 9, 15, MAT.mesaA],
    [42, -52, 26, 6, 12, MAT.mesaC], [-58, -24, 22, 5, 11, MAT.mesaA],
    [60, -20, 24, 7, 13, MAT.mesaB], [-6, -86, 52, 9.5, 18, MAT.mesaB],
  ];
  for (const [x, z, w, h, d, mat] of mesaDefs) {
    const mesa = new THREE.Group();
    const tiers = 3;
    for (let i = 0; i < tiers; i++) {
      const t = box(w * (1 - i * 0.16), h / tiers, d * (1 - i * 0.14),
        i % 2 ? MAT.mesaC : mat, (i - 1) * 0.8, (i + 0.5) * (h / tiers) - 0.6, 0, mesa);
      t.castShadow = false;
    }
    mesa.position.set(x, 0, z);
    mesa.rotation.y = (x * 7 + z) % 0.6;
    world.add(mesa);
  }

  // Trampled apron the crew works on, under and around the frame.
  const apron = new THREE.Mesh(new THREE.CircleGeometry(11.5, 40), MAT.apron);
  apron.rotation.x = -Math.PI / 2; apron.position.y = -0.6;
  apron.scale.set(1.15, 0.9, 1);
  apron.receiveShadow = true;
  world.add(apron);

  // Sage scrub: authored clusters (3 leaning cones + dry grass spikes),
  // never a lone primitive cone (M5).
  const tuftGeo = new THREE.ConeGeometry(0.34, 0.62, 6);
  const grassGeo = new THREE.ConeGeometry(0.07, 0.55, 5);
  for (let i = 0; i < 60; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = 9.5 + Math.random() * 30;
    const x = Math.cos(a) * r; const z = Math.sin(a) * r * 0.8 - 4;
    if (Math.abs(x) < 8.5 && Math.abs(z) < 7.5) continue;
    const cluster = new THREE.Group();
    const s = 0.7 + Math.random() * 1.1;
    for (let j = 0; j < 3; j++) {
      const tuft = new THREE.Mesh(tuftGeo, Math.random() < 0.5 ? MAT.sage : MAT.sageDark);
      tuft.position.set((j - 1) * 0.26, 0.22, (j % 2) * 0.22 - 0.1);
      tuft.scale.setScalar(0.75 + Math.random() * 0.55);
      tuft.rotation.set((Math.random() - 0.5) * 0.35, Math.random() * 3,
        (Math.random() - 0.5) * 0.35);
      tuft.castShadow = true;
      cluster.add(tuft);
    }
    for (let j = 0; j < 2; j++) {
      const spike = new THREE.Mesh(grassGeo, MAT.dryGrass);
      spike.position.set((Math.random() - 0.5) * 0.6, 0.24, (Math.random() - 0.5) * 0.6);
      spike.rotation.set((Math.random() - 0.5) * 0.5, 0, (Math.random() - 0.5) * 0.5);
      cluster.add(spike);
    }
    cluster.position.set(x, -0.6, z);
    cluster.scale.setScalar(s);
    cluster.rotation.y = Math.random() * 3;
    world.add(cluster); scrubMeshes.push(cluster);
  }
  const rockGeo = new THREE.DodecahedronGeometry(0.4, 0);
  for (let i = 0; i < 46; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = 8.5 + Math.random() * 26;
    const x = Math.cos(a) * r; const z = Math.sin(a) * r * 0.8 - 3;
    if (Math.abs(x) < 8 && Math.abs(z) < 7) continue;
    const rock = new THREE.Mesh(rockGeo, MAT.rock);
    rock.position.set(x, -0.45, z);
    rock.scale.set(0.5 + Math.random(), 0.35 + Math.random() * 0.6, 0.5 + Math.random());
    rock.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
    rock.castShadow = true; rock.receiveShadow = true;
    world.add(rock);
  }

  // Survey tent (west), crates + wheelbarrow (east), string flags.
  const tent = new THREE.Group();
  const tentRoofL = box(3.4, 0.09, 2.6, MAT.cloth, -0.78, 1.55, 0, tent);
  tentRoofL.rotation.z = 0.62;
  const tentRoofR = box(3.4, 0.09, 2.6, MAT.cloth, 0.78, 1.55, 0, tent);
  tentRoofR.rotation.z = -0.62;
  box(0.12, 2.1, 0.12, MAT.timber, 0, 1.05, 1.2, tent);
  box(0.12, 2.1, 0.12, MAT.timber, 0, 1.05, -1.2, tent);
  box(2.4, 0.08, 2.2, MAT.terracotta, 0, 0.04, 0, tent); // ground rug
  tent.position.set(-9.6, -0.6, 2.6); tent.rotation.y = 0.5;
  world.add(tent);

  const camp = new THREE.Group();
  box(1.05, 1.05, 1.05, MAT.timber, 0, 0.53, 0, camp);
  const crate2 = box(0.85, 0.85, 0.85, MAT.timber, 0.2, 1.48, 0.1, camp);
  crate2.rotation.y = 0.4;
  box(0.9, 0.9, 0.9, MAT.timber, 1.25, 0.45, 0.5, camp);
  // Wheelbarrow: tray, wheel, handles, a heap of earth.
  const barrow = new THREE.Group();
  const tray = box(1.5, 0.42, 0.95, MAT.sageDark, 0, 0.62, 0, barrow);
  tray.rotation.z = -0.06;
  const heap = new THREE.Mesh(new THREE.SphereGeometry(0.55, 12, 8), MAT.apron);
  heap.scale.set(1.25, 0.5, 0.8); heap.position.set(0, 0.85, 0);
  heap.castShadow = true; barrow.add(heap);
  const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.12, 18), MAT.timber);
  wheel.rotation.x = Math.PI / 2; wheel.position.set(0.85, 0.34, 0);
  wheel.castShadow = true; barrow.add(wheel);
  for (const s of [-1, 1]) {
    const handle = box(1.1, 0.08, 0.08, MAT.timber, -0.95, 0.55, 0.34 * s, barrow);
    handle.rotation.z = 0.18;
    box(0.08, 0.5, 0.08, MAT.timber, -0.55, 0.25, 0.34 * s, barrow);
  }
  barrow.position.set(0.4, 0, 2.1); barrow.rotation.y = -0.7;
  camp.add(barrow);
  camp.position.set(9.4, -0.6, 1.8);
  world.add(camp);

  // Spoil heaps where cleared earth goes, with a shovel stuck in one.
  for (const [hx, hz, hs] of [[-8.2, 5.6, 1.5], [8.4, 5.2, 1.25], [-7.4, -5.4, 1.05]]) {
    const heap = new THREE.Mesh(new THREE.ConeGeometry(1.35, 1.05, 9), MAT.apron);
    heap.position.set(hx, -0.18, hz);
    heap.scale.set(hs, hs * 0.85, hs);
    heap.rotation.y = hx * 1.7;
    heap.castShadow = true; heap.receiveShadow = true;
    world.add(heap);
  }
  {
    const shovel = new THREE.Group();
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.7, 8), MAT.timber);
    shaft.position.y = 0.85; shaft.castShadow = true; shovel.add(shaft);
    const blade = box(0.34, 0.5, 0.06, MAT.sageDark, 0, 0.05, 0, shovel);
    blade.rotation.x = 0.25;
    box(0.42, 0.09, 0.09, MAT.timber, 0, 1.72, 0, shovel); // T grip
    shovel.position.set(-7.9, 0.25, 5.3);
    shovel.rotation.z = 0.42; shovel.rotation.y = 0.6;
    world.add(shovel);
    // Bucket beside the heap.
    const bucket = new THREE.Mesh(
      new THREE.CylinderGeometry(0.34, 0.26, 0.55, 12, 1, true), MAT.terracotta);
    bucket.position.set(-6.7, -0.33, 6.1);
    bucket.castShadow = true;
    world.add(bucket);
  }
  // Survey tripod (theodolite) watching the grid from the south-east.
  {
    const tripod = new THREE.Group();
    for (let i = 0; i < 3; i++) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.9, 8), MAT.timber);
      const a = (i / 3) * Math.PI * 2;
      leg.position.set(Math.cos(a) * 0.42, 0.9, Math.sin(a) * 0.42);
      leg.rotation.set(Math.sin(a) * 0.42, 0, -Math.cos(a) * 0.42);
      leg.castShadow = true;
      tripod.add(leg);
    }
    box(0.52, 0.34, 0.4, MAT.terracotta, 0, 1.92, 0, tripod);
    const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.62, 10), MAT.amber);
    scope.rotation.x = Math.PI / 2 - 0.35;
    scope.position.set(0, 2.12, -0.1);
    scope.castShadow = true;
    tripod.add(scope);
    tripod.position.set(8.8, -0.6, -6.6);
    tripod.rotation.y = 0.8;
    world.add(tripod);
  }
  // Half-buried ribs west of the tent: the last dig's leavings.
  for (let i = 0; i < 4; i++) {
    const rib = new THREE.Mesh(
      new THREE.TorusGeometry(1.15 - i * 0.14, 0.11, 8, 16, Math.PI * 0.95), MAT.boneDark);
    rib.position.set(-11.5 + i * 0.85, -0.55, -3.4 - i * 0.22);
    rib.rotation.z = 0.12;
    rib.castShadow = true;
    world.add(rib);
  }
  // Lantern stakes at the apron corners — the crew works to last light.
  for (const [lx, lz] of [[-8.8, 7.6], [8.8, 7.6], [-8.8, -7.2], [8.8, -7.2]]) {
    const stake = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 2.3, 8), MAT.timber);
    stake.position.set(lx, 0.55, lz); stake.castShadow = true;
    world.add(stake);
    const lamp = new THREE.Mesh(new THREE.IcosahedronGeometry(0.17, 0), MAT.lantern);
    lamp.position.set(lx, 1.78, lz);
    world.add(lamp);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.2, 8), MAT.terracotta);
    cap.position.set(lx, 2.02, lz); cap.castShadow = true;
    world.add(cap);
  }
  // Foreground boulders framing the shot (bottom corners, out of play).
  for (const [bx, bz, bs] of [[-11.5, 10.5, 2.1], [12, 11, 1.7], [-13, 6.5, 1.3]]) {
    const boulder = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 0), MAT.rock);
    boulder.position.set(bx, -0.9, bz);
    boulder.scale.set(bs, bs * 0.62, bs * 0.85);
    boulder.rotation.set(0.4, bx, 0.2);
    boulder.castShadow = true; boulder.receiveShadow = true;
    world.add(boulder);
  }

  // String flags across the back of the dig: poles + pennant triangles.
  const flagColors = [MAT.terracotta, MAT.amber, MAT.sage, MAT.bone];
  for (const [x1, z1, x2, z2] of [[-8.6, -6.4, 8.6, -6.4], [-8.6, -6.4, -9.8, 1.5], [8.6, -6.4, 9.8, 0.8]]) {
    for (const [px, pz] of [[x1, z1], [x2, z2]]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 3.1, 8), MAT.timber);
      pole.position.set(px, 0.95, pz); pole.castShadow = true;
      world.add(pole);
    }
    const pts = [];
    const N = 16;
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      pts.push(new THREE.Vector3(
        x1 + (x2 - x1) * t, 2.45 - Math.sin(t * Math.PI) * 0.55, z1 + (z2 - z1) * t));
    }
    world.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), MAT.string));
    for (let i = 1; i < N; i++) {
      const p = pts[i];
      const shape = new THREE.Shape();
      shape.moveTo(-0.17, 0); shape.lineTo(0.17, 0); shape.lineTo(0, -0.42); shape.closePath();
      const flag = new THREE.Mesh(new THREE.ShapeGeometry(shape),
        new THREE.MeshStandardMaterial({
          color: [0xb4552d, 0xe09a2b, 0x7d8c5c, 0xf2e8d5][i % 4],
          roughness: 0.9, side: THREE.DoubleSide,
        }));
      flag.position.copy(p);
      flag.rotation.y = Math.atan2(x2 - x1, z2 - z1) + Math.PI / 2;
      flag.userData.phase = i * 0.7;
      world.add(flag); flagMeshes.push(flag);
    }
  }
}
buildEnvironment();

// Drifting dust motes (ambient life) + burst particle pool.
const DUST_N = 260;
const dustGeo = new THREE.BufferGeometry();
const dustPos = new Float32Array(DUST_N * 3);
for (let i = 0; i < DUST_N; i++) {
  dustPos[i * 3] = (Math.random() - 0.5) * 34;
  dustPos[i * 3 + 1] = Math.random() * 7;
  dustPos[i * 3 + 2] = (Math.random() - 0.5) * 26;
}
dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({
  color: 0xffe2b0, size: 0.09, transparent: true, opacity: 0.55, depthWrite: false,
}));
scene.add(dust);

const BURST_N = 420;
const burstGeo = new THREE.BufferGeometry();
const burstPos = new Float32Array(BURST_N * 3).fill(-999);
const burstVel = new Float32Array(BURST_N * 3);
const burstLife = new Float32Array(BURST_N);
burstGeo.setAttribute('position', new THREE.BufferAttribute(burstPos, 3));
const burst = new THREE.Points(burstGeo, new THREE.PointsMaterial({
  color: 0xd9a868, size: 0.16, transparent: true, opacity: 0.95, depthWrite: false,
}));
burst.frustumCulled = false;
scene.add(burst);
let burstCursor = 0;
function spawnBurst(x, y, z, n, speed, up) {
  for (let i = 0; i < n; i++) {
    const j = burstCursor; burstCursor = (burstCursor + 1) % BURST_N;
    burstPos[j * 3] = x; burstPos[j * 3 + 1] = y; burstPos[j * 3 + 2] = z;
    const a = Math.random() * Math.PI * 2;
    const r = (0.3 + Math.random() * 0.7) * speed;
    burstVel[j * 3] = Math.cos(a) * r;
    burstVel[j * 3 + 1] = up * (0.6 + Math.random() * 0.9);
    burstVel[j * 3 + 2] = Math.sin(a) * r;
    burstLife[j] = 0.55 + Math.random() * 0.55;
  }
}
function updateBursts(dt) {
  for (let j = 0; j < BURST_N; j++) {
    if (burstLife[j] <= 0) continue;
    burstLife[j] -= dt;
    if (burstLife[j] <= 0) { burstPos[j * 3 + 1] = -999; continue; }
    burstVel[j * 3 + 1] -= 5.5 * dt;
    burstPos[j * 3] += burstVel[j * 3] * dt;
    burstPos[j * 3 + 1] += burstVel[j * 3 + 1] * dt;
    burstPos[j * 3 + 2] += burstVel[j * 3 + 2] * dt;
  }
  burstGeo.attributes.position.needsUpdate = true;
}

// ---------- dig grid ----------
const CELL = 1.42;
const digGroup = new THREE.Group();
scene.add(digGroup);
let cellViews = new Map(); // "x,y" -> {group, block, plate, pit, bone, pin, state, marked}
let strutBeams = null; // timber shoring, visible once the row is strutted
const fleckMeshes = []; // amber surface flecks, gently glinting
const tweens = [];
function tween(dur, fn, done, delay = 0) { tweens.push({ t: -delay, dur, fn, done }); }
function updateTweens(dt) {
  for (let i = tweens.length - 1; i >= 0; i--) {
    const tw = tweens[i];
    tw.t += dt;
    if (tw.t < 0) continue;
    const k = Math.min(1, tw.t / tw.dur);
    tw.fn(k);
    if (k >= 1) { tweens.splice(i, 1); if (tw.done) tw.done(); }
  }
}
const easeOut = (k) => 1 - Math.pow(1 - k, 3);
const easeBack = (k) => 1 + 2.2 * Math.pow(k - 1, 3) + 1.2 * Math.pow(k - 1, 2);

function cellWorld(level, x, y) {
  return {
    wx: (x - (level.w - 1) / 2) * CELL,
    wz: (y - (level.h - 1) / 2) * CELL,
  };
}

function makeBone(cell) {
  // Authored bone: a rib arc + knob ends, rotated per cell so the
  // exposed skeleton reads as one creature, not repeated stamps.
  const g = new THREE.Group();
  const rib = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.13, 8, 14, Math.PI * 1.15),
    cell.amber ? MAT.amber : MAT.bone);
  rib.rotation.x = Math.PI / 2;
  rib.rotation.z = ((cell.x * 7 + cell.y * 13) % 6) * 0.5;
  rib.castShadow = true;
  g.add(rib);
  // Vertebra disc at the rib's heart so exposed cells read as skeleton,
  // not scattered rings (M5).
  const vert = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.23, 0.18, 10),
    cell.amber ? MAT.amber : MAT.boneDark);
  vert.position.y = 0.04;
  vert.castShadow = true;
  g.add(vert);
  for (const s of [-1, 1]) {
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 8),
      cell.amber ? MAT.amber : MAT.boneDark);
    knob.position.set(0.36 * s, 0.02, 0.16 * s);
    knob.castShadow = true;
    g.add(knob);
  }
  if (cell.amber) {
    const gem = new THREE.Mesh(new THREE.IcosahedronGeometry(0.24, 0), MAT.amber);
    gem.position.y = 0.16; gem.castShadow = true;
    g.add(gem);
  }
  return g;
}

function makePin() {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.95, 8), MAT.timber);
  pole.position.y = 0.48; pole.castShadow = true;
  g.add(pole);
  const shape = new THREE.Shape();
  shape.moveTo(0, 0); shape.lineTo(0.52, -0.16); shape.lineTo(0, -0.34); shape.closePath();
  const flag = new THREE.Mesh(new THREE.ShapeGeometry(shape),
    new THREE.MeshStandardMaterial({ color: 0xb4552d, roughness: 0.85, side: THREE.DoubleSide }));
  flag.position.set(0.03, 0.95, 0);
  g.add(flag);
  const bead = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), MAT.amber);
  bead.position.y = 0.98; bead.castShadow = true;
  g.add(bead);
  return g;
}

function buildDig(level) {
  while (digGroup.children.length) digGroup.remove(digGroup.children[0]);
  cellViews = new Map();
  fleckMeshes.length = 0;
  strutBeams = null;
  const W = level.w * CELL; const H = level.h * CELL;
  // Timber frame + string grid lines around the pit.
  const frameY = -0.18;
  box(W + 0.9, 0.5, 0.45, MAT.timber, 0, frameY, -H / 2 - 0.32, digGroup);
  box(W + 0.9, 0.5, 0.45, MAT.timber, 0, frameY, H / 2 + 0.32, digGroup);
  box(0.45, 0.5, H + 0.9, MAT.timber, -W / 2 - 0.32, frameY, 0, digGroup);
  box(0.45, 0.5, H + 0.9, MAT.timber, W / 2 + 0.32, frameY, 0, digGroup);
  // Corner survey stakes with amber beads.
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const stake = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 1.15, 8), MAT.timber);
    stake.position.set(sx * (W / 2 + 0.32), 0.35, sz * (H / 2 + 0.32));
    stake.castShadow = true;
    digGroup.add(stake);
    const bead = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), MAT.amber);
    bead.position.set(sx * (W / 2 + 0.32), 0.98, sz * (H / 2 + 0.32));
    digGroup.add(bead);
  }
  // Pit floor under everything.
  const floor = box(W + 0.2, 0.3, H + 0.2, MAT.pit, 0, -0.72, 0, digGroup);
  floor.castShadow = false;

  const blockGeo = new THREE.BoxGeometry(CELL * 0.94, 0.85, CELL * 0.94);
  const plateGeo = new THREE.PlaneGeometry(1.14, 1.14);
  const pebbleGeo = new THREE.DodecahedronGeometry(0.09, 0);
  const rubbleGeo = new THREE.DodecahedronGeometry(0.13, 0);
  for (const cell of state.run.grid) {
    const { wx, wz } = cellWorld(level, cell.x, cell.y);
    const group = new THREE.Group();
    group.position.set(wx, 0, wz);
    const block = new THREE.Mesh(blockGeo, [
      MAT.earthSide, MAT.earthSide, topMatFor(cell.x, cell.y), MAT.pit,
      MAT.earthSide, MAT.earthSide,
    ]);
    // Slight per-block height jitter: hand-dug earth, not a waffle iron.
    block.scale.y = 0.94 + ((cell.x * 5 + cell.y * 11) % 4) * 0.045;
    block.position.y = -0.05;
    block.castShadow = true; block.receiveShadow = true;
    block.userData.cell = { x: cell.x, y: cell.y };
    group.add(block);
    const plate = new THREE.Mesh(plateGeo, new THREE.MeshBasicMaterial({
      map: clueTex[cell.clue], transparent: true, depthWrite: false,
    }));
    plate.rotation.x = -Math.PI / 2;
    plate.position.y = 0.39;
    plate.visible = false;
    group.add(plate);
    const pitPlate = new THREE.Mesh(plateGeo, new THREE.MeshBasicMaterial({
      map: clueTex[cell.clue], transparent: true, depthWrite: false,
    }));
    pitPlate.rotation.x = -Math.PI / 2;
    pitPlate.position.y = -0.42;
    pitPlate.visible = false;
    group.add(pitPlate);
    // Pebbles resting on standing earth (deterministic per cell).
    const pebbles = new THREE.Group();
    const seedN = (cell.x * 13 + cell.y * 29) % 3;
    for (let i = 0; i < seedN; i++) {
      const p = new THREE.Mesh(pebbleGeo, MAT.rock);
      p.position.set(((cell.x * 7 + i * 17) % 10) / 10 - 0.45, 0.4,
        ((cell.y * 11 + i * 13) % 10) / 10 - 0.45);
      p.scale.set(1, 0.55, 0.8);
      p.rotation.y = i * 1.9 + cell.x;
      p.castShadow = true;
      pebbles.add(p);
    }
    group.add(pebbles);
    // Rubble in the open pit so cleared cells have authored form.
    const rubble = new THREE.Group();
    for (let i = 0; i < 3; i++) {
      const r = new THREE.Mesh(rubbleGeo, i % 2 ? MAT.rock : MAT.earthSide);
      r.position.set(((cell.x * 3 + i * 19) % 10) / 10 - 0.45, -0.5,
        ((cell.y * 7 + i * 23) % 10) / 10 - 0.45);
      r.scale.set(1, 0.6, 0.85);
      r.rotation.set(i, cell.x + i * 2, 0.4);
      r.castShadow = true;
      rubble.add(r);
    }
    rubble.visible = false;
    group.add(rubble);
    const bone = makeBone(cell);
    bone.position.y = -0.42;
    bone.visible = false;
    group.add(bone);
    const pin = makePin();
    pin.position.set(0.32, 0.36, -0.32);
    pin.visible = false;
    // Tag the pin's meshes with the cell so clicks on the tall pole/flag
    // resolve to the pinned cell itself (named denial) instead of falling
    // through to the pit-plane fallback and hitting the cell behind it.
    pin.traverse((o) => { if (o.isMesh) o.userData.cell = { x: cell.x, y: cell.y }; });
    group.add(pin);
    // Amber flecks glint on the surface (M4): resin the survey can
    // see — known fossil that must be brushed, then lifted.
    let fleck = null;
    if (cell.amber) {
      fleck = new THREE.Group();
      for (const [fx, fz, fs] of [[-0.34, -0.3, 0.24], [0.3, 0.24, 0.18], [0.05, -0.42, 0.14]]) {
        const gem = new THREE.Mesh(new THREE.IcosahedronGeometry(fs, 0), MAT.amber);
        gem.position.set(fx, 0.42, fz);
        gem.rotation.set(fx * 4, fz * 5, 0.4);
        gem.castShadow = true;
        gem.userData.cell = { x: cell.x, y: cell.y };
        fleck.add(gem);
      }
      group.add(fleck);
      fleckMeshes.push(fleck);
    }
    // Crack marks on the threatened row: the earth is already splitting.
    let crackMark = null;
    if (level.caveIn && cell.y === level.caveIn.row) {
      crackMark = new THREE.Group();
      const crackMat = new THREE.MeshBasicMaterial({ color: 0x3a2415 });
      for (const [cx, cz, rot, len] of [[0, 0, 0.5, 1.15], [-0.25, 0.3, -0.7, 0.7], [0.3, -0.28, 1.15, 0.62]]) {
        const seg = new THREE.Mesh(new THREE.BoxGeometry(len, 0.015, 0.055), crackMat);
        seg.position.set(cx, 0.385, cz);
        seg.rotation.y = rot;
        crackMark.add(seg);
      }
      group.add(crackMark);
    }
    digGroup.add(group);
    cellViews.set(cell.x + ',' + cell.y, {
      group, block, plate, pitPlate, bone, pin, fleck, crackMark,
      pebbles, rubble, restScaleY: block.scale.y,
      shownState: null, shownMarked: false,
    });
  }
  // Threatened row dressing (M4): warning pennants at both ends of
  // the row, and the timber shoring that appears once strutted.
  if (level.caveIn) {
    const rowZ = (level.caveIn.row - (level.h - 1) / 2) * CELL;
    for (const sx of [-1, 1]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.07, 1.7, 8), MAT.timber);
      pole.position.set(sx * (W / 2 + 0.32), 0.55, rowZ);
      pole.castShadow = true;
      digGroup.add(pole);
      const shape = new THREE.Shape();
      shape.moveTo(0, 0); shape.lineTo(-sx * 0.72, -0.22); shape.lineTo(0, -0.46); shape.closePath();
      const pennant = new THREE.Mesh(new THREE.ShapeGeometry(shape),
        new THREE.MeshStandardMaterial({ color: 0xb4552d, roughness: 0.85, side: THREE.DoubleSide }));
      pennant.position.set(sx * (W / 2 + 0.32), 1.38, rowZ);
      pennant.userData.phase = sx;
      digGroup.add(pennant);
      flagMeshes.push(pennant);
    }
    strutBeams = new THREE.Group();
    for (const sz of [-1, 1]) {
      // Ground rails beside the row + angled props: shoring you can
      // read at a glance without hiding the blocks it protects.
      box(W + 0.7, 0.2, 0.26, MAT.timber, 0, -0.02, rowZ + sz * CELL * 0.62, strutBeams);
      for (let i = 0; i <= 4; i++) {
        const px = -W / 2 + (W / 4) * i;
        const prop = box(0.16, 0.95, 0.16, MAT.timber, px, 0.18, rowZ + sz * CELL * 0.66, strutBeams);
        prop.rotation.x = sz * 0.5;
      }
    }
    strutBeams.visible = false;
    digGroup.add(strutBeams);
  }
  syncDig(true);
}

// Reflect sim state into meshes, with pop/rise animation on change.
function syncDig(instant = false, origin = null) {
  if (!state.run) return;
  if (strutBeams) {
    strutBeams.visible = state.level.caveIn &&
      state.run.struttedRows.has(state.level.caveIn.row);
  }
  for (const cell of state.run.grid) {
    const v = cellViews.get(cell.x + ',' + cell.y);
    if (!v) continue;
    if (v.shownState !== cell.state) {
      const prev = v.shownState;
      v.shownState = cell.state;
      const isPit = cell.state === 'revealed';
      const isBone = cell.state === 'exposed' || cell.state === 'extracted';
      v.plate.visible = cell.state === 'brushed';
      v.pitPlate.visible = isPit;
      v.bone.visible = isBone;
      if (v.pebbles) v.pebbles.visible = !isPit && !isBone;
      if (v.rubble) v.rubble.visible = isPit;
      v.block.material = [MAT.earthSide, MAT.earthSide,
        cell.state === 'brushed' ? MAT.brushedTop : topMatFor(cell.x, cell.y),
        MAT.pit, MAT.earthSide, MAT.earthSide];
      const targetY = isPit || isBone ? -0.95 : -0.05;
      const stagger = origin && !instant
        ? Math.min(0.45, Math.hypot(cell.x - origin.x, cell.y - origin.y) * 0.055) : 0;
      if (instant || prev === null) {
        v.block.position.y = targetY;
        v.block.visible = !(isPit || isBone);
      } else if (isPit || isBone) {
        // Block breaks away: sink + shrink, dust burst handled by events.
        const fromY = v.block.position.y;
        tween(0.38, (k) => {
          v.block.position.y = fromY + (targetY - fromY) * easeOut(k);
          const s = 1 - 0.25 * k;
          v.block.scale.set(s, 1, s);
        }, () => { v.block.visible = false; v.block.scale.set(1, v.restScaleY, 1); }, stagger);
        v.bone.scale.setScalar(0.4);
        tween(0.5, (k) => v.bone.scale.setScalar(0.4 + 0.6 * easeBack(k)), null, stagger);
      } else {
        // Brush (or cave-in re-cover): block is standing earth again.
        v.block.visible = true;
        v.block.position.y = targetY;
        v.plate.scale.setScalar(0.3);
        tween(0.32, (k) => v.plate.scale.setScalar(0.3 + 0.7 * easeBack(k)), null, stagger);
        tween(0.22, (k) => {
          v.block.scale.y = v.restScaleY * (1 - 0.12 * Math.sin(k * Math.PI));
        }, () => { v.block.scale.y = v.restScaleY; }, stagger);
      }
    }
    if (v.fleck) {
      v.fleck.visible = cell.state === 'covered' || cell.state === 'brushed';
      const fs = cell.state === 'brushed' ? 1.4 : 1;
      v.fleck.scale.setScalar(fs);
    }
    if (v.crackMark) {
      v.crackMark.visible = (cell.state === 'covered' || cell.state === 'brushed') &&
        !state.run.struttedRows.has(state.level.caveIn.row);
    }
    if (v.shownMarked !== cell.marked) {
      v.shownMarked = cell.marked;
      v.pin.visible = cell.marked;
      if (cell.marked && !instant) {
        v.pin.position.y = 1.5;
        tween(0.34, (k) => { v.pin.position.y = 1.5 - 1.14 * easeOut(k); });
        v.pin.scale.setScalar(0.6);
        tween(0.34, (k) => v.pin.scale.setScalar(0.6 + 0.4 * easeBack(k)));
        tween(0.6, (k) => { v.pin.rotation.y = Math.sin(k * Math.PI * 3) * 0.35 * (1 - k); },
          () => { v.pin.rotation.y = 0; });
      } else {
        v.pin.position.y = 0.36;
      }
    }
  }
}

// Hover / cursor survey ring: a dark underlay + bright tool-coloured
// frame + corner brackets, readable on pale earth and in dark pits
// alike (M5 contrast fix — the old thin amber ring vanished on sand).
const ring = new THREE.Group();
const ringMat = new THREE.MeshBasicMaterial({
  color: 0xe09a2b, transparent: true, opacity: 0.95,
  side: THREE.DoubleSide, depthWrite: false,
});
{
  const under = new THREE.Mesh(
    new THREE.RingGeometry(CELL * 0.46, CELL * 0.68, 4),
    new THREE.MeshBasicMaterial({
      color: 0x3a2415, transparent: true, opacity: 0.85,
      side: THREE.DoubleSide, depthWrite: false,
    }));
  under.rotation.x = -Math.PI / 2; under.rotation.z = Math.PI / 4;
  under.position.y = -0.012;
  ring.add(under);
  const frame = new THREE.Mesh(
    new THREE.RingGeometry(CELL * 0.51, CELL * 0.64, 4), ringMat);
  frame.rotation.x = -Math.PI / 2; frame.rotation.z = Math.PI / 4;
  ring.add(frame);
  // Corner brackets: short timber-dark ticks pointing inward, plus
  // upright posts so the ring stays visible down in pits and in the
  // back rows where the flat frame hides behind blocks (live M5
  // playtest readability note).
  const tickMat = new THREE.MeshBasicMaterial({ color: 0x3a2415, depthWrite: false });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const tick = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.04, 0.11), tickMat);
    tick.position.set(sx * CELL * 0.44, 0.01, sz * CELL * 0.44);
    tick.rotation.y = sx * sz * Math.PI / 4;
    ring.add(tick);
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.42, 0.07), ringMat);
    post.position.set(sx * CELL * 0.47, 0.21, sz * CELL * 0.47);
    ring.add(post);
  }
}
ring.position.y = 0.44;
ring.visible = false;
scene.add(ring);
const RING_COLORS = { brush: 0xe09a2b, chisel: 0xb4552d, mark: 0x7d8c5c, strut: 0x8a5a33 };
function placeRing(x, y) {
  const { wx, wz } = cellWorld(state.level, x, y);
  ring.position.x = wx; ring.position.z = wz;
  // Sit ON the surface being read: covered earth high, brushed a touch
  // lower, open pit / exposed bone down in the hole (M2 cosmetic fix —
  // a high ring over a pit projects onto the row behind it).
  const cell = state.run ? cellAt(state.run, x, y) : null;
  ring.position.y = !cell ? 0.44
    : (cell.state === 'revealed' || cell.state === 'exposed' || cell.state === 'extracted') ? -0.44
    : cell.state === 'brushed' ? 0.42 : 0.44;
  ringMat.color.setHex(state.ringFlash > 0 ? 0xc23b22 : RING_COLORS[state.tool]);
  ring.visible = state.screen === 'playing';
}

// ---------- UI helpers ----------
let toastTimer = null;
function toast(msg) {
  $('toast-text').textContent = msg;
  $('toast').classList.add('show');
  $('sr-status').textContent = msg;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').classList.remove('show'), 3400);
}
function clearToast() {
  clearTimeout(toastTimer);
  $('toast').classList.remove('show');
}
let introTimer = null;
function intro(msg) {
  $('intro-text').textContent = msg;
  $('intro').classList.add('show');
  clearTimeout(introTimer);
  introTimer = setTimeout(() => $('intro').classList.remove('show'), 2100);
}
function pop(x, y, text, cls = '') {
  const el = document.createElement('span');
  el.className = 'pop' + (cls ? ' ' + cls : '');
  el.textContent = text;
  el.style.left = x + 'px'; el.style.top = y + 'px';
  $('pops').appendChild(el);
  setTimeout(() => el.remove(), 1150);
}
function flashScreen() {
  if (!state.settings.flash) return;
  const f = $('flash');
  f.style.transition = 'none'; f.style.opacity = '1';
  requestAnimationFrame(() => {
    f.style.transition = 'opacity 0.45s ease'; f.style.opacity = '0';
  });
}
function addTrauma(n) {
  if (state.settings.shake) state.trauma = Math.min(1, state.trauma + n);
}
function projectToScreen(wx, wy, wz) {
  const v = new THREE.Vector3(wx, wy, wz).project(camera);
  return {
    x: (v.x * 0.5 + 0.5) * window.innerWidth,
    y: (-v.y * 0.5 + 0.5) * window.innerHeight,
  };
}

// The last light is a world state, not just a number (M3): the sun
// sinks and reddens, shadows lengthen and the site cools toward dusk
// as the turn budget burns. Menu = fresh dawn.
const DAY = {
  sunPos: new THREE.Vector3(-14, 20, 8), sunCol: new THREE.Color(0xffd9a3),
  sunI: 2.1, hemiI: 0.85, fog: new THREE.Color(0xecc9a2), expo: 1.12,
  discY: 26, discCol: new THREE.Color(0xffe9bb),
};
const DUSK = {
  sunPos: new THREE.Vector3(-22, 5.5, 4), sunCol: new THREE.Color(0xff9a5c),
  sunI: 1.35, hemiI: 0.55, fog: new THREE.Color(0xd9a37e), expo: 1.02,
  discY: 7, discCol: new THREE.Color(0xffb877),
};
let lightFrac = 0; // 0 dawn -> 1 last light
function applyLight(frac) {
  lightFrac = Math.max(0, Math.min(1, frac));
  const k = lightFrac;
  sun.position.lerpVectors(DAY.sunPos, DUSK.sunPos, k);
  sun.color.lerpColors(DAY.sunCol, DUSK.sunCol, k);
  sun.intensity = DAY.sunI + (DUSK.sunI - DAY.sunI) * k;
  hemi.intensity = DAY.hemiI + (DUSK.hemiI - DAY.hemiI) * k;
  scene.fog.color.lerpColors(DAY.fog, DUSK.fog, k);
  renderer.toneMappingExposure = DAY.expo + (DUSK.expo - DAY.expo) * k;
  if (sunDiscMesh) {
    sunDiscMesh.position.y = DAY.discY + (DUSK.discY - DAY.discY) * k;
    sunDiscMesh.material.color.lerpColors(DAY.discCol, DUSK.discCol, k);
    if (sunHaloMesh) sunHaloMesh.position.y = sunDiscMesh.position.y * 0.99;
  }
  document.body.classList.toggle('dusk', k > 0.78);
}

// ---------- screens (stack) ----------
const SCREENS = ['menu', 'how', 'settings', 'pause', 'complete', 'gameover'];
function showScreen(name) {
  state.screen = name;
  for (const s of SCREENS) $('screen-' + s).classList.toggle('open', s === name);
  const playing = name === 'playing';
  $('hud').classList.toggle('hidden', !playing && name !== 'pause');
  $('notes').classList.toggle('hidden', !playing && name !== 'pause');
  $('tray').classList.toggle('hidden', !playing);
  $('controls-line').classList.toggle('hidden', !playing);
  if (!playing) ring.visible = false;
  const focusId = {
    menu: 'btn-play', how: 'btn-how-back', settings: 'btn-settings-back',
    pause: 'btn-resume', complete: 'btn-next', gameover: 'btn-retry',
  }[name];
  if (focusId) setTimeout(() => $(focusId).focus({ preventScroll: true }), 60);
}
function pushScreen(name) { state.stack.push(name); showScreen(name); }
function popScreen() {
  state.stack.pop();
  showScreen(state.stack[state.stack.length - 1] || 'menu');
}

function buildDigCards() {
  const wrapEl = $('dig-cards');
  wrapEl.innerHTML = '';
  for (const level of LEVELS) {
    const locked = level.id > state.unlocked;
    const best = state.best[level.id];
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'dig-card';
    btn.disabled = locked;
    btn.innerHTML =
      `<div class="card-num">Dig ${level.id}${locked ? ' · sealed' : ''}</div>` +
      `<div class="card-name">${level.name}</div>` +
      `<div class="card-meta">${level.creature}</div>` +
      `<div class="card-meta">par ${level.par} · light ${level.budget}</div>` +
      ((level.amber.length || level.tools || level.caveIn)
        ? `<div class="card-meta">${[level.amber.length ? 'amber' : '',
            level.tools ? 'tool roll' : '', level.caveIn ? 'cave-in row' : '']
            .filter(Boolean).join(' · ')}</div>` : '') +
      (best ? `<div class="card-rank">Rank ${best.rank} · ${best.score} pts</div>` : '');
    btn.addEventListener('click', () => { ensureAudio(); sfx.press(); startDig(level.id); });
    btn.addEventListener('mouseenter', () => sfx.tick());
    wrapEl.appendChild(btn);
  }
}

// ---------- HUD / notes ----------
function refreshHud() {
  const run = state.run; const level = state.level;
  if (!run) return;
  const left = Math.max(0, level.budget - run.turn);
  $('hud-dig').textContent = `Dig ${level.id} — ${level.name}`;
  const light = $('hud-light');
  light.textContent = '☀ ' + left;
  light.classList.toggle('low', left <= 4);
  $('hud-turns').textContent = `Turn ${run.turn} / ${level.budget} · par ${level.par}`;
  $('hud-score').textContent = (run.phase === 'won' ? run.score : liveScore()) + ' pts';
  $('hud-light-bar').style.width = (100 * left / level.budget) + '%';
  $('hud-light-bar').classList.toggle('low', left <= 4);
  const boneEl = $('hud-bone');
  const lifted = run.grid.filter((c) => c.state === 'extracted').length;
  boneEl.textContent = `Bone ${pinsPlaced(run) + lifted}/${run.fossilTotal} · ✕ ${run.cracks}/2`;
  boneEl.classList.toggle('cracked', run.cracks > 0);
  state.clearedFrac = earthTotal(run) ? revealedCount(run) / earthTotal(run) : 0;
  applyLight(state.screen === 'playing' || state.screen === 'pause'
    ? run.turn / level.budget : 0);
  if (left <= 4 && left > 0 && run.phase === 'playing' && !state.lowLightWarned) {
    state.lowLightWarned = true;
    toast(`Last light — ${left} turn${left > 1 ? 's' : ''} of sun left.`);
    sfx.lowLight();
  }
  $('notes-creature').textContent = 'Below: ' + level.creature + '.';
  const cracks = '✕'.repeat(run.cracks) + '·'.repeat(2 - run.cracks);
  $('notes-rows').innerHTML =
    `<div class="notes-row"><span>Bone cells</span><b>${run.fossilTotal}</b></div>` +
    `<div class="notes-row"><span>Pinned</span><b>${pinsPlaced(run)} pins</b></div>` +
    `<div class="notes-row"><span>Earth cleared</span><b>${revealedCount(run)} / ${earthTotal(run)}</b></div>` +
    `<div class="notes-row"><span>Cracks</span><b class="${run.cracks ? 'crack-on' : ''}">${cracks}</b></div>` +
    (level.tools ? `<div class="notes-row"><span>Strokes / bits</span><b>${run.brushesLeft} / ${run.chiselsLeft}</b></div>` : '') +
    (level.amber.length ? `<div class="notes-row"><span>Amber lifted</span><b>${lifted} / ${level.amber.length}</b></div>` : '') +
    (level.caveIn ? `<div class="notes-row"><span>Row ${level.caveIn.row + 1}</span><b>${run.struttedRows.has(level.caveIn.row) ? 'shored' : 'slumps /' + level.caveIn.every + ' · struts ' + run.strutsLeft}</b></div>` : '');
  refreshChips(lifted);
  $('hint').textContent = level.hint;
}
// Field-note chips (M4): live stocks where a system is in play,
// "?" slots where it has not arrived yet — never dead buttons.
function refreshChips(lifted) {
  const run = state.run; const level = state.level;
  const set = (id, text, live, low) => {
    const el = $(id);
    el.textContent = text;
    el.classList.toggle('chip-locked', !live);
    el.classList.toggle('chip-live', !!live);
    el.classList.toggle('chip-low', !!low);
    el.setAttribute('aria-label', text);
  };
  if (level.tools) set('chip-bits', `Strokes ${run.brushesLeft} · Bits ${run.chiselsLeft}`,
    true, run.brushesLeft <= 2 || run.chiselsLeft <= 2);
  else set('chip-bits', '? Bits', false);
  if (level.amber.length) set('chip-amber', `Amber ${lifted}/${level.amber.length} lifted`, true);
  else set('chip-amber', '? Amber', false);
  if (level.caveIn) {
    const shored = run.struttedRows.has(level.caveIn.row);
    const next = level.caveIn.every - (run.turn % level.caveIn.every);
    set('chip-struts', shored ? 'Row shored ✓'
      : `Row ${level.caveIn.row + 1} slumps in ${next} · struts ${run.strutsLeft}`,
      true, !shored && next <= 2);
  } else set('chip-struts', '? Struts', false);
}
function liveScore() {
  const run = state.run;
  return Math.max(0, revealedCount(run) * 10 + markedCount(run) * 40 +
    run.grid.filter((c) => c.state === 'extracted').length * 100 - run.cracks * 150);
}

// ---------- game flow ----------
function startDig(id) {
  const restarting = state.screen === 'playing' || state.screen === 'pause' ||
    state.screen === 'complete' || state.screen === 'gameover';
  state.level = levelById(id);
  state.run = startRun(id);
  state.tool = 'brush';
  state.cursor = { x: 0, y: 0 };
  state.stack = ['playing'];
  state.lowLightWarned = false;
  state.clearedFrac = 0;
  state.flagEnergy = 0;
  clearToast(); // no stale denial hanging over a fresh dig (M2 cosmetic)
  document.querySelector('[data-tool="strut"]').classList
    .toggle('hidden', !state.level.caveIn);
  buildDig(state.level);
  // Blocks rise into place, staggered from the near corner — restart
  // reads as a fresh site being laid out, never a hard cut.
  for (const cell of state.run.grid) {
    const v = cellViews.get(cell.x + ',' + cell.y);
    if (!v || !v.block.visible) continue;
    const restY = v.block.position.y;
    v.block.position.y = restY - 0.85;
    tween(0.45, (k) => { v.block.position.y = restY - 0.85 * (1 - easeBack(k)); },
      () => { v.block.position.y = restY; },
      Math.min(0.4, (cell.x + cell.y) * 0.03));
  }
  if (restarting) sfx.restart();
  selectTool('brush');
  showScreen('playing');
  refreshHud();
  placeRing(0, 0);
  intro(`Dig ${state.level.id} — ${state.level.name}`);
}
function selectTool(tool) {
  const changed = state.tool !== tool;
  state.tool = tool;
  document.querySelectorAll('.tool-btn').forEach((b) => {
    const sel = b.dataset.tool === tool;
    b.classList.toggle('selected', sel);
    if (sel && changed) {
      b.classList.remove('tool-pulse');
      void b.offsetWidth; // restart the pulse animation
      b.classList.add('tool-pulse');
    }
  });
  placeRing(state.cursor.x, state.cursor.y);
}

function finishDig() {
  clearToast(); // no mid-dig warning hanging over the end screen
  const run = state.run; const level = state.level;
  if (run.phase === 'won') {
    const rank = rankFor(level, run.turn, run.cracks);
    const prev = state.best[level.id];
    if (!prev || run.score > prev.score) {
      state.best[level.id] = { score: run.score, rank, turns: run.turn };
      store.set('best', state.best);
    }
    if (level.id >= state.unlocked && level.id < LEVELS.length) {
      state.unlocked = level.id + 1;
      store.set('unlocked', state.unlocked);
    }
    $('complete-title').textContent =
      level.id === LEVELS.length ? 'The quarry gives up its dead' : 'The skeleton is free';
    $('complete-rank').textContent = rank;
    $('complete-line').textContent =
      `${level.creature[0].toUpperCase() + level.creature.slice(1)}, pinned and cleared in ` +
      `${run.turn} turns (par ${level.par})` +
      (run.cracks ? `, with ${run.cracks} crack${run.cracks > 1 ? 's' : ''} in the bone.` : ', uncracked.');
    // Reconcile with the HUD's running score (M4 polish): show the
    // dig-work points the HUD tracked plus the completion bonus.
    const digPts = liveScore();
    $('complete-score').textContent =
      `${run.score} pts — dig work ${digPts} + last light ${run.score - digPts}`;
    $('btn-next').textContent = level.id < LEVELS.length ? 'Next dig site' : 'Back to camp';
    // On the last dig btn-next IS the way back; don't show it twice.
    $('btn-menu-complete').style.display = level.id < LEVELS.length ? '' : 'none';
    sfx.win(); flashScreen();
    state.flagEnergy = 1; // string flags snap in the evening breeze
    // Celebration: dust + amber sparkles ripple over the skeleton.
    let ripple = 0;
    for (const cell of run.grid) {
      if (!cell.fossil) continue;
      const { wx, wz } = cellWorld(level, cell.x, cell.y);
      const d = ripple++ * 70;
      setTimeout(() => spawnBurst(wx, 0.5, wz, 16, 1.1, 2.6), d);
      const v = cellViews.get(cell.x + ',' + cell.y);
      if (v && v.bone.visible) {
        tween(0.7, (k) => v.bone.scale.setScalar(1 + Math.sin(k * Math.PI) * 0.22),
          () => v.bone.scale.setScalar(1), d / 1000);
      }
    }
    addTrauma(0.18);
    setTimeout(() => { state.stack = ['complete']; showScreen('complete'); buildDigCards(); }, 950);
  } else if (run.phase === 'lost') {
    $('gameover-title').textContent =
      run.loseReason === 'cracks' ? 'The bone is ruined' : 'The light is gone';
    $('gameover-line').textContent = run.loseReason === 'cracks'
      ? 'Two cracks run through the skeleton. The museum will not take it now — dig it fresh, and let the numbers speak first.'
      : 'Dusk closes over the quarry with earth still standing. Dig it fresh — brush less, deduce more.';
    $('gameover-score').textContent = liveScore() + ' pts';
    sfx.lose(); addTrauma(0.45);
    applyLight(1); // dusk takes the site, whatever the clock said
    setTimeout(() => { state.stack = ['gameover']; showScreen('gameover'); }, 950);
  }
}

// One public input through the sim, with juice per event.
function doAct(tool, x, y) {
  if (state.screen !== 'playing' || !state.run) return { ok: false, reason: 'not playing' };
  ensureAudio();
  const scoreBefore = liveScore();
  const res = simAct(state.run, tool, x, y);
  if (!res.ok) {
    // Denied bundle (M3): named reason + red ring flash + block wobble
    // + dull thunk — a refusal you can see, never silence (Tide lesson).
    toast(res.reason);
    sfx.denied();
    addTrauma(0.08);
    state.ringFlash = 0.45;
    placeRing(x, y); // flash at the refused cell; cursor stays put
    const v = cellViews.get(x + ',' + y);
    if (v && v.block.visible) {
      tween(0.3, (k) => { v.block.rotation.z = Math.sin(k * Math.PI * 4) * 0.045 * (1 - k); },
        () => { v.block.rotation.z = 0; });
    }
    const { wx, wz } = cellWorld(state.level, x, y);
    const pt = projectToScreen(wx, 1.0, wz);
    pop(pt.x, pt.y, 'refused', 'pop-denied');
    return res;
  }
  const level = state.level;
  let brushed = 0; let opened = 0;
  for (const ev of res.events) {
    if (ev.type === 'cavein') {
      for (let rx = 0; rx < level.w; rx++) {
        const p = cellWorld(level, rx, ev.row);
        spawnBurst(p.wx, 0.4, p.wz, 12, 1.4, 2.0);
      }
      const p = projectToScreen(0, 1.2, cellWorld(level, 0, ev.row).wz);
      pop(p.x, p.y, 'SLUMP!');
      toast(`The row slumps! Earth slides back over it (${ev.buried} buried) — strut it, or finish it between slumps.`);
      continue;
    }
    if (ev.x === undefined) continue;
    const { wx, wz } = cellWorld(level, ev.x, ev.y);
    if (ev.type === 'brush') { brushed++; spawnBurst(wx, 0.45, wz, 5, 0.7, 1.1); }
    if (ev.type === 'chisel-empty') { opened++; spawnBurst(wx, 0.3, wz, 9, 1.3, 1.9); }
    if (ev.type === 'crack') {
      spawnBurst(wx, 0.4, wz, 30, 1.9, 2.6);
      const p = projectToScreen(wx, 1.1, wz);
      pop(p.x, p.y, 'CRACK!');
      document.body.classList.remove('crack-pulse');
      void document.body.offsetWidth;
      document.body.classList.add('crack-pulse');
      toast(ev.amber
        ? 'Amber, unbrushed — it cracks! Brush amber first, then chisel.'
        : `Bone! That chisel cracked the skeleton (${ev.cracks} of 2). Pin it and move on.`);
    }
    if (ev.type === 'extract') {
      spawnBurst(wx, 0.6, wz, 22, 1.0, 2.4);
      const p = projectToScreen(wx, 1.1, wz);
      pop(p.x, p.y, 'AMBER!');
      toast('Amber lifted clean — the inclusion is whole (+100).');
    }
    if (ev.type === 'mark' || ev.type === 'unmark') {
      spawnBurst(wx, 0.7, wz, 4, 0.5, 1.0);
      const pt = projectToScreen(wx, 1.35, wz);
      pop(pt.x, pt.y, ev.type === 'mark'
        ? `pinned ${pinsPlaced(state.run)}/${state.run.fossilTotal}` : 'pin lifted',
        'pop-pin');
    }
    if (ev.type === 'strut') {
      for (let rx = 0; rx < level.w; rx++) {
        const p = cellWorld(level, rx, ev.row);
        spawnBurst(p.wx, 0.55, p.wz, 6, 0.8, 1.4);
      }
      const p = projectToScreen(0, 1.2, wz);
      pop(p.x, p.y, 'shored!', 'pop-pin');
      toast('Timbers up — that row will hold now.');
    }
  }
  if (tool === 'brush') sfx.brush();
  else if (tool === 'chisel') {
    if (res.events.some((e) => e.type === 'crack')) { sfx.crack(); addTrauma(0.5); flashScreen(); }
    else if (res.events.some((e) => e.type === 'extract')) sfx.extract();
    else { sfx.chisel(); addTrauma(0.16); }
  } else if (tool === 'mark') {
    if (res.events.some((e) => e.type === 'mark')) sfx.pin(); else sfx.unpin();
  } else if (tool === 'strut') { sfx.strut(); addTrauma(0.14); }
  if (res.events.some((e) => e.type === 'cavein')) { sfx.cavein(); addTrauma(0.42); flashScreen(); }
  // Cascade ticks rise with the ripple; the worked block answers with
  // its own clue / score pop so every tap reads in under a second.
  const cascadeN = Math.max(brushed, opened);
  for (let i = 1; i < Math.min(cascadeN, 9); i++) {
    setTimeout(() => sfx.cascade(i), i * 55);
  }
  {
    const { wx, wz } = cellWorld(level, x, y);
    const pt = projectToScreen(wx, 1.05, wz);
    if (brushed > 1) pop(pt.x, pt.y, 'barren!');
    else if (opened > 1) pop(pt.x, pt.y, `+${opened} opened`);
    else if (tool === 'brush') {
      const c = cellAt(state.run, x, y);
      if (c && c.state === 'brushed') pop(pt.x, pt.y, String(c.clue), 'pop-clue');
    }
    const gained = liveScore() - scoreBefore;
    if (gained > 0 && tool !== 'mark') pop(pt.x, pt.y + 30, `+${gained}`, 'pop-score');
  }
  state.cursor = { x, y };
  placeRing(x, y);
  syncDig(false, { x, y });
  refreshHud();
  if (state.run.phase !== 'playing') finishDig();
  return res;
}

// ---------- input: discrete taps only ----------
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
function pickCell(ev) {
  pointer.x = (ev.clientX / window.innerWidth) * 2 - 1;
  pointer.y = -(ev.clientY / window.innerHeight) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  // Raycast blocks AND visible pins: a tall pin pole/flag visually overlaps
  // the cells behind it, so it must answer for its own cell — otherwise
  // the click falls through to the pit-plane fallback and acts on the
  // cell behind the pin (live M1 playtest: a chisel meant for a clue cell
  // cracked the pinned bone behind it).
  const targets = [];
  for (const v of cellViews.values()) {
    if (v.block.visible) targets.push(v.block);
    if (v.pin.visible) v.pin.traverse((o) => { if (o.isMesh) targets.push(o); });
    if (v.fleck && v.fleck.visible) v.fleck.traverse((o) => { if (o.isMesh) targets.push(o); });
  }
  const hits = raycaster.intersectObjects(targets, false);
  if (hits.length) return hits[0].object.userData.cell;
  // Fall back to the pit floor plane so open pits still answer (named denial).
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0.35);
  const pt = new THREE.Vector3();
  if (raycaster.ray.intersectPlane(plane, pt)) {
    const level = state.level;
    const x = Math.round(pt.x / CELL + (level.w - 1) / 2);
    const y = Math.round(pt.z / CELL + (level.h - 1) / 2);
    if (x >= 0 && y >= 0 && x < level.w && y < level.h) return { x, y };
  }
  return null;
}
renderer.domElement.addEventListener('pointermove', (ev) => {
  if (state.screen !== 'playing') return;
  const cell = pickCell(ev);
  state.hover = cell;
  if (cell) placeRing(cell.x, cell.y);
});
renderer.domElement.addEventListener('pointerdown', (ev) => {
  ensureAudio();
  if (state.screen !== 'playing') return;
  const cell = pickCell(ev);
  if (cell) doAct(state.tool, cell.x, cell.y);
});
renderer.domElement.addEventListener('contextmenu', (ev) => {
  ev.preventDefault();
  if (state.screen !== 'playing') return;
  const cell = pickCell(ev);
  if (cell) doAct('mark', cell.x, cell.y); // right-click pins
});

document.querySelectorAll('.tool-btn').forEach((btn) => {
  btn.addEventListener('click', () => { ensureAudio(); sfx.tick(); selectTool(btn.dataset.tool); });
  btn.addEventListener('mouseenter', () => sfx.tick());
});
function chipNote(id) {
  const level = state.level; const run = state.run;
  if (id === 'chip-bits') return level.tools
    ? `Tool roll: ${run.brushesLeft} brush strokes and ${run.chiselsLeft} chisel bits left. Probing everything starves the clearing.`
    : 'Chisel bits and brush wear — the counted tool roll arrives at Dig 5.';
  if (id === 'chip-amber') return level.amber.length
    ? 'Amber inclusions glint in the earth and will not take a pin: brush one, then chisel lifts it clean. Unbrushed, it cracks.'
    : 'Amber inclusions: brush first, then chisel lifts them clean. They glint from Dig 4.';
  return level.caveIn
    ? `Row ${level.caveIn.row + 1} is cracked and slumps every ${level.caveIn.every} turns unless strutted (tool 4). Earth slides back over clues, pits and pins.`
    : 'Support struts against cave-ins — the first cracked row waits at Dig 6.';
}
for (const id of ['chip-bits', 'chip-amber', 'chip-struts']) {
  $(id).addEventListener('click', () => { ensureAudio(); sfx.tick(); toast(chipNote(id)); });
}

function setMuted(m) {
  state.muted = m;
  store.set('muted', m);
  if (masterGain) masterGain.gain.value = m ? 0 : 0.5;
  $('btn-mute').textContent = 'Sound: ' + (m ? 'off' : 'on');
  $('btn-mute-hud').textContent = m ? '✕' : '♪';
}
$('btn-play').addEventListener('click', () => {
  ensureAudio(); sfx.press();
  startDig(Math.min(state.unlocked, LEVELS.length));
});
$('btn-how').addEventListener('click', () => { ensureAudio(); sfx.press(); pushScreen('how'); });
$('btn-settings').addEventListener('click', () => { ensureAudio(); sfx.press(); pushScreen('settings'); });
$('btn-mute').addEventListener('click', () => { ensureAudio(); setMuted(!state.muted); });
$('btn-mute-hud').addEventListener('click', () => { ensureAudio(); setMuted(!state.muted); });
$('btn-how-back').addEventListener('click', () => { sfx.press(); popScreen(); });
$('btn-settings-back').addEventListener('click', () => { sfx.press(); popScreen(); });
$('btn-pause').addEventListener('click', () => { sfx.press(); pushScreen('pause'); });
$('btn-resume').addEventListener('click', () => { sfx.press(); state.stack = ['playing']; showScreen('playing'); placeRing(state.cursor.x, state.cursor.y); });
$('btn-restart-pause').addEventListener('click', () => { sfx.press(); startDig(state.level.id); });
$('btn-quit-pause').addEventListener('click', () => { sfx.press(); toMenu(); });
$('btn-next').addEventListener('click', () => {
  sfx.press();
  if (state.level.id < LEVELS.length) startDig(state.level.id + 1); else toMenu();
});
$('btn-replay').addEventListener('click', () => { sfx.press(); startDig(state.level.id); });
$('btn-menu-complete').addEventListener('click', () => { sfx.press(); toMenu(); });
$('btn-retry').addEventListener('click', () => { sfx.press(); startDig(state.level.id); });
$('btn-menu-gameover').addEventListener('click', () => { sfx.press(); toMenu(); });
function toMenu() {
  state.stack = ['menu'];
  state.clearedFrac = 0;
  clearToast();
  applyLight(0);
  // Menu backdrop: a fresh dig 1 under the panels, slowly orbiting.
  state.level = LEVELS[0];
  state.run = startRun(1);
  buildDig(state.level);
  buildDigCards();
  showScreen('menu');
}

const SETTING_IDS = { shake: 'set-shake', flash: 'set-flash', music: 'set-music', text: 'set-text', contrast: 'set-contrast' };
function applySettings() {
  for (const [key, id] of Object.entries(SETTING_IDS)) $(id).checked = !!state.settings[key];
  document.body.classList.toggle('large-text', !!state.settings.text);
  document.body.classList.toggle('contrast', !!state.settings.contrast);
  store.set('settings', state.settings);
}
for (const [key, id] of Object.entries(SETTING_IDS)) {
  $(id).addEventListener('change', () => {
    state.settings[key] = $(id).checked;
    applySettings(); sfx.tick();
  });
}

window.addEventListener('keydown', (ev) => {
  ensureAudio();
  const k = ev.key.toLowerCase();
  if (state.screen === 'playing') {
    const level = state.level;
    const move = (dx, dy) => {
      state.cursor.x = Math.max(0, Math.min(level.w - 1, state.cursor.x + dx));
      state.cursor.y = Math.max(0, Math.min(level.h - 1, state.cursor.y + dy));
      placeRing(state.cursor.x, state.cursor.y);
      sfx.tick();
    };
    if (k === 'arrowup' || k === 'w') { ev.preventDefault(); move(0, -1); }
    else if (k === 'arrowdown' || k === 's') { ev.preventDefault(); move(0, 1); }
    else if (k === 'arrowleft' || k === 'a') { ev.preventDefault(); move(-1, 0); }
    else if (k === 'arrowright' || k === 'd') { ev.preventDefault(); move(1, 0); }
    else if (k === '1' || k === 'b') selectTool('brush');
    else if (k === '2' || k === 'c') selectTool('chisel');
    else if (k === '3' || k === 'f') selectTool('mark');
    else if ((k === '4' || k === 't') && level.caveIn) selectTool('strut');
    else if (k === 'enter' || k === ' ') { ev.preventDefault(); doAct(state.tool, state.cursor.x, state.cursor.y); }
    else if (k === 'r') startDig(state.level.id);
    else if (k === 'escape') pushScreen('pause');
  } else if (k === 'escape') {
    if (state.screen === 'pause') { state.stack = ['playing']; showScreen('playing'); }
    else if (state.stack.length > 1) popScreen();
  } else if ((k === 'enter' || k === ' ') && state.screen === 'menu' &&
             document.activeElement === document.body) {
    ev.preventDefault();
    startDig(Math.min(state.unlocked, LEVELS.length));
  }
});

function onResize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
}
window.addEventListener('resize', onResize);
renderer.domElement.addEventListener('webglcontextlost', (ev) => ev.preventDefault());

// ---------- camera + main loop ----------
let elapsed = 0;
function frameCamera(dt) {
  const level = state.level;
  const W = level.w * CELL; const H = level.h * CELL;
  const portrait = window.innerWidth < window.innerHeight;
  const dist = Math.max(W, H) * (portrait ? 2.55 : 1.28) + 3.2;
  let tx; let ty; let tz;
  if (state.screen === 'menu' || state.screen === 'how' || state.screen === 'settings') {
    const a = Math.sin(elapsed * 0.07) * 0.55;
    tx = Math.sin(a) * dist * 0.95;
    ty = dist * 0.47;
    tz = Math.cos(a) * dist * 0.95;
  } else {
    // Lower than M4: mesas + dawn sky enter the top of frame instead
    // of flat sand to the horizon (M5 layered-background fix).
    tx = 0; ty = dist * 0.6; tz = dist * 1.0;
  }
  const k = 1 - Math.pow(0.0015, dt); // smooth follow
  camera.position.x += (tx - camera.position.x) * k;
  camera.position.y += (ty - camera.position.y) * k;
  camera.position.z += (tz - camera.position.z) * k;
  // Trauma shake, decaying in real time.
  state.trauma = Math.max(0, state.trauma - dt * 1.6);
  const sh = state.trauma * state.trauma * 0.35;
  camera.position.x += (Math.random() - 0.5) * sh;
  camera.position.y += (Math.random() - 0.5) * sh;
  camera.lookAt(0, -0.2, -1.1);
}
let lastT = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  const dtRaw = (now - lastT) / 1000;
  const dt = Math.min(0.05, dtRaw);
  lastT = now;
  elapsed += dt;
  // Tweens/bursts run on real time (capped) so feedback completes in
  // its stated duration even when frame rate dips (M5).
  updateTweens(Math.min(0.25, dtRaw));
  updateBursts(Math.min(0.25, dtRaw));
  // Ambient life: flags flutter, scrub sways, dust drifts, ring pulses.
  state.flagEnergy = Math.max(0, state.flagEnergy - dt * 0.25);
  const flagAmp = 0.2 + state.clearedFrac * 0.22 + state.flagEnergy * 0.55;
  for (const f of flagMeshes) {
    f.rotation.x = Math.sin(elapsed * (2.4 + state.flagEnergy * 3) + f.userData.phase) * flagAmp;
  }
  if (state.ringFlash > 0) {
    state.ringFlash -= dt;
    if (state.ringFlash <= 0) placeRing(state.cursor.x, state.cursor.y);
  }
  for (let i = 0; i < scrubMeshes.length; i += 3) {
    scrubMeshes[i].rotation.z = Math.sin(elapsed * 1.3 + i) * 0.045;
  }
  const dp = dustGeo.attributes.position.array;
  for (let i = 0; i < DUST_N; i++) {
    dp[i * 3] += dt * (0.4 + state.clearedFrac * 0.5);
    dp[i * 3 + 1] += Math.sin(elapsed + i) * dt * 0.08;
    if (dp[i * 3] > 18) dp[i * 3] = -18;
  }
  dustGeo.attributes.position.needsUpdate = true;
  dust.material.opacity = 0.4 + state.clearedFrac * 0.35;
  for (let i = 0; i < fleckMeshes.length; i++) {
    const f = fleckMeshes[i];
    if (f.visible) f.rotation.y = Math.sin(elapsed * 1.8 + i * 2.1) * 0.18;
  }
  if (ring.visible) {
    const s = 1 + Math.sin(elapsed * 5) * 0.045;
    ring.scale.set(s, 1, s);
    ringMat.opacity = 0.75 + Math.sin(elapsed * 5) * 0.2;
  }
  frameCamera(dt);
  renderer.render(scene, camera);
}

// ---------- init + test hooks ----------
applySettings();
setMuted(state.muted);
buildDigCards();
state.level = LEVELS[0];
state.run = startRun(1);
buildDig(state.level);
camera.position.set(0, 11, 13);
const deepLink = parseInt(params.get('dig') || '', 10);
if (deepLink >= 1 && deepLink <= LEVELS.length) {
  state.unlocked = Math.max(state.unlocked, deepLink);
  startDig(deepLink);
} else {
  showScreen('menu');
}
requestAnimationFrame(loop);

window.__amberdig = {
  version: VERSION,
  info() {
    const run = state.run;
    return {
      version: VERSION, screen: state.screen, levelId: state.level.id,
      tool: state.tool, unlocked: state.unlocked,
      turn: run ? run.turn : 0, phase: run ? run.phase : null,
      cracks: run ? run.cracks : 0, score: run ? run.score : 0,
      pins: run ? pinsPlaced(run) : 0,
      revealed: run ? revealedCount(run) : 0,
      budget: state.level.budget, par: state.level.par,
      cursor: { ...state.cursor },
      lightLeft: Math.max(0, state.level.budget - (run ? run.turn : 0)),
      clearedFrac: state.clearedFrac, lightFrac,
      brushesLeft: run ? run.brushesLeft : null,
      chiselsLeft: run ? run.chiselsLeft : null,
      strutsLeft: run ? run.strutsLeft : 0,
      strutted: !!(run && state.level.caveIn && run.struttedRows.has(state.level.caveIn.row)),
      amberTotal: state.level.amber.length,
      amberLifted: run ? run.grid.filter((c) => c.state === 'extracted').length : 0,
      caveIn: state.level.caveIn,
      chipBits: $('chip-bits').textContent,
      chipAmber: $('chip-amber').textContent,
      chipStruts: $('chip-struts').textContent,
      strutBtnVisible: !document.querySelector('[data-tool="strut"]').classList.contains('hidden'),
      musicIntensity: musicIntensity(), ringY: ring.position.y,
      toastShown: $('toast').classList.contains('show'),
    };
  },
  start(id) { startDig(id); return this.info(); },
  setTool(tool) { selectTool(tool); return state.tool; },
  act(tool, x, y) { const r = doAct(tool, x, y); return { ok: r.ok, reason: r.reason || null, ...this.info() }; },
  cellState(x, y) {
    const c = state.run ? cellAt(state.run, x, y) : null;
    return c ? { state: c.state, marked: c.marked, amber: c.amber, clue: (c.state === 'brushed' || c.state === 'revealed') ? c.clue : null } : null;
  },
  // Test hook: project a world point to screen pixels (pin-click regression).
  project(wx, wy, wz) { return projectToScreen(wx, wy, wz); },
};
