import type { Rng } from '../../shared/rng';
import { Bioma } from '../../shared/tipos';
import type { Navegacao } from './navegacao';
import type { GradeDinamica } from '../espacial-dinamico';

/** Tipos de animal de caça. */
export const enum TipoAnimal {
  Cervo = 0,
  Javali = 1,
  Mamute = 2,
}

export interface DefAnimal {
  nome: string;
  carne: number;
  /** Chance de ferir quem caça (0 a 1). */
  perigo: number;
  velocidade: number;
  fuga: number;
  /** Dificuldade de abater sozinho (0 a 1). */
  dificuldade: number;
  tamanhoManada: [number, number];
  max: number;
}

export const ANIMAIS: DefAnimal[] = [
  {
    nome: 'cervo',
    carne: 55,
    perigo: 0.03,
    velocidade: 3.4,
    fuga: 22,
    dificuldade: 0.55,
    tamanhoManada: [5, 9],
    max: 12,
  },
  {
    nome: 'javali',
    carne: 70,
    perigo: 0.3,
    velocidade: 2.8,
    fuga: 12,
    dificuldade: 0.5,
    tamanhoManada: [3, 6],
    max: 8,
  },
  {
    nome: 'mamute',
    carne: 320,
    perigo: 0.45,
    velocidade: 1.6,
    fuga: 8,
    dificuldade: 0.85,
    tamanhoManada: [3, 5],
    max: 6,
  },
];

interface Manada {
  tipo: TipoAnimal;
  x: number;
  z: number;
  alvoX: number;
  alvoZ: number;
  timer: number;
  extinta: number; // tempo (s) desde que ficou vazia
}

const CAP = 500;

/**
 * Manadas simples: cada manada tem um centro que passeia devagar pelo mapa;
 * os animais ficam em volta do centro e fogem de pessoas que chegam perto.
 */
export class Animais {
  readonly vivo = new Uint8Array(CAP);
  readonly tipo = new Uint8Array(CAP);
  readonly x = new Float32Array(CAP);
  readonly z = new Float32Array(CAP);
  readonly rumo = new Float32Array(CAP);
  readonly manada = new Int16Array(CAP);
  private offX = new Float32Array(CAP);
  private offZ = new Float32Array(CAP);
  readonly manadas: Manada[] = [];
  usados = 0;
  private buscaVizinhos = new Int32Array(64);

  constructor(
    private readonly nav: Navegacao,
    private readonly rng: Rng,
    abundancia: number,
  ) {
    const qtd: [TipoAnimal, number][] = [
      [TipoAnimal.Cervo, Math.round(8 + abundancia * 8)],
      [TipoAnimal.Javali, Math.round(4 + abundancia * 4)],
      [TipoAnimal.Mamute, rng.chance(0.5 + abundancia * 0.4) ? 2 : 1],
    ];
    for (const [tipo, n] of qtd) for (let k = 0; k < n; k++) this.criarManada(tipo);
  }

  private pontoDePasto(): [number, number] | null {
    const meio = this.nav.terreno.tamanho / 2;
    for (let t = 0; t < 60; t++) {
      const x = this.rng.entre(-meio * 0.9, meio * 0.9);
      const z = this.rng.entre(-meio * 0.9, meio * 0.9);
      const b = this.nav.bioma(x, z);
      if ((b === Bioma.Campo || b === Bioma.Floresta || b === Bioma.Morro) && this.nav.passavel(x, z))
        return [x, z];
    }
    return null;
  }

  private criarManada(tipo: TipoAnimal, reaproveitar = -1): void {
    const p = this.pontoDePasto();
    if (!p) return;
    const m: Manada = { tipo, x: p[0], z: p[1], alvoX: p[0], alvoZ: p[1], timer: 0, extinta: 0 };
    let id = reaproveitar;
    if (id >= 0) this.manadas[id] = m;
    else id = this.manadas.push(m) - 1;
    const [a, b] = ANIMAIS[tipo].tamanhoManada;
    const n = this.rng.inteiro(a, b);
    for (let k = 0; k < n; k++) this.nascer(id);
  }

  private nascer(manada: number): void {
    let i = -1;
    for (let k = 0; k < this.usados; k++)
      if (!this.vivo[k]) {
        i = k;
        break;
      }
    if (i < 0) {
      if (this.usados >= CAP) return;
      i = this.usados++;
    }
    const m = this.manadas[manada];
    this.vivo[i] = 1;
    this.tipo[i] = m.tipo;
    this.manada[i] = manada;
    const raio = m.tipo === TipoAnimal.Mamute ? 9 : 6;
    this.offX[i] = this.rng.entre(-raio, raio);
    this.offZ[i] = this.rng.entre(-raio, raio);
    this.x[i] = m.x + this.offX[i];
    this.z[i] = m.z + this.offZ[i];
    this.rumo[i] = this.rng.entre(-Math.PI, Math.PI);
  }

  matar(i: number): void {
    this.vivo[i] = 0;
  }

  /** Quantos animais vivos. */
  contar(): number {
    let n = 0;
    for (let i = 0; i < this.usados; i++) n += this.vivo[i];
    return n;
  }

  /** Animal vivo mais próximo (opcionalmente de um tipo), até `raio`. */
  maisProximo(x: number, z: number, raio: number, filtro?: (i: number) => boolean): number {
    let melhor = -1;
    let d2m = raio * raio;
    for (let i = 0; i < this.usados; i++) {
      if (!this.vivo[i] || (filtro && !filtro(i))) continue;
      const d2 = (this.x[i] - x) ** 2 + (this.z[i] - z) ** 2;
      if (d2 < d2m) {
        d2m = d2;
        melhor = i;
      }
    }
    return melhor;
  }

  /** Atualiza manadas e animais. Chamar a cada poucos ticks com o dt acumulado. */
  atualizar(dt: number, pessoas: GradeDinamica, px: Float32Array, pz: Float32Array): void {
    // Centros das manadas passeiam.
    for (const m of this.manadas) {
      m.timer -= dt;
      if (m.timer <= 0) {
        m.timer = this.rng.entre(40, 120);
        for (let t = 0; t < 8; t++) {
          const ax = m.x + this.rng.entre(-150, 150);
          const az = m.z + this.rng.entre(-150, 150);
          const b = this.nav.bioma(ax, az);
          if (this.nav.passavel(ax, az) && (b === Bioma.Campo || b === Bioma.Floresta || b === Bioma.Morro)) {
            m.alvoX = ax;
            m.alvoZ = az;
            break;
          }
        }
      }
      const dx = m.alvoX - m.x;
      const dz = m.alvoZ - m.z;
      const d = Math.hypot(dx, dz);
      if (d > 1) {
        const v = Math.min(d, 0.7 * dt);
        const nx = m.x + (dx / d) * v;
        const nz = m.z + (dz / d) * v;
        if (this.nav.passavel(nx, nz)) {
          m.x = nx;
          m.z = nz;
        } else m.timer = 0;
      }
    }
    // Animais seguem o centro da manada ou fogem de pessoas.
    for (let i = 0; i < this.usados; i++) {
      if (!this.vivo[i]) continue;
      const def = ANIMAIS[this.tipo[i]];
      const m = this.manadas[this.manada[i]];
      let tx = m.x + this.offX[i];
      let tz = m.z + this.offZ[i];
      let vel = def.velocidade * 0.35;
      const n = pessoas.consultar(this.x[i], this.z[i], def.fuga, this.buscaVizinhos);
      if (n > 0) {
        // Foge na direção contrária à média das pessoas próximas e puxa a manada junto.
        let mx = 0;
        let mz = 0;
        for (let k = 0; k < n; k++) {
          mx += px[this.buscaVizinhos[k]];
          mz += pz[this.buscaVizinhos[k]];
        }
        mx /= n;
        mz /= n;
        const fx = this.x[i] - mx;
        const fz = this.z[i] - mz;
        const fd = Math.hypot(fx, fz) || 1;
        tx = this.x[i] + (fx / fd) * 20;
        tz = this.z[i] + (fz / fd) * 20;
        vel = def.velocidade;
        m.alvoX = m.x + (fx / fd) * 60;
        m.alvoZ = m.z + (fz / fd) * 60;
      }
      const dx = tx - this.x[i];
      const dz = tz - this.z[i];
      const d = Math.hypot(dx, dz);
      if (d < 0.5) continue;
      const v = Math.min(d, vel * dt);
      const nx = this.x[i] + (dx / d) * v;
      const nz = this.z[i] + (dz / d) * v;
      if (this.nav.passavel(nx, nz)) {
        this.x[i] = nx;
        this.z[i] = nz;
        this.rumo[i] = Math.atan2(dx, dz);
      }
    }
  }

  /** Uma vez por dia: manadas crescem na primavera/verão; manadas extintas voltam depois de um tempo. */
  diario(estacao: string, segundosPorDia: number): void {
    const contagem = new Array(this.manadas.length).fill(0);
    for (let i = 0; i < this.usados; i++) if (this.vivo[i]) contagem[this.manada[i]]++;
    this.manadas.forEach((m, id) => {
      const def = ANIMAIS[m.tipo];
      if (contagem[id] === 0) {
        m.extinta += segundosPorDia;
        // Outra manada chega de "fora" depois de ~6 dias.
        if (m.extinta > segundosPorDia * 6) this.criarManada(m.tipo, id);
        return;
      }
      const fertil = estacao === 'Primavera' || estacao === 'Verão';
      if (
        fertil &&
        contagem[id] < def.max &&
        contagem[id] >= 2 &&
        this.rng.chance(m.tipo === TipoAnimal.Mamute ? 0.08 : 0.35)
      )
        this.nascer(id);
    });
  }

  /** [x, z, rumo, tipo] dos animais vivos, para a tela. */
  quadro(): Float32Array {
    const out = new Float32Array(this.contar() * 5);
    let k = 0;
    for (let i = 0; i < this.usados; i++) {
      if (!this.vivo[i]) continue;
      out[k++] = this.x[i];
      out[k++] = this.z[i];
      out[k++] = this.rumo[i];
      out[k++] = this.tipo[i];
      out[k++] = i;
    }
    return out;
  }
}
