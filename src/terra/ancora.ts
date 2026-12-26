import * as THREE from 'three';
import type { Terra } from './dados';
import { noGlobo, RAIO, referencia } from './esfera';

/** Meio lado e passo (m) da grade de alturas em volta da âncora. */
const MEIO = 800;
const PASSO = 2.5;

/** Quadriculado de alturas, medidas uma vez só, quando alguém pergunta. */
class Grade {
  readonly n: number;
  readonly alturas: Float32Array;
  readonly fundos: Float32Array;

  constructor(
    readonly meio: number,
    readonly passo: number,
  ) {
    this.n = (meio * 2) / passo + 1;
    this.alturas = new Float32Array(this.n * this.n);
    this.fundos = new Float32Array(this.n * this.n);
  }
}

/**
 * O ponto da Terra em volta do qual a cena está montada: ele fica na origem, com leste em +x, o céu
 * em +y e o sul em +z. Só troca de lugar quando a câmera já andou bastante, então a gente, os bichos
 * e as casas podem usar x, y e z comuns, como num mundo plano.
 */
export class Ancora {
  x = Infinity;
  z = Infinity;
  /** Lugar da âncora no globo, e o caminho de volta do globo para a cena. */
  readonly noGlobo = new THREE.Matrix4();
  readonly daqui = new THREE.Matrix4();
  /** Fina em volta da âncora; mais larga até onde o povo ainda é desenhado. */
  private readonly grades = [new Grade(MEIO, PASSO), new Grade(2400, 10)];
  private readonly v = new THREE.Vector3();

  constructor(private readonly terra: Terra) {}

  /** Muda a âncora de lugar. Devolve o movimento que leva o que já estava na cena para a cena nova. */
  mudar(x: number, z: number): THREE.Matrix4 {
    const antes = this.noGlobo.clone();
    const primeira = this.x === Infinity;
    this.x = x;
    this.z = z;
    referencia(x, z, 0, this.noGlobo);
    this.daqui.copy(this.noGlobo).invert();
    for (const g of this.grades) g.alturas.fill(NaN);
    return primeira ? new THREE.Matrix4() : antes.premultiply(this.daqui);
  }

  /** O chão mudou: mede tudo de novo quando alguém perguntar. */
  esquecer(): void {
    for (const g of this.grades) g.alturas.fill(NaN);
  }

  /** Do mapa para a cena, em cima do chão. */
  naCena(x: number, z: number, saida = new THREE.Vector3()): THREE.Vector3 {
    return noGlobo(x, z, this.terra.altura(x, z), saida).applyMatrix4(this.daqui);
  }

  /** Da cena para o mapa: [x, z]. */
  noMapa(x: number, y: number, z: number): [number, number] {
    const v = this.v.set(x, y, z).applyMatrix4(this.noGlobo);
    return [Math.atan2(v.x, v.z) * RAIO, -Math.asin(v.y / v.length()) * RAIO];
  }

  /** Altura exata do chão, na cena, e quanto a água cobre ali. */
  private medir(x: number, z: number): [number, number] {
    const plano = x * x + z * z;
    if (plano > RAIO * RAIO * 0.9) return [-RAIO, 0];
    let y = 0;
    let p: [number, number] = [0, 0];
    // Na borda, subir um pouco já é outro lugar do mapa: três voltas bastam para acertar.
    for (let k = 0; k < 3; k++) {
      const antes = y;
      p = this.noMapa(x, y, z);
      y = Math.sqrt((RAIO + this.terra.altura(p[0], p[1])) ** 2 - plano) - RAIO;
      if (Math.abs(y - antes) < 0.02) break;
    }
    const dentro = Math.max(-this.terra.costa(p[0], p[1]), this.terra.rio(p[0], p[1]));
    return [y, dentro > 0 ? Math.min(0.95, dentro * 0.22) : 0];
  }

  private ler(oQue: 'alturas' | 'fundos', x: number, z: number): number {
    for (const g of this.grades) {
      const { n, meio, passo } = g;
      const u = (x + meio) / passo;
      const v = (z + meio) / passo;
      if (!(u >= 0 && v >= 0 && u < n - 1 && v < n - 1)) continue;
      const i = Math.floor(u);
      const j = Math.floor(v);
      const k = j * n + i;
      const h = g.alturas;
      // Um ponto por medir deixa a soma sem valor.
      if (Number.isNaN(h[k] + h[k + 1] + h[k + n] + h[k + n + 1]))
        for (const q of [k, k + 1, k + n, k + n + 1])
          if (Number.isNaN(h[q])) {
            const [y, f] = this.medir((q % n) * passo - meio, Math.floor(q / n) * passo - meio);
            h[q] = y;
            g.fundos[q] = f;
          }
      const d = g[oQue];
      const fx = u - i;
      const fz = v - j;
      return (d[k] * (1 - fx) + d[k + 1] * fx) * (1 - fz) + (d[k + n] * (1 - fx) + d[k + n + 1] * fx) * fz;
    }
    return this.medir(x, z)[oQue === 'alturas' ? 0 : 1];
  }

  /** Altura do chão (ou da água) num ponto da cena. */
  altura(x: number, z: number): number {
    return this.ler('alturas', x, z);
  }

  /** Onde os pés ficam: dentro da água, um pouco abaixo da superfície. */
  pisada(x: number, z: number): number {
    return this.altura(x, z) - this.ler('fundos', x, z);
  }
}
