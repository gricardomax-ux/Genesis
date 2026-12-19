import type { AlvoIdeia } from '../shared/protocolo';
import { INTENSIDADES, INTENSIDADE_PADRAO, MODIFICADORES } from '../ideias/partes';
import { VERBOS } from '../ideias/verbos';
import { ALVOS, NOMES_CATEGORIA } from '../ideias/alvos';
import { PRESETS } from '../ideias/presets';
import {
  compativel,
  contarIdeias,
  ideiaAleatoria,
  textoIdeia,
  type IdeiaEscolhida,
} from '../ideias/gramatica';
import { BuscaIdeias } from '../ideias/busca';

/**
 * Menu de ideias (a lupa): busca instantânea, construtor em colunas, ideias prontas,
 * recentes, favoritas e o que já está se espalhando. Embaixo, a ideia escolhida, a força,
 * em quem plantar e o botão de plantar.
 */

const escapar = (t: string) =>
  t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c);

const fmt = (n: number) => n.toLocaleString('pt-BR');

const ABAS = [
  ['buscar', 'Buscar'],
  ['construir', 'Construir'],
  ['prontas', 'Prontas'],
  ['recentes', 'Recentes'],
  ['favoritas', 'Favoritas'],
  ['sociedade', 'Espalhando'],
] as const;
type Aba = (typeof ABAS)[number][0];

/** O que a tela sabe na hora de escolher em quem plantar. */
export interface ContextoAlvo {
  pessoa: { uid: number; nome: string; bando: string; x: number; z: number } | null;
  centro: { x: number; z: number; dist: number };
}

export interface AcoesLupa {
  plantar: (ideia: IdeiaEscolhida, alvo: AlvoIdeia, descricao: string) => void;
  pedirNomes: () => void;
  contexto: () => ContextoAlvo;
}

type TipoAlvo = 'pessoa' | 'bando' | 'perto' | 'centro' | 'grupo';

/** Sorteio fora da simulação (a tela pode usar crypto). */
const aleatorio = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;

const CHAVE_RECENTES = 'genesis-ideias-recentes';
const CHAVE_FAVORITAS = 'genesis-ideias-favoritas';

function lerLista(chave: string): IdeiaEscolhida[] {
  try {
    const v = JSON.parse(localStorage.getItem(chave) ?? '[]');
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

export class MenuIdeias {
  readonly el = document.createElement('div');
  private readonly busca = new BuscaIdeias();
  private aba: Aba = 'buscar';
  private atual: IdeiaEscolhida | null = null;
  private tipoAlvo: TipoAlvo = 'perto';
  private grupoEscolhido = -1;
  private grupos: { id: number; nome: string }[] = [];
  private nPessoas = 0;
  private resumo: { texto: string; crentes: number }[] = [];
  private recentes = lerLista(CHAVE_RECENTES);
  private favoritas = lerLista(CHAVE_FAVORITAS);
  // Construtor.
  private cInt = INTENSIDADE_PADRAO;
  private cVerbo = 0;
  private cAlvo = 0;
  private cMod = -1;
  private cCategoria = 'elemento';
  private cPronta = PRESETS[0].categoria;
  private resultados: IdeiaEscolhida[] = [];

  private readonly entrada: HTMLInputElement;
  private readonly contador: HTMLElement;
  private readonly corpo: HTMLElement;
  private readonly previa: HTMLElement;
  private readonly forca: HTMLInputElement;
  private readonly forcaTexto: HTMLElement;
  private readonly alvosEl: HTMLElement;
  private readonly botaoPlantar: HTMLButtonElement;
  private readonly botaoFav: HTMLButtonElement;

  constructor(private readonly acoes: AcoesLupa) {
    this.el.className = 'painel painel-lista painel-ideias';
    this.el.innerHTML = `
      <div class="painel-cabeca"><h2>💡 Ideias</h2><button data-fechar aria-label="Fechar">✕</button></div>
      <div class="busca-linha">
        <input data-entrada type="search" placeholder="Digite uma ideia… (ex.: temer o fogo)" autocomplete="off" autocapitalize="off" spellcheck="false" />
        <button data-sorte aria-label="Ideia aleatória" title="Surpreenda-me">🎲</button>
      </div>
      <div class="contador" data-contador></div>
      <div class="abas abas-ideias">${ABAS.map(([id, n]) => `<button data-aba="${id}">${n}</button>`).join('')}</div>
      <div class="ideias-corpo" data-corpo></div>
      <div class="ideias-rodape">
        <div class="previa"><span data-previa>Escolha uma ideia</span><button data-fav aria-label="Favoritar">☆</button></div>
        <div class="linha-forca"><label>Força</label><input data-forca type="range" min="0" max="${INTENSIDADES.length - 1}" step="1" value="${INTENSIDADE_PADRAO}" /><span data-forca-texto></span></div>
        <div class="alvos" data-alvos></div>
        <button class="principal plantar" data-plantar disabled>✨ Plantar ideia</button>
      </div>`;
    const q = <T extends HTMLElement>(s: string) => this.el.querySelector<T>(s)!;
    this.entrada = q('[data-entrada]');
    this.contador = q('[data-contador]');
    this.corpo = q('[data-corpo]');
    this.previa = q('[data-previa]');
    this.forca = q('[data-forca]');
    this.forcaTexto = q('[data-forca-texto]');
    this.alvosEl = q('[data-alvos]');
    this.botaoPlantar = q('[data-plantar]');
    this.botaoFav = q('[data-fav]');

    q<HTMLButtonElement>('[data-fechar]').onclick = () => this.fechar();
    this.entrada.oninput = () => {
      if (this.aba !== 'buscar') this.trocarAba('buscar');
      else this.render();
    };
    q<HTMLButtonElement>('[data-sorte]').onclick = () => this.escolher(ideiaAleatoria(aleatorio));
    this.el.querySelectorAll<HTMLButtonElement>('[data-aba]').forEach((b) => {
      b.onclick = () => this.trocarAba(b.dataset.aba as Aba);
    });
    this.forca.oninput = () => {
      if (this.atual) this.atual = { ...this.atual, int: Number(this.forca.value) };
      this.cInt = Number(this.forca.value);
      this.mostrarAtual();
    };
    this.botaoFav.onclick = () => this.alternarFavorita();
    this.botaoPlantar.onclick = () => this.plantar();
    this.corpo.onclick = (ev) => this.cliqueCorpo(ev);
    this.alvosEl.onclick = (ev) => {
      const b = (ev.target as HTMLElement).closest<HTMLElement>('[data-alvo]');
      if (!b) return;
      this.tipoAlvo = b.dataset.alvo as TipoAlvo;
      this.renderAlvos();
    };
    this.alvosEl.onchange = (ev) => {
      const s = ev.target as HTMLSelectElement;
      this.grupoEscolhido = Number(s.value);
      this.tipoAlvo = 'grupo';
      this.renderAlvos();
    };
  }

  get aberto(): boolean {
    return this.el.classList.contains('aberto');
  }

  /** Abre o menu; `paraPessoa` já deixa marcado "só essa pessoa". */
  abrir(paraPessoa = false): void {
    this.el.classList.add('aberto');
    if (paraPessoa && this.acoes.contexto().pessoa) this.tipoAlvo = 'pessoa';
    this.acoes.pedirNomes();
    this.render();
    this.mostrarAtual();
    // No celular, abrir o teclado sozinho cobre o menu; só foca no computador.
    if (matchMedia('(pointer: fine)').matches) this.entrada.focus();
  }

  fechar(): void {
    this.el.classList.remove('aberto');
    this.entrada.blur();
  }

  /** Nomes de pessoas e bandos vivos (para a busca e para escolher o bando) e o resumo das ideias. */
  receberNomes(
    pessoas: { uid: number; nome: string }[],
    grupos: { id: number; nome: string }[],
    resumo: { texto: string; crentes: number }[],
  ): void {
    this.grupos = grupos;
    this.nPessoas = pessoas.length;
    this.resumo = resumo;
    this.busca.definirNomes([...pessoas, ...grupos.map((g) => ({ grupo: g.id, nome: g.nome }))]);
    if (!this.aberto) return;
    if (this.aba === 'sociedade' || this.aba === 'buscar') this.render();
    this.renderAlvos();
  }

  private trocarAba(a: Aba): void {
    this.aba = a;
    if (a === 'sociedade') this.acoes.pedirNomes();
    this.render();
  }

  private render(): void {
    this.el
      .querySelectorAll<HTMLButtonElement>('[data-aba]')
      .forEach((b) => b.classList.toggle('ativo', b.dataset.aba === this.aba));
    const total = contarIdeias(this.nPessoas, this.grupos.length);
    let info = `${fmt(total)} ideias possíveis`;
    let html = '';
    switch (this.aba) {
      case 'buscar': {
        const texto = this.entrada.value;
        if (!texto.trim()) {
          html = `<p class="nota">Escreva do seu jeito: <b>temer o fogo</b>, <b>adorar o sol obsessivamente</b>, <b>dividir comida com estranhos</b>… Acentos e erros de digitação não atrapalham. Se nada servir, a ideia é plantada exatamente como você escreveu.</p>`;
          break;
        }
        const t0 = performance.now();
        const res = this.busca.buscar(texto, 40);
        const ms = performance.now() - t0;
        info = `${res.length} resultados em ${ms < 1 ? '<1' : Math.round(ms)} ms · ${fmt(total)} ideias possíveis`;
        this.resultados = res.map((r) => r.ideia);
        html = `<div class="lista">${res.map((r, k) => `<button class="item${r.ideia.tipo === 'livre' ? ' livre' : ''}" data-res="${k}">${r.ideia.tipo === 'preset' ? '📜 ' : r.ideia.tipo === 'livre' ? '✍️ ' : ''}${escapar(r.texto)}</button>`).join('')}</div>`;
        break;
      }
      case 'construir':
        html = this.htmlConstrutor();
        break;
      case 'prontas': {
        const cats = [...new Set(PRESETS.map((p) => p.categoria))];
        html = `<div class="chips">${cats.map((c) => `<button data-pcat="${escapar(c)}" class="${c === this.cPronta ? 'ativo' : ''}">${escapar(c)}</button>`).join('')}</div>
          <div class="lista">${PRESETS.filter((p) => p.categoria === this.cPronta)
            .map((p) => `<button class="item" data-preset="${p.id}">${escapar(p.texto)}</button>`)
            .join('')}</div>`;
        break;
      }
      case 'recentes':
      case 'favoritas': {
        const lista = this.aba === 'recentes' ? this.recentes : this.favoritas;
        this.resultados = lista;
        html = lista.length
          ? `<div class="lista">${lista.map((r, k) => `<button class="item" data-res="${k}">${escapar(this.textoSeguro(r))}</button>`).join('')}</div>`
          : `<p class="nota">${this.aba === 'recentes' ? 'As ideias que você plantar aparecem aqui.' : 'Toque na ☆ ao lado de uma ideia para guardar aqui.'}</p>`;
        break;
      }
      case 'sociedade':
        html = this.resumo.length
          ? `<p class="nota">Quantas pessoas vivas acreditam de verdade em cada ideia plantada. Ideias passam de boca em boca: podem crescer ou sumir.</p>
             <div class="lista">${this.resumo
               .map(
                 (r) =>
                   `<div class="item espalhando"><span class="texto">${escapar(r.texto)}</span><span class="crentes">👥 ${r.crentes}</span></div>`,
               )
               .join('')}</div>`
          : '<p class="nota">Nenhuma ideia plantada ainda.</p>';
        break;
    }
    this.contador.textContent = info;
    this.corpo.innerHTML = html;
    if (this.aba === 'construir') this.rolarParaEscolhidos();
  }

  private htmlConstrutor(): string {
    const verbo = VERBOS[this.cVerbo];
    const coluna = (titulo: string, itens: string) =>
      `<div class="coluna"><div class="coluna-titulo">${titulo}</div><div class="coluna-itens">${itens}</div></div>`;
    const ints = INTENSIDADES.map(
      (x) => `<button data-cint="${x.id}" class="${x.id === this.cInt ? 'ativo' : ''}">${x.texto}</button>`,
    ).join('');
    const verbos = VERBOS.map(
      (v) =>
        `<button data-cverbo="${v.id}" class="${v.id === this.cVerbo ? 'ativo' : ''}">${escapar(v.texto)}</button>`,
    ).join('');
    const cats = Object.keys(NOMES_CATEGORIA).filter((c) =>
      ALVOS.some((a) => a.categoria === c && compativel(verbo, a)),
    );
    if (!cats.includes(this.cCategoria)) this.cCategoria = cats[0];
    const alvos = ALVOS.filter((a) => a.categoria === this.cCategoria && compativel(verbo, a))
      .map(
        (a) =>
          `<button data-calvo="${a.id}" class="${a.id === this.cAlvo ? 'ativo' : ''}">${escapar(a.texto)}</button>`,
      )
      .join('');
    const mods =
      `<button data-cmod="-1" class="${this.cMod === -1 ? 'ativo' : ''}">(nenhum)</button>` +
      MODIFICADORES.map(
        (m) =>
          `<button data-cmod="${m.id}" class="${m.id === this.cMod ? 'ativo' : ''}">${escapar(m.texto)}</button>`,
      ).join('');
    const chips = cats
      .map(
        (c) =>
          `<button data-ccat="${c}" class="${c === this.cCategoria ? 'ativo' : ''}">${NOMES_CATEGORIA[c]}</button>`,
      )
      .join('');
    return `<div class="chips">${chips}</div><div class="colunas">${coluna('Ação', verbos)}${coluna('Alvo', alvos)}${coluna('Força', ints)}${coluna('Detalhe', mods)}</div>`;
  }

  private rolarParaEscolhidos(): void {
    for (const b of this.corpo.querySelectorAll<HTMLElement>('.coluna-itens .ativo')) {
      const col = b.parentElement!;
      col.scrollTop = b.offsetTop - col.offsetTop - col.clientHeight / 2;
    }
  }

  private cliqueCorpo(ev: MouseEvent): void {
    const b = (ev.target as HTMLElement).closest<HTMLElement>('button');
    if (!b) return;
    const d = b.dataset;
    if (d.res !== undefined) return this.escolher(this.resultados[Number(d.res)]);
    if (d.preset !== undefined)
      return this.escolher({ tipo: 'preset', id: Number(d.preset), int: this.cInt });
    if (d.pcat !== undefined) {
      this.cPronta = d.pcat;
      return this.render();
    }
    if (d.ccat !== undefined) this.cCategoria = d.ccat;
    if (d.cint !== undefined) this.cInt = Number(d.cint);
    if (d.cmod !== undefined) this.cMod = Number(d.cmod);
    if (d.cverbo !== undefined) {
      this.cVerbo = Number(d.cverbo);
      if (!compativel(VERBOS[this.cVerbo], ALVOS[this.cAlvo])) {
        const a = ALVOS.find((x) => compativel(VERBOS[this.cVerbo], x));
        this.cAlvo = a ? a.id : 0;
        this.cCategoria = ALVOS[this.cAlvo].categoria;
      }
    }
    if (d.calvo !== undefined) this.cAlvo = Number(d.calvo);
    const scrolls = [...this.corpo.querySelectorAll<HTMLElement>('.coluna-itens')].map((c) => c.scrollTop);
    this.atual = { tipo: 'gerada', verbo: this.cVerbo, alvo: this.cAlvo, int: this.cInt, mod: this.cMod };
    this.corpo.innerHTML = this.htmlConstrutor();
    this.corpo
      .querySelectorAll<HTMLElement>('.coluna-itens')
      .forEach((c, k) => (c.scrollTop = scrolls[k] ?? 0));
    this.mostrarAtual();
  }

  /** Escolhe uma ideia (da busca, das prontas, do sorteio...). */
  private escolher(ideia: IdeiaEscolhida): void {
    this.atual = ideia;
    if (ideia.tipo === 'gerada') {
      this.cVerbo = ideia.verbo;
      if (ideia.alvo >= 0) {
        this.cAlvo = ideia.alvo;
        this.cCategoria = ALVOS[ideia.alvo].categoria;
      }
      this.cMod = ideia.mod;
    }
    this.cInt = ideia.int;
    this.mostrarAtual();
  }

  private textoSeguro(i: IdeiaEscolhida): string {
    try {
      return textoIdeia(i);
    } catch {
      return '?';
    }
  }

  private mostrarAtual(): void {
    const a = this.atual;
    this.forca.value = String(a ? a.int : this.cInt);
    this.forcaTexto.textContent = INTENSIDADES[Number(this.forca.value)].texto;
    this.previa.textContent = a ? this.textoSeguro(a) : 'Escolha uma ideia';
    this.previa.classList.toggle('vazia', !a);
    this.botaoPlantar.disabled = !a;
    const fav = !!a && this.favoritas.some((f) => this.textoSeguro(f) === this.textoSeguro(a));
    this.botaoFav.textContent = fav ? '★' : '☆';
    this.botaoFav.classList.toggle('marcado', fav);
    this.renderAlvos();
  }

  private renderAlvos(): void {
    const ctx = this.acoes.contexto();
    const p = ctx.pessoa;
    const bandoId = p ? (this.grupos.find((g) => g.nome === p.bando)?.id ?? -1) : -1;
    if ((this.tipoAlvo === 'pessoa' && !p) || (this.tipoAlvo === 'bando' && bandoId < 0))
      this.tipoAlvo = p ? 'perto' : 'centro';
    if (this.tipoAlvo === 'grupo' && !this.grupos.some((g) => g.id === this.grupoEscolhido))
      this.tipoAlvo = 'centro';
    const raioCentro = this.raioCentro(ctx.centro.dist);
    const op = (id: TipoAlvo, texto: string) =>
      `<button data-alvo="${id}" class="${this.tipoAlvo === id ? 'ativo' : ''}">${texto}</button>`;
    let html = '';
    if (p) {
      html += op('pessoa', `👤 ${escapar(p.nome)}`);
      if (bandoId >= 0) html += op('bando', `🏕️ ${escapar(p.bando)}`);
      html += op('perto', '◎ Todos perto dela');
    }
    html += op('centro', `🎯 Centro da tela (${raioCentro} m)`);
    html += `<select data-grupo aria-label="Escolher um bando" class="${this.tipoAlvo === 'grupo' ? 'ativo' : ''}"><option value="-1">Um bando…</option>${this.grupos
      .map(
        (g) =>
          `<option value="${g.id}" ${g.id === this.grupoEscolhido && this.tipoAlvo === 'grupo' ? 'selected' : ''}>${escapar(g.nome)}</option>`,
      )
      .join('')}</select>`;
    this.alvosEl.innerHTML = html;
  }

  private raioCentro(dist: number): number {
    return Math.round(Math.max(15, Math.min(150, dist * 0.25)) / 5) * 5;
  }

  private plantar(): void {
    const a = this.atual;
    if (!a) return;
    const ctx = this.acoes.contexto();
    const p = ctx.pessoa;
    let alvo: AlvoIdeia;
    let desc: string;
    switch (this.tipoAlvo) {
      case 'pessoa':
        alvo = { tipo: 'pessoa', uid: p!.uid };
        desc = p!.nome;
        break;
      case 'bando': {
        const g = this.grupos.find((x) => x.nome === p!.bando)!;
        alvo = { tipo: 'grupo', id: g.id };
        desc = g.nome;
        break;
      }
      case 'perto':
        alvo = { tipo: 'raio', x: p!.x, z: p!.z, r: 40 };
        desc = `todos perto de ${p!.nome}`;
        break;
      case 'grupo': {
        const g = this.grupos.find((x) => x.id === this.grupoEscolhido)!;
        alvo = { tipo: 'grupo', id: g.id };
        desc = g.nome;
        break;
      }
      default:
        alvo = { tipo: 'raio', x: ctx.centro.x, z: ctx.centro.z, r: this.raioCentro(ctx.centro.dist) };
        desc = 'o centro da tela';
    }
    this.acoes.plantar(a, alvo, desc);
    this.recentes = [a, ...this.recentes.filter((r) => this.textoSeguro(r) !== this.textoSeguro(a))].slice(
      0,
      25,
    );
    localStorage.setItem(CHAVE_RECENTES, JSON.stringify(this.recentes));
    this.fechar();
  }

  private alternarFavorita(): void {
    const a = this.atual;
    if (!a) return;
    const t = this.textoSeguro(a);
    const i = this.favoritas.findIndex((f) => this.textoSeguro(f) === t);
    if (i >= 0) this.favoritas.splice(i, 1);
    else this.favoritas.unshift(a);
    localStorage.setItem(CHAVE_FAVORITAS, JSON.stringify(this.favoritas.slice(0, 60)));
    this.mostrarAtual();
    if (this.aba === 'favoritas') this.render();
  }
}
