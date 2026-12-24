import type { AcaoPossivel, CorpoVisto, MorteNoCorpo } from '../shared/encarnar';

export interface AcoesCorpo {
  agir: (acao: AcaoPossivel['id'] | 'parar') => void;
  voltar: () => void;
  /** Depois da morte: continuar no corpo de um filho. */
  continuar: (uid: number) => void;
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
      <div class="corpo-acoes"></div>
      <div class="corpo-morte" role="dialog"></div>`;
    const achar = (s: string) => this.el.querySelector<HTMLElement>(s)!;
    this.direcional = achar('.direcional');
    this.botao = achar('.direcional span');
    this.acoesEl = achar('.corpo-acoes');
    this.morteEl = achar('.corpo-morte');
    achar('[data-voltar]').onclick = () => this.acoes.voltar();
    this.acoesEl.onclick = (e) => {
      const id = (e.target as HTMLElement).closest<HTMLElement>('[data-acao]')?.dataset.acao;
      if (id) this.acoes.agir(id as AcaoPossivel['id'] | 'parar');
    };
    this.morteEl.onclick = (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('button');
      if (!b) return;
      if (b.dataset.uid) this.acoes.continuar(Number(b.dataset.uid));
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
    window.addEventListener('keydown', (e) => this.aberta && this.teclas.add(e.key.toLowerCase()));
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

  abrir(): void {
    this.aberta = true;
    this.acoesNaTela = '';
    this.acoesEl.innerHTML = '';
    this.el.classList.remove('morto');
    this.el.classList.add('aberta');
  }

  fechar(): void {
    this.aberta = false;
    this.teclas.clear();
    this.largar();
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
    const html = c.fazendo
      ? `<div class="fazendo">${escapar(c.fazendo)}…</div><button data-acao="parar">${c.dormindo ? 'Acordar' : 'Parar'}</button>`
      : c.acoes.map((a) => `<button data-acao="${a.id}">${escapar(a.texto)}</button>`).join('');
    // Só mexe nos botões quando mudam, para não perder um toque no meio.
    if (html === this.acoesNaTela) return;
    this.acoesNaTela = html;
    this.acoesEl.innerHTML = html;
  }

  mostrarMorte(m: MorteNoCorpo): void {
    this.largar();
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
      `<button class="ceu">Voltar ao céu</button></div>`;
    this.el.classList.add('morto');
  }
}
