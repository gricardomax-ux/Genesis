import * as THREE from 'three';

/** Configura renderizador, cena, luzes e resolução adaptativa. */
export class Cena {
  readonly renderer: THREE.WebGLRenderer;
  readonly cena = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly sol: THREE.DirectionalLight;
  readonly ambiente: THREE.HemisphereLight;

  /** Pixel ratio atual (cai sozinho se o fps estiver baixo). */
  pixelRatio: number;
  private pixelRatioMax: number;
  private amostrasFps: number[] = [];
  private ultimoAjuste = 0;
  /** Fração da altura da tela para "subir" a imagem (quando um painel cobre a parte de baixo). */
  private deslocamento = 0;
  private deslocamentoAlvo = 0;
  /** O mesmo para a direita (com a tela deitada, os painéis ficam à esquerda). */
  private deslocamentoX = 0;
  private deslocamentoXAlvo = 0;

  constructor(readonly canvas: HTMLCanvasElement) {
    const dpr = window.devicePixelRatio || 1;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: dpr < 2,
      powerPreference: 'high-performance',
    });
    this.pixelRatioMax = Math.min(dpr, 2);
    this.pixelRatio = Math.min(dpr, 1.5);
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    const ceu = new THREE.Color('#a9d3ea');
    this.cena.background = ceu;
    this.cena.fog = new THREE.Fog(ceu, 700, 2600);

    this.camera = new THREE.PerspectiveCamera(55, 1, 1, 6000);

    this.ambiente = new THREE.HemisphereLight('#dcefff', '#6b5a3e', 1.25);
    this.cena.add(this.ambiente);
    this.sol = new THREE.DirectionalLight('#fff1d6', 2.1);
    this.sol.position.set(-400, 600, 250);
    this.cena.add(this.sol);

    this.redimensionar();
    window.addEventListener('resize', () => this.redimensionar());
  }

  redimensionar(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.aplicarDeslocamento();
  }

  /** Limite de nitidez da tela conforme a qualidade escolhida. */
  definirNitidez(maximo: number): void {
    this.pixelRatioMax = Math.min(window.devicePixelRatio || 1, maximo);
    this.pixelRatio = this.pixelRatioMax;
    this.amostrasFps = [];
    this.renderer.setPixelRatio(this.pixelRatio);
    this.redimensionar();
  }

  /** Move a imagem para a parte livre da tela: frações da altura (para cima) e da largura (para a direita). */
  definirDeslocamento(cima: number, direita: number): void {
    this.deslocamentoAlvo = cima;
    this.deslocamentoXAlvo = direita;
  }

  private aplicarDeslocamento(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    if (Math.abs(this.deslocamento) + Math.abs(this.deslocamentoX) < 0.001) this.camera.clearViewOffset();
    else this.camera.setViewOffset(w, h, -w * this.deslocamentoX, h * this.deslocamento, w, h);
    this.camera.updateProjectionMatrix();
  }

  /** Avança a transição do deslocamento. dt em segundos. */
  animar(dt: number): void {
    const dy = this.deslocamentoAlvo - this.deslocamento;
    const dx = this.deslocamentoXAlvo - this.deslocamentoX;
    if (dx === 0 && dy === 0) return;
    const f = 1 - Math.exp(-dt * 8);
    this.deslocamento = Math.abs(dy) < 0.002 ? this.deslocamentoAlvo : this.deslocamento + dy * f;
    this.deslocamentoX = Math.abs(dx) < 0.002 ? this.deslocamentoXAlvo : this.deslocamentoX + dx * f;
    this.aplicarDeslocamento();
  }

  /**
   * Resolução adaptativa: se a média de fps cair abaixo de 28, reduz o pixel ratio;
   * se ficar folgada (acima de 55), aumenta de volta.
   */
  ajustarResolucao(fps: number, agora: number): void {
    this.amostrasFps.push(fps);
    if (this.amostrasFps.length > 60) this.amostrasFps.shift();
    if (agora - this.ultimoAjuste < 2000 || this.amostrasFps.length < 60) return;
    const media = this.amostrasFps.reduce((a, b) => a + b, 0) / this.amostrasFps.length;
    let novo = this.pixelRatio;
    if (media < 28) novo = Math.max(0.6, this.pixelRatio - 0.2);
    else if (media > 55) novo = Math.min(this.pixelRatioMax, this.pixelRatio + 0.1);
    if (Math.abs(novo - this.pixelRatio) > 0.01) {
      this.pixelRatio = novo;
      this.renderer.setPixelRatio(novo);
      this.redimensionar();
      this.amostrasFps = [];
    }
    this.ultimoAjuste = agora;
  }

  renderizar(): void {
    this.renderer.render(this.cena, this.camera);
  }
}
