import { dist, dist2, leste, rumoAte } from '../../mundo/geo';
import type { Simulacao } from '../../simulacao';
import { Acao, Fase, Visual } from '../../pessoas/pessoas';
import { T } from '../../pessoas/tracos';
import { K } from '../../cultura/conhecimentos';
import { C } from '../../cultura/crencas';
import { Bioma } from '../../../shared/tipos';
import { TipoConstrucao } from '../../mundo/construcoes';
import { ANIMAIS, TipoAnimal } from '../../mundo/animais';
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
  return s.pessoas.sabe(i, K.Cesto) ? 140 : 80;
}

/** Fim de tarde e começo da noite: hora da roda em volta do fogo. */
function horaDaRoda(s: Simulacao): boolean {
  return s.hora >= 17.5 || s.hora < 0.5;
}

/** Fogueira acesa do grupo perto do acampamento, se a pessoa estiver por perto. */
function fogoDaRoda(s: Simulacao, i: number): number {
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
function ateABeira(s: Simulacao, i: number): boolean {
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
    if (s.campoAgua.distanciaEm(p.x[i], p.z[i]) === Infinity) return false;
    irParaAgua(s, i);
    return true;
  },
  chegar: (s, i) => {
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
      ? frase(s, i, ['Estou com sede, vou até a água.', 'Minha boca está seca. Preciso beber.'])
      : 'Água fresca...',
};

/** A que distância do meio fica a porta de cada moradia. */
export function distPorta(tipo: number): number {
  return tipo === TipoConstrucao.Casa ? 3.6 : tipo === TipoConstrucao.Cabana ? 3 : 2.4;
}

/** Vagas para dormir: abrigo de galhos 4, cabana 6, casa de barro 8. */
const VAGAS: Partial<Record<TipoConstrucao, number>> = {
  [TipoConstrucao.Abrigo]: 4,
  [TipoConstrucao.Cabana]: 6,
  [TipoConstrucao.Casa]: 8,
};

/** Vagas ocupadas (máscara de bits) de uma casa, por quem já está dormindo nela. */
function ocupadas(s: Simulacao, i: number, casa: number): number {
  const p = s.pessoas;
  let m = 0;
  for (const j of s.membros[p.bando[i]] ?? []) {
    if (j === i || p.acao[j] !== Acao.Dormir || s.cama[j] < 0) continue;
    if (s.cama[j] >> 3 === casa) m |= 1 << (s.cama[j] & 7);
  }
  return m;
}

function vagaLivre(s: Simulacao, i: number, casa: number): number {
  const n = VAGAS[s.construcoes.tipo[casa] as TipoConstrucao] ?? 0;
  const m = ocupadas(s, i, casa);
  for (let v = 0; v < n; v++) if (!(m & (1 << v))) return v;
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
    return s.cama[j] >> 3;
  }
  return -1;
}

/**
 * Escolhe uma vaga num abrigo do grupo: primeiro junto da família, depois a cabana
 * mais perto com lugar. Devolve casa * 8 + vaga, ou -1 se não houver lugar.
 */
function escolherCama(s: Simulacao, i: number): number {
  const p = s.pessoas;
  const g = s.grupos[p.bando[i]];
  const c = s.construcoes;
  const fam = casaDaFamilia(s, i);
  if (fam >= 0 && c.ativo[fam]) {
    const v = vagaLivre(s, i, fam);
    if (v >= 0) return fam * 8 + v;
  }
  let melhor = -1;
  let melhorD = 45 * 45;
  // Até 83 m: a casa firme vale como se estivesse a pouco mais da metade disso.
  c.perto(g.x, g.z, 83, (k, d2) => {
    if (c.grupo[k] !== p.bando[i]) return;
    const t = c.tipo[k];
    if (!VAGAS[t as TipoConstrucao]) return;
    // As mais quentes contam como se estivessem mais perto.
    const d = d2 * (t === TipoConstrucao.Casa ? 0.3 : t === TipoConstrucao.Cabana ? 0.5 : 1);
    if (d >= melhorD) return;
    const v = vagaLivre(s, i, k);
    if (v < 0) return;
    melhorD = d;
    melhor = k * 8 + v;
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
    cama = k * 8 + v;
  });
  return cama;
}

/** Lugar da vaga dentro da casa (em volta do centro, deitados lado a lado). */
function lugarDaVaga(s: Simulacao, cama: number): [number, number, number] {
  const c = s.construcoes;
  const k = cama >> 3;
  const v = cama & 7;
  const n = VAGAS[c.tipo[k] as TipoConstrucao] ?? 4;
  if (c.tipo[k] === TipoConstrucao.Casa) {
    // Duas fileiras ao longo da casa, com um corredor no meio.
    const lx = -2.25 + (v % 4) * 1.5;
    const lz = v < 4 ? -1.15 : 1.15;
    const [sen, cos] = [Math.sin(c.rot[k]), Math.cos(c.rot[k])];
    return [
      c.x[k] + (lx * cos + lz * sen) * leste(c.z[k]),
      c.z[k] - lx * sen + lz * cos,
      c.rot[k] + (v < 4 ? Math.PI : 0),
    ];
  }
  // Deitados em estrela: pés junto da parede, cabeça para o meio.
  const r = c.tipo[k] === TipoConstrucao.Cabana ? 1.9 : 1.45;
  const a = c.rot[k] + Math.PI / n + (v / n) * Math.PI * 2;
  return [c.x[k] + Math.sin(a) * r * leste(c.z[k]), c.z[k] + Math.cos(a) * r, a];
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
    const perto = dist(g.x, g.z, p.x[i], p.z[i]) < 600;
    const cama = perto ? escolherCama(s, i) : -1;
    if (cama >= 0) {
      // Vai até a porta e entra.
      s.cama[i] = cama;
      const k = cama >> 3;
      const c = s.construcoes;
      const porta = distPorta(c.tipo[k]);
      irPara(
        s,
        i,
        c.x[k] + Math.sin(c.rot[k]) * porta * leste(c.z[k]),
        c.z[k] + Math.cos(c.rot[k]) * porta,
        1.2,
      );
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
      const k = cama >> 3;
      // A casa pode ter sumido, ou alguém pode ter pegado a vaga antes.
      if (!s.construcoes.ativo[k] || ocupadas(s, i, k) & (1 << (cama & 7))) {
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
      if (cama >= 0 && s.construcoes.ativo[cama >> 3]) {
        const k = cama >> 3;
        const c = s.construcoes;
        const porta = distPorta(c.tipo[k]);
        p.x[i] = c.x[k] + Math.sin(c.rot[k]) * porta * leste(c.z[k]);
        p.z[i] = c.z[k] + Math.cos(c.rot[k]) * porta;
      }
      s.cama[i] = -1;
      terminar(s, i);
    }
  },
  pensar: (s, i, indo) => {
    if (!indo) return frase(s, i, ['Zzz...', 'Zzz... (sonhando)']);
    if (s.cama[i] >= 0) {
      const t = s.construcoes.tipo[s.cama[i] >> 3];
      const onde =
        t === TipoConstrucao.Casa ? 'em casa' : t === TipoConstrucao.Cabana ? 'na cabana' : 'no abrigo';
      if (casaDaFamilia(s, i) === s.cama[i] >> 3) return `Vou dormir ${onde}, junto da minha família.`;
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
      if (p.ferramenta[i] > 0 && s.rng.chance(0.15)) p.ferramenta[i] = 0;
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
    return falta(p.comida[i]) * 0.45 * (p.sabe(i, K.Pesca) ? 1.2 : 0.3) + (p.sabe(i, K.Pesca) ? 0.08 : 0);
  },
  iniciar: (s, i) => {
    if (s.campoAgua.distanciaEm(s.pessoas.x[i], s.pessoas.z[i]) > 400) return false;
    irParaAgua(s, i);
    s.pessoas.alvoRecurso[i] = 3; // tentativas
    return true;
  },
  chegar: (s, i) => {
    if (!ateABeira(s, i)) fazerAqui(s, i, 12);
  },
  fazer: (s, i, dt) => {
    const p = s.pessoas;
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
  pensar: (_s, _i, indo) => (indo ? 'Vou tentar pegar uns peixes.' : 'Paciência... o peixe vem.'),
};

export const fazerFogo: DefAcao = {
  nome: ['Indo acender o fogo', 'Cuidando do fogo'],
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
    const g = s.grupos[p.bando[i]];
    const f = s.fogueiraDoGrupo(p.bando[i], true);
    const x = f >= 0 ? s.construcoes.x[f] : g.x;
    const z = f >= 0 ? s.construcoes.z[f] : g.z;
    irPara(s, i, x + 1.5, z + 1.5, 2);
    return true;
  },
  chegar: (s, i) => fazerAqui(s, i, 10),
  fazer: (s, i, dt) => {
    const p = s.pessoas;
    p.visual[i] = Visual.Agachado;
    p.timer[i] -= dt;
    if (p.timer[i] > 0) return;
    const g = s.grupos[p.bando[i]];
    let f = s.fogueiraDoGrupo(p.bando[i], true);
    if (f < 0) f = s.erguer(TipoConstrucao.Fogueira, g.x, g.z, p.bando[i], 0);
    if (f >= 0) {
      const apagada = s.construcoes.valor[f] <= 0;
      s.construcoes.valor[f] = Math.min(900, s.construcoes.valor[f] + 320);
      if (apagada) s.construcoes.versao++;
    }
    p.status[i] = Math.min(100, p.status[i] + 3);
    // Fogueira perto do rio: o barro em volta endurece.
    if (s.campoAgua.distanciaEm(p.x[i], p.z[i]) < 60) experiencia(s, i, K.Ceramica, 0.02);
    terminar(s, i);
  },
  pensar: (s, i, indo) =>
    indo
      ? 'A noite vem aí. Precisamos de fogo.'
      : s.pessoas.crenca(i, C.FogoSagrado) > 0.4
        ? 'O fogo sagrado não pode apagar.'
        : 'Mais lenha no fogo.',
};

export const fazerFerramenta: DefAcao = {
  nome: ['Indo buscar pedras', 'Lascando pedra'],
  idadeMin: 10,
  pontuar: (s, i) => {
    const p = s.pessoas;
    if (!p.sabe(i, K.Ferramenta) || s.ehNoite) return IMPOSSIVEL;
    const meta = p.sabe(i, K.Lanca) ? 2 : 1;
    if (p.ferramenta[i] >= meta) return IMPOSSIVEL;
    return 0.3 + p.traco(i, T.Conscienciosidade) * 0.2 + p.traco(i, T.Coragem) * 0.1;
  },
  iniciar: (s, i) => {
    const p = s.pessoas;
    const k = s.gradePedras.maisProximo(p.x[i], p.z[i], 350);
    if (k < 0) {
      fazerAqui(s, i, 20); // usa pedras do chão mesmo
      return true;
    }
    irPara(s, i, s.cenario.pedras[k * 4] + 1.5, s.cenario.pedras[k * 4 + 1] + 1.5, 2.5);
    return true;
  },
  chegar: (s, i) => fazerAqui(s, i, 15),
  fazer: (s, i, dt) => {
    const p = s.pessoas;
    p.visual[i] = Visual.Agachado;
    p.timer[i] -= dt;
    if (p.timer[i] > 0) return;
    p.ferramenta[i] = p.sabe(i, K.Lanca) ? 2 : 1;
    experiencia(s, i, K.Fogo, 0.04); // pedra batendo em pedra solta faísca
    terminar(s, i);
  },
  pensar: (s, i, indo) =>
    indo
      ? 'Preciso de uma pedra boa para lascar.'
      : s.pessoas.sabe(i, K.Lanca)
        ? 'Uma ponta afiada para a lança...'
        : 'Bate, bate... quase afiada.',
};

export const nomeDaObra = (t: number): string =>
  t === TipoConstrucao.Casa
    ? 'uma casa de barro'
    : t === TipoConstrucao.Celeiro
      ? 'um celeiro'
      : t === TipoConstrucao.Cabana
        ? 'uma cabana'
        : t === TipoConstrucao.Cerca
          ? 'uma cerca'
          : 'um abrigo';

export const construir: DefAcao = {
  nome: ['Indo construir', 'Construindo'],
  idadeMin: 12,
  imitavel: true,
  pontuar: (s, i) => {
    const p = s.pessoas;
    if (!p.sabe(i, K.Abrigo) || s.ehNoite) return IMPOSSIVEL;
    const g = s.grupos[p.bando[i]];
    if (dist(g.x, g.z, p.x[i], p.z[i]) > 300) return IMPOSSIVEL;
    const obra = s.obraNecessaria(p.bando[i], i);
    if (obra < 0) return IMPOSSIVEL;
    return (
      0.25 +
      p.traco(i, T.Conscienciosidade) * 0.35 +
      falta(p.calor[i]) * 0.3 +
      (s.estacao === 'Outono' ? 0.2 : 0) -
      p.traco(i, T.Preguica) * 0.3
    );
  },
  iniciar: (s, i) => {
    const p = s.pessoas;
    const g = s.grupos[p.bando[i]];
    const obra = s.obraNecessaria(p.bando[i], i);
    if (obra < 0) return false;
    p.alvoRecurso[i] = obra;
    if (obra === TipoConstrucao.Cerca) {
      irPara(s, i, g.x, g.z, 1.5);
      return true;
    }
    // Procura um lugar plano e livre perto do acampamento (ninguém constrói pendurado num barranco).
    for (let t = 0; t < 14; t++) {
      const raio = s.rng.entre(9, 16 + t * 2);
      const a = s.rng.entre(0, Math.PI * 2);
      const x = g.x + Math.sin(a) * raio * leste(g.z);
      const z = g.z + Math.cos(a) * raio;
      if (!s.nav.passavel(x, z) || !s.planoEm(x, z, 2.5) || !s.cabe(obra, x, z, g)) continue;
      irPara(s, i, x, z, 1.5);
      return true;
    }
    return false;
  },
  chegar: (s, i) => fazerAqui(s, i, s.pessoas.alvoRecurso[i] >= TipoConstrucao.Casa ? 50 : 25),
  fazer: (s, i, dt) => {
    const p = s.pessoas;
    p.visual[i] = Visual.Agachado;
    p.timer[i] -= dt;
    if (p.timer[i] > 0) return;
    const tipo = p.alvoRecurso[i] as TipoConstrucao;
    const g = s.grupos[p.bando[i]];
    if (s.obraNecessaria(p.bando[i], i) === tipo) {
      const x = tipo === TipoConstrucao.Cerca ? g.x : p.x[i];
      const z = tipo === TipoConstrucao.Cerca ? g.z : p.z[i];
      // Casas e celeiros ficam de frente para o meio do acampamento.
      const rot =
        tipo >= TipoConstrucao.Casa
          ? rumoAte(x, z, g.x, g.z) + s.rng.entre(-0.2, 0.2)
          : s.rng.entre(0, Math.PI * 2);
      const k = s.erguer(tipo, x, z, p.bando[i], 0, rot, p.uid[i], 5);
      if (k < 0) return terminar(s, i);
      s.obraPronta(k);
      p.status[i] = Math.min(100, p.status[i] + 6);
      p.registrar(i, `${s.dataCurta()}: construiu ${nomeDaObra(tipo)}.`);
    }
    terminar(s, i);
  },
  pensar: (s, i, indo) => {
    const t = s.pessoas.alvoRecurso[i];
    const o = t === TipoConstrucao.Cerca ? 'uma cerca: isso aqui é nosso' : nomeDaObra(t);
    return indo ? `Vamos precisar de ${o}.` : `Erguendo ${o}...`;
  },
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
      p.traco(i, T.Ganancia) * 0.3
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
