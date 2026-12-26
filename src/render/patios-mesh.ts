/**
 * O chão em volta do que fica fora da cidade: pátio batido, cerca com portão virado para a estrada, guarita e
 * o que se guarda do lado de fora. É uma malha só, refeita quando uma dessas obras aparece ou some.
 */
import * as THREE from 'three';
import { TipoConstrucao as Tc } from '../shared/construcoes-tipos';
import { lugarDe } from '../shared/lugares';
import { pintar } from './cenario-mesh';
import { juntar } from './formas';
import { Tx } from './materiais';
import { sorte } from './pecas';
import { materialNatural } from './texturas';

interface Patio {
  tipo: number;
  x: number;
  z: number;
  rot: number;
}
const COM_PATIO = new Set<number>([
  Tc.Mina,
  Tc.TorreDePetroleo,
  Tc.Aeroporto,
  Tc.UsinaNuclear,
  Tc.Plataforma,
  Tc.ParqueSolar,
]);
/** Meia largura do portão, e de um mourão ao outro (m). */
const PORTAO = 3.4;
const VAO = 2.9;

export class PatiosMesh {
  readonly grupo = new THREE.Group();
  private readonly mat = materialNatural(
    { side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 },
    'pedra',
  );
  private chave = '';

  constructor(private readonly altura: (x: number, z: number) => number) {}

  receber(dados: Float32Array, campos: number, obra: number, versao: number): void {
    const l: Patio[] = [];
    for (let k = 0; k < dados.length; k += campos) {
      const tipo = dados[k] === obra ? dados[k + 6] : dados[k];
      if (COM_PATIO.has(tipo)) l.push({ tipo, x: dados[k + 1], z: dados[k + 2], rot: dados[k + 4] });
    }
    const chave = `${versao}|${l.map((p) => `${p.tipo},${p.x.toFixed(1)},${p.z.toFixed(1)},${p.rot.toFixed(2)}`).join()}`;
    if (chave === this.chave) return;
    this.chave = chave;
    for (const m of this.grupo.children.splice(0)) (m as THREE.Mesh).geometry.dispose();
    for (const p of l) {
      const m = new THREE.Mesh(this.fazer(p), this.mat);
      m.geometry.computeBoundingSphere();
      this.grupo.add(m);
    }
  }

  private fazer({ tipo, x, z, rot }: Patio): THREE.BufferGeometry {
    const [sen, cos] = [Math.sin(rot), Math.cos(rot)];
    const raio = lugarDe(tipo)!.raio;
    const mina = tipo === Tc.Mina;
    // Num deles a pista fica na frente, e a estrada chega por trás.
    const frente = tipo === Tc.Aeroporto ? -1 : 1;
    const em = (u: number, v: number, sobe: number): THREE.Vector3 => {
      const [px, pz] = [x + u * cos + v * sen, z - u * sen + v * cos];
      return new THREE.Vector3(px, this.altura(px, pz) + sobe, pz);
    };
    const l: THREE.BufferGeometry[] = [];
    const m = raio + 3;
    // A mina entra no morro: o pátio dela é só na frente.
    const [v0, v1] = mina ? [1.2, raio + 5] : [-m, m];
    const N = Math.ceil((2 * m) / 2.2);
    const L = Math.ceil((v1 - v0) / 2.2);
    const pos: number[] = [];
    const quadro = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3) => {
      for (const p of [a, c, b, b, c, d]) pos.push(p.x, p.y, p.z);
    };
    if (tipo === Tc.Aeroporto) {
      // Só a rua do portão até o terminal; em volta da pista fica a grama.
      const p = (u: number, k: number) => em(u, -7 - (k * (m - 7)) / 8, k ? 0.05 : -0.1);
      for (let k = 0; k < 8; k++) quadro(p(-3, k), p(3, k), p(-3, k + 1), p(3, k + 1));
      for (let k = 0; k < 3; k++) {
        const q = (u: number, v: number) => em(4 + u * 4, -9 - v * 4, 0.05);
        for (let v = 0; v < 2; v++) quadro(q(k, v), q(k + 1, v), q(k, v + 1), q(k + 1, v + 1));
      }
    }
    const chao = (a: number, b: number) =>
      em(-m + (a * 2 * m) / N, v0 + (b * (v1 - v0)) / L, a && b && a < N && b < L ? 0.05 : -0.12);
    for (let a = 0; a < (tipo === Tc.Aeroporto ? 0 : N); a++)
      for (let b = 0; b < L; b++) quadro(chao(a, b), chao(a + 1, b), chao(a, b + 1), chao(a + 1, b + 1));
    // Do portão até a estrada.
    for (let k = 0; k < 4; k++) {
      const [a, b] = [m - 0.4 + k * 0.8, m + 0.4 + k * 0.8].map((v) => (mina ? v + 2 : v) * frente);
      quadro(em(-2.6, a, 0.05), em(2.6, a, 0.05), em(-2.6, b, 0.05), em(2.6, b, 0.05));
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    l.push(pintar(g, mina ? '#7d6d55' : '#918a7a', mina ? Tx.Terra : Tx.Areia));

    const caixa = (
      u: number,
      v: number,
      t: [number, number, number],
      cor: string,
      tx: Tx,
      y = 0,
      gira = 0,
    ) => {
      const p = em(u, v, y);
      l.push(
        pintar(
          new THREE.BoxGeometry(...t)
            .translate(0, t[1] / 2, 0)
            .rotateY(rot + gira)
            .translate(p.x, p.y, p.z),
          cor,
          tx,
        ),
      );
    };
    const cor = mina ? '#6b4d33' : '#8b9093';
    const tx = mina ? Tx.Madeira : Tx.Metal;
    const alto = mina ? 1.25 : 1.9;
    const vara = (a: THREE.Vector3, b: THREE.Vector3, y: number, r: number) => {
      const d = b.clone().sub(a);
      const v = new THREE.BoxGeometry(r, r, d.length());
      v.lookAt(d.normalize());
      l.push(pintar(v.translate((a.x + b.x) / 2, (a.y + b.y) / 2 + y, (a.z + b.z) / 2), cor, tx));
    };
    const cerca = (u0: number, w0: number, u1: number, w1: number) => {
      const n = Math.max(1, Math.round(Math.hypot(u1 - u0, w1 - w0) / VAO));
      let antes: THREE.Vector3 | null = null;
      for (let k = 0; k <= n; k++) {
        const [u, v] = [u0 + ((u1 - u0) * k) / n, w0 + ((w1 - w0) * k) / n];
        caixa(u, v, mina ? [0.17, alto + 0.4, 0.17] : [0.09, alto + 0.4, 0.09], cor, tx, -0.3);
        const p = em(u, v, 0);
        if (antes)
          for (const y of mina ? [0.5, 1.05] : [0.15, 0.75, 1.35, 1.9])
            vara(antes, p, y, mina ? 0.09 : 0.035);
        antes = p;
      }
    };
    const f = m - 0.3;
    const [tras, ate] = mina ? [2.4, v1 - 0.3] : [-f, f];
    // O portão fica no lado da estrada; os outros três são fechados.
    const portao = frente < 0 ? tras : ate;
    cerca(-f, tras, -f, ate);
    cerca(f, tras, f, ate);
    if (!mina) cerca(-f, -portao, f, -portao);
    cerca(-f, portao, -PORTAO, portao);
    cerca(PORTAO, portao, f, portao);
    for (const s of [-1, 1])
      caixa(s * PORTAO, portao, [0.3, alto + 0.6, 0.3], mina ? cor : '#a39c8c', mina ? tx : Tx.Concreto);
    const n = Math.round(x * 3 + z * 7);
    if (mina) {
      // Barracão das ferramentas e as escoras empilhadas.
      caixa(-raio - 0.6, raio + 1.6, [2.6, 2.1, 2.2], '#7b5a3c', Tx.Madeira, -0.1);
      caixa(-raio - 0.6, raio + 1.6, [3.1, 0.14, 2.7], '#6a4a35', Tx.Telha, 2);
      for (let k = 0; k < 9; k++)
        caixa(
          raio + 0.6,
          raio + 0.4 + (k % 4) * 0.34 + (k > 3 ? 0.17 : 0) + (k > 6 ? 0.17 : 0),
          [2.8, 0.3, 0.3],
          '#80603f',
          Tx.Madeira,
          k > 6 ? 0.56 : k > 3 ? 0.28 : 0,
        );
    } else if (tipo !== Tc.Aeroporto) {
      // Guarita ao lado do portão.
      caixa(PORTAO + 1.7, f - 1.7, [1.8, 2.3, 1.8], '#c9c3b4', Tx.Concreto);
      caixa(PORTAO + 1.7, f - 1.7, [2.2, 0.14, 2.2], '#6f7c84', Tx.Chapa, 2.3);
      caixa(PORTAO + 1.7, f - 0.78, [1.2, 0.7, 0.05], '#33454f', Tx.Vidraca, 1.2);
      for (let k = 0; k < 4; k++)
        caixa(
          -f + 1.2 + (k % 2) * 1.1,
          f - 1.3 - (k >> 1) * 1.1,
          [0.95, 0.9, 0.95],
          k % 2 ? '#94713f' : '#5f7078',
          Tx.Madeira,
          0,
          sorte(n + k) * 0.3,
        );
    }
    return juntar(l);
  }
}
