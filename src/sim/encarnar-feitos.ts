/**
 * O que a pessoa encarnada faz com as mãos (ofícios, obras, inventos) e com os outros. Sem poderes:
 * valem as mesmas regras e sortes de todo mundo, e o que não se sabe só vem tentando.
 */
import type { AcaoPossivel, PessoaPerto, RespostaConversa } from '../shared/encarnar';
import { LUGARES } from '../shared/lugares';
import { M, MATERIAIS, quantos } from '../shared/materiais';
import { Bioma } from '../shared/tipos';
import { C } from './cultura/crencas';
import { CONHECIMENTOS, K, N_CONHECIMENTOS } from './cultura/conhecimentos';
import { entender, podeAprender, podeTentar } from './cultura/descobertas';
import {
  codigoDaProva,
  emSi,
  Jeito,
  type Meios,
  nomeDaProva,
  possiveis,
  provaDoCodigo,
} from './cultura/experimentos';
import type { Encarnado } from './encarnar';
import { ACOES } from './ia/acoes';
import { IMPOSSIVEL } from './ia/acoes/tipos';
import { corpoParaEnterrar } from './ia/acoes/cultura';
import { motivosDeUniao } from './ia/acoes/grupo';
import { verNoQueDeu } from './ia/acoes/inventar';
import { terminouObra } from './ia/acoes/trabalho';
import { irAJangada, jangadaLivre } from './ia/jangada';
import { chegarNaFonte, colher, materialNoLugar, olharParaObra, Tarefa } from './ia/oficio';
import { alvoValido, envolver, fazerAqui, irAoAnimal, irAPessoa, terminar } from './ia/util';
import { CAIS, vagaNoCais } from './mundo/sitios';
import { ehBarco, RAIO_CONSTRUCAO, TipoConstrucao } from './mundo/construcoes';
import { dist, leste, rumoAte } from './mundo/geo';
import {
  abrirObra,
  daParaTrabalhar,
  deposito,
  ehObra,
  entregar,
  faltas,
  guardarCarga,
  ondeEntra,
  trabalhar,
  umaObra,
} from './obras';
import { Acao, Fase, Visual } from './pessoas/pessoas';
import { T } from './pessoas/tracos';
import type { Simulacao } from './simulacao';
import { nomeCom, relacaoGrupos, trocarDeGrupo } from './social/grupos';
import { emGuerra } from './social/guerras';

/** Uma pessoa desta distância para dentro está ao alcance (m); tocando nela, vale ir até mais longe. */
const AO_LADO = 3.5;
const A_VISTA = 16;
/** Distância em que dá para ver e perseguir um bicho. */
const VE_BICHO = 70;
const ADULTO = 18;
/** Quanto cada tentativa ensina a uma mente média. */
const PRATICA = 0.2;
/** Quem está com o jogador presta mais atenção no que testa. */
const ATENCAO = 1.5;
const JANGADA_PERTO = 14;

/** Gestos que não testam material nenhum. O jogador vê o gesto, não o invento. */
const PRATICAS: { texto: string; ks: K[]; onde?: 'mato' }[] = [
  { texto: 'Esfregar gravetos secos', ks: [K.Fogo], onde: 'mato' },
  { texto: 'Cavar um buraco e cobrir', ks: [K.Armadilha] },
  { texto: 'Empilhar galhos', ks: [K.Abrigo, K.Cabana], onde: 'mato' },
  { texto: 'Enterrar sementes', ks: [K.Agricultura], onde: 'mato' },
  { texto: 'Bater um ritmo', ks: [K.Musica] },
  { texto: 'Cavar bem fundo', ks: [K.Poco] },
  { texto: 'Riscar a terra com um galho torto', ks: [K.Arado], onde: 'mato' },
  { texto: 'Molhar as plantas', ks: [K.Rega], onde: 'mato' },
];
/** Quantos jeitos de testar um material cabem no menu. */
const MAX_JEITOS = 14;

const OBRAS: [TipoConstrucao, K, string][] = [
  [TipoConstrucao.Abrigo, K.Abrigo, 'Abrigo de galhos'],
  [TipoConstrucao.Cabana, K.Cabana, 'Cabana'],
  [TipoConstrucao.Casa, K.Casa, 'Casa de barro'],
  [TipoConstrucao.Celeiro, K.Celeiro, 'Celeiro'],
  [TipoConstrucao.Forno, K.Forno, 'Forno de barro'],
  [TipoConstrucao.Jangada, K.Jangada, 'Jangada'],
  [TipoConstrucao.Canoa, K.Canoa, 'Canoa'],
  [TipoConstrucao.Poco, K.Poco, 'Poço'],
  [TipoConstrucao.Tear, K.Tear, 'Tear'],
  [TipoConstrucao.Moenda, K.Moer, 'Pedra de moer'],
  [TipoConstrucao.Carrinho, K.Roda, 'Carrinho'],
  [TipoConstrucao.Arado, K.Arado, 'Arado'],
  ...LUGARES.map((l): [TipoConstrucao, K, string] => [
    l.tipo,
    l.k,
    l.nome.charAt(0).toUpperCase() + l.nome.slice(1),
  ]),
];

/** Trabalhos do jogo que o corpo assumido também faz, quando há com que e onde. */
const OFICIOS: [Acao, string, number][] = [
  [Acao.Trabalhar, 'Trabalhar', 48],
  [Acao.Vestir, 'Vestir roupa de pano', 50],
  [Acao.Fundir, 'Trabalhar no forno', 47],
  [Acao.Tecer, 'Tecer', 46],
  [Acao.Moer, 'Moer grão', 45],
  [Acao.Ordenhar, 'Tirar leite', 45],
  [Acao.Regar, 'Regar a roça', 43],
  [Acao.Fiar, 'Fiar', 41],
];

const ERGUIDAS = new Set<number>(OBRAS.map(([t]) => t).concat(TipoConstrucao.Cerca, TipoConstrucao.Totem));

const nomeK = (k: number) => CONHECIMENTOS[k].nome.toLowerCase();
const numero = (id: string) => Number(id.slice(id.lastIndexOf(':') + 1));

/** O invento em que aquele gesto pode dar agora, ou -1. */
function inventoDe(s: Simulacao, i: number, pratica: number): number {
  return PRATICAS[pratica]?.ks.find((k) => !s.pessoas.sabe(i, k) && podeAprender(s, i, k)) ?? -1;
}

function bichoPerto(s: Simulacao, i: number, raio = VE_BICHO): number {
  return s.animais.maisProximo(s.pessoas.x[i], s.pessoas.z[i], raio);
}

function corpoPerto(s: Simulacao, i: number): boolean {
  const k = corpoParaEnterrar(s, i);
  return k >= 0 && dist(s.construcoes.x[k], s.construcoes.z[k], s.pessoas.x[i], s.pessoas.z[i]) < 12;
}

function fogueiraAoLado(s: Simulacao, i: number): number {
  return s.construcoes.maisProxima(TipoConstrucao.Fogueira, s.pessoas.x[i], s.pessoas.z[i], 6);
}

/** A obra do povo ao alcance das mãos, ou -1. */
function obraAoLado(s: Simulacao, i: number): number {
  const p = s.pessoas;
  const c = s.construcoes;
  let melhor = -1;
  let menor = 3;
  c.doTipo(TipoConstrucao.Obra, p.x[i], p.z[i], 24, (k) => {
    if (c.grupo[k] !== p.bando[i]) return;
    const d = Math.abs(dist(c.x[k], c.z[k], p.x[i], p.z[i]) - c.raioDe(k));
    const dentro = c.aux[k] !== TipoConstrucao.Cerca && dist(c.x[k], c.z[k], p.x[i], p.z[i]) < c.raioDe(k);
    if ((dentro ? 0 : d) < menor) [melhor, menor] = [k, dentro ? 0 : d];
  });
  return melhor;
}

/** O que dá para pegar daqui, e o que fazer com o que já está nos braços. */
function comMateriais(
  s: Simulacao,
  i: number,
  beira: boolean,
  por: (id: string, texto: string, nota: number, menu?: AcaoPossivel['menu']) => void,
): void {
  const p = s.pessoas;
  const obra = obraAoLado(s, i);
  if (p.carga[i]) {
    const m = p.carga[i] - 1;
    if (obra >= 0 && ondeEntra(s, obra, m) >= 0) por('entregar', `Pôr ${MATERIAIS[m].varios} na obra`, 90);
    const g = s.grupos[p.bando[i]];
    if (g && dist(g.x, g.z, p.x[i], p.z[i]) < 45) por('largar', 'Guardar no monte', 64);
    else por('largar', 'Largar no chão', 20);
  }
  if (obra >= 0 && daParaTrabalhar(s, obra)) por('obra', 'Trabalhar na obra', 82);
  for (let m = 0; m < MATERIAIS.length; m++) {
    if (p.carga[i] && (p.carga[i] !== m + 1 || p.cargaQtd[i] >= MATERIAIS[m].leva)) continue;
    const a = materialNoLugar(s, i, m, beira);
    if (!a) continue;
    if (a.tarefa === Tarefa.Derrubar) por('juntar:0', 'Derrubar a árvore', 50);
    else por(`juntar:${m}`, maiuscula(MATERIAIS[m].varios), 0, 'juntar');
  }
}

const maiuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/** O monte de materiais do povo, se está a poucos passos; senão, -1. */
function monteAoLado(s: Simulacao, i: number): number {
  const p = s.pessoas;
  const d = deposito(s, p.bando[i]);
  return d >= 0 && dist(s.construcoes.x[d], s.construcoes.z[d], p.x[i], p.z[i]) < 9 ? d : -1;
}

/** O que há ao alcance para testar: nos braços, no monte ou no chão em volta. */
function aMao(s: Simulacao, i: number, beira: boolean): Meios {
  const p = s.pessoas;
  const c = s.construcoes;
  const monte = monteAoLado(s, i);
  const qtd = MATERIAIS.map((_, m) => {
    const levando = (p.carga[i] === m + 1 ? p.cargaQtd[i] : 0) + c.quantos(monte, m);
    if (levando >= 2) return levando;
    const a = materialNoLugar(s, i, m, beira);
    // Árvore em pé não é tronco na mão.
    if (!a || a.tarefa === Tarefa.Derrubar) return levando;
    return levando + (a.tarefa === Tarefa.Pegar ? c.quantos(a.k, m) : 2);
  });
  return { tem: (m) => qtd[m], fogo: calorPerto(s, i) > 0, agua: beira };
}

/** 0 = sem fogo por perto, 1 = fogueira, 2 = forno com carvão. */
function calorPerto(s: Simulacao, i: number): number {
  const p = s.pessoas;
  const c = s.construcoes;
  const forno = c.maisProxima(TipoConstrucao.Forno, p.x[i], p.z[i], 7);
  if (forno >= 0 && (p.carga[i] === M.Carvao + 1 || c.quantos(deposito(s, p.bando[i]), M.Carvao) >= 1))
    return 2;
  return s.fogoAcesoPerto(p.x[i], p.z[i], 7) >= 0 ? 1 : 0;
}

/** O menu de tentar algo novo: primeiro com o quê, depois o que fazer com aquilo. */
function inventos(
  s: Simulacao,
  i: number,
  beira: boolean,
  por: (id: string, texto: string, nota: number, menu?: AcaoPossivel['menu']) => void,
): void {
  const p = s.pessoas;
  const meios = aMao(s, i, beira);
  const m = s.encarnado?.testando ?? -1;
  if (m >= 0 && meios.tem(m) >= 1) {
    const feitas = s.grupos[p.bando[i]]?.provas ?? [];
    por('testar:-1', 'Testar outra coisa', 2, 'inventar');
    possiveis(meios)
      .filter((q) => q.a === m || q.b === m)
      .map((q) => ({ q, codigo: codigoDaProva(q) }))
      .sort((a, b) => Number(feitas.includes(a.codigo)) - Number(feitas.includes(b.codigo)))
      .slice(0, MAX_JEITOS)
      .forEach(({ q, codigo }) => {
        const ja = feitas.includes(codigo);
        por(`inventar:p:${codigo}`, nomeDaProva(q) + (ja ? ' (já viram)' : ''), ja ? 0 : 1, 'inventar');
      });
    return;
  }
  MATERIAIS.forEach((_, n) => {
    if (meios.tem(n) >= 1) por(`testar:${n}`, `Testar ${emSi(n)}`, p.carga[i] === n + 1 ? 2 : 1, 'inventar');
  });
  const mata = s.nav.bioma(p.x[i], p.z[i]);
  const mato = mata === Bioma.Campo || mata === Bioma.Floresta;
  PRATICAS.forEach(({ texto, onde }, n) => {
    if (inventoDe(s, i, n) >= 0 && (!onde || mato)) por(`inventar:${n}`, texto, 0, 'inventar');
  });
}

/** Testou uma mistura com as próprias mãos: conta o que viu e, talvez, o que entendeu. */
function terminarProva(s: Simulacao, i: number, e: Encarnado, codigo: number): void {
  const p = s.pessoas;
  const c = s.construcoes;
  const prova = provaDoCodigo(codigo);
  const meios = aMao(s, i, !!s.beiraDaAgua(p.x[i], p.z[i]));
  if (meios.tem(prova.a) < 1 || (prova.b >= 0 && meios.tem(prova.b) < 1)) {
    e.aviso = 'O material sumiu.';
    return;
  }
  const quente = calorPerto(s, i) === 2;
  const gastar = (m: number) => {
    if (p.carga[i] === m + 1) {
      if (!--p.cargaQtd[i]) p.carga[i] = 0;
      return;
    }
    const monte = monteAoLado(s, i);
    const a = c.quantos(monte, m) >= 1 ? null : materialNoLugar(s, i, m, false);
    if (!a) c.mexer(monte, m, -1);
    else if (a.tarefa === Tarefa.Pegar) c.mexer(a.k, m, -1);
    c.versao++;
  };
  const r = verNoQueDeu(s, i, prova, quente, ATENCAO);
  if (r.gasta) {
    gastar(prova.a);
    if (prova.b >= 0) gastar(prova.b);
  }
  if (quente && prova.jeito === Jeito.Fogo) gastar(M.Carvao);
  const v = r.k >= 0 ? p.entendimento[i * N_CONHECIMENTOS + r.k] : 0;
  const pensa =
    r.k < 0 ? '' : v < 0.5 ? ' Isso pode servir para alguma coisa.' : ' Está quase fazendo sentido.';
  e.aviso = r.texto + (r.entendeu ? ` Você entendeu! Agora sabe: ${nomeK(r.k)}.` : pensa);
}

/** Ofícios possíveis aqui e agora. `noite` e `beira` já vistos por quem chama. */
export function oficios(
  s: Simulacao,
  i: number,
  noite: boolean,
  beira: boolean,
): (AcaoPossivel & { nota: number })[] {
  const p = s.pessoas;
  const out: (AcaoPossivel & { nota: number })[] = [];
  const por = (id: string, texto: string, nota: number, menu?: AcaoPossivel['menu']) =>
    out.push({ id, texto, nota, menu });
  const pode = (a: Acao) => p.idade[i] >= ACOES[a].idadeMin;
  const bicho = pode(Acao.Cacar) ? bichoPerto(s, i) : -1;
  if (bicho >= 0) por('cacar', `Caçar ${s.animais.nome(bicho)}`, 58 + (p.comida[i] < 60 ? 15 : 0));
  if (pode(Acao.Pescar) && jangadaLivre(s, i, JANGADA_PERTO) >= 0) por('jangada', 'Pescar com o barco', 63);
  if (beira && pode(Acao.Pescar)) por('pescar', 'Pescar', 52 + (p.comida[i] < 60 ? 10 : 0));
  if (pode(Acao.FazerFogo)) {
    const f = fogueiraAoLado(s, i);
    const lenha = f >= 0 ? s.construcoes.valor[f] : 0;
    if (lenha > 0 && lenha < 600) por('lenha', 'Pôr lenha no fogo', lenha < 150 ? 70 : 42);
    else if (lenha <= 0 && p.sabe(i, K.Fogo) && s.fogoAcesoPerto(p.x[i], p.z[i], 20) < 0)
      por('lenha', 'Acender fogo', (noite ? 72 : 40) + (p.calor[i] < 50 ? 15 : 0));
  }
  if (pode(Acao.FazerFerramenta) && p.sabe(i, K.Ferramenta) && p.ferramenta[i] < (p.sabe(i, K.Lanca) ? 2 : 1))
    por('ferramenta', p.sabe(i, K.Lanca) ? 'Fazer uma lança' : 'Lascar uma pedra', 56);
  if (pode(Acao.Enterrar) && corpoPerto(s, i)) por('enterrar', 'Enterrar o morto', 62);
  const g = s.grupos[p.bando[i]];
  if (
    g &&
    pode(Acao.Plantar) &&
    !noite &&
    podeTentar(s, i, K.Agricultura) &&
    dist(g.x, g.z, p.x[i], p.z[i]) < 60
  )
    por('plantar', 'Cuidar da roça', 48);
  for (const [a, texto, nota] of OFICIOS)
    if (pode(a) && ACOES[a].pontuar(s, i, s.contexto) > IMPOSSIVEL) por(`oficio:${a}`, texto, nota);
  if (bicho >= 0 && pode(Acao.Domesticar) && podeTentar(s, i, K.Domesticacao))
    por('domar', 'Domar bicho', 44);
  if (p.idade[i] >= ACOES[Acao.Juntar].idadeMin) comMateriais(s, i, beira, por);
  if (pode(Acao.Construir))
    for (const [tipo, k, nome] of OBRAS) if (p.sabe(i, k)) por(`construir:${tipo}`, nome, 0, 'construir');
  if (p.idade[i] >= 8) inventos(s, i, beira, por);
  return out;
}

/** Lugar à frente da pessoa para erguer algo desse tamanho, ou null. */
function naFrente(s: Simulacao, i: number, tipo: TipoConstrucao): [number, number] | null {
  const p = s.pessoas;
  const d = RAIO_CONSTRUCAO[tipo] + 0.9;
  const x = p.x[i] + Math.sin(p.rumo[i]) * d * leste(p.z[i]);
  const z = p.z[i] + Math.cos(p.rumo[i]) * d;
  if (!s.nav.passavel(x, z) || !s.chaoSeco(x, z, RAIO_CONSTRUCAO[tipo])) return null;
  if (tipo !== TipoConstrucao.Fogueira && !s.planoEm(x, z, 2.5)) return null;
  const g = s.grupos[p.bando[i]];
  const noAcampamento = g && dist(g.x, g.z, x, z) < 40;
  // Barco longe da água não serve para nada.
  if (CAIS[tipo] && !vagaNoCais(s, p.bando[i], tipo)) return null;
  if (ehBarco(tipo) && !CAIS[tipo] && !(s.campoAgua.distanciaEm(x, z) < 14)) return null;
  return s.cabe(tipo, x, z, noAcampamento ? g : undefined) ? [x, z] : null;
}

/** Começa um ofício. Devolve falso se a ação não é daqui. */
export function comecarOficio(s: Simulacao, i: number, e: Encarnado, id: string): boolean {
  const p = s.pessoas;
  const comecar = (a: Acao, recurso = -1) => {
    p.acao[i] = e.acao = a;
    p.alvoRecurso[i] = recurso;
    p.alvoPessoa[i] = -1;
    p.alvoUid[i] = 0;
  };
  /** Trabalho feito ali mesmo, com desfecho em `terminarTarefa`. */
  const tarefa = (a: Acao, segundos: number) => {
    comecar(a);
    e.tarefa = id;
    fazerAqui(s, i, segundos);
  };
  const doJogo = (a: Acao) => {
    comecar(a);
    s.contexto.calcular(s, i);
    if (!ACOES[a].iniciar(s, i, s.contexto)) {
      terminar(s, i);
      e.acao = -1;
      e.aviso = 'Agora não dá.';
    }
  };
  switch (id.split(':')[0]) {
    case 'cacar': {
      const a = bichoPerto(s, i);
      if (a < 0) return true;
      comecar(Acao.Cacar);
      p.timer[i] = 60;
      e.antes = p.carregando[i];
      irAoAnimal(s, i, a, 3);
      return true;
    }
    case 'pescar':
      e.antes = p.carregando[i];
      comecar(Acao.Pescar, 3);
      fazerAqui(s, i, 12);
      return true;
    case 'lenha':
      tarefa(Acao.FazerFogo, 8);
      p.tarefa[i] = Tarefa.Entregar;
      return true;
    case 'ferramenta':
      comecar(Acao.FazerFerramenta);
      p.tarefa[i] = Tarefa.Trabalhar;
      fazerAqui(s, i, 15);
      return true;
    case 'enterrar':
      doJogo(Acao.Enterrar);
      return true;
    case 'plantar':
      doJogo(Acao.Plantar);
      return true;
    case 'oficio':
      doJogo(numero(id));
      return true;
    case 'domar':
      doJogo(Acao.Domesticar);
      return true;
    case 'construir': {
      const tipo = numero(id) as TipoConstrucao;
      if (naFrente(s, i, tipo)) {
        tarefa(Acao.Construir, 6);
        p.tarefa[i] = Tarefa.Marcar;
      } else if (ehBarco(tipo))
        e.aviso = CAIS[tipo]
          ? 'Barco deste tamanho precisa de cais, com lugar livre para encostar.'
          : 'Isso se faz em chão seco, na beira da água.';
      else e.aviso = 'Aqui não dá: o chão é torto, molhado ou já tem algo.';
      return true;
    }
    case 'testar':
      e.testando = numero(id);
      return true;
    case 'inventar':
      if (id.startsWith('inventar:p:')) {
        tarefa(Acao.Experimentar, 10);
        p.alvoRecurso[i] = numero(id);
      } else tarefa(Acao.FazerFerramenta, 10);
      p.tarefa[i] = Tarefa.Trabalhar;
      return true;
    case 'jangada': {
      const k = jangadaLivre(s, i, JANGADA_PERTO);
      if (k < 0) return true;
      e.antes = p.carregando[i];
      comecar(Acao.Pescar, 3);
      irAJangada(s, i, k);
      return true;
    }
    case 'entregar':
    case 'largar':
      tarefa(Acao.Construir, 2);
      p.alvoRecurso[i] = obraAoLado(s, i);
      p.tarefa[i] = Tarefa.Entregar;
      return true;
    case 'obra':
      tarefa(Acao.Construir, 14);
      p.alvoRecurso[i] = obraAoLado(s, i);
      p.tarefa[i] = Tarefa.Trabalhar;
      olharParaObra(s, i, p.alvoRecurso[i]);
      return true;
    case 'juntar': {
      const m = numero(id);
      const a = materialNoLugar(s, i, m, !!s.beiraDaAgua(p.x[i], p.z[i]));
      if (!a) return true;
      tarefa(Acao.Juntar, 0);
      p.tarefa[i] = a.tarefa;
      p.material[i] = m;
      p.fonte[i] = a.k;
      p.fonteX[i] = a.x;
      p.fonteZ[i] = a.z;
      if (!chegarNaFonte(s, i)) terminar(s, i);
      return true;
    }
    default:
      return false;
  }
}

/** Um tick de um trabalho que só existe para quem está encarnado. */
export function fazerTarefa(s: Simulacao, i: number, e: Encarnado, dt: number): void {
  const p = s.pessoas;
  p.visual[i] = Visual.Agachado;
  if (e.tarefa.startsWith('p:')) {
    p.visual[i] = Visual.Parado;
    const j = alvoValido(s, i);
    if (j < 0) return terminar(s, i);
    p.rumo[i] = rumoAte(p.x[i], p.z[i], p.x[j], p.z[j]);
    // A conversa com as próprias palavras dura o quanto o jogador quiser.
    if (e.tarefa === 'p:falar') {
      if (e.conversa !== p.uid[j]) terminar(s, i);
      return;
    }
    p.timer[i] = Math.min(p.timer[i], 3);
  }
  if (e.tarefa.startsWith('juntar:')) {
    const tinha = p.carga[i] ? p.cargaQtd[i] : 0;
    const r = colher(s, i, dt);
    if (r === 'fazendo') return;
    if (r === 'pronto') {
      p.cargaQtd[i] = Math.min(MATERIAIS[p.material[i]].leva * 2, p.cargaQtd[i] + tinha);
      e.aviso = `Você está com ${quantos(p.material[i], p.cargaQtd[i])}.`;
    } else e.aviso = 'Não sobrou nada aqui.';
    return terminar(s, i);
  }
  if (e.tarefa === 'obra') {
    const k = p.alvoRecurso[i];
    if (!ehObra(s, k)) {
      // Quem ajudava deu o último toque.
      if (k >= 0 && s.construcoes.ativo[k] && ERGUIDAS.has(s.construcoes.tipo[k]))
        e.aviso = `Pronto: vocês ergueram ${umaObra(s.construcoes.tipo[k])}.`;
      return terminar(s, i);
    }
    const tipo = s.construcoes.aux[k] as TipoConstrucao;
    const r = trabalhar(s, k, dt * (p.ferramenta[i] ? 1.1 : 0.85));
    if (r === 'segue') return;
    if (r === 'pronta') {
      terminouObra(s, i, k, tipo);
      p.status[i] = Math.min(100, p.status[i] + 6);
      e.aviso = `Pronto: vocês ergueram ${umaObra(tipo)}.`;
    } else e.aviso = `Falta material: ${faltas(s, k)}.`;
    return terminar(s, i);
  }
  p.timer[i] -= dt;
  if (p.timer[i] > 0) return;
  terminarTarefa(s, i, e);
  terminar(s, i);
}

function terminarTarefa(s: Simulacao, i: number, e: Encarnado): void {
  const p = s.pessoas;
  const c = s.construcoes;
  const [tipo, qual] = e.tarefa.split(':');
  switch (tipo) {
    case 'lenha': {
      let f = fogueiraAoLado(s, i);
      if (f < 0) {
        const lugar = naFrente(s, i, TipoConstrucao.Fogueira);
        if (lugar) f = s.erguer(TipoConstrucao.Fogueira, ...lugar, p.bando[i], 0);
      }
      if (f < 0) {
        e.aviso = 'Aqui o fogo não pega.';
        return;
      }
      if (c.valor[f] <= 0) {
        c.versao++;
        e.aviso = 'O fogo pegou.';
      }
      const lenha = p.carga[i] === M.Galho + 1 ? p.cargaQtd[i] : 0;
      if (lenha) p.carga[i] = p.cargaQtd[i] = 0;
      c.valor[f] = Math.min(900, c.valor[f] + Math.max(200, lenha * 85));
      return;
    }
    case 'construir': {
      const obra = numero(e.tarefa) as TipoConstrucao;
      const lugar = naFrente(s, i, obra);
      const k = lugar
        ? abrirObra(s, obra, ...lugar, p.bando[i], rumoAte(...lugar, p.x[i], p.z[i]), p.uid[i], 3)
        : -1;
      if (k < 0) {
        e.aviso = 'A obra não deu certo aqui.';
        return;
      }
      p.registrar(i, `${s.dataCurta()}: começou ${umaObra(obra)}.`);
      e.aviso = `Lugar marcado. Falta trazer ${faltas(s, k)}.`;
      return;
    }
    case 'entregar': {
      const k = p.alvoRecurso[i];
      if (!p.carga[i] || !ehObra(s, k)) return;
      p.cargaQtd[i] = entregar(s, k, p.carga[i] - 1, p.cargaQtd[i]);
      if (!p.cargaQtd[i]) p.carga[i] = 0;
      const resto = faltas(s, k);
      e.aviso = resto
        ? `Ainda ${/^1 /.test(resto) ? 'falta' : 'faltam'} ${resto}.`
        : 'Já tem tudo. Agora é trabalhar.';
      return;
    }
    case 'largar': {
      const g = s.grupos[p.bando[i]];
      if (g && dist(g.x, g.z, p.x[i], p.z[i]) < 45 && deposito(s, p.bando[i], true) >= 0) guardarCarga(s, i);
      else p.carga[i] = p.cargaQtd[i] = 0;
      return;
    }
    case 'inventar': {
      if (qual === 'p') return terminarProva(s, i, e, numero(e.tarefa));
      const k = inventoDe(s, i, Number(qual));
      if (k < 0) return;
      if (entender(s, i, k, PRATICA)) {
        e.aviso = `Você entendeu! Agora sabe: ${nomeK(k)}.`;
        return;
      }
      const v = p.entendimento[i * N_CONHECIMENTOS + k];
      e.aviso =
        v < 0.3
          ? 'Não deu em nada... ainda.'
          : v < 0.6
            ? 'Tem alguma coisa aqui. Vale tentar de novo.'
            : 'Está quase. Falta pouco.';
      return;
    }
    case 'p':
      acertoComPessoa(s, i, e);
  }
}

// ---------------------------------------------------------------------------
// Gente
// ---------------------------------------------------------------------------

const dormindo = (s: Simulacao, j: number) =>
  s.pessoas.acao[j] === Acao.Dormir && s.pessoas.fase[j] === Fase.Fazendo;

/** Pais, filhos, irmãos, avós e netos. */
export function mesmoSangue(s: Simulacao, i: number, j: number): boolean {
  const p = s.pessoas;
  const pais = (k: number) => [p.mae[k], p.pai[k]].filter((u) => u > 0);
  const avos = (k: number) =>
    pais(k).flatMap((u) => {
      const m = p.indiceDoUid(u);
      return m >= 0 ? pais(m) : [];
    });
  const [ui, uj] = [p.uid[i], p.uid[j]];
  return (
    p.filhos[i].includes(uj) ||
    p.filhos[j].includes(ui) ||
    pais(i).includes(uj) ||
    pais(j).includes(ui) ||
    pais(i).some((u) => pais(j).includes(u)) ||
    avos(i).includes(uj) ||
    avos(j).includes(ui)
  );
}

/** O que j é de i: "sua mãe", "seu irmão", "do Povo do Rio"... */
function papelDe(s: Simulacao, i: number, j: number): string {
  const p = s.pessoas;
  const [u, ela] = [p.uid[j], p.sexo[j] === 0];
  if (u === p.mae[i]) return 'sua mãe';
  if (u === p.pai[i]) return 'seu pai';
  if (p.filhos[i].includes(u)) return ela ? 'sua filha' : 'seu filho';
  if (u === p.parceiro[i]) return ela ? 'sua companheira' : 'seu companheiro';
  if ((p.mae[i] && p.mae[i] === p.mae[j]) || (p.pai[i] && p.pai[i] === p.pai[j]))
    return ela ? 'sua irmã' : 'seu irmão';
  const g = s.grupos[p.bando[j]];
  if (p.bando[i] !== p.bando[j]) return g ? nomeCom(g, 'do') : '';
  return g?.lider === u ? 'quem lidera' : '';
}

/** Com quem dá para lidar agora: quem o jogador tocou, ou quem está mais perto. */
function quemEstaPerto(s: Simulacao, i: number, e: Encarnado): number {
  const p = s.pessoas;
  const d = (j: number) => dist(p.x[i], p.z[i], p.x[j], p.z[j]);
  const tocado = e.alvo ? p.indiceDoUid(e.alvo) : -1;
  if (tocado >= 0 && d(tocado) < A_VISTA) return tocado;
  e.alvo = 0;
  let melhor = -1;
  let dm = AO_LADO;
  const n = s.gradePessoas.consultar(p.x[i], p.z[i], AO_LADO, s.bufTemp);
  for (let k = 0; k < n; k++) {
    const j = s.bufTemp[k];
    if (j === i || !p.vivo[j] || d(j) >= dm || dormindo(s, j)) continue;
    dm = d(j);
    melhor = j;
  }
  return melhor;
}

export function pessoaPerto(s: Simulacao, i: number, e: Encarnado): PessoaPerto | null {
  const p = s.pessoas;
  const j = p.idade[i] >= 3 ? quemEstaPerto(s, i, e) : -1;
  if (j < 0) return null;
  return {
    uid: p.uid[j],
    nome: p.nomes[j],
    papel: papelDe(s, i, j),
    dormindo: dormindo(s, j),
    acoes: acoesCom(s, i, j),
  };
}

function acoesCom(s: Simulacao, i: number, j: number): AcaoPossivel[] {
  const p = s.pessoas;
  if (dormindo(s, j)) return [];
  const out: AcaoPossivel[] = [];
  const por = (id: string, texto: string) => out.push({ id: `p:${id}`, texto });
  const [eu, dele] = [p.idade[i], p.idade[j]];
  if (dele >= 4 && eu >= 4) {
    por('falar', 'Falar com as suas palavras');
    por('conversar', 'Jogar conversa fora');
  }
  if (p.carregando[i] >= 1) por('dar', 'Dar comida');
  else if (p.carregando[j] > 5 && p.comida[i] < 80 && dele >= 6) por('pedir', 'Pedir comida');
  if (eu >= ACOES[Acao.Ensinar].idadeMin && dele >= 5) {
    const k = CONHECIMENTOS.findIndex((_, n) => p.sabe(i, n) && !p.sabe(j, n) && podeAprender(s, j, n));
    if (k >= 0) por(`ensinar:${k}`, `Ensinar: ${nomeK(k)}`);
  }
  const k = CONHECIMENTOS.findIndex((_, n) => p.sabe(j, n) && !p.sabe(i, n) && podeAprender(s, i, n));
  if (k >= 0) por(`aprender:${k}`, `Aprender: ${nomeK(k)}`);
  if (eu >= 13 && dele >= 13 && bichoPerto(s, i, 150) >= 0) por('cacar', 'Chamar para caçar');
  if (eu >= ADULTO && dele >= ADULTO && !mesmoSangue(s, i, j)) {
    if (p.parceiro[i] !== p.uid[j]) por('namorar', 'Namorar');
    else {
      const m = p.sexo[i] === 0 ? i : j;
      if (p.sexo[i] !== p.sexo[j] && p.gravidez[m] <= 0 && p.idade[m] <= 42 && p.afeto(j, p.uid[i]) > 0)
        por('filho', 'Tentar ter um filho');
    }
  }
  const [meu, deles] = [s.grupos[p.bando[i]], s.grupos[p.bando[j]]];
  if (meu && deles && meu !== deles && eu >= ADULTO && dele >= ADULTO && !emGuerra(s, meu.id, deles.id)) {
    const total = s.membros[meu.id].length + s.membros[deles.id].length;
    if ((!meu.lider || meu.lider === p.uid[i]) && !deles.aldeia && total <= (meu.aldeia ? 100 : 50))
      por('unir', 'Chamar a família para viver junto');
    por('juntar', 'Pedir para viver com eles');
  }
  if (eu >= 12 && dele >= 12) por('brigar', 'Atacar');
  return out;
}

/** Segura j perto para a conversa. Falso se não dá (dorme, briga, morreu, foi longe). */
export function segurar(s: Simulacao, i: number, j: number): boolean {
  const p = s.pessoas;
  if (j < 0 || !p.vivo[j] || dormindo(s, j) || dist(p.x[i], p.z[i], p.x[j], p.z[j]) > A_VISTA + 4)
    return false;
  const a = p.acao[j];
  if (p.fase[j] !== Fase.Livre && (a === Acao.Brigar || a === Acao.Matar || a === Acao.Fugir)) return false;
  if (a === Acao.Conversar && p.fase[j] === Fase.Fazendo && p.alvoUid[j] === p.uid[i])
    p.timer[j] = Math.max(p.timer[j], 1.5);
  else envolver(s, j, Acao.Conversar, i, 1.5);
  return true;
}

/** Começa algo com a pessoa que está perto. */
export function comecarComPessoa(s: Simulacao, i: number, e: Encarnado, id: string): void {
  const p = s.pessoas;
  const j = quemEstaPerto(s, i, e);
  if (j < 0) return;
  // Fica com a mesma pessoa até o fim, mesmo que outra passe mais perto.
  e.alvo = p.uid[j];
  e.antes = p.afeto(j, p.uid[i]);
  const ir = (a: Acao, recurso = -1, raio = 1.6) => {
    p.acao[i] = e.acao = a;
    irAPessoa(s, i, j, raio);
    p.alvoRecurso[i] = recurso;
  };
  switch (id.split(':')[1]) {
    case 'conversar':
      return ir(Acao.Conversar);
    case 'dar':
      e.antes = p.carregando[i];
      return ir(Acao.DividirComida);
    case 'ensinar':
      return ir(Acao.Ensinar, numero(id));
    case 'aprender':
      return ir(Acao.Aprender, numero(id));
    case 'namorar':
      return ir(Acao.Cortejar);
    case 'filho':
      return ir(Acao.Acasalar, -1, 1.2);
    case 'unir': {
      const m = motivosDeUniao(s, i);
      s.ultimaProposta.set(p.uid[i], s.tempo);
      return ir(Acao.Unir, m.indexOf(Math.max(...m)));
    }
    case 'brigar':
      p.raiva[i] = Math.max(p.raiva[i], 0.6);
      return ir(Acao.Brigar, 10);
    // Falar, pedir, chamar para caçar e pedir para ficar: vai até lá e resolve em `fazerTarefa`.
    default:
      if (id === 'p:falar') e.conversa = p.uid[j];
      e.tarefa = id;
      ir(Acao.Conversar);
  }
}

function acertoComPessoa(s: Simulacao, i: number, e: Encarnado): void {
  const p = s.pessoas;
  const j = alvoValido(s, i);
  if (j < 0) return;
  const nome = p.nomes[j];
  const gosta = p.afeto(j, p.uid[i]);
  const tenta = (v: number) => s.rng.chance(Math.max(0.03, Math.min(0.95, v)));
  switch (e.tarefa) {
    case 'p:pedir': {
      const quer =
        0.15 +
        gosta * 0.5 +
        (p.crenca(j, C.DividirComida) + p.traco(j, T.Empatia) - p.traco(j, T.Egoismo)) * 0.3 +
        (p.ehFamilia(j, p.uid[i]) ? 0.4 : 0);
      if (tenta(quer) && darComida(s, j, i) > 0) e.aviso = `${nome} dividiu a comida com você.`;
      else {
        p.ajustarRelacao(j, p.uid[i], -0.02);
        e.aviso = `${nome} não quis dividir.`;
      }
      return;
    }
    case 'p:cacar':
      if (tenta(0.25 + gosta * 0.5 + p.traco(j, T.Coragem) * 0.35) && chamarParaCaca(s, i, j))
        e.aviso = `${nome} topou. Agora vá você também.`;
      else e.aviso = `${nome} não quis ir.`;
      return;
    case 'p:juntar': {
      const [meu, deles] = [p.bando[i], p.bando[j]];
      const quer =
        0.35 +
        gosta * 0.5 +
        relacaoGrupos(s, meu, deles) * 0.4 -
        p.crenca(j, C.EstranhosPerigosos) * 0.3 -
        p.traco(j, T.Desconfianca) * 0.2;
      if (tenta(quer)) {
        mudarDePovo(s, i, deles);
        e.aviso = `Agora você vive com ${nomeCom(s.grupos[deles], 'o')}.`;
      } else e.aviso = `${nome} não quis você por lá.`;
    }
  }
}

/** `de` passa até 30 de comida a `para`. */
function darComida(s: Simulacao, de: number, para: number): number {
  const p = s.pessoas;
  const v = Math.min(30, p.carregando[de]);
  if (v < 1) return 0;
  p.carregando[de] -= v;
  p.carregando[para] += v;
  p.ajustarRelacao(para, p.uid[de], 0.1, 0.08);
  return v;
}

function chamarParaCaca(s: Simulacao, i: number, j: number): boolean {
  const a = bichoPerto(s, i, 150);
  if (a < 0 || s.pessoas.idade[j] < ACOES[Acao.Cacar].idadeMin) return false;
  terminar(s, j);
  s.pessoas.acao[j] = Acao.Cacar;
  s.pessoas.timer[j] = 90;
  irAoAnimal(s, j, a, 3);
  return true;
}

function mudarDePovo(s: Simulacao, i: number, g: number): void {
  const p = s.pessoas;
  const nome = nomeCom(s.grupos[g], 'o');
  trocarDeGrupo(s, i, g);
  p.registrar(i, `${s.dataCurta()}: foi viver com ${nome}.`);
  s.evento('grupo', `${p.nomes[i]} foi viver com ${nome}.`, [p.uid[i]]);
}

/** No que deu uma ação do jogo que o jogador mandou fazer. */
export function desfecho(s: Simulacao, i: number, e: Encarnado): string {
  const p = s.pessoas;
  const j = alvoValido(s, i);
  const nome = j >= 0 ? p.nomes[j] : '';
  switch (e.pedido.split(':').slice(0, 2).join(':')) {
    case 'cacar': {
      const a = p.alvoRecurso[i];
      const bicho = a >= 0 ? s.animais.nome(a) : 'bicho';
      if (p.carregando[i] <= e.antes) return `O ${bicho} escapou.`;
      p.registrar(i, `${s.dataCurta()}: abateu um ${bicho}.`);
      return `Você abateu um ${bicho}.`;
    }
    case 'pescar':
      return p.carregando[i] > e.antes ? 'Você pegou um peixe.' : 'Nenhum peixe desta vez.';
    case 'ferramenta':
      return p.ferramenta[i] === 2 ? 'A lança ficou pronta.' : 'A pedra ficou afiada.';
  }
  if (j < 0) return '';
  const gosta = p.afeto(j, p.uid[i]);
  switch (e.pedido.split(':')[1]) {
    case 'conversar':
      return gosta > e.antes ? `${nome} gostou da conversa.` : `A conversa com ${nome} não rendeu.`;
    case 'dar':
      return p.carregando[i] < e.antes ? `${nome} aceitou a comida.` : '';
    case 'ensinar': {
      const k = numero(e.pedido);
      return p.sabe(j, k) ? `${nome} aprendeu: ${nomeK(k)}.` : `${nome} ainda não pegou o jeito.`;
    }
    case 'aprender': {
      const k = numero(e.pedido);
      return p.sabe(i, k) ? `Você aprendeu: ${nomeK(k)}.` : 'Você ainda não pegou o jeito.';
    }
    case 'namorar':
      if (p.parceiro[i] === p.uid[j]) return `Você e ${nome} agora são um casal.`;
      return p.alvoRecurso[i] === 1 ? `${nome} gostou da sua atenção.` : `${nome} não quis.`;
    case 'filho':
      return Math.max(p.gravidez[i], p.gravidez[j]) > 0
        ? 'Um bebê está a caminho.'
        : 'Desta vez não veio um bebê.';
    case 'unir':
      return p.bando[i] === p.bando[j] ? `${nome} e a família agora vivem com vocês.` : `${nome} não quis.`;
    default:
      return '';
  }
}

// ---------------------------------------------------------------------------
// Conversa livre
// ---------------------------------------------------------------------------

/** Quem fala, contado a quem vai responder. */
export function descreverQuemFala(s: Simulacao, i: number, j: number): string {
  const p = s.pessoas;
  const ela = p.sexo[i] === 0;
  const papel = papelDe(s, j, i).replace(/^seu |^sua /, '');
  const mesmo = p.bando[i] === p.bando[j];
  const relacao = [
    papel && !papel.startsWith('do ') && !papel.startsWith('da ')
      ? `é ${papel === 'quem lidera' ? 'quem lidera o povo' : `${papel} de ${p.nomes[j]}`}`
      : '',
    mesmo ? 'vive no mesmo povo' : `é de outro povo (${s.grupos[p.bando[i]]?.nome ?? '?'})`,
    p.relacao(j, p.uid[i]) < 0 ? 'os dois ainda não se conhecem' : '',
    p.carregando[i] > 0 ? 'leva comida' : '',
    p.saude[i] < 40 ? 'está com a saúde ruim' : '',
  ].filter(Boolean);
  const quem = p.idade[i] < 13 ? (ela ? 'menina' : 'menino') : ela ? 'mulher' : 'homem';
  return `${p.nomes[i]}, ${quem}, ${Math.floor(p.idade[i])} anos: ${relacao.join('; ')}.`;
}

/** Afeto, confiança e medo que cada reação muda em quem ouviu. */
const EFEITO: Record<RespostaConversa['reacao'], [number, number, number]> = {
  odiou: [-0.12, -0.1, 0],
  nao_gostou: [-0.05, -0.03, 0],
  indiferente: [0, 0.01, 0],
  gostou: [0.05, 0.04, 0],
  adorou: [0.1, 0.08, 0],
  assustou: [-0.05, -0.06, 0.15],
};

/** Leva para o mundo o que a pessoa respondeu ao jogador. */
export function ouvirResposta(s: Simulacao, uid: number, r: RespostaConversa): void {
  const e = s.encarnado;
  const p = s.pessoas;
  const [i, j] = [e ? p.indiceDoUid(e.uid) : -1, p.indiceDoUid(uid)];
  if (!e || i < 0 || j < 0 || e.conversa !== uid) return;
  const eu = p.uid[i];
  const [afeto, confianca, medo] = EFEITO[r.reacao];
  p.ajustarRelacao(j, eu, afeto, confianca, 0, medo);
  if (r.reacao === 'odiou') p.raiva[j] = Math.min(1, p.raiva[j] + 0.2);
  for (const k of [i, j]) p.companhia[k] = Math.min(100, p.companhia[k] + 10);
  if (r.lembranca) {
    p.lembrar(j, {
      tipo: afeto < 0 ? 'machucou' : 'ajudou',
      texto: r.lembranca,
      uid: eu,
      forca: Math.abs(afeto) > 0.08 ? 0.7 : 0.45,
      tempo: s.tempo,
    });
    p.registrar(j, `${s.dataCurta()}: falou com ${p.nomes[i]}. ${r.lembranca}`);
  }
  // Explicar uma técnica só ensina se quem fala sabe mesmo.
  if (r.conhecimento >= 0 && p.sabe(i, r.conhecimento))
    s.aprenderConhecimento(j, r.conhecimento, `aprendeu com ${p.nomes[i]}`);
  switch (r.atitude) {
    case 'ir_embora':
      e.conversa = 0;
      e.aviso = `${p.nomes[j]} foi embora.`;
      break;
    case 'dar_comida':
      if (darComida(s, j, i) > 0) e.aviso = `${p.nomes[j]} te deu comida.`;
      break;
    case 'cacar_junto':
      if (chamarParaCaca(s, i, j)) {
        e.conversa = 0;
        e.aviso = `${p.nomes[j]} saiu para caçar. Vá junto.`;
      }
      break;
    case 'viver_junto': {
      const g = p.bando[i];
      if (p.bando[j] === g || p.idade[i] < ADULTO || p.idade[j] < ADULTO) break;
      if (s.grupos[p.bando[j]]?.lider === uid || emGuerra(s, g, p.bando[j])) break;
      mudarDePovo(s, j, g);
      e.aviso = `${p.nomes[j]} agora vive com vocês.`;
      break;
    }
    case 'atacar':
      if (p.idade[i] < 12 || p.idade[j] < 12) break;
      e.conversa = 0;
      p.raiva[j] = Math.max(p.raiva[j], 0.8);
      terminar(s, j);
      p.acao[j] = Acao.Brigar;
      irAPessoa(s, j, i, 1.8);
      p.alvoRecurso[j] = 10;
      e.aviso = `${p.nomes[j]} partiu para cima de você!`;
  }
}

// ---------------------------------------------------------------------------
// Nascer
// ---------------------------------------------------------------------------

/** Grávida de quem o jogador pode nascer: a escolhida, ou a mais perto do parto (de preferência do povo dado). */
export function gravidaPara(s: Simulacao, mae = 0, povo = -1): number {
  const p = s.pessoas;
  if (mae) {
    const m = p.indiceDoUid(mae);
    return m >= 0 && p.gravidez[m] > 0 ? m : -1;
  }
  let melhor = -1;
  let nota = Infinity;
  for (let m = 0; m < p.usados; m++) {
    if (!p.vivo[m] || p.gravidez[m] <= 0) continue;
    const v = p.gravidez[m] + (p.bando[m] === povo ? 0 : 1000);
    if (v < nota) [nota, melhor] = [v, m];
  }
  return melhor;
}

/** Até que idade a criança pode pedir para crescer agora, ou 0 se já cresceu. */
export function cresceAte(idade: number): number {
  return [4, 8, 12, 16].find((a) => idade < a - 0.05) ?? 0;
}
