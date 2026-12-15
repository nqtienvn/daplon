// Giai đoạn 1: dựng cảnh xưởng dập lon. Đơn vị: mét.
import * as THREE from 'three';
import { buildFlag, pole } from './flag.js';
import { buildTruck, feedCan, leadTime } from './truck.js';
import { buildYard } from './yard.js';
import { machines, inventory, settleRound, equip, personalize, prices, runCommand } from './garage.js';
import { createPress, GLINT_LAYER } from './presses.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import Stats from 'three/addons/libs/stats.module.js';
import RAPIER from '@dimforge/rapier3d-compat';
import { models, shapeCan } from './cans.js';
import { Round, FEVER_GOAL, FEVER_SECONDS } from './scoring.js';
import { CAN_HEIGHT, BODY_BOTTOM, BODY_TOP, MIN_HEIGHT, HALF_PRESS, silhouette, contactPatch, deform, sideContact, deformSide, SIDE_STOP, SIDE_GAP, crushForHeight, canTop } from './crush.js';
import { sfx, Particles, sound, saveSound, resetSound } from './fx.js';
import GUI from 'three/addons/libs/lil-gui.module.min.js';

await RAPIER.init();

const BELT_Y = 0.8;          // mặt băng chuyền
const BELT_LEN = 1.6;
const BELT_W = 0.19;
let round = new Round();
const QUALITY = {
  'Siêu nhẹ': { pr:.7, shadow:0, particles:.16, bin:6 },
  'Thấp': { pr:1, shadow:512, particles:.4, bin:14 },
  'Vừa': { pr:1.5, shadow:2048, particles:1, bin:32, bloom:true },
  'Cao': { pr:2, shadow:4096, particles:1, bin:45, bloom:true, ao:true },
};
const QUALITY_NAMES = Object.keys(QUALITY);
const weak = navigator.deviceMemory <= 4 || navigator.hardwareConcurrency <= 4;
const suggested = weak ? 'Siêu nhẹ' : matchMedia('(pointer: coarse)').matches ? 'Thấp' : 'Vừa';
const savedQuality = localStorage.getItem('dapLon.quality');
const gfx = {
  choice: QUALITY_NAMES.includes(savedQuality) ? savedQuality : 'Tự động',
  quality: QUALITY_NAMES.includes(savedQuality) ? savedQuality : suggested,
  fps:false,
};
const lite = () => gfx.quality === 'Siêu nhẹ';

// ---------- Renderer, camera ----------
// ponytail: WebGLRenderer (GPU) thay vì WebGPURenderer: chạy mọi trình duyệt, đủ cho PBR + hậu kỳ; đổi khi cần compute shader.
const renderer = new THREE.WebGLRenderer({ antialias: !lite(), powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, QUALITY[gfx.quality].pr));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(35, innerWidth / innerHeight, 0.01, 50);
camera.layers.enable(GLINT_LAYER);
camera.position.set(.43, 1.11, 1.25);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(.025, .956, 0);
controls.saveState();
controls.enableDamping = true;
controls.maxPolarAngle = Math.PI * 0.49;
controls.minDistance = 0.25;
controls.maxDistance = 3;

const stats = new Stats();
Object.assign(stats.dom.style, { display: 'none', top: 'auto', bottom: '8px' }); // bật trong Cài đặt › Đồ họa › Hiện FPS
document.body.appendChild(stats.dom);

// ---------- Tải asset ----------
const manager = new THREE.LoadingManager(() => {
  const el = document.getElementById('loading');
  if (!el) return;
  el.style.opacity = 0;
  setTimeout(() => el.remove(), 400);
});
const gltf = new GLTFLoader(manager);
const scenery = new THREE.Group();
const simple = new THREE.Group();
const simpleFloor = new THREE.Mesh(new THREE.PlaneGeometry(30,30),new THREE.MeshLambertMaterial({color:0x51565b}));
simpleFloor.rotation.x = -Math.PI/2;
simple.add(simpleFloor, new THREE.HemisphereLight(0xffffff,0x9cabb9,.8));
// Dải sáng nhỏ tạo phản chiếu cho thép khi không tải HDRI của sân.
const studio = document.createElement('canvas');
studio.width = 128;
studio.height = 64;
const studioCtx = studio.getContext('2d');
const sky = studioCtx.createLinearGradient(0,0,0,64);
for (const [t,color] of [[0,'#bed2dc'],[.4,'#ffffff'],[.48,'#465363'],[.55,'#9f9f95'],[1,'#33353d']]) {
  sky.addColorStop(t,color);
}
studioCtx.fillStyle = sky;
studioCtx.fillRect(0,0,128,64);
studioCtx.fillStyle = '#ffffff';
for (const x of [14,50,108]) studioCtx.fillRect(x,14,7,31);
const reflection = new THREE.CanvasTexture(studio);
reflection.mapping = THREE.EquirectangularReflectionMapping;
reflection.colorSpace = THREE.SRGBColorSpace;
scene.add(scenery,simple);
let yardLoaded = false, environment, waveFlag;
let savedView = null;
function showYard() {
  const minimal = lite() && !savedView;
  scenery.visible = !minimal;
  simple.visible = minimal;
  scene.environment = minimal ? reflection : environment ?? reflection;
  scene.background = minimal || !environment ? new THREE.Color(0x94a9b7) : environment;
  scene.fog = minimal ? new THREE.Fog(0x94a9b7,7,14) : scenery.fog;
  scene.backgroundIntensity = .75;
  scene.backgroundBlurriness = .035;
}

const shadowAll = (obj) => obj.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } });

// ---------- Vật liệu ----------
const steel = new THREE.MeshStandardMaterial({ color: 0x9aa0a6, metalness: 1, roughness: 0.32 });
const darkSteel = new THREE.MeshStandardMaterial({ color: 0x2b2e33, metalness: 0.8, roughness: 0.45 });
const paintYellow = new THREE.MeshStandardMaterial({ color: 0xe0a815, metalness: 0.1, roughness: 0.45 });
const plate = new THREE.MeshStandardMaterial({ color: 0x777777, metalness: 1, roughness: 0.4 }); // thay bằng metal_plate khi tải xong

function loadYard() {
  yardLoaded = true;
  new RGBELoader(manager).load('assets/yard/courtyard.hdr', (tex) => {
    tex.mapping = THREE.EquirectangularReflectionMapping;
    environment = tex;
    showYard();
  });
  gltf.load('assets/metal_plate/metal_plate_1k.gltf', (g) => {
    g.scene.traverse((o) => {
      if (!o.isMesh) return;
      const m = o.material;
      for (const k of ['map', 'normalMap', 'roughnessMap']) {
        if (!m[k]) continue;
        m[k].wrapS = m[k].wrapT = THREE.RepeatWrapping;
        plate[k] = m[k];
      }
      plate.color.set(0xffffff);
      plate.metalness = 0.9;
      plate.needsUpdate = true;
    });
  });

// ---------- Sàn ----------
  buildYard(scenery, gltf, manager);
  waveFlag = buildFlag(scenery);
  loadDecorations();
}

// ---------- Băng chuyền ----------
const conveyor = new THREE.Group();
scene.add(conveyor);

function beltTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 64;
  const x = c.getContext('2d');
  x.fillStyle = '#1b1b1c'; x.fillRect(0, 0, 256, 64);
  for (let i = 0; i < 256; i += 16) { x.fillStyle = '#2a2a2c'; x.fillRect(i, 0, 5, 64); }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(10, 1);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const beltTex = beltTexture();
const belt = new THREE.Mesh(new THREE.BoxGeometry(BELT_LEN, 0.012, BELT_W),
  new THREE.MeshStandardMaterial({ map: beltTex, roughness: 0.92, metalness: 0 }));
belt.position.y = BELT_Y - 0.006;
conveyor.add(belt);

const frameGeo = new THREE.BoxGeometry(BELT_LEN + 0.04, 0.05, 0.015);
for (const z of [-1, 1]) {
  const rail = new THREE.Mesh(frameGeo, paintYellow);
  rail.position.set(0, BELT_Y - 0.02, z * (BELT_W / 2 + 0.01));
  conveyor.add(rail);
}
const rollers = [];
for (const x of [-1, 1]) {
  const r = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, BELT_W + 0.005, 32), steel);
  r.rotation.x = Math.PI / 2;
  r.position.set(x * BELT_LEN / 2, BELT_Y - 0.02, 0);
  conveyor.add(r);
  rollers.push(r);
}
const legGeo = new THREE.BoxGeometry(0.04, BELT_Y - 0.04, 0.04);
for (const x of [-0.7, 0.7]) for (const z of [-1, 1]) {
  const leg = new THREE.Mesh(legGeo, darkSteel);
  leg.position.set(x, (BELT_Y - 0.04) / 2, z * (BELT_W / 2 + 0.01));
  conveyor.add(leg);
}
shadowAll(conveyor);
const entry = -BELT_LEN / 2 + .05;
buildTruck(scene,entry,BELT_Y);

// ---------- Máy dập (dựng bằng code để giai đoạn 2 cho búa chuyển động) ----------
const {press,ram,head,select:stylePress,shimmer} = createPress(BELT_Y);
scene.add(press);
let horizontal = false;
let view = 0;

function canProfile() {
  const p = [
    [0, 0.010], [0.012, 0.009], [0.020, 0.006], [0.024, 0.002], [0.026, 0], [0.028, 0.001],
    [0.031, 0.005], [0.033, 0.011],
  ];
  const bodyStart = p.length;
  for (let y = 0.014; y <= 0.1001; y += 0.004) p.push([0.033, y]);
  const bodyEnd = p.length - 1;
  p.push([0.0322, 0.104], [0.030, 0.108], [0.0278, 0.1115], [0.0272, 0.1135],
    [0.0284, 0.1145], [0.0286, 0.1152], [0.0278, 0.1158], [0.0262, 0.1150],
    [0.0255, 0.1100]);
  // Chia nhỏ nắp để đường gấp không kéo cả tam giác dài từ vành vào tâm.
  for (let j = 12; j >= 0; j--) p.push([j * .002, .1095]);
  return { pts: p.map(([r, y]) => new THREE.Vector2(r, y)), bodyStart, bodyEnd };
}

function canTextures(vStart, vEnd, type) {
  const W = lite() ? 256 : 512, H = W;
  const color = document.createElement('canvas');
  const metal = document.createElement('canvas');
  color.width = metal.width = W; color.height = metal.height = H;
  const c = color.getContext('2d');
  const m = metal.getContext('2d');
  // Canvas: y=0 ở trên; texture flipY nên v=0 (đáy lon) ở dưới cùng canvas.
  const top = H * (1 - vEnd), bottom = H * (1 - vStart), h = bottom - top;

  c.fillStyle = '#c9ccd0'; c.fillRect(0, 0, W, H); // nhôm trần
  m.fillStyle = '#fff'; m.fillRect(0, 0, W, H);    // metalness 1

  // Nhãn tự thiết kế: thương hiệu "BẸP!" (không dùng nhãn hiệu thật)
  const g = c.createLinearGradient(0, top, 0, bottom);
  g.addColorStop(0, type.paint); g.addColorStop(1, '#13142a');
  c.fillStyle = g; c.fillRect(0, top, W, h);
  c.fillStyle = type.accent;
  c.beginPath();
  c.moveTo(0, top + h * 0.62);
  for (let x = 0; x <= W; x += 8) c.lineTo(x, top + h * (0.62 + 0.06 * Math.sin(x / W * Math.PI * 4)));
  c.lineTo(W, top + h * 0.78);
  for (let x = W; x >= 0; x -= 8) c.lineTo(x, top + h * (0.78 + 0.05 * Math.sin(x / W * Math.PI * 4 + 1)));
  c.fill();
  c.fillStyle = '#ffffff';
  c.textAlign = 'center'; c.textBaseline = 'middle';
  for (const cx of [W * 0.25, W * 0.75]) {
    c.font = `900 ${h * 0.26}px system-ui, sans-serif`;
    c.fillText(type.filling === 'random' ? '?' : 'BẸP!', cx, top + h * 0.33);
    c.font = `600 ${h * 0.07}px system-ui, sans-serif`;
    c.fillText(type.name.toUpperCase(), cx, top + h * 0.5);
  }
  c.fillStyle = '#c9ccd0'; // hai viền nhôm trần mép nhãn
  c.fillRect(0, top, W, h * 0.03); c.fillRect(0, bottom - h * 0.03, W, h * 0.03);

  // Mực in là sơn, không phải kim loại: metalness thấp hơn ở vùng nhãn
  m.fillStyle = '#4d4d4d'; m.fillRect(0, top + h * 0.03, W, h * 0.94);

  const map = new THREE.CanvasTexture(color);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const metalnessMap = new THREE.CanvasTexture(metal);
  return { map, metalnessMap };
}

const { pts, bodyStart, bodyEnd } = canProfile();
const canGeo = new THREE.LatheGeometry(pts, 96);
const lightCanGeo = new THREE.LatheGeometry(pts, 40);
const molds = new Map();
function mold(type) {
  const template = lite() ? lightCanGeo : canGeo;
  const key = type.name + template.parameters.segments;
  if (!molds.has(key)) {
    const geometry = template.clone();
    const src = geometry.attributes.position.array;
    const radius = shapeCan(src, type, CAN_HEIGHT, BODY_BOTTOM, BODY_TOP);
    geometry.computeVertexNormals();
    const material = new THREE.MeshPhysicalMaterial({
      ...canTextures(bodyStart / (pts.length - 1), bodyEnd / (pts.length - 1), type),
      metalness: 1, roughness: .22, clearcoat: 1, clearcoatRoughness: .06,
    });
    const outline = silhouette(src, pts.length, geometry.parameters.segments);
    molds.set(key, { geometry, material, src, radius, outline });
  }
  return molds.get(key);
}

let seedCounter = 1;
const selection = { name: 'Ngẫu nhiên' };
const bag = [];
function makeCan() {
  let type = models.find(m => m.name === selection.name);
  if (!type) {
    if (!bag.length) bag.push(...models);
    type = bag.splice(Math.floor(Math.random() * bag.length), 1)[0];
  }
  const template = mold(type);
  const { geometry, material, radius } = template;
  const can = new THREE.Mesh(geometry.clone(), material);
  can.template = template;
  can.castShadow = can.receiveShadow = true;
  can.userData = { crush: 0, seed: seedCounter++, type, radius };
  return can;
}
function setCrush(can, c, contact) {
  can.userData.crush = Math.max(can.userData.crush, c);
  const pos = can.geometry.attributes.position;
  const { type, seed } = can.userData;
  if (horizontal) deformSide(can.template.src,pos.array,c,seed,type,contact,can.position.z);
  else deform(can.template.src, pos.array, c, seed, type, contact);
  pos.needsUpdate = true;
  can.geometry.computeVertexNormals();
  can.geometry.computeBoundingSphere();
}

// ---------- Lon chạy trên băng chuyền ----------
const cans = [];
let nextSpawn = .25;
function positionCan(can) {
  const {beltX,lane,yaw} = can.userData;
  can.position.x = beltX;
  feedCan(can,(beltX-entry)/round.speed,entry,BELT_Y,lane,yaw);
}
function spawnCan(x) {
  const can = makeCan();
  Object.assign(can.userData,{beltX:x,lane:(Math.random()-.5)*.02,yaw:Math.random()*Math.PI*2});
  positionCan(can);
  scene.add(can);
  cans.push(can);
}
function updateCans(dt) {
  if (!dt) return;
  for (const can of cans) {
    can.userData.beltX += round.speed*dt;
    positionCan(can);
  }
  while (cans.length && cans[0].position.x > BELT_LEN / 2 - .04) toPhysics(cans.shift());
  const last = cans[cans.length - 1];
  // Đặt lon kế tiếp trên xe sớm để giữ nguyên khoảng cách khi chạm băng.
  const nextX = last ? last.userData.beltX-nextSpawn : entry;
  if (nextX >= entry-round.speed*leadTime) {
    spawnCan(nextX);
    nextSpawn = .16+Math.random()*.22;
  }
}
// Sinh từ trước ra sau: cans[0] luôn là lon gần cuối băng nhất (updateCans dựa vào thứ tự này)
function seedBelt() {
  nextSpawn = .25;
  for (const x of [-.2, -.45, -.7]) spawnCan(x);
}
seedBelt();

// ---------- Vật lý (Rapier) + thùng hứng lon ở cuối băng ----------
const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
const staticCollider = (desc) => world.createCollider(desc.setFriction(0.6));
staticCollider(RAPIER.ColliderDesc.cuboid(4, 0.05, 4).setTranslation(0, -0.05, 0)); // sàn
// Mặt băng không ma sát: lon trượt tiếp với vận tốc băng chuyền rồi lật qua mép
world.createCollider(RAPIER.ColliderDesc.cuboid(BELT_LEN / 2, 0.006, BELT_W / 2)
  .setTranslation(0, BELT_Y - 0.006, 0).setFriction(0)
  .setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min)); // mặc định lấy trung bình với lon ⇒ lon bị hãm, kẹt ở mép
// ponytail: không có collider con lăn: nó nhô cao hơn mặt băng 2 mm và đẩy lon lùi lại; mép hộp băng đủ để lon lật qua.

const BIN = { x: BELT_LEN / 2 + 0.16, z: 0, w: 0.44, d: 0.36, y0: 0.08, h: 0.42, t: 0.012, front: 0.18 };
const bin = new THREE.Group();
scene.add(bin);
// Mỗi tấm thùng vừa là mesh vừa là collider. hVisual < h: vách trước thấp để nhìn thấy lon trong thùng.
function binPanel(w, h, d, x, y, z, hVisual = h) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, hVisual, d), plate);
  m.position.set(x, y - (h - hVisual) / 2, z);
  bin.add(m);
  staticCollider(RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2).setTranslation(x, y, z));
}
{
  const { x, z, w, d, y0, h, t, front } = BIN;
  binPanel(w + 2 * t, t, d + 2 * t, x, y0 - t / 2, z);                         // đáy
  binPanel(t, h, d + 2 * t, x - w / 2 - t / 2, y0 + h / 2, z);                  // vách trái
  binPanel(t, h, d + 2 * t, x + w / 2 + t / 2, y0 + h / 2, z);                  // vách phải
  binPanel(w, h, t, x, y0 + h / 2, z - d / 2 - t / 2);                           // vách sau
  // ponytail: vách trước va chạm cao bằng các vách khác nhưng chỉ vẽ thấp; thùng ít khi đầy quá vạch nhờ giới hạn MAX_BIN.
  binPanel(w, h, t, x, y0 + h / 2, z + d / 2 + t / 2, front);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.03, y0 - t, 0.03), darkSteel);
    leg.position.set(x + sx * (w / 2 - 0.02), (y0 - t) / 2, z + sz * (d / 2 - 0.02));
    bin.add(leg);
  }
}
shadowAll(bin);

const falling = [];
function toPhysics(can) {
  const { x, y, z } = can.position;
  const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic()
    .setTranslation(x, y, z).setRotation(can.quaternion)
    .setLinvel(round.speed, 0, 0).setCcdEnabled(true));
  // Collider là bao lồi của chính lưới lon (đã bẹp hay chưa) nên lon rơi đúng hình đang có
  const halfHeight = canTop(horizontal ? 0 : can.userData.crush,can.userData.type.height) / 2;
  const desc = (lite() ? null : RAPIER.ColliderDesc.convexHull(can.geometry.attributes.position.array))
    ?? RAPIER.ColliderDesc.cylinder(halfHeight, can.userData.radius).setTranslation(0, halfHeight, 0);
  world.createCollider(desc.setMass(0.015).setFriction(0.5).setRestitution(0.25), body);
  falling.push({ can, body });
  while (falling.length > QUALITY[gfx.quality].bin) {
    const old = falling.shift();
    world.removeRigidBody(old.body);
    scene.remove(old.can);
    old.can.geometry.dispose();
  }
}

const STEP = 1 / 60;
let physAcc = 0;
function updatePhysics(dt) {
  physAcc += dt;
  while (physAcc >= STEP) { world.step(); physAcc -= STEP; }
  for (const { can, body } of falling) {
    can.position.copy(body.translation());
    can.quaternion.copy(body.rotation());
  }
}

// ---------- Đồ trang trí CC0 (Poly Haven) ----------
function loadDecorations() {
  gltf.load('assets/metal_trash_can/metal_trash_can_1k.gltf', (g) => {
    g.scene.traverse((o) => { if (o.name.includes('rust')) o.visible = false; }); // giữ bản sạch
    g.scene.position.set(1.55, 0, -0.35);
    shadowAll(g.scene);
    scenery.add(g.scene);
  });
  gltf.load('assets/drill_press_01/drill_press_01_1k.gltf', (g) => {
    g.scene.position.set(1.92, 0, -.86);
    g.scene.rotation.y = 0.6;
    shadowAll(g.scene);
    scenery.add(g.scene);
  });
  gltf.load('assets/russian_food_cans_01/russian_food_cans_01_1k.gltf', (g) => {
    g.scene.position.set(1.4, 0, 0.4);
    shadowAll(g.scene);
    scenery.add(g.scene);
  });
}

// ---------- Đèn (bổ sung cho HDRI, để có bóng đổ rõ) ----------
const key = new THREE.DirectionalLight(0xfff4e0, 2.2);
key.position.set(1.2, 2.4, 1.0);
key.target.position.set(0, BELT_Y, 0);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
Object.assign(key.shadow.camera, { left: -1.4, right: 1.4, top: 1.4, bottom: -1.4, near: 0.5, far: 5 });
key.shadow.bias = -0.0002;
key.shadow.normalBias = 0.01;
key.shadow.radius = 4;
scene.add(key, key.target);

// ---------- Hậu kỳ ----------
// GTAO thay vật liệu khi tính độ sâu, khiến cả nền trong suốt của tia sáng đổ bóng.
class SolidGTAOPass extends GTAOPass {
  render(...args) {
    const mask = this.camera.layers.mask;
    this.camera.layers.disable(GLINT_LAYER);
    try {
      super.render(...args);
    } finally {
      this.camera.layers.mask = mask;
    }
  }
}

let composer;
function configureEffects(q) {
  if (composer) {
    for (const pass of composer.passes) pass.dispose();
    composer.dispose();
    composer = null;
  }
  if (!q.bloom) return;
  composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  if (q.ao) composer.addPass(new SolidGTAOPass(scene, camera, innerWidth, innerHeight));
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), .12, .4, .92));
  composer.addPass(new OutputPass());
}

// Vừa khung hình: màn dọc (điện thoại) mở rộng góc nhìn để vẫn thấy cả máy dập lẫn thùng
const H_HALF = Math.atan(Math.tan(THREE.MathUtils.degToRad(35 / 2)) * 16 / 9); // bề ngang thấy được ở màn 16:9
function fit() {
  camera.aspect = innerWidth / innerHeight;
  const fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(H_HALF) / camera.aspect));
  camera.fov = THREE.MathUtils.clamp(fov, 35, 75);
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  composer?.setSize(innerWidth, innerHeight);
}
addEventListener('resize', fit);

// ---------- Mức chất lượng ----------
function applyQuality() {
  const q = QUALITY[gfx.quality];
  const pr = Math.min(devicePixelRatio, q.pr);
  renderer.setPixelRatio(pr);
  if (!lite() && !yardLoaded) loadYard();
  showYard();
  configureEffects(q);
  renderer.shadowMap.enabled = !!q.shadow;
  key.shadow.mapSize.set(q.shadow, q.shadow);
  key.shadow.map?.dispose();
  key.shadow.map = null; // three.js tạo lại shadow map theo kích thước mới
  document.getElementById('qualityHint').textContent = gfx.quality + (lite() ? ' · Tắt sân 3D, bóng và hậu kỳ' : ' · Độ phân giải bóng ' + q.shadow + ' px');
  fit();
}
applyQuality();
if (lite()) document.getElementById('loading').remove();

// Tự hạ một mức khi FPS trung bình < 45 (bỏ 3 giây đầu lúc đang tải); thôi khi người chơi đã tự chọn
let perfT = -3, perfFrames = 0;
function autoQuality(realDt) {
  if (savedView || gfx.choice !== 'Tự động' || document.hidden) return;
  perfT += realDt;
  if (perfT < 0) return;
  perfFrames++;
  if (perfT < 4) return;
  const fps = perfFrames / perfT;
  perfT = 0; perfFrames = 0;
  const i = QUALITY_NAMES.indexOf(gfx.quality);
  if (fps < 45 && i > 0) {
    gfx.quality = QUALITY_NAMES[i - 1];
    applyQuality();
    gui.controllersRecursive().forEach((c) => c.updateDisplay());
  }
}

// ---------- HUD + bộ đếm ----------
const number = n => n.toLocaleString('vi-VN');
function showWallet(wallet) {
  document.getElementById('coins').textContent = number(wallet.coins);
  document.getElementById('balance').textContent = number(wallet.coins) + ' xu';
  document.getElementById('resultWallet').textContent = number(wallet.coins) + ' xu';
}

const patchCanvas = document.getElementById('patch');
function drawContact(contact) {
  const ctx = patchCanvas.getContext('2d');
  ctx.clearRect(0, 0, 128, 128);
  ctx.strokeStyle = '#546574';
  ctx.lineWidth = 2;
  document.getElementById('coverage').textContent = contact ? Math.round(contact.coverage * 100) + '%' : '0%';
  if (!contact) {
    ctx.strokeRect(22, 22, 84, 84);
    return;
  }
  const xs = contact.world.map(p => p[0]), zs = contact.world.map(p => p[1]);
  const x0 = (Math.min(...xs) + Math.max(...xs)) / 2;
  const z0 = (Math.min(...zs) + Math.max(...zs)) / 2;
  const scale = 45 / Math.max(Math.max(...xs) - x0, Math.max(...zs) - z0);
  ctx.save();
  ctx.translate(64 - x0*scale, 64 - z0*scale);
  const h = scale * HALF_PRESS;
  ctx.fillStyle = '#58edc414';
  ctx.fillRect(-h, -h, h*2, h*2);
  for (const polygon of [contact.world, contact.patch]) {
    ctx.beginPath();
    for (const [x,z] of polygon) ctx.lineTo(x*scale, z*scale);
    ctx.closePath();
    ctx.fillStyle = polygon === contact.world ? '#516170' : '#58edc4';
    ctx.fill();
  }
  ctx.setLineDash([5,4]);
  ctx.strokeStyle = '#f5f8fa';
  ctx.strokeRect(-h, -h, h*2, h*2);
  ctx.restore();
}
drawContact();

// ---------- Búa dập ----------
const RAM_TOP = ram.position.y;
const HEAD_HALF = 0.0175;
const DOWN = 0.11, HOLD = 0.05, LOCK = .025;
let activeMachine = inventory(localStorage).active;
const inRange = can => Math.abs(can.position.x) <= HALF_PRESS + can.userData.radius;
const contacts = new Map();
let stroke = -1;      // -1: búa đang nghỉ; còn lại là thời gian từ lúc bấm
let impacted = false;
let freeze = 0;       // hit-stop
let trauma = 0;       // độ rung máy quay, 0..1

const strokeHits = new Set(); // lon bị ép thêm trong cú dập này
const lives = document.getElementById('lives');
const result = document.getElementById('result');
const ui = Object.fromEntries(['score','combo','fever','fill','needle','feedback'].map(id => [id, document.getElementById(id)]));

const shop = document.getElementById('shop');
const catalog = document.getElementById('catalog');
const notice = document.getElementById('shopNotice');
function useMachine(wallet) {
  activeMachine = wallet.active;
  const config = wallet.custom[activeMachine.id];
  stylePress(activeMachine,config);
  if (horizontal !== !!activeMachine.horizontal) {
    horizontal = !!activeMachine.horizontal;
    view=0;
    setView();
  }
  showWallet(wallet);
}
useMachine(inventory(localStorage));

// Vẽ ảnh các máy bằng cùng renderer, không tạo thêm ngữ cảnh WebGL.
const previews = new Map();
let shopHorizontal = false;
function previewMachines(wallet, visible) {
  const missing = visible.filter(m => !previews.has(m.id));
  if (!missing.length) return;
  const stage = new THREE.Scene();
  stage.background = new THREE.Color(0x15232e);
  stage.environment = scene.environment;
  const light = new THREE.DirectionalLight(0xfff1cc, 3.4);
  light.position.set(1,2,2);
  stage.add(light, new THREE.HemisphereLight(0xe9f6ff,0x8e99a5,2));
  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(.28,.29,.034,48),
    new THREE.MeshStandardMaterial({color:0x384b5d, metalness:.45, roughness:.48}));
  pedestal.position.set(0,BELT_Y-.114,-.04);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(.27,.006,6,48),new THREE.MeshBasicMaterial());
  ring.rotation.x = Math.PI/2;
  ring.position.copy(pedestal.position);
  ring.position.y += .018;
  stage.add(pedestal,ring);
  const cam = new THREE.OrthographicCamera(-.46,.46,.46,-.46,.01,10);
  cam.layers.enable(GLINT_LAYER);
  cam.position.set(.74,1.42,1.25);
  cam.lookAt(0,1.08,-.04);
  const viewport = renderer.getViewport(new THREE.Vector4());
  const px = renderer.getPixelRatio();
  const size = Math.min(320,renderer.domElement.width,renderer.domElement.height);
  renderer.setViewport(0,0,size/px,size/px);
  renderer.setScissor(0,0,size/px,size/px);
  renderer.setScissorTest(true);
  for (const machine of missing) {
    const config=wallet.custom[machine.id] ?? {};
    stylePress(machine,config);
    if (machine.horizontal) {
      cam.position.set(.57,2.28,.66);
      cam.lookAt(0,.81,-.14);
    } else {
      cam.position.set(.62,1.38,1.27);
      cam.lookAt(0,1.025,-.04);
    }
    pedestal.visible=ring.visible=!machine.horizontal;
    ring.material.color.setHex(machine.color);
    const copy = press.clone();
    copy.children[0].position.y=RAM_TOP;
    stage.add(copy);
    renderer.render(stage, cam);
    const image = document.createElement('canvas');
    image.width = image.height = 300;
    image.getContext('2d').drawImage(renderer.domElement,0,renderer.domElement.height-size,size,size,0,0,300,300);
    previews.set(machine.id,image);
    stage.remove(copy);
  }
  for (const part of [pedestal,ring]) {
    part.geometry.dispose();
    part.material.dispose();
  }
  stylePress(activeMachine,wallet.custom[activeMachine.id]);
  renderer.setScissorTest(false);
  renderer.setViewport(viewport);
}
function showShop() {
  if (!['ready','over'].includes(document.body.dataset.state)) return;
  const wallet = inventory(localStorage);
  useMachine(wallet);
  if (!shop.open) shopHorizontal = horizontal;
  for (const [id,side] of [['vertical',false],['horizontal',true]]) {
    const button = document.getElementById(id);
    button.setAttribute('aria-pressed',String(side === shopHorizontal));
    button.onclick = () => { if (side !== shopHorizontal) { shopHorizontal = side; showShop(); } };
  }
  const visible = machines.filter(m => !!m.horizontal === shopHorizontal);
  catalog.classList.toggle('side',shopHorizontal);
  document.getElementById('workbench').hidden = horizontal !== shopHorizontal;
  previewMachines(wallet,visible);
  catalog.replaceChildren();
  visible.forEach(machine => {
    const owned = wallet.owned.includes(machine);
    const current = machine === wallet.active;
    const card = document.createElement('article');
    card.className = current ? 'machine active' : 'machine';
    const name = document.createElement('strong');
    name.textContent = owned && machine.horizontal ? machineTitle(machine) : machine.name;
    const buy = document.createElement('button');
    buy.dataset.machine = machine.id;
    buy.disabled = current || (!owned && wallet.coins < machine.price);
    buy.textContent = current ? 'Đang dùng' : owned ? 'Trang bị' : 'Mua · ' + number(machine.price) + ' xu';
    buy.onclick = () => {
      if (!equip(localStorage,machine.id)) {
        showShop();
        notice.textContent = 'Bạn chưa đủ xu.';
        return;
      }
      showShop();
    };
    card.append(previews.get(machine.id), name, buy);
    catalog.append(card);
  });
  notice.textContent = '';
  setupCustomization(wallet);
  if (!shop.open) shop.showModal();
}
function machineTitle(machine) {
  return machine.horizontal ? machine.name + ' · ' + number(machine.price) + ' xu' : machine.name;
}
function setupCustomization(wallet) {
  const machine = wallet.active;
  const custom = wallet.custom[machine.id];
  const name = document.getElementById('engraving');
  const paint = document.getElementById('paint');
  const original = '#' + machine.color.toString(16).padStart(6,'0');
  document.getElementById('tuningTitle').textContent = machineTitle(machine);
  name.value = custom.name ?? '';
  paint.value = custom.color ?? original;
  document.getElementById('originalPaint').onclick = () => { paint.value = original; };
  function apply(key,value) {
    if (!personalize(localStorage,machine.id,key,value)) {
      notice.textContent = 'Chưa thể lưu. Kiểm tra số xu và nội dung.';
      return;
    }
    previews.delete(machine.id);
    const pendingName = name.value, pendingPaint = paint.value;
    showShop();
    if (key !== 'name') name.value = pendingName;
    if (key !== 'color') paint.value = pendingPaint;
  }
  for (const [key,id,input] of [['name','saveName',name],['color','savePaint',paint]]) {
    const button = document.getElementById(id);
    const unlocked = Object.hasOwn(custom,key);
    button.textContent = unlocked ? 'Lưu' : 'Mở · ' + number(prices[key]) + ' xu';
    button.disabled = !unlocked && wallet.coins < prices[key];
    button.onclick = () => {
      if (key === 'name' && !input.value.trim()) {
        input.focus();
        input.setCustomValidity('Nhập tên cần khắc');
        input.reportValidity();
        input.oninput = () => input.setCustomValidity('');
        return;
      }
      apply(key,input.value);
    };
  }
}
// API cục bộ dùng chung với ô nhập lệnh trong cửa hàng.
function command(value) {
  const wallet = runCommand(localStorage,value);
  if (!wallet) return false;
  if (shop.open) showShop();
  else showWallet(wallet);
  return wallet.coins;
}
window.dapLon = { command };

const commandForm = document.getElementById('commandForm');
const commandInput = document.getElementById('commandInput');
const commandResult = commandForm.querySelector('output');
const toggleCommand = document.getElementById('toggleCommand');
function toggleInput(open) {
  commandForm.hidden = !open;
  toggleCommand.setAttribute('aria-expanded',String(open));
  commandInput.value = commandResult.value = '';
  if (open) commandInput.focus();
}
toggleCommand.onclick = () => toggleInput(commandForm.hidden);
shop.addEventListener('close', () => toggleInput(false));
commandForm.onsubmit = event => {
  event.preventDefault();
  const balance = command(commandInput.value.trim());
  commandResult.value = balance === false ? 'Lệnh không hợp lệ.' : '+30.000 xu';
  commandInput.value = '';
};

document.getElementById('openShop').onclick = document.getElementById('endShop').onclick = showShop;
document.getElementById('closeShop').onclick = () => shop.close();
addEventListener('storage', e => {
  if (!['dapLon.count','dapLon.garage'].includes(e.key)) return;
  previews.clear();
  if (shop.open) showShop();
  else showWallet(inventory(localStorage));
});
let scored = false;
let feedbackTime = 0;
function announce(message) {
  ui.feedback.textContent = message;
  feedbackTime = .8;
}
function refreshScore() {
  lives.setAttribute('aria-label', 'Còn ' + round.lives + ' tim');
  Array.from(lives.children).forEach((heart,i) => heart.classList.toggle('lost', i >= round.lives));
  ui.score.textContent = round.score.toLocaleString('vi-VN');
  document.getElementById('roundCount').textContent = number(round.cans);
  ui.combo.textContent = 'Combo ' + round.combo + '  ·  ×' + round.multiplier;
  document.body.classList.toggle('hot', round.fever > 0);
  head.material.emissive.setHex(round.fever > 0 ? 0xff5800 : round.combo >= 10 ? 0x996000 : 0);
}
refreshScore();
updateTiming(0);
function miss() {
  round.miss();
  refreshScore();
  announce('MISS');
}
function updateTiming(dt) {
  const wasHot = round.fever > 0;
  round.tick(dt);
  if (wasHot && !round.fever) refreshScore();
  if (feedbackTime > 0 && (feedbackTime -= dt) <= 0) ui.feedback.textContent = '';
  let nearest = Infinity;
  for (const can of cans) {
    if (can.userData.crush >= .6 || can.userData.skipped) continue;
    if (can.position.x > HALF_PRESS + can.userData.radius) {
      can.userData.skipped = true;
      round.skipCan();
      refreshScore();
      announce('Bỏ lỡ lon · −1 tim');
      if (!round.lives) {
        document.body.dataset.state = 'over';
        showWallet(settleRound(localStorage,round));
        document.getElementById('summary').textContent = number(round.score);
        document.getElementById('resultCans').textContent = number(round.cans);
        document.getElementById('reward').textContent = '+' + number(round.cans);
        result.showModal();
        break;
      }
      continue;
    }
    const predicted = can.position.x + round.speed * LOCK;
    if (Math.abs(predicted) < Math.abs(nearest)) nearest = predicted;
  }
  const charge = round.combo % FEVER_GOAL;
  const ratio = round.fever ? round.fever / FEVER_SECONDS : charge / FEVER_GOAL;
  ui.fill.style.transform = 'scaleX(' + ratio + ')';
  const text = round.fever ? 'FEVER ×3 · ' + round.fever.toFixed(1) + ' s' : 'FEVER ' + charge + ' / ' + FEVER_GOAL;
  if (ui.fever.textContent !== text) ui.fever.textContent = text;
  ui.needle.hidden = stroke >= 0 || Math.abs(nearest) > .1;
  if (!ui.needle.hidden) ui.needle.style.left = (50 + nearest * 500) + '%';
}

function startGame() {
  useMachine(inventory(localStorage));
  document.body.dataset.state = 'playing';
  document.getElementById('action').textContent = 'DẬP';
  ui.feedback.textContent = '';
  feedbackTime = 0;
  sfx.unlock();
  refreshScore();
  updateTiming(0);
}

result.addEventListener('cancel', e => e.preventDefault());
document.getElementById('retry').onclick = () => {
  result.close();
  for (const { can, body } of falling) {
    world.removeRigidBody(body);
    cans.push(can);
  }
  for (const can of cans) {
    scene.remove(can);
    can.geometry.dispose();
  }
  falling.length = cans.length = bag.length = 0;
  for (const effect of [...Object.values(fillings), flakes]) {
    effect.list.length = effect.mesh.count = 0;
  }
  contacts.clear();
  strokeHits.clear();
  stroke = -1;
  freeze = trauma = physAcc = 0;
  ram.position.y = RAM_TOP;
  round = new Round();
  seedBelt();
  drawContact();
  startGame();
};

function pressRam() {
  if (shop.open || options.open || document.getElementById('loading')) return;
  if (document.body.dataset.state === 'ready') return startGame();
  if (document.body.dataset.state !== 'playing') return;
  if (stroke >= 0) return;
  scored = false;
  contacts.clear();
  sfx.unlock(); // trình duyệt chỉ cho phát âm sau thao tác của người chơi
  stroke = 0; impacted = false; strokeHits.clear();
}

// ---------- Hạt: nước ngọt bắn ra + mảnh nhôm ----------
const droplets = new Particles(scene, new THREE.SphereGeometry(1, 8, 6),
  new THREE.MeshStandardMaterial({ roughness: 0.05, transparent: true, opacity: 0.8 }), 600);
const candy = new Particles(scene, new THREE.IcosahedronGeometry(1, 1),
  new THREE.MeshStandardMaterial({ roughness: .22 }), 120);
const confetti = new Particles(scene, new THREE.PlaneGeometry(1, .48),
  new THREE.MeshStandardMaterial({ side: THREE.DoubleSide }), 240, { drag: 2 });
const fillings = { juice: droplets, candy, confetti };
const palette = ['#ffe343', '#ff4463', '#29efff', '#b86aff', '#84ff58'].map(hex => new THREE.Color(hex));
const flakes = new Particles(scene, new THREE.PlaneGeometry(1, 0.6),
  new THREE.MeshStandardMaterial({ color: 0xcfd3d8, metalness: 1, roughness: 0.25, side: THREE.DoubleSide }), 80,
  { drag: 1.5, shadows: true });
const floorY = (p) => {
  if (Math.abs(p.x) <= BELT_LEN / 2 && Math.abs(p.z) <= BELT_W / 2) return BELT_Y;
  if (Math.abs(p.x - BIN.x) <= BIN.w / 2 && Math.abs(p.z - BIN.z) <= BIN.d / 2) return BIN.y0;
  return 0;
};
const _p = new THREE.Vector3(), _v = new THREE.Vector3();
function burst(can, contact) {
  const { type, radius, crush } = can.userData;
  const top = canTop(crush, type.height);
  const effect = type.filling === 'random' ? Object.values(fillings)[Math.floor(Math.random()*3)] : fillings[type.filling];
  const tint = new THREE.Color(type.accent);
  const count = (effect === candy ? 26 : effect === confetti ? 58 : 90) * contact.coverage * QUALITY[gfx.quality].particles;
  const cx = THREE.MathUtils.clamp(can.position.x, -HALF_PRESS, HALF_PRESS);
  const spread = radius * Math.sqrt(contact.coverage);
  const sourceZ = horizontal ? SIDE_STOP-SIDE_GAP/2 : can.position.z;
  const sourceHeight = horizontal ? type.height : top;
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2, sp = 0.4 + Math.random() * 1.4;
    _p.set(cx + Math.sin(a) * spread, BELT_Y + Math.random() * sourceHeight, sourceZ + Math.cos(a) * spread);
    _v.set(Math.sin(a) * sp, 0.2 + Math.random() * 1.3, Math.cos(a) * sp);
    if (effect === droplets) effect.spawn(_p, _v, 1.2, .0015 + Math.random() * .003, 0, tint);
    else {
      _v.y += effect === confetti ? 1.2 : .5;
      effect.spawn(_p, _v, 1.5, effect === candy ? .007 : .016, 28, palette[i % palette.length]);
    }
  }
  for (let i = 0; i < 7; i++) {            // vài mảnh nhôm/sơn bong ra
    const a = Math.random() * Math.PI * 2, sp = 0.3 + Math.random() * 0.9;
    _p.set(cx + Math.sin(a) * spread, BELT_Y + sourceHeight, sourceZ + Math.cos(a) * spread);
    _v.set(Math.sin(a) * sp, 0.6 + Math.random() * 1.0, Math.cos(a) * sp);
    flakes.spawn(_p, _v, 1.6, 0.003 + Math.random() * 0.004, 25);
  }
}

function updateRam(dt) {
  if (stroke < 0) return;
  const UP = activeMachine.up;
  const bottom = (horizontal ? SIDE_GAP : MIN_HEIGHT) + HEAD_HALF;
  stroke += dt;
  let y;
  if (stroke < DOWN) { const p = stroke / DOWN; y = RAM_TOP + (bottom - RAM_TOP) * p * p; } // rơi nhanh dần
  else if (stroke < DOWN + HOLD) y = bottom;
  else if (stroke < DOWN + HOLD + UP) { const p = (stroke - DOWN - HOLD) / UP; y = bottom + (RAM_TOP - bottom) * (1 - (1 - p) ** 3); }
  else {
    y = RAM_TOP;
    stroke = -1;
    if (!scored) miss();
  }
  ram.position.y = y;

  // Ép mọi lon nằm dưới đầu búa

  let gained = 0;
  if (!impacted && dt > 0) for (const can of cans) {
    if (horizontal && can.userData.crush >= 1) continue;
    const startGap = SIDE_STOP - can.position.z + can.userData.radius;
    const c = y === bottom ? 1 : horizontal
      ? (startGap - (y - HEAD_HALF)) / (startGap - SIDE_GAP)
      : crushForHeight(y - HEAD_HALF,can.userData.type.height);
    if (!inRange(can) || c <= 0) continue;
    if (!contacts.has(can)) {
      const { outline } = can.template;
      const contact = horizontal
        ? sideContact(can.template.src,pts.length,can.position.x,can.rotation.y)
        : contactPatch(outline,can.position.x,can.position.z,can.rotation.y);
      if (can.userData.crush > 0) {
        const previous = can.geometry.attributes.position.array;
        if (!previous.some((v,i) => i % 3 === 1 && v > MIN_HEIGHT + .0001)) continue;
        contact.previous = previous.slice();
      }
      contacts.set(can, contact);
    }
    const contact = contacts.get(can);
    if (contact.coverage < .0001) continue;
    const before = can.userData.crush;
    setCrush(can, c, contact);
    strokeHits.add(can);
    gained = Math.max(gained, c - before);
    if (before < 0.6 && c >= 0.6) {
      scored = true;
      const { label, points } = round.hit(can.position.x);
      announce(label + '  +' + points);
      refreshScore();
    }
  }
  if (!impacted && y <= bottom) {
    impacted = true;
    const best = [...strokeHits].sort((a,b) => contacts.get(b).coverage - contacts.get(a).coverage)[0];
    drawContact(contacts.get(best));
    const touching = cans.some(inRange);
    if (strokeHits.size) {                 // ép được lon: "rắc" + nước bắn
      sfx.crush(1);
      for (const can of strokeHits) {
        if (can.userData.burst) continue;
        can.userData.burst = true;           // mỗi lon chỉ xì ga một lần
        burst(can, contacts.get(can));
      }
      navigator.vibrate?.(45);
    } else sfx.clank(touching ? 0.6 : 1);  // nện vào lon đã dẹt, hoặc hụt
    freeze = strokeHits.size ? 0.07 : 0.03;
    trauma = Math.min(1, trauma + (strokeHits.size ? 0.55 : touching ? 0.3 : 0.2));
    if (!strokeHits.size) navigator.vibrate?.(20);
  } else if (gained > 0) trauma = Math.min(1, trauma + gained * 0.4);
}

// Input: phím Space, nút DẬP, hoặc chạm/nhấp nhanh vào cảnh (kéo thì xoay camera)
addEventListener('keydown', (e) => {
  if (savedView) {
    if (e.code === 'Escape') {
      e.preventDefault();
      if (!e.repeat) exitPreview();
    }
    return;
  }
  if (result.open || options.open || shop.open || e.repeat) return;
  if (e.code === 'KeyP' || (e.code === 'Escape' && !paused.open)) {
    e.preventDefault();
    if (paused.open) resumeGame();
    else pauseGame();
    return;
  }
  if (paused.open) return;
  if (e.code !== 'Space' || e.repeat || e.target.closest?.('.lil-gui')) return; // Space trên bảng chỉnh thì để bảng xử lý
  e.preventDefault();
  pressRam();
});
document.getElementById('press').addEventListener('pointerdown', (e) => { e.preventDefault(); pressRam(); });
let down = null;
renderer.domElement.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, t: performance.now() }; });
renderer.domElement.addEventListener('pointerup', (e) => {
  if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 6 && performance.now() - down.t < 300) pressRam();
  down = null;
});

// Các hộp thoại chặn thao tác dập và xoay cảnh bên dưới.
const paused = document.getElementById('paused');
function pauseGame() {
  if (document.body.dataset.state !== 'playing') return;
  down = null;
  document.body.dataset.state = 'paused';
  paused.showModal();
}
function resumeGame() {
  if (!paused.open) return;
  paused.close();
  clock.getDelta();
  document.body.dataset.state = 'playing';
}
document.getElementById('pause').onclick = pauseGame;
document.getElementById('resume').onclick = resumeGame;
paused.oncancel = e => { e.preventDefault(); resumeGame(); };
document.addEventListener('visibilitychange', () => { if (document.hidden) pauseGame(); });

const options = document.getElementById('options');
const gui = new GUI({ title: 'Cài đặt', container: document.getElementById('optionsPanel') });
gui.domElement.id = 'settings';
const gear = document.getElementById('gear');
function openOptions() {
  if (!['ready', 'over'].includes(document.body.dataset.state)) return;
  gear.setAttribute('aria-expanded', 'true');
  options.showModal();
}
gear.onclick = document.getElementById('endSettings').onclick = openOptions;
document.getElementById('done').onclick = () => options.close();
options.onclose = () => gear.setAttribute('aria-expanded', 'false');
const spin = document.getElementById('spin');
function setSpin(on) {
  controls.autoRotate = on;
  spin.setAttribute('aria-pressed',String(on));
}
// Các lon xem thử dùng chung khuôn, không lấy lon từ ván đang dừng.
const demoCans = [];
let demoTime = 0;
function truckDemo(on) {
  if (on && !demoCans.length) {
    for (const type of models.slice(0,8)) {
      const {geometry,material} = mold(type);
      const can = new THREE.Mesh(geometry,material);
      scene.add(can);
      demoCans.push(can);
    }
  }
  if (!demoCans.length) return;
  for (const can of cans) can.visible = !on;
  for (const can of demoCans) can.visible = on;
  if (on) updateDemo(0);
  else beltTex.offset.x = savedView.beltOffset;
}
function updateDemo(dt) {
  demoTime += dt;
  beltTex.offset.x -= dt*.395/BELT_LEN*beltTex.repeat.x;
  demoCans.forEach((can,i)=>{
    const t = (demoTime+.55+i*.68)%(demoCans.length*.68)-leadTime;
    can.position.x = entry+.395*t;
    feedCan(can,t,entry,BELT_Y,0,i*2);
    if (can.position.x > BELT_LEN/2) {
      const fall = (can.position.x-BELT_LEN/2)/.395;
      can.position.y -= 4.905*fall*fall;
      can.rotation.z = -fall*4;
      can.visible = can.position.y > BIN.y0;
    }
  });
}
function tourView(mode) {
  savedView.truck = mode === 'truck';
  truckDemo(savedView.truck);
  setSpin(false);
  // Xả quán tính trước khi đặt góc mới.
  controls.enableDamping = false;
  controls.update();
  controls.enableDamping = true;
  if (savedView.truck) {
    controls.target.set(-1.93,.96,0);
    const halfWidth = Math.tan(THREE.MathUtils.degToRad(camera.fov/2))*camera.aspect;
    const distance = Math.max(4.72,2.18/halfWidth);
    camera.position.copy(controls.target).add(new THREE.Vector3(.44,.36,.83).multiplyScalar(distance));
  } else if (mode === 'flag') {
    controls.target.copy(pole).add(new THREE.Vector3(.68,2.39,-.1));
    const halfWidth = Math.tan(THREE.MathUtils.degToRad(camera.fov/2))*camera.aspect;
    const distance = Math.max(2.85,.92/halfWidth);
    camera.position.copy(controls.target).add(new THREE.Vector3(.19,-.1,1).multiplyScalar(distance));
  } else {
    controls.target.set(-.35,1.52,-1.28);
    camera.position.set(1.36,2.92,4.97);
  }
  controls.update();
}
function enterPreview(event) {
  if (savedView) return;
  const state = document.body.dataset.state;
  const dialog = event.currentTarget.closest('dialog');
  savedView = {
    state, dialog, trigger:event.currentTarget, beltOffset:beltTex.offset.x,
    eye:camera.position.clone(), target:controls.target.clone(), limit:controls.maxDistance,
  };
  down = null;
  dialog?.close();
  document.body.dataset.state = 'preview';
  if (!yardLoaded) loadYard();
  showYard();
  controls.maxDistance = 10;
  controls.autoRotateSpeed = .65;
  tourView('yard');
  document.getElementById('exitTour').focus();
}
for (const button of document.querySelectorAll('[data-preview]')) button.onclick = enterPreview;
function exitPreview() {
  if (!savedView) return;
  setSpin(false);
  controls.enableDamping = false;
  controls.update();
  controls.maxDistance = savedView.limit;
  camera.position.copy(savedView.eye);
  controls.target.copy(savedView.target);
  controls.update();
  controls.enableDamping = true;
  truckDemo(false);
  const {state,dialog,trigger} = savedView;
  savedView = null;
  showYard();
  down = null;
  document.body.dataset.state = state;
  clock.getDelta();
  // Vòng vẽ dừng khi hộp tạm dừng mở, nên khôi phục nền trước.
  if (dialog === paused) renderScene();
  dialog?.showModal();
  trigger.focus();
}
document.getElementById('exitTour').onclick = exitPreview;
document.getElementById('yardView').onclick = () => tourView('yard');
document.getElementById('flagView').onclick = () => tourView('flag');
document.getElementById('truckView').onclick = () => tourView('truck');
spin.onclick = () => setSpin(!controls.autoRotate);
controls.addEventListener('start', () => { if (savedView) setSpin(false); });

function setView() {
  controls.reset();
  controls.maxDistance = view===3 ? 8 : 3;
  if (view===3) {
    controls.target.set(-1.32,1,0);
    const halfWidth = Math.tan(THREE.MathUtils.degToRad(camera.fov/2))*camera.aspect;
    camera.position.copy(controls.target).add(new THREE.Vector3(.14,.44,.887)
      .multiplyScalar(Math.max(4.6,2.65/halfWidth)));
  } else if (horizontal) {
    const [x,y,z] = [[.32,1.86,.58],[.09,1.5,.22],[.72,2.47,.96]][view];
    controls.target.set(0,.84,view===1 ? .01 : -.093);
    camera.position.set(x,y,z);
  } else if (view === 1) {
    controls.target.set(0, .88, 0);
    camera.position.set(.085, 1.01, .51);
  } else if (view === 2) {
    controls.target.set(.23, .68, 0);
    camera.position.set(.85, 1.4, 1.55);
  }
  controls.update();
}
document.getElementById('view').onclick = () => {
  view = (view+1)%4;
  setView();
};
gui.add(selection, 'name', [selection.name, ...models.map(m => m.name)]).name('Lon tiếp theo');

const gfxFolder = gui.addFolder('Đồ họa');
gfxFolder.add(gfx, 'choice', ['Tự động', ...QUALITY_NAMES]).name('Chất lượng').onChange(() => {
  localStorage.setItem('dapLon.quality', gfx.choice);
  gfx.quality = gfx.choice === 'Tự động' ? suggested : gfx.choice;
  perfT = -3;
  perfFrames = 0;
  applyQuality();
});
gfxFolder.add(gfx, 'fps').name('Hiện FPS').onChange((v) => { stats.dom.style.display = v ? '' : 'none'; });

const snd = gui.addFolder('Âm thanh');
snd.onChange(saveSound);
snd.add(sound, 'master', 0, 1, 0.05).name('Tổng');
snd.add(sound, 'thump', 0, 2, 0.05).name('Cộp (búa)');
snd.add(sound, 'crinkle', 0, 2, 0.05).name('Rắc (nhôm nhăn)');
snd.add(sound, 'clank', 0, 2, 0.05).name('Cạch (hụt)');
snd.add(sound, 'pitch', 0.5, 1.8, 0.05).name('Cao độ');
const test = {
  'Nghe: dập': () => sfx.crush(1),
  'Nghe: hụt': () => sfx.clank(1),
  'Về mặc định': () => { resetSound(); snd.controllersRecursive().forEach((c) => c.updateDisplay()); },
};
for (const k in test) snd.add(test, k);
snd.close();

// ---------- Vòng lặp ----------
const clock = new THREE.Clock();
const shake = new THREE.Vector3();
function advanceGame(realDt) {
  let dt = realDt;
  if (freeze > 0) { freeze -= dt; dt = 0; } // hit-stop: dừng hình khoảnh khắc chạm
  // Kẹp băng khi ép để mặt dập không quét qua phần lon còn nguyên.
  const release = DOWN + HOLD + activeMachine.up * .64;
  const held = stroke < 0 ? 0 : Math.max(0, Math.min(stroke + dt, release) - Math.max(stroke, LOCK));
  const beltDt = Math.max(0, dt - held);
  beltTex.offset.x -= beltDt * round.speed / BELT_LEN * beltTex.repeat.x;
  for (const r of rollers) r.rotation.y -= beltDt * round.speed / 0.022;
  updateCans(beltDt);
  updateRam(dt);
  updateTiming(dt);
  updatePhysics(dt);
  for (const effect of Object.values(fillings)) effect.update(dt, floorY);
  flakes.update(dt, floorY);
}

function renderScene() {
  if (composer) composer.render();
  else renderer.render(scene,camera);
}

renderer.setAnimationLoop(() => {
  const realDt = Math.min(clock.getDelta(), 0.05);
  if (paused.open) return;
  if (savedView?.truck) updateDemo(realDt);
  shimmer(clock.elapsedTime, lite());
  if (scenery.visible && waveFlag) waveFlag(clock.elapsedTime);
  if (document.body.dataset.state === 'playing') advanceGame(realDt);
  controls.update(realDt);
  const amp = trauma * trauma * 0.012;
  shake.set((Math.random() - 0.5) * amp, (Math.random() - 0.5) * amp, (Math.random() - 0.5) * amp);
  camera.position.add(shake);
  renderScene();
  camera.position.sub(shake);
  trauma = Math.max(0, trauma - 2.5 * realDt); // rung tắt dần, kể cả lúc hit-stop
  autoQuality(realDt);
  stats.update();
});

window.__scene = scene; // debug
