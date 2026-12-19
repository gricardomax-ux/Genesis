import { dataDoTempo, SEGUNDOS_POR_DIA } from '../shared/calendario';

/** Cores das séries (validadas para o fundo escuro do painel; usar sempre nesta ordem). */
import { CORES_SERIE } from '../shared/cores';
export { CORES_SERIE };

export interface Serie {
  nome: string;
  valores: number[];
  cor: string;
}

const TINTA = '#c7b394';
const GRADE = 'rgba(243,230,207,0.10)';

/** Data curta de um dia do mundo ("Ano 2, verão"). */
function rotuloDia(dia: number): string {
  const d = dataDoTempo(dia * SEGUNDOS_POR_DIA);
  return `Ano ${d.ano}, ${d.estacao.toLowerCase()}`;
}

/**
 * Gráfico de linhas pequeno em canvas, uma escala só (começa no zero).
 * Toque/arraste mostra a linha-guia com os valores daquele dia.
 */
export class Grafico {
  readonly el = document.createElement('div');
  private readonly canvas = document.createElement('canvas');
  private readonly legenda = document.createElement('div');
  private dias: number[] = [];
  private series: Serie[] = [];
  private guia = -1;

  constructor(
    titulo: string,
    private readonly sufixo = '',
    private readonly altura = 130,
  ) {
    this.el.className = 'grafico';
    this.el.innerHTML = `<div class="grafico-titulo">${titulo}</div>`;
    this.canvas.style.height = `${altura}px`;
    this.legenda.className = 'grafico-legenda';
    this.el.append(this.canvas, this.legenda);
    const mover = (ev: PointerEvent) => {
      const r = this.canvas.getBoundingClientRect();
      const f = (ev.clientX - r.left - 34) / Math.max(1, r.width - 42);
      this.guia = Math.round(Math.max(0, Math.min(1, f)) * (this.dias.length - 1));
      this.desenhar();
    };
    this.canvas.onpointerdown = mover;
    this.canvas.onpointermove = (ev) => {
      if (ev.buttons || ev.pointerType === 'mouse') mover(ev);
    };
    this.canvas.onpointerleave = () => {
      this.guia = -1;
      this.desenhar();
    };
  }

  definir(dias: number[], series: Serie[]): void {
    this.dias = dias;
    this.series = series;
    if (this.guia >= dias.length) this.guia = -1;
    this.legenda.innerHTML =
      series.length >= 2
        ? series
            .map((s) => `<span><i style="background:${s.cor}"></i>${s.nome.replace(/</g, '&lt;')}</span>`)
            .join('')
        : '';
    this.desenhar();
  }

  desenhar(): void {
    const c = this.canvas;
    const w = c.clientWidth || 300;
    const h = this.altura;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (c.width !== Math.round(w * dpr)) c.width = Math.round(w * dpr);
    if (c.height !== Math.round(h * dpr)) c.height = Math.round(h * dpr);
    const g = c.getContext('2d')!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    const esq = 34;
    const dir = 8;
    const topo = 8;
    const base = h - 20;
    const n = this.dias.length;
    g.font = '11px system-ui, sans-serif';
    g.fillStyle = TINTA;
    if (n < 2) {
      g.fillText('Ainda sem dados: espere um dia passar.', esq, h / 2);
      return;
    }
    let max = 1;
    for (const s of this.series) for (const v of s.valores) if (v > max) max = v;
    max = escalaBonita(max);
    const x = (k: number) => esq + (k / (n - 1)) * (w - esq - dir);
    const y = (v: number) => base - (v / max) * (base - topo);
    // Grade e eixo (recessivos).
    g.strokeStyle = GRADE;
    g.lineWidth = 1;
    g.textAlign = 'right';
    g.textBaseline = 'middle';
    for (const f of [0, 0.5, 1]) {
      const yy = y(max * f);
      g.beginPath();
      g.moveTo(esq, yy);
      g.lineTo(w - dir, yy);
      g.stroke();
      g.fillText(formatar(max * f), esq - 5, yy);
    }
    g.textAlign = 'left';
    g.textBaseline = 'alphabetic';
    g.fillText(rotuloDia(this.dias[0]), esq, h - 4);
    g.textAlign = 'right';
    g.fillText(rotuloDia(this.dias[n - 1]), w - dir, h - 4);
    // Linhas.
    g.lineWidth = 2;
    g.lineJoin = 'round';
    for (const s of this.series) {
      g.strokeStyle = s.cor;
      g.beginPath();
      s.valores.forEach((v, k) => (k === 0 ? g.moveTo(x(k), y(v)) : g.lineTo(x(k), y(v))));
      g.stroke();
    }
    // Linha-guia com os valores do dia tocado.
    if (this.guia >= 0) {
      const k = this.guia;
      const xx = x(k);
      g.strokeStyle = 'rgba(243,230,207,0.5)';
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(xx, topo);
      g.lineTo(xx, base);
      g.stroke();
      const linhas = [
        rotuloDia(this.dias[k]),
        ...this.series.map(
          (s) =>
            `${this.series.length > 1 ? s.nome.slice(0, 22) + ': ' : ''}${formatar(s.valores[k] ?? 0)}${this.sufixo}`,
        ),
      ];
      g.font = '12px system-ui, sans-serif';
      const larg = Math.max(...linhas.map((l) => g.measureText(l).width)) + 16;
      const alt = linhas.length * 16 + 8;
      const bx = Math.min(w - larg - 2, Math.max(esq, xx + 8));
      g.fillStyle = 'rgba(20,14,10,0.95)';
      g.fillRect(bx, topo, larg, alt);
      g.textAlign = 'left';
      linhas.forEach((l, j) => {
        if (j > 0 && this.series.length > 1) {
          g.fillStyle = this.series[j - 1].cor;
          g.fillRect(bx + 6, topo + 6 + j * 16, 6, 6);
        }
        g.fillStyle = j === 0 ? TINTA : '#f3e6cf';
        g.fillText(l, bx + (j > 0 && this.series.length > 1 ? 16 : 8), topo + 16 + j * 16);
      });
      for (const s of this.series) {
        g.fillStyle = s.cor;
        g.beginPath();
        g.arc(xx, y(s.valores[k] ?? 0), 4, 0, Math.PI * 2);
        g.fill();
      }
    }
  }
}

function escalaBonita(v: number): number {
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  for (const m of [1, 2, 2.5, 5, 10]) if (v <= m * p) return m * p;
  return 10 * p;
}

function formatar(v: number): string {
  if (v >= 100) return Math.round(v).toString();
  if (v >= 10) return v.toFixed(0);
  return Number.isInteger(v) ? v.toString() : v.toFixed(1);
}
