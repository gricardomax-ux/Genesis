import * as THREE from 'three';
import { Rng } from '../shared/rng';
import type { Cena } from './cena';
import type { TipoClima } from '../shared/poderes';
import { AMBIENTE } from './texturas';

/** Cor do céu ao longo do dia (fração do dia → cor). */
const CEU: [number, string][] = [
  [0.0, '#0b1430'],
  [0.21, '#16234a'],
  [0.255, '#e9946a'],
  [0.31, '#a9d3ea'],
  [0.7, '#a9d3ea'],
  [0.765, '#ec8558'],
  [0.81, '#2b2c58'],
  [0.86, '#0b1430'],
  [1.0, '#0b1430'],
];
/** Tom da vegetação e do chão em cada estação (centro da estação → cor que multiplica). */
const ESTACOES: [number, string][] = [
  [0.0, '#f6f8fb'], // fim do inverno
  [0.125, '#ffffff'], // primavera
  [0.375, '#fff0cc'], // verão
  [0.625, '#ffcb92'], // outono
  [0.875, '#e2ebf4'], // inverno
  [1.0, '#f6f8fb'],
];

function amostrar(tabela: [number, string][], f: number, saida: THREE.Color): THREE.Color {
  for (let k = 1; k < tabela.length; k++) {
    if (f <= tabela[k][0]) {
      const [f0, c0] = tabela[k - 1];
      const [f1, c1] = tabela[k];
      const t = (f - f0) / (f1 - f0);
      return saida.set(c0).lerp(new THREE.Color(c1), t);
    }
  }
  return saida.set(tabela[tabela.length - 1][1]);
}

/**
 * Ciclo de dia e noite (cor do céu, sol, lua e estrelas) e tom das estações
 * na vegetação. Barato: só muda cores e intensidades das luzes.
 */
export class Ceu {
  /** Quanto é dia (0 = noite fechada, 1 = dia claro). */
  luzDia = 1;
  private estrelas: THREE.Points;
  private corCeu = new THREE.Color();
  private corEstacao = new THREE.Color();
  /** 0 = dia claro, 1 = noite fechada (usado também pelas fogueiras no futuro). */
  noite = 0;
  /** Quanto o céu está fechado e quanto a terra está seca (0 a 1, mudam aos poucos). */
  nublado = 0;
  private seco = 0;
  private clarao = 0;
  /** Na Terra as estrelas são outras: as do espaço. */
  comEstrelas = true;

  constructor(
    private readonly cena: Cena,
    private readonly materiaisEstacao: THREE.Material[] = [],
  ) {
    const rng = new Rng('estrelas');
    const pos = new Float32Array(700 * 3);
    for (let i = 0; i < 700; i++) {
      const a = rng.entre(0, Math.PI * 2);
      const e = Math.asin(rng.entre(0.05, 1));
      pos.set(
        [Math.cos(a) * Math.cos(e) * 3000, Math.sin(e) * 3000, Math.sin(a) * Math.cos(e) * 3000],
        i * 3,
      );
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.estrelas = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        color: '#ffffff',
        size: 2,
        sizeAttenuation: false,
        transparent: true,
        opacity: 0,
        fog: false,
        depthWrite: false,
      }),
    );
    this.estrelas.frustumCulled = false;
    cena.cena.add(this.estrelas);
  }

  definirMateriais(materiais: THREE.Material[]): void {
    this.materiaisEstacao.length = 0;
    this.materiaisEstacao.push(...materiais);
  }

  /** O tempo que faz e o clarão de um raio neste instante. */
  definirClima(clima: TipoClima, clarao: number, dt: number): void {
    const nuvens = clima === 'tempestade' ? 1 : clima === 'chuva' ? 0.65 : 0;
    this.nublado += (nuvens - this.nublado) * Math.min(1, dt * 0.7);
    this.seco += ((clima === 'seca' ? 1 : 0) - this.seco) * Math.min(1, dt * 0.25);
    this.clarao = clarao;
  }

  atualizar(fracaoDia: number, fracaoAno: number): void {
    const { cena, sol, ambiente, camera } = this.cena;
    amostrar(CEU, fracaoDia, this.corCeu);

    // Elevação do sol: nasce às 6h, meio-dia no alto, põe às 18h.
    const ang = (fracaoDia - 0.25) * Math.PI * 2;
    const elev = Math.sin(ang);
    const dia = Math.min(1, Math.max(0, elev * 3 + 0.15));
    this.luzDia = dia;
    this.noite = 1 - Math.min(1, Math.max(0, elev * 4 + 0.4));
    if (elev > -0.05) {
      sol.position.set(Math.cos(ang) * 600, Math.max(0.05, elev) * 700, 260);
      sol.color.set('#fff1d6').lerp(new THREE.Color('#ffb37a'), 1 - Math.min(1, elev * 3));
      sol.intensity = 2.2 * dia;
    } else {
      // Lua: luz fraca e azulada vinda do lado oposto.
      sol.position.set(-Math.cos(ang) * 600, -elev * 700, -200);
      sol.color.set('#9fb4ff');
      sol.intensity = 0.55 * Math.min(1, -elev * 3);
    }
    const n = this.nublado;
    this.corCeu.lerp(new THREE.Color('#5f6a74').multiplyScalar(0.12 + dia * 0.88), n * 0.85);
    this.corCeu.lerp(new THREE.Color('#e6cfa0').multiplyScalar(dia), this.seco * 0.35 * dia);
    this.corCeu.lerp(new THREE.Color('#dfe6ff'), this.clarao * 0.5);
    (cena.background as THREE.Color).copy(this.corCeu);
    const nevoa = cena.fog as THREE.Fog;
    nevoa.color.copy(this.corCeu);
    nevoa.near = 700 - n * 450;
    nevoa.far = 2600 - n * 1000;
    sol.intensity *= 1 - n * 0.75;
    AMBIENTE.uSol.value.copy(sol.position).normalize();
    AMBIENTE.uLuzSol.value.copy(sol.color).multiplyScalar(sol.intensity * 0.6);
    ambiente.intensity = 0.8 + 0.5 * dia;
    ambiente.intensity = ambiente.intensity * (1 - n * 0.2) + this.clarao * 2.6;
    ambiente.color.set('#6273b8').lerp(new THREE.Color('#dcefff'), dia);
    ambiente.groundColor.set('#1d1a2a').lerp(new THREE.Color('#6b5a3e'), dia);

    const mat = this.estrelas.material as THREE.PointsMaterial;
    mat.opacity = this.noite * 0.9 * (1 - n);
    this.estrelas.visible = this.comEstrelas && mat.opacity > 0.02;
    this.estrelas.position.copy(camera.position);

    amostrar(ESTACOES, fracaoAno, this.corEstacao);
    this.corEstacao.lerp(new THREE.Color('#dcb478'), this.seco * 0.75);
    for (const m of this.materiaisEstacao) (m as THREE.MeshLambertMaterial).color.copy(this.corEstacao);
  }
}
