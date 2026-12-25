/** Peças comuns das construções e dos montes de material: varas, troncos, pedras, cordas. */
import * as THREE from 'three';
import { pintar } from './cenario-mesh';
import { bola, juntar, moldar, tubo, type Anel } from './formas';
import { Tx } from './materiais';

export type P3 = [number, number, number];

/** Sorteio fixo pelo índice (só enfeite): sempre as mesmas construções. */
export const sorte = (n: number): number => {
  const h = Math.sin(n * 78.233 + 3.1) * 43758.5453;
  return h - Math.floor(h);
};

/** Galho torto de um ponto a outro. */
export function galho(a: P3, b: P3, r: number, cor: string, n = 0, lados = 6): THREE.BufferGeometry {
  const j = (k: number) => (sorte(n * 7 + k) - 0.5) * r * 2.2;
  const meio: Anel = [(a[0] + b[0]) / 2 + j(1), (a[1] + b[1]) / 2 + j(2), (a[2] + b[2]) / 2 + j(3), r * 0.92];
  return pintar(tubo([[...a, r] as Anel, meio, [...b, r * 0.7] as Anel], lados), cor, Tx.Casca);
}

/** Tronco cortado: casca por fora e, nas duas pontas, a madeira clara com os anéis. */
export function tora(a: P3, b: P3, r: number, r2 = r * 0.92, lados = 9, cor = '#7d5b3e') {
  const [va, vb] = [new THREE.Vector3(...a), new THREE.Vector3(...b)];
  const eixo = vb.clone().sub(va).normalize();
  const corpo = tubo([[...a, r] as Anel, [...b, r2] as Anel], lados, 0, true);
  const tampa = (em: THREE.Vector3, raio: number, lado: number) => {
    const g = new THREE.CircleGeometry(raio, lados);
    g.applyQuaternion(
      new THREE.Quaternion().setFromUnitVectors(
        new THREE.Vector3(0, 0, 1),
        eixo.clone().multiplyScalar(lado),
      ),
    );
    g.translate(em.x, em.y, em.z);
    return pintar(g, '#cfa56c', Tx.Topo, [0.5, 0.5]);
  };
  return juntar([pintar(corpo, cor, Tx.Casca), tampa(va, r * 0.98, -1), tampa(vb, r2 * 0.98, 1)]);
}

export function pedra(
  x: number,
  y: number,
  z: number,
  r: number,
  n: number,
  cores = ['#97917f', '#847f75', '#a59e90'],
  tx = Tx.Pedra,
): THREE.BufferGeometry {
  const g = bola([0, 0, 0], [r, r * 0.75, r * 0.9], 7);
  moldar(g, (v) => void v.multiplyScalar(1 + Math.sin(v.x * 31 + n) * Math.cos(v.z * 27 + n) * 0.16));
  g.rotateY(n * 1.7).translate(x, y, z);
  return pintar(g, cores[n % cores.length], tx);
}

/** Amarração de cipó em volta de um ponto, com as pontas soltas. */
export function amarra(x: number, y: number, z: number, r: number, n = 0): THREE.BufferGeometry {
  const g = new THREE.TorusGeometry(r, r * 0.34, 5, 9).rotateX(Math.PI / 2 + (sorte(n) - 0.5) * 0.6);
  g.rotateY(n * 1.3).translate(x, y, z);
  return pintar(g, '#b79a5f', Tx.Corda, [0.6, 0.06]);
}

/**
 * Marca em que momento da obra cada pedaço aparece (etapa + fração dela), pelo centro de cada
 * triângulo. A placa de vídeo esconde o que ainda não foi feito.
 */
export function naFase(
  g: THREE.BufferGeometry,
  f: number | ((x: number, y: number, z: number) => number),
): THREE.BufferGeometry {
  const p = g.getAttribute('position');
  const a = new Float32Array(p.count);
  for (let i = 0; i < p.count; i += 3) {
    const v =
      typeof f === 'number'
        ? f
        : f(
            (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3,
            (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3,
            (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3,
          );
    a[i] = a[i + 1] = a[i + 2] = v;
  }
  g.setAttribute('fase', new THREE.BufferAttribute(a, 1));
  return g;
}

/** Somado à fase das peças do telhado: a tela troca o material conforme a cobertura usada. */
export const COBERTURA = 100;

const CIMA = new THREE.Vector3(0, 1, 0);
/** Giro que deita algo na inclinação da superfície em volta de um ponto, medida a `d` metros dele. */
export function inclinacao(
  altura: (x: number, z: number) => number,
  x: number,
  z: number,
  d: number,
): THREE.Quaternion {
  const n = new THREE.Vector3(
    altura(x - d, z) - altura(x + d, z),
    d * 2,
    altura(x, z - d) - altura(x, z + d),
  ).normalize();
  return new THREE.Quaternion().setFromUnitVectors(CIMA, n);
}
