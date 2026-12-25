import type { EventoVisto } from '../shared/protocolo';
import { dataDoTempo } from '../shared/calendario';

/** Filtros do diário: rótulo e os tipos de evento que cada um junta. */
const FILTROS = [
  ['nascimento', 'Nascimentos', ['nascimento']],
  ['morte', 'Mortes', ['morte']],
  ['violencia', 'Violência', ['violencia', 'roubo']],
  ['poder', 'Líderes e grupos', ['lider', 'grupo']],
  ['aldeia', 'Aldeias', ['aldeia']],
  ['povo', 'Povos novos', ['povo']],
  ['guerra', 'Guerras', ['guerra']],
  ['troca', 'Trocas', ['troca']],
  ['alianca', 'Alianças', ['alianca']],
  ['casal', 'Casais', ['casal']],
  ['descoberta', 'Descobertas', ['descoberta']],
  ['costume', 'Costumes', ['costume']],
  ['ideia', 'Ideias', ['ideia', 'outro']],
  ['deus', 'Atos de Deus', ['deus']],
] as const;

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
  costume: '#e8b86a',
  guerra: '#ff7043',
  outro: '#c8c8c8',
};

const LIMITE = 150;

const escapar = (t: string) =>
  t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c);

/** "Ano 3, verão: Raka matou Uvo por causa de comida." */
export function linhaDoDiario(e: EventoVisto): string {
  const d = dataDoTempo(e.tempo);
  return `Ano ${d.ano}, ${d.estacao.toLowerCase()}: ${e.texto}`;
}

/**
 * O diário do mundo: tudo de importante que aconteceu, em linguagem natural, do mais novo para o
 * mais antigo. Dá para filtrar por tipo, procurar um nome e ver só o que envolve os marcados.
 */
export class PainelDiario {
  readonly el = document.createElement('div');
  private readonly lista: HTMLElement;
  private readonly resumo: HTMLElement;
  private readonly busca: HTMLInputElement;
  private readonly marcados: HTMLInputElement;
  private ativos = new Set<string>();
  private ultimaAssinatura = '';

  constructor(
    private readonly pedir: (tipos: string[], busca: string, soMarcados: boolean, limite: number) => void,
    private readonly irPara: (uid: number) => void,
  ) {
    this.el.className = 'painel painel-lista painel-diario';
    this.el.innerHTML = `<div class="painel-cabeca"><h2>Diário do mundo</h2><button data-fechar aria-label="Fechar">✕</button></div>
      <input type="search" class="busca-diario" placeholder="Procurar um nome…" aria-label="Procurar um nome" />
      <div class="filtros-diario">${FILTROS.map(
        ([id, n]) => `<button data-filtro="${id}">${n}<small data-conta="${id}"></small></button>`,
      ).join('')}</div>
      <label class="so-marcados"><input type="checkbox" /> Só o que envolve meus marcados</label>
      <p class="nota" data-resumo></p>
      <div class="lista-diario" data-lista></div>`;
    this.lista = this.el.querySelector('[data-lista]')!;
    this.resumo = this.el.querySelector('[data-resumo]')!;
    this.busca = this.el.querySelector('.busca-diario')!;
    this.marcados = this.el.querySelector('.so-marcados input')!;
    this.el.querySelector<HTMLButtonElement>('[data-fechar]')!.onclick = () => this.fechar();
    this.el.querySelectorAll<HTMLButtonElement>('[data-filtro]').forEach((b) => {
      b.onclick = () => {
        const id = b.dataset.filtro!;
        if (this.ativos.has(id)) this.ativos.delete(id);
        else this.ativos.add(id);
        b.classList.toggle('ativo', this.ativos.has(id));
        this.pedirDados();
      };
    });
    let espera = 0;
    this.busca.oninput = () => {
      clearTimeout(espera);
      espera = window.setTimeout(() => this.pedirDados(), 250);
    };
    this.marcados.onchange = () => this.pedirDados();
    this.lista.onclick = (ev) => {
      const alvo = (ev.target as HTMLElement).closest<HTMLElement>('[data-uid]');
      if (alvo && Number(alvo.dataset.uid)) {
        this.fechar();
        this.irPara(Number(alvo.dataset.uid));
      }
    };
  }

  get aberto(): boolean {
    return this.el.classList.contains('aberto');
  }

  abrir(): void {
    this.el.classList.add('aberto');
    this.ultimaAssinatura = '';
    this.pedirDados();
  }

  fechar(): void {
    this.el.classList.remove('aberto');
  }

  pedirDados(): void {
    if (!this.aberto) return;
    const tipos: string[] = [];
    for (const [id, , ts] of FILTROS) if (this.ativos.has(id)) tipos.push(...ts);
    this.pedir(tipos, this.busca.value, this.marcados.checked, LIMITE);
  }

  receber(eventos: EventoVisto[], total: number, contagem: Record<string, number>): void {
    for (const [id, , ts] of FILTROS) {
      const n = ts.reduce((a, t) => a + (contagem[t] ?? 0), 0);
      const el = this.el.querySelector(`[data-conta="${id}"]`);
      if (el) el.textContent = n ? ` ${n}` : '';
    }
    this.resumo.textContent = total
      ? total > eventos.length
        ? `${total} acontecimentos · mostrando os ${eventos.length} mais recentes`
        : `${total} acontecimento${total > 1 ? 's' : ''}`
      : 'Nada encontrado.';
    // Evita refazer a lista (e perder a rolagem) quando nada mudou.
    const assinatura = `${total}|${eventos[0]?.tempo ?? 0}|${eventos.length}`;
    if (assinatura === this.ultimaAssinatura) return;
    this.ultimaAssinatura = assinatura;
    this.lista.innerHTML = eventos
      .map((e) => {
        const d = dataDoTempo(e.tempo);
        const uid = e.uids[0] ?? 0;
        return `<div class="linha-diario${uid ? ' tocavel' : ''}" style="--cor:${CORES[e.tipo] ?? '#888'}"${
          uid ? ` data-uid="${uid}"` : ''
        }><span class="quando">Ano ${d.ano}, ${d.estacao.toLowerCase()}:</span> ${escapar(e.texto)}</div>`;
      })
      .join('');
  }
}
