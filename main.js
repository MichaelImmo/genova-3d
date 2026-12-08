import * as THREE from './vendor/three.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createWorld } from './scene.js';
import { createPlayer } from './player.js';
import { createGuide } from './guide.js';
import { upgradeVegetation } from './vegetation.js';

const canvas = document.getElementById('view');
const status = document.getElementById('status');
const guide = document.getElementById('guide');
const help = document.getElementById('commands');
const map = document.getElementById('map');
const restart = document.getElementById('restart');
const deliver = document.getElementById('deliver');
const reward = document.getElementById('reward');

function setText(element, text) {
  if (element.textContent !== text) element.textContent = text;
}

function describe(state, { start, goal }, delivered) {
  const place = document.getElementById('place');
  const objective = document.getElementById('objective');
  const note = document.getElementById('mission-note');
  const direction = document.getElementById('direction');
  const fromStart = Math.hypot(state.x - start[0], state.z - start[1]);
  const toGoal = Math.hypot(state.x - goal[0], state.z - goal[1]);
  const target = state.destination || goal;
  const bearing = Math.atan2(target[0] - state.x, target[1] - state.z);
  direction.style.transform = `rotate(${state.viewHeading - bearing}rad)`;
  setText(direction, delivered && !state.destination ? '✓' : state.atGoal && !state.destination ? '✉' : '↑');

  if (state.destination) {
    setText(objective, `Raggiungi ${state.destinationName}`);
    setText(place, `${Math.round(state.distanceToDestination)} m · tappa sulla mappa`);
    setText(note, 'Segui la traccia dorata: alla tappa trovi storia e domanda.');
    setText(guide, 'Annulla destinazione');
    guide.hidden = false;
    guide.setAttribute('aria-pressed', 'true');
  } else {
    const district = state.atGoal ? 'Piazza Banchi' : toGoal < 54 ? 'Via al Ponte Reale' : fromStart > 48 ? 'Caricamento' : 'Porto Antico';
    setText(place, district);
    setText(objective, delivered ? 'Dispaccio consegnato' : state.atGoal ? 'Consegna il dispaccio' : 'Porta il dispaccio alla Loggia dei Mercanti');
    setText(note, delivered ? 'La tua guida è pronta.' : state.atGoal ? 'Il tuo regalo ti aspetta in piazza.' : 'Alla consegna ricevi la guida per il tuo primo giro a Genova.');
    setText(guide, state.guide ? 'Interrompi il percorso' : 'Segui il percorso');
    guide.setAttribute('aria-pressed', String(state.guide));
    guide.hidden = state.atGoal;
  }
  setText(deliver, delivered ? 'Riapri il regalo' : 'Consegna il dispaccio');
  deliver.hidden = !state.atGoal;
  restart.hidden = !delivered;
}

function placeDeliveryMarker(scene, world) {
  const [x, z] = world.map.landmarks.goal;
  const marker = new THREE.Mesh(
    new THREE.RingGeometry(1.3, 1.41, 48),
    new THREE.MeshBasicMaterial({color: '#f4cb75', transparent: true, opacity: .68, depthWrite: false})
  );
  marker.rotation.x = -Math.PI / 2;
  marker.position.set(x, world.groundAt(x, z) + .065, z);
  scene.add(marker);
  return marker;
}

async function placeBoats(scene, world) {
  const path = new URL('./assets/gozzo-ligure.glb', import.meta.url);
  const gltf = await new GLTFLoader().loadAsync(path.href);
  gltf.scene.traverse(object => {
    if (!object.isMesh) return;
    object.castShadow = object.receiveShadow = true;
  });
  const [startX,startZ] = world.map.landmarks.start;
  const spots = [
    { x: startX - 18, z: startZ + 9, turn: .17, scale: 1 },
    { x: startX - 40, z: startZ + 30, turn: -1.13, scale: .79 },
    { x: startX - 48, z: startZ - 28, turn: -.56, scale: 1.15 }
  ];
  return spots.filter(({x,z}) => world.groundAt(x,z) < -.2 || world.blocked(x,z)).map(({x,z,turn,scale},index) => {
    const boat = gltf.scene.clone(true);
    boat.position.set(x,-.9,z);
    boat.rotation.y = turn;
    boat.scale.setScalar(scale);
    scene.add(boat);
    return { boat, phase: index * 2.8 };
  });
}

async function play() {
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !coarse, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, coarse ? 1.2 : 1.5));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.19;

  const camera = new THREE.PerspectiveCamera(60, 1, .16, 1400);
  const scene = new THREE.Scene();
  const world = createWorld(scene);
  const marker = placeDeliveryMarker(scene, world);
  upgradeVegetation(scene, world).catch(error => console.warn('Alberi Quaternius non caricati:', error));
  let delivered = false;
  const describeMission = state => describe(state, world.map.landmarks, delivered);
  // personaggio vero; se il file manca si torna all'omino disegnato a mano
  const character = await new GLTFLoader().loadAsync(new URL('./assets/personaggi/Adventurer.gltf', import.meta.url).href).catch(() => null);
  const player = createPlayer({
    scene, camera, canvas, world, openingHeading: -1.28, character,
    onChange: describeMission
  });
  const tour = createGuide({ player, canvas });
  function resize() {
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
    camera.aspect = canvas.clientWidth / Math.max(canvas.clientHeight, 1);
    camera.updateProjectionMatrix();
  }
  resize();
  new ResizeObserver(resize).observe(canvas);
  document.getElementById('help').addEventListener('click', () => help.showModal());
  help.addEventListener('close', () => canvas.focus({ preventScroll: true }));
  guide.addEventListener('click', () => {
    if (player.state.destination) player.clearDestination();
    else player.setGuide(!player.state.guide);
    canvas.focus({ preventScroll: true });
  });
  deliver.addEventListener('click', () => {
    if (!player.state.atGoal || reward.open) return;
    delivered = true;
    marker.visible = false;
    describeMission(player.state);
    reward.showModal();
  });
  window.addEventListener('keydown', event => {
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    const key = event.key.toLowerCase();
    const mapVisible = () => map.open || map.hasAttribute('open');
    if (key === 'escape' && !help.open && !mapVisible() && !reward.open) {
      tour.stopAudio();
      return;
    }
    if (key === 'm' && !help.open && !reward.open) {
      event.preventDefault();
      if (mapVisible()) tour.closeMap();
      else tour.openMap();
      return;
    }
    if (key !== 'e' || help.open || reward.open || mapVisible() || !player.state.atGoal) return;
    deliver.click();
  });
  restart.addEventListener('click', () => {
    delivered = false;
    marker.visible = true;
    player.reset();
    canvas.focus({ preventScroll: true });
  });
  const boats = await placeBoats(scene, world);
  status.hidden = true;
  let lastTime = null;
  let elapsed = 0;
  let lastHud = 0;
  renderer.setAnimationLoop(time => {
    const dt = lastTime === null ? 0 : Math.min(.05, (time - lastTime) / 1000);
    lastTime = time;
    const paused = help.open || reward.open || map.open || map.hasAttribute('open');
    if (!paused) {
      player.update(dt);
      elapsed += dt;
    }
    world.update(dt, elapsed);
    for (const {boat, phase} of boats) {
      boat.position.y = -.9 + Math.sin(elapsed * 1.37 + phase) * .055;
      boat.rotation.z = Math.sin(elapsed * .95 + phase) * .025;
      boat.rotation.x = Math.cos(elapsed * 1.48 + phase) * .016;
    }
    tour.update(player.state);
    if (time - lastHud > 250) {
      describeMission(player.state);
      lastHud = time;
    }
    renderer.render(scene, camera);
  });
}

play().catch(error => {
  console.error(error);
  status.textContent = 'Impossibile avviare la scena 3D. Ricarica la pagina in un browser con WebGL attivo.';
});
