import { NOMES_CLIMA, paraGlobo, type Terra } from './dados';

/** Atalhos: nome, latitude, longitude e distância da câmera. */
const LUGARES: [string, number, number, number][] = [
  ['Mundo todo', 8, 20, 17500],
  ['Etiópia (o começo)', 5.4, 36.2, 160],
  ['África', 2, 18, 7800],
  ['Nilo', 26.2, 32.2, 900],
  ['Itália', 42, 12.5, 1400],
  ['Himalaia', 27.6, 86.8, 700],
  ['Japão', 37, 137.5, 1900],
  ['Austrália', -26, 134, 4200],
  ['Bering', 65.8, -169, 1600],
  ['Brasil', -13, -53, 4600],
  ['Rio de Janeiro', -22.9, -43.3, 220],
  ['Amazônia', -3.3, -60.3, 260],
];

/** Interface do planeta de teste: voltar, atalhos e onde a câmera está. */
export class TelaPlaneta {
  readonly el = document.createElement('div');
  private readonly onde: HTMLElement;
  private readonly medidas: HTMLElement;

  constructor(aoSair: () => void, irPara: (lat: number, lon: number, dist: number) => void) {
    this.el.className = 'tela-planeta';
    this.el.innerHTML = `<div class="topo"><button data-sair>‹ Menu</button>
        <div class="onde"><b>A Terra (teste)</b><span></span></div><div class="medidas"></div></div>
      <div class="chips">${LUGARES.map(([n], k) => `<button data-lugar="${k}">${n}</button>`).join('')}</div>`;
    this.onde = this.el.querySelector('.onde span')!;
    this.medidas = this.el.querySelector('.medidas')!;
    this.el.querySelector<HTMLElement>('[data-sair]')!.onclick = aoSair;
    this.el.querySelector<HTMLElement>('.chips')!.onclick = (ev) => {
      const k = (ev.target as HTMLElement).closest<HTMLElement>('[data-lugar]')?.dataset.lugar;
      if (k === undefined) return;
      const [, lat, lon, dist] = LUGARES[+k];
      irPara(lat, lon, dist);
    };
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
