import { dataDoTempo, formatarData } from '../shared/calendario';
import type { ConfigMundo, TipoTerreno } from '../shared/tipos';
import { ICONES } from './icones';

/** Velocidades de tempo disponíveis (0 = pausado). */
export const VELOCIDADES = [0, 1, 2, 5, 20, 100];

export interface AcoesHud {
  mudarVelocidade: (v: number) => void;
  gerarMundo: (config: ConfigMundo) => void;
  alternarFps: (ligado: boolean) => void;
}

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, classe = '', html = '') => {
  const e = document.createElement(tag);
  if (classe) e.className = classe;
  if (html) e.innerHTML = html;
  return e;
};

/** Gera uma semente legível, como "vale-48213". Fora da simulação, então pode usar crypto. */
export function sementeAleatoria(): string {
  const n = crypto.getRandomValues(new Uint32Array(1))[0] % 100000;
  return String(n).padStart(5, '0');
}

/**
 * Interface sobre o canvas (HTML/CSS puro): barra superior, barra inferior,
 * painel de menu (com o gerador de mundo de teste do marco 1), avisos e fps.
 */
export class Hud {
  private raiz: HTMLElement;
  private nome = el('div', 'nome', 'Gênesis');
  private data = el('div', 'data', '');
  private fps = el('div', 'fps', '');
  private aviso = el('div', 'aviso');
  private carregando = el(
    'div',
    'carregando',
    '<div class="sol"></div><div class="titulo">GÊNESIS</div><div class="sub">Criando o mundo…</div>',
  );
  private botoesVel: HTMLButtonElement[] = [];
  private painelMenu = el('div', 'painel');
  private timerAviso = 0;

  constructor(private readonly acoes: AcoesHud) {
    this.raiz = document.getElementById('ui')!;
    this.montarTopo();
    this.montarBase();
    this.montarMenu();
    this.fps.style.display = 'none';
    this.raiz.append(this.fps, this.aviso, this.painelMenu, this.carregando);
  }

  private montarTopo(): void {
    const topo = el('div', 'barra-topo');
    const info = el('div', 'info');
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
    topo.append(info, tempo);
    this.raiz.append(topo);
    this.marcarVelocidade(1);
  }

  private montarBase(): void {
    const base = el('div', 'barra-base');
    const itens: [keyof typeof ICONES, string, string][] = [
      ['lupa', 'Ideias', 'O menu de ideias chega no marco 5.'],
      ['estrela', 'Marcados', 'Marcar pessoas chega no marco 6.'],
      ['grafico', 'Estatís.', 'As estatísticas chegam no marco 6.'],
      ['diario', 'Diário', 'O diário do mundo chega no marco 6.'],
      ['camadas', 'Camadas', 'As camadas de visualização chegam no marco 6.'],
    ];
    for (const [icone, rotulo, aviso] of itens) {
      const b = el('button', icone, `${ICONES[icone]}<span>${rotulo}</span>`);
      b.onclick = () => this.mostrarAviso(aviso);
      base.append(b);
    }
    const menu = el('button', '', `${ICONES.menu}<span>Menu</span>`);
    menu.onclick = () => this.painelMenu.classList.toggle('aberto');
    base.append(menu);
    this.raiz.append(base);
  }

  /** Menu provisório do marco 1: gerar mundos de teste e opções. */
  private montarMenu(): void {
    let tipo: TipoTerreno = 'ilha';
    this.painelMenu.innerHTML = `
      <h2>Mundo de teste</h2>
      <div class="linha"><label>Terreno</label><div class="grupo-botoes" data-tipos></div></div>
      <div class="linha"><label>Semente</label><input data-semente inputmode="text" maxlength="24" /><button data-sortear aria-label="Sortear semente">🎲</button></div>
      <button class="principal" data-gerar>Gerar mundo</button>
      <h2 style="margin-top:20px">Configurações</h2>
      <div class="linha"><label>Mostrar fps</label><button data-fps>Desligado</button></div>
      <p class="nota">Versão do marco 1: terreno, câmera e app instalável. As pessoas chegam no marco 2.<br/>
      Celular: 1 dedo move, pinça dá zoom, 2 dedos girando giram, 2 dedos para cima/baixo inclinam.<br/>
      PC: arraste com o botão esquerdo, gire com o direito, roda dá zoom, WASD, Q/E e R/F.</p>`;
    const semente = this.painelMenu.querySelector<HTMLInputElement>('[data-semente]')!;
    semente.value = sementeAleatoria();
    const tipos = this.painelMenu.querySelector<HTMLElement>('[data-tipos]')!;
    const nomesTipo: Record<TipoTerreno, string> = { ilha: 'Ilha', vale: 'Vale', litoral: 'Litoral' };
    const botoesTipo: HTMLButtonElement[] = [];
    for (const t of Object.keys(nomesTipo) as TipoTerreno[]) {
      const b = el('button', t === tipo ? 'ativo' : '', nomesTipo[t]) as HTMLButtonElement;
      b.onclick = () => {
        tipo = t;
        botoesTipo.forEach((x) => x.classList.toggle('ativo', x === b));
      };
      botoesTipo.push(b);
      tipos.append(b);
    }
    this.painelMenu.querySelector<HTMLButtonElement>('[data-sortear]')!.onclick = () => {
      semente.value = sementeAleatoria();
    };
    this.painelMenu.querySelector<HTMLButtonElement>('[data-gerar]')!.onclick = () => {
      this.painelMenu.classList.remove('aberto');
      const s = semente.value.trim() || sementeAleatoria();
      this.acoes.gerarMundo({
        nome: `${nomesTipo[tipo]} ${s}`,
        semente: s,
        tipoTerreno: tipo,
        abundancia: 0.5,
      });
    };
    const botaoFps = this.painelMenu.querySelector<HTMLButtonElement>('[data-fps]')!;
    let fpsLigado = localStorage.getItem('genesis:fps') === '1';
    const aplicarFps = () => {
      botaoFps.textContent = fpsLigado ? 'Ligado' : 'Desligado';
      botaoFps.classList.toggle('ativo', fpsLigado);
      this.fps.style.display = fpsLigado ? '' : 'none';
      this.acoes.alternarFps(fpsLigado);
    };
    botaoFps.onclick = () => {
      fpsLigado = !fpsLigado;
      localStorage.setItem('genesis:fps', fpsLigado ? '1' : '0');
      aplicarFps();
    };
    aplicarFps();
  }

  marcarVelocidade(v: number): void {
    this.botoesVel.forEach((b, i) => b.classList.toggle('ativo', VELOCIDADES[i] === v));
  }

  definirNome(nome: string): void {
    this.nome.textContent = nome;
  }

  atualizarTempo(segundos: number): void {
    this.data.textContent = formatarData(dataDoTempo(segundos));
  }

  atualizarFps(fps: number, pixelRatio: number): void {
    this.fps.textContent = `${fps.toFixed(0)} fps · res ${pixelRatio.toFixed(2)}`;
  }

  mostrarCarregando(sim: boolean): void {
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

  fecharPaineis(): void {
    this.painelMenu.classList.remove('aberto');
  }
}
