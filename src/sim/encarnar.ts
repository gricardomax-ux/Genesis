/** Deus dentro de um corpo: o jogador anda e age no lugar da pessoa, que continua com fome, sede e sono. */
import type { AcaoPossivel, CorpoVisto, MorteNoCorpo } from '../shared/encarnar';
import { SEGUNDOS_POR_DIA } from '../shared/calendario';
import { Bioma } from '../shared/tipos';
import { C } from './cultura/crencas';
import { camaPerto, capacidade, distPorta, sentarNoFogo } from './ia/acoes/sobrevivencia';
import {
  comecarComPessoa,
  comecarOficio,
  cresceAte,
  desfecho,
  fazerTarefa,
  gravidaPara,
  oficios,
  pessoaPerto,
  segurar,
} from './encarnar-feitos';
import { ACOES } from './ia/acoes';
import { naJangada, voltarParaMargem } from './ia/jangada';
import { alvoValido, fazerAqui, irPara, terminar } from './ia/util';
import { dist, dx, leste } from './mundo/geo';
import { TipoConstrucao } from './mundo/construcoes';
import { Acao, Fase, N_ACOES, Visual } from './pessoas/pessoas';
import type { Simulacao } from './simulacao';

export interface Encarnado {
  uid: number;
  /** Para onde o jogador empurra (leste e sul, de 0 a 1 no total). */
  x: number;
  z: number;
  correr: boolean;
  /** Ação que o jogador mandou fazer, ou -1. */
  acao: number;
  desde: number;
  /** O que o jogador pediu (id da ação) e um número de antes, para contar no que deu. */
  pedido: string;
  antes: number;
  /** Trabalho que só existe para quem está encarnado, ou vazio. */
  tarefa: string;
  /** Pessoa que o jogador tocou (uid), ou 0. */
  alvo: number;
  /** Com quem conversa com as próprias palavras (uid), ou 0. */
  conversa: number;
  /** Deixa a pessoa viver sozinha por um tempo (uma criança crescendo). */
  vivendo: boolean;
  /** Material escolhido no menu de tentar algo novo, ou -1. */
  testando: number;
  aviso: string;
}

const POSSE = 'um deus pode entrar no corpo da gente';
/** Correndo, a pessoa vai a tantas vezes o passo normal... */
const CORRIDA = 2.3;
/** ...e gasta isto a mais, por dia de corrida. */
const CANSACO = 260;
const SEDE = 150;
/** Distância mínima entre duas pessoas, vistas de perto (m). */
const ESPACO = 0.7;
/** O que pode acontecer com quem está parado: responder a uma conversa, aprender e se defender. */
const PASSIVAS = new Set<number>([Acao.Conversar, Acao.Aprender, Acao.Brigar]);
/** Desvios tentados quando há algo na frente: a pessoa escorrega pelo obstáculo. */
const DESVIOS = [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2];

/** O ponto (l para o lado, f para a porta) fica dentro de uma parede? Conta a largura do corpo. */
function naParede(tipo: TipoConstrucao, l: number, f: number): boolean {
  const vao = f > 0 && Math.abs(l) < 0.55;
  const d = Math.hypot(l, f);
  switch (tipo) {
    case TipoConstrucao.Celeiro:
      return d < 1.65;
    case TipoConstrucao.Forno:
      return d < 0.95;
    case TipoConstrucao.Cabana:
      return d > 1.85 && d < 2.5 && !vao;
    case TipoConstrucao.Casa: {
      const [x, z] = [Math.abs(l), Math.abs(f)];
      return x < 3.6 && z < 2.45 && !(x < 2.95 && z < 1.8) && !vao;
    }
    default:
      return false;
  }
}

export function encarnar(s: Simulacao, uid: number): boolean {
  if (s.encarnado) soltar(s);
  const i = s.pessoas.indiceDoUid(uid);
  if (i < 0) return false;
  s.encarnado = {
    uid,
    x: 0,
    z: 0,
    correr: false,
    acao: -1,
    desde: s.tempo,
    pedido: '',
    antes: 0,
    tarefa: '',
    alvo: 0,
    conversa: 0,
    vivendo: false,
    testando: -1,
    aviso: '',
  };
  // Quem dormia continua dormindo até o jogador se mexer.
  if (s.pessoas.acao[i] === Acao.Dormir && s.pessoas.fase[i] === Fase.Fazendo) s.encarnado.acao = Acao.Dormir;
  else terminar(s, i);
  return true;
}

/** O deus sai: a pessoa volta à própria vida, certa de que foi possuída. */
export function soltar(s: Simulacao): void {
  const e = s.encarnado;
  s.encarnado = null;
  const p = s.pessoas;
  const i = e ? p.indiceDoUid(e.uid) : -1;
  if (!e || i < 0) return;
  if (e.acao !== Acao.Dormir || p.fase[i] !== Fase.Fazendo) terminar(s, i);
  p.proximaDecisao[i] = s.tick;
  const dias = (s.tempo - e.desde) / SEGUNDOS_POR_DIA;
  // Um instante não marca ninguém, e um bebê não entende o que houve.
  if (dias < 0.03 || p.idade[i] < 4) return;
  const forca = Math.min(0.95, 0.6 + dias * 0.15);
  const id = s.crencas.criar(POSSE);
  if (!s.ideias.has(id)) {
    const acoes = new Float32Array(N_ACOES);
    acoes[Acao.Ritual] = 0.25;
    const base: [number, number][] = [
      [C.Deus, 0.6],
      [C.Espiritos, 0.4],
    ];
    s.ideias.set(id, {
      crenca: id,
      texto: POSSE,
      acoes,
      base,
      conhecimentos: [],
      contagio: 1.1,
      crentes: new Set(),
    });
    s.crencas.lista[id].combina = base.map(([c]) => c);
  }
  p.definirCrenca(i, id, forca);
  s.ideias.get(id)!.crentes.add(e.uid);
  p.definirCrenca(i, C.Deus, Math.max(p.crenca(i, C.Deus), forca));
  p.definirCrenca(i, C.Espiritos, p.crenca(i, C.Espiritos) + 0.3);
  p.sentido[i] = Math.min(100, p.sentido[i] + 40);
  p.lembrar(i, {
    tipo: 'deus',
    texto: 'Um deus entrou no meu corpo e andou com as minhas pernas.',
    forca: 0.95,
    tempo: s.tempo,
  });
  const n = Math.round(dias);
  const quanto = n < 1 ? 'por algumas horas' : n === 1 ? 'por um dia' : `por ${n} dias`;
  p.registrar(i, `${s.dataCurta()}: sentiu um deus dentro do corpo ${quanto}.`);
  s.pensamentosDeus.set(e.uid, {
    texto: 'Meu corpo se mexia sozinho... Um deus esteve dentro de mim.',
    ate: s.tempo + 240,
  });
  s.evento('deus', `${p.nomes[i]} conta que um deus viveu no seu corpo ${quanto}.`, [e.uid]);
}

/** A pessoa encarnada morreu: guarda o que a tela precisa para o jogador escolher o que fazer. */
export function morrerEncarnado(s: Simulacao, i: number, causa: string): void {
  const p = s.pessoas;
  const filhos: MorteNoCorpo['filhos'] = [];
  for (const u of p.filhos[i]) {
    const j = p.indiceDoUid(u);
    if (j >= 0) filhos.push({ uid: u, nome: p.nomes[j], sexo: p.sexo[j], idade: Math.floor(p.idade[j]) });
  }
  filhos.sort((a, b) => b.idade - a.idade);
  s.morteNoCorpo = {
    nome: p.nomes[i],
    sexo: p.sexo[i],
    idade: Math.floor(p.idade[i]),
    causa,
    filhos,
    povo: p.bando[i],
    podeNascer: gravidaPara(s) >= 0,
  };
  s.encarnado = null;
}

const empurrado = (e: Encarnado) => Math.hypot(e.x, e.z) > 0.05;

/** A pessoa encarnada decide sozinha agora? Vale para quem cresce e para o bebê deixado quieto. */
export function vivePorSi(s: Simulacao, i: number): boolean {
  const e = s.encarnado!;
  if (e.vivendo || s.pessoas.idade[i] < 1) return true;
  return s.pessoas.idade[i] < 3 && !empurrado(e) && e.acao < 0;
}

/** Esquece o que o jogador tinha mandado. */
function largarPedido(e: Encarnado): void {
  e.acao = -1;
  e.pedido = e.tarefa = '';
  e.conversa = 0;
}

/** O tempo de crescer acabou: o jogador volta a mandar. */
export function pararDeCrescer(s: Simulacao): void {
  const e = s.encarnado;
  const i = e ? s.pessoas.indiceDoUid(e.uid) : -1;
  if (!e || i < 0 || !e.vivendo) return;
  e.vivendo = false;
  e.x = e.z = 0;
  largarPedido(e);
  if (s.pessoas.acao[i] === Acao.Dormir && s.pessoas.fase[i] === Fase.Fazendo) e.acao = Acao.Dormir;
  else terminar(s, i);
}

/** O jogador nasce: o bebê de `mae` (uid), ou o que estiver mais perto de vir ao mundo. Devolve o uid ou 0. */
export function renascer(s: Simulacao, mae = 0, povo = -1): number {
  const m = gravidaPara(s, mae, povo);
  const b = m >= 0 ? s.nascer(m) : -1;
  return b >= 0 && encarnar(s, s.pessoas.uid[b]) ? s.pessoas.uid[b] : 0;
}

/** Um tick de vida da pessoa encarnada, no lugar das decisões dela. */
export function conduzir(s: Simulacao, i: number, dt: number): void {
  const p = s.pessoas;
  const e = s.encarnado!;
  afastarCorpos(s, i, dt);
  // No meio da água só há um caminho: de volta à margem.
  if (empurrado(e) && naJangada(s, i)) voltarParaMargem(s, i);
  else if (empurrado(e)) {
    if (p.acao[i] === Acao.Dormir && p.fase[i] === Fase.Fazendo) sairDaCama(s, i);
    largarPedido(e);
    andar(s, i, dt);
    return;
  }
  if (
    p.fase[i] !== Fase.Livre &&
    p.acao[i] !== e.acao &&
    !(p.fase[i] === Fase.Fazendo && PASSIVAS.has(p.acao[i]))
  )
    terminar(s, i);
  if (p.fase[i] === Fase.Livre) {
    largarPedido(e);
    p.visual[i] = Visual.Parado;
    return;
  }
  const minha = p.acao[i] === e.acao;
  // Quem está com o jogador espera por ele.
  if (minha && e.pedido.startsWith('p:') && e.pedido !== 'p:brigar') {
    const j = alvoValido(s, i);
    if (!segurar(s, i, j)) {
      if (j >= 0) e.aviso = `${p.nomes[j]} não pode agora.`;
      largarPedido(e);
      return terminar(s, i);
    }
  }
  if (p.fase[i] === Fase.Indo) s.mover(i, dt);
  else if (minha && e.tarefa) fazerTarefa(s, i, e, dt);
  else ACOES[p.acao[i]].fazer(s, i, dt);
  if (minha && s.encarnado === e && (p.fase[i] as Fase) === Fase.Livre && e.pedido) {
    if (!e.tarefa) e.aviso = desfecho(s, i, e) || e.aviso;
    largarPedido(e);
  }
}

/** De perto se vê bem: quem está em volta não fica dentro do corpo do outro. */
function afastarCorpos(s: Simulacao, eu: number, dt: number): void {
  const p = s.pessoas;
  const n = s.gradePessoas.consultar(p.x[eu], p.z[eu], 14, s.bufTemp);
  const soltos: number[] = [];
  for (let k = 0; k < n; k++) {
    const j = s.bufTemp[k];
    // Quem dorme tem o seu lugar, e criança pequena anda no colo.
    if (p.vivo[j] && p.idade[j] >= 4 && p.visual[j] !== Visual.Dormindo) soltos.push(j);
  }
  for (const [k, a] of soltos.entries())
    for (const b of soltos.slice(k + 1)) {
      let ex = dx(p.x[a], p.z[a], p.x[b], p.z[b]);
      let ez = p.z[b] - p.z[a];
      let d = Math.hypot(ex, ez);
      if (d >= ESPACO) continue;
      if (d < 0.01) [ex, ez, d] = [Math.sin(b * 2.4), Math.cos(b * 2.4), 1];
      const passo = Math.min(ESPACO - (d === 1 ? 0 : d), 1.2 * dt);
      for (const [j, lado] of [
        [a, -1],
        [b, 1],
      ]) {
        if (j === eu) continue;
        const nx = p.x[j] + (ex / d) * lado * passo * leste(p.z[j]);
        const nz = p.z[j] + (ez / d) * lado * passo;
        if (s.nav.passavel(nx, nz)) [p.x[j], p.z[j]] = [nx, nz];
      }
    }
}

function sairDaCama(s: Simulacao, i: number): void {
  const c = s.construcoes;
  const cama = s.cama[i];
  s.cama[i] = -1;
  if (cama < 0 || !c.ativo[cama >> 3]) return;
  const k = cama >> 3;
  s.pessoas.x[i] = c.x[k] + Math.sin(c.rot[k]) * 3.8 * leste(c.z[k]);
  s.pessoas.z[i] = c.z[k] + Math.cos(c.rot[k]) * 3.8;
}

function andar(s: Simulacao, i: number, dt: number): void {
  const p = s.pessoas;
  const e = s.encarnado!;
  p.acao[i] = Acao.Explorar;
  p.fase[i] = Fase.Livre;
  const [x, z] = [p.x[i], p.z[i]];
  const forca = Math.min(1, Math.hypot(e.x, e.z));
  const correndo = e.correr && p.energia[i] > 8 && p.saude[i] > 25;
  const chao = s.nav.fatorVelocidade(x, z) || 0.5;
  const v = s.velocidadeBase(i) * (correndo ? CORRIDA : Math.max(0.35, forca)) * chao;
  const rumo = Math.atan2(e.x, e.z);
  const preso = !s.nav.passavel(x, z);
  let andou = false;
  for (const a of DESVIOS) {
    // De lado, só anda a parte do passo que vai para onde se empurra.
    const d = v * dt * Math.cos(a);
    const [nx, nz] = [x + Math.sin(rumo + a) * d * leste(z), z + Math.cos(rumo + a) * d];
    if ((!preso && !s.nav.passavel(nx, nz)) || esbarra(s, x, z, nx, nz)) continue;
    p.x[i] = nx;
    p.z[i] = nz;
    andou = true;
    break;
  }
  const falta = Math.atan2(Math.sin(rumo - p.rumo[i]), Math.cos(rumo - p.rumo[i]));
  p.rumo[i] += Math.max(-10 * dt, Math.min(10 * dt, falta));
  p.visual[i] = !andou ? Visual.Parado : correndo ? Visual.Correndo : Visual.Andando;
  if (!andou) return;
  if (s.nav.fatorVelocidade(x, z) === 1) s.trilhas.pisar(x, z, dt);
  if (correndo) {
    p.energia[i] = Math.max(0, p.energia[i] - (CANSACO * dt) / SEGUNDOS_POR_DIA);
    p.agua[i] = Math.max(0, p.agua[i] - (SEDE * dt) / SEGUNDOS_POR_DIA);
  }
}

/** Ir de (x, z) para (nx, nz) atravessa um tronco ou uma parede? Quem já está dentro pode sair. */
function esbarra(s: Simulacao, x: number, z: number, nx: number, nz: number): boolean {
  const t = s.arvorePerto(nx, nz, 0.55);
  if (t && dist(t[0], t[1], nx, nz) < dist(t[0], t[1], x, z)) return true;
  const c = s.construcoes;
  let bate = false;
  c.perto(nx, nz, 4.5, (k) => {
    const tipo = c.tipo[k] as TipoConstrucao;
    // No referencial da construção: `f` para a porta, `l` para o lado.
    const [sen, cos] = [Math.sin(c.rot[k]), Math.cos(c.rot[k])];
    const local = (px: number, pz: number): [number, number] => {
      const ex = dx(c.x[k], c.z[k], px, pz);
      const ez = pz - c.z[k];
      return [ex * cos - ez * sen, ex * sen + ez * cos];
    };
    if (naParede(tipo, ...local(nx, nz)) && !naParede(tipo, ...local(x, z))) bate = true;
  });
  return bate;
}

/** O que há em volta da pessoa para usar. */
function arredores(s: Simulacao, i: number) {
  const p = s.pessoas;
  const [x, z] = [p.x[i], p.z[i]];
  const r = s.recursos;
  const beira = s.beiraDaAgua(x, z);
  const pilha = s.pilhaDoGrupo(p.bando[i], false);
  const c = s.construcoes;
  const roca = s.rocaParaColher(p.bando[i], x, z);
  return {
    beira: beira && dist(beira[0], beira[1], x, z) < 4.5 ? beira : null,
    fruta: r.grade.maisProximo(x, z, 4.5, (k) => r.frutos[k] >= 1),
    pilha: pilha >= 0 && dist(c.x[pilha], c.z[pilha], x, z) < 6 ? pilha : -1,
    roca: roca >= 0 && dist(c.x[roca], c.z[roca], x, z) < 7 ? roca : -1,
    fogo: s.fogoAcesoPerto(x, z, 7),
    cama: camaPerto(s, i, 9),
  };
}

/** Ações ao alcance da mão agora, da mais urgente para a menos. */
export function acoesPossiveis(s: Simulacao): AcaoPossivel[] {
  const i = s.encarnado ? s.pessoas.indiceDoUid(s.encarnado.uid) : -1;
  if (i < 0) return [];
  const p = s.pessoas;
  // A hora e a estação são as do lugar da pessoa.
  s.situar(p.x[i], p.z[i]);
  const noite = s.ehNoite;
  s.situarEmCasa();
  const v = arredores(s, i);
  const out: (AcaoPossivel & { nota: number })[] = [];
  const por = (id: string, texto: string, nota: number) => out.push({ id, texto, nota });
  const ate = cresceAte(p.idade[i]);
  if (p.idade[i] < 3) return [{ id: 'crescer', texto: `Crescer até os ${ate} anos` }];
  if (v.beira && p.agua[i] < 97) por('beber', 'Beber', 130 - p.agua[i]);
  if (p.comida[i] < 95) {
    if (p.carregando[i] > 0) por('comer', 'Comer', 125 - p.comida[i]);
    else if (v.pilha >= 0 && s.construcoes.valor[v.pilha] > 1)
      por('comer', 'Comer da pilha', 125 - p.comida[i]);
    else if (v.fruta >= 0) por('comer', 'Comer fruta', 125 - p.comida[i]);
  }
  if (p.idade[i] >= ACOES[Acao.Coletar].idadeMin && p.carregando[i] < capacidade(s, i)) {
    if (v.roca >= 0) por('colher', 'Colher a roça', 60);
    else if (v.fruta >= 0) por('colher', 'Colher', 55);
  }
  if (v.pilha >= 0 && p.carregando[i] > 10 && p.idade[i] >= ACOES[Acao.GuardarComida].idadeMin)
    por('guardar', 'Guardar comida', 65);
  if (v.fogo >= 0) por('fogo', 'Sentar no fogo', 100 - p.calor[i]);
  const mato = s.nav.bioma(p.x[i], p.z[i]);
  if (v.fruta < 0 && p.comida[i] < 85 && (mato === Bioma.Campo || mato === Bioma.Floresta))
    por('raizes', 'Cavar raízes', 70 - p.comida[i]);
  if (noite || p.energia[i] < 60)
    por('dormir', v.cama >= 0 ? 'Entrar e dormir' : 'Dormir aqui', (noite ? 75 : 50) - p.energia[i] * 0.4);
  out.push(...oficios(s, i, noite, !!v.beira));
  const lista = (menu?: AcaoPossivel['menu']) =>
    out
      .filter((a) => a.menu === menu)
      .sort((a, b) => b.nota - a.nota)
      .map(({ id, texto }) => (menu ? { id, texto, menu } : { id, texto }));
  return [
    ...lista().slice(0, 4),
    ...(ate ? [{ id: 'crescer', texto: `Crescer até os ${ate} anos` }] : []),
    ...lista('juntar'),
    ...lista('construir'),
    ...lista('inventar'),
  ];
}

/** Anos que faltam para a idade que o botão de crescer promete, começando a passar. 0 se não dá. */
export function crescer(s: Simulacao): number {
  const e = s.encarnado;
  const i = e ? s.pessoas.indiceDoUid(e.uid) : -1;
  const ate = i >= 0 ? cresceAte(s.pessoas.idade[i]) : 0;
  if (!e || !ate) return 0;
  largarPedido(e);
  e.x = e.z = 0;
  e.vivendo = true;
  return ate - s.pessoas.idade[i] + 0.01;
}

/** O jogador tocou numa ação. */
export function agir(s: Simulacao, id: string): void {
  const e = s.encarnado;
  const p = s.pessoas;
  const i = e ? p.indiceDoUid(e.uid) : -1;
  if (!e || i < 0) return;
  if (p.acao[i] === Acao.Dormir && p.fase[i] === Fase.Fazendo) sairDaCama(s, i);
  terminar(s, i);
  largarPedido(e);
  if (id === 'parar') return;
  if (!/^(testar|inventar):/.test(id)) e.testando = -1;
  if (id.startsWith('p:')) {
    if (!pessoaPerto(s, i, e)?.acoes.some((a) => a.id === id)) return;
    comecarComPessoa(s, i, e, id);
    e.pedido = id;
    return;
  }
  if (!acoesPossiveis(s).some((a) => a.id === id)) return;
  if (comecarOficio(s, i, e, id)) {
    if (e.acao >= 0) e.pedido = id;
    return;
  }
  const v = arredores(s, i);
  const c = s.construcoes;
  const comecar = (a: Acao, recurso = -1) => {
    p.acao[i] = e.acao = a;
    p.alvoRecurso[i] = recurso;
    p.alvoPessoa[i] = -1;
    p.alvoUid[i] = 0;
  };
  /** Vai até a beira da coisa, pelo lado em que a pessoa já está. */
  const chegarA = (x: number, z: number, folga: number) => {
    const d = dist(x, z, p.x[i], p.z[i]);
    const f = d > folga ? folga / d : 1;
    irPara(s, i, x + dx(x, z, p.x[i], p.z[i]) * f * leste(z), z + (p.z[i] - z) * f, 0.6);
    p.rumo[i] = Math.atan2(dx(p.x[i], p.z[i], x, z), z - p.z[i]);
  };
  switch (id) {
    case 'beber':
      comecar(Acao.Beber);
      irPara(s, i, v.beira![0], v.beira![1], 0.5);
      break;
    case 'comer':
      if (p.carregando[i] > 0) {
        comecar(Acao.Comer);
        fazerAqui(s, i, 1.5);
      } else if (v.pilha >= 0 && c.valor[v.pilha] > 1) {
        comecar(Acao.Comer, -10 - v.pilha);
        chegarA(c.x[v.pilha], c.z[v.pilha], 1.6);
      } else {
        comecar(Acao.Comer, v.fruta);
        chegarA(s.recursos.x[v.fruta], s.recursos.z[v.fruta], 1.6);
      }
      break;
    case 'colher':
      if (v.roca >= 0) {
        comecar(Acao.Coletar, -10 - v.roca);
        chegarA(c.x[v.roca], c.z[v.roca], 2);
      } else {
        comecar(Acao.Coletar, v.fruta);
        chegarA(s.recursos.x[v.fruta], s.recursos.z[v.fruta], 1.6);
      }
      break;
    case 'guardar':
      comecar(Acao.GuardarComida);
      chegarA(c.x[v.pilha], c.z[v.pilha], 1.6);
      break;
    case 'raizes':
      comecar(Acao.Forragear);
      fazerAqui(s, i, 12);
      break;
    case 'fogo':
      comecar(Acao.Descansar, v.fogo);
      sentarNoFogo(s, i, v.fogo);
      break;
    case 'dormir': {
      comecar(Acao.Dormir);
      s.cama[i] = v.cama;
      if (v.cama < 0) {
        fazerAqui(s, i, 0);
        break;
      }
      const k = v.cama >> 3;
      const porta = distPorta(c.tipo[k]);
      const [px, pz] = [
        c.x[k] + Math.sin(c.rot[k]) * porta * leste(c.z[k]),
        c.z[k] + Math.cos(c.rot[k]) * porta,
      ];
      irPara(s, i, px, pz, 1.2);
    }
  }
}

/** A pessoa encarnada está dormindo agora? (O tempo passa mais depressa.) */
export function dormindoEncarnado(s: Simulacao): boolean {
  const i = s.encarnado ? s.pessoas.indiceDoUid(s.encarnado.uid) : -1;
  return i >= 0 && s.pessoas.acao[i] === Acao.Dormir && s.pessoas.fase[i] === Fase.Fazendo;
}

/** O que a tela mostra de quem está encarnado. */
export function corpoVisto(s: Simulacao): CorpoVisto | null {
  const p = s.pessoas;
  const i = s.encarnado ? p.indiceDoUid(s.encarnado.uid) : -1;
  if (i < 0) return null;
  const e = s.encarnado!;
  const livre = p.fase[i] === Fase.Livre || vivePorSi(s, i);
  const aviso = e.aviso;
  e.aviso = '';
  return {
    uid: p.uid[i],
    indice: i,
    nome: p.nomes[i],
    idade: Math.floor(p.idade[i]),
    povo: s.grupos[p.bando[i]]?.nome ?? '',
    necessidades: [p.saude[i], p.comida[i], p.agua[i], p.energia[i], p.calor[i]].map(Math.round),
    carregando: Math.round(p.carregando[i]),
    fazendo: livre
      ? ''
      : e.tarefa.startsWith('inventar')
        ? 'Tentando'
        : ACOES[p.acao[i]].nome[p.fase[i] === Fase.Indo ? 0 : 1],
    dormindo: dormindoEncarnado(s),
    acoes: livre ? acoesPossiveis(s) : [],
    perto: livre ? pessoaPerto(s, i, e) : null,
    conversa: e.conversa,
    aviso,
  };
}
