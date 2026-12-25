/** Cartão de uma construção: quem fez, de que peças ela é e o que tem de próprio. */
import type { ConstrucaoVista } from '../shared/protocolo';

export class CartaoObra {
  readonly el = document.createElement('div');
  /** Construção que o cartão mostra (o lugar dela na lista), ou -1. */
  lugar = -1;

  constructor(irPara: (uid: number) => void) {
    this.el.className = 'leitura obra-vista';
    this.el.onclick = (ev) => {
      const alvo = ev.target as HTMLElement;
      const uid = alvo.closest<HTMLElement>('[data-uid]')?.dataset.uid;
      if (!uid && !alvo.closest('[data-fechar]')) return;
      this.fechar();
      if (uid) irPara(Number(uid));
    };
  }

  fechar(): void {
    this.lugar = -1;
    this.el.classList.remove('visivel');
  }

  mostrar(v: ConstrucaoVista | null): void {
    if (!v || v.lugar !== this.lugar) return v ? undefined : this.fechar();
    const novo = (tag: string, classe: string, texto: string) => {
      const e = document.createElement(tag);
      if (classe) e.className = classe;
      e.textContent = texto;
      return e;
    };
    const topo = novo('div', 'leitura-topo', '');
    const x = novo('button', '', '✕');
    x.dataset.fechar = '';
    x.setAttribute('aria-label', 'Fechar');
    topo.append(novo('b', '', v.emObra ? `${v.nome}, em obra` : v.nome), x);
    const pecas = novo('div', 'obra-pecas', '');
    pecas.append(...v.pecas.map((t) => novo('span', '', t)));
    this.el.replaceChildren(topo, ...v.linhas.map((t) => novo('p', '', t)), pecas);
    if (v.autor) {
      const b = novo('button', 'leitura-profeta', `Quem fez: ${v.autor.nome}`);
      b.dataset.uid = String(v.autor.uid);
      this.el.append(b);
    }
    this.el.classList.add('visivel');
  }
}
