/**
 * Jangada e forno, na ordem em que são feitos (ver RECEITAS em shared/materiais.ts): o número de cada
 * peça é a etapa em que ela entra. Prontas ou pela metade, é o mesmo desenho.
 */
import * as THREE from 'three';
import { pintar } from './cenario-mesh';
import { bola, juntar, recortar, tubo, type Anel } from './formas';
import { Tx } from './materiais';
import { galho, naFase, pedra, sorte, tora } from './pecas';

const VARA = '#7d5d3d';
/** Volta completa em fração (0 na porta, crescendo com o ângulo). */
const volta = (x: number, z: number) => (Math.atan2(x, z) / (Math.PI * 2) + 1) % 1;

/**
 * Jangada: seis troncos lado a lado, travessas em cima e cipó dando a volta em cada cruzamento. O
 * comprido vai na direção de z; a água fica na altura CALADO_JANGADA.
 */
export function geoJangada(): THREE.BufferGeometry {
  const l: THREE.BufferGeometry[] = [];
  const passo = 0.31;
  for (let k = 0; k < 6; k++) {
    const x = (k - 2.5) * passo;
    // Os do meio são mais compridos: a frente fica em bico.
    const meio = 1.62 - Math.abs(k - 2.5) * 0.13 + sorte(k) * 0.08;
    const r = 0.145 + sorte(k + 3) * 0.02;
    l.push(
      naFase(
        tora(
          [x, 0.16, -1.45 - sorte(k + 6) * 0.12],
          [x, 0.17, meio],
          r,
          r * 0.93,
          9,
          k % 2 ? '#7d5b3e' : '#8a684a',
        ),
        k / 6,
      ),
    );
  }
  const travessas = [-1.1, -0.35, 0.4, 1.1];
  travessas.forEach((z, k) =>
    l.push(naFase(galho([-0.95, 0.33, z], [0.95, 0.335, z + 0.04], 0.05, VARA, k + 2), 1 + k * 0.2)),
  );
  travessas.forEach((z, k) => {
    for (let n = 0; n < 6; n++) {
      const x = (n - 2.5) * passo;
      const f = 2 + (k * 6 + n) / 25;
      // Um laço por cima da travessa e outro abraçando o tronco.
      const laco = new THREE.TorusGeometry(0.075, 0.021, 5, 9).rotateY(Math.PI / 2 + (n % 2 ? 0.5 : -0.5));
      l.push(naFase(pintar(laco.translate(x, 0.33, z + 0.02), '#b79a5f', Tx.Corda, [0.6, 0.06]), f));
    }
  });
  // Peles e o cesto do peixe vão atrás.
  l.push(
    naFase(
      pintar(
        tubo(
          [
            [0.38, 0.33, -0.75, 0.15],
            [0.38, 0.45, -0.75, 0.2],
            [0.38, 0.56, -0.75, 0.19],
          ],
          10,
        ),
        '#a57e4f',
        Tx.Tranca,
      ),
      2.98,
    ),
  );
  return juntar(l);
}
export const CALADO_JANGADA = 0.12;

/** Forno de barro: anel de pedras, cúpula de barro erguida em rolos, boca na frente e chaminé no alto. */
export function geoForno(): THREE.BufferGeometry {
  const l: THREE.BufferGeometry[] = [];
  const [raio, alto] = [0.82, 1.35];
  const [COLUNAS, ROLOS] = [48, 22];
  /** Abertura da boca em volta de +z, na altura y. */
  const naBoca = (x: number, y: number, z: number) =>
    z > 0 && Math.abs(x) < 0.27 * Math.sqrt(Math.max(0, 1 - (y / 0.62) ** 2));
  for (let k = 0; k < 11; k++) {
    const a = ((k + 0.9) / 11.8) * Math.PI * 2;
    l.push(naFase(pedra(Math.sin(a) * 0.93, 0.08, Math.cos(a) * 0.93, 0.2 + sorte(k) * 0.05, k), k / 11));
  }
  // Laje da entrada, por onde o cobre escorre.
  l.push(naFase(pintar(bola([0, 0.03, 1.02], [0.36, 0.06, 0.3], 9), '#8d877b', Tx.Pedra), 0.95));
  const cupula = (folga: number, fecha: number) => {
    const g = new THREE.CylinderGeometry(1, 1, 1, COLUNAS, ROLOS, true);
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const h = p.getY(i) + 0.5;
      const a = Math.atan2(p.getX(i), p.getZ(i));
      const r =
        (raio + folga) *
        (1 - fecha * h ** 2.3) *
        (1 + Math.sin(a * 5 + h * 7) * 0.012 + Math.sin(h * 40) * 0.008);
      p.setXYZ(i, Math.sin(a) * r, h * alto, Math.cos(a) * r);
    }
    g.computeVertexNormals();
    return recortar(g.toNonIndexed(), (x, y, z) => !naBoca(x, y, z));
  };
  /** Sobe rolo por rolo, e cada rolo dá a volta aos punhados. */
  const rolo = (y: number) => Math.floor((y / alto) * ROLOS) / ROLOS;
  const giro = (x: number, z: number) => Math.floor(volta(x, z) * 12) / 12;
  const casca = cupula(0, 0.74);
  l.push(naFase(pintar(casca, '#8a5c3c', Tx.Barro), (x, y, z) => 1 + (rolo(y) + giro(x, z) / ROLOS) * 0.97));
  const reboco = cupula(0.05, 0.72);
  l.push(naFase(pintar(reboco, '#a9774d', Tx.Barro), (x, y, z) => 2 + giro(x, z) * 0.7 + rolo(y) * 0.2));
  // Beiço de barro em volta da boca, fuligem por dentro e na chaminé.
  const beico: Anel[] = [];
  for (let k = 0; k <= 12; k++) {
    const a = (k / 12) * Math.PI;
    const [x, y] = [Math.cos(a) * 0.29, Math.sin(a) * 0.64];
    beico.push([
      x,
      y,
      Math.sqrt(Math.max(0, (raio * (1 - 0.72 * (y / alto) ** 2.3) + 0.05) ** 2 - x * x)),
      0.055,
    ]);
  }
  l.push(naFase(pintar(tubo(beico, 7), '#94633f', Tx.Barro), 2.93));
  const fundo = new THREE.CylinderGeometry(0.2, 0.62, 1.1, 14, 1, true).toNonIndexed().translate(0, 0.56, 0);
  l.push(naFase(pintar(fundo, '#120c09', Tx.Terra), 1.98));
  l.push(naFase(pintar(bola([0, 0.03, 0.2], [0.55, 0.05, 0.6], 10), '#1c1614', Tx.Carvao), 1.98));
  const bocal = new THREE.TorusGeometry(0.25, 0.05, 6, 16).rotateX(Math.PI / 2).translate(0, alto, 0);
  l.push(naFase(pintar(bocal, '#5e4330', Tx.Barro), 2.96));
  return juntar(l);
}
