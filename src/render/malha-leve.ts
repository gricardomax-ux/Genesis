/** Deixa as malhas mais leves para a placa de vídeo. */
import * as THREE from 'three';

type Atributos = [nome: string, dados: Float32Array, tam: number][];

function atributosDe(g: THREE.BufferGeometry): Atributos {
  return Object.entries(g.attributes)
    .filter(([, a]) => !(a as THREE.InstancedBufferAttribute).isInstancedBufferAttribute)
    .map(([nome, a]) => [nome, a.array as Float32Array, a.itemSize]);
}

/**
 * Junta os vértices idênticos: cada ponto passa uma vez só pela placa de vídeo, e não uma vez por
 * triângulo. O desenho fica exatamente igual. Atributos por instância continuam os mesmos.
 */
export function indexar(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const pos = g.getAttribute('position');
  if (!pos || g.index || !pos.count) return g;
  const at = atributosDe(g);
  if (at.some(([, d]) => !(d instanceof Float32Array))) return g;
  const n = pos.count;
  let cabem = 16;
  while (cabem < n * 2) cabem *= 2;
  const tabela = new Int32Array(cabem).fill(-1);
  const bits = at.map(([, d]) => {
    // Zero negativo e positivo são o mesmo ponto.
    for (let k = 0; k < d.length; k++) if (d[k] === 0) d[k] = 0;
    return new Uint32Array(d.buffer, d.byteOffset, d.length);
  });
  const indice = new Uint32Array(n);
  const fica: number[] = [];
  for (let v = 0; v < n; v++) {
    let h = 2166136261;
    at.forEach(([, , t], a) => {
      for (let k = 0; k < t; k++) {
        h = Math.imul(h ^ bits[a][v * t + k], 16777619);
        h ^= h >>> 15;
      }
    });
    let lugar = (h >>> 0) & (cabem - 1);
    for (;;) {
      const q = tabela[lugar];
      if (q < 0) {
        tabela[lugar] = fica.length;
        indice[v] = fica.length;
        fica.push(v);
        break;
      }
      const outro = fica[q];
      const igual = at.every(([, , t], a) => {
        for (let k = 0; k < t; k++) if (bits[a][v * t + k] !== bits[a][outro * t + k]) return false;
        return true;
      });
      if (igual) {
        indice[v] = q;
        break;
      }
      lugar = (lugar + 1) & (cabem - 1);
    }
  }
  const s = new THREE.BufferGeometry();
  for (const [nome, a] of Object.entries(g.attributes))
    if ((a as THREE.InstancedBufferAttribute).isInstancedBufferAttribute) s.setAttribute(nome, a);
  for (const [nome, d, t] of at) {
    const novo = new Float32Array(fica.length * t);
    fica.forEach((v, k) => {
      for (let q = 0; q < t; q++) novo[k * t + q] = d[v * t + q];
    });
    s.setAttribute(nome, new THREE.BufferAttribute(novo, t));
  }
  s.setIndex(new THREE.BufferAttribute(fica.length < 65536 ? new Uint16Array(indice) : indice, 1));
  return s;
}

/**
 * Versão para ver de longe: os pontos que caem no mesmo cubinho de lado `celula` (m) viram um só, e os
 * triângulos que somem saem. `partes`: atributos que dizem de que parte o ponto é (não se misturam).
 */
export function simplificar(
  g: THREE.BufferGeometry,
  celula: number,
  partes: string[] = [],
): THREE.BufferGeometry {
  const fonte = g.index ? g.toNonIndexed() : g;
  const pos = fonte.getAttribute('position');
  const donos = new Map<string, number>();
  const de = new Int32Array(pos.count);
  const chaves = partes.map((p) => fonte.getAttribute(p));
  for (let v = 0; v < pos.count; v++) {
    let c = `${Math.round(pos.getX(v) / celula)},${Math.round(pos.getY(v) / celula)},${Math.round(pos.getZ(v) / celula)}`;
    for (const a of chaves) for (let k = 0; k < a.itemSize; k++) c += `,${a.getComponent(v, k).toFixed(3)}`;
    const d = donos.get(c);
    if (d === undefined) donos.set(c, v);
    de[v] = d ?? v;
  }
  const at = atributosDe(fonte);
  const saida = at.map(() => [] as number[]);
  const vistos = new Set<string>();
  for (let v = 0; v < pos.count; v += 3) {
    const [a, b, c] = [de[v], de[v + 1], de[v + 2]];
    if (a === b || b === c || a === c) continue;
    const t = [a, b, c].sort((x, y) => x - y).join();
    if (vistos.has(t)) continue;
    vistos.add(t);
    // Só o lugar muda: cor, textura e luz continuam as do próprio ponto.
    for (let w = v; w < v + 3; w++)
      at.forEach(([nome, d, n], k) => {
        const q = nome === 'position' ? de[w] : w;
        for (let i = 0; i < n; i++) saida[k].push(d[q * n + i]);
      });
  }
  const s = new THREE.BufferGeometry();
  at.forEach(([nome, , n], k) => s.setAttribute(nome, new THREE.Float32BufferAttribute(saida[k], n)));
  return s;
}
