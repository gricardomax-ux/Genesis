import type { DetalhesPessoa } from '../shared/protocolo';

/** Abas do painel; só "Resumo" tem conteúdo no marco 2. */
const ABAS = [
  ['resumo', 'Resumo'],
  ['mente', 'Mente'],
  ['relacoes', 'Relações'],
  ['memorias', 'Memórias'],
  ['historico', 'Histórico'],
] as const;
type Aba = (typeof ABAS)[number][0];

const BARRAS: [keyof DetalhesPessoa['necessidades'], string, string][] = [
  ['comida', 'Comida', '#e0a24a'],
  ['agua', 'Água', '#5aa9d6'],
  ['energia', 'Energia', '#b9a6e6'],
  ['saude', 'Saúde', '#7cc46a'],
];

const escapar = (s: string) =>
  s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export interface AcoesPainel {
  seguir: (ligado: boolean) => void;
  fechar: () => void;
}

/**
 * Folha deslizante de baixo para cima com o que se passa na cabeça da pessoa selecionada.
 * Toque na alça recolhe/expande.
 */
export class PainelPessoa {
  readonly el = document.createElement('div');
  private aba: Aba = 'resumo';
  private seguindo = false;
  private ultimo: DetalhesPessoa | null = null;
  uid = 0;

  constructor(private readonly acoes: AcoesPainel) {
    this.el.className = 'folha';
    this.el.innerHTML = `
      <button class="folha-alca" aria-label="Recolher ou expandir"><span></span></button>
      <div class="folha-topo">
        <div class="folha-titulo"><div class="nome" data-nome></div><div class="sub" data-sub></div></div>
        <button data-seguir>Seguir</button>
        <button data-fechar aria-label="Fechar">✕</button>
      </div>
      <div class="abas">${ABAS.map(([id, nome]) => `<button data-aba="${id}">${nome}</button>`).join('')}</div>
      <div class="folha-conteudo" data-conteudo></div>`;
    this.el.querySelector<HTMLButtonElement>('.folha-alca')!.onclick = () =>
      this.el.classList.toggle('recolhida');
    this.el.querySelector<HTMLButtonElement>('[data-fechar]')!.onclick = () => this.acoes.fechar();
    const botaoSeguir = this.el.querySelector<HTMLButtonElement>('[data-seguir]')!;
    botaoSeguir.onclick = () => {
      this.definirSeguindo(!this.seguindo);
      this.acoes.seguir(this.seguindo);
    };
    this.el.querySelectorAll<HTMLButtonElement>('[data-aba]').forEach((b) => {
      b.onclick = () => {
        this.aba = b.dataset.aba as Aba;
        this.render();
      };
    });
  }

  definirSeguindo(ligado: boolean): void {
    this.seguindo = ligado;
    const b = this.el.querySelector<HTMLButtonElement>('[data-seguir]')!;
    b.classList.toggle('ativo', ligado);
    b.textContent = ligado ? 'Seguindo' : 'Seguir';
  }

  abrir(uid: number): void {
    if (uid !== this.uid) {
      this.ultimo = null;
      this.definirSeguindo(false);
    }
    this.uid = uid;
    this.el.classList.add('aberta');
    this.el.classList.remove('recolhida');
    this.render();
  }

  fechar(): void {
    this.el.classList.remove('aberta');
    this.uid = 0;
    this.definirSeguindo(false);
  }

  get aberto(): boolean {
    return this.el.classList.contains('aberta');
  }

  atualizar(d: DetalhesPessoa | null): void {
    this.ultimo = d;
    this.render();
  }

  private render(): void {
    const d = this.ultimo;
    this.el
      .querySelectorAll<HTMLButtonElement>('[data-aba]')
      .forEach((b) => b.classList.toggle('ativo', b.dataset.aba === this.aba));
    const nome = this.el.querySelector<HTMLElement>('[data-nome]')!;
    const sub = this.el.querySelector<HTMLElement>('[data-sub]')!;
    const conteudo = this.el.querySelector<HTMLElement>('[data-conteudo]')!;
    if (!d) {
      nome.textContent = this.uid ? '…' : '';
      sub.textContent = '';
      conteudo.innerHTML = '';
      return;
    }
    nome.textContent = d.nome;
    sub.textContent = `${d.sexo}, ${d.idade} ${d.idade === 1 ? 'ano' : 'anos'} · ${d.bando}`;
    if (this.aba !== 'resumo') {
      const marco = this.aba === 'mente' || this.aba === 'relacoes' || this.aba === 'memorias' ? 3 : 6;
      conteudo.innerHTML = `<p class="em-breve">Esta aba chega no marco ${marco}.</p>`;
      return;
    }
    const barras = BARRAS.map(([chave, rotulo, cor]) => {
      const v = Math.round(d.necessidades[chave]);
      const alerta = v < 25 ? ' alerta' : '';
      return `<div class="barra${alerta}"><span class="rotulo">${rotulo}</span>
        <span class="trilho"><span class="valor" style="width:${v}%;background:${cor}"></span></span>
        <span class="num">${v}</span></div>`;
    }).join('');
    conteudo.innerHTML = `
      <div class="acao-atual">${escapar(d.acao)}</div>
      <div class="pensamento">“${escapar(d.pensamento)}”</div>
      <div class="barras">${barras}</div>`;
  }
}
