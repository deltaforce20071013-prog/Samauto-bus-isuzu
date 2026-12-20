import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const MODEL_URL = './bus.glb';
const mapSize = 100;

const loadingScreen = document.getElementById('loadingScreen');
const loaderMsg = document.getElementById('loaderMsg');
const loaderFill = document.getElementById('loaderFill');
const loaderPct = document.getElementById('loaderPct');
const retryBtn = document.getElementById('retryBtn');
const statusEl = document.getElementById('statusText');
const speedEl = document.getElementById('speedText');
const gearEl = document.getElementById('gearText');
const rpmFillEl = document.getElementById('rpmFill');

const setProgress = (pct, msg) => {
  const v = Math.max(0, Math.min(100, pct));
  loaderFill.style.width = `${v}%`;
  loaderPct.textContent = `${Math.round(v)}%`;
  if (msg) loaderMsg.textContent = msg;
};

const hideLoader = () => {
  loadingScreen.classList.add('hidden');
  setTimeout(() => { loadingScreen.style.display = 'none'; }, 400);
};

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x7dd3fc);
scene.fog = new THREE.Fog(0x7dd3fc, 55, 145);

const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, 280);
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setSize(innerWidth, innerHeight);
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.body.appendChild(renderer.domElement);

scene.add(new THREE.HemisphereLight(0xffffff, 0x1e293b, 1.35));
const dirLight = new THREE.DirectionalLight(0xffffff, 1.6);
dirLight.position.set(35, 55, 25);
scene.add(dirLight);

function createAsphaltTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 1024;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#2b3038';
  ctx.fillRect(0, 0, c.width, c.height);
  for (let i = 0; i < 20000; i++) {
    const v = 35 + Math.floor(Math.random() * 36);
    ctx.fillStyle = `rgb(${v},${v},${v + 3})`;
    ctx.fillRect(Math.random() * c.width, Math.random() * c.height, 2, 2);
  }
  ctx.fillStyle = '#facc15';
  ctx.fillRect(502, 0, 6, 1024);
  ctx.fillRect(516, 0, 6, 1024);
  ctx.fillStyle = 'rgba(255,255,255,.75)';
  ctx.fillRect(140, 0, 8, 1024);
  ctx.fillRect(876, 0, 8, 1024);
  ctx.strokeStyle = 'rgba(250,204,21,.7)';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(512, 512, 150, 0, Math.PI * 2);
  ctx.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(mapSize, mapSize),
  new THREE.MeshStandardMaterial({ map: createAsphaltTexture(), roughness: 0.92 })
);
ground.rotation.x = -Math.PI / 2;
scene.add(ground);

const curbMat = new THREE.MeshStandardMaterial({ color: 0xeab308 });
[
  [mapSize, .65, .7, 0, .32, -mapSize / 2],
  [mapSize, .65, .7, 0, .32, mapSize / 2],
  [.7, .65, mapSize, -mapSize / 2, .32, 0],
  [.7, .65, mapSize, mapSize / 2, .32, 0],
].forEach(([w, h, d, x, y, z]) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), curbMat);
  m.position.set(x, y, z);
  scene.add(m);
});

const busGroup = new THREE.Group();
scene.add(busGroup);

const wheelRigs = [];
let wheelSpinSign = 1;
let steerSign = 1;

function addWheelRig(obj, isFront) {
  if (!obj?.parent) return;
  const steerPivot = new THREE.Group();
  const spinPivot = new THREE.Group();
  obj.parent.add(steerPivot);
  steerPivot.position.copy(obj.position);
  steerPivot.quaternion.copy(obj.quaternion);
  obj.position.set(0, 0, 0);
  obj.quaternion.identity();
  steerPivot.add(spinPivot);
  spinPivot.add(obj);
  wheelRigs.push({ steerPivot, spinPivot, isFront });
}

function loadBusModel() {
  while (busGroup.children.length) busGroup.remove(busGroup.children[0]);
  wheelRigs.length = 0;
  retryBtn.style.display = 'none';
  setProgress(15, 'bus.glb yuklanmoqda...');

  new GLTFLoader().load(
    MODEL_URL,
    (gltf) => {
      const model = gltf.scene;
      const rawBox = new THREE.Box3().setFromObject(model);
      const rawSize = new THREE.Vector3();
      rawBox.getSize(rawSize);
      model.scale.setScalar(7.6 / (Math.max(rawSize.x, rawSize.y, rawSize.z) || 1));

      model.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(model);
      const center = new THREE.Vector3();
      box.getCenter(center);
      model.position.set(-center.x, -box.min.y, -center.z);
      model.updateMatrixWorld(true);

      const candidates = [];
      model.traverse((o) => {
        const n = (o.name || '').toLowerCase();
        if (/wheel|tire|balon|koleso|rim|gildirak/.test(n)) candidates.push(o);
      });

      const roots = candidates.filter((o) => {
        let p = o.parent;
        while (p) { if (candidates.includes(p)) return false; p = p.parent; }
        return true;
      });

      roots.forEach((o) => {
        const wp = new THREE.Vector3();
        o.getWorldPosition(wp);
        addWheelRig(o, wp.z > 0.35);
      });

      busGroup.add(model);
      statusEl.textContent = `Balonlar: ${wheelRigs.length}`;
      setProgress(100, 'Tayyor!');
      hideLoader();
    },
    (xhr) => {
      if (xhr.total > 0) setProgress(15 + (xhr.loaded / xhr.total) * 75, `Yuklanmoqda ${Math.round((xhr.loaded / xhr.total) * 100)}%...`);
    },
    () => {
      setProgress(100, 'bus.glb topilmadi.');
      retryBtn.style.display = 'inline-block';
    }
  );
}
retryBtn.addEventListener('click', loadBusModel);
loadBusModel();

const input = { left: false, right: false, gas: false, brake: false };
function bindHold(el, key) {
  const pts = new Set();
  el.addEventListener('pointerdown', (e) => { e.preventDefault(); el.setPointerCapture(e.pointerId); pts.add(e.pointerId); input[key] = true; el.classList.add('active'); });
  const up = (e) => { pts.delete(e.pointerId); if (!pts.size) { input[key] = false; el.classList.remove('active'); } };
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((ev) => el.addEventListener(ev, up));
}
bindHold(btnLeft, 'left');
bindHold(btnRight, 'right');
bindHold(btnGas, 'gas');
bindHold(btnBrake, 'brake');

flipSpinBtn.addEventListener('click', () => { wheelSpinSign *= -1; statusEl.textContent = `Balon: ${wheelSpinSign > 0 ? 'To‘g‘ri' : 'Teskari'}`; });
flipSteerBtn.addEventListener('click', () => { steerSign *= -1; statusEl.textContent = `Rul: ${steerSign > 0 ? 'To‘g‘ri' : 'Teskari'}`; });
resetPosBtn.addEventListener('click', () => { busGroup.position.set(0, 0, 0); heading = speed = steerAngle = 0; setGear('N'); });

const GEARS = { R: [-5.5, 3.6], N: [0, 0], 1: [5.5, 5.2], 2: [10, 4.2], 3: [14.5, 3.3], 4: [19.5, 2.5], 5: [25, 1.9] };
let currentGear = 'N';
function setGear(g) {
  currentGear = g;
  gearEl.textContent = `UZATMA: ${g}`;
  document.querySelectorAll('[data-gear]').forEach((b) => b.classList.toggle('active', b.dataset.gear === g));
}
document.querySelectorAll('[data-gear]').forEach((b) => b.addEventListener('pointerdown', (e) => { e.preventDefault(); setGear(b.dataset.gear); }));

let speed = 0, heading = 0, steerAngle = 0;
const maxSteer = 0.73, wheelBase = 3.7, clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);

  const targetSteer = ((input.left ? 1 : 0) - (input.right ? 1 : 0)) * steerSign;
  steerAngle = THREE.MathUtils.lerp(steerAngle, targetSteer * maxSteer, dt * 10);

  const [maxSpd, accel] = GEARS[currentGear];
  if (input.brake) speed = Math.abs(speed) > .1 ? speed - Math.sign(speed) * 11 * dt : 0;
  else if (input.gas && currentGear !== 'N') speed = currentGear === 'R' ? Math.max(maxSpd, speed - accel * dt) : Math.min(maxSpd, speed + accel * dt);
  else { speed *= Math.pow(.45, dt); if (Math.abs(speed) < .03) speed = 0; }

  if (Math.abs(speed) > .05) heading += (speed / wheelBase) * Math.tan(steerAngle) * dt;
  busGroup.position.x = THREE.MathUtils.clamp(busGroup.position.x + Math.sin(heading) * speed * dt, -45.8, 45.8);
  busGroup.position.z = THREE.MathUtils.clamp(busGroup.position.z + Math.cos(heading) * speed * dt, -45.8, 45.8);
  busGroup.rotation.y = heading;

  const spinDelta = ((speed * dt) / 0.48) * wheelSpinSign;
  for (const r of wheelRigs) {
    if (r.isFront) r.steerPivot.rotation.y = steerAngle;
    r.spinPivot.rotation.x += spinDelta;
  }

  speedEl.textContent = Math.round(Math.abs(speed) * 3.6);
  rpmFillEl.style.width = `${currentGear === 'N' ? (input.gas ? 88 : 15) : Math.min(100, 15 + (Math.abs(speed) / Math.abs(maxSpd)) * 85)}%`;

  const camOffset = new THREE.Vector3(0, 5.4, -12.2).applyAxisAngle(new THREE.Vector3(0, 1, 0), heading);
  camera.position.lerp(busGroup.position.clone().add(camOffset), dt * 6.5);
  camera.lookAt(busGroup.position.x, busGroup.position.y + 1.8, busGroup.position.z);
  renderer.render(scene, camera);
}

addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });
animate();
