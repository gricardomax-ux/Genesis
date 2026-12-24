import { NOMES_CLIMA, paraGlobo, type Terra } from './dados';

/** Interface do planeta de teste: voltar e onde a câmera está. */
export class TelaPlaneta {
  readonly el = document.createElement('div');
  private readonly onde: HTMLElement;
  private readonly medidas: HTMLElement;

  constructor(aoSair: () => void) {
    this.el.className = 'tela-planeta';
    this.el.innerHTML = `<div class="topo"><button data-sair>‹ Menu</button>
        <div class="onde"><b>A Terra (teste)</b><span></span></div><div class="medidas"></div></div>`;
    this.onde = this.el.querySelector('.onde span')!;
    this.medidas = this.el.querySelector('.medidas')!;
    this.el.querySelector<HTMLElement>('[data-sair]')!.onclick = aoSair;
  }

  atualizar(terra: Terra, x: number, z: number, fps: number, nitidez: number, triangulos: number): void {
    const { lat, lon } = paraGlobo(x, z);
    const grau = (v: number, mais: string, menos: string) =>
      `${Math.abs(v).toFixed(1)}°${v >= 0 ? mais : menos}`;
    const agua = terra.costa(x, z) <= 0;
    const alt = Math.round(terra.altitude(x, z) / 10) * 10;
    const lugar = agua
      ? alt < 0
        ? `Mar, ${(-alt).toLocaleString('pt-BR')} m de fundo`
        : 'Lago'
      : `${NOMES_CLIMA[terra.clima(x, z)]}, ${Math.max(0, alt).toLocaleString('pt-BR')} m de altitude`;
    this.onde.textContent = `${lugar} · ${grau(lat, 'N', 'S')} ${grau(lon, 'L', 'O')}`;
    this.medidas.textContent = `${Math.round(fps)} fps · ${nitidez.toFixed(1)}x · ${Math.round(triangulos / 1000)} mil`;
  }
}
