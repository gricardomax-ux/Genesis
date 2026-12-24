import * as THREE from 'three';

/**
 * Câmera do "Modo Deus".
 * Celular: 1 dedo arrasta; pinça dá zoom; 2 dedos girando giram; 2 dedos para cima/baixo inclinam.
 * PC: botão esquerdo arrasta, direito gira/inclina, roda dá zoom, WASD/setas movem, Q/E giram, R/F inclinam.
 * A câmera mira um ponto no chão (alvo) e orbita em volta dele.
 */
export interface OpcoesCamera {
  /** Metade do lado do mapa, em metros (limite do alvo). */
  limite: number;
  /** Altura do terreno em (x, z). */
  altura: (x: number, z: number) => number;
  /** Chamado quando o jogador dá um toque rápido (sem arrastar). */
  aoTocar?: (xTela: number, yTela: number) => void;
  /** Distância máxima até o chão. */
  distMax?: number;
  /** Largura de um mapa que dá a volta: passando de um lado, sai do outro. */
  volta?: number;
  /** Num globo: quanto um metro de leste a oeste do mapa mede de verdade, conforme o z. */
  encolhe?: (z: number) => number;
  /** Deixa olhar para o céu: inclinando além do limite, a câmera para e só o olhar sobe. */
  olharCeu?: boolean;
  /** Menor inclinação permitida a cada distância. */
  inclMin?: (dist: number) => number;
}

const DIST_MIN = 5;
const DIST_MAX = 1100;
const INCL_MIN = 0.16; // rad acima do horizonte
const INCL_MAX = 1.45;
const OLHAR_MAX = 1.9;
/** Atrás de uma pessoa: distâncias possíveis e a de costume. */
const DE_PERTO = { min: 2.5, max: 14, normal: 5.5 };

interface Ponteiro {
  x: number;
  y: number;
  x0: number;
  y0: number;
  t0: number;
}

export class CameraControle {
  // Estado desejado (o que o jogador pediu) e estado suavizado (o que é desenhado).
  private alvo = new THREE.Vector3();
  private dist = 520;
  private giro = 0.7;
  private incl = 0.85;
  private alvoS = new THREE.Vector3();
  private distS = 520;
  private giroS = 0.7;
  private inclS = 0.85;
  private alturaAlvo = 0;
  /** Quanto o olhar está levantado acima do alvo, em radianos. */
  private ceu = 0;
  private ceuS = 0;

  private ponteiros = new Map<number, Ponteiro>();
  private gesto: { dist: number; angulo: number; meioY: number } | null = null;
  private teclas = new Set<string>();
  private botaoMouse = -1;
  /** Desligada, ignora os toques (há outra câmera usando a mesma tela). */
  ativa = true;
  private readonly fim = new AbortController();

  /** Quando definido, a câmera segue esta posição suavemente. */
  seguir: (() => THREE.Vector3 | null) | null = null;

  constructor(
    private readonly camera: THREE.PerspectiveCamera,
    private readonly el: HTMLElement,
    private readonly op: OpcoesCamera,
  ) {
    el.style.touchAction = 'none';
    const { signal } = this.fim;
    el.addEventListener('pointerdown', this.aoApertar, { signal });
    el.addEventListener('pointermove', this.aoMover, { signal });
    el.addEventListener('pointerup', this.aoSoltar, { signal });
    el.addEventListener('pointercancel', this.aoSoltar, { signal });
    el.addEventListener('wheel', this.aoRolar, { passive: false, signal });
    el.addEventListener('contextmenu', (e) => e.preventDefault(), { signal });
    window.addEventListener(
      'keydown',
      (e) => {
        if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
        this.teclas.add(e.key.toLowerCase());
      },
      { signal },
    );
    window.addEventListener('keyup', (e) => this.teclas.delete(e.key.toLowerCase()), { signal });
    window.addEventListener('blur', () => this.teclas.clear(), { signal });
  }

  /** Altura dos olhos da pessoa que a câmera acompanha de perto, ou 0 no Modo Deus. */
  private olhos = 0;
  private olhosS = 0;

  /** Troncos em volta da pessoa: metros a leste e ao sul do alvo, dois a dois. */
  troncos: number[] = [];
  private livreS = 1;

  /** Quanto da distância até a câmera está livre: com um tronco no meio, ela fica na frente dele. */
  private livre(horiz: number): number {
    if (!this.olhos) return 1;
    const [sen, cos] = [Math.sin(this.giroS), Math.cos(this.giroS)];
    let ate = horiz;
    for (let k = 0; k < this.troncos.length; k += 2) {
      const [x, z] = [this.troncos[k], this.troncos[k + 1]];
      const d = x * sen + z * cos;
      if (d > 0.9 && d < ate + 0.9 && Math.abs(x * cos - z * sen) < 0.7) ate = Math.max(1.4, d - 0.9);
    }
    return ate / horiz;
  }

  /** Desce para trás de uma pessoa: um dedo gira o olhar, e só ela muda de lugar. */
  acompanhar(altura: number, rumo?: number): void {
    if (!this.olhos) {
      this.dist = DE_PERTO.normal;
      this.incl = 0.28;
      this.ceu = 0;
    }
    this.olhos = altura;
    if (rumo === undefined) return;
    // Pelo lado mais curto até ficar nas costas dela.
    const d = rumo + Math.PI - this.giro;
    this.giro += Math.atan2(Math.sin(d), Math.cos(d));
  }

  /** Volta para o alto. */
  largarPessoa(): void {
    if (!this.olhos) return;
    this.olhos = 0;
    this.seguir = null;
    this.dist = 45;
    this.incl = 0.75;
    this.ceu = 0;
  }

  /** De que lado do alvo a câmera está (rad). */
  get lado(): number {
    return this.giro;
  }

  virar(d: number): void {
    this.giro += d;
  }

  /** Posiciona a câmera de uma vez (sem suavizar). */
  /** Ponto do chão no centro da tela e a distância da câmera até ele. */
  centro(): { x: number; z: number; dist: number } {
    return { x: this.alvoS.x, z: this.alvoS.z, dist: this.distS };
  }

  /** Inclinação da câmera (para testes visuais). */
  /** Gira a câmera para olhar de uma direção (a câmera fica do lado (sin v, cos v) do alvo). */
  definirGiro(v: number): void {
    this.giro = this.giroS = v;
  }

  inclinar(v: number): void {
    this.incl = this.inclS = v;
    this.ceu = this.ceuS = 0;
  }

  levantar(v: number): void {
    this.ceu = this.ceuS = v;
  }

  posicionar(x: number, z: number, dist = this.dist): void {
    this.saltos++;
    this.alvo.set(x, 0, z);
    this.alvoS.copy(this.alvo);
    this.dist = this.distS = dist;
    this.giroS = this.giro;
    this.inclS = this.inclinacao();
  }

  /** Quantas vezes a câmera já foi posta num lugar de uma vez. */
  saltos = 0;

  /** Há um dedo na tela agora? */
  get tocada(): boolean {
    return this.ponteiros.size > 0;
  }

  /** Solta a tela de vez. */
  desligar(): void {
    this.ativa = false;
    this.fim.abort();
  }

  private aoApertar = (e: PointerEvent) => {
    if (!this.ativa) return;
    this.el.setPointerCapture(e.pointerId);
    this.ponteiros.set(e.pointerId, {
      x: e.clientX,
      y: e.clientY,
      x0: e.clientX,
      y0: e.clientY,
      t0: e.timeStamp,
    });
    if (e.pointerType === 'mouse') this.botaoMouse = e.button;
    this.gesto = null;
  };

  private aoMover = (e: PointerEvent) => {
    const p = this.ponteiros.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x;
    const dy = e.clientY - p.y;
    p.x = e.clientX;
    p.y = e.clientY;

    if (this.ponteiros.size === 1) {
      if (this.olhos || (e.pointerType === 'mouse' && this.botaoMouse === 2)) {
        this.girar(dx * 0.006, dy * 0.005);
      } else {
        this.arrastar(dx, dy);
      }
      return;
    }
    if (this.ponteiros.size === 2) {
      const [a, b] = [...this.ponteiros.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      const angulo = Math.atan2(b.y - a.y, b.x - a.x);
      const meioY = (a.y + b.y) / 2;
      if (this.gesto) {
        // Pinça: zoom proporcional.
        if (dist > 10) this.dist *= this.gesto.dist / dist;
        // Rotação dos dois dedos.
        let da = angulo - this.gesto.angulo;
        if (da > Math.PI) da -= Math.PI * 2;
        if (da < -Math.PI) da += Math.PI * 2;
        this.giro += da; // dedos no sentido horário giram a câmera no mesmo sentido
        // Dois dedos para cima/baixo: inclinação.
        this.tombar((meioY - this.gesto.meioY) * 0.004);
        this.limitar();
      }
      this.gesto = { dist, angulo, meioY };
    }
  };

  private aoSoltar = (e: PointerEvent) => {
    const p = this.ponteiros.get(e.pointerId);
    this.ponteiros.delete(e.pointerId);
    this.gesto = null;
    if (!p) return;
    const moveu = Math.hypot(e.clientX - p.x0, e.clientY - p.y0);
    const duracao = e.timeStamp - p.t0;
    if (this.ponteiros.size === 0 && moveu < 10 && duracao < 350 && e.type === 'pointerup') {
      this.op.aoTocar?.(e.clientX, e.clientY);
    }
  };

  private aoRolar = (e: WheelEvent) => {
    e.preventDefault();
    if (!this.ativa) return;
    this.dist *= Math.exp(e.deltaY * 0.0012);
    this.limitar();
  };

  /** Move o alvo no plano do chão, na direção relativa à câmera. */
  private arrastar(dx: number, dy: number): void {
    // Escala: quanto mais longe, mais o arrasto anda (em metros por pixel).
    const altura = this.el.clientHeight || 800;
    const escala = (2 * this.dist * Math.tan((this.camera.fov * Math.PI) / 360)) / altura;
    const sin = Math.sin(this.giro);
    const cos = Math.cos(this.giro);
    // Arrastar para a direita move o mundo para a direita (alvo vai para a esquerda).
    // Perto do horizonte o chão aparece "achatado": compensa (com limite).
    const achatamento = 1 / Math.max(0.5, Math.sin(this.inclinacao()));
    this.alvo.x += ((-dx * cos - dy * sin * achatamento) * escala) / (this.op.encolhe?.(this.alvo.z) ?? 1);
    this.alvo.z += (dx * sin - dy * cos * achatamento) * escala;
    this.seguir = null;
    this.limitar();
  }

  private girar(dGiro: number, dIncl: number): void {
    this.giro -= dGiro;
    this.tombar(dIncl);
    this.limitar();
  }

  /** Inclinação em uso: longe do chão pode ser maior que a pedida, e volta a ela ao aproximar. */
  private inclinacao(): number {
    return Math.max(this.op.inclMin?.(this.dist) ?? INCL_MIN, this.incl);
  }

  /** Inclina a câmera; no limite de baixo (com `olharCeu`), o resto do gesto levanta o olhar. */
  private tombar(d: number): void {
    if (this.ceu > 0) {
      this.ceu = Math.min(OLHAR_MAX, this.ceu - d);
      if (this.ceu >= 0) return;
      d = -this.ceu;
      this.ceu = 0;
    }
    const v = this.inclinacao() + d;
    const minimo = this.op.inclMin?.(this.dist) ?? INCL_MIN;
    this.incl = v;
    if (v < minimo && this.op.olharCeu) {
      this.ceu = Math.min(OLHAR_MAX, minimo - v);
      this.incl = minimo;
    }
  }

  private limitar(): void {
    this.dist = this.olhos
      ? Math.min(DE_PERTO.max, Math.max(DE_PERTO.min, this.dist))
      : Math.min(this.op.distMax ?? DIST_MAX, Math.max(DIST_MIN, this.dist));
    this.incl = Math.min(INCL_MAX, Math.max(INCL_MIN, this.incl));
    const l = this.op.limite;
    const v = this.op.volta;
    if (v) {
      const d = Math.round(this.alvo.x / v) * v;
      this.alvo.x -= d;
      this.alvoS.x -= d;
    } else this.alvo.x = Math.min(l, Math.max(-l, this.alvo.x));
    this.alvo.z = Math.min(l, Math.max(-l, this.alvo.z));
  }

  /** Atualiza a câmera a cada quadro. dt em segundos. */
  atualizar(dt: number): void {
    // Teclado.
    // Velocidade em "pixels de arrasto" por segundo: anda proporcional ao zoom.
    const vel = 700 * dt;
    const k = this.teclas;
    if (!this.olhos) {
      if (k.has('w') || k.has('arrowup')) this.arrastar(0, vel);
      if (k.has('s') || k.has('arrowdown')) this.arrastar(0, -vel);
      if (k.has('a') || k.has('arrowleft')) this.arrastar(vel, 0);
      if (k.has('d') || k.has('arrowright')) this.arrastar(-vel, 0);
    }
    if (k.has('q')) this.girar(-1.5 * dt, 0);
    if (k.has('e')) this.girar(1.5 * dt, 0);
    if (k.has('r')) this.girar(0, 0.8 * dt);
    if (k.has('f')) this.girar(0, -0.8 * dt);
    if (k.has('+') || k.has('=')) this.dist *= 1 - dt;
    if (k.has('-')) this.dist *= 1 + dt;
    this.limitar();

    if (this.seguir) {
      const p = this.seguir();
      if (p) {
        // Num mapa que dá a volta, vai pelo lado mais curto.
        const v = this.op.volta;
        this.alvo.set(v ? p.x - Math.round((p.x - this.alvoS.x) / v) * v : p.x, 0, p.z);
      } else this.seguir = null;
    }

    // Suavização exponencial (independente do fps).
    const f = 1 - Math.exp(-dt * 10);
    this.alvoS.lerp(this.alvo, f);
    this.distS += (this.dist - this.distS) * f;
    this.giroS += (this.giro - this.giroS) * f;
    this.inclS += (this.inclinacao() - this.inclS) * f;
    const hAlvo = Math.max(0, this.op.altura(this.alvoS.x, this.alvoS.z));
    this.alturaAlvo += (hAlvo - this.alturaAlvo) * f;

    const livre = this.livre(this.distS * Math.cos(this.inclS));
    this.livreS += (livre - this.livreS) * f;
    const dist = this.distS * this.livreS;
    const horiz = dist * Math.cos(this.inclS);
    const cx = this.alvoS.x + Math.sin(this.giroS) * horiz;
    const cz = this.alvoS.z + Math.cos(this.giroS) * horiz;
    this.olhosS += (this.olhos - this.olhosS) * f;
    const mira = this.alturaAlvo + this.olhosS;
    let cy = mira + dist * Math.sin(this.inclS);
    // Nunca atravessa o chão (nem a água).
    const chao =
      Math.max(0, this.op.altura(cx, cz)) + (this.olhos ? 0.5 : Math.min(4, 1.2 + this.dist * 0.08));
    if (cy < chao) cy = chao;
    this.camera.position.set(cx, cy, cz);
    this.camera.lookAt(this.alvoS.x, mira, this.alvoS.z);
    this.ceuS += (Math.min(this.ceu, OLHAR_MAX) - this.ceuS) * f;
    if (this.ceuS > 1e-4) this.camera.rotateX(this.ceuS);
  }
}
