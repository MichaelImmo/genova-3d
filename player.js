import * as THREE from './vendor/three.module.js';
import { clone as cloneSkinned } from './vendor/addons/utils/SkeletonUtils.js';

const UP = new THREE.Vector3(0, 1, 0);
const DOWN = new THREE.Vector3(0, -1, 0);
const FORWARD = new THREE.Vector3(0, 0, 1);
const TAU = Math.PI * 2;
const RADIUS = .28;
const HIP_HEIGHT = .885;
const ANKLE_HEIGHT = .108;
const THIGH = .43;
const SHIN = .427;
const FOOT_OFFSET = .121;
const CLAMP = THREE.MathUtils.clamp;
const angleTo = (dx, dz) => Math.atan2(dx, dz);
const angleDelta = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
const ease = (rate, dt) => 1 - Math.exp(-rate * dt);
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

function createTraveler() {
  const model = new THREE.Group();
  model.name = 'Viaggiatrice';
  const figure = new THREE.Group();
  model.add(figure);

  function cloth(color, roughness = .88) {
    return new THREE.MeshStandardMaterial({ color, roughness });
  }
  const coat = cloth('#315854');
  const coatLight = cloth('#53756b');
  const seam = cloth('#294842');
  const coatLining = cloth('#213b38');
  const shirt = cloth('#c5b48d');
  const trousers = cloth('#4c4940');
  const leather = cloth('#533d32', .72);
  const wornLeather = cloth('#865a40', .65);
  const stitching = cloth('#bb8e63');
  const sole = cloth('#292a24');
  const brass = new THREE.MeshStandardMaterial({color:'#ccaa65', metalness:.48, roughness:.33});
  const skin = cloth('#ba886b', .68);
  const darkSkin = cloth('#97634e', .76);
  const hair = cloth('#3a2a24', .72);
  const scarf = cloth('#9a3f35');
  const brightScarf = cloth('#b6543f');
  const eye = cloth('#302420');

  const unitSphere = new THREE.SphereGeometry(1, 12, 9);
  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const unitCircle = new THREE.CylinderGeometry(1, 1, 1, 12);
  const unitTorus = new THREE.TorusGeometry(1, .118, 6, 16);

  function place(parent, geometry, material, x, y, z, sx = 1, sy = 1, sz = 1) {
    const object = new THREE.Mesh(geometry, material);
    object.position.set(x, y, z);
    object.scale.set(sx, sy, sz);
    object.castShadow = true;
    object.receiveShadow = true;
    parent.add(object);
    return object;
  }
  function ball(parent, material, x, y, z, sx, sy, sz) {
    return place(parent, unitSphere, material, x, y, z, sx, sy, sz);
  }
  function box(parent, material, x, y, z, sx, sy, sz) {
    return place(parent, unitBox, material, x, y, z, sx, sy, sz);
  }
  function tube(parent, material, x, y, z, rx, length, rz) {
    return place(parent, unitCircle, material, x, y, z, rx, length, rz);
  }
  function tapered(parent, material, rings, depth = 1, folds = 0) {
    const sides = 16;
    const positions = [];
    const indices = [];
    for (let i = 0; i < rings.length; i++) {
      const [y, width, offset = 0] = rings[i];
      for (let j = 0; j < sides; j++) {
        const a = j / sides * TAU;
        const radius = width * (1 + Math.sin(5 * a + i * .55) * folds);
        positions.push(Math.cos(a) * radius, y, Math.sin(a) * radius * depth + offset);
        if (i < rings.length - 1) {
          const n = i * sides + j;
          const next = i * sides + (j + 1) % sides;
          indices.push(n, n + sides, next, next, n + sides, next + sides);
        }
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    return place(parent, geometry, material, 0, 0, 0);
  }
  function joint(parent, x, y, z) {
    const object = new THREE.Group();
    object.position.set(x, y, z);
    parent.add(object);
    return object;
  }
  function strip(parent, material, points, width) {
    for (let i = 1; i < points.length; i++) {
      const a = new THREE.Vector3(...points[i - 1]);
      const b = new THREE.Vector3(...points[i]);
      const v = b.clone().sub(a);
      const middle = a.clone().add(b).multiplyScalar(.5);
      const link = box(parent, material, middle.x, middle.y, middle.z, width, v.length() + width * .15, width * .28);
      link.quaternion.setFromUnitVectors(UP, v.normalize());
    }
  }

  tapered(figure, coat, [
    [.84,.025],[.88,.193,-.012],[1.03,.169],[1.17,.171],[1.32,.218],
    [1.42,.232],[1.48,.166],[1.49,.055]
  ], .68, .031);
  tapered(figure, coatLight, [[1.37,.136],[1.44,.162],[1.51,.106],[1.51,.081]], .83, .045);
  tapered(figure, seam, [[.91,.199],[.92,.199],[.955,.194],[.96,.17]], .71, .015);
  tapered(figure, shirt, [[1.40,.102],[1.50,.089],[1.54,.075]], .91);
  tube(figure, skin, 0, 1.53, .015, .064, .132, .061);
  tapered(figure, scarf, [[1.475,.085],[1.495,.104],[1.54,.099],[1.568,.081]], .91, .051);
  ball(figure, scarf, .089, 1.515, -.051, .057, .034, .061);
  const scarfTail = joint(figure, .09, 1.505, -.083);
  const tail = box(scarfTail, brightScarf, .007, -.115, -.035, .066, .242, .018);
  tail.rotation.z = .12;
  const hem = box(scarfTail, scarf, .02, -.226, -.035, .07, .029, .021);
  hem.rotation.z = .10;
  for (const side of [-1, 1]) {
    const lapel = box(figure, coatLight, side * .085, 1.411, .111, .041, .143, .023);
    lapel.rotation.z = side * -.44;
  }
  for (let i = 0; i < 4; i++) {
    const button = tube(figure, brass, .029, 1.053 + i * .086, .132 + i * .006, .011, .012, .011);
    button.rotation.x = Math.PI / 2;
  }

  const face = joint(figure, 0, 1.652, .02);
  ball(face, skin, 0, .018, 0, .106, .133, .098);
  ball(face, skin, 0, -.039, .027, .085, .081, .082);
  ball(face, skin, 0, .004, .105, .025, .034, .035);
  for (const side of [-1, 1]) {
    ball(face, darkSkin, side * .103, -.008, 0, .017, .034, .023);
    ball(face, skin, side * .097, -.014, .01, .021, .026, .021);
    ball(face, eye, side * .039, .023, .096, .015, .008, .006);
  }
  const hairShape = new THREE.BufferGeometry();
  const hairPositions = [];
  const hairFaces = [];
  const segments = 20;
  const rows = 9;
  for (let i = 0; i <= rows; i++) {
    for (let j = 0; j < segments; j++) {
      const a = j / segments * TAU;
      const front = Math.max(0, Math.sin(a));
      const side = Math.abs(Math.cos(a));
      const terminal = 2.04 - front * .92 - side * .24 + .09 * Math.sin(4 * a);
      const b = Math.max(.01, i / rows * terminal);
      const wave = 1 + .027 * Math.sin(5 * a + b);
      hairPositions.push(.115 * Math.cos(a) * Math.sin(b) * wave,
        .026 + .137 * Math.cos(b), -.021 + .101 * Math.sin(a) * Math.sin(b) * wave);
      if (i < rows) {
        const n = i * segments + j;
        const next = i * segments + (j + 1) % segments;
        hairFaces.push(n, next, n + segments, next, next + segments, n + segments);
      }
    }
  }
  hairShape.setAttribute('position', new THREE.Float32BufferAttribute(hairPositions, 3));
  hairShape.setIndex(hairFaces);
  hairShape.computeVertexNormals();
  place(face, hairShape, hair, 0, 0, 0);
  const hairLock = ball(face, hair, -.048, .098, .074, .055, .05, .038);
  hairLock.rotation.z = -.4;
  ball(face, hair, .015, -.018, -.106, .068, .053, .042);

  // Backpack and harness assemble as distinct, overlapping layers.
  ball(figure, leather, 0, 1.16, -.207, .176, .198, .108);
  const flap = ball(figure, wornLeather, 0, 1.259, -.278, .153, .082, .038);
  flap.rotation.x = -.16;
  ball(figure, leather, 0, 1.104, -.288, .115, .064, .027);
  for (const side of [-1, 1]) {
    const x = side * .103;
    strip(figure, wornLeather, [
      [x,.973,-.216],[x,1.148,-.312],[x,1.342,-.261],[x,1.467,-.069],
      [x,1.431,.107],[x*.79,1.223,.148],[x*.7,1.034,.13]
    ], .034);
    box(figure, brass, x, 1.204, -.322, .036, .037, .011);
    box(figure, leather, x, 1.204, -.329, .022, .018, .009);
    box(figure, stitching, x, 1.122, -.32, .005, .07, .004);
  }
  const bedroll = tube(figure, coatLining, 0, 1.42, -.212, .063, .345, .07);
  bedroll.rotation.z = Math.PI / 2;
  for (const side of [-1, 1]) {
    const strap = tube(figure, leather, side * .105, 1.419, -.211, .067, .032, .075);
    strap.rotation.z = Math.PI / 2;
    const scroll = place(figure, unitTorus, shirt, side * .171, 1.42, -.21, .039, .041, .043);
    scroll.rotation.y = Math.PI / 2;
  }

  const soleGeometry = new THREE.ExtrudeGeometry(makeSoleOutline(), {
    depth:.025, bevelEnabled:true, bevelSize:.007, bevelThickness:.006,
    bevelSegments:2, curveSegments:5, steps:1
  }).rotateX(-Math.PI / 2);
  const shadeSize = 32;
  const shadePixels = new Uint8Array(shadeSize * shadeSize * 4);
  for (let y = 0; y < shadeSize; y++) {
    for (let x = 0; x < shadeSize; x++) {
      const range = Math.hypot((x + .5) / shadeSize * 2 - 1, (y + .5) / shadeSize * 2 - 1);
      shadePixels[(y * shadeSize + x) * 4 + 3] = 151 * Math.max(0, 1 - range * range) ** 2;
    }
  }
  const shadeTexture = new THREE.DataTexture(shadePixels, shadeSize, shadeSize);
  shadeTexture.needsUpdate = true;
  shadeTexture.magFilter = THREE.LinearFilter;
  shadeTexture.minFilter = THREE.LinearFilter;
  const shadePlane = new THREE.PlaneGeometry(.26, .41).rotateX(-Math.PI / 2);

  const limbs = [];
  for (const side of [-1, 1]) {
    const shoulder = joint(figure, side * .209, 1.398, 0);
    ball(shoulder, coat, -side * .009, -.008, 0, .102, .098, .078);
    const sleeve = tapered(shoulder, coat, [[-.253,.066],[-.174,.078],[-.034,.095],[.05,.077],[.059,.024]], .87, .032);
    sleeve.position.x = side * .024;
    sleeve.rotation.z = side * .052;
    const elbow = joint(shoulder, side * .034, -.231, -.015);
    ball(elbow, coat, 0, -.007, 0, .066, .071, .058);
    tapered(elbow, coat, [[-.221,.05],[-.176,.055],[-.053,.069],[.036,.067],[.05,.023]], .91, .045);
    tube(elbow, coatLight, 0, -.191, 0, .056, .043, .052);
    ball(elbow, skin, 0, -.248, .004, .044, .069, .04);
    ball(elbow, skin, -side * .028, -.243, .022, .025, .045, .022);

    // Hips, shins, and boots are independent, so knee flex can never lift a planted sole.
    const thigh = joint(model, 0, 0, 0);
    const hip = new THREE.Vector3(side * .105, HIP_HEIGHT, 0);
    ball(thigh, trousers, 0, -.005, 0, .113, .106, .098);
    tapered(thigh, trousers, [
      [-THIGH-.041,.057],[-THIGH+.015,.078],[-.29,.084],[-.15,.099],[-.039,.113],[.068,.077]
    ], .9, .025);
    const shin = joint(model, 0, 0, 0);
    ball(shin, trousers, 0, .005, .008, .075, .075, .072);
    tapered(shin, trousers, [
      [-SHIN+.093,.059],[-.262,.067],[-.153,.078],[-.065,.082],[.057,.057]
    ], .89, .034);
    tapered(shin, leather, [
      [-SHIN-.045,.039],[-SHIN+.015,.057],[-SHIN+.067,.061],[-SHIN+.168,.074],[-SHIN+.185,.075]
    ], .98, .023);
    tube(shin, wornLeather, 0, -SHIN + .17, .001, .076, .035, .073);
    const boot = joint(model, 0, 0, 0);
    boot.name = side < 0 ? 'Scarpone SX' : 'Scarpone DX';
    const outsole = place(boot, soleGeometry, sole, 0, -ANKLE_HEIGHT + .006, 0);
    outsole.name = 'Suola';
    ball(boot, leather, .005*side, -.054, .065, .073, .047, .113);
    ball(boot, leather, 0, -.019, -.018, .061, .091, .065);
    ball(boot, wornLeather, .009*side, -.051, .133, .058, .028, .046);
    for (let j = 0; j < 2; j++) {
      const lacing = box(boot, stitching, 0, -.016 - j * .012, .048 + .028 * j, .057, .007, .012);
      lacing.rotation.z = (j ? 1 : -1) * .18;
    }
    const shade = place(model, shadePlane, new THREE.MeshBasicMaterial({
      map:shadeTexture, transparent:true, depthWrite:false, opacity:.44
    }), 0, 0, 0);
    shade.castShadow = false;
    shade.receiveShadow = false;
    shade.renderOrder = 1;
    limbs.push({
      side, shoulder, elbow, hip, thigh, shin, boot, shade,
      foot:new THREE.Vector3(), yaw:0
    });
  }

  const coatTail = joint(figure, 0, .96, -.006);
  const skirt = tapered(coatTail, coat, [[-.269,.19,-.052],[-.228,.2,-.036],[-.115,.202,-.029],[0,.185,-.012]], .72, .084);
  skirt.material = coat.clone();
  skirt.material.side = THREE.DoubleSide;
  strip(coatTail, seam, [[0,-.239,-.196],[0,-.115,-.177],[0,-.02,-.144]], .018);
  const pouch = ball(figure, wornLeather, -.198, .963, .035, .078, .108, .067);
  pouch.rotation.z = .23;
  ball(figure, leather, -.197, 1.026, .074, .066, .041, .032);

  const gait = createGait({
    model, figure, limbs, face, coatTail, scarfTail
  });
  return {model, ...gait};
}


// Personaggio animato da glTF (Quaternius Ultimate Modular Men, CC0): Idle / Walk / Run con dissolvenza.
function createAnimatedTraveler(gltf, height = 1.74) {
  const model = new THREE.Group();
  const body = cloneSkinned(gltf.scene);
  body.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; } });
  const box = new THREE.Box3().setFromObject(body);
  const scale = height / Math.max(box.max.y - box.min.y, .01);
  body.scale.setScalar(scale);
  body.position.y = -box.min.y * scale;
  model.add(body);
  const mixer = new THREE.AnimationMixer(body);
  const clip = name => gltf.animations.find(a => a.name === name);
  const actions = {idle: mixer.clipAction(clip('Idle')), walk: mixer.clipAction(clip('Walk')), run: mixer.clipAction(clip('Run'))};
  for (const a of Object.values(actions)) { a.play(); a.setEffectiveWeight(0); }
  actions.idle.setEffectiveWeight(1);
  const weights = {idle: 1, walk: 0, run: 0};
  // shortcut: velocità di riferimento delle clip stimate a occhio; regolarle se i piedi scivolano.
  const WALK_SPEED = 1.9, RUN_SPEED = 4.6;
  function animate(dt, speed) {
    const target = speed < .25 ? 'idle' : speed < 4.0 ? 'walk' : 'run';
    for (const k of Object.keys(weights)) {
      weights[k] += ((k === target ? 1 : 0) - weights[k]) * ease(9, dt);
      actions[k].setEffectiveWeight(weights[k]);
    }
    actions.walk.timeScale = CLAMP(speed / WALK_SPEED, .6, 1.6);
    actions.run.timeScale = CLAMP(speed / RUN_SPEED, .7, 1.4);
    mixer.update(dt);
  }
  return {model, animate, reset() {}};
}

function makeSoleOutline() {
  const shoe = new THREE.Shape();
  shoe.moveTo(-.045,.079);
  shoe.quadraticCurveTo(-.078,.057,-.07,-.075);
  shoe.quadraticCurveTo(-.073,-.181,-.035,-.196);
  shoe.quadraticCurveTo(.047,-.211,.074,-.161);
  shoe.quadraticCurveTo(.084,-.097,.062,-.004);
  shoe.quadraticCurveTo(.074,.08,.043,.087);
  shoe.quadraticCurveTo(0,.095,-.045,.079);
  return shoe;
}

function createGait({model, figure, limbs, face, coatTail, scarfTail}) {
  const from = new THREE.Vector3();
  const landing = new THREE.Vector3();
  const hip = new THREE.Vector3();
  const knee = new THREE.Vector3();
  const footAxis = new THREE.Vector3();
  const kneeAxis = new THREE.Vector3();
  let swing = null;
  let nextFoot = limbs[0];
  let sinceStep = 0;
  let stepLength = 0;
  let idleFor = 1;
  let elapsed = 0;
  let motionBlend = 0;

  function placement(side, lead, heading, world) {
    const acrossX = Math.cos(heading) * side * FOOT_OFFSET;
    const acrossZ = -Math.sin(heading) * side * FOOT_OFFSET;
    const forwardX = Math.sin(heading);
    const forwardZ = Math.cos(heading);
    let x = model.position.x + acrossX;
    let z = model.position.z + acrossZ;
    for (const reach of [1, .76, .5, .2, 0]) {
      x = model.position.x + acrossX + lead * reach * forwardX;
      z = model.position.z + acrossZ + lead * reach * forwardZ;
      if (!world.blocked(x, z, .065)) break;
    }
    return new THREE.Vector3(x, world.groundAt(x,z), z);
  }

  function startSwing(foot, direction, run, world) {
    stepLength = .67 + .16 * run;
    const swingLength = stepLength * .89;
    const heading = angleTo(direction.x,direction.z);
    from.copy(foot.foot);
    landing.copy(placement(foot.side, swingLength + stepLength * .5, heading, world));
    swing = {
      foot, heading, previousYaw:foot.yaw, progress:0, swingLength, lift:.155 + run * .075,
      initialLift:0, settling:false
    };
    nextFoot = limbs.find(limb => limb !== foot);
    sinceStep = 0;
  }

  function settleSwing(world) {
    const {foot} = swing;
    from.copy(foot.foot);
    landing.copy(placement(foot.side, .08, model.rotation.y, world));
    swing.progress = 0;
    swing.previousYaw = foot.yaw;
    swing.heading = model.rotation.y;
    swing.initialLift = from.y - world.groundAt(from.x,from.z);
    swing.lift = .025;
    swing.settling = true;
  }

  function updateSwing(dt, movement, world) {
    if (!swing) return;
    const {foot, swingLength, settling} = swing;
    const step = settling ? dt / .15 : movement.distance / swingLength;
    const progress = Math.min(1, swing.progress + step);
    swing.progress = progress;
    if (!settling && movement.distance > 0 && progress < .45) {
      // Re-aim early in the airborne phase so a turn changes the next placement, never the contact foot.
      const heading = angleTo(movement.x,movement.z);
      const remaining = swingLength * (1 - progress);
      const desired = placement(foot.side, remaining + stepLength * .5, heading, world);
      landing.lerp(desired, ease(15,dt));
      swing.heading += angleDelta(swing.heading, heading) * ease(14,dt);
    }
    const travel = progress * progress * (3 - 2 * progress);
    const lift = Math.sin(progress * Math.PI) ** 1.24 * swing.lift;
    const carry = swing.initialLift * (1 - progress) ** 2;
    foot.foot.lerpVectors(from,landing,travel);
    foot.foot.y = world.groundAt(foot.foot.x,foot.foot.z) + (progress === 1 ? 0 : lift + carry);
    foot.yaw = swing.previousYaw + angleDelta(swing.previousYaw,swing.heading) * travel;
    if (progress === 1) swing = null;
  }

  function placeBoot(limb, world) {
    const {foot, boot, shade} = limb;
    boot.position.copy(foot);
    boot.position.y += ANKLE_HEIGHT;
    model.worldToLocal(boot.position);
    boot.rotation.y = angleDelta(model.rotation.y,limb.yaw);
    shade.position.set(foot.x + Math.sin(limb.yaw) * .05,
      world.groundAt(foot.x,foot.z) + .024, foot.z + Math.cos(limb.yaw) * .05);
    model.worldToLocal(shade.position);
    shade.rotation.y = boot.rotation.y;
    const offset = Math.max(0,foot.y - world.groundAt(foot.x,foot.z));
    shade.material.opacity = .44 * Math.max(0, 1 - offset * 4.2);
  }

  function solveLeg(limb) {
    const {thigh, shin, boot} = limb;
    hip.copy(limb.hip).applyQuaternion(figure.quaternion).add(figure.position);
    footAxis.subVectors(boot.position,hip);
    const distance = Math.max(.0001, footAxis.length());
    footAxis.multiplyScalar(1 / distance);
    const extension = Math.max(1, distance / (THIGH + SHIN - .003));
    const upper = THIGH * extension;
    const lower = SHIN * extension;
    const axial = (upper * upper - lower * lower + distance * distance) / (2 * distance);
    const bend = Math.sqrt(Math.max(0, upper * upper - axial * axial));
    kneeAxis.copy(FORWARD);
    kneeAxis.x = limb.side * .12;
    kneeAxis.addScaledVector(footAxis,-kneeAxis.dot(footAxis)).normalize();
    knee.copy(hip).addScaledVector(footAxis,axial).addScaledVector(kneeAxis,bend);

    thigh.position.copy(hip);
    thigh.quaternion.setFromUnitVectors(DOWN, kneeAxis.subVectors(knee,hip).normalize());
    thigh.scale.y = extension;
    shin.position.copy(knee);
    shin.quaternion.setFromUnitVectors(DOWN, kneeAxis.subVectors(boot.position,knee).normalize());
    shin.scale.y = extension;
  }

  function pose(dt, run, speed, world) {
    for (const limb of limbs) placeBoot(limb,world);
    const beat = swing?.progress ?? 0;
    const naturalHeight = -.012 - run * .041 + Math.sin(beat * Math.PI) * .018 * motionBlend;
    const stanceReach = THIGH + SHIN - .024;
    let pelvis = naturalHeight;
    for (const limb of limbs) {
      const span = Math.hypot(limb.hip.x - limb.boot.position.x, limb.boot.position.z);
      const maxHeight = Math.sqrt(Math.max(.34, stanceReach ** 2 - span ** 2));
      pelvis = Math.min(pelvis, limb.boot.position.y + maxHeight - HIP_HEIGHT);
    }
    const footSpan = limbs[0].boot.position.z - limbs[1].boot.position.z;
    figure.position.y = pelvis;
    figure.rotation.x = (.021 + .076 * run) * motionBlend;
    figure.rotation.z = CLAMP(footSpan * .04, -.022, .022) * motionBlend;
    face.rotation.y = Math.sin(elapsed * .65) * .034 * (1 - motionBlend);
    scarfTail.rotation.x = .21 + speed * .13 + Math.sin(elapsed * 4.9) * .13;
    scarfTail.rotation.z = Math.sin(elapsed * 3.1) * .14;
    coatTail.rotation.x = .042 + run * .13 + Math.sin(beat * Math.PI) * motionBlend * .04;
    for (const limb of limbs) {
      const {side, shoulder, elbow} = limb;
      const arm = CLAMP(-side * footSpan * (.55 + run * .28), -.54, .54) * motionBlend;
      shoulder.rotation.x += (arm - shoulder.rotation.x) * ease(19,dt);
      shoulder.rotation.z = side * (.066 + .022 * motionBlend);
      elbow.rotation.x = -.20 - run * .39 - Math.max(0, -arm) * .24;
      solveLeg(limb);
    }
  }

  function reset(world) {
    swing = null;
    nextFoot = limbs[0];
    sinceStep = 0;
    elapsed = 0;
    idleFor = 1;
    motionBlend = 0;
    for (const limb of limbs) {
      limb.foot.copy(placement(limb.side, 0, model.rotation.y, world));
      limb.yaw = model.rotation.y;
      limb.shoulder.rotation.x = 0;
    }
    pose(0,0,0,world);
  }

  function animate(dt, speed, movement, world) {
    elapsed += dt;
    const moving = movement.distance > .0006;
    const run = CLAMP((speed - 2.5) / 2.2, 0, 1);
    motionBlend += (Math.min(1,speed / 1.65) - motionBlend) * ease(13,dt);
    if (moving) {
      sinceStep += movement.distance;
      if (!swing && (idleFor > .15 || sinceStep >= stepLength)) {
        if (idleFor > .15) {
          const leftAhead = limbs[0].foot.x * movement.x + limbs[0].foot.z * movement.z;
          const rightAhead = limbs[1].foot.x * movement.x + limbs[1].foot.z * movement.z;
          if (Math.abs(leftAhead - rightAhead) > movement.distance * .06) {
            nextFoot = leftAhead < rightAhead ? limbs[0] : limbs[1];
          }
        }
        startSwing(nextFoot,movement,run,world);
      }
      idleFor = 0;
    } else {
      idleFor += dt;
      if (swing && !swing.settling && idleFor >= .035) settleSwing(world);
    }
    updateSwing(dt,movement,world);
    pose(dt,run,speed,world);
  }
  return {animate, reset};
}

function clearSegment(world, from, to) {
  const distance = dist(from, to);
  const steps = Math.max(1, Math.ceil(distance / .4));
  for (let i = 1; i <= steps; i++) {
    const frac = i / steps;
    if (world.blocked(
      THREE.MathUtils.lerp(from[0], to[0], frac),
      THREE.MathUtils.lerp(from[1], to[1], frac),
      RADIUS
    )) return false;
  }
  return true;
}

function nearestWalkable(world, point, limit = 5) {
  if (!world.blocked(...point, RADIUS)) return point;
  for (let radius = .24; radius <= limit; radius += .24) {
    for (let i = 0; i < 24; i++) {
      const angle = i / 24 * TAU;
      const sample = [point[0] + Math.cos(angle) * radius, point[1] + Math.sin(angle) * radius];
      if (!world.blocked(...sample, RADIUS)) return sample;
    }
  }
  return null;
}

function detour(world, from, to) {
  if (clearSegment(world, from, to)) return [to];
  const size = .74;
  const padding = 19;
  const minX = Math.min(from[0], to[0]) - padding;
  const maxX = Math.max(from[0], to[0]) + padding;
  const minZ = Math.min(from[1], to[1]) - padding;
  const maxZ = Math.max(from[1], to[1]) + padding;
  const columns = Math.ceil((maxX - minX) / size) + 1;
  const rows = Math.ceil((maxZ - minZ) / size) + 1;
  const coord = index => [minX + (index % columns) * size, minZ + Math.floor(index / columns) * size];
  const pointIndex = point => Math.round((point[0] - minX) / size) + Math.round((point[1] - minZ) / size) * columns;
  const start = pointIndex(from);
  const target = pointIndex(to);
  const frontier = [{index:start, estimate:dist(from, to), cost:0}];
  const score = new Float64Array(columns * rows).fill(Infinity);
  const parents = new Int32Array(columns * rows).fill(-1);
  const openCells = new Int8Array(columns * rows);
  score[start] = 0;
  let finish = -1;
  let remaining = 4200;
  function canEnter(index) {
    if (!openCells[index]) openCells[index] = world.blocked(...coord(index), RADIUS) ? -1 : 1;
    return openCells[index] > 0;
  }
  while (frontier.length && remaining-- > 0) {
    let best = 0;
    for (let i = 1; i < frontier.length; i++) {
      if (frontier[i].estimate < frontier[best].estimate) best = i;
    }
    const node = frontier[best];
    frontier[best] = frontier[frontier.length - 1];
    frontier.pop();
    const index = node.index;
    if (score[index] !== node.cost) continue;
    const current = index === start ? from : coord(index);
    if ((index === target || dist(current,to) < 2.5) && clearSegment(world,current,to)) {
      finish = index;
      break;
    }
    const x = index % columns;
    const z = Math.floor(index / columns);
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      if ((!dx && !dz) || x + dx < 0 || x + dx >= columns || z + dz < 0 || z + dz >= rows) continue;
      const next = index + dx + dz * columns;
      if (!canEnter(next)) continue;
      const candidate = coord(next);
      if (!clearSegment(world, current, candidate)) continue;
      const cost = node.cost + dist(current, candidate);
      if (cost >= score[next]) continue;
      score[next] = cost;
      parents[next] = index;
      frontier.push({index:next,cost,estimate:cost+dist(candidate,to)});
    }
  }
  if (finish === -1) return null;
  const path = [to];
  for (let i = finish; i !== start; i = parents[i]) path.push(coord(i));
  path.reverse();
  const compact = [];
  let current = from;
  for (let i = 0; i < path.length;) {
    let next = i;
    while (next + 1 < path.length && clearSegment(world, current, path[next + 1])) next++;
    current = path[next];
    compact.push(current);
    i = next + 1;
  }
  return compact;
}

function course(world, position, checkpoints, goal) {
  let current = position;
  const path = [];
  for (const point of [...checkpoints, goal]) {
    const target = nearestWalkable(world, point);
    if (!target || dist(current, target) < .15) continue;
    const route = detour(world, current, target);
    if (!route) continue;
    path.push(...route);
    current = target;
  }
  return dist(current, goal) < 4 ? path : [];
}

export function createPlayer({scene, camera, canvas, world, openingHeading, character = null, onChange = () => {}}) {
  const traveler = character ? createAnimatedTraveler(character) : createTraveler();
  scene.add(traveler.model);
  const landmarks = world.map.landmarks;
  const start = nearestWalkable(world, landmarks.start) || landmarks.start;
  const goal = landmarks.goal;
  const checkpoints = (landmarks.route || []).filter(point => dist(start, point) > 1 && dist(goal, point) > 1);
  const directions = new Map([
    ['w','forward'], ['arrowup','forward'], ['s','back'], ['arrowdown','back'],
    ['a','left'], ['arrowleft','left'], ['d','right'], ['arrowright','right'],
    ['shift','run'], [' ','run']
  ]);
  const pressed = new Map();
  const pads = new Map();
  let sprintLatch = false;
  let guide = false;
  let itinerary = [];
  let destination = null;
  let destinationName = '';
  let x, z, bodyY, faceAngle, cameraAngle, targetAngle, pitch;
  let cameraDistance, speed, traveled, atGoal;
  let drag = null;
  let lastReport = 0;
  let guideIdle = 0;
  const gaze = new THREE.Vector3();
  const cameraBlocked = world.cameraBlocked
    ? (px,pz,radius) => world.cameraBlocked(px,pz,radius)
    : (px,pz,radius) => world.blocked(px,pz,radius);
  const getState = () => ({
    x, z, walking:speed > .10, atGoal, guide, heading:faceAngle, viewHeading:cameraAngle, traveled,
    destination, destinationName,
    distanceToDestination: destination ? Math.hypot(x-destination[0],z-destination[1]) : null
  });
  function report() {
    lastReport = 0;
    onChange(getState());
  }

  function orientCamera(dt, immediate = false) {
    cameraAngle += angleDelta(cameraAngle, targetAngle) * (immediate ? 1 : ease(10, dt));
    const fx = Math.sin(cameraAngle);
    const fz = Math.cos(cameraAngle);
    const shoulder = .45;
    const back = 4.32 + speed * .10;
    const desiredX = -fx * back - fz * shoulder;
    const desiredZ = -fz * back + fx * shoulder;
    const desiredLength = Math.hypot(desiredX, desiredZ);
    const nx = desiredX / desiredLength;
    const nz = desiredZ / desiredLength;
    let available = desiredLength;
    for (let range = .38; range < desiredLength; range += .20) {
      if (!cameraBlocked(x + nx * range, z + nz * range, .14)) continue;
      available = Math.max(.31, range - .29);
      break;
    }
    if (immediate || available < cameraDistance) cameraDistance = available;
    else cameraDistance += (available - cameraDistance) * ease(6, dt);
    const openness = Math.min(1, cameraDistance / 3.5);
    const height = bodyY + 1.63 + (1.03 + pitch * 3.7) * openness;
    camera.position.set(x + nx * cameraDistance, height, z + nz * cameraDistance);
    gaze.set(x + fx * (1.15 + .57 * openness),
      bodyY + 1.33 - pitch * (1.4 + openness), z + fz * (1.15 + .57 * openness));
    camera.lookAt(gaze);
    traveler.model.visible = cameraDistance > .57;
  }

  function reset() {
    x = start[0]; z = start[1];
    bodyY = world.groundAt(x,z);
    speed = 0; traveled = 0; atGoal = false; guide = false; itinerary = [];
    destination = null; destinationName = '';
    sprintLatch = false;
    document.querySelector('[data-sprint]')?.setAttribute('aria-pressed', 'false');
    pressed.clear(); pads.clear();
    const next = checkpoints.find(point => dist(start, point) > 5) || goal;
    faceAngle = openingHeading ?? angleTo(next[0] - x,next[1] - z);
    cameraAngle = faceAngle; targetAngle = faceAngle; pitch = -.035; cameraDistance = 4.32;
    traveler.model.position.set(x,bodyY,z);
    traveler.model.rotation.y = faceAngle;
    traveler.reset(world);
    orientCamera(0, true);
    report();
  }

  function setGuide(enabled) {
    guide = false;
    guideIdle = 0;
    itinerary = [];
    if (enabled && !atGoal) {
      const position = [x,z];
      const route = [start, ...checkpoints, goal];
      let nearest = 0;
      for (let i = 1; i < route.length; i++) {
        if (dist(position,route[i]) < dist(position,route[nearest])) nearest = i;
      }
      const remaining = route.slice(Math.max(1,nearest), -1);
      itinerary = course(world, position, remaining, goal);
      guide = itinerary.length > 0;
    }
    report();
    return guide;
  }

  function stopGuide() {
    if (guide) setGuide(false);
  }

  function setDestination(point, name = '') {
    destination = point ? (nearestWalkable(world, point) || point) : null;
    destinationName = name;
    guide = false; guideIdle = 0; itinerary = [];
    if (destination) {
      itinerary = detour(world, [x,z], destination) || [];
      guide = itinerary.length > 0;
    }
    report();
    return guide;
  }

  function clearDestination() {
    if (!destination) return;
    destination = null; destinationName = '';
    guide = false; itinerary = [];
    report();
  }
  function keyboard(event, down) {
    const key = event.key.toLowerCase();
    const control = directions.get(key);
    if (!control || (down && (event.ctrlKey || event.metaKey || event.altKey))) return;
    if (down && event.target.closest?.('input,textarea,select,[contenteditable]')) return;
    if (key !== 'shift') event.preventDefault();
    if (down) {
      pressed.set(key, control);
      if (control !== 'run') stopGuide();
    } else {
      pressed.delete(key);
    }
  }
  window.addEventListener('keydown', event => keyboard(event, true));
  window.addEventListener('keyup', event => keyboard(event, false));
  window.addEventListener('blur', () => {pressed.clear(); pads.clear(); drag = null;});
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {pressed.clear(); pads.clear(); drag = null;}
  });

  canvas.style.touchAction = 'none';
  canvas.addEventListener('pointerdown', event => {
    if ((event.pointerType === 'mouse' && event.button !== 0) || drag) return;
    drag = {id:event.pointerId,x:event.clientX,y:event.clientY};
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) return;
    const scale = event.pointerType === 'touch' ? .0068 : .0056;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (dx || dy) {
      stopGuide();
      targetAngle -= dx * scale;
      pitch = THREE.MathUtils.clamp(pitch + dy * scale * .48, -.15, .51);
    }
    drag.x = event.clientX; drag.y = event.clientY;
  });
  function endDrag(event) { if (drag?.id === event.pointerId) drag = null; }
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  canvas.addEventListener('lostpointercapture', endDrag);

  for (const button of document.querySelectorAll('[data-walk]')) {
    button.style.touchAction = 'none';
    button.addEventListener('pointerdown', event => {
      if (event.button !== 0) return;
      event.preventDefault();
      button.setPointerCapture(event.pointerId);
      pads.set(event.pointerId, button.dataset.walk);
      stopGuide();
    });
    const release = event => pads.delete(event.pointerId);
    button.addEventListener('pointerup',release);
    button.addEventListener('pointercancel',release);
    button.addEventListener('lostpointercapture',release);
  }

  function update(dt) {
    if (dt <= 0) return;
    dt = Math.min(dt, .055);
    const input = new Set([...pressed.values(), ...pads.values()]);
    let dx = 0;
    let dz = 0;
    const oldX = x;
    const oldZ = z;
    const wasGoal = atGoal;
    const wasGuide = guide;
    const wasDestination = !!destination;
    const wasWalking = speed > .10;
    const sprint = input.has('run') || sprintLatch;
    let intendedSpeed = sprint ? 4.7 : 2.32;
    const directionX = Number(input.has('right')) - Number(input.has('left'));
    const directionZ = Number(input.has('forward')) - Number(input.has('back'));
    if (guide && itinerary.length) {
      while (itinerary.length && dist([x,z], itinerary[0]) < .14) itinerary.shift();
      if (itinerary.length) {
        dx = itinerary[0][0] - x;
        dz = itinerary[0][1] - z;
        intendedSpeed = 3.5;
        const segmentAngle = angleTo(dx,dz);
        targetAngle += angleDelta(targetAngle,segmentAngle) * ease(2.8,dt);
      }
    } else if (directionX || directionZ) {
      dx = -Math.cos(targetAngle) * directionX + Math.sin(targetAngle) * directionZ;
      dz = Math.sin(targetAngle) * directionX + Math.cos(targetAngle) * directionZ;
    }
    const magnitude = Math.hypot(dx,dz);
    if (magnitude > .001) {
      const step = guide ? Math.min(dt * intendedSpeed,magnitude) : dt * intendedSpeed;
      dx *= step / magnitude;
      dz *= step / magnitude;
      if (!world.blocked(x+dx,z+dz,RADIUS)) {
        x += dx; z += dz;
      } else {
        if (!world.blocked(x+dx,z,RADIUS)) x += dx;
        if (!world.blocked(x,z+dz,RADIUS)) z += dz;
      }
    }

    const movement = { x:x-oldX, z:z-oldZ, distance:Math.hypot(x-oldX,z-oldZ) };
    const moved = movement.distance;
    if (moved > .0006) faceAngle += angleDelta(faceAngle,angleTo(movement.x,movement.z)) * ease(13,dt);
    traveled += moved;
    speed += (moved / dt - speed) * ease(13,dt);
    if (guide) {
      guideIdle = moved < .003 ? guideIdle + dt : 0;
      if (!itinerary.length || guideIdle > .8) {
        guide = false; itinerary = [];
        if (guideIdle > .8) { destination = null; destinationName = ''; }
      }
    }
    if (destination && Math.hypot(x-destination[0],z-destination[1]) < 2.8) {
      destination = null; destinationName = ''; guide = false; itinerary = [];
    }
    atGoal ||= Math.hypot(x-goal[0],z-goal[1]) < 3;
    if (atGoal && !wasGoal) {guide = false; itinerary = [];}
    bodyY += (world.groundAt(x,z) - bodyY) * ease(12,dt);
    traveler.model.position.set(x,bodyY,z);
    traveler.model.rotation.y = faceAngle;
    traveler.animate(dt,speed,movement,world);
    orientCamera(dt);
    lastReport += dt;
    if (atGoal !== wasGoal || guide !== wasGuide || wasWalking !== (speed > .10)
      || wasDestination !== !!destination
      || (lastReport >= .12 && (moved > 0 || guide))) report();
  }

  reset();
  return {update,reset,setGuide,setDestination,clearDestination,get state() {return getState();}};
}
