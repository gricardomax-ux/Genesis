import type { DescobertaVista } from '../shared/protocolo';
import { dataDoTempo } from '../shared/calendario';

const escapar = (t: string) =>
  t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c);

/** Painel flutuante simples com título e lista (marcados, linha do tempo). */
export class PainelLista {
  readonly el = document.createElement('div');
  private readonly corpo: HTMLElement;

  constructor(
    titulo: string,
    private readonly aoTocar: (uid: number) => void,
  ) {
    this.el.className = 'painel painel-lista';
    this.el.innerHTML = `<div class="painel-cabeca"><h2>${titulo}</h2><button data-fechar aria-label="Fechar">✕</button></div><div data-corpo></div>`;
    this.corpo = this.el.querySelector('[data-corpo]')!;
    this.el.querySelector<HTMLButtonElement>('[data-fechar]')!.onclick = () => this.fechar();
    this.corpo.onclick = (ev) => {
      const alvo = (ev.target as HTMLElement).closest<HTMLElement>('[data-uid]');
      if (alvo) {
        this.fechar();
        this.aoTocar(Number(alvo.dataset.uid));
      }
    };
  }

  get aberto(): boolean {
    return this.el.classList.contains('aberto');
  }

  abrir(html: string): void {
    this.corpo.innerHTML = html;
    this.el.classList.add('aberto');
  }

  /** Troca o conteúdo só se estiver aberto (atualização ao vivo). */
  atualizar(html: string): void {
    if (this.aberto) this.corpo.innerHTML = html;
  }

  fechar(): void {
    this.el.classList.remove('aberto');
  }
}

export function htmlMarcados(lista: [number, string][]): string {
  if (!lista.length)
    return `<p class="nota">Ninguém marcado ainda. Toque numa pessoa e use a ★ no painel dela.
      Você só recebe notificações das pessoas marcadas.</p>`;
  return (
    `<div class="lista">` +
    lista
      .map(
        ([uid, nome]) =>
          `<button class="item" data-uid="${uid}"><span class="estrela">★</span>${escapar(nome)}</button>`,
      )
      .join('') +
    `</div><p class="nota">Toque para ir até a pessoa. Notificações: filhos, brigas, liderança, ideias, doença e morte.</p>`
  );
}

export function htmlDescobertas(lista: DescobertaVista[], era: string, populacao: number): string {
  const cor: Record<string, string> = { Paleolítico: '#c9a36a', Mesolítico: '#8fc06a', Neolítico: '#6ab0c9' };
  const inicio = lista.filter((d) => d.inicio);
  // Mais recentes primeiro: é o que interessa acompanhar.
  const novas = lista.filter((d) => !d.inicio).sort((a, b) => b.tempo - a.tempo);
  const pct = (f: number) => `${Math.round(f * 100)}%`;
  const itens = novas
    .map((d) => {
      const t = dataDoTempo(d.tempo);
      const quem = `<div class="quem">${d.uid ? `<span data-uid="${d.uid}" class="link">${escapar(d.quem)}</span>` : escapar(d.quem)}${d.grupo ? ` · ${escapar(d.grupo)}` : ''}</div>`;
      return `<div class="marco-tempo" style="--cor:${cor[d.era] ?? '#aaa'}">
        <div class="data">Ano ${t.ano}, ${t.estacao}</div>
        <div class="titulo">${escapar(d.nome)} <span class="era">${d.era}</span></div>
        ${quem}
        <div class="difusao"><span style="width:${pct(d.fracao)}"></span></div>
        <div class="pct">${pct(d.fracao)} sabem</div>
      </div>`;
    })
    .join('');
  return (
    `<div class="era-atual">Era atual: <b style="color:${cor[era] ?? '#fff'}">${era}</b> · ${populacao} pessoas</div>` +
    (novas.length
      ? `<div class="linha-tempo">${itens}</div>`
      : '<p class="nota">Nenhuma descoberta nova ainda. Pessoas curiosas e inteligentes inventam coisas; as outras aprendem vendo e sendo ensinadas.</p>') +
    `<h3 class="sub-lista">Desde o início</h3><div class="etiquetas">${inicio
      .map((d) => `<span>${escapar(d.nome)} · ${pct(d.fracao)}</span>`)
      .join('')}</div>`
  );
}
