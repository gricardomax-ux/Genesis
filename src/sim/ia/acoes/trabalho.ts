import { beiraDaEstrada, lugarDaEstacao } from '../../mundo/estradas';
import { lugarDe } from '../../../shared/lugares';
/**
 * Trabalhar com material de verdade. A pessoa tem um objetivo (uma cabana, o fogo da noite, um
 * machado), vê o que falta, vai atrás e volta com aquilo nos braços; quem está por perto ajuda.
 */
import { Gesto, M, MATERIAIS, quantos } from '../../../shared/materiais';
import { ehMoradia, temPlano } from '../../../shared/plano';
import { chaveSemVaga, raioDaCidade } from '../../cidade';
import { acharLote, foraDasRuas, ondeFica, raioDoPovo } from '../../mundo/urbe';
import { C } from '../../cultura/crencas';
import { PRECISA_CONSERTO, reformaDoPovo } from '../../desgaste';
import { type Desejo, nomeDaNovidade, planoAmpliado } from '../../planejar';
import { casaDaCama, lugarDaPorta } from './sobrevivencia';
import { K } from '../../cultura/conhecimentos';
import { experiencia } from '../../cultura/descobertas';
import { ehBarco, ehVolta, RAIO_CONSTRUCAO, TipoConstrucao } from '../../mundo/construcoes';
import { dist, leste, rumoAte } from '../../mundo/geo';
import {
  abrirObra,
  abertaEm,
  aObra,
  daParaTrabalhar,
  deposito,
  ehObra,
  entregar,
  ehOpcional,
  escolherMaterial,
  etapaAtual,
  etapaDe,
  falta as faltaNaObra,
  aindaFalta,
  guardarCarga,
  materialDaEtapa,
  noAcampamento,
  obrasDoGrupo,
  ondeEntra,
  reabrir,
  receitaDe,
  seguirSem,
  trabalhar,
  umaObra,
} from '../../obras';
import { Acao, Fase, Lamina, Visual } from '../../pessoas/pessoas';
import { T } from '../../pessoas/tracos';
import type { Simulacao } from '../../simulacao';
import {
  acharFonte,
  aCaminho,
  chegarNaFonte,
  colher,
  irAObra,
  irBuscar,
  olharParaObra,
  precisaParar,
  Tarefa,
  trabalhando,
  type Achado,
} from '../oficio';
import { lugarDaJangada } from '../jangada';
import { CAIS, estaleiro, lado, lugarDoTrapiche, portaoAtras, sitioLivre } from '../../mundo/sitios';
import { fazerAqui, irPara, terminar } from '../util';
import { type DefAcao, falta, frase, IMPOSSIVEL } from './tipos';

/** Depois de procurar por tanto tempo (s), a parte sai sem o que não existe por aqui. */
const DESISTE = 1500;
/** Gente numa obra ao mesmo tempo, com as mãos nela. */
const MAOS = 5;

/** Mais uma viagem para o monte do acampamento? Vai largar lá o que tem nas mãos. */
export function irGuardar(s: Simulacao, i: number): boolean {
  const p = s.pessoas;
  const d = p.carga[i] ? deposito(s, p.bando[i], true) : -1;
  if (d < 0) return false;
  p.tarefa[i] = Tarefa.Guardar;
  irPara(s, i, s.construcoes.x[d] + s.rng.entre(-1, 1), s.construcoes.z[d] + s.rng.entre(-1, 1), 1.6);
  return true;
}

// ---------------------------------------------------------------------------
// Construir
// ---------------------------------------------------------------------------

/** O material mais em conta para uma etapa: menos viagens e mais perto. Null se não há nenhum. */
function melhorOpcao(s: Simulacao, i: number, obra: number, e: number): { m: number; a: Achado } | null {
  const escolhido = materialDaEtapa(s, obra, e);
  let melhor: { m: number; a: Achado } | null = null;
  let menor = Infinity;
  receitaDe(s, obra)[e].opcoes.forEach(([m, qtd], ordem) => {
    if (escolhido >= 0 && m !== escolhido) return;
    const a = acharFonte(s, i, m);
    if (!a) return;
    const viagens = Math.ceil(qtd / MATERIAIS[m].leva);
    const custo = viagens * (a.custo + 25) * (1 + ordem * 1.1);
    if (custo < menor) [melhor, menor] = [{ m, a }, custo];
  });
  return melhor;
}

const seta = (s: Simulacao, i: number, obra: number) => {
  s.pessoas.acao[i] = Acao.Construir;
  s.pessoas.alvoRecurso[i] = obra;
};

/** O próximo passo de quem está numa obra. Falso se agora não há o que fazer nela. */
export function proximoPasso(s: Simulacao, i: number): boolean {
  const p = s.pessoas;
  if (precisaParar(s, i)) return false;
  let obra = p.alvoRecurso[i];
  if (!ehObra(s, obra, p.bando[i])) {
    obra = obrasDoGrupo(s, p.bando[i])[0] ?? -1;
    if (obra < 0) return irGuardar(s, i);
    seta(s, i, obra);
  }
  if (p.carga[i]) {
    if (ondeEntra(s, obra, p.carga[i] - 1) < 0) return irGuardar(s, i);
    irAObra(s, i, obra, Tarefa.Entregar);
    return true;
  }
  const receita = receitaDe(s, obra);
  const maos = trabalhando(s, p.bando[i], obra);
  const pode = daParaTrabalhar(s, obra) && maos < MAOS;
  // Com o material ali, alguém tem de pôr as mãos na obra; os outros seguem trazendo.
  if (pode && (maos === 0 || s.rng.chance(0.35))) {
    irAObra(s, i, obra, Tarefa.Trabalhar);
    return true;
  }
  const agora = etapaAtual(s, obra);
  for (let e = agora; e < receita.length; e++) {
    const f = faltaNaObra(s, obra, e);
    if (f <= 0) continue;
    const m = materialDaEtapa(s, obra, e);
    if (m >= 0 && f - aCaminho(s, i, obra, m) <= 0) continue;
    const o = melhorOpcao(s, i, obra, e);
    if (!o) {
      // Um machado resolve: primeiro a ferramenta, depois a árvore.
      if (precisaDeMachado(s, i, obra, e)) return s.iniciarAcao(i, Acao.FazerFerramenta);
      // Procurou em volta e não existe: essa parte sai sem.
      if (ehOpcional(receita[e]) || (e === agora && !pode && s.tempo - abertaEm(s, obra) > DESISTE)) {
        seguirSem(s, obra, e);
        // O plano mudou: olha de novo o que falta.
        return proximoPasso(s, i);
      }
      continue;
    }
    if (m === -1) escolherMaterial(s, obra, e, o.m);
    irBuscar(s, i, o.m, o.a);
    avisarQueFalta(s, i, obra, o.m, f);
    return true;
  }
  if (daParaTrabalhar(s, obra) && maos < MAOS) {
    irAObra(s, i, obra, Tarefa.Trabalhar);
    return true;
  }
  return false;
}

function precisaDeMachado(s: Simulacao, i: number, obra: number, e: number): boolean {
  const p = s.pessoas;
  const usaTronco = receitaDe(s, obra)[e].opcoes.some(([m]) => m === M.Tronco);
  return usaTronco && !p.ferramenta[i] && p.sabe(i, K.Ferramenta);
}

/** De vez em quando, quem sai para buscar diz em voz alta o que está faltando. */
function avisarQueFalta(s: Simulacao, i: number, obra: number, m: number, f: number): void {
  const p = s.pessoas;
  const g = p.bando[i];
  if ((s.ultimoAviso.get(g) ?? -1e9) > s.tempo - 45) return;
  s.ultimoAviso.set(g, s.tempo);
  const o = aObra(s.construcoes.aux[obra]);
  s.balao(
    p.uid[i],
    frase(s, i, [
      `Faltam ${quantos(m, f)} para ${o}.`.replace(/^Faltam 1 /, 'Falta 1 '),
      `Preciso de mais ${quantos(m, f)}.`,
    ]),
  );
}

/** Quem começa uma obra chama quem está à toa por perto. */
function chamarAjuda(s: Simulacao, i: number, obra: number): void {
  const p = s.pessoas;
  let vagas = 3;
  const n = s.gradePessoas.consultar(p.x[i], p.z[i], 32, s.bufTemp);
  const perto = Array.from(s.bufTemp.subarray(0, n));
  for (const j of perto) {
    if (vagas <= 0) return;
    if (j === i || !p.vivo[j] || p.bando[j] !== p.bando[i] || p.idade[j] < construir.idadeMin) continue;
    const a = p.acao[j];
    const aToa =
      p.fase[j] === Fase.Livre || a === Acao.Descansar || a === Acao.Explorar || a === Acao.Conversar;
    if (!aToa || s.encarnado?.uid === p.uid[j] || precisaParar(s, j)) continue;
    const vontade =
      0.35 +
      p.traco(j, T.Amabilidade) * 0.3 +
      p.afeto(j, p.uid[i]) * 0.4 +
      (p.ehFamilia(j, p.uid[i]) ? 0.25 : 0) -
      p.traco(j, T.Preguica) * 0.4;
    if (!s.rng.chance(Math.max(0.02, Math.min(0.95, vontade)))) continue;
    seta(s, j, obra);
    if (proximoPasso(s, j)) {
      p.proximaDecisao[j] = s.tick + 20;
      vagas--;
      p.ajustarRelacao(i, p.uid[j], 0.03, 0.03);
    } else terminar(s, j);
  }
}

/** Escolhe um lugar plano e livre perto do acampamento e vai até lá marcar o chão. */
function irMarcar(s: Simulacao, i: number, tipo: TipoConstrucao): boolean {
  const p = s.pessoas;
  const g = s.grupos[p.bando[i]];
  p.alvoRecurso[i] = -100 - tipo;
  p.tarefa[i] = Tarefa.Marcar;
  if (g.tracado && ondeFica(tipo) !== 'solto') {
    const l = acharLote(s, g.id, tipo, RAIO_CONSTRUCAO[tipo]);
    if (l) irPara(s, i, l.x, l.z, 1.5);
    else s.semFonte.set(chaveSemVaga(g.id, tipo), s.tempo + 1800);
    return !!l;
  }
  if (tipo === TipoConstrucao.Trapiche || lugarDe(tipo)?.fora || CAIS[tipo]) {
    const o = lugarDe(tipo)!.fora
      ? sitioLivre(s, g.id, tipo)
      : tipo === TipoConstrucao.Trapiche
        ? lugarDoTrapiche(s, g.id)
        : null;
    const l = CAIS[tipo] ? estaleiro(s, g.id, tipo) : o && lado(o, 0, portaoAtras(tipo) ? -6 : 3);
    if (l) irPara(s, i, l[0], l[1], 4);
    else s.semFonte.set(chaveSemVaga(g.id, tipo), s.tempo + 1800);
    return !!l;
  }
  if (ehBarco(tipo)) {
    const l = lugarDaJangada(s, g.id);
    if (l) irPara(s, i, l[0], l[1], 1);
    return !!l;
  }
  if (tipo === TipoConstrucao.Poste) {
    const l = beiraDaEstrada(s, g.id, raioDoPovo(s, g.id));
    if (l) irPara(s, i, l[0], l[1], 1);
    else s.semFonte.set(chaveSemVaga(g.id, tipo), s.tempo + 1800);
    return !!l;
  }
  if (ehVolta(tipo)) {
    irPara(s, i, g.x, g.z, 1.5);
    return true;
  }
  if (tipo === TipoConstrucao.Estacao) {
    const l = lugarDaEstacao(s, g.id);
    if (l) irPara(s, i, l.x, l.z, 1.5);
    else s.semFonte.set(chaveSemVaga(g.id, tipo), s.tempo + 1800);
    return !!l;
  }
  const alem = foraDasRuas(s, g.id);
  const longe = Math.max(38, raioDaCidade(s.tamanho(g.id)) - 16);
  for (let t = 0; t < 24; t++) {
    const raio = alem + s.rng.entre(9, 16 + (t / 24) * longe) + (tipo === TipoConstrucao.Curral ? 12 : 0);
    const a = s.rng.entre(0, Math.PI * 2);
    const x = g.x + Math.sin(a) * raio * leste(g.z);
    const z = g.z + Math.cos(a) * raio;
    if (!s.nav.passavel(x, z) || !s.planoEm(x, z, 2.5) || !s.cabe(tipo, x, z, g)) continue;
    irPara(s, i, x, z, 1);
    return true;
  }
  if (lugarDe(tipo)) s.semFonte.set(chaveSemVaga(g.id, tipo), s.tempo + 1800);
  return false;
}

/** Abaixo disto, `alvoRecurso` diz que construção pronta a pessoa vai mexer. */
const REFORMA = -1000;

/** Vai até uma construção pronta para consertar o telhado ou emendar um cômodo. */
function irReformar(s: Simulacao, i: number, k: number): boolean {
  s.pessoas.alvoRecurso[i] = REFORMA - k;
  s.pessoas.tarefa[i] = Tarefa.Marcar;
  irPara(s, i, ...lugarDaPorta(s, k), 1.4);
  return true;
}

/** A casa que a pessoa fez, se couber mais um cômodo nela. */
function casaParaAmpliar(s: Simulacao, i: number): number {
  const p = s.pessoas;
  const c = s.construcoes;
  let minha = -1;
  c.perto(s.grupos[p.bando[i]].x, s.grupos[p.bando[i]].z, 48, (k) => {
    const meu = c.uid[k] === p.uid[i] || c.uid[k] === p.parceiro[i];
    if (c.uid[k] && meu && c.grupo[k] === p.bando[i] && (minha < 0 || k < minha) && ehMoradia(c.tipo[k]))
      minha = k;
  });
  return minha >= 0 && planoAmpliado(s, i, minha) ? minha : -1;
}

/** Chegou: abre a obra na construção pronta. Devolve a obra, ou -1. */
function reformar(s: Simulacao, i: number, k: number): number {
  const p = s.pessoas;
  const c = s.construcoes;
  if (!c.ativo[k] || c.grupo[k] !== p.bando[i] || !temPlano(c.tipo[k])) return -1;
  // Ninguém tira o telhado de cima de quem dorme.
  if (s.membros[p.bando[i]].some((j) => s.cama[j] >= 0 && casaDaCama(s.cama[j]) === k)) return -1;
  const tipo = c.tipo[k];
  if (c.dano[k] > PRECISA_CONSERTO) {
    reabrir(s, k);
    s.balao(p.uid[i], 'Este telhado não aguenta mais uma chuva. Quem me ajuda?');
    p.registrar(i, `${s.dataCurta()}: começou a trocar o telhado d${aObra(tipo)}.`);
    return k;
  }
  const maior = planoAmpliado(s, i, k);
  if (!maior) return -1;
  reabrir(s, k, maior);
  s.balao(p.uid[i], 'Aqui cabe mais um cômodo. Vamos abrir a parede!');
  p.registrar(i, `${s.dataCurta()}: começou a aumentar ${aObra(tipo)}.`);
  return k;
}

/** Quantas obras um povo toca ao mesmo tempo. */
const maxObras = (s: Simulacao, g: number) => 1 + Math.floor(s.membros[g].length / 22);

/** Começa (ou continua) a obra de um tipo, venha de onde vier a vontade. */
export function querObra(s: Simulacao, i: number, tipo: TipoConstrucao, jeito?: Desejo): boolean {
  const p = s.pessoas;
  // Quem foi inspirado a fazer de um jeito começa a sua; senão, ajuda na que já existe.
  const feita = obrasDoGrupo(s, p.bando[i]).find(
    (k) => s.construcoes.aux[k] === tipo && (!jeito || s.construcoes.uid[k] === p.uid[i]),
  );
  p.acao[i] = Acao.Construir;
  if (feita === undefined) return irMarcar(s, i, tipo);
  p.alvoRecurso[i] = feita;
  return proximoPasso(s, i);
}

export const construir: DefAcao = {
  nome: ['Trabalhando na obra', 'Construindo'],
  idadeMin: 10,
  imitavel: true,
  pontuar: (s, i, c) => {
    const p = s.pessoas;
    if (precisaParar(s, i)) return IMPOSSIVEL;
    const g = s.grupos[p.bando[i]];
    if (dist(g.x, g.z, p.x[i], p.z[i]) > 300) return IMPOSSIVEL;
    const obras = obrasDoGrupo(s, p.bando[i]);
    const nova =
      p.idade[i] >= 12 && p.sabe(i, K.Abrigo) && obras.length < maxObras(s, p.bando[i])
        ? s.obraNecessaria(p.bando[i], i)
        : -1;
    if (!obras.length && nova < 0 && reformaDoPovo(s, p.bando[i]) < 0) return IMPOSSIVEL;
    // Obra começada chama: é de todos, e já dá para ver que vai ficar pronta.
    const ajuda = obras.length ? 0.16 + Math.min(4, c.acoes[Acao.Construir]) * 0.04 : 0;
    const minha = obras.some((k) => s.construcoes.uid[k] === p.uid[i]) ? 0.2 : 0;
    return (
      0.25 +
      ajuda +
      minha +
      p.traco(i, T.Conscienciosidade) * 0.35 +
      p.crenca(i, C.TriboPrimeiro) * 0.1 +
      falta(p.calor[i]) * 0.3 +
      (s.estacao === 'Outono' ? 0.2 : 0) -
      p.traco(i, T.Preguica) * 0.3
    );
  },
  iniciar: (s, i) => {
    const p = s.pessoas;
    const g = p.bando[i];
    const obras = obrasDoGrupo(s, g);
    if (obras.length < maxObras(s, g) && p.idade[i] >= 12 && p.sabe(i, K.Abrigo)) {
      const velha = reformaDoPovo(s, g);
      if (velha >= 0 && irReformar(s, i, velha)) return true;
      const tipo = s.obraNecessaria(g, i);
      if (ehMoradia(tipo) && s.rng.chance(0.5)) {
        const minha = casaParaAmpliar(s, i);
        if (minha >= 0 && irReformar(s, i, minha)) return true;
      }
      if (tipo >= 0 && irMarcar(s, i, tipo)) return true;
    }
    // Ajuda na que começou, na que está mais perto do fim, ou em qualquer outra em que caiba.
    const minha = obras.find((k) => s.construcoes.uid[k] === p.uid[i]);
    for (const k of minha === undefined ? obras : [minha, ...obras]) {
      p.alvoRecurso[i] = k;
      if (proximoPasso(s, i)) return true;
      if (p.acao[i] !== Acao.Construir) return false;
    }
    return false;
  },
  chegar: (s, i) => {
    const p = s.pessoas;
    const obra = p.alvoRecurso[i];
    switch (p.tarefa[i]) {
      case Tarefa.Colher:
      case Tarefa.Derrubar:
      case Tarefa.Pegar:
        if (!chegarNaFonte(s, i) && !proximoPasso(s, i)) terminar(s, i);
        return;
      case Tarefa.Marcar:
        return fazerAqui(s, i, 6);
      case Tarefa.Trabalhar:
        olharParaObra(s, i, obra);
        return fazerAqui(s, i, 14);
      default:
        olharParaObra(s, i, obra);
        fazerAqui(s, i, 2);
    }
  },
  fazer: (s, i, dt) => {
    const p = s.pessoas;
    const seguir = () => {
      if (!proximoPasso(s, i)) terminar(s, i);
    };
    const obra = p.alvoRecurso[i];
    switch (p.tarefa[i]) {
      case Tarefa.Colher:
      case Tarefa.Derrubar:
      case Tarefa.Pegar:
        if (colher(s, i, dt) !== 'fazendo') seguir();
        return;
      case Tarefa.Trabalhar: {
        if (!ehObra(s, obra, p.bando[i])) return seguir();
        const alto = etapaDe(s, obra)?.gesto ?? 0;
        p.visual[i] = alto >= 2 && alto !== 4 ? Visual.Parado : Visual.Agachado;
        const jeito = (p.ferramenta[i] ? 1 : 0.75) * (p.idade[i] < 14 ? 0.5 : 1);
        const tipo = s.construcoes.aux[obra] as TipoConstrucao;
        const r = trabalhar(s, obra, dt * jeito);
        p.energia[i] = Math.max(0, p.energia[i] - dt * 0.015);
        if (r === 'pronta') {
          terminouObra(s, i, obra, tipo);
          return terminar(s, i);
        }
        p.timer[i] -= dt;
        if (r === 'parada' || p.timer[i] <= 0) seguir();
        return;
      }
      case Tarefa.Marcar: {
        p.visual[i] = Visual.Agachado;
        p.timer[i] -= dt;
        if (p.timer[i] > 0) return;
        const k =
          obra <= REFORMA ? reformar(s, i, REFORMA - obra) : marcar(s, i, (-100 - obra) as TipoConstrucao);
        if (k < 0) return terminar(s, i);
        p.alvoRecurso[i] = k;
        chamarAjuda(s, i, k);
        return seguir();
      }
      default: {
        p.visual[i] = Visual.Agachado;
        p.timer[i] -= dt;
        if (p.timer[i] > 0) return;
        if (p.tarefa[i] === Tarefa.Entregar && p.carga[i] && ehObra(s, obra)) {
          p.cargaQtd[i] = entregar(s, obra, p.carga[i] - 1, p.cargaQtd[i]);
          if (!p.cargaQtd[i]) p.carga[i] = 0;
        } else guardarCarga(s, i);
        seguir();
      }
    }
  },
  pensar: (s, i, indo) => {
    const p = s.pessoas;
    const obra = p.alvoRecurso[i];
    if (p.tarefa[i] === Tarefa.Marcar && obra <= REFORMA)
      return indo ? 'Aquela casa está pedindo cuidado.' : 'Dá para aproveitar quase tudo.';
    if (p.tarefa[i] === Tarefa.Marcar)
      return indo ? 'Quero achar um lugar bom para construir.' : 'Aqui. É aqui que vai ser.';
    if (!ehObra(s, obra)) return 'Vamos deixar isso guardado para depois.';
    const c = s.construcoes;
    const o = aObra(c.aux[obra]);
    const m = MATERIAIS[p.material[i]];
    const f = Math.ceil(
      ondeEntra(s, obra, p.material[i]) >= 0
        ? faltaNaObra(s, obra, ondeEntra(s, obra, p.material[i]))
        : MATERIAIS[p.material[i]].leva,
    );
    switch (p.tarefa[i]) {
      case Tarefa.Derrubar:
        return indo ? `Preciso de mais ${quantos(M.Tronco, f)} para ${o}.` : 'Ela já está balançando...';
      case Tarefa.Colher:
      case Tarefa.Pegar:
        return indo
          ? `Preciso de mais ${quantos(p.material[i], f)} para ${o}.`
          : `${m.feminino ? 'Essas' : 'Esses'} ${m.varios} servem bem.`;
      case Tarefa.Entregar:
        return `Levando ${quantos(p.carga[i] ? p.carga[i] - 1 : p.material[i], p.cargaQtd[i] || 1)} para ${o}.`;
      case Tarefa.Trabalhar: {
        const et = etapaDe(s, obra);
        const resto = aindaFalta(s, obra, 1);
        const faz = et ? et.fazendo.charAt(0).toUpperCase() + et.fazendo.slice(1) : 'Trabalhando';
        const e = c.planoDe(obra)?.esteios ?? 0;
        const feito = c.valor[obra] - etapaAtual(s, obra);
        if (!indo && e > 3 && et?.gesto === Gesto.Fincar)
          return `${faz}: ${Math.min(e, Math.floor(feito * e) + 1)} de ${e}.`;
        return resto && !indo ? `${faz}. Depois ainda ${resto}.` : `${faz}.`;
      }
      default:
        return `Uma mão de cada um e ${o} fica pronta.`.replace(
          /^(.*) (o \w+) fica pronta/,
          '$1 $2 fica pronto',
        );
    }
  },
};

/** Abre a obra onde a pessoa está. */
function marcar(s: Simulacao, i: number, tipo: TipoConstrucao): number {
  const p = s.pessoas;
  const g = s.grupos[p.bando[i]];
  if (obrasDoGrupo(s, g.id).some((k) => s.construcoes.aux[k] === tipo) && tipo === TipoConstrucao.Cerca)
    return -1;
  const naCerca = tipo === TipoConstrucao.Cerca;
  const [x, z] = naCerca ? [g.x, g.z] : [p.x[i], p.z[i]];
  // De frente para o meio do acampamento, onde fica o fogo.
  const agua = ehBarco(tipo) ? s.beiraDaAgua(x, z) : null;
  const rot = agua
    ? agua[2]
    : naCerca
      ? s.rng.entre(0, Math.PI * 2)
      : rumoAte(x, z, g.x, g.z) + s.rng.entre(-0.3, 0.3);
  const jeito = s.ordens.get(p.uid[i])?.jeito;
  const k = abrirObra(s, tipo, x, z, p.bando[i], rot, p.uid[i], 5, jeito?.tipo === tipo ? jeito : undefined);
  if (k >= 0) s.balao(p.uid[i], anunciar(s, k, tipo));
  return k;
}

/** O que a pessoa diz ao marcar o chão: de onde veio a ideia, ou o que ela tem de nova. */
function anunciar(s: Simulacao, k: number, tipo: TipoConstrucao): string {
  const plano = s.construcoes.planos.get(k);
  const uma = umaObra(tipo).split(' ')[0];
  if (plano?.novidade) return `E se eu fizer ${uma} ${nomeDaNovidade(plano.novidade, tipo)}? Vou tentar!`;
  const j = plano?.origem ? s.pessoas.indiceDoUid(plano.origem) : -1;
  if (j >= 0)
    return `Vai ser como ${/^a /.test(aObra(tipo)) ? 'a' : 'o'} de ${s.pessoas.nomes[j]}, mas do meu jeito. Quem me ajuda?`;
  return `Aqui vai ser ${umaObra(tipo)}. Quem me ajuda?`;
}

export function terminouObra(s: Simulacao, i: number, k: number, tipo: TipoConstrucao): void {
  const p = s.pessoas;
  const c = s.construcoes;
  const o = aObra(tipo);
  const autor = p.indiceDoUid(c.uid[k]);
  s.balao(p.uid[i], /^a /.test(o) ? 'Está pronta!' : 'Está pronto!');
  for (const j of s.membros[p.bando[i]] ?? []) {
    if (p.acao[j] !== Acao.Construir || p.fase[j] === Fase.Livre || dist(p.x[j], p.z[j], c.x[k], c.z[k]) > 80)
      continue;
    p.status[j] = Math.min(100, p.status[j] + 4);
    p.sentido[j] = Math.min(100, p.sentido[j] + 8);
    if (j !== i) p.ajustarRelacao(i, p.uid[j], 0.04, 0.04, 0.02);
    p.registrar(j, `${s.dataCurta()}: ajudou a erguer ${o}.`);
  }
  if (autor >= 0 && autor !== i) p.registrar(autor, `${s.dataCurta()}: viu ${o} que começou ficar de pé.`);
}

// ---------------------------------------------------------------------------
// Juntar para o monte
// ---------------------------------------------------------------------------

/** O que o povo quer ter guardado, e quanto. O primeiro que faltar é o que se busca. */
function desejos(s: Simulacao, i: number): [number, number, number][] {
  const p = s.pessoas;
  const gente = s.membros[p.bando[i]].length;
  const frio = s.estacao === 'Inverno' || s.estacao === 'Outono' ? 1.5 : 1;
  const l: [number, number, number][] = [
    [M.Galho, p.sabe(i, K.Fogo) ? (8 + gente * 0.6) * frio : 4, 0.3],
    [M.Pele, 8, 0.3],
    [M.Osso, 8, 0.2],
    [M.Fibra, p.sabe(i, K.Fiar) ? 9 : 5, p.sabe(i, K.Fiar) ? 0.2 : 0.14],
    // Um pouco do que é diferente: pode servir para alguma coisa.
    [M.Malaquita, p.sabe(i, K.Cobre) ? 6 : 2, p.sabe(i, K.Cobre) ? 0.26 : 0.09],
    [M.Estanho, p.sabe(i, K.Bronze) ? 6 : p.sabe(i, K.Cobre) ? 4 : 2, p.sabe(i, K.Bronze) ? 0.24 : 0.08],
    [M.Resina, 3, p.sabe(i, K.Cola) ? 0.14 : 0.08],
    [M.Carvao, p.sabe(i, K.Forno) ? 8 : 2, p.sabe(i, K.Forno) ? 0.24 : 0.07],
    [M.Barro, p.sabe(i, K.Tijolo) ? 9 : 2, p.sabe(i, K.Tijolo) ? 0.2 : 0.06],
    [M.Palha, 2, 0.05],
  ];
  if (p.sabe(i, K.Ferramenta)) l.push([M.Silex, 4, 0.16], [M.Tronco, 1, 0.07]);
  if (p.sabe(i, K.Ferro)) l.push([M.Ocre, 10, 0.26]);
  else if (p.sabe(i, K.Pintura) || p.sabe(i, K.Ritual)) l.push([M.Ocre, 3, 0.1]);
  if (p.sabe(i, K.Vidro)) l.push([M.Areia, 6, 0.2]);
  if (p.sabe(i, K.Papel)) l.push([M.Palha, 8, 0.16]);
  if (p.sabe(i, K.Muralha) || p.sabe(i, K.Templo)) l.push([M.Pedra, 12, 0.14]);
  return l;
}

/** O que a pessoa saiu para buscar porque precisa para uma tentativa, ou -1. */
const paraTentar = (s: Simulacao, i: number): number => s.ordens.get(s.pessoas.uid[i])?.passo?.buscar ?? -1;

/** O desejo mais urgente: [material, quanto falta de 0 a 1 vezes a importância]. */
function maiorDesejo(s: Simulacao, i: number): [number, number] {
  const mandado = paraTentar(s, i);
  if (mandado >= 0) return [mandado, 1];
  const d = deposito(s, s.pessoas.bando[i]);
  let melhor: [number, number] = [-1, 0];
  for (const [m, alvo, peso] of desejos(s, i)) {
    if (
      (s.semFonte.get(s.pessoas.bando[i] * 64 + m) ?? 0) > s.tempo &&
      m !== M.Pele &&
      m !== M.Osso &&
      m !== M.Carvao
    )
      continue;
    const v = Math.max(0, 1 - s.construcoes.quantos(d, m) / alvo) * peso;
    if (v > melhor[1]) {
      if (
        (m === M.Pele || m === M.Osso) &&
        s.construcoes.maisProxima(TipoConstrucao.Carcaca, s.pessoas.x[i], s.pessoas.z[i], 200, (k) => {
          return s.construcoes.quantos(k, m) >= 1;
        }) < 0
      )
        continue;
      if (m === M.Carvao && s.construcoes.quantos(s.fogueiraDoGrupo(s.pessoas.bando[i], true), m) < 2)
        continue;
      melhor = [m, v];
    }
  }
  return melhor;
}

export const juntar: DefAcao = {
  nome: ['Juntando material', 'Juntando material'],
  idadeMin: 6,
  imitavel: true,
  pontuar: (s, i) => {
    const p = s.pessoas;
    const g = s.grupos[p.bando[i]];
    if (dist(g.x, g.z, p.x[i], p.z[i]) > 320 && paraTentar(s, i) < 0) return IMPOSSIVEL;
    if (p.carga[i]) return 0.55;
    if (precisaParar(s, i)) return IMPOSSIVEL;
    const [m, v] = maiorDesejo(s, i);
    if (m < 0) return IMPOSSIVEL;
    return v + p.traco(i, T.Conscienciosidade) * 0.18 - p.traco(i, T.Preguica) * 0.22;
  },
  iniciar: (s, i) => {
    const p = s.pessoas;
    if (p.carga[i]) return irGuardar(s, i);
    const [m] = maiorDesejo(s, i);
    if (m < 0) return false;
    const a = acharFonte(s, i, m, false, paraTentar(s, i) >= 0);
    if (!a || (a.k >= 0 && s.construcoes.tipo[a.k] === TipoConstrucao.Deposito)) {
      // O mais perto é o próprio monte: hoje não vale a pena.
      return false;
    }
    irBuscar(s, i, m, a);
    return true;
  },
  chegar: (s, i) => {
    if (s.pessoas.tarefa[i] === Tarefa.Guardar) return fazerAqui(s, i, 2);
    if (!chegarNaFonte(s, i)) terminar(s, i);
  },
  fazer: (s, i, dt) => {
    const p = s.pessoas;
    if (p.tarefa[i] !== Tarefa.Guardar) {
      const r = colher(s, i, dt);
      if (r !== 'fazendo' && (r === 'falhou' || !irGuardar(s, i))) terminar(s, i);
      return;
    }
    p.visual[i] = Visual.Agachado;
    p.timer[i] -= dt;
    if (p.timer[i] > 0) return;
    guardarCarga(s, i);
    p.status[i] = Math.min(100, p.status[i] + 1);
    terminar(s, i);
  },
  pensar: (s, i, indo) => {
    const p = s.pessoas;
    const m = p.material[i];
    if (p.tarefa[i] === Tarefa.Guardar)
      return m === M.Galho ? 'Lenha para as noites que vêm.' : 'Isso ainda vai servir para alguma coisa.';
    if (paraTentar(s, i) === m) return `Preciso de ${MATERIAIS[m].varios} para o que quero tentar.`;
    if (!indo)
      return m === M.Pele ? 'Uma pele boa. Não vou deixar para as moscas.' : 'Mais um pouco e chega.';
    return m === M.Galho
      ? 'O fogo come muito galho. Vou buscar mais.'
      : `Estamos com pouc${MATERIAIS[m].feminino ? 'as' : 'os'} ${MATERIAIS[m].varios}.`;
  },
};

// ---------------------------------------------------------------------------
// Fogo e pedra
// ---------------------------------------------------------------------------

/** Segundos que cada galho mantém o fogo aceso. */
const QUEIMA = 85;

/** Anda até a fogueira do povo, com a lenha que tiver nas mãos. */
function irAoFogo(s: Simulacao, i: number): boolean {
  const p = s.pessoas;
  const g = s.grupos[p.bando[i]];
  const f = s.fogueiraDoGrupo(p.bando[i], true);
  const [x, z] = f >= 0 ? [s.construcoes.x[f], s.construcoes.z[f]] : [g.x, g.z];
  p.tarefa[i] = Tarefa.Entregar;
  irPara(s, i, x + 1.2, z + 1.2, 1.6);
  return true;
}

export const fazerFogo: DefAcao = {
  nome: ['Buscando lenha', 'Cuidando do fogo'],
  idadeMin: 10,
  pontuar: (s, i) => {
    const p = s.pessoas;
    if (!p.sabe(i, K.Fogo)) return IMPOSSIVEL;
    const g = s.grupos[p.bando[i]];
    if (dist(g.x, g.z, p.x[i], p.z[i]) > 250) return IMPOSSIVEL;
    const f = s.fogueiraDoGrupo(p.bando[i]);
    if (f >= 0 && s.construcoes.valor[f] > 200) return IMPOSSIVEL;
    const anoitecendo = s.hora > 17 || s.hora < 6;
    return (
      (anoitecendo ? 0.55 : 0.12) +
      falta(p.calor[i]) * 0.7 +
      p.crenca(i, C.FogoSagrado) * 0.3 +
      p.traco(i, T.Conscienciosidade) * 0.2 +
      (s.estacao === 'Inverno' ? 0.2 : 0)
    );
  },
  iniciar: (s, i) => {
    const p = s.pessoas;
    if (p.carga[i] === M.Galho + 1) return irAoFogo(s, i);
    if (p.carga[i]) guardarCarga(s, i);
    const a = acharFonte(s, i, M.Galho);
    // No escuro ninguém vai longe atrás de lenha: queima o que houver em volta.
    if (!a || (s.ehNoite && a.custo > 90)) return irAoFogo(s, i);
    irBuscar(s, i, M.Galho, a);
    return true;
  },
  chegar: (s, i) => {
    if (s.pessoas.tarefa[i] === Tarefa.Entregar) return fazerAqui(s, i, 10);
    if (!chegarNaFonte(s, i)) irAoFogo(s, i);
  },
  fazer: (s, i, dt) => {
    const p = s.pessoas;
    if (p.tarefa[i] !== Tarefa.Entregar) {
      if (colher(s, i, dt) !== 'fazendo') irAoFogo(s, i);
      return;
    }
    p.visual[i] = Visual.Agachado;
    p.timer[i] -= dt;
    if (p.timer[i] > 0) return;
    const g = s.grupos[p.bando[i]];
    let f = s.fogueiraDoGrupo(p.bando[i], true);
    if (f < 0) f = s.erguer(TipoConstrucao.Fogueira, g.x, g.z, p.bando[i], 0);
    if (f >= 0) {
      const lenha = p.carga[i] === M.Galho + 1 ? p.cargaQtd[i] : 0;
      if (lenha) p.carga[i] = p.cargaQtd[i] = 0;
      const apagada = s.construcoes.valor[f] <= 0;
      // Sem lenha, folha seca e graveto em volta dão um fogo curto.
      s.construcoes.valor[f] = Math.min(900, s.construcoes.valor[f] + Math.max(170, lenha * QUEIMA));
      if (apagada) s.construcoes.mudouNaTela();
      // Debaixo da cinza fica o carvão da lenha de ontem.
      if (lenha) s.construcoes.mexer(f, M.Carvao, 1, 8);
    }
    p.status[i] = Math.min(100, p.status[i] + 3);
    // Fogueira perto do rio: o barro em volta endurece.
    if (s.campoAgua.distanciaEm(p.x[i], p.z[i]) < 60) experiencia(s, i, K.Ceramica, 0.02);
    terminar(s, i);
  },
  pensar: (s, i, indo) =>
    s.pessoas.tarefa[i] !== Tarefa.Entregar
      ? 'O fogo está pedindo lenha. Vou buscar uns galhos.'
      : indo
        ? 'A noite vem aí. Precisamos de fogo.'
        : s.pessoas.crenca(i, C.FogoSagrado) > 0.4
          ? 'O fogo sagrado não pode apagar.'
          : 'Mais lenha no fogo.',
};

const LAMINA_DE: Partial<Record<number, [Lamina, string]>> = {
  [M.Cobre]: [Lamina.Cobre, 'cobre'],
  [M.Bronze]: [Lamina.Bronze, 'bronze'],
  [M.Ferro]: [Lamina.Ferro, 'ferro'],
};

/** O metal guardado com que a pessoa sabe fazer uma lâmina melhor que a dela, ou -1. */
function metalPara(s: Simulacao, i: number): M | -1 {
  const p = s.pessoas;
  const d = deposito(s, p.bando[i]);
  for (const [k, m, l] of [
    [K.Ferro, M.Ferro, Lamina.Ferro],
    [K.Bronze, M.Bronze, Lamina.Bronze],
    [K.Cobre, M.Cobre, Lamina.Cobre],
  ] as const)
    if (p.sabe(i, k) && p.lamina[i] < l && (p.carga[i] === m + 1 || s.construcoes.quantos(d, m) >= 1))
      return m;
  return -1;
}

/** O que falta para a próxima ferramenta: primeiro a lasca; para a lança, um cabo. */
function irAtrasDaFerramenta(s: Simulacao, i: number): void {
  const p = s.pessoas;
  const metal = metalPara(s, i);
  const quer: M[] = metal >= 0 ? [metal as M] : p.ferramenta[i] ? [M.Galho] : [M.Silex, M.Pedra];
  if (p.carga[i] && !quer.includes(p.carga[i] - 1)) guardarCarga(s, i);
  if (!p.carga[i])
    for (const m of quer) {
      const a = acharFonte(s, i, m);
      if (a) return irBuscar(s, i, m, a);
    }
  lascar(s, i);
}

/** Ao lado do monte e com resina guardada, a ponta sai colada além de amarrada. */
function colar(s: Simulacao, i: number): void {
  const p = s.pessoas;
  const d = deposito(s, p.bando[i]);
  const c = s.construcoes;
  if (p.lamina[i] || !p.sabe(i, K.Cola) || c.quantos(d, M.Resina) < 1) return;
  if (dist(c.x[d], c.z[d], p.x[i], p.z[i]) > 12) return;
  c.mexer(d, M.Resina, -1);
  c.versao++;
  p.lamina[i] = Lamina.Colada;
}

function lascar(s: Simulacao, i: number): void {
  s.pessoas.tarefa[i] = Tarefa.Trabalhar;
  fazerAqui(s, i, 15);
}

export const fazerFerramenta: DefAcao = {
  nome: ['Buscando com que fazer uma ferramenta', 'Fazendo uma ferramenta'],
  idadeMin: 10,
  pontuar: (s, i) => {
    const p = s.pessoas;
    if (!p.sabe(i, K.Ferramenta) || s.ehNoite) return IMPOSSIVEL;
    const meta = p.sabe(i, K.Lanca) ? 2 : 1;
    if (p.ferramenta[i] >= meta && !(noAcampamento(s, i, 80) && metalPara(s, i) >= 0)) return IMPOSSIVEL;
    return 0.3 + p.traco(i, T.Conscienciosidade) * 0.2 + p.traco(i, T.Coragem) * 0.1;
  },
  iniciar: (s, i) => {
    irAtrasDaFerramenta(s, i);
    return true;
  },
  chegar: (s, i) => {
    if (s.pessoas.tarefa[i] === Tarefa.Guardar) return fazerAqui(s, i, 2);
    if (!chegarNaFonte(s, i)) lascar(s, i);
  },
  fazer: (s, i, dt) => {
    const p = s.pessoas;
    if (p.tarefa[i] === Tarefa.Guardar) {
      p.timer[i] -= dt;
      if (p.timer[i] > 0) return;
      guardarCarga(s, i);
      return terminar(s, i);
    }
    if (p.tarefa[i] !== Tarefa.Trabalhar) {
      if (colher(s, i, dt) !== 'fazendo') lascar(s, i);
      return;
    }
    p.visual[i] = Visual.Agachado;
    p.timer[i] -= dt;
    if (p.timer[i] > 0) return;
    const metal = LAMINA_DE[p.carga[i] - 1];
    // Gasta uma peça; o que sobra fica com ela.
    if (p.carga[i] && --p.cargaQtd[i] <= 0) p.carga[i] = p.cargaQtd[i] = 0;
    if (metal) {
      p.lamina[i] = metal[0];
      p.ferramenta[i] = p.sabe(i, K.Lanca) ? 2 : 1;
      p.status[i] = Math.min(100, p.status[i] + 5);
      p.registrar(i, `${s.dataCurta()}: fez uma lâmina de ${metal[1]}.`);
      return void (irGuardar(s, i) || terminar(s, i));
    }
    p.ferramenta[i] = Math.min(p.sabe(i, K.Lanca) ? 2 : 1, p.ferramenta[i] + 1);
    colar(s, i);
    if (p.ferramenta[i] === 1) {
      experiencia(s, i, K.Fogo, 0.04); // pedra batendo em pedra solta faísca
      if (p.sabe(i, K.Lanca)) return irAtrasDaFerramenta(s, i);
    }
    terminar(s, i);
  },
  pensar: (s, i, indo) => {
    const p = s.pessoas;
    if (p.carga[i] === M.Ferro + 1 || (p.material[i] === M.Ferro && p.tarefa[i] === Tarefa.Pegar))
      return indo ? 'Ferro. Corta até osso.' : 'Esfrego na pedra molhada até o fio brilhar.';
    if (p.carga[i] === M.Bronze + 1 || (p.material[i] === M.Bronze && p.tarefa[i] === Tarefa.Pegar))
      return indo ? 'Bronze. Essa lâmina vai durar a vida toda.' : 'Bato, afio, e ele nem entorta.';
    if (p.carga[i] === M.Cobre + 1 || (p.material[i] === M.Cobre && p.tarefa[i] === Tarefa.Pegar))
      return indo ? 'Com esse cobre eu faço uma lâmina.' : 'O cobre não quebra: amassa e afia.';
    if (p.ferramenta[i])
      return p.tarefa[i] === Tarefa.Trabalhar
        ? 'Amarro bem firme a ponta neste cabo...'
        : 'Agora preciso de um galho reto para o cabo.';
    return indo ? 'Preciso de uma pedra boa para lascar.' : 'Bate, bate... quase afiada.';
  },
};
