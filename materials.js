import * as THREE from './vendor/three.module.js';

export function makeRandom(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function paintedTexture(paint, {color = true, size = 512, seed = 81} = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  paint(ctx, size, makeRandom(seed));
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
}

function speckle(ctx, size, random, count, strength = 6) {
  for (let i = 0; i < count; i++) {
    const tone = random() > .53 ? 255 : 35;
    ctx.fillStyle = 'rgba(' + tone + ',' + tone + ',' + tone + ',' + random() * .16 + ')';
    ctx.fillRect(random() * size, random() * size, random() * strength + .3, random() * strength + .3);
  }
}

function plaster(ctx, size, random) {
  ctx.fillStyle = '#ded0b7';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 165; i++) {
    const x = random() * size, y = random() * size, r = 8 + random() * 92;
    const ink = random() > .48 ? '255,241,215' : '86,64,46';
    const fill = ctx.createRadialGradient(x, y, 0, x, y, r);
    fill.addColorStop(0, 'rgba(' + ink + ',.17)');
    fill.addColorStop(1, 'rgba(' + ink + ',0)');
    ctx.fillStyle = fill;
    ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  speckle(ctx, size, random, 12500, 3);
}

function stone(ctx, size, random, paving = false) {
  ctx.fillStyle = paving ? '#808079' : '#59564d';
  ctx.fillRect(0, 0, size, size);
  const rows = paving ? 16 : 12;
  const step = size / rows;
  const block = size / (paving ? 12 : 8);
  for (let row = 0; row < rows; row++) {
    const dy = row * step;
    const shift = (row % 2) * block * .56 + random() * 13;
    for (let i = -1; i * block < size; i++) {
      const sx = i * block + shift;
      const length = block - 2.5;
      const tone = paving ? 130 + Math.floor(random() * 22) : 118 + Math.floor(random() * 48);
      ctx.fillStyle = 'rgb(' + (tone + 8) + ',' + (tone + 5) + ',' + tone + ')';
      ctx.beginPath();
      ctx.roundRect(sx + 1.4, dy + 1.5, length, step - 2.5, 3.1);
      ctx.fill();
      ctx.strokeStyle = paving ? 'rgba(255,240,196,.08)' : 'rgba(255,240,196,.20)';
      ctx.beginPath();
      ctx.moveTo(sx + 4, dy + 3);
      ctx.lineTo(sx + length - 2, dy + 3);
      ctx.stroke();
      ctx.strokeStyle = paving ? 'rgba(30,28,25,.11)' : 'rgba(30,28,25,.28)';
      ctx.beginPath();
      ctx.moveTo(sx + 4, dy + step - 3);
      ctx.lineTo(sx + length - 2, dy + step - 3);
      ctx.stroke();
    }
  }
  speckle(ctx, size, random, 7200, 5);
}

function tiles(ctx, size, random) {
  ctx.fillStyle = '#6a3e2c';
  ctx.fillRect(0, 0, size, size);
  for (let y = 0; y < 16; y++) {
    for (let x = -1; x < 26; x++) {
      const sx = x * 20.48 + (y % 2) * 10.24;
      const sy = y * 32;
      const tone = 131 + Math.floor(random() * 64);
      const gradient = ctx.createLinearGradient(sx, 0, sx + 19, 0);
      gradient.addColorStop(0, 'rgb(' + tone + ',76,47)');
      gradient.addColorStop(.45, 'rgb(' + (tone + 22) + ',110,73)');
      gradient.addColorStop(1, 'rgb(' + (tone - 37) + ',53,35)');
      ctx.fillStyle = gradient;
      ctx.fillRect(sx + 1, sy + 1.6, 19, 30);
      ctx.fillStyle = 'rgba(54,31,24,.35)';
      ctx.fillRect(sx + 2, sy + 28.2, 17.5, 2.8);
    }
  }
  speckle(ctx, size, random, 4800, 4);
}

export function worldMaterials() {
  const plasterMap = paintedTexture(plaster);
  const stoneMap = paintedTexture(stone, {seed: 6672});
  const pavingMap = paintedTexture((ctx, size, random) => stone(ctx, size, random, true), {seed: 289});
  const roofMap = paintedTexture(tiles, {seed: 1548});
  return {
    plaster: new THREE.MeshStandardMaterial({map: plasterMap, vertexColors: true, roughness: .9, side: THREE.DoubleSide}),
    stone: new THREE.MeshStandardMaterial({map: stoneMap, vertexColors: true, roughness: .95, side: THREE.DoubleSide}),
    paving: new THREE.MeshStandardMaterial({map: pavingMap, vertexColors: true, roughness: .96, side: THREE.DoubleSide}),
    roof: new THREE.MeshStandardMaterial({map: roofMap, vertexColors: true, roughness: .93, side: THREE.DoubleSide}),
    solid: new THREE.MeshStandardMaterial({vertexColors: true, roughness: .88, side: THREE.DoubleSide}),
    glass: new THREE.MeshStandardMaterial({vertexColors: true, roughness: .48, metalness: .15, side: THREE.DoubleSide}),
    glow: new THREE.MeshStandardMaterial({vertexColors: true, emissive: '#b57732', emissiveIntensity: .35, side: THREE.DoubleSide})
  };
}
