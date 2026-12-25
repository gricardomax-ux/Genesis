import type { DescobertaVista, EstatisticasVistas } from '../shared/protocolo';
import { CORES_SERIE, Grafico } from './grafico';
import { htmlDescobertas } from './listas';
import { PaginaPessoas } from './busca-pessoas';

const ABAS = [
  ['geral', 'Geral'],
  ['pessoas', '🔍 Pessoas'],
  ['grupos', 'Grupos'],
  ['crencas', 'Crenças'],
  ['descobertas', 'Descobertas'],
] as const;
type Aba = (typeof ABAS)[number][0];

const escapar = (t: string) =>
  t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c);

const hex = ([r, g, b]: [number, number, number]) =>
  `rgb(${Math.round(r * 255)},${Math.round(g * 255)},${Math.round(b * 255)})`;

type GrupoVisto = EstatisticasVistas['grupos'][number];

/** Como o povo vive e com quem se dá: casas, trocas, alianças e guerras. */
function htmlVida(g: GrupoVisto): string {
  const l: string[] = [];
  if (g.aldeiaHa >= 0)
    l.push(
      g.aldeiaHa === 0
        ? 'Virou aldeia este ano'
        : `Aldeia há ${g.aldeiaHa} ${g.aldeiaHa === 1 ? 'ano' : 'anos'}`,
    );
  l.push(...g.obras);
  const linhas = [l.length ? `<div class="quem">${escapar(l.join(' · '))}</div>` : ''];
  if (g.oficios) linhas.push(`<div class="quem">${escapar(g.oficios)}</div>`);
  if (g.costumes.length)
    linhas.push(
      `<div class="quem"><b>Costumes:</b> ${escapar(g.costumes.join(' · '))}${g.moeda ? `. O dinheiro daqui são ${escapar(g.moeda)}` : ''}</div>`,
    );
  const laco = (classe: string, rotulo: string, nomes: string[]) => {
    if (nomes.length) linhas.push(`<div class="quem ${classe}">${rotulo} ${escapar(nomes.join(', '))}</div>`);
  };
  laco('laco-guerra', '⚔ Em guerra com', g.guerras);
  laco('laco-alianca', '🤝 Aliança com', g.aliados);
  laco('laco-troca', '⇄ Troca com', g.trocas);
  return linhas.join('');
}

/**
 * Tela "Observar a sociedade": busca de pessoas, números de hoje, gráficos de evolução (população, nascimentos e
 * mortes, felicidade, violência, crenças), grupos com seus líderes e a linha do tempo das descobertas.
 */
export class PainelEstatisticas {
  readonly el = document.createElement('div');
  readonly pessoas: PaginaPessoas;
  private aba: Aba = 'geral';
  private readonly corpo: HTMLElement;
  private dados: EstatisticasVistas | null = null;
  private descobertas: { lista: DescobertaVista[]; populacao: number } | null = null;
  private readonly gPop = new Grafico('População');
  private readonly gNasc = new Grafico('Nascimentos e mortes por dia');
  private readonly gFel = new Grafico('Felicidade média', '%');
  private readonly gViol = new Grafico('Atos de violência por dia');
  private readonly gCren = new Grafico('Quem acredita (% da população)', '%', 170);
  /** Partes fixas de cada aba (os gráficos não são recriados a cada atualização). */
  private readonly paginas: Record<Aba, HTMLElement>;
  private readonly dinamico: Record<Exclude<Aba, 'pessoas'>, HTMLElement>;

  constructor(
    private readonly pedir: (oque: 'estatisticas' | 'descobertas') => void,
    buscarPessoas: (texto: string) => void,
    private readonly irPara: (uid: number) => void,
    private readonly irAoLugar: (x: number, z: number) => void,
  ) {
    this.el.className = 'painel painel-lista painel-stats';
    this.el.innerHTML = `<div class="painel-cabeca"><h2>Sociedade</h2><button data-fechar aria-label="Fechar">✕</button></div>
      <div class="abas">${ABAS.map(([id, n]) => `<button data-aba="${id}">${n}</button>`).join('')}</div>
      <div data-corpo class="stats-corpo"></div>`;
    this.corpo = this.el.querySelector('[data-corpo]')!;
    this.el.querySelector<HTMLButtonElement>('[data-fechar]')!.onclick = () => this.fechar();
    const mk = () => document.createElement('div');
    this.pessoas = new PaginaPessoas(buscarPessoas);
    this.paginas = { pessoas: this.pessoas.el, geral: mk(), grupos: mk(), crencas: mk(), descobertas: mk() };
    this.dinamico = { geral: mk(), grupos: mk(), crencas: mk(), descobertas: mk() };
    this.paginas.geral.append(this.dinamico.geral, this.gPop.el, this.gNasc.el, this.gFel.el, this.gViol.el);
    const causas = mk();
    causas.dataset.causas = '';
    this.paginas.geral.append(causas);
    this.paginas.grupos.append(this.dinamico.grupos);
    this.paginas.crencas.append(this.gCren.el, this.dinamico.crencas);
    this.paginas.descobertas.append(this.dinamico.descobertas);
    this.el.querySelectorAll<HTMLButtonElement>('[data-aba]').forEach((b) => {
      b.onclick = () => {
        this.aba = b.dataset.aba as Aba;
        this.mostrar();
        this.pedirDados();
      };
    });
    this.corpo.onclick = (ev) => {
      const alvo = (ev.target as HTMLElement).closest<HTMLElement>('[data-uid]');
      if (alvo && Number(alvo.dataset.uid)) {
        this.fechar();
        this.irPara(Number(alvo.dataset.uid));
        return;
      }
      const lugar = (ev.target as HTMLElement).closest<HTMLElement>('[data-lugar]');
      if (lugar) {
        const [x, z] = lugar.dataset.lugar!.split(',').map(Number);
        this.fechar();
        this.irAoLugar(x, z);
      }
    };
  }

  get aberto(): boolean {
    return this.el.classList.contains('aberto');
  }

  abrir(): void {
    this.el.classList.add('aberto');
    this.mostrar();
    this.pedirDados();
  }

  fechar(): void {
    this.el.classList.remove('aberto');
  }

  /** Chamado de tempos em tempos enquanto está aberto. */
  pedirDados(): void {
    if (!this.aberto) return;
    if (this.aba === 'pessoas') return this.pessoas.pedir();
    this.pedir(this.aba === 'descobertas' ? 'descobertas' : 'estatisticas');
  }

  receber(d: EstatisticasVistas): void {
    this.dados = d;
    this.render();
  }

  receberDescobertas(lista: DescobertaVista[], populacao: number): void {
    this.descobertas = { lista, populacao };
    this.render();
  }

  private mostrar(): void {
    this.el
      .querySelectorAll<HTMLButtonElement>('[data-aba]')
      .forEach((b) => b.classList.toggle('ativo', b.dataset.aba === this.aba));
    this.corpo.replaceChildren(this.paginas[this.aba]);
    this.render();
  }

  private render(): void {
    const d = this.dados;
    if (this.aba === 'pessoas') return;
    if (this.aba === 'descobertas') {
      this.dinamico.descobertas.innerHTML = this.descobertas
        ? htmlDescobertas(this.descobertas.lista, this.descobertas.populacao)
        : '<p class="nota">Carregando…</p>';
      return;
    }
    if (!d) {
      this.dinamico[this.aba].innerHTML = '<p class="nota">Carregando…</p>';
      return;
    }
    const n = d.populacao.length;
    if (this.aba === 'geral') {
      const pop = d.populacao[n - 1] ?? 0;
      const fel = d.felicidade[n - 1] ?? 0;
      this.dinamico.geral.innerHTML = `<div class="blocos">
        <div><b>${pop}</b><span>pessoas vivas</span></div>
        <div><b>${d.totalGrupos}</b><span>grupos · ${d.comLider} com líder</span></div>
        <div><b>${d.totalNascimentos}</b><span>nascimentos</span></div>
        <div><b>${d.totalMortes}</b><span>mortes</span></div>
        <div><b>${Math.round(fel)}%</b><span>felicidade média</span></div>
        <div><b>${d.totalViolencia}</b><span>atos de violência</span></div>
      </div>`;
      this.gPop.definir(d.dias, [{ nome: 'População', valores: d.populacao, cor: CORES_SERIE[0] }]);
      this.gNasc.definir(d.dias, [
        { nome: 'Nascimentos', valores: d.nascimentos, cor: CORES_SERIE[2] },
        { nome: 'Mortes', valores: d.mortes, cor: CORES_SERIE[1] },
      ]);
      this.gFel.definir(d.dias, [{ nome: 'Felicidade', valores: d.felicidade, cor: CORES_SERIE[3] }]);
      this.gViol.definir(d.dias, [{ nome: 'Violência', valores: d.violencia, cor: CORES_SERIE[4] }]);
      const causas = this.paginas.geral.querySelector<HTMLElement>('[data-causas]')!;
      const total = d.causas.reduce((s, [, c]) => s + c, 0) || 1;
      causas.innerHTML = d.causas.length
        ? `<h3 class="sub-lista">Do que as pessoas morreram</h3>${d.causas
            .map(
              ([c, k]) =>
                `<div class="linha-causa"><span>${escapar(c)}</span><span class="trilho"><span class="valor" style="width:${(k / total) * 100}%"></span></span><span class="num">${k}</span></div>`,
            )
            .join('')}`
        : '';
    } else if (this.aba === 'grupos') {
      const maior = Math.max(1, ...d.grupos.map((g) => g.tamanho));
      this.dinamico.grupos.innerHTML = d.grupos.length
        ? d.grupos
            .map(
              (g) => `<div class="linha-grupo" data-lugar="${g.x},${g.z}">
            <i class="cor-povo" style="background:${hex(g.cor)}"></i>
            <div class="info"><div class="nome">${escapar(g.nome)}</div>
              <div class="quem">${g.lider ? `Líder: <span class="link" data-uid="${g.liderUid}">${escapar(g.lider)}</span>` : 'Sem líder'}${g.objetivo ? ` · unidos para ${escapar(g.objetivo)}` : ''}</div>
              ${htmlVida(g)}
              <span class="trilho"><span class="valor" style="width:${(g.tamanho / maior) * 100}%;background:${hex(g.cor)}"></span></span></div>
            <span class="num">${g.tamanho}</span></div>`,
            )
            .join('') +
          '<p class="nota">A cor de cada povo é a do losango sobre a cabeça do líder no mapa. Toque num povo para ver onde ele vive.</p>'
        : '<p class="nota">Nenhum grupo.</p>';
    } else {
      const pct = (serie: number[]) => serie.map((v, k) => (d.populacao[k] ? (v / d.populacao[k]) * 100 : 0));
      this.gCren.definir(
        d.dias,
        d.crencas.map((c, k) => ({ nome: c.texto, valores: pct(c.serie), cor: CORES_SERIE[k] })),
      );
      const pop = d.populacao[n - 1] || 1;
      this.dinamico.crencas.innerHTML = d.crencas.length
        ? `<h3 class="sub-lista">As crenças mais fortes hoje</h3>${d.crencas
            .map(
              (c, k) =>
                `<div class="linha-causa"><span><i class="cor-povo" style="background:${CORES_SERIE[k]}"></i>${escapar(c.texto)}</span><span class="trilho"><span class="valor" style="width:${(c.crentes / pop) * 100}%;background:${CORES_SERIE[k]}"></span></span><span class="num">${Math.round((c.crentes / pop) * 100)}%</span></div>`,
            )
            .join(
              '',
            )}<p class="nota">Conta quem acredita com força (não só quem já ouviu falar). Ideias plantadas por Deus também aparecem aqui quando pegam.</p>`
        : '<p class="nota">Ainda ninguém acredita forte em nada.</p>';
    }
  }
}
