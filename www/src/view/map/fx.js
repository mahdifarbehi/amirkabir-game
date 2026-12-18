// Soft effects: one particle cloud (dust, smoke, sparks), the haze that veils towns the government does
// not hold, drifting cloud shadows, and flat rings for selection and reachable towns. All calm, no gore.
import * as THREE from 'three';
import { PAL } from '../palette.js';
import { T, rgb } from './builder.js';

const N = 260;
export function createParticles() {
  const pos = new Float32Array(N * 3), col = new Float32Array(N * 4), size = new Float32Array(N);
  const vel = new Float32Array(N * 3), life = new Float32Array(N), span = new Float32Array(N), base = new Float32Array(N * 5);   // r,g,b,a,size
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 4));
  geo.setAttribute('size', new THREE.BufferAttribute(size, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uScale: { value: 400 } }, transparent: true, depthWrite: false,
    vertexShader: 'attribute float size; attribute vec4 color; varying vec4 vC; uniform float uScale; void main(){ vC=color; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_PointSize=max(1.0,size*uScale/-mv.z); gl_Position=projectionMatrix*mv; }',
    fragmentShader: 'varying vec4 vC; void main(){ float d=length(gl_PointCoord-0.5); float a=smoothstep(0.5,0.12,d)*vC.a; if(a<0.01) discard; gl_FragColor=vec4(vC.rgb,a); \n#include <colorspace_fragment>\n }',
  });
  const points = new THREE.Points(geo, mat); points.frustumCulled = false; points.renderOrder = 5;
  let head = 0, alive = 0;
  const emitters = new Map();
  const KIND = {
    dust:  { c: rgb(PAL.sand), a: 0.6, s: 1.3, up: 0.5, spread: 1.1, life: 1.3 },
    smoke: { c: rgb(PAL.rockDeep), a: 0.38, s: 1.1, up: 0.9, spread: 0.2, life: 2.6 },
    flash: { c: rgb(PAL.goldLight), a: 0.95, s: 0.7, up: 0.2, spread: 0.9, life: 0.28 },
    spark: { c: rgb(PAL.goldLight), a: 0.95, s: 0.32, up: 1.9, spread: 1.0, life: 1.0 },
    puff:  { c: rgb(PAL.plaster), a: 0.6, s: 0.8, up: 0.5, spread: 0.6, life: 0.9 },
    mist:  { c: rgb(PAL.haze), a: 0.55, s: 3.2, up: 1.2, spread: 2.4, life: 1.8 },
  };
  function one(kind, x, y, z, k = 1, tint = null, sk = 1) {
    const K = KIND[kind] || KIND.dust, i = head; head = (head + 1) % N;
    pos[i * 3] = x + (Math.random() - 0.5) * K.spread * k; pos[i * 3 + 1] = y + Math.random() * 0.3; pos[i * 3 + 2] = z + (Math.random() - 0.5) * K.spread * k;
    vel[i * 3] = (Math.random() - 0.5) * K.spread * 0.8; vel[i * 3 + 1] = K.up * (0.6 + Math.random() * 0.8); vel[i * 3 + 2] = (Math.random() - 0.5) * K.spread * 0.8;
    const c = tint || K.c;
    base[i * 5] = c[0]; base[i * 5 + 1] = c[1]; base[i * 5 + 2] = c[2]; base[i * 5 + 3] = K.a; base[i * 5 + 4] = K.s * sk * (0.7 + Math.random() * 0.6);
    life[i] = span[i] = K.life * (0.7 + Math.random() * 0.6);
  }
  return {
    points,
    // k spreads the burst out, sk scales the puffs themselves
    burst(kind, x, y, z, n, k = 1, tint = null, sk = 1) { for (let i = 0; i < n; i++) one(kind, x, y, z, k, tint, sk); },
    setEmitter(key, x, y, z, kind, rate) { emitters.set(key, { x, y, z, kind, rate, acc: 0 }); },
    clearEmitters(prefix) { for (const k of [...emitters.keys()]) if (!prefix || k.startsWith(prefix)) emitters.delete(k); },
    busy() { return alive > 0 || emitters.size > 0; },
    update(dt, pxScale) {
      mat.uniforms.uScale.value = pxScale;
      for (const e of emitters.values()) { e.acc += e.rate * dt; while (e.acc >= 1) { e.acc -= 1; one(e.kind, e.x, e.y, e.z); } }
      alive = 0;
      for (let i = 0; i < N; i++) {
        if (life[i] <= 0) { if (col[i * 4 + 3] !== 0) col[i * 4 + 3] = 0; continue; }
        life[i] -= dt; alive++;
        const t = Math.max(0, life[i] / span[i]);
        pos[i * 3] += vel[i * 3] * dt; pos[i * 3 + 1] += vel[i * 3 + 1] * dt; pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
        col[i * 4] = base[i * 5]; col[i * 4 + 1] = base[i * 5 + 1]; col[i * 4 + 2] = base[i * 5 + 2];
        col[i * 4 + 3] = base[i * 5 + 3] * Math.min(1, t * 2.2) * Math.min(1, (1 - t) * 8);
        size[i] = base[i * 5 + 4] * (1.6 - 0.6 * t);
      }
      geo.attributes.position.needsUpdate = geo.attributes.color.needsUpdate = geo.attributes.size.needsUpdate = true;
    },
    dispose() { geo.dispose(); mat.dispose(); },
  };
}

// Vertex-alpha template mesh helper (haze mounds, cloud shadows).
function alphaGeo(t, colour, alphaLo, alphaHi) {
  const n = t.n, pos = new Float32Array(t.pos), col = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const y = Math.min(1, t.pos[i * 3 + 1]);
    col[i * 4] = colour[0]; col[i * 4 + 1] = colour[1]; col[i * 4 + 2] = colour[2]; col[i * 4 + 3] = alphaLo + (alphaHi - alphaLo) * y;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 4));
  return g;
}
// The veil over a town the government does not hold: a low, soft lid of haze in the shape of the wall
// (all towns share the same rounded square), instanced: one draw call for all of them.
function veilGeo(colour) {
  const n = 32, rings = [[0.995, 0.0, 0.0], [0.975, 0.5, 0.4], [0.86, 0.92, 0.52], [0.5, 1.0, 0.58], [0, 1.0, 0.6]];
  const pos = [], col = [];
  const P = (a, k) => { const c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a)), r = rings[k][0] / Math.pow(c ** 4 + s ** 4, 0.25); pos.push(Math.cos(a) * r, rings[k][1], Math.sin(a) * r); col.push(colour[0], colour[1], colour[2], rings[k][2]); };
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2;
    for (let k = 0; k < rings.length - 1; k++) { P(a0, k); P(a1, k + 1); P(a1, k); if (rings[k + 1][0] > 0) { P(a0, k); P(a0, k + 1); P(a1, k + 1); } }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(col), 4));
  return g;
}
export function createHaze(cap) {
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, fog: true });
  const mesh = new THREE.InstancedMesh(veilGeo(rgb(PAL.haze)), mat, cap);
  mesh.count = 0; mesh.frustumCulled = false; mesh.renderOrder = 3;
  const lift = new THREE.Mesh(mesh.geometry, mat.clone()); lift.visible = false; lift.renderOrder = 4;          // the one that lifts on capture
  return { mesh, lift };
}
export function createClouds() {
  const g = alphaGeo(T.mist, rgb(PAL.shadowTint), 0.0, 0.2);
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, depthTest: false, fog: false });
  const mesh = new THREE.InstancedMesh(g, mat, 5); mesh.frustumCulled = false; mesh.renderOrder = 2;
  return mesh;
}
// Flat ring used for selection and for towns an army can reach.
export function ringGeometry(inner = 0.86) {
  const n = 40, pos = new Float32Array(n * 18);
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2, o = i * 18;
    const p = (k, a, r) => { pos[o + k * 3] = Math.cos(a) * r; pos[o + k * 3 + 1] = 0; pos[o + k * 3 + 2] = Math.sin(a) * r; };
    p(0, a0, inner); p(1, a1, 1); p(2, a0, 1); p(3, a0, inner); p(4, a1, inner); p(5, a1, 1);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  return g;
}
