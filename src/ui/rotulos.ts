import * as THREE from 'three';
import type { AldeiaVista } from '../shared/protocolo';

/** De perto o nome atrapalha; de muito longe não cabe na tela. */
const PERTO = 75;
const LONGE = 1500;
/** Altura do nome acima do chão (m), por cima dos telhados. */
const ALTO = 11;

interface Rotulo {
  el: HTMLElement;
  pos: THREE.Vector3;
  chave: string;
  larg: number;
}

/** Nomes das aldeias sobre o mapa, na cor do povo. Os maiores têm preferência quando se encostam. */
export class RotulosAldeias {
  readonly el = document.createElement('div');
  private readonly rotulos = new Map<number, Rotulo>();
  private ordem: Rotulo[] = [];
  private readonly v = new THREE.Vector3();
  /** Até que distância os nomes aparecem. */
  longe = LONGE;
  /** Raio do planeta, para esconder os nomes do outro lado dele (0 = mundo plano). */
  raio = 0;

  constructor(private readonly altura: (x: number, z: number) => number) {
    this.el.className = 'rotulos';
  }

  /** `y`: a altura na cena, para quem já sabe (num globo, o chão do outro lado fica lá embaixo). */
  receber(aldeias: (AldeiaVista & { y?: number })[]): void {
    const vivos = new Set(aldeias.map((a) => a.id));
    for (const [id, r] of this.rotulos)
      if (!vivos.has(id)) {
        r.el.remove();
        this.rotulos.delete(id);
      }
    this.ordem = [...aldeias]
      .sort((a, b) => b.gente - a.gente)
      .map((a) => {
        let r = this.rotulos.get(a.id);
        if (!r) {
          r = { el: document.createElement('div'), pos: new THREE.Vector3(), chave: '', larg: 0 };
          r.el.className = 'rotulo';
          this.el.append(r.el);
          this.rotulos.set(a.id, r);
        }
        r.pos.set(a.x, (a.y ?? this.altura(a.x, a.z)) + ALTO, a.z);
        const chave = `${a.nome}|${a.gente}|${a.emGuerra}`;
        if (chave !== r.chave) {
          r.chave = chave;
          const cor = a.cor.map((c) => Math.round(c * 255)).join(',');
          r.el.style.setProperty('--povo', `rgb(${cor})`);
          r.el.textContent = `${a.emGuerra ? '⚔ ' : ''}${a.nome.replace(/^Aldeia /, '')}`;
          const n = document.createElement('small');
          n.textContent = String(a.gente);
          r.el.append(n);
          r.larg = 0;
        }
        return r;
      });
  }

  /** O planeta está na frente deste ponto? */
  private atras(p: THREE.Vector3, camera: THREE.Camera): boolean {
    if (!this.raio) return false;
    const c = camera.position;
    const paraFora = p.x * (c.x - p.x) + (p.y + this.raio) * (c.y - p.y) + p.z * (c.z - p.z);
    return paraFora < 0;
  }

  /** A cada quadro: põe cada nome em cima da sua aldeia. */
  atualizar(camera: THREE.Camera, larg: number, alt: number): void {
    const usados: [number, number, number][] = [];
    for (const r of this.ordem) {
      const d = r.pos.distanceTo(camera.position);
      this.v.copy(r.pos).project(camera);
      const x = (this.v.x * 0.5 + 0.5) * larg;
      const y = (0.5 - this.v.y * 0.5) * alt;
      const dentro = this.v.z < 1 && x > -60 && x < larg + 60 && y > 0 && y < alt;
      if (!r.larg) r.larg = r.el.offsetWidth || 0;
      const meia = (r.larg || 90) / 2;
      const livre = () =>
        !usados.some(([ux, uy, um]) => Math.abs(ux - x) < um + meia && Math.abs(uy - y) < 22);
      const ver = dentro && d > PERTO && d < this.longe && !this.atras(r.pos, camera) && livre();
      r.el.style.visibility = ver ? 'visible' : 'hidden';
      if (!ver) continue;
      usados.push([x, y, meia]);
      r.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
    }
  }
}
