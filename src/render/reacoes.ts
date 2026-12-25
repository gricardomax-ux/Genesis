import * as THREE from 'three';
import type { ReacaoIdeia } from '../shared/protocolo';

/**
 * Reação às ideias plantadas: um ícone sobre a cabeça (✓ aceitou, ~ em dúvida, ✗ rejeitou)
 * por alguns segundos e, para poucas pessoas, um balão com o que ela pensou.
 */

const DURACAO_MS = 6000;
const MAX_BALOES = 3;
const CORES = ['#e05a4a', '#e8c547', '#6cc46a'];
const SIMBOLOS = ['✗', '~', '✓'];

function texturaIcone(k: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  g.beginPath();
  g.arc(32, 32, 27, 0, Math.PI * 2);
  g.fillStyle = CORES[k];
  g.fill();
  g.lineWidth = 4;
  g.strokeStyle = 'rgba(0,0,0,0.6)';
  g.stroke();
  g.fillStyle = '#1d1510';
  g.font = 'bold 38px system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(SIMBOLOS[k], 32, 35);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Balão de pensamento com texto quebrado em linhas. */
function texturaBalao(texto: string, cor: string): { tex: THREE.CanvasTexture; aspecto: number } {
  const escala = 2;
  const largMax = 260;
  const c = document.createElement('canvas');
  const g = c.getContext('2d')!;
  const fonte = `${15 * escala}px system-ui, sans-serif`;
  g.font = fonte;
  const linhas: string[] = [];
  let linha = '';
  for (const p of texto.split(' ')) {
    const t = linha ? `${linha} ${p}` : p;
    if (g.measureText(t).width > largMax * escala && linha) {
      linhas.push(linha);
      linha = p;
    } else linha = t;
  }
  if (linha) linhas.push(linha);
  const usadas = linhas.slice(0, 4);
  const larg = Math.max(...usadas.map((l) => g.measureText(l).width)) + 28 * escala;
  const alt = usadas.length * 20 * escala + 22 * escala;
  c.width = Math.ceil(larg);
  c.height = Math.ceil(alt + 14 * escala);
  g.font = fonte;
  // Corpo do balão.
  const r = 14 * escala;
  g.beginPath();
  g.roundRect(2, 2, c.width - 4, alt - 4, r);
  g.fillStyle = 'rgba(26,18,12,0.92)';
  g.fill();
  g.lineWidth = 2 * escala;
  g.strokeStyle = cor;
  g.stroke();
  // Bolinhas de "pensamento".
  g.beginPath();
  g.arc(c.width / 2, alt + 3 * escala, 5 * escala, 0, Math.PI * 2);
  g.arc(c.width / 2 + 6 * escala, alt + 11 * escala, 3 * escala, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#f3e6cf';
  g.textBaseline = 'top';
  usadas.forEach((l, k) => g.fillText(l, 14 * escala, 11 * escala + k * 20 * escala));
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return { tex, aspecto: c.width / c.height };
}

interface Ativa {
  uid: number;
  sprite?: THREE.Sprite;
  balao?: THREE.Sprite;
  indice: number;
  fim: number;
}

export class Reacoes {
  readonly grupo = new THREE.Group();
  private readonly materiais = [0, 1, 2].map(
    (k) =>
      new THREE.SpriteMaterial({
        map: texturaIcone(k),
        sizeAttenuation: false,
        depthTest: false,
        fog: false,
      }),
  );
  private ativas: Ativa[] = [];
  private ultimaIdeia = -1e9;

  constructor() {
    this.grupo.renderOrder = 4;
  }

  mostrar(resultados: ReacaoIdeia[], agora: number): void {
    this.limparReacoes();
    // Balões: prioridade para quem rejeitou e quem aceitou (variedade), no máximo 3.
    const comBalao = new Set<number>();
    for (const r of [2, 0, 1]) {
      const x = resultados.find((y) => y.resultado === r && !comBalao.has(y.uid));
      if (x && comBalao.size < MAX_BALOES) comBalao.add(x.uid);
    }
    for (const r of resultados.slice(0, 400)) {
      const sprite = new THREE.Sprite(this.materiais[r.resultado]);
      sprite.scale.set(0.04, 0.04, 1);
      sprite.renderOrder = 4;
      this.grupo.add(sprite);
      const a: Ativa = { uid: r.uid, sprite, indice: -1, fim: agora + DURACAO_MS };
      if (comBalao.has(r.uid)) {
        const { tex, aspecto } = texturaBalao(r.frase, CORES[r.resultado]);
        const m = new THREE.SpriteMaterial({
          map: tex,
          sizeAttenuation: false,
          depthTest: false,
          fog: false,
        });
        const b = new THREE.Sprite(m);
        const h = 0.075;
        b.scale.set(h * aspecto, h, 1);
        b.center.set(0.5, 0);
        b.renderOrder = 5;
        this.grupo.add(b);
        a.balao = b;
        a.fim = agora + DURACAO_MS * 1.6;
      }
      this.ativas.push(a);
    }
  }

  /** Alguém teve uma ideia: balão dourado com o que passou pela cabeça (até 4 ao mesmo tempo). */
  ideia(uid: number, texto: string, agora: number): void {
    // Com muita gente, ou correndo os dias, nem daria tempo de ler todas.
    if (agora - this.ultimaIdeia < 1500) return;
    this.ultimaIdeia = agora;
    const ideias = this.ativas.filter((a) => !a.sprite);
    if (ideias.length >= 4) {
      this.remover(ideias[0]);
      this.ativas.splice(this.ativas.indexOf(ideias[0]), 1);
    }
    const { tex, aspecto } = texturaBalao(`💡 ${texto}`, '#f2c14e');
    const m = new THREE.SpriteMaterial({ map: tex, sizeAttenuation: false, depthTest: false, fog: false });
    const b = new THREE.Sprite(m);
    const h = 0.085;
    b.scale.set(h * aspecto, h, 1);
    b.center.set(0.5, 0);
    b.renderOrder = 5;
    b.visible = false;
    this.grupo.add(b);
    this.ativas.push({ uid, balao: b, indice: -1, fim: agora + 9000 });
  }

  /** Posiciona sobre as cabeças; some depois do tempo. */
  atualizar(agora: number, uids: Uint32Array, posicaoDe: (i: number) => THREE.Vector3 | null): void {
    if (this.ativas.length === 0) return;
    const restantes: Ativa[] = [];
    for (const a of this.ativas) {
      if (agora > a.fim) {
        this.remover(a);
        continue;
      }
      if (a.indice < 0 || uids[a.indice] !== a.uid)
        a.indice = Array.prototype.indexOf.call(uids, a.uid) as number;
      const pos = a.indice >= 0 ? posicaoDe(a.indice) : null;
      if (a.sprite) {
        a.sprite.visible = !!pos;
        if (pos) a.sprite.position.set(pos.x, pos.y + 3.3, pos.z);
      }
      if (a.balao) {
        a.balao.visible = !!pos;
        if (pos) a.balao.position.set(pos.x, pos.y + 4.2, pos.z);
      }
      // Some aos poucos no último segundo.
      const resta = (a.fim - agora) / 1000;
      if (a.balao) (a.balao.material as THREE.SpriteMaterial).opacity = Math.min(1, resta);
      restantes.push(a);
    }
    this.ativas = restantes;
  }

  private remover(a: Ativa): void {
    if (a.sprite) this.grupo.remove(a.sprite);
    if (a.balao) {
      this.grupo.remove(a.balao);
      const m = a.balao.material as THREE.SpriteMaterial;
      m.map?.dispose();
      m.dispose();
    }
  }

  limpar(): void {
    for (const a of this.ativas) this.remover(a);
    this.ativas = [];
  }

  /** Tira só as reações a ideias plantadas (os balões de ideia ficam). */
  private limparReacoes(): void {
    for (const a of this.ativas) if (a.sprite) this.remover(a);
    this.ativas = this.ativas.filter((a) => !a.sprite);
  }
}
