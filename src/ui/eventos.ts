import type { EventoVisto } from '../shared/protocolo';

/** Cor da borda por tipo de acontecimento. */
const CORES: Record<string, string> = {
  nascimento: '#7cc46a',
  morte: '#9a9a9a',
  violencia: '#e05a4a',
  roubo: '#e0a24a',
  lider: '#ffd77a',
  grupo: '#5aa9d6',
  alianca: '#6ad0c8',
  casal: '#e6a0c4',
  descoberta: '#b9a6e6',
  ideia: '#ffd77a',
  deus: '#fff2b8',
  aldeia: '#d8a86a',
  povo: '#8fd3ff',
  troca: '#9fd08a',
  guerra: '#ff7043',
  outro: '#c8c8c8',
};

const MAX_VISIVEIS = 4;
const DURACAO_MS = 9000;

/**
 * Faixa de acontecimentos recentes no canto da tela ("X e Y formaram um casal").
 * Tocar num acontecimento seleciona a primeira pessoa envolvida.
 */
export class FeedEventos {
  readonly el = document.createElement('div');
  /** Tipos que não aparecem (para não poluir: nascimentos e mortes comuns são muitos). */
  private fila: EventoVisto[] = [];
  private ultimoMostrado = 0;

  constructor(private readonly aoTocar: (uid: number) => void) {
    this.el.className = 'eventos';
    setInterval(() => this.mostrarProximo(), 700);
  }

  adicionar(eventos: EventoVisto[]): void {
    this.fila.push(...eventos);
    // Em velocidades altas chegam muitos: guarda só os mais recentes.
    if (this.fila.length > 12) this.fila = this.fila.slice(-12);
  }

  limpar(): void {
    this.fila = [];
    this.el.innerHTML = '';
  }

  private mostrarProximo(): void {
    const e = this.fila.shift();
    if (!e) return;
    const agora = performance.now();
    if (agora - this.ultimoMostrado < 600) {
      this.fila.unshift(e);
      return;
    }
    this.ultimoMostrado = agora;
    const div = document.createElement('div');
    div.className = 'evento';
    div.style.setProperty('--cor', CORES[e.tipo] ?? '#888');
    div.textContent = e.texto;
    if (e.uids.length) div.onclick = () => this.aoTocar(e.uids[0]);
    this.el.append(div);
    while (this.el.children.length > MAX_VISIVEIS) this.el.firstElementChild?.remove();
    setTimeout(() => div.classList.add('saindo'), DURACAO_MS);
    setTimeout(() => div.remove(), DURACAO_MS + 700);
  }
}
