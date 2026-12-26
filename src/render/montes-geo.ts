/**
 * Os materiais do mundo empilhados no chão, a árvore derrubada e os restos da caça. Em cada monte, a
 * fase de cada peça é o seu número: a tela mostra tantas peças quantas houver.
 */
import * as THREE from 'three';
import { folhagem, pintar } from './cenario-mesh';
import { bola, juntar, moldar, tubo } from './formas';
import { Tx } from './materiais';
import { amarra, galho, naFase, pedra, sorte, tora, type P3 } from './pecas';

/** Um osso comprido, com as duas cabeças. */
function osso(a: P3, b: P3, r: number): THREE.BufferGeometry {
  const c = '#e6dbc0';
  return juntar([
    pintar(
      tubo(
        [
          [...a, r],
          [...b, r],
        ],
        5,
      ),
      c,
      Tx.Osso,
    ),
    pintar(bola(a, [r * 1.9, r * 1.6, r * 1.9], 5), c, Tx.Osso),
    pintar(bola(b, [r * 1.9, r * 1.6, r * 1.9], 5), c, Tx.Osso),
  ]);
}

/** Pele aberta no chão ou no alto da pilha, com o recorte do bicho. */
function pele(y: number, n: number): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(1.15, 0.85, 8, 6).rotateX(-Math.PI / 2);
  moldar(g, (v) => {
    const borda = 1 - 0.22 * Math.abs(Math.sin(Math.atan2(v.z, v.x) * 2 + n));
    v.x *= borda;
    v.z *= borda;
    v.y = y + Math.sin(v.x * 7 + n) * 0.025 + Math.cos(v.z * 9 + n) * 0.02 - Math.hypot(v.x, v.z) * 0.08;
  });
  g.rotateY(n * 0.5);
  g.computeVertexNormals();
  return pintar(g, ['#8b6440', '#75512f', '#9a7650', '#5f452d'][n % 4], Tx.Pelo, [1.15, 0.85]);
}

const varios = (n: number, f: (k: number) => THREE.BufferGeometry) =>
  juntar(Array.from({ length: n }, (_, k) => naFase(f(k), k)));

/** Um desenho de monte por material, na ordem de M (shared/materiais.ts). */
export function geometriasMontes(): THREE.BufferGeometry[] {
  return [
    // Troncos deitados em pirâmide.
    varios(10, (k) => {
      const fila = k < 4 ? 0 : k < 7 ? 1 : k < 9 ? 2 : 3;
      const n = k - [0, 4, 7, 9][fila];
      const x = (n - (3 - fila) / 2) * 0.35;
      const y = 0.15 + fila * 0.29;
      const d = (sorte(k) - 0.5) * 0.25;
      return tora([x, y, -1.05 + d], [x, y + 0.01, 1.05 + d], 0.165 + sorte(k + 3) * 0.02, 0.15);
    }),
    // Galhos num feixe desalinhado.
    varios(24, (k) => {
      const c = Math.floor(k / 6);
      const x = ((k % 6) - 2.5) * 0.11 + (sorte(k) - 0.5) * 0.08;
      const a = (sorte(k + 9) - 0.5) * 0.5;
      const y = 0.05 + c * 0.085;
      return galho(
        [x - a * 0.7, y, -0.8 - sorte(k + 5) * 0.2],
        [x + a * 0.7, y + 0.03, 0.8 + sorte(k + 7) * 0.25],
        0.03 + sorte(k + 2) * 0.018,
        k % 3 ? '#80603f' : '#6a4d33',
        k,
        5,
      );
    }),
    // Placas de casca encaixadas como telhas.
    varios(12, (k) => {
      const g = new THREE.CylinderGeometry(0.3, 0.3, 1.0, 7, 1, true, -0.9, 1.8).rotateX(Math.PI / 2);
      g.rotateZ(Math.PI).rotateY(((k % 3) - 1) * 0.12 + (k % 2) * 0.08);
      g.translate(((k % 3) - 1) * 0.42, -0.14 + Math.floor(k / 3) * 0.07, (sorte(k) - 0.5) * 0.2);
      g.computeVertexNormals();
      return pintar(g, k % 2 ? '#80583a' : '#96704c', Tx.Casca, [0.6, 1]);
    }),
    // Folhas largas amontoadas.
    varios(18, (k) => {
      const a = k * 2.4;
      const r = Math.sqrt(k / 18) * 0.55;
      const g = new THREE.PlaneGeometry(0.32, 0.72, 2, 4).rotateX(-Math.PI / 2);
      moldar(g, (v) => {
        const t = v.z / 0.72 + 0.5;
        v.x *= Math.sin(Math.PI * Math.min(0.97, t * 0.9 + 0.08));
        v.y = Math.sin(t * 2.6) * 0.09 - Math.abs(v.x) * 0.25;
      });
      g.rotateY(a).translate(Math.sin(a) * r, 0.08 + (1 - r / 0.6) * 0.26, Math.cos(a) * r);
      g.computeVertexNormals();
      return pintar(g, ['#4f8a35', '#5f9a3e', '#42752e'][k % 3], Tx.Casca, [0.32, 0.72]);
    }),
    // Feixes de palha amarrados pela cintura, em pé uns contra os outros e deitados.
    varios(12, (k) => {
      const fila = Math.floor(k / 4);
      const x = ((k % 4) - 1.5) * 0.3 + (fila % 2) * 0.12;
      const y = 0.13 + fila * 0.22;
      const g = tubo(
        [
          [x, y, -0.62, 0.17, 0.14],
          [x, y + 0.01, -0.05, 0.1, 0.09],
          [x, y, 0.55, 0.19, 0.15],
        ],
        8,
        0.12,
      );
      return juntar([
        pintar(g, ['#d3b06e', '#c6a15f', '#dcbc7c'][k % 3], Tx.Palha),
        amarra(0, 0, 0, 0.105, 0)
          .rotateX(Math.PI / 2)
          .translate(x, y + 0.01, -0.05),
      ]);
    }),
    // Rolos de cipó.
    varios(9, (k) => {
      const g = new THREE.TorusGeometry(0.2 + sorte(k) * 0.05, 0.045, 5, 14).rotateX(Math.PI / 2);
      g.rotateZ((sorte(k + 3) - 0.5) * 0.4);
      const p = k % 3;
      g.translate(Math.sin(p * 2.1) * 0.3, 0.05 + Math.floor(k / 3) * 0.085, Math.cos(p * 2.1) * 0.3);
      return pintar(g, ['#a58a52', '#8d8a4a', '#b99c62'][k % 3], Tx.Corda, [1.4, 0.28]);
    }),
    // Pedras.
    varios(18, (k) => {
      const c = k < 9 ? 0 : k < 15 ? 1 : 2;
      const n = k - [0, 9, 15][c];
      const m = [9, 6, 3][c];
      const a = (n / m) * Math.PI * 2 + c;
      const r = [0.55, 0.32, 0.12][c] * (n % 2 ? 0.75 : 1);
      return pedra(Math.sin(a) * r, 0.1 + c * 0.22, Math.cos(a) * r, 0.18 + sorte(k) * 0.05, k);
    }),
    // Pedras de lascar: escuras, lisas, de quina viva.
    varios(14, (k) => {
      const a = k * 2.4;
      const r = Math.sqrt(k / 14) * 0.45;
      const g = new THREE.OctahedronGeometry(0.13 + sorte(k) * 0.05, 0);
      g.scale(1, 0.55, 1.35)
        .rotateY(k * 1.9)
        .rotateX((sorte(k + 4) - 0.5) * 0.8);
      g.translate(Math.sin(a) * r, 0.07 + (1 - r / 0.5) * 0.16, Math.cos(a) * r);
      g.computeVertexNormals();
      return pintar(g, ['#4b4a52', '#3a3a40', '#5d574f'][k % 3], Tx.Silex);
    }),
    // Barro úmido, em bolas socadas.
    varios(16, (k) => {
      const a = k * 2.4;
      const r = Math.sqrt(k / 16) * 0.5;
      const g = bola([0, 0, 0], [0.2, 0.13, 0.19], 8);
      moldar(g, (v) => void v.multiplyScalar(1 + Math.sin(v.x * 23 + k) * Math.cos(v.z * 19) * 0.12));
      g.translate(Math.sin(a) * r, 0.09 + (1 - r / 0.52) * 0.24, Math.cos(a) * r);
      return pintar(g, k % 2 ? '#8a5c3c' : '#7c5135', Tx.Barro);
    }),
    // Peles umas sobre as outras.
    varios(12, (k) => pele(0.12 + k * 0.055, k)),
    // Ossos cruzados e um crânio.
    varios(14, (k) => {
      if (k === 3)
        return juntar([
          pintar(bola([0.2, 0.2, 0.1], [0.12, 0.11, 0.15], 8), '#e6dbc0', Tx.Osso),
          pintar(bola([0.2, 0.16, 0.27], [0.06, 0.06, 0.11], 7), '#dccfb0', Tx.Osso),
        ]);
      const a = k * 1.1;
      const y = 0.05 + Math.floor(k / 4) * 0.075;
      const t = 0.3 + sorte(k) * 0.16;
      const [ox, oz] = [(sorte(k + 6) - 0.5) * 0.4, (sorte(k + 8) - 0.5) * 0.4];
      return osso(
        [ox - Math.sin(a) * t, y, oz - Math.cos(a) * t],
        [ox + Math.sin(a) * t, y + 0.03, oz + Math.cos(a) * t],
        0.026,
      );
    }),
    // Ocre: torrões vermelhos e amarelos.
    varios(12, (k) => {
      const a = k * 2.4;
      const r = Math.sqrt(k / 12) * 0.36;
      return pedra(
        Math.sin(a) * r,
        0.07 + (1 - r / 0.4) * 0.14,
        Math.cos(a) * r,
        0.11 + sorte(k) * 0.04,
        k,
        ['#a83a1f', '#c4702a', '#8c2f1c'],
        Tx.Terra,
      );
    }),
    // Resina: bolotas cor de mel coladas umas nas outras, em cima de um pedaço de casca.
    varios(10, (k) => {
      const a = k * 2.4;
      const r = Math.sqrt(k / 10) * 0.24;
      const t = 0.075 + sorte(k) * 0.04;
      const g = bola([0, 0, 0], [t, t * 0.8, t * 1.1], 9);
      moldar(g, (v) => void (v.y < 0 && ((v.x *= 1.25), (v.z *= 1.25), (v.y *= 0.55))));
      g.translate(Math.sin(a) * r, 0.05 + (1 - r / 0.26) * 0.08, Math.cos(a) * r);
      const gota = pintar(g, ['#b0620f', '#984a0c', '#c27a20'][k % 3], Tx.Resina);
      if (k) return gota;
      const casca = new THREE.CylinderGeometry(0.42, 0.42, 0.8, 8, 1, true, -0.8, 1.6).rotateX(Math.PI / 2);
      casca.rotateZ(Math.PI).translate(0, -0.38, 0);
      return juntar([gota, pintar(casca, '#80583a', Tx.Casca, [0.7, 0.8])]);
    }),
    // Pedra verde: torrões cheios de nódulos, com restos de rocha cinzenta.
    varios(12, (k) => {
      const a = k * 2.4;
      const r = Math.sqrt(k / 12) * 0.38;
      const t = 0.11 + sorte(k) * 0.05;
      const g = bola([0, 0, 0], [t, t * 0.8, t], 8);
      moldar(
        g,
        (v) => void v.multiplyScalar(1 + Math.max(0, Math.sin(v.x * 48 + k) * Math.cos(v.z * 44)) * 0.3),
      );
      g.rotateY(k * 1.7).translate(Math.sin(a) * r, 0.08 + (1 - r / 0.4) * 0.16, Math.cos(a) * r);
      return pintar(
        g,
        k % 4 === 3 ? '#8d8a80' : ['#2f8a63', '#1f7452', '#46a077'][k % 3],
        k % 4 === 3 ? Tx.Pedra : Tx.Malaquita,
      );
    }),
    // Carvão: pedaços de galho queimado, pretos e quebradiços, sobre a própria poeira.
    varios(16, (k) => {
      const a = k * 2.4;
      const r = Math.sqrt(k / 16) * 0.36;
      const g = new THREE.CylinderGeometry(
        0.045 + sorte(k) * 0.03,
        0.05 + sorte(k + 2) * 0.03,
        0.2 + sorte(k + 5) * 0.14,
        6,
      );
      g.rotateZ(Math.PI / 2 + (sorte(k + 7) - 0.5) * 0.7).rotateY(k * 1.9);
      g.translate(Math.sin(a) * r, 0.06 + (1 - r / 0.38) * 0.16, Math.cos(a) * r);
      const pau = pintar(g, k % 3 ? '#1d1b1c' : '#2b2726', Tx.Carvao);
      if (k) return pau;
      return juntar([pau, pintar(bola([0, 0, 0], [0.46, 0.03, 0.44], 10), '#191514', Tx.Terra)]);
    }),
    // Cobre: pingos achatados que esfriaram no chão do forno.
    varios(6, (k) => {
      const a = k * 2.4;
      const r = k ? 0.14 + sorte(k) * 0.06 : 0;
      const t = 0.075 + sorte(k + 4) * 0.03;
      const g = bola([0, 0, 0], [t * 1.25, t * 0.42, t], 10);
      moldar(g, (v) => void v.multiplyScalar(1 + Math.sin(Math.atan2(v.z, v.x) * 3 + k) * 0.13));
      g.translate(Math.sin(a) * r, 0.04 + (k ? 0 : 0.045), Math.cos(a) * r);
      return pintar(g, ['#c4703f', '#b35f34', '#d38452'][k % 3], Tx.Metal);
    }),
    // Novelos de fio.
    varios(8, (k) => {
      const [x, z] =
        k < 5
          ? [((k % 3) - 1) * 0.17, Math.floor(k / 3) * 0.17 - 0.08]
          : [((k - 5) % 2) * 0.17 - 0.08, (k - 5) * 0.06];
      const g = bola([0, 0, 0], [0.085, 0.078, 0.085], 10);
      return pintar(
        g.rotateX(k * 1.3).translate(x, k < 5 ? 0.075 : 0.19, z),
        ['#e0d3b2', '#cdbb93', '#d8c8a2'][k % 3],
        Tx.Corda,
      );
    }),
    // Panos dobrados e empilhados.
    varios(6, (k) => {
      const g = bola([0, 0, 0], [0.33, 0.036, 0.23], 16);
      moldar(g, (v) => {
        const canto = 1 + Math.abs(v.x * v.z) * 7;
        v.x *= canto;
        v.z *= canto;
        v.y += Math.sin(v.x * 12 + k * 2) * 0.005;
      });
      return pintar(
        g.rotateY((sorte(k) - 0.5) * 0.35).translate((sorte(k + 3) - 0.5) * 0.05, 0.04 + k * 0.062, 0),
        ['#dccfae', '#b98a4e', '#c9b68c', '#9a4a2c'][k % 4],
        Tx.Pano,
      );
    }),
    // Tijolos em pilha, uma fiada para cada lado.
    varios(24, (k) => {
      const f = Math.floor(k / 6);
      const n = k % 6;
      const [u, v] = [((n % 2) - 0.5) * 0.27, (Math.floor(n / 2) - 1) * 0.145];
      const g = new THREE.BoxGeometry(0.25, 0.085, 0.125).toNonIndexed();
      g.rotateY((sorte(k) - 0.5) * 0.08).translate(u, 0.045 + f * 0.088, v);
      if (f % 2) g.rotateY(Math.PI / 2);
      return pintar(g, ['#a65738', '#b4643f', '#964b30', '#b87048'][k % 4], Tx.Barro);
    }),
    // Pedra de estanho: quase preta, com quinas que brilham.
    varios(12, (k) => {
      const a = k * 2.4;
      const r = Math.sqrt(k / 12) * 0.34;
      const g = new THREE.DodecahedronGeometry(0.1 + sorte(k) * 0.045, 0);
      g.scale(1, 0.8, 1.1)
        .rotateY(k * 1.9)
        .rotateX(sorte(k + 5));
      g.translate(Math.sin(a) * r, 0.08 + (1 - r / 0.36) * 0.14, Math.cos(a) * r);
      g.computeVertexNormals();
      return pintar(g, ['#3d302b', '#2e2624', '#524039'][k % 3], Tx.Silex);
    }),
    // Bronze: barras curtas, da cor do sol baixo.
    varios(6, (k) => {
      const g = bola([0, 0, 0], [0.05, 0.028, 0.15], 9);
      moldar(g, (v) => void (v.y = Math.max(-0.018, v.y)));
      const f = Math.floor(k / 3);
      g.translate(((k % 3) - 1) * 0.115, 0.025 + f * 0.045, 0);
      if (f) g.rotateY(Math.PI / 2);
      return pintar(g, ['#c99a4a', '#b88538', '#d8ad5c'][k % 3], Tx.Metal);
    }),
    // Ferro: barras compridas e escuras, empilhadas em cruz.
    varios(8, (k) => {
      const f = Math.floor(k / 4);
      const g = new THREE.BoxGeometry(0.055, 0.04, 0.42);
      g.translate(((k % 4) - 1.5) * 0.095, 0.02 + f * 0.043, 0);
      if (f) g.rotateY(Math.PI / 2);
      return pintar(g, ['#5b5c60', '#4c4a4b', '#6a5e57'][k % 3], Tx.Metal);
    }),
    // Areia: um montinho que vai se espalhando.
    varios(6, (k) =>
      pintar(
        bola(
          [Math.sin(k * 2.4) * 0.05 * k, 0.02 + k * 0.012, Math.cos(k * 2.4) * 0.05 * k],
          [0.26, 0.17, 0.26],
          9,
        ),
        ['#cdb98a', '#c2ac7b'][k % 2],
        Tx.Areia,
      ),
    ),
    // Chapas de vidro em pé, encostadas num cavalete.
    varios(8, (k) => {
      const g = new THREE.BoxGeometry(0.5, 0.42, 0.015).rotateX(-0.22);
      g.translate(0, 0.21, -0.14 + k * 0.045);
      return pintar(g, ['#a9c7c9', '#98babd'][k % 2]);
    }),
    // Papel: maços empilhados, cada um um pouco torto.
    varios(12, (k) => {
      const g = new THREE.BoxGeometry(0.24, 0.055, 0.32).rotateY((sorte(k) - 0.5) * 0.25);
      g.translate((k % 3) * 0.3 - 0.3, 0.03 + Math.floor(k / 3) * 0.058, 0);
      return pintar(g, ['#e8e0cb', '#dcd2b8'][k % 2], Tx.Pano);
    }),
    // Carvão de pedra: pedaços grandes, que brilham.
    varios(18, (k) => {
      const a = k * 2.4;
      const r = Math.sqrt(k / 18) * 0.42;
      const g = new THREE.DodecahedronGeometry(0.085 + sorte(k) * 0.05, 0).rotateY(k * 1.7).rotateX(k);
      g.translate(Math.sin(a) * r, 0.07 + (1 - r / 0.44) * 0.2, Math.cos(a) * r);
      g.computeVertexNormals();
      return pintar(g, ['#1c1b1f', '#26252a', '#141317'][k % 3], Tx.Silex);
    }),
    // Aço: vigas claras, empilhadas em cruz.
    varios(9, (k) => {
      const f = Math.floor(k / 3);
      const g = new THREE.BoxGeometry(0.09, 0.09, 0.95).translate(((k % 3) - 1) * 0.17, 0.045 + f * 0.092, 0);
      if (f % 2) g.rotateY(Math.PI / 2);
      return pintar(g, ['#8d959c', '#7f878e', '#9aa2a8'][k % 3], Tx.Metal);
    }),
    // Pólvora: barris em pé.
    varios(6, (k) => {
      const [x, z] = [(k % 3) * 0.36 - 0.36, Math.floor(k / 3) * 0.36];
      const p: [number, number, number, number][] = [
        [x, 0, z, 0.13],
        [x, 0.2, z, 0.165],
        [x, 0.42, z, 0.13],
      ];
      return pintar(tubo(p, 10), ['#6d4c33', '#7b583a'][k % 2], Tx.Madeira);
    }),
    // Peças de máquina: rodas de dentes e eixos.
    varios(8, (k) => {
      const g =
        k % 2
          ? new THREE.CylinderGeometry(0.035, 0.035, 0.42, 8).rotateZ(Math.PI / 2)
          : new THREE.CylinderGeometry(0.15, 0.15, 0.05, 12);
      g.translate(((k % 4) - 1.5) * 0.22, 0.04 + Math.floor(k / 4) * 0.07, (k % 2) * 0.24 - 0.1);
      return pintar(g, ['#7d8389', '#6b6f73', '#94785a'][k % 3], Tx.Metal);
    }),
    // Cimento: sacos deitados, cruzados.
    varios(9, (k) => {
      const g = bola([((k % 3) - 1) * 0.36, 0.09 + Math.floor(k / 3) * 0.15, 0], [0.19, 0.09, 0.3], 8);
      if (Math.floor(k / 3) % 2) g.rotateY(Math.PI / 2);
      return pintar(g, ['#cbc8be', '#bdbab0'][k % 2], Tx.Pano);
    }),
    // Petróleo: tambores de chapa.
    varios(6, (k) => {
      const g = new THREE.CylinderGeometry(0.17, 0.17, 0.5, 14);
      g.translate((k % 3) * 0.38 - 0.38, 0.25, Math.floor(k / 3) * 0.38);
      return pintar(g, ['#2f4a5c', '#7a3328'][k % 2], Tx.Chapa);
    }),
    // Plástico: caixas coloridas, encaixadas.
    varios(8, (k) => {
      const g = new THREE.BoxGeometry(0.34, 0.2, 0.26);
      g.translate((k % 3) * 0.38 - 0.38, 0.1 + Math.floor(k / 3) * 0.21, (k % 2) * 0.05);
      return pintar(g, ['#c2542f', '#2f6a86', '#d6b13c', '#e4e1d4'][k % 4]);
    }),
    // Peças eletrônicas: placas verdes em pé, numa caixa.
    varios(10, (k) => {
      const g = new THREE.BoxGeometry(0.34, 0.24, 0.02).translate(0, 0.13, -0.24 + k * 0.05);
      return pintar(g, ['#2f6b48', '#285c3e'][k % 2]);
    }),
  ];
}
/** Quantas peças cada monte sabe mostrar. Além disso, ele engorda. */
export const PECAS_MONTE = [
  10, 24, 12, 18, 12, 9, 18, 14, 16, 12, 14, 12, 10, 12, 16, 6, 8, 6, 24, 12, 6, 8, 6, 8, 12, 18, 9, 6, 8, 9,
  6, 8, 10,
];

/** Tronco de uma árvore de tamanho 1, em pé, em três toras (fase = qual delas, do pé à ponta). */
export function geoTroncoCaido(): THREE.BufferGeometry {
  const y = [0.45, 1.9, 3.3, 4.7];
  const r = [0.38, 0.31, 0.25, 0.16];
  return juntar([0, 1, 2].map((k) => naFase(tora([0, y[k], 0], [0, y[k + 1], 0], r[k], r[k + 1]), k)));
}

/** Copa da árvore caída (fase = tufo): some aos poucos, conforme tiram os galhos. */
export function geoCopaCaida(tipo: 'folha' | 'pinho' | 'palma'): THREE.BufferGeometry {
  const l: THREE.BufferGeometry[] = [];
  const n = 9;
  for (let k = 0; k < n; k++) {
    const a = k * 2.4;
    const y = tipo === 'palma' ? 4.7 : 2.6 + (k / n) * 3.2;
    const abre = tipo === 'pinho' ? 1.9 * (1 - k / n) + 0.4 : tipo === 'palma' ? 2 : 1.5;
    const ponta: P3 = [Math.sin(a) * abre, y + (tipo === 'folha' ? 1 : 0.1), Math.cos(a) * abre];
    const vara = galho([0, Math.min(y - 0.4, 4.6), 0], ponta, 0.07, '#7a5a40', k, 5);
    const tufo =
      tipo === 'folha'
        ? folhagem([[ponta[0], ponta[1], ponta[2], 1.0 + sorte(k) * 0.35]], '#4f8636', 0.6)
        : folhagem(
            [
              [ponta[0] * 0.55, y, ponta[2] * 0.55, 0.55],
              [ponta[0] * 0.95, y - 0.05, ponta[2] * 0.95, 0.4],
            ],
            tipo === 'pinho' ? '#335f36' : '#4f8a35',
            0.6,
            1,
            Tx.Capim,
          );
    l.push(naFase(juntar([vara, tufo]), n - 1 - k));
  }
  return juntar(l);
}
export const TUFOS_COPA = 9;

/** Ossada de um bicho (tamanho 1 = veado): espinha, costelas, crânio e pernas espalhadas. */
export function geoOssada(): THREE.BufferGeometry {
  const c = '#e2d6ba';
  const l = [
    pintar(
      tubo(
        [
          [0, 0.16, -0.75, 0.03],
          [0, 0.2, -0.2, 0.045],
          [0, 0.19, 0.35, 0.045],
          [0.05, 0.12, 0.75, 0.03],
        ],
        6,
      ),
      c,
      Tx.Osso,
    ),
    pintar(bola([0.08, 0.11, 0.95], [0.08, 0.09, 0.16], 7), c, Tx.Osso),
  ];
  for (let k = 0; k < 7; k++)
    for (const s of [-1, 1]) {
      const z = -0.3 + k * 0.12;
      l.push(
        pintar(
          tubo(
            [
              [0, 0.2, z, 0.018],
              [s * 0.2, 0.3 - Math.abs(k - 3) * 0.015, z + 0.02, 0.017],
              [s * 0.3, 0.12, z + 0.05, 0.014],
              [s * 0.24, 0.0, z + 0.06, 0.01],
            ],
            4,
          ),
          c,
          Tx.Osso,
        ),
      );
    }
  for (const [x, z, a] of [
    [0.55, 0.4, 0.6],
    [-0.5, 0.5, -0.4],
    [0.5, -0.6, 1.9],
    [-0.45, -0.7, 2.4],
  ])
    l.push(osso([x, 0.04, z], [x + Math.sin(a) * 0.4, 0.05, z + Math.cos(a) * 0.4], 0.024));
  return juntar(l);
}
