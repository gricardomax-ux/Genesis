/** Peças para modelar corpos, bichos e construções por código, com formas arredondadas. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Um anel do tubo: centro (x, y, z) e raios (largura e profundidade). */
export type Anel = [x: number, y: number, z: number, largo: number, fundo?: number];

/**
 * Tubo arredondado que passa pelos anéis, fechado nas pontas. É a base de braços, pernas, troncos,
 * chifres, postes... Com `rasgo`, a última borda fica irregular (barra de couro ou de palha).
 */
export function tubo(aneis: Anel[], lados = 8, rasgo = 0, aberto = false): THREE.BufferGeometry {
  const pos: number[] = [];
  const idx: number[] = [];
  const t = new THREE.Vector3();
  const lado = new THREE.Vector3();
  const outro = new THREE.Vector3();
  const n = aneis.length;
  // Medida em metros (volta e comprido), para o veio do material correr ao longo da peça.
  const medida: number[] = [];
  let comprido = 0;
  let grosso = 0;
  for (const r of aneis) grosso = Math.max(grosso, (r[3] + (r[4] ?? r[3])) / 2);
  aneis.forEach(([x, y, z, largo, fundo = largo], i) => {
    const a = aneis[Math.max(0, i - 1)];
    const b = aneis[Math.min(n - 1, i + 1)];
    t.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
    lado.set(1, 0, 0);
    if (Math.abs(t.x) > 0.8) lado.set(0, 0, 1);
    outro.crossVectors(t, lado).normalize();
    lado.crossVectors(outro, t).normalize();
    if (i) comprido += Math.hypot(x - a[0], y - a[1], z - a[2]);
    for (let k = 0; k < lados; k++) {
      const ang = (k / lados) * Math.PI * 2;
      const c = Math.cos(ang) * largo;
      const s = Math.sin(ang) * fundo;
      medida.push((k / lados) * Math.PI * 2 * grosso, comprido);
      const solto = i === n - 1 ? rasgo * (((k * 7) % 5) / 5 - 0.4) : 0;
      pos.push(
        x + lado.x * c + outro.x * s + t.x * solto,
        y + lado.y * c + outro.y * s + t.y * solto,
        z + lado.z * c + outro.z * s + t.z * solto,
      );
    }
  });
  for (let i = 0; i < n - 1; i++)
    for (let k = 0; k < lados; k++) {
      const a = i * lados + k;
      const b = i * lados + ((k + 1) % lados);
      idx.push(a, b, a + lados, b, b + lados, a + lados);
    }
  if (!aberto) {
    for (const [i, frente] of [
      [0, false],
      [n - 1, true],
    ] as const) {
      const c = pos.length / 3;
      pos.push(aneis[i][0], aneis[i][1], aneis[i][2]);
      medida.push(0, i ? comprido + grosso : -grosso);
      for (let k = 0; k < lados; k++) {
        const a = i * lados + k;
        const b = i * lados + ((k + 1) % lados);
        if (frente) idx.push(a, b, c);
        else idx.push(b, a, c);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const s = g.toNonIndexed();
  const volta = Math.PI * 2 * grosso;
  const m = new Float32Array(idx.length * 2);
  for (let k = 0; k < idx.length; k += 3) {
    const u = [0, 1, 2].map((q) => medida[idx[k + q] * 2]);
    const maior = Math.max(...u);
    for (let q = 0; q < 3; q++) {
      // Na emenda, a volta continua em vez de voltar ao zero.
      m[(k + q) * 2] = maior - u[q] > volta / 2 ? u[q] + volta : u[q];
      m[(k + q) * 2 + 1] = medida[idx[k + q] * 2 + 1];
    }
  }
  s.userData.medida = m;
  return s;
}

/** Bola achatada, já no lugar. */
export function bola(
  [x, y, z]: [number, number, number],
  [rx, ry, rz]: [number, number, number],
  lados = 10,
): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, lados, Math.max(4, Math.round(lados * 0.7)));
  g.scale(rx, ry, rz);
  g.translate(x, y, z);
  g.computeVertexNormals();
  g.deleteAttribute('uv');
  return g.toNonIndexed();
}

/** Fica só com os triângulos cujo centro passa no teste. */
export function recortar(
  g: THREE.BufferGeometry,
  fica: (x: number, y: number, z: number) => boolean,
): THREE.BufferGeometry {
  const p = g.getAttribute('position');
  const n = g.getAttribute('normal');
  const pos: number[] = [];
  const nor: number[] = [];
  for (let i = 0; i < p.count; i += 3) {
    const m = [0, 0, 0];
    for (let k = 0; k < 3; k++) {
      m[0] += p.getX(i + k) / 3;
      m[1] += p.getY(i + k) / 3;
      m[2] += p.getZ(i + k) / 3;
    }
    if (!fica(m[0], m[1], m[2])) continue;
    for (let k = 0; k < 3; k++) {
      pos.push(p.getX(i + k), p.getY(i + k), p.getZ(i + k));
      nor.push(n.getX(i + k), n.getY(i + k), n.getZ(i + k));
    }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return out;
}

/** Move cada vértice com uma função (para puxar queixo, corcova, mechas...). */
export function moldar(g: THREE.BufferGeometry, f: (v: THREE.Vector3) => void): THREE.BufferGeometry {
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    f(v);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  return g;
}

/** Atributo igual em todos os vértices. */
export function constante(g: THREE.BufferGeometry, nome: string, valores: number[]): THREE.BufferGeometry {
  const n = g.getAttribute('position').count;
  const a = new Float32Array(n * valores.length);
  for (let i = 0; i < n; i++) a.set(valores, i * valores.length);
  return g.setAttribute(nome, new THREE.BufferAttribute(a, valores.length));
}

export function corDe(g: THREE.BufferGeometry, nome: string, cor: string): THREE.BufferGeometry {
  const c = new THREE.Color(cor);
  return constante(g, nome, [c.r, c.g, c.b]);
}

export const juntar = (l: THREE.BufferGeometry[]): THREE.BufferGeometry => mergeGeometries(l)!;
