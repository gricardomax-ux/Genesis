import type { AcaoPossivel, CorpoVisto, MorteNoCorpo, PessoaPerto } from '../shared/encarnar';
import { MAX_FRASE, limparFrase } from '../ia/frase';

export interface AcoesCorpo {
  agir: (acao: string) => void;
  /** Escolheu com quem lidar (0 = ninguém). */
  mirar: (uid: number) => void;
  /** Disse algo, com as próprias palavras, a quem está na conversa. */
  dizer: (uid: number, frase: string) => void;
  calar: () => void;
  voltar: () => void;
  /** Depois da morte: continuar no corpo de um filho. */
  continuar: (uid: number) => void;
  /** Depois da morte: nascer como um bebê, de preferência no mesmo povo. */
  nascer: (povo: number) => void;
}

const NECESSIDADES: [string, string][] = [
  ['Saúde', '#7cc46a'],
  ['Comida', '#e0a24a'],
  ['Água', '#5aa9d6'],
  ['Energia', '#b9a6e6'],
  ['Calor', '#e8774a'],
];
/** Abaixo disso a barra chama a atenção. */
const POUCO = 25;
/** Fração do raio do direcional a partir da qual a pessoa corre. */
const CORRE = 0.88;

const MENUS = { juntar: 'Juntar…', construir: 'Construir…', inventar: 'Tentar algo novo…' } as const;
type Menu = '' | 'pessoa' | keyof typeof MENUS;

const escapar = (s: string) =>
  s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const maiuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const anos = (n: number) => `${n} ${n === 1 ? 'ano' : 'anos'}`;

/** A tela de quem está num corpo: direcional, ações ao alcance da mão e como o corpo está. */
export class TelaCorpo {
  readonly el = document.createElement('div');
  private readonly direcional: HTMLElement;
  private readonly botao: HTMLElement;
  private readonly acoesEl: HTMLElement;
  private readonly morteEl: HTMLElement;
  private readonly teclas = new Set<string>();
  private dedo = -1;
  private puxao = { x: 0, y: 0 };
  private readonly pertoEl: HTMLElement;
  private readonly conversaEl: HTMLElement;
  private readonly ditosEl: HTMLElement;
  private readonly campo: HTMLInputElement;
  private menu: Menu = '';
  /** De quem é o menu aberto (uid), e quando foi pedido. */
  private mirado = 0;
  private mirouEm = 0;
  private visto: CorpoVisto | null = null;
  /** Com quem o painel de conversa está aberto (uid), ou 0. */
  private conversando = 0;
  /** A simulação já confirmou esta conversa. */
  private confirmada = false;
  private esperando = false;
  private acoesNaTela = '';
  aberta = false;
  /** Hora do lugar, mostrada junto da idade. */
  hora = '';

  constructor(private readonly acoes: AcoesCorpo) {
    this.el.className = 'corpo';
    this.el.innerHTML = `
      <div class="corpo-topo">
        <div class="corpo-quem"><b></b><span></span></div>
        <div class="corpo-barras">${NECESSIDADES.map(
          ([nome, cor]) => `<div><span>${nome}</span><i><em style="background:${cor}"></em></i></div>`,
        ).join('')}</div>
        <button data-voltar>Voltar ao céu</button>
      </div>
      <div class="direcional" aria-label="Andar"><span></span></div>
      <button class="corpo-perto"></button>
      <div class="corpo-acoes"></div>
      <div class="corpo-conversa" role="dialog">
        <div class="conversa-topo"><b></b><button data-calar aria-label="Encerrar a conversa">✕</button></div>
        <div class="conversa-ditos"></div>
        <form><input maxlength="${MAX_FRASE}" enterkeyhint="send" autocomplete="off" placeholder="O que você diz?" aria-label="O que você diz" /><button>Dizer</button></form>
      </div>
      <div class="corpo-morte" role="dialog"></div>`;
    const achar = (s: string) => this.el.querySelector<HTMLElement>(s)!;
    this.direcional = achar('.direcional');
    this.botao = achar('.direcional span');
    this.acoesEl = achar('.corpo-acoes');
    this.morteEl = achar('.corpo-morte');
    achar('[data-voltar]').onclick = () => this.acoes.voltar();
    this.pertoEl = achar('.corpo-perto');
    this.conversaEl = achar('.corpo-conversa');
    this.ditosEl = achar('.conversa-ditos');
    this.campo = this.conversaEl.querySelector('input')!;
    this.pertoEl.onclick = () => this.abrirPessoa(this.visto?.perto ?? null);
    this.acoesEl.onclick = (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('button');
      if (!b) return;
      if (b.dataset.menu !== undefined) return this.abrirMenu(b.dataset.menu as Menu);
      const id = b.dataset.acao!;
      if (id === 'p:falar') this.abrirConversa();
      // Escolher o que testar só muda a lista: o menu continua aberto.
      if (!id.startsWith('testar:')) this.menu = '';
      this.acoes.agir(id);
    };
    achar('[data-calar]').onclick = () => {
      this.fecharConversa();
      this.acoes.calar();
    };
    this.conversaEl.querySelector('form')!.onsubmit = (e) => {
      e.preventDefault();
      const frase = limparFrase(this.campo.value);
      if (!frase || this.esperando) return;
      this.campo.value = '';
      this.dito(frase, true);
      this.aguardar(true);
      this.acoes.dizer(this.conversando, frase);
    };
    this.morteEl.onclick = (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('button');
      if (!b) return;
      if (b.dataset.povo) this.acoes.nascer(Number(b.dataset.povo));
      else if (b.dataset.uid) this.acoes.continuar(Number(b.dataset.uid));
      else this.acoes.voltar();
    };
    const d = this.direcional;
    d.style.touchAction = 'none';
    d.addEventListener('pointerdown', (e) => {
      if (this.dedo >= 0) return;
      this.dedo = e.pointerId;
      d.setPointerCapture(e.pointerId);
      this.puxar(e);
    });
    d.addEventListener('pointermove', (e) => e.pointerId === this.dedo && this.puxar(e));
    for (const fim of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
      d.addEventListener(fim, (e) => e.pointerId === this.dedo && this.largar());
    window.addEventListener('keydown', (e) => {
      if (this.aberta && !(e.target instanceof HTMLInputElement)) this.teclas.add(e.key.toLowerCase());
    });
    window.addEventListener('keyup', (e) => this.teclas.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => {
      this.teclas.clear();
      this.largar();
    });
  }

  private puxar(e: PointerEvent): void {
    const r = this.direcional.getBoundingClientRect();
    const raio = r.width / 2;
    let x = (e.clientX - r.left - raio) / raio;
    let y = (e.clientY - r.top - raio) / raio;
    const d = Math.hypot(x, y);
    if (d > 1) [x, y] = [x / d, y / d];
    this.puxao = { x, y };
    this.botao.style.transform = `translate(${x * raio * 0.62}px, ${y * raio * 0.62}px)`;
    this.direcional.classList.toggle('correndo', d >= CORRE);
  }

  private largar(): void {
    this.dedo = -1;
    this.puxao = { x: 0, y: 0 };
    this.botao.style.transform = '';
    this.direcional.classList.remove('correndo');
  }

  /** Para onde o jogador empurra: x para a direita e y para a frente da tela, de 0 a 1. */
  empurrao(): { x: number; y: number; correr: boolean } {
    const t = this.teclas;
    const tem = (...k: string[]) => (k.some((v) => t.has(v)) ? 1 : 0);
    const x = tem('d', 'arrowright') - tem('a', 'arrowleft');
    const y = tem('w', 'arrowup') - tem('s', 'arrowdown');
    if (x || y) {
      const d = Math.hypot(x, y);
      return { x: x / d, y: y / d, correr: t.has('shift') };
    }
    const d = Math.hypot(this.puxao.x, this.puxao.y);
    if (d < 0.14) return { x: 0, y: 0, correr: false };
    return { x: this.puxao.x, y: -this.puxao.y, correr: d >= CORRE };
  }

  private abrirMenu(m: Menu): void {
    // Fechando o menu de alguém, volta a valer quem estiver mais perto.
    if (this.menu === 'pessoa') this.acoes.mirar(0);
    this.menu = m;
    if (this.visto) this.mostrarAcoes(this.visto);
  }

  private abrirPessoa(p: PessoaPerto | null): void {
    if (!p || p.dormindo) return;
    this.tocarPessoa(p.uid);
    if (this.visto) this.mostrarAcoes(this.visto);
  }

  /** O jogador tocou numa pessoa: o menu dela abre quando a simulação disser que está ao alcance. */
  tocarPessoa(uid: number): void {
    this.acoes.mirar(uid);
    this.menu = 'pessoa';
    this.mirado = uid;
    this.mirouEm = performance.now();
  }

  private abrirConversa(): void {
    const p = this.visto?.perto;
    if (!p) return;
    this.conversando = p.uid;
    this.confirmada = false;
    this.ditosEl.innerHTML = '';
    this.conversaEl.querySelector('b')!.textContent = p.papel ? `${p.nome}, ${p.papel}` : p.nome;
    this.aguardar(false);
    this.largar();
    this.teclas.clear();
    this.el.classList.add('conversando');
    this.campo.focus();
    // A pessoa saiu de perto bem na hora.
    setTimeout(() => {
      if (this.conversando === p.uid && this.visto?.conversa !== p.uid) this.fecharConversa();
    }, 4000);
  }

  private fecharConversa(): void {
    this.conversando = 0;
    this.campo.value = '';
    this.campo.blur();
    this.el.classList.remove('conversando');
  }

  private dito(texto: string, eu: boolean): void {
    const d = document.createElement('p');
    d.className = eu ? 'eu' : '';
    d.textContent = texto;
    this.ditosEl.append(d);
    this.ditosEl.scrollTop = this.ditosEl.scrollHeight;
  }

  private aguardar(sim: boolean): void {
    this.esperando = sim;
    this.conversaEl.classList.toggle('esperando', sim);
    this.ditosEl.scrollTop = this.ditosEl.scrollHeight;
  }

  /** A resposta de quem ouve, ou o erro, se a conversa ainda for com ela. */
  responder(uid: number, texto: string, erro = false): void {
    if (uid !== this.conversando) return;
    this.aguardar(false);
    this.dito(texto, false);
    if (erro) this.ditosEl.lastElementChild!.className = 'erro';
  }

  abrir(): void {
    this.aberta = true;
    this.menu = '';
    this.visto = null;
    this.fecharConversa();
    this.acoesNaTela = '';
    this.acoesEl.innerHTML = '';
    this.pertoEl.classList.remove('visivel');
    this.el.classList.remove('morto');
    this.el.classList.add('aberta');
  }

  fechar(): void {
    this.aberta = false;
    this.teclas.clear();
    this.largar();
    this.fecharConversa();
    this.el.classList.remove('aberta', 'morto');
  }

  receber(c: CorpoVisto): void {
    const quem = this.el.querySelector('.corpo-quem')!;
    quem.querySelector('b')!.textContent = c.nome;
    const leva = c.carregando > 0 ? ` · leva ${c.carregando} de comida` : '';
    quem.querySelector('span')!.textContent = `${anos(c.idade)} · ${this.hora}${leva}`;
    this.el.querySelectorAll<HTMLElement>('.corpo-barras > div').forEach((d, k) => {
      const v = c.necessidades[k];
      d.querySelector('em')!.style.width = `${v}%`;
      d.classList.toggle('pouco', v < POUCO);
    });
    this.visto = c;
    if (this.conversando) {
      if (c.conversa === this.conversando) this.confirmada = true;
      // A pessoa foi embora, foi atacada ou não quis: a última fala fica um instante na tela.
      else if (this.confirmada) {
        const quem = this.conversando;
        this.confirmada = false;
        this.conversaEl.classList.add('acabou');
        setTimeout(() => {
          this.conversaEl.classList.remove('acabou');
          if (this.conversando === quem) this.fecharConversa();
        }, 2600);
      }
    }
    this.mostrarAcoes(c);
  }

  private mostrarAcoes(c: CorpoVisto): void {
    const p = c.perto;
    // A notícia de quem foi tocado demora um instante para chegar.
    const dela = p?.uid === this.mirado && !p.dormindo;
    if (this.menu === 'pessoa' && !dela && performance.now() - this.mirouEm > 600) this.menu = '';
    const doMenu = c.acoes.filter((a) => a.menu === this.menu);
    if (this.menu && this.menu !== 'pessoa' && !doMenu.length) this.menu = '';
    const botao = (a: AcaoPossivel) => `<button data-acao="${a.id}">${escapar(a.texto)}</button>`;
    let html: string;
    if (c.fazendo)
      html = `<div class="fazendo">${escapar(c.fazendo)}…</div><button data-acao="parar">${c.dormindo ? 'Acordar' : 'Parar'}</button>`;
    else if (this.menu && (this.menu !== 'pessoa' || dela))
      html =
        `<button class="fechar-menu" data-menu="">Voltar</button>` +
        (this.menu === 'pessoa' ? p!.acoes : doMenu).map(botao).join('');
    else
      html =
        c.acoes
          .filter((a) => !a.menu)
          .map(botao)
          .join('') +
        (Object.keys(MENUS) as (keyof typeof MENUS)[])
          .filter((m) => c.acoes.some((a) => a.menu === m))
          .map((m) => `<button class="menu" data-menu="${m}">${MENUS[m]}</button>`)
          .join('');
    const quem =
      p && (!this.menu || this.menu === 'pessoa')
        ? `${p.nome}${p.papel ? `, ${p.papel}` : ''}${p.dormindo ? ' (dormindo)' : ''}`
        : '';
    this.pertoEl.classList.toggle('visivel', !!quem);
    if (quem && this.pertoEl.textContent !== quem) this.pertoEl.textContent = quem;
    // Só mexe nos botões quando mudam, para não perder um toque no meio.
    if (html === this.acoesNaTela) return;
    this.acoesNaTela = html;
    this.acoesEl.classList.toggle('em-menu', !!this.menu && !c.fazendo);
    this.acoesEl.innerHTML = html;
  }

  mostrarMorte(m: MorteNoCorpo): void {
    this.largar();
    this.fecharConversa();
    const o = m.sexo === 0 ? 'a' : 'o';
    this.morteEl.innerHTML =
      `<div><h2>${escapar(m.nome)} morreu ${escapar(m.causa)}</h2><p>Tinha ${anos(m.idade)}.${
        m.filhos.length ? ` Você pode continuar por ${o === 'a' ? 'ela' : 'ele'} no corpo de um filho.` : ''
      }</p>` +
      m.filhos
        .slice(0, 6)
        .map(
          (f) =>
            `<button data-uid="${f.uid}">${escapar(maiuscula(f.nome))}<span>${f.sexo === 0 ? 'filha' : 'filho'}, ${anos(f.idade)}</span></button>`,
        )
        .join('') +
      (m.podeNascer ? `<button data-povo="${m.povo}">Nascer de novo<span>como um bebê</span></button>` : '') +
      `<button class="ceu">Voltar ao céu</button></div>`;
    this.el.classList.add('morto');
  }
}
