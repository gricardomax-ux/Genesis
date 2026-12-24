import * as THREE from 'three';
import { BERCO } from '../shared/tipos';
import { encolhe, referencia } from './esfera';
import { NOMES_CLIMA, paraGlobo, paraMapa } from './dados';
import type { Planeta } from './planeta';

/** O que esperar de um lugar difícil, pelo clima. */
function aviso(clima: number): string {
  if (clima === 30) return 'Só há gelo. É quase certo que todos morram.';
  if (clima === 29) return 'Frio o ano inteiro e pouca comida. Muitos vão morrer no começo.';
  if (clima === 4 || clima === 5) return 'Pouca água e pouca comida. O começo será duro.';
  if ([19, 20, 23, 24, 27, 28].includes(clima)) return 'Invernos muito frios. Muitos vão morrer no começo.';
  return '';
}

const grau = (v: number, mais: string, menos: string) =>
  `${Math.abs(v).toFixed(1).replace('.', ',')}° ${v >= 0 ? mais : menos}`;

/** Escolher no globo onde o primeiro povo nasce. */
export class Escolha {
  readonly el = document.createElement('div');
  /** Luz dourada em pé no lugar escolhido. */
  readonly marca = new THREE.Group();
  private readonly nome: HTMLElement;
  private readonly sobre: HTMLElement;
  private readonly nascer: HTMLButtonElement;
  private readonly volta: HTMLButtonElement;
  private readonly lugar = new THREE.Matrix4();
  private lat = BERCO.lat;
  private lon = BERCO.lon;

  constructor(
    private readonly planeta: Planeta,
    aoNascer: (lat: number, lon: number) => void,
    aoSair: () => void,
  ) {
    this.el.className = 'escolha';
    this.el.innerHTML = `<div class="topo"><button data-sair>‹ Voltar</button>
        <p><b>Onde nasce a civilização?</b><span>Toque em qualquer lugar em terra firme.</span></p></div>
      <div class="lugar"><p role="status"><b></b><span></span></p>
        <div class="acoes"><button data-volta>Etiópia</button><button class="principal" data-nascer>Nascer aqui</button></div></div>`;
    const q = <E extends HTMLElement>(s: string) => this.el.querySelector<E>(s)!;
    this.nome = q('.lugar b');
    this.sobre = q('.lugar span');
    this.nascer = q('[data-nascer]');
    this.volta = q('[data-volta]');
    q('[data-sair]').onclick = aoSair;
    this.nascer.onclick = () => aoNascer(this.lat, this.lon);
    this.volta.onclick = () => {
      const p = paraMapa(BERCO.lat, BERCO.lon);
      this.marcar(p.x, p.z);
      planeta.voar(p.x, p.z, Math.max(9000, planeta.camera.centro().dist), 1.2);
    };
    const luz = (forma: THREE.BufferGeometry, forca: number) =>
      new THREE.Mesh(
        forma,
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          vertexShader: `varying vec2 vUv;
            void main() {
              vUv = uv;
              gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }`,
          fragmentShader: `varying vec2 vUv;
            void main() { gl_FragColor = vec4(1.0, 0.8, 0.4, ${forca} * (1.0 - vUv.y) * (1.0 - vUv.y)); }`,
        }),
      );
    const anel = new THREE.Mesh(
      new THREE.RingGeometry(0.62, 0.8, 40).rotateX(-Math.PI / 2).translate(0, 0.12, 0),
      new THREE.MeshBasicMaterial({ color: '#ffd77a', transparent: true, depthWrite: false, fog: false }),
    );
    const miolo = new THREE.Mesh(
      new THREE.CircleGeometry(0.24, 24).rotateX(-Math.PI / 2).translate(0, 0.12, 0),
      new THREE.MeshBasicMaterial({ color: '#fff3d0', depthWrite: false, fog: false }),
    );
    this.marca.add(
      luz(new THREE.CylinderGeometry(0.1, 0.24, 5, 16, 1, true).translate(0, 2.5, 0), 0.9),
      anel,
      miolo,
    );
    this.marca.matrixAutoUpdate = false;
    this.marca.renderOrder = 4;
    const p = paraMapa(BERCO.lat, BERCO.lon);
    this.marcar(p.x, p.z);
  }

  /** Escolhe um lugar do mapa; na água, só avisa. */
  marcar(x: number, z: number): void {
    const t = this.planeta.terra;
    if (t.costa(x, z) <= 0) {
      this.escrever(t.temLago(x, z) ? 'Aí é um lago.' : 'Aí é mar.', 'Escolha um lugar em terra firme.');
      this.nascer.disabled = true;
      return;
    }
    const { lat, lon } = paraGlobo(x, z);
    this.lat = lat;
    this.lon = lon;
    referencia(x, z, t.altura(x, z), this.lugar);
    const b = paraMapa(BERCO.lat, BERCO.lon);
    const noBerco = Math.hypot((x - b.x) * encolhe(z), z - b.z) < 150;
    this.volta.hidden = noBerco;
    this.nascer.disabled = false;
    const clima = t.clima(x, z);
    const alto = Math.max(0, Math.round(t.altitude(x, z) / 10) * 10).toLocaleString('pt-BR');
    if (noBerco)
      this.escrever(
        'Vale do Omo, Etiópia (recomendado)',
        'Ali foram achados alguns dos ossos mais antigos da nossa espécie.',
      );
    else
      this.escrever(
        `${NOMES_CLIMA[clima] || 'Terra firme'}, ${alto} m de altitude`,
        `${grau(lat, 'N', 'S')}, ${grau(lon, 'L', 'O')}. ${aviso(clima)}`,
      );
  }

  private escrever(nome: string, sobre: string): void {
    this.nome.textContent = nome;
    this.sobre.textContent = sobre;
  }

  /** A marca fica sempre do mesmo tamanho na tela. */
  atualizar(agora: number, dist: number): void {
    const s = dist * 0.045 * (1 + Math.sin(agora / 420) * 0.06);
    this.marca.matrix
      .multiplyMatrices(this.planeta.ancora.daqui, this.lugar)
      .scale(new THREE.Vector3(s, s, s));
    this.marca.matrixWorldNeedsUpdate = true;
  }
}
