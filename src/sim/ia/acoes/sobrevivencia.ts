import { dist, dist2, leste, rumoAte } from '../../mundo/geo';
import type { Simulacao } from '../../simulacao';
import { Acao, Fase, Lamina, Visual } from '../../pessoas/pessoas';
import { T } from '../../pessoas/tracos';
import { K } from '../../cultura/conhecimentos';
import { C } from '../../cultura/crencas';
import { Bioma } from '../../../shared/tipos';
import { M } from '../../../shared/materiais';
import { Bem, Co, N_FEITOS } from '../../../shared/costumes';
import { segue } from '../../cultura/costumes';
import { lugarDe } from '../../../shared/lugares';
import { efeitosDe, ehMoradia, portaDo, vagaDo } from '../../../shared/plano';
import { raioDoPovo } from '../../mundo/urbe';
import { guardarCarga } from '../../obras';
import { TipoConstrucao } from '../../mundo/construcoes';
import { ANIMAIS, TipoAnimal } from '../../mundo/animais';
import { embarcar, irAJangada, jangadaLivre, navegar, pescandoNoMeio } from '../jangada';
import { gastarFerramenta, Tarefa } from '../oficio';
import { FORRAGEIO_ESTACAO } from '../../mundo/recursos';
import { type DefAcao, falta, frase, IMPOSSIVEL } from './tipos';
import { experiencia } from '../../cultura/descobertas';
import {
  fazerAqui,
  irAoAnimal,
  irPara,
  irParaAcampamento,
  irParaAgua,
  Modo,
  pontoPerto,
  terminar,
} from '../util';

const RAIO_FRUTA = 130;

/** Procura fruta perto, evitando onde já ficou travado. */
function frutaPerto(s: Simulacao, i: number, raio = RAIO_FRUTA): number {
  const p = s.pessoas;
  const fx = p.falhaX[i];
  const fz = p.falhaZ[i];
  return s.recursos.grade.maisProximo(
    p.x[i],
    p.z[i],
    raio,
    (k) => s.recursos.frutos[k] >= 1 && dist2(s.recursos.x[k], s.recursos.z[k], fx, fz) > 900,
  );
}

function irAFruta(s: Simulacao, i: number, f: number): void {
  const a = s.rng.entre(0, Math.PI * 2);
  s.pessoas.alvoRecurso[i] = f;
  irPara(
    s,
    i,
    s.recursos.x[f] + Math.sin(a) * 1.8 * leste(s.recursos.z[f]),
    s.recursos.z[f] + Math.cos(a) * 1.8,
  );
}

/** Colhe uma fruta da fonte f; retorna os pontos de comida obtidos (0 se acabou). */
function colherFruta(s: Simulacao, f: number): number {
  if (f < 0 || s.recursos.frutos[f] < 1) return 0;
  s.recursos.frutos[f] -= 1;
  s.recursos.mexeu(f);
  return 13;
}

/** Quanto a pessoa consegue carregar (cesto ajuda). */
export function capacidade(s: Simulacao, i: number): number {
  const p = s.pessoas;
  return (p.sabe(i, K.Cesto) ? 140 : 80) + (p.posses[i * N_FEITOS + Bem.Cesto] > 0 ? 40 : 0);
}

/** Fim de tarde e começo da noite: hora da roda em volta do fogo. */
export function horaDaRoda(s: Simulacao): boolean {
  return s.hora >= 17.5 || s.hora < 0.5;
}

/** Fogueira acesa do grupo perto do acampamento, se a pessoa estiver por perto. */
export function fogoDaRoda(s: Simulacao, i: number): number {
  const p = s.pessoas;
  const g = s.grupos[p.bando[i]];
  if (!g || dist(g.x, g.z, p.x[i], p.z[i]) > 150) return -1;
  const f = s.fogueiraDoGrupo(p.bando[i]);
  return f >= 0 && s.construcoes.valor[f] > 0 ? f : -1;
}

/** Vai sentar num lugar em volta da fogueira f. */
export function sentarNaRoda(s: Simulacao, i: number, f: number): void {
  const a = s.rng.entre(0, Math.PI * 2);
  const r = s.rng.entre(2.4, 4.2);
  irPara(
    s,
    i,
    s.construcoes.x[f] + Math.sin(a) * r * leste(s.construcoes.z[f]),
    s.construcoes.z[f] + Math.cos(a) * r,
    0.8,
  );
  s.pessoas.alvoRecurso[i] = f;
}

/** Senta ali mesmo, do lado do fogo em que a pessoa está, até se levantar. */
export function sentarNoFogo(s: Simulacao, i: number, f: number): void {
  const p = s.pessoas;
  const c = s.construcoes;
  const d = dist(p.x[i], p.z[i], c.x[f], c.z[f]);
  p.alvoRecurso[i] = f;
  if (d >= 1.6 && d <= 3.5) {
    olharPara(s, i, c.x[f], c.z[f]);
    return fazerAqui(s, i, 1e6);
  }
  const a = rumoAte(c.x[f], c.z[f], p.x[i], p.z[i]);
  irPara(s, i, c.x[f] + Math.sin(a) * 2.4 * leste(c.z[f]), c.z[f] + Math.cos(a) * 2.4, 0.5);
}

/** Já sentado: vira o rosto para o fogo. */
function olharPara(s: Simulacao, i: number, x: number, z: number): void {
  const p = s.pessoas;
  p.rumo[i] = rumoAte(p.x[i], p.z[i], x, z);
}

export const descansar: DefAcao = {
  nome: ['Descansando', 'Descansando'],
  idadeMin: 0,
  pontuar: (s, i) => {
    const p = s.pessoas;
    const base = 0.12 + p.traco(i, T.Preguica) * 0.25 + (s.ehNoite ? 0.05 : 0);
    // No fim do dia, a roda do fogo chama: comer, conversar, ficar junto.
    if (horaDaRoda(s) && fogoDaRoda(s, i) >= 0)
      return base + 0.45 + p.traco(i, T.Extroversao) * 0.15 + falta(p.companhia[i]) * 0.2;
    return base;
  },
  iniciar: (s, i) => {
    const f = horaDaRoda(s) ? fogoDaRoda(s, i) : -1;
    if (f >= 0) {
      sentarNaRoda(s, i, f);
      return true;
    }
    s.pessoas.alvoRecurso[i] = -1;
    fazerAqui(s, i, s.rng.entre(8, 30));
    return true;
  },
  chegar: (s, i) => {
    const f = s.pessoas.alvoRecurso[i];
    if (f >= 0) olharPara(s, i, s.construcoes.x[f], s.construcoes.z[f]);
    fazerAqui(s, i, s.rng.entre(40, 90));
  },
  fazer: (s, i, dt) => {
    const p = s.pessoas;
    const naRoda = p.alvoRecurso[i] >= 0;
    p.visual[i] = naRoda ? Visual.Sentado : Visual.Parado;
    p.timer[i] -= dt;
    if (naRoda) {
      p.companhia[i] = Math.min(100, p.companhia[i] + 2 * dt);
      p.seguranca[i] = Math.min(100, p.seguranca[i] + 1 * dt);
    }
    if (p.timer[i] <= 0) terminar(s, i);
  },
  pensar: (s, i, indo) => {
    if (s.pessoas.alvoRecurso[i] >= 0)
      return indo
        ? frase(s, i, [
            'O dia acabou. Vou sentar perto do fogo com os outros.',
            'Hora de voltar para a fogueira.',
          ])
        : frase(s, i, [
            'É bom ficar aqui, todo mundo junto.',
            'O fogo estala... ouço as histórias dos mais velhos.',
            'Amanhã a gente vai mais longe.',
            'Perto do fogo nenhum bicho chega.',
          ]);
    return frase(s, i, [
      'Que dia tranquilo.',
      'Só quero descansar um pouco.',
      'O vento está bom hoje.',
      'Fico olhando o céu.',
    ]);
  },
};

export const explorar: DefAcao = {
  nome: ['Explorando', 'Explorando'],
  idadeMin: 0,
  pontuar: (s, i) => {
    const p = s.pessoas;
    if (s.ehNoite) return 0.02;
    return 0.1 + falta(p.curiosidade[i]) * 0.6 * p.traco(i, T.Curiosidade) + p.traco(i, T.Abertura) * 0.08;
  },
  iniciar: (s, i) => {
    const p = s.pessoas;
    // Crianças pequenas ficam perto da mãe.
    if (p.idade[i] < 5) {
      const m = p.indiceDoUid(p.mae[i]);
      if (m >= 0) {
        irPara(s, i, p.x[m] + s.rng.entre(-4, 4), p.z[m] + s.rng.entre(-4, 4));
        return true;
      }
    }
    const g = s.grupos[p.bando[i]];
    const curioso = p.traco(i, T.Curiosidade);
    const longe = 40 + curioso * 140;
    const pt = pontoPerto(s, p.x[i], p.z[i], 20, longe);
    if (!pt) return false;
    // Os menos curiosos são puxados de volta para o acampamento.
    const puxao = 0.4 * (1 - curioso);
    irPara(s, i, pt[0] + (g.x - pt[0]) * puxao, pt[1] + (g.z - pt[1]) * puxao);
    return true;
  },
  chegar: (s, i) => {
    const p = s.pessoas;
    p.curiosidade[i] = Math.min(100, p.curiosidade[i] + 25);
    // Lembra de lugares com muita fruta.
    const f = s.recursos.grade.maisProximo(p.x[i], p.z[i], 40, (k) => s.recursos.frutos[k] >= 6);
    if (f >= 0 && s.rng.chance(0.3))
      p.lembrar(i, {
        tipo: 'comida',
        texto: 'Achei um lugar com muitas frutas.',
        x: s.recursos.x[f],
        z: s.recursos.z[f],
        forca: 0.6,
        tempo: s.tempo,
      });
    terminar(s, i);
  },
  fazer: (s, i) => terminar(s, i),
  pensar: (s, i) =>
    frase(s, i, [
      'Vou dar uma volta por aí.',
      'O que será que tem pra lá?',
      'Vou ver o que encontro.',
      'Preciso andar um pouco.',
    ]),
};

export const comer: DefAcao = {
  nome: ['Indo comer', 'Comendo'],
  idadeMin: 0,
  pontuar: (s, i) => {
    const c = s.pessoas.comida[i];
    const f = falta(c);
    return f * f * 2 + (c < 25 ? 1.2 : 0) - (c > 85 ? 1 : 0);
  },
  iniciar: (s, i) => {
    const p = s.pessoas;
    p.alvoRecurso[i] = -1;
    if (p.carregando[i] > 3) {
      fazerAqui(s, i, 3);
      return true;
    }
    const pilha = s.pilhaDoGrupo(p.bando[i], false);
    if (pilha >= 0 && s.construcoes.valor[pilha] > 5) {
      const d = dist(s.construcoes.x[pilha], s.construcoes.z[pilha], p.x[i], p.z[i]);
      if (d < 220) {
        p.alvoRecurso[i] = -10 - pilha; // marca: comer da pilha
        irPara(
          s,
          i,
          s.construcoes.x[pilha] + s.rng.entre(-2, 2),
          s.construcoes.z[pilha] + s.rng.entre(-2, 2),
        );
        return true;
      }
    }
    const f = frutaPerto(s, i, p.idade[i] < 6 ? 40 : RAIO_FRUTA);
    if (f >= 0) {
      irAFruta(s, i, f);
      return true;
    }
    p.acao[i] = Acao.Forragear;
    return forragear.iniciar(s, i, s.contexto);
  },
  chegar: (s, i) => fazerAqui(s, i, 3),
  fazer: (s, i, dt) => {
    const p = s.pessoas;
    p.visual[i] = Visual.Agachado;
    p.timer[i] -= dt;
    if (p.timer[i] > 0) return;
    p.timer[i] = 3;
    let ganho = 0;
    const r = p.alvoRecurso[i];
    if (p.carregando[i] > 0) {
      ganho = Math.min(15, p.carregando[i]);
      p.carregando[i] -= ganho;
    } else if (r <= -10) {
      const pilha = -10 - r;
      if (s.construcoes.ativo[pilha] && s.construcoes.valor[pilha] > 1) {
        ganho = Math.min(15, s.construcoes.valor[pilha]);
        s.construcoes.valor[pilha] -= ganho;
      }
    } else ganho = colherFruta(s, r);
    if (ganho > 0) {
      p.comida[i] = Math.min(100, p.comida[i] + ganho);
      // Comendo no acampamento, os restos (sementes, caroços) vão parar no chão em volta.
      if (r < 0) s.jogarSementes(p.bando[i], p.x[i], p.z[i], ganho);
      if (p.comida[i] >= 95) terminar(s, i);
    } else if (p.comida[i] < 70) {
      p.acao[i] = Acao.Forragear;
      forragear.iniciar(s, i, s.contexto);
    } else terminar(s, i);
  },
  pensar: (s, i, indo) => {
    const p = s.pessoas;
    if (!indo) return frase(s, i, ['Hmm, que bom comer.', 'Isso mata a fome.', 'Comida boa.']);
    if (p.alvoRecurso[i] <= -10) return 'Estou com fome. Vou pegar da comida guardada.';
    return frase(s, i, [
      'Estou com fome. Aquela árvore deve ter frutas.',
      'Minha barriga ronca... vou buscar frutas.',
    ]);
  },
};

export const forragear: DefAcao = {
  nome: ['Indo procurar raízes', 'Coletando raízes'],
  idadeMin: 0,
  pontuar: () => IMPOSSIVEL, // só entra como alternativa ao Comer
  iniciar: (s, i) => {
    const p = s.pessoas;
    p.acao[i] = Acao.Forragear;
    for (let t = 0; t < 12; t++) {
      const pt = pontoPerto(s, p.x[i], p.z[i], 6, 40);
      if (!pt) continue;
      const b = s.nav.bioma(pt[0], pt[1]);
      if (b === Bioma.Campo || b === Bioma.Floresta) {
        irPara(s, i, pt[0], pt[1]);
        return true;
      }
    }
    fazerAqui(s, i, s.rng.entre(12, 20));
    return true;
  },
  chegar: (s, i) => fazerAqui(s, i, s.rng.entre(12, 20)),
  fazer: (s, i, dt) => {
    const p = s.pessoas;
    p.visual[i] = Visual.Agachado;
    p.timer[i] -= dt;
    if (p.timer[i] > 0) return;
    const rend = (FORRAGEIO_ESTACAO[s.estacao] ?? 1) * s.fertilidade * (p.idade[i] < 6 ? 0.5 : 1);
    p.comida[i] = Math.min(100, p.comida[i] + 22 * rend);
    terminar(s, i);
  },
  pensar: (_s, _i, indo) =>
    indo
      ? 'Não acho frutas por perto... vou procurar raízes.'
      : 'Cavando raízes... não é muito, mas enche a barriga.',
};

/**
 * Chegou na margem pelo campo de fluxo: dá os últimos passos até a beira da água
 * (o campo para alguns metros antes) e fica de frente para ela. Retorna true se ainda vai andar.
 */
export function ateABeira(s: Simulacao, i: number): boolean {
  const p = s.pessoas;
  const beira = s.beiraDaAgua(p.x[i], p.z[i]);
  if (!beira) return false;
  if (p.modo[i] === Modo.CampoAgua && dist(beira[0], beira[1], p.x[i], p.z[i]) > 0.8) {
    irPara(s, i, beira[0], beira[1], 0.4);
    return true;
  }
  p.rumo[i] = beira[2];
  return false;
}

/** Dá para ir em linha reta de quem está em (x, z) até (tx, tz), sem rio nem paredão no meio? */
function caminhoAberto(s: Simulacao, x: number, z: number, tx: number, tz: number): boolean {
  const n = Math.ceil(dist(x, z, tx, tz) / 5);
  for (let k = 1; k < n; k++)
    if (!s.nav.passavel(x + ((tx - x) * k) / n, z + ((tz - z) * k) / n)) return false;
  return true;
}

export const beber: DefAcao = {
  nome: ['Indo beber água', 'Bebendo água'],
  idadeMin: 0,
  pontuar: (s, i) => {
    const a = s.pessoas.agua[i];
    const f = falta(a);
    return f * f * 2.2 + (a < 30 ? 1.5 : 0) - (a > 85 ? 1 : 0);
  },
  iniciar: (s, i) => {
    const p = s.pessoas;
    const c = s.construcoes;
    const rio = s.campoAgua.distanciaEm(p.x[i], p.z[i]);
    // Quem já está com muita sede não arrisca: vai pelo caminho certo, até o rio.
    const poco =
      p.agua[i] > 25 || rio === Infinity
        ? ([TipoConstrucao.Poco, TipoConstrucao.Fonte]
            .map((t) => c.maisProxima(t, p.x[i], p.z[i], Math.min(110, rio)))
            .filter((k) => k >= 0)
            .sort((a, b) => dist(c.x[a], c.z[a], p.x[i], p.z[i]) - dist(c.x[b], c.z[b], p.x[i], p.z[i]))[0] ??
          -1)
        : -1;
    p.alvoRecurso[i] = -1;
    if (poco >= 0 && caminhoAberto(s, p.x[i], p.z[i], c.x[poco], c.z[poco])) {
      p.alvoRecurso[i] = -10 - poco;
      irPara(s, i, c.x[poco], c.z[poco], 1.75);
      return true;
    }
    if (rio === Infinity) return false;
    // Todo dia o mesmo caminho atrás de água faz pensar.
    if (rio > 45) experiencia(s, i, K.Poco, 0.0006);
    irParaAgua(s, i);
    return true;
  },
  chegar: (s, i) => {
    const p = s.pessoas;
    const poco = -10 - p.alvoRecurso[i];
    if (poco >= 0) {
      olharPara(s, i, s.construcoes.x[poco], s.construcoes.z[poco]);
      return fazerAqui(s, i, 0);
    }
    if (!ateABeira(s, i)) fazerAqui(s, i, 0);
  },
  fazer: (s, i, dt) => {
    const p = s.pessoas;
    p.visual[i] = Visual.Agachado;
    p.agua[i] = Math.min(100, p.agua[i] + 30 * dt);
    if (p.agua[i] >= 100) {
      // Com fome, olhando a água, a pessoa repara nos peixes.
      if (p.comida[i] < 50) experiencia(s, i, K.Pesca, 0.02);
      terminar(s, i);
    }
  },
  pensar: (s, i, indo) =>
    indo
      ? s.pessoas.alvoRecurso[i] <= -10
        ? 'Vou tirar água do poço.'
        : frase(s, i, ['Estou com sede, vou até a água.', 'Minha boca está seca. Preciso beber.'])
      : 'Água fresca...',
};

/** Quantas vagas cabem no número que guarda a cama de alguém (casa × CAMA + vaga). */
export const CAMA = 256;
export const casaDaCama = (cama: number): number => Math.floor(cama / CAMA);

/** Ponto do lado de fora da porta da frente de uma construção. */
export function lugarDaPorta(s: Simulacao, k: number): [number, number] {
  const c = s.construcoes;
  const p = c.planoDe(k);
  const l = lugarDe(c.tipo[k]);
  return p ? noMapa(s, k, ...portaDo(p)) : l ? noMapa(s, k, 0, l.raio * 0.8 + 0.4) : [c.x[k], c.z[k]];
}

/** Um ponto medido a partir do meio da construção (a porta fica para +z), no mapa. */
function noMapa(s: Simulacao, k: number, x: number, z: number): [number, number] {
  const c = s.construcoes;
  const [sen, cos] = [Math.sin(c.rot[k]), Math.cos(c.rot[k])];
  return [c.x[k] + (x * cos + z * sen) * leste(c.z[k]), c.z[k] - x * sen + z * cos];
}

const efeitosDaCasa = (s: Simulacao, k: number) => {
  const c = s.construcoes;
  const l = lugarDe(c.tipo[k]);
  if (l?.vagas) return { vagas: l.vagas, calor: l.calor ?? 24 };
  const p = ehMoradia(c.tipo[k]) ? c.planoDe(k) : undefined;
  return p && efeitosDe(p, c.tipo[k]);
};

/** Quanto a casa em que a pessoa dorme esquenta. Com o teto furado, bem menos. */
export function calorDaCama(s: Simulacao, i: number): number {
  const cama = s.cama[i];
  const e = cama >= 0 ? efeitosDaCasa(s, casaDaCama(cama)) : undefined;
  if (!e) return 0;
  return e.calor * (1 - Math.min(0.6, Math.max(0, s.construcoes.dano[casaDaCama(cama)] - 1) * 0.5));
}

/** Vagas ocupadas de uma casa, por quem já está dormindo nela. */
function ocupadas(s: Simulacao, i: number, casa: number): Set<number> {
  const p = s.pessoas;
  const m = new Set<number>();
  for (const j of s.membros[p.bando[i]] ?? []) {
    if (j === i || p.acao[j] !== Acao.Dormir || s.cama[j] < 0) continue;
    if (casaDaCama(s.cama[j]) === casa) m.add(s.cama[j] % CAMA);
  }
  return m;
}

function vagaLivre(s: Simulacao, i: number, casa: number): number {
  const n = efeitosDaCasa(s, casa)?.vagas ?? 0;
  const m = ocupadas(s, i, casa);
  for (let v = 0; v < n; v++) if (!m.has(v)) return v;
  return -1;
}

/** Casa onde está dormindo (ou indo dormir) alguém da família, se for do mesmo grupo. */
function casaDaFamilia(s: Simulacao, i: number): number {
  const p = s.pessoas;
  const parentes = [p.parceiro[i], p.idade[i] < 14 ? p.mae[i] : 0, p.idade[i] < 14 ? p.pai[i] : 0];
  for (const u of parentes) {
    if (!u) continue;
    const j = p.indiceDoUid(u);
    if (j < 0 || p.bando[j] !== p.bando[i] || p.acao[j] !== Acao.Dormir || s.cama[j] < 0) continue;
    return casaDaCama(s.cama[j]);
  }
  return -1;
}

/**
 * Escolhe uma vaga num abrigo do grupo: primeiro junto da família, depois a cabana
 * mais perto com lugar. Devolve casa * CAMA + vaga, ou -1 se não houver lugar.
 */
function escolherCama(s: Simulacao, i: number): number {
  const p = s.pessoas;
  const g = s.grupos[p.bando[i]];
  const c = s.construcoes;
  const fam = casaDaFamilia(s, i);
  if (fam >= 0 && c.ativo[fam]) {
    const v = vagaLivre(s, i, fam);
    if (v >= 0) return fam * CAMA + v;
  }
  let melhor = -1;
  const raio = raioDoPovo(s, g.id);
  let melhorD = Math.max(45, raio) ** 2;
  // Até 83 m: a casa firme vale como se estivesse a pouco mais da metade disso.
  c.perto(g.x, g.z, Math.max(83, raio + 10), (k, d2) => {
    if (c.grupo[k] !== p.bando[i]) return;
    const e = efeitosDaCasa(s, k);
    if (!e) return;
    // As mais quentes contam como se estivessem mais perto.
    const d = d2 * Math.max(0.25, 1.45 - e.calor * 0.024) * (1 + Math.max(0, c.dano[k] - 1));
    if (d >= melhorD) return;
    const v = vagaLivre(s, i, k);
    if (v < 0) return;
    melhorD = d;
    melhor = k * CAMA + v;
  });
  return melhor;
}

/** Vaga livre num abrigo do próprio grupo até `raio` metros da pessoa, ou -1. */
export function camaPerto(s: Simulacao, i: number, raio: number): number {
  const p = s.pessoas;
  let cama = -1;
  let melhor = Infinity;
  s.construcoes.perto(p.x[i], p.z[i], raio, (k, d2) => {
    if (d2 >= melhor || s.construcoes.grupo[k] !== p.bando[i]) return;
    const v = vagaLivre(s, i, k);
    if (v < 0) return;
    melhor = d2;
    cama = k * CAMA + v;
  });
  return cama;
}

/** Lugar da vaga dentro da casa, e para que lado a pessoa deita. */
function lugarDaVaga(s: Simulacao, cama: number): [number, number, number] {
  const c = s.construcoes;
  const k = casaDaCama(cama);
  const p = c.planoDe(k);
  if (!p) {
    // Lado a lado, em fileiras, dentro das paredes.
    const l = (lugarDe(c.tipo[k])?.raio ?? 2) * 0.5;
    const v = cama % CAMA;
    return [...noMapa(s, k, (((v % 5) - 2) / 2) * l, (((Math.floor(v / 5) % 3) - 1) * l) / 1.2), c.rot[k]];
  }
  const [x, z, giro] = vagaDo(p, c.tipo[k], cama % CAMA);
  return [...noMapa(s, k, x, z), c.rot[k] + giro];
}

export const dormir: DefAcao = {
  nome: ['Voltando para dormir', 'Dormindo'],
  idadeMin: 0,
  imitavel: true,
  pontuar: (s, i) => {
    const p = s.pessoas;
    const e = p.energia[i];
    // Com sede, fome ou frio extremos, não dá para dormir (a não ser desmaiando de cansaço).
    if (e > 5 && (p.agua[i] < 14 || p.comida[i] < 10 || p.calor[i] < 10)) return IMPOSSIVEL;
    const f = falta(e);
    return s.ehNoite ? 0.45 + f * 1.6 : f * f * f * 1.6 + (e < 12 ? 2 : 0);
  },
  iniciar: (s, i) => {
    const p = s.pessoas;
    const g = s.grupos[p.bando[i]];
    s.cama[i] = -1;
    // Quem está de viagem até alguém dorme onde a noite o pegar, e não volta para casa.
    const viajando = s.ordens.get(p.uid[i])?.tipo === 'ir';
    const perto = dist(g.x, g.z, p.x[i], p.z[i]) < (viajando ? 60 : 600);
    const cama = perto ? escolherCama(s, i) : -1;
    if (cama >= 0) {
      // Vai até a porta e entra.
      s.cama[i] = cama;
      irPara(s, i, ...lugarDaPorta(s, casaDaCama(cama)), 1.2);
      return true;
    }
    // Sem lugar debaixo de um teto: dorme em volta do fogo, junto dos outros.
    const f = perto ? s.fogueiraDoGrupo(p.bando[i], true) : -1;
    if (f >= 0) {
      const a = s.rng.entre(0, Math.PI * 2);
      const r = s.rng.entre(2.6, 5);
      irPara(
        s,
        i,
        s.construcoes.x[f] + Math.sin(a) * r * leste(s.construcoes.z[f]),
        s.construcoes.z[f] + Math.cos(a) * r,
        1,
      );
      return true;
    }
    if (!perto || !irParaAcampamento(s, i, s.rng.entre(2, 6))) fazerAqui(s, i, 0);
    return true;
  },
  chegar: (s, i) => {
    const p = s.pessoas;
    const cama = s.cama[i];
    if (cama >= 0) {
      const k = casaDaCama(cama);
      // A casa pode ter sumido, ou alguém pode ter pegado a vaga antes.
      if (!s.construcoes.ativo[k] || ocupadas(s, i, k).has(cama % CAMA)) {
        s.cama[i] = escolherCama(s, i);
        if (s.cama[i] >= 0) {
          const [x, z] = lugarDaVaga(s, s.cama[i]);
          irPara(s, i, x, z, 1);
          return;
        }
      } else {
        const [x, z, rumo] = lugarDaVaga(s, cama);
        p.x[i] = x;
        p.z[i] = z;
        p.rumo[i] = rumo;
      }
    }
    // Ninguém dorme abraçado num tronco.
    const g = s.grupos[p.bando[i]];
    if (p.carga[i] && g && dist(g.x, g.z, p.x[i], p.z[i]) < 45) guardarCarga(s, i);
    fazerAqui(s, i, 0);
    p.visual[i] = Visual.Dormindo;
  },
  fazer: (s, i) => {
    const p = s.pessoas;
    p.visual[i] = Visual.Dormindo;
    const dia = s.hora >= 6 && s.hora < 20;
    const descansado = p.energia[i] >= (dia ? 90 : 100);
    const emergencia = p.agua[i] < 12 || p.comida[i] < 8 || p.calor[i] < 8;
    if ((descansado && dia) || emergencia || (dia && p.energia[i] >= 100)) {
      // Uma noite de frio faz pensar num jeito de se proteger.
      if (p.calor[i] < 40) experiencia(s, i, K.Abrigo, 0.05);
      if (p.calor[i] < 50) experiencia(s, i, K.Cabana, 0.015);
      // Sai pela porta.
      const cama = s.cama[i];
      if (cama >= 0 && s.construcoes.ativo[casaDaCama(cama)]) {
        [p.x[i], p.z[i]] = lugarDaPorta(s, casaDaCama(cama));
      }
      s.cama[i] = -1;
      terminar(s, i);
    }
  },
  pensar: (s, i, indo) => {
    if (!indo) return frase(s, i, ['Zzz...', 'Zzz... (sonhando)']);
    if (s.cama[i] >= 0) {
      const t = s.construcoes.tipo[casaDaCama(s.cama[i])];
      const onde =
        t === TipoConstrucao.Casa ? 'em casa' : t === TipoConstrucao.Cabana ? 'na cabana' : 'no abrigo';
      if (casaDaFamilia(s, i) === casaDaCama(s.cama[i])) return `Vou dormir ${onde}, junto da minha família.`;
      return `${s.pessoas.sexo[i] === 0 ? 'Estou cansada' : 'Estou cansado'}. Vou me deitar ${onde}.`;
    }
    return s.pessoas.sexo[i] === 0
      ? 'Estou cansada. Vou dormir perto do fogo, junto dos outros.'
      : 'Estou cansado. Vou dormir perto do fogo, junto dos outros.';
  },
};

export const coletar: DefAcao = {
  nome: ['Indo colher frutas para guardar', 'Colhendo frutas'],
  idadeMin: 6,
  imitavel: true,
  pontuar: (s, i) => {
    const p = s.pessoas;
    if (s.ehNoite || p.carregando[i] > capacidade(s, i) - 20) return IMPOSSIVEL;
    const pilha = s.pilhaDoGrupo(p.bando[i], false);
    const estoque = pilha >= 0 ? s.construcoes.valor[pilha] : 0;
    const membros = s.membros[p.bando[i]].length;
    const celeiro = pilha >= 0 && s.construcoes.tipo[pilha] === TipoConstrucao.Celeiro;
    if (estoque > membros * (celeiro ? 160 : 70)) return IMPOSSIVEL;
    // Quem já passou um inverno (ou é precavido) junta comida no fim do ano.
    const previdencia = p.traco(i, T.Conscienciosidade) * 0.5 + Math.min(1, p.idade[i] / 30) * 0.3;
    return (
      p.traco(i, T.Conscienciosidade) * 0.3 +
      (s.estacao === 'Outono'
        ? 0.25 + previdencia * 0.5
        : s.estacao === 'Verão'
          ? 0.1 + previdencia * 0.2
          : 0) +
      falta(p.comida[i]) * 0.15 +
      // Roça madura não espera.
      (s.rocaParaColher(p.bando[i], p.x[i], p.z[i]) >= 0 ? 0.15 : 0) -
      p.traco(i, T.Preguica) * 0.25
    );
  },
  iniciar: (s, i) => {
    const p = s.pessoas;
    // Com roça madura, colhe a roça; senão, frutas.
    const roca = s.rocaParaColher(p.bando[i], p.x[i], p.z[i]);
    if (roca >= 0) {
      p.alvoRecurso[i] = -10 - roca;
      irPara(
        s,
        i,
        s.construcoes.x[roca] + s.rng.entre(-3, 3),
        s.construcoes.z[roca] + s.rng.entre(-2, 2),
        1.5,
      );
      return true;
    }
    const f = frutaPerto(s, i, 160);
    if (f < 0) return false;
    irAFruta(s, i, f);
    return true;
  },
  chegar: (s, i) => fazerAqui(s, i, 2.5),
  fazer: (s, i, dt) => {
    const p = s.pessoas;
    p.visual[i] = Visual.Agachado;
    p.timer[i] -= dt;
    if (p.timer[i] > 0) return;
    p.timer[i] = 2.5;
    const r = p.alvoRecurso[i];
    let g: number;
    if (r <= -10) {
      const roca = -10 - r;
      const c = s.construcoes;
      g = c.ativo[roca] && c.tipo[roca] === TipoConstrucao.Roca ? Math.min(15, c.valor[roca]) : 0;
      if (g > 0) c.valor[roca] -= g;
    } else g = colherFruta(s, r);
    // Com cesto, carrega mais e colhe mais rápido.
    if (p.sabe(i, K.Cesto)) p.timer[i] = 1.8;
    p.carregando[i] += g;
    if (g === 0 || p.carregando[i] >= capacidade(s, i)) {
      // Mãos cheias e ainda tem fruta: dá vontade de inventar algo para carregar mais.
      if (g > 0) experiencia(s, i, K.Cesto, 0.04);
      terminar(s, i);
    }
  },
  pensar: (s, i, indo) =>
    s.pessoas.alvoRecurso[i] <= -10
      ? indo
        ? 'A roça está pronta. Vou colher.'
        : 'Que bom, a terra deu comida!'
      : indo
        ? 'Vou juntar frutas para os dias difíceis.'
        : 'Mais uma... e mais uma...',
};

/** Pele e ossos que cada bicho deixa. */
const RESTOS = [
  [2, 2],
  [2, 3],
  [8, 14],
  [2, 2],
];

/** O bicho abatido fica no chão. Quem o derrubou já tira uma pele, se tiver as mãos livres. */
function deixarCarcaca(s: Simulacao, i: number, a: number): void {
  const p = s.pessoas;
  const c = s.construcoes;
  const { x, z, rumo, tipo } = s.animais;
  const k = c.criar(TipoConstrucao.Carcaca, x[a], z[a], -1, 0, rumo[a]);
  if (k < 0) return;
  c.aux[k] = tipo[a];
  const [pele, osso] = RESTOS[tipo[a]];
  const leva = p.carga[i] || p.ferramenta[i] === 0 ? 0 : Math.min(2, pele);
  if (leva) [p.carga[i], p.cargaQtd[i]] = [M.Pele + 1, leva];
  c.mexer(k, M.Pele, pele - leva);
  c.mexer(k, M.Osso, osso);
}

export const cacar: DefAcao = {
  nome: ['Caçando', 'Caçando'],
  idadeMin: 13,
  imitavel: true,
  pontuar: (s, i, c) => {
    const p = s.pessoas;
    if (s.ehNoite || p.carregando[i] > 80) return IMPOSSIVEL;
    const arma = p.ferramenta[i] === 2 ? 1.4 : p.ferramenta[i] === 1 ? 1 : 0.55;
    const grupoCacando = c.acoes[Acao.Cacar] * 0.15 * (0.5 + p.traco(i, T.Conformismo));
    return (
      (falta(p.comida[i]) * 0.55 + 0.12 + falta(p.status[i]) * 0.15 + (s.estacao === 'Inverno' ? 0.2 : 0)) *
        (0.5 + p.traco(i, T.Coragem)) *
        arma +
      grupoCacando -
      p.traco(i, T.Preguica) * 0.2
    );
  },
  iniciar: (s, i, c) => {
    const p = s.pessoas;
    // Com companhia, vale a pena tentar um mamute.
    const companheiros = c.acoes[Acao.Cacar];
    const a = s.animais.maisProximo(
      p.x[i],
      p.z[i],
      350,
      (k) => s.animais.tipo[k] !== TipoAnimal.Mamute || companheiros >= 3,
    );
    if (a < 0) return false;
    p.timer[i] = 60; // tempo máximo de perseguição
    irAoAnimal(s, i, a, 3);
    return true;
  },
  chegar: (s, i) => {
    s.pessoas.fase[i] = Fase.Fazendo;
    s.pessoas.timer[i] = 2;
  },
  fazer: (s, i, dt) => {
    const p = s.pessoas;
    const a = p.alvoRecurso[i];
    p.visual[i] = Visual.Lutando;
    if (a < 0 || !s.animais.vivo[a]) return terminar(s, i);
    // Se o animal fugiu para longe, volta a perseguir.
    if (dist(s.animais.x[a], s.animais.z[a], p.x[i], p.z[i]) > 6) {
      p.fase[i] = Fase.Indo;
      p.modo[i] = Modo.Animal;
      p.timer[i] = 20; // persegue mais um pouco
      return;
    }
    p.timer[i] -= dt;
    if (p.timer[i] > 0) return;
    p.timer[i] = 2;
    const def = ANIMAIS[s.animais.tipo[a]];
    // Companheiros caçando o mesmo animal ajudam.
    const ajudantes: number[] = [];
    const n = s.gradePessoas.consultar(p.x[i], p.z[i], 10, s.bufTemp);
    for (let k = 0; k < n; k++) {
      const j = s.bufTemp[k];
      if (j !== i && p.acao[j] === Acao.Cacar && p.alvoRecurso[j] === a) ajudantes.push(j);
    }
    const arma =
      (p.ferramenta[i] === 2 ? 0.55 : p.ferramenta[i] === 1 ? 0.3 : 0.12) +
      (p.lamina[i] > Lamina.Bronze
        ? 0.26
        : p.lamina[i] === Lamina.Bronze
          ? 0.2
          : p.lamina[i] === Lamina.Cobre
            ? 0.15
            : 0) +
      (p.sabe(i, K.Arco) ? 0.3 : 0) +
      (p.sabe(i, K.Armadilha) ? 0.08 : 0);
    const chance = (1 - def.dificuldade) * (0.25 + arma) * (1 + ajudantes.length * 0.6);
    if (s.rng.chance(def.perigo * 0.35 * (1.1 - p.traco(i, T.Coragem) * 0.3))) {
      p.saude[i] -= s.rng.entre(8, 25);
      p.medo[i] = Math.min(1, p.medo[i] + 0.3);
      if (p.saude[i] <= 0) return s.morrer(i, `ferido por um ${def.nome}`);
    }
    if (s.rng.chance(chance)) {
      s.animais.matar(a);
      deixarCarcaca(s, i, a);
      const todos = [i, ...ajudantes];
      const parte = def.carne / todos.length;
      for (const j of todos) {
        p.carregando[j] = Math.min(160, p.carregando[j] + parte);
        p.status[j] = Math.min(100, p.status[j] + (s.animais.tipo[a] === TipoAnimal.Mamute ? 25 : 8));
        for (const k of todos) if (k !== j) p.ajustarRelacao(j, p.uid[k], 0.05, 0.05, 0.03);
        terminar(s, j);
      }
      // No frio, a pele do bicho abatido dá uma ideia.
      if (s.estacao === 'Inverno' || p.calor[i] < 50) experiencia(s, i, K.Roupa, 0.15);
      // Ferramentas às vezes quebram.
      gastarFerramenta(s, i, 0.15);
      if (s.animais.tipo[a] === TipoAnimal.Mamute)
        s.evento(
          'outro',
          `${p.nomes[i]} e companheiros abateram um ${s.animais.nome(a)}!`,
          todos.map((j) => p.uid[j]),
        );
      return;
    }
    // Errou o golpe: a frustração ensina (pedra que corta, ponta no pau, pegar sem correr, atirar de longe).
    if (p.ferramenta[i] === 0) experiencia(s, i, K.Ferramenta, 0.03);
    else if (!p.sabe(i, K.Lanca)) experiencia(s, i, K.Lanca, 0.015);
    experiencia(s, i, K.Armadilha, 0.006);
    experiencia(s, i, K.Arco, 0.004);
  },
  pensar: (s, i, indo) => {
    const a = s.pessoas.alvoRecurso[i];
    const nome = a >= 0 ? s.animais.nome(a) : 'bicho';
    return indo ? `Vou caçar aquele ${nome}.` : 'Agora! Não deixa escapar!';
  },
};

export const pescar: DefAcao = {
  nome: ['Indo pescar', 'Pescando'],
  idadeMin: 8,
  imitavel: true,
  pontuar: (s, i) => {
    const p = s.pessoas;
    if (s.ehNoite || p.carregando[i] > 60) return IMPOSSIVEL;
    const barco = (p.sabe(i, K.Jangada) || p.sabe(i, K.Canoa)) && jangadaLivre(s, i) >= 0 ? 0.14 : 0;
    return (
      falta(p.comida[i]) * 0.45 * (p.sabe(i, K.Pesca) ? 1.2 : 0.3) + (p.sabe(i, K.Pesca) ? 0.08 : 0) + barco
    );
  },
  iniciar: (s, i) => {
    const p = s.pessoas;
    p.tarefa[i] = Tarefa.Nada;
    const k = p.sabe(i, K.Jangada) || p.sabe(i, K.Canoa) ? jangadaLivre(s, i) : -1;
    if (k >= 0) {
      irAJangada(s, i, k);
      return true;
    }
    if (s.campoAgua.distanciaEm(p.x[i], p.z[i]) > 400) return false;
    irParaAgua(s, i);
    s.pessoas.alvoRecurso[i] = 3; // tentativas
    return true;
  },
  chegar: (s, i) => {
    if (s.pessoas.tarefa[i] === Tarefa.Embarcar) {
      if (!embarcar(s, i)) terminar(s, i);
      return;
    }
    if (!ateABeira(s, i)) fazerAqui(s, i, 12);
  },
  fazer: (s, i, dt) => {
    const p = s.pessoas;
    if (p.tarefa[i] === Tarefa.Navegar)
      return navegar(s, i, dt, () => {
        // No meio, a água é funda e o peixe é grande.
        if (!s.rng.chance(p.sabe(i, K.Pesca) ? 0.7 : 0.35)) return false;
        p.carregando[i] = Math.min(160, p.carregando[i] + 45);
        experiencia(s, i, K.Pesca, 0.3);
        // A jangada é lenta e molha: um tronco só, cavado, deslizaria melhor.
        experiencia(s, i, K.Canoa, 0.004);
        return true;
      });
    p.visual[i] = Visual.Agachado;
    p.timer[i] -= dt;
    if (p.timer[i] > 0) return;
    if (s.rng.chance(p.sabe(i, K.Pesca) ? 0.55 : 0.15)) {
      p.carregando[i] += 25;
      experiencia(s, i, K.Pesca, 0.3);
      return terminar(s, i);
    }
    p.alvoRecurso[i]--;
    if (p.alvoRecurso[i] <= 0) terminar(s, i);
    else p.timer[i] = 12;
  },
  pensar: (s, i, indo) =>
    s.pessoas.tarefa[i] === Tarefa.Navegar
      ? pescandoNoMeio(s, i)
        ? 'Aqui no meio o peixe é maior.'
        : 'Devagar, para não virar.'
      : s.pessoas.tarefa[i] === Tarefa.Embarcar
        ? s.construcoes.tipo[s.pessoas.fonte[i]] === TipoConstrucao.Canoa
          ? 'Vou sair com a canoa.'
          : 'Vou sair com a jangada.'
        : indo
          ? 'Vou tentar pegar uns peixes.'
          : 'Paciência... o peixe vem.',
};

export const guardarComida: DefAcao = {
  nome: ['Levando comida para a pilha', 'Guardando comida'],
  idadeMin: 6,
  imitavel: true,
  pontuar: (s, i) => {
    const p = s.pessoas;
    if (p.carregando[i] < 30 || p.comida[i] < 40) return IMPOSSIVEL;
    const g = s.grupos[p.bando[i]];
    if (dist(g.x, g.z, p.x[i], p.z[i]) > 350) return IMPOSSIVEL;
    return (
      0.25 +
      p.traco(i, T.Conscienciosidade) * 0.35 +
      p.crenca(i, C.TriboPrimeiro) * 0.3 +
      p.crenca(i, C.DividirComida) * 0.2 -
      p.traco(i, T.Egoismo) * 0.45 -
      p.traco(i, T.Ganancia) * 0.3 -
      // Cada um com o que é seu: guarda menos no que é de todos.
      (segue(s, i, Co.Meu) ? 0.1 : 0)
    );
  },
  iniciar: (s, i) => {
    const p = s.pessoas;
    const pilha = s.pilhaDoGrupo(p.bando[i], true);
    if (pilha < 0) return false;
    irPara(s, i, s.construcoes.x[pilha] + 1, s.construcoes.z[pilha] + 1, 2);
    return true;
  },
  chegar: (s, i) => fazerAqui(s, i, 3),
  fazer: (s, i, dt) => {
    const p = s.pessoas;
    p.visual[i] = Visual.Agachado;
    p.timer[i] -= dt;
    if (p.timer[i] > 0) return;
    guardarCarga(s, i);
    const pilha = s.pilhaDoGrupo(p.bando[i], true);
    if (pilha >= 0) {
      const v = Math.max(0, p.carregando[i] - 10);
      s.construcoes.valor[pilha] += v;
      p.carregando[i] -= v;
      p.status[i] = Math.min(100, p.status[i] + 2);
    }
    terminar(s, i);
  },
  pensar: (_s, _i, indo) => (indo ? 'Vou guardar isso para o grupo.' : 'Pronto, a pilha está crescendo.'),
};

export const aquecer: DefAcao = {
  nome: ['Indo se aquecer no fogo', 'Se aquecendo no fogo'],
  idadeMin: 0,
  imitavel: true,
  pontuar: (s, i) => {
    const p = s.pessoas;
    if (p.calor[i] > 60) return IMPOSSIVEL;
    const f = s.fogoAcesoPerto(p.x[i], p.z[i], 180);
    if (f < 0) return IMPOSSIVEL;
    return Math.pow(falta(p.calor[i]), 1.5) * 1.6 + p.crenca(i, C.FogoSagrado) * 0.1;
  },
  iniciar: (s, i) => {
    const p = s.pessoas;
    const f = s.fogoAcesoPerto(p.x[i], p.z[i], 180);
    if (f < 0) return false;
    sentarNaRoda(s, i, f);
    return true;
  },
  chegar: (s, i) => {
    const f = s.pessoas.alvoRecurso[i];
    if (f >= 0) olharPara(s, i, s.construcoes.x[f], s.construcoes.z[f]);
    fazerAqui(s, i, 0);
  },
  fazer: (s, i) => {
    const p = s.pessoas;
    p.visual[i] = Visual.Sentado;
    if (p.calor[i] >= 90 || s.fogoAcesoPerto(p.x[i], p.z[i], 6) < 0) terminar(s, i);
  },
  pensar: (_s, _i, indo) => (indo ? 'Que frio! Vou para perto do fogo.' : 'Ah, o calor do fogo...'),
};
