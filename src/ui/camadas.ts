import type { ItemLegenda, ModoCamada } from '../shared/protocolo';
import { hexDe } from '../shared/cores';

const MODOS: [ModoCamada, string, string][] = [
  ['nenhuma', 'Cores normais', 'Roupas de cada um'],
  ['grupo', 'Grupo / povo', 'Cada grupo com sua cor'],
  ['humor', 'Humor', 'Do mais infeliz ao mais feliz'],
  ['crenca', 'Ideologia', 'A crença mais forte de cada um'],
  ['forca', 'Uma crença', 'Quem acredita e quem rejeita'],
];

/** Cores das linhas de relação (as mesmas da legenda). */
export const COR_FAMILIA = 0x338ced;
export const COR_AMIZADE = 0x00a888;
export const COR_INIMIZADE = 0xe76624;

const escapar = (t: string) =>
  t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c);

/**
 * Camadas: pinta as pessoas no mapa (roupa de perto, pontinho de longe) por grupo, humor,
 * ideologia ou força de uma crença; e liga as linhas de relação da pessoa selecionada.
 * Com uma camada ligada, a legenda fica num cantinho da tela.
 */
export class PainelCamadas {
  readonly el = document.createElement('div');
  /** Legenda compacta que fica na tela com o painel fechado. */
  readonly chip = document.createElement('div');
  modo: ModoCamada = 'nenhuma';
  crenca = -1;
  linhas = true;
  private legenda: ItemLegenda[] = [];
  private crencas: { id: number; texto: string }[] = [];

  constructor(
    private readonly mudar: (modo: ModoCamada, crenca: number) => void,
    private readonly aoMudarLinhas: (ligado: boolean) => void,
  ) {
    this.el.className = 'painel painel-lista painel-camadas';
    this.chip.className = 'chip-camada';
    this.chip.onclick = () => this.abrir();
    this.render();
  }

  get aberto(): boolean {
    return this.el.classList.contains('aberto');
  }

  abrir(): void {
    this.el.classList.add('aberto');
    this.render();
  }

  fechar(): void {
    this.el.classList.remove('aberto');
  }

  receber(modo: ModoCamada, legenda: ItemLegenda[], crencas: { id: number; texto: string }[]): void {
    if (modo !== this.modo) return;
    this.legenda = legenda;
    const mudouLista = crencas.map((c) => c.id).join() !== this.crencas.map((c) => c.id).join();
    this.crencas = crencas;
    if (this.modo === 'forca' && this.crenca < 0 && crencas.length) {
      this.escolher('forca', crencas[0].id);
      return;
    }
    // Só refaz o painel inteiro se a lista de crenças mudou (não fecha o seletor à toa).
    if (mudouLista && this.modo === 'forca') this.render();
    else this.atualizarLegenda();
  }

  private atualizarLegenda(): void {
    const leg = this.el.querySelector('[data-legenda]');
    if (leg) leg.innerHTML = this.htmlLegenda();
    const nome = MODOS.find((m) => m[0] === this.modo)?.[1] ?? '';
    const titulo =
      this.modo === 'forca' ? (this.crencas.find((c) => c.id === this.crenca)?.texto ?? nome) : nome;
    this.chip.hidden = this.modo === 'nenhuma';
    this.chip.innerHTML = `<b>${escapar(titulo)}</b>${this.htmlLegenda(6)}`;
  }

  private escolher(modo: ModoCamada, crenca = this.crenca): void {
    this.modo = modo;
    this.crenca = crenca;
    if (modo === 'nenhuma') this.legenda = [];
    this.mudar(modo, crenca);
    this.render();
  }

  private htmlLegenda(max = 99): string {
    const resto = this.legenda.length - max;
    return this.legenda
      .slice(0, resto > 0 ? max - 1 : max)
      .map(
        (l) =>
          `<div class="item-legenda"><i style="background:${hexDe(l.cor)}"></i>${escapar(l.texto)}</div>`,
      )
      .join('')
      .concat(resto > 0 ? `<div class="item-legenda">+ ${resto + 1} no painel</div>` : '');
  }

  private render(): void {
    const opcoes = this.crencas
      .map(
        (c) =>
          `<option value="${c.id}"${c.id === this.crenca ? ' selected' : ''}>${escapar(c.texto)}</option>`,
      )
      .join('');
    this.el.innerHTML = `<div class="painel-cabeca"><h2>Camadas</h2><button data-fechar aria-label="Fechar">✕</button></div>
      <p class="nota">Pinta as pessoas no mapa: a roupa de perto e o pontinho de longe.</p>
      <div class="modos-camada">${MODOS.map(
        ([id, n, d]) =>
          `<button data-modo="${id}" class="${id === this.modo ? 'ativo' : ''}"><b>${n}</b><small>${d}</small></button>`,
      ).join('')}</div>
      ${
        this.modo === 'forca'
          ? `<label class="escolha-crenca">Crença: <select data-crenca>${opcoes || '<option>Carregando…</option>'}</select></label>`
          : ''
      }
      <div class="legenda-camada" data-legenda></div>
      <label class="so-marcados"><input type="checkbox" data-linhas ${this.linhas ? 'checked' : ''}/> Linhas de relação da pessoa selecionada</label>
      <div class="legenda-camada">
        <div class="item-legenda"><i style="background:${hexDe(COR_FAMILIA)}"></i>Família</div>
        <div class="item-legenda"><i style="background:${hexDe(COR_AMIZADE)}"></i>Amizade</div>
        <div class="item-legenda"><i style="background:${hexDe(COR_INIMIZADE)}"></i>Inimizade</div>
      </div>`;
    this.el.querySelector<HTMLButtonElement>('[data-fechar]')!.onclick = () => this.fechar();
    this.el.querySelectorAll<HTMLButtonElement>('[data-modo]').forEach((b) => {
      b.onclick = () => this.escolher(b.dataset.modo as ModoCamada);
    });
    const sel = this.el.querySelector<HTMLSelectElement>('[data-crenca]');
    if (sel) sel.onchange = () => this.escolher('forca', Number(sel.value));
    const lin = this.el.querySelector<HTMLInputElement>('[data-linhas]')!;
    lin.onchange = () => {
      this.linhas = lin.checked;
      this.aoMudarLinhas(lin.checked);
    };
    this.atualizarLegenda();
  }
}
