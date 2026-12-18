import { Rng } from '../shared/rng';
import { dataDoTempo, SEGUNDOS_POR_ANO, SEGUNDOS_POR_DIA } from '../shared/calendario';
import type { ConfigMundo, DadosCenario, DadosTerreno } from '../shared/tipos';
import type { DetalhesPessoa } from '../shared/protocolo';
import { CAMPOS_APARENCIA, CAMPOS_QUADRO, TICK_DT, TICKS_ENTRE_DECISOES } from './constantes';
import { GradeEstatica } from './espacial';
import { gerarCenario, gerarTerreno } from './mundo/terreno';
import { Navegacao } from './mundo/navegacao';
import { CampoFluxo } from './mundo/campo-fluxo';
import { FORRAGEIO_ESTACAO, Recursos } from './mundo/recursos';
import { Acao, Fase, Pessoas, Visual } from './pessoas/pessoas';
import { GeradorNomes } from './pessoas/nomes';
import { cabeloPorIdade, escalaPorIdade, gerarAparencia } from './pessoas/aparencia';
import { ALVO_CAMPO, decidir, iniciarAcao } from './ia/decisao';
import { passo, passoFluxo, ResultadoPasso } from './ia/movimento';
import { gerarPensamento, NOME_ACAO } from './ia/pensamento';

/** Um bando: grupo familiar com um acampamento onde dorme. */
export interface Bando {
  nome: string;
  x: number;
  z: number;
  /** Caminho até o acampamento a partir de qualquer ponto (recalculado se o acampamento mudar). */
  campo: CampoFluxo | null;
}

/** Taxas das necessidades, em pontos por dia de jogo. */
const TAXA = {
  comida: 55,
  agua: 75,
  energiaAcordado: 60,
  energiaDormindo: 260,
  saudeFome: 30,
  saudeSede: 70,
  saudeExaustao: 10,
  saudeRecupera: 12,
};

/**
 * O mundo simulado. Roda dentro do worker; a tela só recebe "fotografias" (quadros).
 * Tudo aqui é determinístico: mesma configuração => mesma história.
 */
export class Simulacao {
  readonly rng: Rng;
  readonly terreno: DadosTerreno;
  readonly cenario: DadosCenario;
  readonly nav: Navegacao;
  readonly aguaGrade: GradeEstatica;
  /** Caminho até a água doce mais próxima a partir de qualquer ponto. */
  readonly campoAgua: CampoFluxo;
  readonly recursos: Recursos;
  readonly pessoas = new Pessoas();
  readonly nomes: GeradorNomes;
  readonly bandos: Bando[] = [];

  tick = 0;
  tempo = 0;
  ehNoite = false;
  hora = 7;
  estacao = 'Primavera';
  mortes = 0;
  private ultimoCrescimento = 0;
  /** Versão da aparência: muda quando alguém nasce, morre ou cresce. */
  versaoAparencia = 0;

  constructor(readonly config: ConfigMundo) {
    this.rng = new Rng(config.semente + ':sim');
    this.terreno = gerarTerreno(config);
    this.cenario = gerarCenario(this.terreno, config);
    this.nav = new Navegacao(this.terreno);
    this.aguaGrade = new GradeEstatica(this.nav.aguaX, this.nav.aguaZ, this.terreno.tamanho, 40);
    this.campoAgua = new CampoFluxo(this.nav, this.nav.aguaX, this.nav.aguaZ);
    this.recursos = new Recursos(this.cenario, this.terreno.tamanho, config.abundancia);
    this.nomes = new GeradorNomes(new Rng(config.semente + ':nomes'));
    this.criarPopulacaoInicial(config.populacao);
    this.atualizarRelogio();
  }

  /** Espalha a população em pequenos bandos familiares perto de água doce. */
  private criarPopulacaoInicial(total: number): void {
    const rng = this.rng;
    const nBandos = Math.max(3, Math.round(total / 22));
    const meio = this.terreno.tamanho / 2;
    const acampamentos: [number, number][] = [];
    for (let b = 0; b < nBandos; b++) {
      let melhor: [number, number] | null = null;
      for (let t = 0; t < 300; t++) {
        const x = rng.entre(-meio * 0.85, meio * 0.85);
        const z = rng.entre(-meio * 0.85, meio * 0.85);
        if (!this.nav.passavel(x, z) || this.nav.altura(x, z) < 1.5 || this.nav.altura(x, z) > 40) continue;
        // Precisa de água alcançável a pé por perto.
        if (this.campoAgua.distanciaEm(x, z) > 180) continue;
        // Longe dos outros acampamentos (exigência vai relaxando).
        const distMin = Math.max(40, 190 - t);
        if (acampamentos.some(([ax, az]) => Math.hypot(ax - x, az - z) < distMin)) continue;
        melhor = [x, z];
        break;
      }
      if (!melhor) continue;
      acampamentos.push(melhor);
    }
    if (acampamentos.length === 0) acampamentos.push([0, 0]);

    for (let b = 0; b < acampamentos.length; b++) {
      const [bx, bz] = acampamentos[b];
      this.bandos.push({ nome: '', x: bx, z: bz, campo: new CampoFluxo(this.nav, [bx], [bz]) });
    }
    // Distribui as pessoas entre os bandos.
    const tons = acampamentos.map(() => rng.entre(0, 5));
    let maisVelho: number[] = acampamentos.map(() => -1);
    for (let k = 0; k < total; k++) {
      const b = k % acampamentos.length;
      const [bx, bz] = acampamentos[b];
      const r = rng.real();
      const idade = r < 0.25 ? rng.entre(1, 14) : r < 0.85 ? rng.entre(15, 40) : rng.entre(41, 62);
      const sexo = rng.chance(0.5) ? 1 : 0;
      let x = bx;
      let z = bz;
      for (let t = 0; t < 10; t++) {
        const tx = bx + rng.entre(-18, 18);
        const tz = bz + rng.entre(-18, 18);
        if (this.nav.passavel(tx, tz)) {
          x = tx;
          z = tz;
          break;
        }
      }
      const i = this.pessoas.criar({
        nome: this.nomes.gerar(sexo === 0),
        sexo,
        idade,
        bando: b,
        x,
        z,
        aparencia: gerarAparencia(rng, tons[b]),
      });
      if (i >= 0) {
        this.pessoas.velocidade[i] = this.velocidadePorIdade(idade);
        this.pessoas.rumo[i] = rng.entre(-Math.PI, Math.PI);
        if (maisVelho[b] < 0 || idade > this.pessoas.idade[maisVelho[b]]) maisVelho[b] = i;
      }
    }
    // Cada bando leva o nome do seu membro mais velho.
    this.bandos.forEach((bando, b) => {
      bando.nome = maisVelho[b] >= 0 ? `Bando de ${this.pessoas.nomes[maisVelho[b]]}` : `Bando ${b + 1}`;
    });
    maisVelho = [];
  }

  private velocidadePorIdade(idade: number): number {
    if (idade < 6) return 1.3;
    if (idade < 14) return 1.8;
    if (idade > 55) return 1.5;
    return 2.1;
  }

  private atualizarRelogio(): void {
    const d = dataDoTempo(this.tempo);
    this.hora = d.hora + d.minuto / 60;
    this.ehNoite = this.hora >= 20 || this.hora < 6;
    this.estacao = d.estacao;
  }

  /**
   * Avança a simulação em um tick de TICK_DT × escala segundos de jogo.
   * Escala 1 é o normal; em velocidades muito altas e no "pular 1 ano" usamos passos maiores
   * (menos ticks, mesma lógica) para não travar o celular.
   */
  passo(escala = 1): void {
    const dt = TICK_DT * escala;
    const antes = this.tempo;
    this.tick++;
    this.tempo += dt;
    // Coisas lentas uma vez por segundo de jogo.
    if (Math.floor(this.tempo) !== Math.floor(antes)) {
      this.atualizarRelogio();
      this.recursos.crescer((this.tempo - this.ultimoCrescimento) / SEGUNDOS_POR_DIA, this.estacao);
      this.ultimoCrescimento = this.tempo;
    }
    // Aparência (crescimento das crianças) muda a cada dia.
    if (Math.floor(this.tempo / SEGUNDOS_POR_DIA) !== Math.floor(antes / SEGUNDOS_POR_DIA))
      this.versaoAparencia++;

    const p = this.pessoas;
    const porDia = dt / SEGUNDOS_POR_DIA;
    for (let i = 0; i < p.usados; i++) {
      if (!p.vivo[i]) continue;
      this.atualizarNecessidades(i, porDia);
      if (!p.vivo[i]) continue;
      this.executar(i, dt);
    }
  }

  private atualizarNecessidades(i: number, porDia: number): void {
    const p = this.pessoas;
    const dormindo = p.acao[i] === Acao.Dormir && p.fase[i] === Fase.Fazendo;
    p.idade[i] += (porDia * SEGUNDOS_POR_DIA) / SEGUNDOS_POR_ANO;
    p.comida[i] = Math.max(0, p.comida[i] - TAXA.comida * porDia * (dormindo ? 0.5 : 1));
    p.agua[i] = Math.max(0, p.agua[i] - TAXA.agua * porDia * (dormindo ? 0.5 : 1));
    if (dormindo) p.energia[i] = Math.min(100, p.energia[i] + TAXA.energiaDormindo * porDia);
    else p.energia[i] = Math.max(0, p.energia[i] - TAXA.energiaAcordado * porDia);

    let saude = p.saude[i];
    if (p.comida[i] <= 0) saude -= TAXA.saudeFome * porDia;
    if (p.agua[i] <= 0) saude -= TAXA.saudeSede * porDia;
    if (p.energia[i] <= 0) saude -= TAXA.saudeExaustao * porDia;
    if (p.comida[i] > 35 && p.agua[i] > 35 && p.energia[i] > 20) saude += TAXA.saudeRecupera * porDia;
    p.saude[i] = Math.min(100, saude);
    if (p.saude[i] <= 0) {
      const causa = p.agua[i] <= 0 ? 'sede' : p.comida[i] <= 0 ? 'fome' : 'exaustão';
      p.matar(i, causa);
      this.mortes++;
      this.versaoAparencia++;
    }
  }

  /** Executa a ação atual de uma pessoa e decide uma nova quando for a hora. */
  private executar(i: number, dt: number): void {
    const p = this.pessoas;
    // Interrupção por urgência: sede ou fome crítica no meio de outra coisa.
    if ((this.tick + i) % TICKS_ENTRE_DECISOES === 0 && p.fase[i] !== Fase.Livre) {
      const acao = p.acao[i];
      const urgenteAgua = p.agua[i] < 15 && acao !== Acao.Beber;
      const urgenteComida =
        p.comida[i] < 12 && acao !== Acao.Comer && acao !== Acao.Forragear && acao !== Acao.Beber;
      if (urgenteAgua || urgenteComida) p.fase[i] = Fase.Livre;
    }
    if (p.fase[i] === Fase.Livre) {
      if (this.tick >= p.proximaDecisao[i]) {
        decidir(this, i);
        p.proximaDecisao[i] = this.tick + TICKS_ENTRE_DECISOES;
      } else {
        p.visual[i] = Visual.Parado;
        return;
      }
    }

    if (p.fase[i] === Fase.Indo) {
      let r: ResultadoPasso;
      if (p.alvoRecurso[i] === ALVO_CAMPO) {
        const campo = p.acao[i] === Acao.Beber ? this.campoAgua : this.bandos[p.bando[i]].campo;
        const raio = p.acao[i] === Acao.Beber ? 0.5 : p.timer[i];
        r = campo ? passoFluxo(p, this.nav, campo, i, dt, raio) : ResultadoPasso.Chegou;
      } else {
        r = passo(p, this.nav, i, dt);
      }
      p.visual[i] = Visual.Andando;
      if (r === ResultadoPasso.Chegou) this.chegou(i);
      else if (r === ResultadoPasso.Travado) {
        // Não conseguiu chegar: lembra do lugar para tentar outro.
        p.falhaX[i] = p.alvoX[i];
        p.falhaZ[i] = p.alvoZ[i];
        p.fase[i] = Fase.Livre;
      }
      return;
    }
    this.fazer(i, dt);
  }

  /** Chegou ao destino: começa a fazer a ação. */
  private chegou(i: number): void {
    const p = this.pessoas;
    p.fase[i] = Fase.Fazendo;
    p.visual[i] = Visual.Parado;
    switch (p.acao[i]) {
      case Acao.Comer:
        p.timer[i] = 3;
        break;
      case Acao.Forragear:
        p.timer[i] = this.rng.entre(12, 20);
        break;
      case Acao.Beber:
        p.timer[i] = 0;
        break;
      case Acao.Dormir:
        p.timer[i] = 0;
        break;
      case Acao.Vagar:
        p.fase[i] = Fase.Livre;
        break;
      default:
        p.timer[i] = this.rng.entre(8, 25);
    }
    // Já mostra a postura da ação no mesmo tick em que chega.
    const a = p.acao[i];
    if (a === Acao.Dormir) p.visual[i] = Visual.Dormindo;
    else if (a === Acao.Comer || a === Acao.Forragear || a === Acao.Beber) p.visual[i] = Visual.Agachado;
  }

  private fazer(i: number, dt: number): void {
    const p = this.pessoas;
    switch (p.acao[i]) {
      case Acao.Comer: {
        p.visual[i] = Visual.Agachado;
        p.timer[i] -= dt;
        if (p.timer[i] > 0) return;
        const f = p.alvoRecurso[i];
        if (f >= 0 && this.recursos.frutos[f] >= 1) {
          this.recursos.frutos[f] -= 1;
          p.comida[i] = Math.min(100, p.comida[i] + 13);
          p.timer[i] = 3;
          if (p.comida[i] >= 95) p.fase[i] = Fase.Livre;
        } else if (p.comida[i] < 70) {
          // Acabou a fruta e ainda tem fome: coleta raízes por perto.
          iniciarAcao(this, i, Acao.Forragear);
        } else {
          p.fase[i] = Fase.Livre;
        }
        return;
      }
      case Acao.Forragear: {
        p.visual[i] = Visual.Agachado;
        p.timer[i] -= dt;
        if (p.timer[i] <= 0) {
          p.comida[i] = Math.min(100, p.comida[i] + 22 * (FORRAGEIO_ESTACAO[this.estacao] ?? 1));
          p.fase[i] = Fase.Livre;
        }
        return;
      }
      case Acao.Beber: {
        p.visual[i] = Visual.Agachado;
        p.agua[i] = Math.min(100, p.agua[i] + 30 * dt);
        if (p.agua[i] >= 100) p.fase[i] = Fase.Livre;
        return;
      }
      case Acao.Dormir: {
        p.visual[i] = Visual.Dormindo;
        const dia = this.hora >= 6 && this.hora < 20;
        const descansado = p.energia[i] >= (dia ? 90 : 100);
        const emergencia = p.agua[i] < 12 || p.comida[i] < 8;
        if ((descansado && dia) || emergencia || (dia && p.energia[i] >= 100)) p.fase[i] = Fase.Livre;
        return;
      }
      default: {
        p.visual[i] = Visual.Parado;
        p.timer[i] -= dt;
        if (p.timer[i] <= 0) p.fase[i] = Fase.Livre;
      }
    }
  }

  /** Fotografia das posições para a tela: [x, z, rumo, visual] por espaço (-1 = vazio). */
  quadro(): Float32Array {
    const p = this.pessoas;
    const out = new Float32Array(p.usados * CAMPOS_QUADRO);
    for (let i = 0; i < p.usados; i++) {
      const o = i * CAMPOS_QUADRO;
      out[o] = p.x[i];
      out[o + 1] = p.z[i];
      out[o + 2] = p.rumo[i];
      out[o + 3] = p.vivo[i] ? p.visual[i] : -1;
    }
    return out;
  }

  /** Aparência de cada espaço: pele, roupa, cabelo (RGB), escala, sexo. */
  aparencias(): { dados: Float32Array; uids: Uint32Array } {
    const p = this.pessoas;
    const out = new Float32Array(p.usados * CAMPOS_APARENCIA);
    const uids = new Uint32Array(p.usados);
    for (let i = 0; i < p.usados; i++) {
      const a = p.aparencias[i];
      if (!p.vivo[i] || !a) continue;
      const o = i * CAMPOS_APARENCIA;
      const cabelo = cabeloPorIdade(a.cabelo, p.idade[i]);
      out.set(a.pele, o);
      out.set(a.roupa, o + 3);
      out.set(cabelo, o + 6);
      out[o + 9] = escalaPorIdade(p.idade[i], a.altura);
      out[o + 10] = p.sexo[i];
      uids[i] = p.uid[i];
    }
    return { dados: out, uids };
  }

  /** Detalhes de uma pessoa para o painel (pedido sob demanda pela tela). */
  detalhes(uid: number): DetalhesPessoa | null {
    const p = this.pessoas;
    const i = p.indiceDoUid(uid);
    if (i < 0) return null;
    const fazendo = p.fase[i] === Fase.Fazendo ? 1 : 0;
    return {
      uid,
      indice: i,
      nome: p.nomes[i],
      sexo: p.sexo[i] === 0 ? 'Mulher' : 'Homem',
      idade: Math.floor(p.idade[i]),
      bando: this.bandos[p.bando[i]]?.nome ?? '',
      acao: NOME_ACAO[p.acao[i]]?.[fazendo] ?? '',
      pensamento: gerarPensamento({
        acao: p.acao[i],
        fase: p.fase[i],
        uid,
        comida: p.comida[i],
        agua: p.agua[i],
        energia: p.energia[i],
        saude: p.saude[i],
        feminino: p.sexo[i] === 0,
      }),
      necessidades: {
        comida: p.comida[i],
        agua: p.agua[i],
        energia: p.energia[i],
        saude: p.saude[i],
      },
    };
  }
}
