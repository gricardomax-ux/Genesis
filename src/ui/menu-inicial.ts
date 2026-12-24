import type { ConfigMundo, TipoTerreno } from '../shared/tipos';
import type { ResumoMundo } from '../shared/saves';
import { dataDoTempo } from '../shared/calendario';
import { montarConfiguracoes } from './config';

type Tela = 'inicio' | 'criar' | 'carregar' | 'config';

export interface AcoesMenu {
  criar: (config: ConfigMundo) => void;
  abrir: (id: string) => void;
  listar: () => Promise<ResumoMundo[]>;
  apagar: (id: string) => Promise<void>;
  exportar: (id: string) => Promise<void>;
  importar: (arquivo: File) => Promise<string>;
  planeta: () => void;
}

/** Semente curta e fácil de ditar. Fora da simulação, então pode usar crypto. */
export function sementeAleatoria(): string {
  const n = crypto.getRandomValues(new Uint32Array(1))[0] % 100000;
  return String(n).padStart(5, '0');
}

const TERRENOS: [TipoTerreno, string, string][] = [
  ['ilha', 'Ilha', 'Mar em toda a volta'],
  ['vale', 'Vale', 'Rio entre montanhas'],
  ['litoral', 'Litoral', 'Costa de um lado, terra do outro'],
];

const ERAS: [string, boolean][] = [
  ['Pré-história', true],
  ['Neolítico', false],
  ['Roma', false],
  ['Idade Média', false],
  ['Hoje', false],
];

/** Sliders de 0 a 100 com uma palavra para cada faixa. */
const AJUSTES: { id: 'abundancia' | 'maldade' | 'diversidade'; nome: string; faixas: string[] }[] = [
  { id: 'abundancia', nome: 'Comida na terra', faixas: ['Escassa', 'Pouca', 'Normal', 'Boa', 'Farta'] },
  { id: 'maldade', nome: 'Maldade', faixas: ['Bondosos', 'Mansos', 'Normal', 'Duros', 'Cruéis'] },
  {
    id: 'diversidade',
    nome: 'Personalidades',
    faixas: ['Bem parecidas', 'Parecidas', 'Normal', 'Variadas', 'Muito variadas'],
  },
];

const faixa = (l: string[], v: number) => l[Math.min(l.length - 1, Math.floor((v / 100) * l.length))];

/** Amanhecer pré-histórico: céu, estrelas, sol, montanhas, acampamento. */
const PAISAGEM = `<svg class="paisagem" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
  <defs>
    <linearGradient id="g-ceu" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#0d1330"/><stop offset=".42" stop-color="#3a2b52"/>
      <stop offset=".66" stop-color="#b4563f"/><stop offset=".8" stop-color="#f0a860"/>
    </linearGradient>
    <radialGradient id="g-sol"><stop offset="0" stop-color="#fff1c4"/><stop offset=".12" stop-color="#ffd77a"/>
      <stop offset=".35" stop-color="#ffb35a" stop-opacity=".45"/><stop offset="1" stop-color="#ffb35a" stop-opacity="0"/></radialGradient>
    <radialGradient id="g-fogo"><stop offset="0" stop-color="#ffb347" stop-opacity=".9"/><stop offset="1" stop-color="#ff7a2f" stop-opacity="0"/></radialGradient>
  </defs>
  <rect width="1600" height="900" fill="url(#g-ceu)"/>
  <g fill="#fff6dc">${[
    [90, 70, 2],
    [210, 160, 1.4],
    [330, 60, 1.8],
    [420, 210, 1.2],
    [560, 110, 2.2],
    [690, 50, 1.3],
    [760, 190, 1.6],
    [900, 90, 1.4],
    [1010, 170, 2],
    [1130, 60, 1.6],
    [1240, 140, 1.3],
    [1350, 50, 2.2],
    [1450, 190, 1.5],
    [1530, 100, 1.8],
    [150, 270, 1.2],
    [640, 260, 1.2],
    [1180, 250, 1.3],
  ]
    .map(([x, y, r], k) => `<circle class="astro a${k % 3}" cx="${x}" cy="${y}" r="${r}"/>`)
    .join('')}</g>
  <circle cx="800" cy="610" r="420" fill="url(#g-sol)"/>
  <path fill="#6d3a4a" d="M0 640 150 540 260 600 420 470 560 610 690 560 800 620 960 520 1090 600 1240 480 1390 590 1500 540 1600 610V900H0Z"/>
  <path fill="#43283a" d="M0 720 120 660 300 720 470 610 640 730 820 680 1000 740 1180 630 1330 720 1470 670 1600 720V900H0Z"/>
  <path fill="#2a1a24" d="M0 790C200 740 380 800 600 780S1000 740 1200 790 1480 770 1600 780V900H0Z"/>
  <g transform="translate(-390 6)"><g fill="#1a1016"><path d="M1090 792l46-78 46 78z"/><path d="M1200 796l34-56 34 56z"/>
    <path d="M250 800l14-60 14 60zM246 772l18-54 18 54zM250 750l14-44 14 44z"/>
    <path d="M330 806l12-52 12 52zM326 780l16-46 16 46z"/>
    <circle cx="1002" cy="770" r="7"/><path d="M994 800l3-22h10l4 22z"/>
    <circle cx="1056" cy="772" r="6"/><path d="M1049 800l3-21h9l3 21z"/></g>
  <circle class="fogo" cx="1030" cy="792" r="70" fill="url(#g-fogo)"/>
  <path class="fogo" fill="#ffd77a" d="M1030 768q10 14 5 26h-11q-5-12 6-26z"/></g>
  <path fill="#120b10" d="M0 830C260 790 520 850 800 822S1340 800 1600 836V900H0Z"/>
</svg>`;

/** Tela inicial: Continuar, Novo mundo, Carregar mundo e Configurações. */
export class MenuInicial {
  readonly el = document.createElement('div');
  private readonly caixa: HTMLElement;
  private readonly config = document.createElement('div');
  private mundos: ResumoMundo[] = [];
  private tela: Tela = 'inicio';

  constructor(private readonly acoes: AcoesMenu) {
    this.el.className = 'menu-inicial';
    this.el.hidden = true;
    this.el.innerHTML = `${PAISAGEM}<div class="menu-conteudo">
      <header><h1>Gênesis</h1><p>No princípio, você.</p></header><main class="menu-caixa"></main></div>`;
    this.caixa = this.el.querySelector('.menu-caixa')!;
    montarConfiguracoes(this.config);
  }

  get aberto(): boolean {
    return !this.el.hidden;
  }

  async abrir(): Promise<void> {
    this.el.hidden = false;
    await this.recarregar();
    this.ir('inicio');
  }

  fechar(): void {
    this.el.hidden = true;
  }

  /** Botão voltar do celular: volta uma tela. Devolve se havia para onde voltar. */
  voltar(): boolean {
    if (this.tela === 'inicio') return false;
    this.ir('inicio');
    return true;
  }

  private async recarregar(): Promise<void> {
    try {
      this.mundos = await this.acoes.listar();
    } catch {
      this.mundos = [];
    }
  }

  private ir(t: Tela): void {
    this.tela = t;
    this.el.dataset.tela = t;
    this.caixa.replaceChildren();
    this.caixa.scrollTop = 0;
    if (t === 'inicio') this.inicio();
    else if (t === 'criar') this.criar();
    else if (t === 'carregar') this.carregar();
    else {
      this.cabeca('Configurações');
      this.caixa.append(this.config);
    }
  }

  private botao(texto: string, classe: string, aoTocar: () => void, sub = ''): HTMLButtonElement {
    const b = document.createElement('button');
    b.className = classe;
    b.textContent = texto;
    if (sub) {
      const s = document.createElement('small');
      s.textContent = sub;
      b.append(s);
    }
    b.onclick = aoTocar;
    return b;
  }

  private cabeca(titulo: string): void {
    const d = document.createElement('div');
    d.className = 'menu-cabeca';
    const h = document.createElement('h2');
    h.textContent = titulo;
    d.append(
      this.botao('‹ Voltar', 'voltar', () => this.ir('inicio')),
      h,
    );
    this.caixa.append(d);
  }

  private inicio(): void {
    const ultimo = this.mundos[0];
    if (ultimo) {
      this.caixa.append(
        this.botao(
          'Continuar',
          'principal grande',
          () => this.acoes.abrir(ultimo.id),
          `${ultimo.config.nome} · ${descrever(ultimo)}`,
        ),
      );
    }
    this.caixa.append(
      this.botao('Novo mundo', ultimo ? 'grande' : 'principal grande', () => this.ir('criar')),
      this.botao('Carregar mundo', 'grande', () => this.ir('carregar')),
      this.botao(
        'A Terra (teste)',
        'grande',
        () => this.acoes.planeta(),
        'O mapa do mundo real, ainda sem gente',
      ),
      this.botao('Configurações', 'grande', () => this.ir('config')),
    );
  }

  private criar(): void {
    this.cabeca('Criar universo');
    const f = document.createElement('form');
    f.className = 'criar';
    f.innerHTML = `
      <label class="campo"><span>Nome do mundo</span><input name="nome" maxlength="32" autocomplete="off" placeholder="Deixe vazio e eu dou um nome" /></label>
      <label class="campo"><span>Semente</span><span class="com-botao"><input name="semente" maxlength="24" autocomplete="off" /><button type="button" data-sortear aria-label="Sortear semente">🎲</button></span></label>
      <fieldset class="campo largo"><legend>Terreno</legend><div class="opcoes tres">${TERRENOS.map(
        ([id, n, d], k) =>
          `<label><input type="radio" name="terreno" value="${id}"${k ? '' : ' checked'} /><b>${n}</b><small>${d}</small></label>`,
      ).join('')}</div></fieldset>
      <label class="campo"><span>População <b data-v="populacao"></b></span><input name="populacao" type="range" min="50" max="800" step="10" value="300" /></label>
      ${AJUSTES.map(
        (a) =>
          `<label class="campo"><span>${a.nome} <b data-v="${a.id}"></b></span><input name="${a.id}" type="range" min="0" max="100" value="50" /></label>`,
      ).join('')}
      <fieldset class="campo largo"><legend>Era inicial</legend><div class="opcoes eras">${ERAS.map(
        ([n, ok], k) =>
          `<label class="${ok ? '' : 'breve'}"><input type="radio" name="era"${k ? ' disabled' : ' checked'} /><b>${n}</b>${ok ? '' : '<small>em breve</small>'}</label>`,
      ).join('')}</div></fieldset>
      <button class="principal grande largo" type="submit">Criar</button>`;
    const campo = (n: string) => f.elements.namedItem(n) as HTMLInputElement;
    campo('semente').value = sementeAleatoria();
    f.querySelector<HTMLButtonElement>('[data-sortear]')!.onclick = () => {
      campo('semente').value = sementeAleatoria();
    };
    const rotulos = () => {
      f.querySelector('[data-v="populacao"]')!.textContent = `${campo('populacao').value} pessoas`;
      for (const a of AJUSTES)
        f.querySelector(`[data-v="${a.id}"]`)!.textContent = faixa(a.faixas, Number(campo(a.id).value));
    };
    f.oninput = rotulos;
    rotulos();
    f.onsubmit = (ev) => {
      ev.preventDefault();
      const semente = campo('semente').value.trim() || sementeAleatoria();
      const tipo = (new FormData(f).get('terreno') ?? 'ilha') as TipoTerreno;
      this.acoes.criar({
        nome: campo('nome').value.trim() || `${TERRENOS.find((t) => t[0] === tipo)![1]} ${semente}`,
        semente,
        tipoTerreno: tipo,
        populacao: Number(campo('populacao').value),
        abundancia: Number(campo('abundancia').value) / 100,
        maldade: Number(campo('maldade').value) / 100,
        diversidade: Number(campo('diversidade').value) / 100,
      });
    };
    this.caixa.append(f);
  }

  private carregar(): void {
    this.cabeca('Seus mundos');
    const nota = document.createElement('p');
    nota.className = 'nota';
    nota.setAttribute('role', 'status');
    nota.textContent = this.mundos.length
      ? 'Os mundos ficam só neste aparelho. Exporte para guardar uma cópia ou levar para outro celular.'
      : 'Nenhum mundo salvo ainda.';
    const lista = document.createElement('div');
    lista.className = 'mundos';
    for (const m of this.mundos) {
      const d = document.createElement('div');
      d.className = 'mundo';
      const exportar = this.botao('Exportar', '', () => {
        nota.textContent = 'Preparando o arquivo…';
        this.acoes.exportar(m.id).then(
          () => (nota.textContent = `Arquivo de “${m.config.nome}” criado.`),
          (e: Error) => (nota.textContent = `Não consegui exportar: ${e.message}`),
        );
      });
      const apagar = this.botao('Apagar', 'perigo', () => {
        // Apagar é definitivo: o segundo toque confirma.
        if (!apagar.classList.contains('confirmar')) {
          apagar.classList.add('confirmar');
          apagar.textContent = 'Apagar mesmo?';
          setTimeout(() => {
            apagar.classList.remove('confirmar');
            apagar.textContent = 'Apagar';
          }, 4000);
          return;
        }
        this.acoes
          .apagar(m.id)
          .then(() => this.recarregar())
          .then(
            () => this.ir('carregar'),
            (e: Error) => (nota.textContent = `Não consegui apagar: ${e.message}`),
          );
      });
      d.append(
        this.botao(
          m.config.nome,
          'abrir',
          () => this.acoes.abrir(m.id),
          `${descrever(m)} · salvo ${quando(m.salvoEm)}`,
        ),
        exportar,
        apagar,
      );
      lista.append(d);
    }
    const arquivo = document.createElement('input');
    arquivo.type = 'file';
    arquivo.accept = '.json,application/json';
    arquivo.hidden = true;
    arquivo.onchange = () => {
      const a = arquivo.files?.[0];
      arquivo.value = '';
      if (!a) return;
      nota.textContent = 'Lendo o arquivo…';
      this.acoes.importar(a).then(
        async (nome) => {
          await this.recarregar();
          this.ir('carregar');
          this.caixa.querySelector('.nota')!.textContent = `“${nome}” importado. Toque para abrir.`;
        },
        (e: Error) => (nota.textContent = e.message),
      );
    };
    this.caixa.append(
      nota,
      lista,
      this.botao('Importar mundo de um arquivo', 'grande', () => arquivo.click()),
      arquivo,
    );
  }
}

function descrever(m: ResumoMundo): string {
  const d = dataDoTempo(m.tempo);
  return `Ano ${d.ano}, ${d.estacao.toLowerCase()} · ${m.populacao} pessoas`;
}

function quando(ms: number): string {
  return new Date(ms).toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}
