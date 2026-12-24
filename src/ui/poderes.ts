import { PODERES, type DefPoder, type LeituraDoPovo } from '../shared/poderes';

const svg = (corpo: string) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${corpo}</svg>`;

const ICONE: Record<string, string> = {
  raio: svg('<path d="M13 2 5 13.5h6L10 22l9-12.5h-6.5z"/>'),
  cura: svg(
    '<path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.3 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z"/><path d="M12 10v5M9.5 12.5h5"/>',
  ),
  fartura: svg('<path d="M12 21V9M12 13c-4 0-6-2-6-6 4 0 6 2 6 6zM12 11c0-4 2-6 6-6 0 4-2 6-6 6zM7 21h10"/>'),
  praga: svg(
    '<circle cx="12" cy="12" r="5"/><path d="M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.9 2.9M15.5 15.5l2.9 2.9M18.4 5.6l-2.9 2.9M8.5 15.5l-2.9 2.9"/>',
  ),
  sinal: svg('<path d="m12 3 1.8 7.2L21 12l-7.2 1.8L12 21l-1.8-7.2L3 12l7.2-1.8z"/>'),
  chuva: svg(
    '<path d="M7 15a4 4 0 1 1 .8-7.9A5 5 0 0 1 17.5 8 3.5 3.5 0 0 1 17 15zM8 18l-1 3M12.5 18l-1 3M17 18l-1 3"/>',
  ),
  tempestade: svg(
    '<path d="M7 14a4 4 0 1 1 .8-7.9A5 5 0 0 1 17.5 7 3.5 3.5 0 0 1 17 14M13 11l-3 5h4l-3 5"/>',
  ),
  seca: svg(
    '<circle cx="12" cy="9" r="4"/><path d="M12 1.5v1M5 9H4M20 9h-1M7 4l-.7-.7M17 4l.7-.7M3 18h5l2 3 2-5 2 3h7"/>',
  ),
  limpar: svg(
    '<circle cx="12" cy="12" r="4.5"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M18.7 5.3l-1.4 1.4M6.7 17.3l-1.4 1.4"/>',
  ),
};

const escapar = (t: string) =>
  t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c);

/** Lista de poderes. Os de lugar ficam "na mão" até o jogador tocar no mapa ou guardar. */
export class PainelPoderes {
  readonly el = document.createElement('div');
  /** Faixa que aparece com um poder na mão. */
  readonly mira = document.createElement('div');
  /** Poder escolhido, esperando um toque no mapa. */
  naMao: DefPoder | null = null;

  constructor(private readonly usar: (p: DefPoder) => void) {
    this.el.className = 'painel painel-poderes';
    this.el.innerHTML =
      `<div class="painel-cabeca"><h2>Poderes</h2><button data-fechar aria-label="Fechar">✕</button></div>` +
      (['Milagres', 'Castigos', 'Tempo'] as const)
        .map(
          (g) =>
            `<section class="${g === 'Tempo' ? 'tempo-mundo' : ''}"><h3>${g}${g === 'Tempo' ? ' <span data-onde></span>' : ''}</h3><div class="grade-poderes">${PODERES.filter(
              (p) => p.grupo === g,
            )
              .map(
                (p) =>
                  `<button class="poder ${p.grupo.toLowerCase()}" data-poder="${p.id}">${ICONE[p.id]}<b>${p.nome}</b><span>${p.resumo}</span></button>`,
              )
              .join('')}</div></section>`,
        )
        .join('');
    this.el.onclick = (ev) => {
      const alvo = ev.target as HTMLElement;
      if (alvo.closest('[data-fechar]')) return this.fechar();
      const id = alvo.closest<HTMLElement>('[data-poder]')?.dataset.poder;
      const p = PODERES.find((d) => d.id === id);
      if (!p) return;
      this.fechar();
      if (p.noMapa) this.pegar(p);
      else this.usar(p);
    };
    this.mira.className = 'mira';
    this.mira.onclick = (ev) => {
      if ((ev.target as HTMLElement).closest('button')) this.guardar();
    };
  }

  /** `regiao`: o tempo muda só onde a câmera está (na Terra). */
  abrir(regiao: boolean): void {
    this.el.querySelector('[data-onde]')!.textContent = regiao
      ? '(na região que você vê)'
      : '(no mundo todo)';
    this.guardar();
    this.el.classList.add('aberto');
  }

  fechar(): void {
    this.el.classList.remove('aberto');
  }

  private pegar(p: DefPoder): void {
    this.naMao = p;
    this.mira.innerHTML = `${ICONE[p.id]}<span><b>${p.nome}</b>: toque no lugar</span><button>Guardar</button>`;
    this.mira.classList.add('visivel');
  }

  /** Solta o poder que estava na mão. Devolve se havia algum. */
  guardar(): boolean {
    const tinha = this.naMao !== null;
    this.naMao = null;
    this.mira.classList.remove('visivel');
    return tinha;
  }
}

const DURA_MS = 16000;

/** Cartão com o que o povo concluiu depois de um ato de Deus. */
export class CartaoLeitura {
  readonly el = document.createElement('div');
  private timer = 0;

  constructor(private readonly irPara: (uid: number) => void) {
    this.el.className = 'leitura';
    this.el.onclick = (ev) => {
      const uid = (ev.target as HTMLElement).closest<HTMLElement>('[data-uid]')?.dataset.uid;
      this.fechar();
      if (uid) this.irPara(Number(uid));
    };
  }

  fechar(): void {
    this.el.classList.remove('visivel');
  }

  mostrar(l: LeituraDoPovo): void {
    const mortos = l.mortos ? ` ${l.mortos} ${l.mortos === 1 ? 'morreu' : 'morreram'}.` : '';
    const viram =
      l.viram === 0
        ? `Ninguém estava perto para ver ${l.fenomeno}.`
        : `${l.viram} ${l.viram === 1 ? 'pessoa viu' : 'pessoas viram'} ${l.fenomeno}.${mortos}`;
    const maior = l.leituras[0]?.n ?? 1;
    this.el.innerHTML =
      `<div class="leitura-topo"><b>${viram}</b><button aria-label="Fechar">✕</button></div>` +
      l.leituras
        .slice(0, 4)
        .map(
          (x) =>
            `<div class="leitura-item"><span>${x.n}</span><div>${escapar(x.texto.charAt(0).toUpperCase() + x.texto.slice(1))}<i style="width:${(x.n / maior) * 100}%"></i></div></div>`,
        )
        .join('') +
      (l.profeta
        ? `<button class="leitura-profeta" data-uid="${l.profeta.uid}"><b>${escapar(l.profeta.nome)}</b> começou a pregar: “${escapar(l.profeta.texto)}”</button>`
        : '');
    this.el.classList.add('visivel');
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.fechar(), DURA_MS);
  }
}
