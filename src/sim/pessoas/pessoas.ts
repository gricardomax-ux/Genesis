import { MAX_PESSOAS } from '../constantes';
import type { Aparencia } from './aparencia';
import { N_TRACOS } from './tracos';
import { N_CONHECIMENTOS, PALAVRAS } from '../cultura/conhecimentos';
import { N_FEITOS, N_PRONTOS } from '../../shared/costumes';

/** Todas as ações possíveis. A ordem define os índices das tabelas da IA. */
export const enum Acao {
  Descansar,
  Explorar,
  Comer,
  Forragear,
  Beber,
  Dormir,
  Coletar,
  Cacar,
  Pescar,
  FazerFogo,
  FazerFerramenta,
  Construir,
  GuardarComida,
  DividirComida,
  RoubarComida,
  Conversar,
  Ensinar,
  Aprender,
  Cortejar,
  Acasalar,
  CuidarFilho,
  AbandonarFilho,
  Proteger,
  Ameacar,
  Brigar,
  Matar,
  Fugir,
  Vingar,
  Ritual,
  PintarCaverna,
  Enterrar,
  Liderar,
  SeguirLider,
  SairGrupo,
  FormarGrupo,
  Migrar,
  Expulsar,
  FazerAlianca,
  TrairAlianca,
  Aquecer,
  Plantar,
  Domesticar,
  Unir,
  Trocar,
  Guerrear,
  Atacar,
  FazerPaz,
  Juntar,
  Experimentar,
  Fundir,
  /** Trocar com alguém ali mesmo (Trocar é viajar até outro povo). */
  Negociar,
  Presentear,
  FazerBem,
  Contar,
  Ouvir,
  DarAula,
  IrAFeira,
  Fiar,
  Tecer,
  Vestir,
  Moer,
  Ordenhar,
  Regar,
}

/** De que é a lâmina da ferramenta, e o quanto ela dura. */
export const enum Lamina {
  Pedra,
  /** Presa também com resina. */
  Colada,
  Cobre,
  Bronze,
}
export const N_ACOES = 63;

/** Fase da ação: indo até o lugar, fazendo a ação lá, ou livre para decidir. */
export const enum Fase {
  Indo = 0,
  Fazendo = 1,
  Livre = 2,
}

/** Estado visual enviado à tela. */
export const enum Visual {
  Parado = 0,
  Andando = 1,
  Dormindo = 2,
  Agachado = 3,
  Lutando = 4,
  Correndo = 5,
  Sentado = 6,
}

/** Necessidades (0 a 100; 100 = totalmente satisfeita). */
export const NECESSIDADES = [
  'comida',
  'agua',
  'energia',
  'saude',
  'calor',
  'seguranca',
  'companhia',
  'reproducao',
  'status',
  'sentido',
  'curiosidade',
] as const;
export type Necessidade = (typeof NECESSIDADES)[number];

/** Uma lembrança importante, que vai se apagando com o tempo. */
export interface Memoria {
  tipo:
    | 'ajudou'
    | 'machucou'
    | 'roubou'
    | 'comida'
    | 'morte'
    | 'deus'
    | 'venceu'
    | 'perdeu'
    | 'obra'
    | 'filho'
    | 'casou'
    | 'fera'
    | 'divida';
  texto: string;
  /** Pessoa envolvida (uid), se houver. */
  uid?: number;
  x?: number;
  z?: number;
  forca: number;
  tempo: number;
}

/** Vagas de relação por pessoa (só quem ela conhece de verdade). */
export const MAX_RELACOES = 28;
/** Vagas de crença por pessoa. */
export const MAX_CRENCAS = 24;
export const MAX_MEMORIAS = 12;

/**
 * Armazena todas as pessoas em "estrutura de arrays" (arrays tipados por campo).
 * O índice é o "espaço" da pessoa; `uid` a identifica de forma única,
 * mesmo quando um espaço é reaproveitado depois de uma morte.
 * Estado quente em arrays tipados; nomes, memórias e listas de filhos em objetos comuns.
 */
export class Pessoas {
  readonly cap = MAX_PESSOAS;
  usados = 0;
  vivos = 0;
  proximoUid = 1;

  // Identidade.
  readonly vivo = new Uint8Array(this.cap);
  readonly uid = new Uint32Array(this.cap);
  readonly sexo = new Uint8Array(this.cap); // 0 = mulher, 1 = homem
  readonly idade = new Float32Array(this.cap); // anos
  readonly bando = new Int32Array(this.cap); // grupo/tribo
  readonly mae = new Uint32Array(this.cap); // uids (0 = nenhum)
  readonly pai = new Uint32Array(this.cap);
  readonly parceiro = new Uint32Array(this.cap);
  readonly gravidez = new Float32Array(this.cap); // dias restantes (0 = não está grávida)
  readonly paiBebe = new Uint32Array(this.cap);
  readonly abandonado = new Uint8Array(this.cap);
  /** Dias de praga que faltam (0 = não está com ela) e até quando não pega de novo. */
  readonly doente = new Float32Array(this.cap);
  readonly imuneAte = new Float32Array(this.cap);

  // Posição e movimento.
  readonly x = new Float32Array(this.cap);
  readonly z = new Float32Array(this.cap);
  readonly rumo = new Float32Array(this.cap);
  readonly alvoX = new Float32Array(this.cap);
  readonly alvoZ = new Float32Array(this.cap);
  readonly velocidade = new Float32Array(this.cap);
  readonly desvio = new Int8Array(this.cap);
  readonly travado = new Float32Array(this.cap);
  readonly distAnterior = new Float32Array(this.cap);
  readonly visual = new Uint8Array(this.cap);
  readonly falhaX = new Float32Array(this.cap).fill(1e9);
  readonly falhaZ = new Float32Array(this.cap).fill(1e9);

  // Necessidades.
  readonly comida = new Float32Array(this.cap);
  readonly agua = new Float32Array(this.cap);
  readonly energia = new Float32Array(this.cap);
  readonly saude = new Float32Array(this.cap);
  readonly calor = new Float32Array(this.cap);
  readonly seguranca = new Float32Array(this.cap);
  readonly companhia = new Float32Array(this.cap);
  readonly reproducao = new Float32Array(this.cap);
  readonly status = new Float32Array(this.cap);
  readonly sentido = new Float32Array(this.cap);
  readonly curiosidade = new Float32Array(this.cap);

  // Emoções (0 a 1).
  readonly felicidade = new Float32Array(this.cap);
  readonly medo = new Float32Array(this.cap);
  readonly raiva = new Float32Array(this.cap);
  readonly tristeza = new Float32Array(this.cap);

  // Itens.
  readonly carregando = new Float32Array(this.cap); // comida carregada (pontos de comida)
  readonly ferramenta = new Uint8Array(this.cap); // 0 nada, 1 ferramenta de pedra, 2 lança
  readonly lamina = new Uint8Array(this.cap); // ver Lamina
  /** Quando testou uma mistura pela última vez. */
  readonly provouEm = new Float32Array(this.cap);

  /** Material nas mãos (material + 1; 0 = nada) e quantos. */
  readonly carga = new Uint8Array(this.cap);
  readonly cargaQtd = new Uint8Array(this.cap);
  /** O que está puxando (construção + 1; 0 = nada). */
  readonly veiculo = new Uint16Array(this.cap);
  /** Até quando dura a roupa de pano que veste (0 = veste pele). */
  readonly tecido = new Float32Array(this.cap);

  // Mente.
  readonly tracos = new Float32Array(this.cap * N_TRACOS);
  readonly crencaId = new Int16Array(this.cap * MAX_CRENCAS).fill(-1);
  readonly crencaForca = new Float32Array(this.cap * MAX_CRENCAS);
  readonly conhece = new Uint8Array(this.cap * N_CONHECIMENTOS);
  /** Os mesmos conhecimentos como bits (comparações rápidas entre pessoas). */
  readonly conheceBits = new Uint32Array(this.cap * PALAVRAS);
  /** Ajuste de peso de cada ação (ideias plantadas por Deus mexem aqui). */
  readonly pesoAcao = new Float32Array(this.cap * N_ACOES);
  /** Hábitos copiados dos outros: ações que a pessoa viu muita gente fazer ficam mais prováveis. */
  readonly habito = new Float32Array(this.cap * N_ACOES);
  /** Quanto as crenças da pessoa destoam das do seu grupo (0 = igual, 1 = oposto). */
  readonly dissidencia = new Float32Array(this.cap);
  /** Entendimento parcial de cada conhecimento (0 a 1), juntado por experiências; 1 = teve a ideia. */
  readonly entendimento = new Float32Array(this.cap * N_CONHECIMENTOS);

  // Costumes (ver cultura/costumes.ts): um bit para cada um que segue, ou que conhece e recusa.
  readonly segue = new Uint32Array(this.cap);
  readonly recusa = new Uint32Array(this.cap);
  /** O costume novo que anda com vontade de tentar (+1; 0 = nenhum). */
  readonly vontade = new Uint8Array(this.cap);
  /** De que vive (bem + 1; 0 = busca a própria comida), e de quem é aprendiz. */
  readonly oficio = new Uint8Array(this.cap);
  readonly mestre = new Uint32Array(this.cap);
  /** O quanto já treinou fazer cada bem (0 a 1) e por quantos anos ainda dura o que tem de cada um. */
  readonly pratica = new Float32Array(this.cap * N_FEITOS);
  readonly posses = new Float32Array(this.cap * N_FEITOS);
  /** Feitos e ainda não usados por ninguém; contas de enfeite ou de pagar. */
  readonly estoque = new Uint8Array(this.cap * N_PRONTOS);
  readonly contas = new Uint16Array(this.cap);
  /** Quantas vezes, nos últimos tempos, quiseram o que faz. */
  readonly vendas = new Float32Array(this.cap);
  /** Dívida: quanto (em comida), a quem e até quando. */
  readonly deve = new Float32Array(this.cap);
  readonly deveA = new Uint32Array(this.cap);
  readonly deveAte = new Float32Array(this.cap);

  // Relações esparsas.
  readonly relUid = new Uint32Array(this.cap * MAX_RELACOES);
  readonly relAfeto = new Float32Array(this.cap * MAX_RELACOES); // -1 a 1
  readonly relConfianca = new Float32Array(this.cap * MAX_RELACOES); // -1 a 1
  readonly relRespeito = new Float32Array(this.cap * MAX_RELACOES); // 0 a 1
  readonly relMedo = new Float32Array(this.cap * MAX_RELACOES); // 0 a 1

  // Ação atual.
  readonly acao = new Uint8Array(this.cap);
  readonly fase = new Uint8Array(this.cap);
  readonly timer = new Float32Array(this.cap);
  readonly alvoRecurso = new Int32Array(this.cap);
  readonly alvoPessoa = new Int32Array(this.cap).fill(-1);
  readonly alvoUid = new Uint32Array(this.cap);
  /** Como chegar ao alvo (ver enum Modo em ia/util.ts). */
  readonly modo = new Uint8Array(this.cap);
  /** Raio de chegada ao alvo, em metros. */
  readonly raio = new Float32Array(this.cap);
  /** O passo do trabalho em que está (ver enum Tarefa em ia/oficio.ts), o material e de onde ele vem. */
  readonly tarefa = new Uint8Array(this.cap);
  readonly material = new Uint8Array(this.cap);
  readonly fonte = new Int32Array(this.cap).fill(-1);
  readonly fonteX = new Float32Array(this.cap);
  readonly fonteZ = new Float32Array(this.cap);
  readonly proximaDecisao = new Uint32Array(this.cap);

  // Dados frios.
  readonly nomes: string[] = [];
  readonly aparencias: (Aparencia | null)[] = [];
  readonly memorias: Memoria[][] = [];
  readonly filhos: number[][] = [];
  readonly causaMorte: string[] = [];
  readonly historico: string[][] = [];

  /** Cria uma pessoa e retorna o seu índice (ou -1 se estiver cheio). */
  criar(dados: {
    nome: string;
    sexo: number;
    idade: number;
    bando: number;
    x: number;
    z: number;
    aparencia: Aparencia | null;
    /** Quem já existia (vivia em resumo) continua com o mesmo uid. */
    uid?: number;
  }): number {
    let i = this.vivos < this.usados ? this.vivo.indexOf(0) : -1;
    if (i < 0 || i >= this.usados) {
      if (this.usados >= this.cap) return -1;
      i = this.usados++;
    }
    this.vivo[i] = 1;
    this.uid[i] = dados.uid ?? this.proximoUid++;
    this.#mapaUid.set(this.uid[i], i);
    this.sexo[i] = dados.sexo;
    this.idade[i] = dados.idade;
    this.bando[i] = dados.bando;
    this.mae[i] = this.pai[i] = this.parceiro[i] = this.paiBebe[i] = 0;
    this.gravidez[i] = 0;
    this.abandonado[i] = 0;
    this.doente[i] = this.imuneAte[i] = 0;
    this.x[i] = this.alvoX[i] = dados.x;
    this.z[i] = this.alvoZ[i] = dados.z;
    this.rumo[i] = 0;
    this.velocidade[i] = 2;
    this.desvio[i] = 0;
    this.travado[i] = 0;
    this.visual[i] = Visual.Parado;
    this.falhaX[i] = this.falhaZ[i] = 1e9;
    this.comida[i] = 70 + (i % 7) * 4;
    this.agua[i] = 70 + (i % 5) * 5;
    this.energia[i] = 80 + (i % 3) * 5;
    this.saude[i] = 100;
    this.calor[i] = 80;
    this.seguranca[i] = 70;
    this.companhia[i] = 70;
    this.reproducao[i] = 80;
    this.status[i] = 50;
    this.sentido[i] = 70;
    this.curiosidade[i] = 70;
    this.felicidade[i] = 0.6;
    this.medo[i] = this.raiva[i] = this.tristeza[i] = 0;
    this.carregando[i] = 0;
    this.ferramenta[i] = this.lamina[i] = this.provouEm[i] = 0;
    this.carga[i] = this.cargaQtd[i] = this.tarefa[i] = this.material[i] = 0;
    this.fonte[i] = -1;
    this.veiculo[i] = this.tecido[i] = 0;
    this.crencaId.fill(-1, i * MAX_CRENCAS, (i + 1) * MAX_CRENCAS);
    this.crencaForca.fill(0, i * MAX_CRENCAS, (i + 1) * MAX_CRENCAS);
    this.conhece.fill(0, i * N_CONHECIMENTOS, (i + 1) * N_CONHECIMENTOS);
    this.conheceBits.fill(0, i * PALAVRAS, (i + 1) * PALAVRAS);
    this.pesoAcao.fill(0, i * N_ACOES, (i + 1) * N_ACOES);
    this.habito.fill(0, i * N_ACOES, (i + 1) * N_ACOES);
    this.dissidencia[i] = 0;
    this.entendimento.fill(0, i * N_CONHECIMENTOS, (i + 1) * N_CONHECIMENTOS);
    this.segue[i] = this.recusa[i] = this.oficio[i] = this.mestre[i] = this.contas[i] = 0;
    this.vontade[i] = this.vendas[i] = this.deve[i] = this.deveA[i] = this.deveAte[i] = 0;
    this.pratica.fill(0, i * N_FEITOS, (i + 1) * N_FEITOS);
    this.posses.fill(0, i * N_FEITOS, (i + 1) * N_FEITOS);
    this.estoque.fill(0, i * N_PRONTOS, (i + 1) * N_PRONTOS);
    this.relUid.fill(0, i * MAX_RELACOES, (i + 1) * MAX_RELACOES);
    this.acao[i] = Acao.Descansar;
    this.fase[i] = Fase.Livre;
    this.timer[i] = 0;
    this.alvoRecurso[i] = -1;
    this.alvoPessoa[i] = -1;
    this.alvoUid[i] = 0;
    this.modo[i] = 0;
    this.raio[i] = 1.5;
    this.proximaDecisao[i] = i % 20;
    this.nomes[i] = dados.nome;
    this.aparencias[i] = dados.aparencia;
    this.memorias[i] = [];
    this.filhos[i] = [];
    this.causaMorte[i] = '';
    this.historico[i] = [];
    this.vivos++;
    return i;
  }

  matar(i: number, causa: string): void {
    if (!this.vivo[i]) return;
    this.vivo[i] = 0;
    this.#mapaUid.delete(this.uid[i]);
    this.causaMorte[i] = causa;
    this.vivos--;
  }

  /** A pessoa passa a viver em resumo (ver multidao/): deixa o lugar dela livre, mas não morre. */
  sair(i: number): void {
    if (!this.vivo[i]) return;
    this.vivo[i] = 0;
    this.#mapaUid.delete(this.uid[i]);
    this.vivos--;
    // As listas agora são da ficha dela.
    this.memorias[i] = [];
    this.filhos[i] = [];
    this.historico[i] = [];
  }

  /** Índice atual de uma pessoa pelo uid (ou -1 se morreu). */
  indiceDoUid(uid: number): number {
    return this.#mapaUid.get(uid) ?? -1;
  }
  readonly #mapaUid = new Map<number, number>();

  /** Refaz a busca por uid (depois de abrir um mundo salvo). */
  refazerMapa(): void {
    this.#mapaUid.clear();
    for (let i = 0; i < this.usados; i++) if (this.vivo[i]) this.#mapaUid.set(this.uid[i], i);
  }

  /** Valor de um traço. */
  traco(i: number, t: number): number {
    return this.tracos[i * N_TRACOS + t];
  }

  /** Sabe um conhecimento? */
  sabe(i: number, k: number): boolean {
    return this.conhece[i * N_CONHECIMENTOS + k] === 1;
  }

  aprender(i: number, k: number): void {
    this.conhece[i * N_CONHECIMENTOS + k] = 1;
    this.conheceBits[i * PALAVRAS + (k >> 5)] |= 1 << (k & 31);
  }

  // ---------- Crenças ----------

  /** Força de uma crença (0 se a pessoa não tem opinião). */
  crenca(i: number, id: number): number {
    const o = i * MAX_CRENCAS;
    for (let k = 0; k < MAX_CRENCAS; k++) if (this.crencaId[o + k] === id) return this.crencaForca[o + k];
    return 0;
  }

  /** Define a força de uma crença; se não houver vaga, substitui a opinião mais fraca. */
  definirCrenca(i: number, id: number, forca: number): void {
    const o = i * MAX_CRENCAS;
    const f = Math.max(-1, Math.min(1, forca));
    let vaga = -1;
    let maisFraca = -1;
    for (let k = 0; k < MAX_CRENCAS; k++) {
      const c = this.crencaId[o + k];
      if (c === id) {
        this.crencaForca[o + k] = f;
        return;
      }
      if (c < 0 && vaga < 0) vaga = k;
      if (
        c >= 0 &&
        (maisFraca < 0 || Math.abs(this.crencaForca[o + k]) < Math.abs(this.crencaForca[o + maisFraca]))
      )
        maisFraca = k;
    }
    const k = vaga >= 0 ? vaga : maisFraca;
    if (vaga < 0 && Math.abs(this.crencaForca[o + k]) > Math.abs(f)) return;
    this.crencaId[o + k] = id;
    this.crencaForca[o + k] = f;
  }

  // ---------- Relações ----------

  /** Vaga da relação de i com a pessoa `uid`, ou -1. */
  relacao(i: number, uid: number): number {
    const o = i * MAX_RELACOES;
    for (let k = 0; k < MAX_RELACOES; k++) if (this.relUid[o + k] === uid) return o + k;
    return -1;
  }

  /** Vaga da relação, criando se preciso (substitui a relação mais fraca). */
  relacaoOuCriar(i: number, uid: number): number {
    const r = this.relacao(i, uid);
    if (r >= 0) return r;
    const o = i * MAX_RELACOES;
    let alvo = -1;
    let menor = Infinity;
    for (let k = 0; k < MAX_RELACOES; k++) {
      const v = o + k;
      if (this.relUid[v] === 0) {
        alvo = v;
        break;
      }
      // Família nunca é esquecida.
      const u = this.relUid[v];
      if (u === this.mae[i] || u === this.pai[i] || u === this.parceiro[i]) continue;
      const peso = Math.abs(this.relAfeto[v]) + this.relRespeito[v] * 0.5 + this.relMedo[v] * 0.5;
      if (peso < menor) {
        menor = peso;
        alvo = v;
      }
    }
    if (alvo < 0) alvo = o;
    this.relUid[alvo] = uid;
    this.relAfeto[alvo] = 0;
    this.relConfianca[alvo] = 0;
    this.relRespeito[alvo] = 0.2;
    this.relMedo[alvo] = 0;
    return alvo;
  }

  /** Ajusta a relação de i com `uid` (cria se não existir). */
  ajustarRelacao(i: number, uid: number, afeto: number, confianca = 0, respeito = 0, medo = 0): void {
    if (uid === 0 || uid === this.uid[i]) return;
    const r = this.relacaoOuCriar(i, uid);
    this.relAfeto[r] = Math.max(-1, Math.min(1, this.relAfeto[r] + afeto));
    this.relConfianca[r] = Math.max(-1, Math.min(1, this.relConfianca[r] + confianca));
    this.relRespeito[r] = Math.max(0, Math.min(1, this.relRespeito[r] + respeito));
    this.relMedo[r] = Math.max(0, Math.min(1, this.relMedo[r] + medo));
  }

  /** Afeto de i por `uid` (0 se não conhece). */
  afeto(i: number, uid: number): number {
    const r = this.relacao(i, uid);
    return r < 0 ? 0 : this.relAfeto[r];
  }

  // ---------- Memória ----------

  lembrar(i: number, m: Memoria): void {
    const lista = this.memorias[i];
    lista.push(m);
    if (lista.length > MAX_MEMORIAS) {
      // Esquece a mais fraca.
      let k = 0;
      for (let j = 1; j < lista.length; j++) if (lista[j].forca < lista[k].forca) k = j;
      lista.splice(k, 1);
    }
  }

  /** Registra no histórico de vida da pessoa (máximo 40 linhas). */
  registrar(i: number, texto: string): void {
    const h = this.historico[i];
    h.push(texto);
    if (h.length > 40) h.shift();
  }

  ehFamilia(i: number, uid: number): boolean {
    if (uid === 0) return false;
    if (uid === this.mae[i] || uid === this.pai[i] || uid === this.parceiro[i]) return true;
    return this.filhos[i].includes(uid);
  }
}
