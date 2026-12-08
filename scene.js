import * as THREE from './vendor/three.module.js';
import {map} from './data/genoa.js';
import {makeRandom, worldMaterials} from './materials.js';

const sunTint = '#ffdfa3';
const hazeTint = '#cbdbe6';
const colors = ['#e8b66a', '#c8553d', '#e3a08a', '#d98c5f', '#efd09a', '#b5653f', '#e6bf72', '#efe0c2', '#d4775a', '#e8bd80'];
const colorCache = new Map();
const rgb = name => {
  if (name instanceof THREE.Color) return name;
  if (!colorCache.has(name)) colorCache.set(name, new THREE.Color(name));
  return colorCache.get(name);
};
const range = (value, low, high) => Math.min(high, Math.max(low, value));
const xy = points => points.map(([x, z]) => new THREE.Vector2(x, z));
const openRing = points => points.length > 2 && points[0][0] === points.at(-1)[0] && points[0][1] === points.at(-1)[1] ? points.slice(0, -1) : points;

class Surface {
  constructor(material, name) {
    this.material = material;
    this.name = name;
    this.positions = [];
    this.colors = [];
    this.uvs = [];
  }
  tri(points, color, uvs) {
    const tint = rgb(color);
    for (let i = 0; i < points.length; i++) {
      const [x, y, z] = points[i];
      this.positions.push(x, y, z);
      this.colors.push(tint.r, tint.g, tint.b);
      this.uvs.push(...(uvs?.[i] || [x / 7, z / 7]));
    }
  }
  quad(a, b, c, d, color, uvs) {
    this.tri([a, b, c], color, uvs && [uvs[0], uvs[1], uvs[2]]);
    this.tri([a, c, d], color, uvs && [uvs[0], uvs[2], uvs[3]]);
  }
  mesh(scene, castShadow = true) {
    if (!this.positions.length) return;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2));
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, this.material);
    mesh.name = this.name;
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    scene.add(mesh);
  }
}

function polygonMesh(batch, points, holes, y, color) {
  const cleanHoles = holes.map(openRing).filter(ring => ring.length >= 3);
  const ring = openRing(points);
  if (ring.length < 3) return;
  const triangles = THREE.ShapeUtils.triangulateShape(xy(ring), cleanHoles.map(xy));
  const vertices = [...ring, ...cleanHoles.flat()];
  for (const ids of triangles) {
    const vertices3 = ids.map(index => [vertices[index][0], y, vertices[index][1]]);
    batch.tri(vertices3, color);
  }
}

function inside(x, z, ring) {
  let result = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, az] = ring[i];
    const [bx, bz] = ring[j];
    if ((az > z) !== (bz > z) && x < (bx - ax) * (z - az) / (bz - az) + ax) result = !result;
  }
  return result;
}
function proximitySq(x, z, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1];
  const t = range(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1), 0, 1);
  return (x - a[0] - t * dx) ** 2 + (z - a[1] - t * dz) ** 2;
}
function edgeClose(x, z, ring, radius) {
  const near = radius * radius;
  return ring.some((a, i) => proximitySq(x, z, a, ring[(i + 1) % ring.length]) < near);
}
function inLane(x, z, width, line) {
  return line.slice(1).some((b, i) => proximitySq(x, z, line[i], b) < width * width);
}
function signedArea(points) {
  return points.reduce((area, a, index) => {
    const b = points[(index + 1) % points.length];
    return area + a[0] * b[1] - a[1] * b[0];
  }, 0) / 2;
}

function coastPolygon() {
  const coast = [...map.coast];
  const [start, end] = [coast[0], coast.at(-1)];
  return [...coast, [end[0] + 300, 2200], [1650, 2200], [1650, -1700], [start[0] - 300, -1700]];
}

function makeSky(scene) {
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1480, 30, 16), new THREE.ShaderMaterial({
    uniforms: {sunDir: {value: new THREE.Vector3(-.83, .30, .28).normalize()}},
    side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: `
      varying vec3 vWorld;
      void main() {
        vWorld = (modelMatrix * vec4(position,1.0)).xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0);
        gl_Position.z = gl_Position.w * .999999;
      }
    `,
    fragmentShader: `
      varying vec3 vWorld;
      uniform vec3 sunDir;
      float hash(vec2 p) { return fract(sin(dot(p,vec2(131.7,312.8)))*43758.512); }
      float noise(vec2 p) {
        vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
      }
      void main() {
        vec3 d=normalize(vWorld-cameraPosition);
        float h=max(d.y,0.);
        vec3 g=mix(vec3(.80,.86,.90),vec3(.24,.50,.80),smoothstep(0.,.55,h));
        float s=max(0.,dot(d,sunDir));
        g=mix(g,vec3(1.,.73,.40),pow(s,10.)*.55);
        g+=vec3(1.1,.75,.38)*(pow(s,85.)*.35+smoothstep(.99945,.9998,s));
        vec2 p=d.xz/(.19+h)*4.1;
        float n=noise(p*.8)*.54+noise(p*2.1)*.31+noise(p*5.)*.15;
        float cloud=smoothstep(.52,.72,n)*smoothstep(.035,.2,h);
        g=mix(g,vec3(.92,.88,.75),cloud*.56);
        gl_FragColor=vec4(g,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  }));
  sky.name = 'Cielo del porto';
  sky.renderOrder = -20;
  scene.add(sky);
}


// Anfiteatro di Genova: colline costruite oltre i confini della mappa OSM (nord, est, sud-est).
// shortcut: forme e case delle colline sono procedurali, non dati reali; migliorare con un DEM (es. Tinitaly) se serve fedeltà.
function makeHills(scene) {
  const random = makeRandom(4242);
  const R0 = 470, R1 = 1300;                       // da dove partono e dove finiscono le colline
  const landAt = th => {                           // th: 0 = nord, 90 = est (gradi). 1 = terra, 0 = mare
    const a = ((th + 540) % 360) - 180;
    return Math.min(1, Math.max(0, Math.min((a + 75) / 25, (165 - a) / 25)));
  };
  const hillH = (x, z) => {
    const r = Math.hypot(x, z), th = Math.atan2(x, -z) * 180 / Math.PI;
    const t = Math.max(0, (r - R0) / (R1 - R0));
    const ridge = 1 + .22 * Math.sin(th * .09) + .12 * Math.sin(th * .23 + 1.3);
    return landAt(th) * 230 * Math.pow(Math.min(t, 1), 1.25) * ridge - 3 * (1 - landAt(th));
  };
  // terreno ad anello
  const geo = new THREE.RingGeometry(R0 - 40, R1 + 80, 140, 22).rotateX(-Math.PI / 2);
  const pos = geo.attributes.position, col = new Float32Array(pos.count * 3), c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), y = hillH(x, z);
    pos.setY(i, y - .4);
    c.set(y > 150 ? '#6f8a5a' : '#7d8f5c').offsetHSL(0, 0, (random() - .5) * .06);
    col.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.computeVertexNormals();
  const ground = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({vertexColors: true, roughness: 1, flatShading: true}));
  ground.name = 'Colline di Genova';
  ground.receiveShadow = false;
  scene.add(ground);
  // case sui pendii: palazzi genovesi a gradoni, colori caldi, tetti in ardesia
  const palette = ['#e3a857', '#c8553d', '#e6b89c', '#d98c5f', '#f0d29a', '#b5653f', '#e8c27a', '#efe2c4', '#d4775a'];
  const N = 2600;
  const box = new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0);
  const houses = new THREE.InstancedMesh(box, new THREE.MeshStandardMaterial({roughness: .9}), N);
  const roofs = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0), new THREE.MeshStandardMaterial({color: '#5d5a5c', roughness: .8}), N);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  let n = 0;
  for (let tries = 0; n < N && tries < N * 6; tries++) {
    const th = (-75 + random() * 240), r = R0 + 10 + Math.pow(random(), .8) * (R1 - R0 - 60);
    if (landAt(th) < .9) continue;
    const b = map.metadata.bounds, px = Math.sin(th * Math.PI / 180) * r, pz = -Math.cos(th * Math.PI / 180) * r;
    if (px > b.minX - 15 && px < b.maxX + 15 && pz > b.minZ - 15 && pz < b.maxZ + 15) continue;   // niente case sopra la mappa OSM
    const t = (r - R0) / (R1 - R0);
    if (random() < t * .75) continue;              // più case in basso, più verde in alto
    const a = th * Math.PI / 180, x = Math.sin(a) * r, z = -Math.cos(a) * r;
    const w = 9 + random() * 14, d = 9 + random() * 12, h = 12 + random() * (t < .3 ? 26 : 16);
    const y = Math.min(hillH(x, z), hillH(x + 6, z + 6), hillH(x - 6, z - 6)) - 2;
    q.setFromAxisAngle(up, -a + (random() - .5) * .3);
    m.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(w, h, d));
    houses.setMatrixAt(n, m);
    houses.setColorAt(n, c.set(palette[Math.floor(random() * palette.length)]).offsetHSL(0, 0, (random() - .5) * .08));
    m.compose(new THREE.Vector3(x, y + h, z), q, new THREE.Vector3(w + .6, 1.2, d + .6));
    roofs.setMatrixAt(n, m);
    n++;
  }
  houses.count = roofs.count = n;
  houses.name = 'Case sulle colline';
  scene.add(houses, roofs);
}

function makeWater(scene) {
  const mat = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      clock: {value: 0}, deep: {value: new THREE.Color('#205e67')}, light: {value: new THREE.Color('#377f83')}
    }]),
    fog: true,
    vertexShader: `
      varying vec2 vXZ;
      #include <fog_pars_vertex>
      void main() {
        vec4 world=modelMatrix*vec4(position,1.);
        vXZ=world.xz;
        vec4 mvPosition=viewMatrix*world;
        gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader: `
      varying vec2 vXZ;
      uniform float clock;
      uniform vec3 deep;
      uniform vec3 light;
      #include <fog_pars_fragment>
      void main() {
        float a=sin(vXZ.x*.46 + vXZ.y*.51+clock*.84 + sin(vXZ.y*.73-clock*.4)*.65);
        float b=sin(vXZ.x*.27-vXZ.y*.79-clock*.96);
        float c=sin(vXZ.x*2.1+vXZ.y*3.6+clock*1.56+a*.33);
        float shimmer=pow(max(0.,a*b*.78+c*.22),8.);
        vec3 ink=mix(deep,light,.45+.24*a+.18*b);
        ink+=vec3(.65,.68,.51)*shimmer*.30;
        gl_FragColor=vec4(ink,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }
    `
  });
  const water = new THREE.Mesh(new THREE.PlaneGeometry(2600, 2600), mat);
  water.name = 'Bacino del Porto Antico';
  water.rotation.x = -Math.PI / 2;
  water.position.set(-190, -.9, 0);
  scene.add(water);
  return mat.uniforms.clock;
}

function panel(batch, frame, left, bottom, width, height, out, color, textureScale = 5) {
  const a = frame(left, bottom, out), b = frame(left + width, bottom, out);
  const c = frame(left + width, bottom + height, out), d = frame(left, bottom + height, out);
  batch.quad(a, d, c, b, color, [
    [left / textureScale, bottom / textureScale], [left / textureScale, (bottom + height) / textureScale],
    [(left + width) / textureScale, (bottom + height) / textureScale], [(left + width) / textureScale, bottom / textureScale]
  ]);
}
function faceFrame(a, b, sign) {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const tx = (b[0] - a[0]) / length, tz = (b[1] - a[1]) / length;
  const nx = sign * tz, nz = -sign * tx;
  return {
    length, nx, nz,
    at: (u, y, out) => [a[0] + tx * u + nx * out, y, a[1] + tz * u + nz * out]
  };
}
function shelf(batch, frame, x, y, w, h, out, color) {
  panel(batch, frame, x, y, w, h, out, color);
  batch.quad(frame(x, y + h, .005), frame(x, y + h, out), frame(x + w, y + h, out), frame(x + w, y + h, .005), color);
  batch.quad(frame(x, y, .005), frame(x + w, y, .005), frame(x + w, y, out), frame(x, y, out), color);
}
function arch(batch, frame, x, y, w, h, out, color, trim, ring = .12) {
  const spring = y + h - w / 2;
  const center = x + w / 2;
  const points = [[x, y], [x + w, y], [x + w, spring]];
  for (let j = 1; j <= 9; j++) {
    const angle = Math.PI * j / 9;
    points.push([center + Math.cos(angle) * w / 2, spring + Math.sin(angle) * w / 2]);
  }
  for (let j = 1; j < points.length - 1; j++) batch.tri([points[0], points[j], points[j+1]].map(p => frame(...p, out)), color);
  for (let j = 0; j < 9; j++) {
    const p = Math.PI * j / 9, q = Math.PI * (j + 1) / 9;
    const point = (a, r) => frame(center + Math.cos(a) * r, spring + Math.sin(a) * r, out + .018);
    batch.quad(point(p, w/2), point(q, w/2), point(q, w/2+ring), point(p, w/2+ring), trim);
  }
  panel(batch, frame, x - ring, y, ring, spring-y, out+.018, trim);
  panel(batch, frame, x + w, y, ring, spring-y, out+.018, trim);
}

function shutters(batches, frame, x, y, width, height, tone, fancy, balcony) {
  const solid = batches.solid;
  panel(solid, frame, x - .105, y - .09, width + .21, height + .20, .055, fancy ? '#f1c787' : '#a98f73');
  panel(batches.glass, frame, x, y, width, height, .071, '#282d2e');
  panel(batches.glass, frame, x + width * .55, y + height * .50, width * .39, height * .44, .084, '#477281');
  panel(solid, frame, x + width * .481, y, .045, height, .096, '#9f8c6a');
  panel(solid, frame, x, y + height * .50, width, .038, .096, '#74644d');
  const shutter = width * .31;
  for (const left of [x - shutter - .022, x + width + .022]) {
    panel(solid, frame, left, y, shutter, height, .097, tone);
    const groove = rgb(tone).clone().multiplyScalar(.59);
    if (y < 13) {
      for (let k = 1; k < 4; k++) panel(solid, frame, left + .04, y + k * height / 4, shutter - .08, .031, .105, groove);
    }
  }
  shelf(solid, frame, x - .17, y - .1, width + .34, .10, .21, '#d2b68f');
  if (balcony) {
    shelf(solid, frame, x - .44, y - .36, width + .88, .18, .76, '#b5a28c');
    panel(solid, frame, x - .42, y + .68, width + .84, .048, .70, '#433d32');
    for (let t = 0; t < 8; t++) panel(solid, frame, x - .40 + (width + .79) * t / 7, y - .18, .037, .9, .70, '#443c30');
  }
}

function entrance(batches, f, u, size, palace, arcade) {
  const trim = palace || arcade ? '#d8b989' : '#b89f82';
  arch(batches.solid, f, u - size / 2, .055, size, arcade ? 3.48 : 3.1, .056, arcade ? '#4a4941' : '#262f2c', trim, palace ? .24 : .11);
  if (!arcade) {
    panel(batches.solid, f, u - size * .47, .08, size * .94, 2.05, .078, palace ? '#675340' : '#574b39');
    for (let s = 1; s < 5; s++) panel(batches.solid, f, u - size / 2 + s * size / 5, .12, .028, 1.89, .087, '#3d3329');
    shelf(batches.solid, f, u - size * .63, .025, size * 1.26, .10, .45, '#898178');
  }
  if (arcade) {
    shelf(batches.solid, f, u - size / 2 - .13, 3.05, size + .26, .10, .22, '#c0a984');
  }
}

const named = value => String(value ?? '').toLowerCase();
function buildDistrict(batches, route) {
  const S = batches.solid;
  for (const b of map.buildings) {
    const ring = openRing(b.points);
    if (ring.length < 3 || Math.abs(signedArea(ring)) < 6) continue;
    const center = ring.reduce((sum, p) => [sum[0] + p[0] / ring.length, sum[1] + p[1] / ring.length], [0, 0]);
    const close = inLane(...center, 66, route);
    const middle = close || inLane(...center, 145, route);
    const palace = named(b.name).includes('palazzo san giorgio') || String(b.id).includes('1524226');
    const temple = named(b.name).includes('san pietro in banchi') || String(b.id).includes('820163935');
    const loggia = named(b.name).includes('loggia della mercanzia');
    const random = makeRandom((parseInt(String(b.id).replace(/\D/g, '').slice(-8), 10) || ring[0][0] * 19832) | 0);
    const minHeight = Math.max(0, Number(b.minHeight) || 0);
    const modelHeight = Number(b.height) || 0;
    const small = ['shed', 'kiosk', 'roof', 'service', 'garage'].includes(b.kind);
    const top = palace ? (modelHeight || 19.2) : temple ? (modelHeight || 17.8) : Math.max(minHeight + 2, modelHeight || (small ? 3.8 : 13.0 + random() * 10));
    const baseColor = palace ? '#e5bc86' : temple ? '#d8b5a3' : loggia ? '#d7c6aa' : colors[Math.floor(random() * colors.length)];
    const shutterColor = ['#374c44', '#536349', '#545548', '#355555', '#674735'][Math.floor(random() * 5)];
    const floorCount = range(Math.floor((top - minHeight - 3.9) / 3.1), 0, close ? 7 : 3);
    const floorHeight = (top - minHeight - 4) / Math.max(floorCount, 1);
    const courtyard = (b.holes || []).map(openRing);
    const sign = Math.sign(signedArea(ring));
    const outerBlocks = ring.map((p, i) => faceFrame(p, ring[(i + 1) % ring.length], sign));
    for (const [i, wall] of outerBlocks.entries()) {
      const {at: f, length: L} = wall;
      if (!(L > .2)) continue;
      const frontage = palace && wall.nx < -.48 && L > 6;
      const ecclesiastic = temple && wall.nz < -.65 && L > 4.5;
      const covered = close && inLane(...ring[i], 4.8, map.roads.find(r => named(r.name).includes('sottoripa') && r.covered)?.points || []);
      panel(batches.plaster, f, 0, minHeight, L, top - minHeight, 0, baseColor);
      shelf(S, f, 0, top - .1, L, .31, .22, palace ? '#d8b286' : '#a28771');
      if (close && minHeight < 1) {
        panel(batches.stone, f, 0, .01, L, Math.min(top - .01, temple ? 2.5 : .82), .012, palace ? '#e7d1ae' : '#b09e81', 6);
        if (palace || temple) {
          for (const corner of [.08, L - .48]) {
            panel(S, f, corner, .02, .40, top - .04, .048, '#b89064');
            for (let j=1; j<top; j+=.68) panel(S, f, corner, j, .40, .036, .06, '#876e55');
          }
        }
      }
      if (L < 2.1 || small || !middle) continue;
      const spans = Math.max(1, Math.round(L / (frontage ? 3.05 : close ? 2.7 : 4.4)));
      const pitch = L / (spans + .28);
      if (minHeight < 1 && close) {
        if (ecclesiastic || loggia) {
          const count = Math.max(1, Math.round(L / 3.6));
          for (let j=0;j<count;j++) {
            const u=L*(j+.5)/count;
            const span=Math.min(2.6,L*.64/count);
            arch(S,f,u-span/2,ecclesiastic?3.4:.15,span,ecclesiastic?3.4:5.4,.06,'#435051','#e6cfad',.22);
            if (ecclesiastic) entrance(batches,f,u,span,false,false);
          }
          shelf(S,f,0,ecclesiastic?7.04:5.95,L,.24,.32,'#decaaf');
        } else if (covered || frontage) {
          for (let j = 0; j < spans; j++) entrance(batches, f, pitch * (j + .64), pitch * .64, palace, covered);
        } else if (L > 5.5 && i % 2 === 0) {
          entrance(batches, f, L * .5, Math.min(2.05, L*.25), palace, false);
          const lightU = L * .5 + 1.39;
          panel(S, f, lightU, 2.28, .27, .33, .22, '#40352a');
          panel(batches.glow, f, lightU + .047, 2.34, .17, .22, .226, '#f0bd76');
        }
      }
      for (let level = 0; level < floorCount; level++) {
        const y = minHeight + 4.0 + level * floorHeight;
        if (ecclesiastic && y < 7.05) continue;
        if (frontage || temple || (close && level === 0)) shelf(S, f, 0, y - .40, L, .14, .18, palace ? '#bd8255' : '#aa8d73');
        for (let j = 0; j < spans; j++) {
          const center = (j + .64) * pitch;
          const w = Math.min(frontage ? 1.44 : 1.17, pitch * .56);
          const h = Math.min(2.13, floorHeight * .66);
          if (h < .38) continue;
          if (close && (y < 16 || frontage || ecclesiastic)) {
            shutters(batches, f, center - w / 2, y, w, h, shutterColor, frontage, j === 1 && level === 1 && random() > .69 && !temple);
          } else if (j % 2 === 0 || close) {
            panel(batches.glass, f, center-w/2, y, w, h, .035, '#625548');
          }
        }
      }
      if (frontage && L >= 12) {
        const y = Math.min(top - 4.2, Math.max(6, top * .57));
        arch(S, f, L * .5 - 1.34, y, 2.68, 3.64, .106, '#c99368', '#a15d47', .24);
        arch(S, f, L * .5 - 1.18, y + .12, 2.36, 3.34, .124, '#718774', '#dab07a', .08);
        const t = L * .5;
        S.tri([f(t-1.04,y+.5,.145), f(t+.85,y+.7,.145), f(t-.47,y+1.53,.145)], '#b58160');
        S.tri([f(t-.78,y+.52,.147), f(t+.94,y+.62,.147), f(t+.55,y+1.19,.147)], '#704b37');
        S.tri([f(t-.36,y+1.18,.151), f(t+.51,y+1.39,.151), f(t-.05,y+2.22,.151)], '#b4b68f');
        S.tri([f(t+.01,y+1.25,.155), f(t+.24,y+1.4,.155), f(t+.74,y+2.47,.155)], '#d6b67f');
      }
      if (ecclesiastic) {
        shelf(S,f,0,top-.13,L,.30,.39,'#e5cfac');
        const gable = [f(.045,top+.1,.051), f(L*.50,top+1.75,.051), f(L-.045,top+.1,.051)];
        S.tri(gable,'#dfc4ac');
        S.tri([f(L*.075,top+.21,.069),f(L*.50,top+1.52,.069),f(L*.925,top+.21,.069)],'#926d5c');
      }
    }
    for (const ring of courtyard) {
      const sign = -Math.sign(signedArea(ring));
      for (let i = 0; i < ring.length; i++) {
        const {at, length} = faceFrame(ring[i], ring[(i+1) % ring.length], sign);
        if (length > .1) panel(batches.plaster, at, 0, minHeight, length, top-minHeight, 0, baseColor);
      }
    }
    addRoof(batches, ring, courtyard, top + .15, small, random);
  }
}

function addRoof(batches, ring, holes, top, small, random) {
  const tint = ['#f2d2a7', '#cb9c83', '#ccac9a', '#dcb277', '#b99d88'][Math.floor(random() * 5)];
  if (small || holes.length || ring.length > 11 || Math.abs(signedArea(ring)) > 3800) {
    polygonMesh(batches.roof, ring, holes, top, tint);
    return;
  }
  const triangles = THREE.ShapeUtils.triangulateShape(xy(ring), []);
  const longest = ring.map((p, i) => ({p, q:ring[(i+1) % ring.length]}))
    .reduce((best, e) => Math.hypot(e.q[0] - e.p[0], e.q[1] - e.p[1]) > Math.hypot(best.q[0] - best.p[0], best.q[1] - best.p[1]) ? e : best);
  const length = Math.hypot(longest.q[0]-longest.p[0], longest.q[1]-longest.p[1]);
  const tx = (longest.q[0]-longest.p[0]) / length, tz = (longest.q[1]-longest.p[1]) / length;
  const localUv = ([x, y, z]) => [(x * tx + z * tz) / 8, (x * -tz + z * tx + y * .14) / 7];
  const height = point => {
    const d = Math.min(...ring.map((p, i) => Math.sqrt(proximitySq(...point, p, ring[(i+1)%ring.length]))));
    return top + Math.min(3.1, d * .5);
  };
  for (const ids of triangles) {
    const corners = ids.map(i=>ring[i]);
    const middle = corners.reduce((sum, p)=>[sum[0]+p[0]/3, sum[1]+p[1]/3], [0,0]);
    const center = [middle[0], height(middle), middle[1]];
    const lifted = corners.map(p=>[p[0], height(p), p[1]]);
    for (let i=0;i<3;i++) {
      const a = lifted[i], b = lifted[(i+1)%3];
      const vertices = [a, b, center];
      batches.roof.tri(vertices, tint, vertices.map(localUv));
    }
  }
}

function buildGround(batches, land) {
  polygonMesh(batches.stone, land, [], 0, '#e0d5bd');
  for (const [i, a] of map.coast.entries()) {
    const b = map.coast[i + 1];
    if (!b) break;
    const f = faceFrame(a, b, 1);
    if (f.length > .06) panel(batches.stone, f.at, 0, -1.7, f.length, 1.7, 0, '#9a9180', 4);
  }
  for (const a of map.areas || []) {
    const park = /(?:garden|park|grass|grassland|wood|recreation_ground)/.test(a.kind);
    if (!park && !['pedestrian', 'parking', 'square', 'marketplace'].includes(a.kind)) continue;
    polygonMesh(batches.stone, a.points, a.holes || [], .011, park ? '#8b9861' : a.name === 'Piazza Banchi' ? '#c1b9a6' : '#d9ceae');
  }
  for (const road of map.roads) {
    if (+road.layer > 0 || road.bridge) continue;
    const walking = ['steps', 'pedestrian', 'footway', 'path'].includes(road.kind);
    const routePart = ['Via al Ponte Reale', 'Piazza Banchi'].includes(road.name);
    const main = ['primary', 'secondary', 'tertiary'].includes(road.kind);
    if (!walking && !main) continue;
    const width = range(Number(road.width) || (main ? 6 : 2), 1.6, 9);
    for (let i = 0; i < road.points.length - 1; i++) {
      const {at: f, length} = faceFrame(road.points[i], road.points[i + 1], 1);
      if (length > .03) {
        const y = .016 + (i % 5) * .0007;
        const tint = routePart ? '#c8ba9f' : main ? '#a29b8e' : '#d6c6ac';
        batches.stone.quad(f(0, y, width / 2), f(length, y, width / 2), f(length, y, -width / 2), f(0, y, -width / 2), tint);
      }
    }
  }
}

function coneBetween(group, from, to, size1, size2, material, facets = 7) {
  const bottom = new THREE.Vector3(...from), top = new THREE.Vector3(...to);
  const vector = top.clone().sub(bottom);
  const object = new THREE.Mesh(new THREE.CylinderGeometry(size2, size1, vector.length(), facets), material);
  object.position.copy(bottom.addScaledVector(vector, .5));
  object.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), vector.normalize());
  object.castShadow = true;
  group.add(object);
  return object;
}
function makeBigo(scene) {
  if (!map.landmarks.bigo) return;
  const [x, z] = map.landmarks.bigo;
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  group.name = 'Bigo del Porto Antico';
  const frame = new THREE.MeshStandardMaterial({color:'#e9e2d3', roughness:.58});
  const rigging = new THREE.MeshStandardMaterial({color:'#5b5d55', roughness:.78});
  const hub = [[-4.8, 21, 8], [-9, 29, -5], [-4.9, 37, -10], [8, 31.6, -5], [15, 29, 2], [12, 21.5, 14]];
  const link = [0, 5, 1];
  for (let i=0;i<hub.length;i++) {
    const end = hub[i], start = link.map((p,axis) => p + (axis === 1 ? 0 : end[axis] * .075));
    coneBetween(group, [start[0] * .55, .4, start[2] * .55], end, .64, .36, frame);
    if (i > 0) coneBetween(group, end, hub[i-1], .043, .043, rigging, 4);
    coneBetween(group, [-end[0] * .48, .7, -end[2] * .58], end, .056, .056, rigging, 4);
  }
  const deck = new THREE.Mesh(new THREE.CylinderGeometry(8.6, 8.7, .68, 20), frame);
  deck.position.y = -.12;
  group.add(deck);
  const lift = new THREE.Mesh(new THREE.CylinderGeometry(2.15, 2.25, 1.6, 16), new THREE.MeshStandardMaterial({color:'#728484', metalness:.35,roughness:.35}));
  lift.position.set(-9, 9, -5);
  group.add(lift);
  coneBetween(group, [-9, 9, -5], hub[1], .035, .035, rigging);
  scene.add(group);
}

function makeChurchDome(scene) {
  if(!map.landmarks.sanPietro) return;
  const [x,z] = map.landmarks.sanPietro;
  const church = new THREE.Group();
  church.position.set(x,17.8,z+6.3);
  church.name = 'Cupola di San Pietro in Banchi';
  const stone = new THREE.MeshStandardMaterial({color: '#b7a590', roughness: .84});
  const slate = new THREE.MeshStandardMaterial({color: '#647c78', roughness: .72});
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(3.5, 3.8, 1.9, 8),stone);
  tower.position.y=.9;
  const dome = new THREE.Mesh(new THREE.SphereGeometry(3.64, 16, 8, 0, Math.PI*2, 0, Math.PI*.5),slate);
  dome.position.y=1.85;
  dome.scale.y=.86;
  const lantern = new THREE.Mesh(new THREE.CylinderGeometry(.4,.55,.83,8),stone);
  lantern.position.y=5.25;
  const finial = new THREE.Mesh(new THREE.ConeGeometry(.56,.6,8),slate);
  finial.position.y=5.85;
  const rail = [new THREE.Mesh(new THREE.BoxGeometry(.09,.76,.09),slate),new THREE.Mesh(new THREE.BoxGeometry(.43,.09,.09),slate)];
  rail[0].position.y=6.4; rail[1].position.y=6.47;
  church.add(tower,dome,lantern,finial,...rail);
  church.traverse(mesh=>{ if(mesh.isMesh) mesh.castShadow=mesh.receiveShadow=true; });
  scene.add(church);
}

function makeDetails(scene, land, blockers) {
  const group = new THREE.Group();
  group.name = 'Dettagli del porto e delle piazze';
  scene.add(group);
  const cast = (geometry, material, x, y, z) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };
  const paint = (color, roughness = .81) => new THREE.MeshStandardMaterial({color, roughness});
  const pier = paint('#474742');
  const glass = new THREE.MeshStandardMaterial({color:'#e7bd7a', emissive:'#e79d46', emissiveIntensity:.29});
  const timber = paint('#87664b'), crateFace = paint('#b48a5c'), band = paint('#5d574a');
  const cloth = ['#cdb996','#975047','#d0ae74'].map(color => new THREE.MeshStandardMaterial({color, roughness:.94, side:THREE.DoubleSide}));
  const crates = [[-69,-52],[-67.9,-52.1],[-12,-54],[-13.35,-54.1],[97.6,-9],[89.8,-32]];
  for (const [i,p] of crates.entries()) {
    if (!inside(...p,land) || blockers(...p,.7)) continue;
    const height = .62 + (i%3)*.11;
    const crate = cast(new THREE.BoxGeometry(1.06,height,.82), crateFace,p[0],height * .5,p[1]);
    crate.rotation.y = i * .21;
    for (const h of [.09,height-.12]) {
      const rim = cast(new THREE.BoxGeometry(1.09,.1,.85), timber,p[0],h,p[1]);
      rim.rotation.y = crate.rotation.y;
    }
    if (i % 2 === 0) {
      const barrel = cast(new THREE.CylinderGeometry(.39,.36,.92,12),timber,p[0] + 1.07,.46,p[1] + .37);
      for (const h of [.18,.73]) cast(new THREE.CylinderGeometry(.403,.403,.083,12),band,barrel.position.x,h,barrel.position.z);
    }
  }
  for (const p of [[-78,-67],[-85,-51],[-90,-30],[-95,-13]]) {
    if (!inside(...p,land) || blockers(...p,.23)) continue;
    cast(new THREE.CylinderGeometry(.22,.29,.61,12),pier,p[0],.31,p[1]);
    cast(new THREE.CylinderGeometry(.28,.26,.14,12),pier,p[0],.65,p[1]);
  }
  for (const p of [[-68,-31],[-29,-33],[16,-35],[80,-25],[95,-12],[104,-19]]) {
    if (!inside(...p,land) || blockers(...p,.27)) continue;
    cast(new THREE.CylinderGeometry(.055,.12,3.1,8),pier,p[0],1.55,p[1]);
    cast(new THREE.CylinderGeometry(.19,.23,.44,6),glass,p[0],3.15,p[1]);
    cast(new THREE.ConeGeometry(.29,.25,6),pier,p[0],3.49,p[1]);
    cast(new THREE.CylinderGeometry(.19,.24,.35,8),pier,p[0],.17,p[1]);
  }
  for (const [i,p] of [[-51,-28],[-47,-29],[96.8,-11.2]].entries()) {
    if (!inside(...p,land) || blockers(...p,1.0)) continue;
    for (const k of [-1,1]) {
      for (const j of [-1,1]) cast(new THREE.BoxGeometry(.09,2.7,.09),timber,p[0]+k*.94,1.35,p[1]+j*.69);
    }
    const tent = new THREE.BufferGeometry();
    tent.setAttribute('position',new THREE.Float32BufferAttribute([
      -.98,2.55,-.73, .98,2.55,-.73, .98,2.94,0, -.98,2.94,0,
      -.98,2.94,0, .98,2.94,0, .98,2.55,.73, -.98,2.55,.73
    ],3));
    tent.setIndex([0,1,2,0,2,3,4,5,6,4,6,7]);
    tent.computeVertexNormals();
    cast(tent,cloth[i % cloth.length],p[0],0,p[1]);
    cast(new THREE.BoxGeometry(1.67,.11,.65),timber,p[0],1.06,p[1] + .05);
  }
}

function makeVegetation(scene, treeLocations) {
  if (!treeLocations.length) return;
  const branch = new THREE.MeshStandardMaterial({color: '#645543', roughness: .9});
  const foliage = new THREE.MeshStandardMaterial({color: '#86975e', roughness: .94});
  const trunkMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(.10, .22, 2.65, 7), branch, treeLocations.length);
  const canopy = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 2), foliage, treeLocations.length * 3);
  const dummy = new THREE.Object3D();
  const rand = makeRandom(5439);
  for (const [index, [x, z]] of treeLocations.entries()) {
    const scale = .7 + rand() * .71;
    dummy.position.set(x, 1.32 * scale, z);
    dummy.scale.setScalar(scale);
    dummy.rotation.set(0,rand() * 5,0);
    dummy.updateMatrix();
    trunkMesh.setMatrixAt(index, dummy.matrix);
    for(let i=0;i<3;i++) {
      dummy.position.set(x + (i-1)*scale*.93, (2.9 + rand() *.8) * scale, z + (rand()-.5) *.92);
      dummy.scale.set((1.29+rand()*.69) * scale, (1.04+rand()*.83) * scale, (1.22+rand()*.63) * scale);
      dummy.rotation.set(rand()*.3,rand() * 5,rand()*.3);
      dummy.updateMatrix();
      const instance = index * 3 + i;
      canopy.setMatrixAt(instance,dummy.matrix);
      canopy.setColorAt(instance, rgb(['#c9c489','#c7be82','#929e74'][i]));
    }
  }
  trunkMesh.castShadow = canopy.castShadow = true;
  trunkMesh.receiveShadow = canopy.receiveShadow = true;
  scene.add(trunkMesh,canopy);
  return [trunkMesh, canopy];
}

export function createWorld(scene) {
  scene.fog = new THREE.FogExp2(hazeTint, .0009);
  scene.background = new THREE.Color(hazeTint);
  makeSky(scene);
  makeHills(scene);
  const waterClock = makeWater(scene);

  const daylight = new THREE.HemisphereLight('#e5f1ff', '#b18e71', 1.78);
  const sun = new THREE.DirectionalLight(sunTint, 3.2);
  sun.position.set(-142, 77, 29);
  sun.target.position.set(10, 1, -31);
  sun.castShadow = true;
  sun.shadow.mapSize.set(window.matchMedia('(pointer: coarse)').matches ? 1024 : 2048, window.matchMedia('(pointer: coarse)').matches ? 1024 : 2048);
  Object.assign(sun.shadow.camera,{near: 1, far: 290, left: -123, right: 92, top: 84, bottom: -86});
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias = -.00032;
  sun.shadow.normalBias = .095;
  const bounce = new THREE.DirectionalLight('#c8deeb', .37);
  bounce.position.set(45, 36, -80);
  scene.add(daylight, sun, sun.target, bounce);

  const bounds = map.metadata.bounds;
  const land = coastPolygon();
  const collisionCells = new Map();
  const tile = 32;
  const cell = (x,z)=>x+':'+z;
  for (const b of map.buildings) {
    if (b.minHeight > 2.65 || b.kind === 'roof' || openRing(b.points).length < 3) continue;
    const xs = b.points.map(p=>p[0]), zs = b.points.map(p=>p[1]);
    const [minX,maxX,minZ,maxZ] = [Math.min(...xs),Math.max(...xs),Math.min(...zs),Math.max(...zs)];
    for(let xi=Math.floor((minX-1)/tile);xi<=Math.floor((maxX+1)/tile);xi++){
      for(let zi=Math.floor((minZ-1)/tile);zi<=Math.floor((maxZ+1)/tile);zi++){
        const key=cell(xi,zi);
        if(!collisionCells.has(key))collisionCells.set(key,[]);
        collisionCells.get(key).push(b);
      }
    }
  }
  function cameraBlocked(x,z,radius=.3) {
    for (const b of collisionCells.get(cell(Math.floor(x/tile), Math.floor(z/tile))) || []) {
      const loop = b.points;
      const insideHole = b.holes?.some(h=>inside(x,z,h) && !edgeClose(x,z,h,radius));
      if (!insideHole && (inside(x,z,loop) || (radius > 0 && edgeClose(x,z,loop,radius)))) return true;
    }
    return false;
  }

  function blocked(x,z,radius=.3) {
    if(x-radius<bounds.minX||x+radius>bounds.maxX||z-radius<bounds.minZ||z+radius>bounds.maxZ) return true;
    if(!inside(x,z,land) || (radius > 0 && edgeClose(x,z,map.coast,radius))) return true;
    return cameraBlocked(x,z,radius);
  }

  const materials = worldMaterials();
  const ground = new Surface(materials.paving, 'Molo, piazze e pavimentazione');
  const batches = Object.fromEntries(Object.entries(materials).map(([id,material]) => [id,new Surface(material,id)]));
  buildGround({stone:ground}, land);
  buildDistrict(batches, map.landmarks.route || [map.landmarks.start,map.landmarks.goal]);
  ground.mesh(scene, false);
  for (const [id, batch] of Object.entries(batches)) batch.mesh(scene, id !== 'glass' && id !== 'glow');
  makeBigo(scene);
  makeChurchDome(scene);
  makeDetails(scene, land, cameraBlocked);
  const treeLocations = (map.trees || []).filter(p=>inside(...p,land)&&!cameraBlocked(...p,.5));
  const placeholderTrees = makeVegetation(scene, treeLocations) || [];

  return {
    map,
    trees: {locations: treeLocations, placeholders: placeholderTrees},
    groundAt: () => 0,
    blocked,
    cameraBlocked,
    update: (_dt, seconds) => { waterClock.value = seconds; }
  };
}
