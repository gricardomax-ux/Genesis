import { dataDoTempo, formatarData } from '../shared/calendario';
import { aoMudarPreferencias, montarConfiguracoes } from './config';
import type { TipoClima } from '../shared/poderes';
import { ICONES } from './icones';

/** Velocidades de tempo disponíveis (0 = pausado). */
export const VELOCIDADES = [0, 1, 2, 5, 20, 100];

const NOME_CLIMA: Record<TipoClima, string> = {
  limpo: '',
  chuva: ' · Chuva',
  tempestade: ' · Tempestade',
  seca: ' · Seca',
};

export interface AcoesHud {
  mudarVelocidade: (v: number) => void;
  pularAno: () => void;
  salvar: () => void;
  sair: () => void;
  abrirMarcados: () => void;
  abrirEstatisticas: () => void;
  abrirDiario: () => void;
  abrirCamadas: () => void;
  abrirIdeias: () => void;
  abrirPoderes: () => void;
}

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, classe = '', html = '') => {
  const e = document.createElement(tag);
  if (classe) e.className = classe;
  if (html) e.innerHTML = html;
  return e;
};

/**
 * Interface sobre o canvas (HTML/CSS puro): barra superior, barra inferior,
 * painel de menu (salvar, configurações, sair), avisos e fps.
 */
export class Hud {
  private raiz: HTMLElement;
  private nome = el('div', 'nome', 'Gênesis');
  private data = el('div', 'data', '');
  private populacao = el('span', 'populacao', '');
  private fps = el('div', 'fps', '');
  private aviso = el('div', 'aviso');
  private carregando = el(
    'div',
    'carregando',
    '<div class="sol"></div><div class="titulo">GÊNESIS</div><div class="sub">Criando o mundo…</div><div class="barra-progresso"><span></span></div>',
  );
  private botoesVel: HTMLButtonElement[] = [];
  private painelMenu = el('div', 'painel');
  private timerAviso = 0;

  constructor(private readonly acoes: AcoesHud) {
    this.raiz = document.getElementById('ui')!;
    this.montarTopo();
    this.montarBase();
    this.montarMenu();
    this.raiz.append(this.fps, this.aviso, this.painelMenu, this.carregando);
  }

  private montarTopo(): void {
    const topo = el('div', 'barra-topo');
    const info = el('div', 'info');
    this.nome.append(this.populacao);
    info.append(this.nome, this.data);
    const tempo = el('div', 'tempo');
    for (const v of VELOCIDADES) {
      const b = el('button', '', v === 0 ? '❚❚' : `${v}x`) as HTMLButtonElement;
      b.setAttribute('aria-label', v === 0 ? 'Pausar' : `Velocidade ${v}x`);
      b.onclick = () => {
        this.marcarVelocidade(v);
        this.acoes.mudarVelocidade(v);
      };
      this.botoesVel.push(b);
      tempo.append(b);
    }
    const pular = el('button', '', '+1 ano') as HTMLButtonElement;
    pular.setAttribute('aria-label', 'Pular 1 ano');
    pular.onclick = () => this.acoes.pularAno();
    tempo.append(pular);
    topo.append(info, tempo);
    this.raiz.append(topo);
    this.marcarVelocidade(1);
  }

  private montarBase(): void {
    const base = el('div', 'barra-base');
    const itens: [keyof typeof ICONES, string, string | (() => void)][] = [
      ['lupa', 'Ideias', () => this.acoes.abrirIdeias()],
      ['poder', 'Poderes', () => this.acoes.abrirPoderes()],
      ['estrela', 'Marcados', () => this.acoes.abrirMarcados()],
      ['grafico', 'Sociedade', () => this.acoes.abrirEstatisticas()],
      ['diario', 'Diário', () => this.acoes.abrirDiario()],
      ['camadas', 'Camadas', () => this.acoes.abrirCamadas()],
    ];
    for (const [icone, rotulo, acao] of itens) {
      const b = el('button', icone, `${ICONES[icone]}<span>${rotulo}</span>`);
      b.onclick = () => {
        this.fecharPaineis();
        if (typeof acao === 'string') this.mostrarAviso(acao);
        else acao();
      };
      base.append(b);
    }
    const menu = el('button', '', `${ICONES.menu}<span>Menu</span>`);
    menu.onclick = () => {
      const abrir = !this.painelMenu.classList.contains('aberto');
      this.fecharPaineis();
      this.painelMenu.classList.toggle('aberto', abrir);
    };
    base.append(menu);
    this.raiz.append(base);
  }

  private montarMenu(): void {
    this.painelMenu.innerHTML = `
      <h2>Menu</h2>
      <div class="linha acoes-menu"><button data-salvar>Salvar agora</button><button data-sair>Salvar e sair</button></div>
      <p class="nota" data-salvo>O mundo é salvo sozinho a cada 2 minutos e quando você sai do jogo.</p>
      <h3>Configurações</h3>
      <div data-config></div>
      <h3>Controles</h3>
      <p class="nota">Um dedo move o mapa. Pinça dá zoom. Dois dedos girando giram, e subindo ou descendo inclinam.
      Toque numa pessoa para ver o que ela pensa.<br/>
      No computador: arraste para mover, botão direito gira, roda dá zoom, WASD, Q/E e R/F.</p>`;
    montarConfiguracoes(this.painelMenu.querySelector('[data-config]')!);
    this.painelMenu.querySelector<HTMLButtonElement>('[data-salvar]')!.onclick = () => this.acoes.salvar();
    this.painelMenu.querySelector<HTMLButtonElement>('[data-sair]')!.onclick = () => this.acoes.sair();
    aoMudarPreferencias((p) => (this.fps.style.display = p.fps ? '' : 'none'));
  }

  /** Abre o menu já na parte da chave da IA. */
  abrirChaveIA(): void {
    this.fecharPaineis();
    this.painelMenu.classList.add('aberto');
    this.painelMenu.querySelector('[data-ia]')!.scrollIntoView({ block: 'center' });
  }

  /** Mostra no menu a hora do último salvamento. */
  marcarSalvo(): void {
    const hora = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    this.painelMenu.querySelector('[data-salvo]')!.textContent =
      `Salvo às ${hora}. O mundo é salvo sozinho a cada 2 minutos e quando você sai do jogo.`;
  }

  marcarVelocidade(v: number): void {
    this.botoesVel.forEach((b, i) => b.classList.toggle('ativo', VELOCIDADES[i] === v));
  }

  definirNome(nome: string): void {
    this.nome.firstChild?.remove();
    this.nome.prepend(document.createTextNode(nome));
  }

  atualizarPopulacao(n: number): void {
    this.populacao.textContent = `👥 ${n}`;
  }

  /** Barra de progresso do "pular 1 ano" (null esconde). */
  mostrarProgresso(fracao: number | null): void {
    const sub = this.carregando.querySelector<HTMLElement>('.sub')!;
    const barra = this.carregando.querySelector<HTMLElement>('.barra-progresso span')!;
    if (fracao === null) {
      this.carregando.classList.remove('com-progresso');
      this.mostrarCarregando(false);
      return;
    }
    this.mostrarCarregando(true);
    this.carregando.classList.add('com-progresso');
    sub.textContent = `Passando um ano… ${Math.round(fracao * 100)}%`;
    barra.style.width = `${fracao * 100}%`;
  }

  atualizarTempo(segundos: number, clima: TipoClima): void {
    this.data.textContent = formatarData(dataDoTempo(segundos)) + NOME_CLIMA[clima];
  }

  atualizarFps(fps: number, pixelRatio: number): void {
    this.fps.textContent = `${fps.toFixed(0)} fps · res ${pixelRatio.toFixed(2)}`;
  }

  mostrarCarregando(sim: boolean, texto = 'Criando o mundo…'): void {
    if (sim) this.carregando.querySelector('.sub')!.textContent = texto;
    this.carregando.classList.toggle('some', !sim);
  }

  mostrarAviso(texto: string, ms = 2600, aoTocar?: () => void): void {
    this.aviso.textContent = texto;
    this.aviso.classList.add('visivel');
    this.aviso.classList.toggle('aviso-atualizar', !!aoTocar);
    this.aviso.onclick = aoTocar ?? null;
    clearTimeout(this.timerAviso);
    if (ms > 0) this.timerAviso = window.setTimeout(() => this.aviso.classList.remove('visivel'), ms);
  }

  /** Fecha os painéis abertos. Devolve se havia algum. */
  fecharPaineis(): boolean {
    const abertos = this.raiz.querySelectorAll('.painel.aberto');
    abertos.forEach((p) => p.classList.remove('aberto'));
    return abertos.length > 0;
  }
}
