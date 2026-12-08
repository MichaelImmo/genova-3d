import * as THREE from './vendor/three.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { makeRandom } from './materials.js';

// Alberi e cespugli Quaternius (Stylized Nature MegaKit, CC0) al posto degli alberi a palla.
// Ogni modello diventa InstancedMesh (una per parte), così centinaia di alberi costano poche draw call.
const TREES = ['CommonTree_1', 'CommonTree_3', 'CommonTree_5'];
const BUSHES = ['Bush_Common', 'Bush_Common_Flowers'];

async function parts(loader, name) {
  const gltf = await loader.loadAsync(new URL(`./assets/natura/${name}.gltf.json`, import.meta.url).href);
  gltf.scene.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(gltf.scene);
  const list = [];
  gltf.scene.traverse(o => {
    if (!o.isMesh) return;
    const geometry = o.geometry.clone().applyMatrix4(o.matrixWorld);
    geometry.translate(0, -box.min.y, 0);
    const material = o.material.clone();
    if (material.map) material.alphaTest = Math.max(material.alphaTest || 0, .4);
    list.push({geometry, material});
  });
  return {list, height: box.max.y - box.min.y};
}

function scatter(scene, model, spots, heightOf) {
  if (!spots.length) return;
  const dummy = new THREE.Object3D();
  for (const {geometry, material} of model.list) {
    const mesh = new THREE.InstancedMesh(geometry, material, spots.length);
    spots.forEach(([x, z, h, turn], i) => {
      dummy.position.set(x, 0, z);
      dummy.rotation.set(0, turn, 0);
      dummy.scale.setScalar(heightOf(h) / model.height);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
  }
}

export async function upgradeVegetation(scene, world) {
  const {locations, placeholders} = world.trees || {};
  if (!locations?.length) return;
  const loader = new GLTFLoader();
  const [trees, bushes] = await Promise.all([
    Promise.all(TREES.map(n => parts(loader, n))),
    Promise.all(BUSHES.map(n => parts(loader, n)))
  ]);
  const random = makeRandom(9127);
  const treeSpots = trees.map(() => []), bushSpots = bushes.map(() => []);
  for (const [x, z] of locations) {
    treeSpots[Math.floor(random() * trees.length)].push([x, z, random(), random() * 6.28]);
    if (random() < .55) {                                   // cespuglio ai piedi di un albero su due
      const a = random() * 6.28, r = 1.6 + random() * 1.4, bx = x + Math.cos(a) * r, bz = z + Math.sin(a) * r;
      if (!world.blocked(bx, bz, .4)) bushSpots[Math.floor(random() * bushes.length)].push([bx, bz, random(), random() * 6.28]);
    }
  }
  trees.forEach((m, i) => scatter(scene, m, treeSpots[i], h => 5.5 + h * 3.5));
  bushes.forEach((m, i) => scatter(scene, m, bushSpots[i], h => .7 + h * .6));
  for (const mesh of placeholders || []) { scene.remove(mesh); mesh.geometry.dispose(); }
}
