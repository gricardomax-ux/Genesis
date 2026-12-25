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

export function htmlDescobertas(lista: DescobertaVista[], populacao: number): string {
  const cor = { descoberta: '#ffd77a', redescoberta: '#8fc06a', esquecido: '#8a8580', inicio: '#c9a36a' };
  const corDe = (d: DescobertaVista) => (d.costume && d.tipo === 'descoberta' ? '#e8b86a' : cor[d.tipo]);
  const inicio = lista.filter((d) => d.tipo === 'inicio');
  // Mais recentes primeiro: é o que interessa acompanhar.
  const fatos = lista.filter((d) => d.tipo !== 'inicio').sort((a, b) => b.tempo - a.tempo);
  const pct = (f: number) => `${Math.round(f * 100)}%`;
  const itens = fatos
    .map((d) => {
      const t = dataDoTempo(d.tempo);
      const esquecido = d.tipo === 'esquecido';
      const titulo = esquecido
        ? `${escapar(d.nome)} se perdeu`
        : `${escapar(d.nome)}${d.costume ? ' <span class="era">costume</span>' : ''}${d.tipo === 'redescoberta' ? ' <span class="era">redescoberta</span>' : ''}`;
      const quem = esquecido
        ? `<div class="quem">${d.costume ? 'Ninguém mais vive assim.' : 'Quem sabia morreu sem ensinar ninguém.'}</div>`
        : `<div class="quem">${d.uid ? `<span data-uid="${d.uid}" class="link">${escapar(d.quem)}</span>` : escapar(d.quem)}${d.grupo ? ` · ${escapar(d.grupo)}` : ''}</div>`;
      return `<div class="marco-tempo" style="--cor:${corDe(d)}">
        <div class="data">Ano ${t.ano}, ${t.estacao}</div>
        <div class="titulo">${titulo}</div>
        ${quem}
        ${esquecido ? '' : `<div class="difusao"><span style="width:${pct(d.fracao)}"></span></div><div class="pct">${pct(d.fracao)} ${d.costume ? 'dos adultos vivem assim hoje' : 'sabem hoje'}</div>`}
      </div>`;
    })
    .join('');
  return (
    `<div class="era-atual">${populacao} pessoas vivas</div>` +
    (fatos.length
      ? `<div class="linha-tempo">${itens}</div>`
      : '<p class="nota">Nada novo ainda. Ninguém segue um roteiro: as ideias surgem do que as pessoas vivem (frio, fome, fogo, comida que brota), de quem observa e de quem ensina. Pode acontecer, ou não.</p>') +
    `<h3 class="sub-lista">Já se sabia no começo</h3><div class="etiquetas">${inicio
      .map((d) => `<span>${escapar(d.nome)} · ${pct(d.fracao)}</span>`)
      .join('')}</div>`
  );
}
