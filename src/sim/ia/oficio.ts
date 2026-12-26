/**
 * O trabalho com as mãos, passo a passo: pensar no que falta, achar onde tem, ir buscar, trazer nos
 * braços e só então usar. As ações de construir, juntar, fazer fogo e lascar pedra usam os mesmos passos.
 */
import { Anim, NA_CANOA, NA_JANGADA, NO_VELEIRO, POTE_DE_AGUA } from '../../shared/anim';
import { Gesto, M, MATERIAIS, rochaEm } from '../../shared/materiais';
import { Bioma } from '../../shared/tipos';
import { Bem, N_FEITOS } from '../../shared/costumes';
import { K } from '../cultura/conhecimentos';
import { experiencia } from '../cultura/descobertas';
import { provaDoCodigo } from '../cultura/experimentos';
import {
  ehArvore,
  daResina,
  ehMata,
  plantaMaisPerto,
  plantaProxima,
  temFolhaLarga,
  type Arvore,
} from '../mundo/arvores';
import { ehVolta, RAIO_CERCA, RAIO_MURALHA, TipoConstrucao } from '../mundo/construcoes';
import { lugarDe } from '../../shared/lugares';
import { dist, leste, rumoAte } from '../mundo/geo';
import { cabeNaMao, deposito, ehObra, etapaAtual, etapaDe, materialDaEtapa } from '../obras';
import { Acao, Fase, Lamina, Visual } from '../pessoas/pessoas';
import type { Simulacao } from '../simulacao';
import { naJangada } from './jangada';
import { passarNoCarrinho, pegar, puxando } from './puxar';
import { fazerAqui, irPara, irParaAgua, Modo } from './util';

export const enum Tarefa {
  Nada,
  /** Tirando da natureza: mato, pedra, margem. */
  Colher,
  Derrubar,
  /** Pegando de um monte, de uma árvore caída ou de uma carcaça. */
  Pegar,
  Entregar,
  Guardar,
  Trabalhar,
  /** Indo marcar o lugar de uma obra nova. */
  Marcar,
  /** Indo até a jangada, e depois em cima dela. */
  Embarcar,
  Navegar,
  /** Indo pegar o carrinho antes de buscar algo pesado. */
  PegarCarrinho,
}

/** Até onde se vai atrás de material (m). */
const LONGE = 260;
const LONGE_AGUA = 420;
/** Segundos para derrubar uma árvore comum: com a pedra na mão, com um machado de cabo, com um de cobre e com um de bronze. */
const DERRUBAR = [38, 24, 14, 11, 8, 6];

export interface Achado {
  tarefa: Tarefa;
  x: number;
  z: number;
  /** Construção de onde se pega, ou -1. */
  k: number;
  /** Metros até lá, contando o trabalho a mais. */
  custo: number;
}

const serve = (m: number) =>
  m === M.Folha ? temFolhaLarga : m === M.Resina ? daResina : m === M.Casca ? () => false : ehMata;

/** 0 = lasca na mão, 1 = machado com cabo, 2 = de cobre, 3 = de bronze. */
const machado = (s: Simulacao, i: number): number =>
  s.pessoas.lamina[i] >= Lamina.Cobre ? s.pessoas.lamina[i] : s.pessoas.sabe(i, K.Machado) ? 1 : 0;

/** Quanto cada tipo de lâmina quebra, em relação à pedra solta. */
const QUEBRA = [1, 0.35, 0.08, 0.035, 0.02, 0.008];
/** A ferramenta pode quebrar com este golpe. */
export function gastarFerramenta(s: Simulacao, i: number, chance: number): void {
  const p = s.pessoas;
  // A que foi feita por quem entende dura mais.
  const boa = i * N_FEITOS + Bem.Ferramenta;
  const firme = p.posses[boa] > 0 ? 0.45 : 1;
  if (p.ferramenta[i] > 0 && s.rng.chance(chance * QUEBRA[p.lamina[i]] * firme))
    p.ferramenta[i] = p.lamina[i] = p.posses[boa] = 0;
}

/** O que sobrou de cada material: pele e osso ficam no bicho, carvão na fogueira, o resto na árvore caída. */
const restoDe = (m: number) =>
  m === M.Pele || m === M.Osso
    ? TipoConstrucao.Carcaca
    : m === M.Carvao
      ? TipoConstrucao.Fogueira
      : TipoConstrucao.ArvoreCaida;

/** Onde pegar um material, do jeito mais perto. */
export function acharFonte(
  s: Simulacao,
  i: number,
  m: number,
  soMonte = false,
  foraDoMonte = false,
): Achado | null {
  const p = s.pessoas;
  const c = s.construcoes;
  const [x, z] = [p.x[i], p.z[i]];
  let melhor: Achado | null = null;
  const ver = (tarefa: Tarefa, fx: number, fz: number, k: number, extra = 0) => {
    const custo = dist(fx, fz, x, z) + extra;
    if (!melhor || custo < melhor.custo) melhor = { tarefa, x: fx, z: fz, k, custo };
  };
  const dep = deposito(s, p.bando[i]);
  if (!foraDoMonte && c.quantos(dep, m) >= 1 && dist(c.x[dep], c.z[dep], x, z) < 300)
    ver(Tarefa.Pegar, c.x[dep], c.z[dep], dep);
  if (soMonte) return melhor;
  const caido = c.maisProxima(restoDe(m), x, z, 200, (k) => c.quantos(k, m) >= 1);
  if (caido >= 0) ver(Tarefa.Pegar, c.x[caido], c.z[caido], caido);
  // Já procurou há pouco e não havia nada em volta.
  const chave = p.bando[i] * 64 + m;
  const g = s.grupos[p.bando[i]];
  // Longe de casa o que se vê em volta é outra coisa.
  const viajando = foraDoMonte && dist(g.x, g.z, x, z) > 100;
  if (!viajando && (s.semFonte.get(chave) ?? 0) > s.tempo) return melhor;
  const antes = melhor;
  natureza(s, i, m, ver);
  if (melhor === antes && !viajando) s.semFonte.set(chave, s.tempo + 900);
  return melhor;
}

function natureza(
  s: Simulacao,
  i: number,
  m: number,
  ver: (t: Tarefa, x: number, z: number, k: number, extra?: number) => void,
): void {
  const p = s.pessoas;
  const [x, z] = [p.x[i], p.z[i]];
  switch (m) {
    case M.Tronco: {
      const a = p.ferramenta[i] ? arvoreParaCortar(s, x, z) : null;
      if (a) ver(Tarefa.Derrubar, a.x, a.z, -1, 30);
      return;
    }
    case M.Galho:
    case M.Folha:
    case M.Resina:
    case M.Fibra: {
      const a = plantaMaisPerto(s, x, z, LONGE, serve(m));
      if (a) ver(Tarefa.Colher, a.x, a.z, -1);
      return;
    }
    case M.Palha:
      for (let t = 0; t < 10; t++) {
        const a = s.rng.entre(0, Math.PI * 2);
        const d = s.rng.entre(12, 30 + t * 14);
        const [px, pz] = [x + Math.sin(a) * d * leste(z), z + Math.cos(a) * d];
        if (s.nav.passavel(px, pz) && s.nav.bioma(px, pz) === Bioma.Campo && s.chaoSeco(px, pz, 1))
          return ver(Tarefa.Colher, px, pz, -1);
      }
      return;
    case M.Pedra:
    case M.Silex:
    case M.Malaquita:
    case M.Estanho:
    case M.Ocre: {
      const quer = m === M.Pedra ? -1 : DENTRO.indexOf(m);
      const r = s.gradePedras.maisProximo(x, z, LONGE + 90, (k) => {
        return quer < 0 || rochaEm(s.cenario.pedras[k * 4], s.cenario.pedras[k * 4 + 1]) === quer;
      });
      const pedras = s.cenario.pedras;
      if (r >= 0) ver(Tarefa.Colher, pedras[r * 4], pedras[r * 4 + 1], -1);
      return;
    }
    case M.Areia:
    case M.Barro: {
      const d = s.campoAgua.distanciaEm(x, z);
      if (d < LONGE_AGUA) ver(Tarefa.Colher, x, z, -1, d);
      return;
    }
  }
}

/** O material que sai de cada tipo de rocha (na ordem de Rocha). */
const DENTRO: number[] = [M.Pedra, M.Silex, M.Ocre, M.Malaquita, M.Estanho];

/** Ninguém derruba árvore que dá comida. */
function arvoreParaCortar(s: Simulacao, x: number, z: number): Arvore | null {
  return plantaMaisPerto(s, x, z, LONGE, (planta, fruta) => ehArvore(planta) && !fruta);
}

/** O material que dá para tirar daqui, sem andar (para quem está num corpo). */
export function materialNoLugar(s: Simulacao, i: number, m: number, beira: boolean): Achado | null {
  const p = s.pessoas;
  const c = s.construcoes;
  const [x, z] = [p.x[i], p.z[i]];
  const achado = (tarefa: Tarefa, fx: number, fz: number, k = -1): Achado => ({
    tarefa,
    x: fx,
    z: fz,
    k,
    custo: 0,
  });
  for (const t of [restoDe(m), TipoConstrucao.Deposito]) {
    const k = c.maisProxima(t, x, z, 3.4, (q) => c.quantos(q, m) >= 1);
    if (k >= 0) return achado(Tarefa.Pegar, c.x[k], c.z[k], k);
  }
  switch (m) {
    case M.Tronco: {
      const a = p.ferramenta[i] ? plantaProxima(s, x, z, 2.4, ehArvore) : null;
      return a && achado(Tarefa.Derrubar, a.x, a.z);
    }
    case M.Galho:
    case M.Folha:
    case M.Resina:
    case M.Fibra: {
      const a = plantaProxima(s, x, z, 2.6, serve(m));
      return a && achado(Tarefa.Colher, a.x, a.z);
    }
    case M.Palha:
      return s.nav.bioma(x, z) === Bioma.Campo ? achado(Tarefa.Colher, x, z + 0.01) : null;
    case M.Areia:
    case M.Barro:
      return beira ? achado(Tarefa.Colher, x, z) : null;
    case M.Pedra:
    case M.Silex:
    case M.Malaquita:
    case M.Estanho:
    case M.Ocre: {
      const r = s.gradePedras.maisProximo(x, z, 4);
      if (r < 0) return null;
      const [px, pz] = [s.cenario.pedras[r * 4], s.cenario.pedras[r * 4 + 1]];
      return m === DENTRO[rochaEm(px, pz)] || m === M.Pedra ? achado(Tarefa.Colher, px, pz) : null;
    }
  }
  return null;
}

/** Vai até onde está o material. */
export function irBuscar(s: Simulacao, i: number, m: number, a: Achado): void {
  const p = s.pessoas;
  p.tarefa[i] = a.tarefa;
  p.material[i] = m;
  p.fonte[i] = a.k;
  p.fonteX[i] = a.x;
  p.fonteZ[i] = a.z;
  // Longe e pesado: melhor ir com o carrinho.
  const doMonte = a.k >= 0 && s.construcoes.tipo[a.k] === TipoConstrucao.Deposito;
  if (!doMonte && passarNoCarrinho(s, i, m, a.custo)) return;
  irAteAFonte(s, i, m, a);
}

/** Já com o carrinho na mão, segue para onde ia. */
export function pegarCarrinho(s: Simulacao, i: number): void {
  const p = s.pessoas;
  pegar(s, i, p.alvoPessoa[i]);
  p.alvoPessoa[i] = -1;
  const [k, m] = [p.fonte[i], p.material[i]];
  p.tarefa[i] = k >= 0 ? Tarefa.Pegar : m === M.Tronco ? Tarefa.Derrubar : Tarefa.Colher;
  irAteAFonte(s, i, m, { tarefa: p.tarefa[i], x: p.fonteX[i], z: p.fonteZ[i], k, custo: 0 });
}

function irAteAFonte(s: Simulacao, i: number, m: number, a: Achado): void {
  const p = s.pessoas;
  if ((m === M.Barro || m === M.Areia) && a.k < 0) return irParaAgua(s, i);
  // Para ao lado do tronco ou da pedra, do lado de quem vem.
  const r = rumoAte(a.x, a.z, p.x[i], p.z[i]);
  const d =
    a.tarefa === Tarefa.Pegar ? 1.6 : m === M.Palha ? 0 : DENTRO.includes(m) && m !== M.Ocre ? 1.9 : 1.1;
  irPara(s, i, a.x + Math.sin(r) * d * leste(a.z), a.z + Math.cos(r) * d, 0.7);
}

/** Chegou aonde está o material: vira para ele e começa a tirar. Falso se ele já não está lá. */
export function chegarNaFonte(s: Simulacao, i: number): boolean {
  const p = s.pessoas;
  const c = s.construcoes;
  const m = p.material[i];
  let segundos = MATERIAIS[m].juntar;
  if (p.tarefa[i] === Tarefa.Pegar) {
    if (!c.ativo[p.fonte[i]] || c.quantos(p.fonte[i], m) < 1) return false;
    segundos = c.tipo[p.fonte[i]] === TipoConstrucao.Deposito ? 3 : segundos * 0.7;
  } else if (m === M.Barro || m === M.Areia) {
    const beira = s.beiraDaAgua(p.x[i], p.z[i]);
    if (beira && p.modo[i] === Modo.CampoAgua && dist(beira[0], beira[1], p.x[i], p.z[i]) > 0.8) {
      irPara(s, i, beira[0], beira[1], 0.4);
      return true;
    }
    if (beira) p.rumo[i] = beira[2];
    fazerAqui(s, i, segundos);
    return true;
  } else if (p.tarefa[i] === Tarefa.Derrubar) {
    const a = plantaProxima(s, p.fonteX[i], p.fonteZ[i], 1.5, ehArvore);
    if (!a) return false;
    segundos = DERRUBAR[machado(s, i)] * (0.6 + a.tam * 0.5) * (p.idade[i] < 15 ? 1.4 : 1);
  }
  p.rumo[i] = rumoAte(p.x[i], p.z[i], p.fonteX[i], p.fonteZ[i]);
  fazerAqui(s, i, segundos);
  return true;
}

/** Tira o material. 'pronto' = já está nas mãos; 'falhou' = acabou antes. */
export function colher(s: Simulacao, i: number, dt: number): 'fazendo' | 'pronto' | 'falhou' {
  const p = s.pessoas;
  const c = s.construcoes;
  const m = p.material[i];
  p.visual[i] = p.tarefa[i] === Tarefa.Derrubar || m === M.Folha ? Visual.Parado : Visual.Agachado;
  p.timer[i] -= dt;
  if (p.timer[i] > 0) return 'fazendo';
  if (p.tarefa[i] === Tarefa.Derrubar) {
    const k = derrubar(s, i);
    if (k < 0) return 'falhou';
    // Corta um pedaço da árvore que acabou de cair.
    p.tarefa[i] = Tarefa.Pegar;
    p.fonte[i] = k;
    p.timer[i] = 9;
    return 'fazendo';
  }
  const cabe = cabeNaMao(s, i, m, p.sabe(i, K.Cesto));
  let n = cabe;
  if (p.tarefa[i] === Tarefa.Pegar) {
    const k = p.fonte[i];
    n = c.ativo[k] ? Math.min(cabe, Math.floor(c.quantos(k, m))) : 0;
    if (n < 1) return 'falhou';
    c.mexer(k, m, -n);
    c.versao++;
    const some = c.tipo[k] === TipoConstrucao.ArvoreCaida || c.tipo[k] === TipoConstrucao.Carcaca;
    if (some && !(c.itens.get(k) ?? []).some((v) => v >= 1)) c.remover(k);
  }
  p.carga[i] = m + 1;
  p.cargaQtd[i] = n;
  if (m === M.Tronco && !p.veiculo[i]) {
    // Pesa nos ombros, e rola sozinho quando cai.
    experiencia(s, i, K.Roda, 0.0016);
    experiencia(s, i, K.Canoa, 0.0008);
  } else if (m === M.Fibra) experiencia(s, i, K.Fiar, 0.005);
  else if (m === M.Barro) experiencia(s, i, K.Poco, 0.0008);
  return 'pronto';
}

/** A árvore à frente da pessoa vem ao chão. Devolve a árvore caída, ou -1. */
export function derrubar(s: Simulacao, i: number): number {
  const p = s.pessoas;
  const a = plantaProxima(s, p.fonteX[i], p.fonteZ[i], 1.5, ehArvore);
  if (!a) return -1;
  s.derrubadas.set(a.chave, s.tempo);
  // Cai para o lado oposto ao de quem cortou, mais ou menos.
  const rumo = rumoAte(p.x[i], p.z[i], a.x, a.z) + s.rng.entre(-0.5, 0.5);
  const c = s.construcoes;
  const k = c.criar(TipoConstrucao.ArvoreCaida, a.x, a.z, -1, 0, rumo, p.uid[i]);
  if (k < 0) return -1;
  c.aux[k] = a.planta;
  c.acabamento[k] = Math.round(a.tam * 100);
  c.mexer(k, M.Tronco, Math.max(1, Math.round(1 + a.tam * 1.8)));
  c.mexer(k, M.Galho, Math.round(9 * a.tam));
  c.mexer(k, M.Casca, Math.round(4 * a.tam));
  if (temFolhaLarga(a.planta)) c.mexer(k, M.Folha, Math.round(9 * a.tam));
  p.energia[i] = Math.max(0, p.energia[i] - 2);
  // Machado de pedra não dura para sempre.
  gastarFerramenta(s, i, 0.06);
  return k;
}

/** Está cansada, com fome, com sede, ou já é noite: o trabalho fica para depois. */
export function precisaParar(s: Simulacao, i: number): boolean {
  const p = s.pessoas;
  return (
    s.ehNoite ||
    p.agua[i] < 35 ||
    p.comida[i] < 28 ||
    p.energia[i] < 18 ||
    p.calor[i] < 14 ||
    p.saude[i] < 25 ||
    p.medo[i] > 0.7
  );
}

/** Quanto de um material já vem a caminho desta obra nos braços (ou nos planos) dos outros. */
export function aCaminho(s: Simulacao, i: number, obra: number, m: number): number {
  const p = s.pessoas;
  let n = 0;
  for (const j of s.membros[p.bando[i]] ?? []) {
    if (j === i || p.acao[j] !== Acao.Construir || p.alvoRecurso[j] !== obra || p.fase[j] === Fase.Livre)
      continue;
    if (p.carga[j] === m + 1) n += p.cargaQtd[j];
    else if (p.material[j] === m && p.tarefa[j] >= Tarefa.Colher && p.tarefa[j] <= Tarefa.Pegar)
      n += cabeNaMao(s, j, m, false);
  }
  return n;
}

/** Quantos estão com as mãos na obra agora. */
export function trabalhando(s: Simulacao, g: number, obra: number): number {
  const p = s.pessoas;
  let n = 0;
  for (const j of s.membros[g] ?? [])
    if (
      p.acao[j] === Acao.Construir &&
      p.alvoRecurso[j] === obra &&
      p.tarefa[j] === Tarefa.Trabalhar &&
      p.fase[j] !== Fase.Livre
    )
      n++;
  return n;
}

/** Vai até a beira da obra, num ponto qualquer em volta. */
export function irAObra(s: Simulacao, i: number, k: number, tarefa: Tarefa): void {
  const p = s.pessoas;
  const c = s.construcoes;
  const r = Math.min(3.4, c.raioDe(k) * 0.8) + (tarefa === Tarefa.Entregar ? 0.8 : 0.2);
  // Do lado em que já está, com um pouco de folga para não ficarem todos no mesmo ponto.
  const a = rumoAte(c.x[k], c.z[k], p.x[i], p.z[i]) + s.rng.entre(-1.3, 1.3);
  p.tarefa[i] = tarefa;
  // A cerca é grande: cada um cuida de um pedaço da volta.
  const raio = ehVolta(c.aux[k]) ? (c.aux[k] === TipoConstrucao.Cerca ? RAIO_CERCA : RAIO_MURALHA) + 0.8 : r;
  irPara(s, i, c.x[k] + Math.sin(a) * raio * leste(c.z[k]), c.z[k] + Math.cos(a) * raio, 0.9);
}

export function olharParaObra(s: Simulacao, i: number, k: number): void {
  const p = s.pessoas;
  if (ehObra(s, k)) p.rumo[i] = rumoAte(p.x[i], p.z[i], s.construcoes.x[k], s.construcoes.z[k]);
}

const GESTOS: Record<number, Anim> = {
  [Gesto.Fincar]: Anim.Martelar,
  [Gesto.Trancar]: Anim.Trancar,
  [Gesto.Barrear]: Anim.Barrear,
  [Gesto.Cobrir]: Anim.Cobrir,
  [Gesto.Assentar]: Anim.Colher,
  [Gesto.Entalhar]: Anim.Entalhar,
  [Gesto.Cavar]: Anim.Cavar,
};

/** O gesto de cada jeito de testar, na ordem de Jeito. */
const GESTO_DA_PROVA: Anim[] = [Anim.Lascar, Anim.Trancar, Anim.Colher, Anim.Colher, Anim.Barrear];

/** O gesto de fazer cada bem, na ordem de Bem. */
const GESTO_DO_BEM: Anim[] = [
  Anim.Lascar,
  Anim.Barrear,
  Anim.Trancar,
  Anim.Trancar,
  Anim.Martelar,
  Anim.Entalhar,
];

/** O que as mãos de quem trabalha estão fazendo, para a tela animar. */
export function animDoTrabalho(s: Simulacao, i: number): Anim {
  const p = s.pessoas;
  if (p.fase[i] === Fase.Indo) return puxando(s, i) >= 0 ? Anim.Puxar : p.carga[i] ? Anim.Levar : Anim.Nada;
  if (p.fase[i] === Fase.Livre) return Anim.Nada;
  const a = p.acao[i];
  if (a === Acao.Experimentar && p.tarefa[i] === Tarefa.Trabalhar)
    return GESTO_DA_PROVA[provaDoCodigo(p.alvoRecurso[i]).jeito];
  if (p.tarefa[i] === Tarefa.Trabalhar) {
    if (a === Acao.Fundir) return Anim.AcenderFogo;
    if (a === Acao.Fiar) return Anim.Fiar;
    if (a === Acao.Tecer) return Anim.Tecer;
    if (a === Acao.Moer) return Anim.Moer;
    if (a === Acao.Trabalhar)
      return p.alvoRecurso[i] >= 1 << 20
        ? Anim.Cavar
        : (lugarDe(s.construcoes.tipo[p.alvoRecurso[i]])?.trabalho?.anim ?? Anim.Colher);
  }
  switch (p.tarefa[i]) {
    case Tarefa.Derrubar:
      return Anim.Derrubar;
    case Tarefa.Colher:
      return p.material[i] === M.Barro || p.material[i] === M.Areia
        ? Anim.Cavar
        : p.material[i] === M.Folha
          ? Anim.Cobrir
          : DENTRO.includes(p.material[i])
            ? Anim.Lascar
            : Anim.Colher;
    case Tarefa.Pegar:
      return p.material[i] === M.Tronco ? Anim.Martelar : Anim.Colher;
    case Tarefa.Trabalhar:
      if (a === Acao.FazerBem) return GESTO_DO_BEM[p.alvoRecurso[i]] ?? Anim.Entalhar;
      if (a === Acao.FazerFerramenta) return p.ferramenta[i] ? Anim.Trancar : Anim.Lascar;
      return GESTOS[etapaDe(s, p.alvoRecurso[i])?.gesto ?? Gesto.Fincar];
    case Tarefa.Entregar:
      return a === Acao.FazerFogo ? Anim.AcenderFogo : Anim.Colher;
    case Tarefa.Marcar:
      return Anim.Cavar;
  }
  return Anim.Colher;
}

const barcoDe = (s: Simulacao, i: number): number => {
  const tipo = s.construcoes.tipo[s.pessoas.fonte[i]];
  return tipo === TipoConstrucao.Veleiro ? NO_VELEIRO : tipo === TipoConstrucao.Canoa ? NA_CANOA : NA_JANGADA;
};

/** O material que aparece nas mãos (material + 1; 0 = nenhum). */
export function materialNasMaos(s: Simulacao, i: number, a: Anim): number {
  const p = s.pessoas;
  if (p.acao[i] === Acao.Regar && p.tarefa[i] === Tarefa.Entregar) return POTE_DE_AGUA;
  if (a === Anim.Levar || a === Anim.Puxar) return p.carga[i];
  if (a === Anim.Pescar || a === Anim.Remar) return naJangada(s, i) ? barcoDe(s, i) : 0;
  // A lâmina: de cobre, de pedra com cabo, ou só a pedra na mão.
  if (a === Anim.Derrubar)
    return [0, M.Silex + 1, M.Cobre + 1, M.Bronze + 1, M.Ferro + 1, M.Ferro + 1][machado(s, i)];
  if (a === Anim.Lanca)
    return p.lamina[i] < Lamina.Cobre
      ? 0
      : [M.Cobre, M.Bronze, M.Ferro, M.Ferro][p.lamina[i] - Lamina.Cobre] + 1;
  if (p.acao[i] === Acao.Experimentar && p.tarefa[i] === Tarefa.Trabalhar) return p.carga[i];
  if (p.tarefa[i] !== Tarefa.Trabalhar || p.acao[i] !== Acao.Construir) return 0;
  const obra = p.alvoRecurso[i];
  const m = ehObra(s, obra) ? materialDaEtapa(s, obra, etapaAtual(s, obra)) : -1;
  return m >= 0 ? m + 1 : 0;
}
