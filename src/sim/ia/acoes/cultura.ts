import { enterrarFora } from '../../mundo/urbe';
import { dist, dist2, leste } from '../../mundo/geo';
import type { Simulacao } from '../../simulacao';
import { Acao, Visual } from '../../pessoas/pessoas';
import { T } from '../../pessoas/tracos';
import { C } from '../../cultura/crencas';
import { abrirObra, obrasDoTipo } from '../../obras';
import { K } from '../../cultura/conhecimentos';
import { TipoConstrucao } from '../../mundo/construcoes';
import { type DefAcao, falta, frase, IMPOSSIVEL } from './tipos';
import { fazerAqui, irPara, terminar } from '../util';

/** Caverna mais próxima (índice no array de cavernas), até `raio`. */
export function cavernaPerto(s: Simulacao, x: number, z: number, raio: number): number {
  s.natureza?.buscarCavernas(x, z, raio);
  let melhor = -1;
  let d2m = raio * raio;
  for (let k = 0; k < s.cavernas.length; k += 3) {
    const d2 = dist2(s.cavernas[k], s.cavernas[k + 1], x, z);
    if (d2 < d2m) {
      d2m = d2;
      melhor = k / 3;
    }
  }
  return melhor;
}

export const ritual: DefAcao = {
  nome: ['Indo fazer um ritual', 'Rezando'],
  idadeMin: 6,
  imitavel: true,
  pontuar: (s, i, c) => {
    const p = s.pessoas;
    const fe = p.traco(i, T.Fe);
    const espiritos = p.crenca(i, C.Espiritos) + p.crenca(i, C.Deus) * 0.8 + p.crenca(i, C.CeuFala) * 0.4;
    if (espiritos < 0.15 && !p.sabe(i, K.Ritual)) return IMPOSSIVEL;
    // A roda chama, mas não prende: quem já se sentiu em paz volta para o que tem de fazer.
    const juntos =
      Math.min(4, c.acoes[Acao.Ritual]) *
      0.12 *
      (0.5 + p.traco(i, T.Conformismo)) *
      Math.min(1, falta(p.sentido[i]) * 1.8);
    // Medo, tristeza e tempos ruins aproximam as pessoas dos espíritos.
    const aflicao = p.medo[i] * 0.3 + p.tristeza[i] * 0.4 + (s.estacao === 'Inverno' ? 0.1 : 0);
    return (
      falta(p.sentido[i]) * 0.7 * (0.3 + fe) +
      espiritos * 0.15 +
      aflicao * fe +
      juntos +
      (s.hora > 18 && s.hora < 22 ? 0.1 : 0) -
      0.12
    );
  },
  iniciar: (s, i) => {
    const p = s.pessoas;
    const g = s.grupos[p.bando[i]];
    // Prefere o totem; senão, a fogueira; senão, o acampamento.
    const totem = s.construcoes.maisProxima(
      TipoConstrucao.Totem,
      g.x,
      g.z,
      60,
      (k) => s.construcoes.grupo[k] === g.id,
    );
    const fogo = s.fogueiraDoGrupo(g.id, true);
    const lugar = totem >= 0 ? totem : fogo;
    const x = lugar >= 0 ? s.construcoes.x[lugar] : g.x;
    const z = lugar >= 0 ? s.construcoes.z[lugar] : g.z;
    if (dist(x, z, p.x[i], p.z[i]) > 400) {
      fazerAqui(s, i, 15);
      return true;
    }
    const a = s.rng.entre(0, Math.PI * 2);
    irPara(s, i, x + Math.sin(a) * 3 * leste(z), z + Math.cos(a) * 3, 1.5);
    return true;
  },
  chegar: (s, i) => fazerAqui(s, i, 18),
  fazer: (s, i, dt) => {
    const p = s.pessoas;
    p.visual[i] = Visual.Agachado;
    p.timer[i] -= dt;
    if (p.timer[i] > 0) return;
    p.sentido[i] = Math.min(100, p.sentido[i] + 40);
    p.felicidade[i] = Math.min(1, p.felicidade[i] + 0.1);
    p.medo[i] = Math.max(0, p.medo[i] - 0.15);
    p.tristeza[i] = Math.max(0, p.tristeza[i] - 0.15);
    // Rezar em grupo une e reforça a crença comum.
    const n = s.gradePessoas.consultar(p.x[i], p.z[i], 8, s.bufTemp);
    let juntos = 0;
    for (let k = 0; k < n; k++) {
      const j = s.bufTemp[k];
      if (j === i || p.acao[j] !== p.acao[i]) continue;
      juntos++;
      p.ajustarRelacao(i, p.uid[j], 0.03, 0.03);
    }
    p.definirCrenca(i, C.Espiritos, p.crenca(i, C.Espiritos) + 0.02 + juntos * 0.01);
    // Rezar junto, de vez em quando, vira um ritual de verdade (com gestos, cantos, regras).
    if (!p.sabe(i, K.Ritual) && juntos >= 2 && s.rng.chance(0.02 + p.traco(i, T.Criatividade) * 0.03))
      s.aprenderConhecimento(i, K.Ritual, 'criou um ritual rezando com os outros', true);
    // Grupos que conhecem rituais e têm gente o bastante erguem um totem.
    const g = s.grupos[p.bando[i]];
    if (
      p.sabe(i, K.Ritual) &&
      !g.tracado &&
      !p.sabe(i, K.Rua) &&
      juntos >= 2 &&
      s.membros[g.id].length >= 8 &&
      s.construcoes.maisProxima(TipoConstrucao.Totem, g.x, g.z, 60, (k) => s.construcoes.grupo[k] === g.id) <
        0 &&
      !obrasDoTipo(s, g.id, TipoConstrucao.Totem)
    ) {
      // Perto do fogo, no primeiro canto que estiver livre.
      const rot = s.rng.entre(0, 6.28);
      let k = -1;
      for (let n = 0; n < 16 && k < 0; n++) {
        const r = 5 + Math.floor(n / 8) * 4;
        const [x, z] = [g.x + Math.sin(rot + n * 0.785) * r, g.z + Math.cos(rot + n * 0.785) * r];
        k = abrirObra(s, TipoConstrucao.Totem, x, z, g.id, rot, p.uid[i], 3);
      }
      if (k >= 0) s.balao(p.uid[i], 'Os espíritos merecem um lugar aqui. Vamos erguer um totem!');
    }
    terminar(s, i);
  },
  pensar: (s, i, indo) => {
    const p = s.pessoas;
    if (indo) return 'Os espíritos precisam ouvir a gente.';
    if (p.crenca(i, C.Deus) > 0.4) return 'Deus, você está me vendo?';
    return frase(s, i, [
      'Espíritos, protejam nosso grupo.',
      'Que a caça seja boa...',
      'Ó céu, mande chuva e frutas.',
    ]);
  },
};

/**
 * Pedaços da parede de pedra ao lado da boca da caverna: [deslocamento lateral, recuo] a partir
 * da entrada. O morro da caverna é largo; a parede fica uns 2,5 m atrás da entrada.
 */
const VAGAS_PAREDE: [number, number][] = [
  [-3.4, 2.1],
  [3.4, 2.1],
  [-4.3, 2.6],
  [4.3, 2.6],
  [-5.1, 3.3],
  [5.1, 3.3],
];

/** Onde a pessoa fica para pintar a vaga `v` da caverna `c`. */
function lugarNaParede(s: Simulacao, c: number, v: number): [number, number] {
  const x = s.cavernas[c * 3];
  const z = s.cavernas[c * 3 + 1];
  const rot = s.cavernas[c * 3 + 2];
  const [lat, recuo] = VAGAS_PAREDE[v];
  // Frente da caverna = (sin rot, cos rot); lado = (cos rot, -sin rot).
  return [
    x + (Math.cos(rot) * lat - Math.sin(rot) * recuo) * leste(z),
    z - Math.sin(rot) * lat - Math.cos(rot) * recuo,
  ];
}

export const pintarCaverna: DefAcao = {
  nome: ['Indo à caverna', 'Pintando a caverna'],
  idadeMin: 10,
  pontuar: (s, i) => {
    const p = s.pessoas;
    if (s.ehNoite) return IMPOSSIVEL;
    const criativo = p.traco(i, T.Criatividade);
    if (!p.sabe(i, K.Pintura) && criativo < 0.7) return IMPOSSIVEL;
    if (cavernaPerto(s, p.x[i], p.z[i], 350) < 0) return IMPOSSIVEL;
    return (
      (criativo * 0.4 + falta(p.sentido[i]) * 0.3 + p.traco(i, T.Abertura) * 0.15) *
        (p.sabe(i, K.Pintura) ? 1 : 0.4) -
      0.15
    );
  },
  iniciar: (s, i) => {
    const p = s.pessoas;
    const c = cavernaPerto(s, p.x[i], p.z[i], 350);
    if (c < 0) return false;
    p.alvoRecurso[i] = c;
    // Vai até um pedaço da parede de pedra ao lado da boca da caverna.
    const n = s.construcoes.contar(TipoConstrucao.Pintura, s.cavernas[c * 3], s.cavernas[c * 3 + 1], 9);
    const [x, z] = lugarNaParede(
      s,
      c,
      n < VAGAS_PAREDE.length ? n : s.rng.inteiro(0, VAGAS_PAREDE.length - 1),
    );
    irPara(s, i, x, z, 0.6);
    return true;
  },
  chegar: (s, i) => {
    const p = s.pessoas;
    // De frente para a rocha (para dentro da caverna).
    p.rumo[i] = s.cavernas[p.alvoRecurso[i] * 3 + 2] + Math.PI;
    fazerAqui(s, i, 25);
  },
  fazer: (s, i, dt) => {
    const p = s.pessoas;
    p.visual[i] = Visual.Parado;
    p.timer[i] -= dt;
    if (p.timer[i] > 0) return;
    const c = p.alvoRecurso[i];
    const x = s.cavernas[c * 3];
    const z = s.cavernas[c * 3 + 1];
    const primeira = !p.sabe(i, K.Pintura);
    if (primeira) s.aprenderConhecimento(i, K.Pintura, 'inventou sozinho numa caverna', true);
    const n = s.construcoes.contar(TipoConstrucao.Pintura, x, z, 9);
    if (n < VAGAS_PAREDE.length) {
      // A pintura fica registrada onde a pessoa estava; a tela a gruda na rocha à frente.
      const [px, pz] = lugarNaParede(s, c, n);
      s.construcoes.criar(TipoConstrucao.Pintura, px, pz, p.bando[i], 0, s.cavernas[c * 3 + 2], p.uid[i]);
      p.registrar(i, `${s.dataCurta()}: pintou animais na parede de uma caverna.`);
    }
    p.sentido[i] = Math.min(100, p.sentido[i] + 35);
    p.status[i] = Math.min(100, p.status[i] + 5);
    p.felicidade[i] = Math.min(1, p.felicidade[i] + 0.15);
    terminar(s, i);
  },
  pensar: (s, i, indo) =>
    indo
      ? 'Quero deixar minha marca nas pedras.'
      : frase(s, i, [
          'Um cervo... e a lança.',
          'Minha mão na pedra, para sempre.',
          'O grande mamute, assim.',
        ]),
};

/** Corpo (construção) que a pessoa quer enterrar, ou -1. */
export function corpoParaEnterrar(s: Simulacao, i: number): number {
  const p = s.pessoas;
  const crenca = p.crenca(i, C.EnterrarMortos);
  const sabe = p.sabe(i, K.Enterro);
  return s.construcoes.maisProxima(TipoConstrucao.Corpo, p.x[i], p.z[i], 200, (k) => {
    const u = s.construcoes.uid[k];
    return sabe || crenca > 0.2 || p.ehFamilia(i, u) || p.afeto(i, u) > 0.4;
  });
}

export const enterrar: DefAcao = {
  nome: ['Indo enterrar um morto', 'Enterrando'],
  idadeMin: 12,
  imitavel: true,
  pontuar: (s, i) => {
    const p = s.pessoas;
    if (s.ehNoite) return IMPOSSIVEL;
    const k = corpoParaEnterrar(s, i);
    if (k < 0) return IMPOSSIVEL;
    const u = s.construcoes.uid[k];
    const amor = p.ehFamilia(i, u) ? 0.6 : Math.max(0, p.afeto(i, u));
    return (
      0.15 +
      amor * 0.6 +
      p.crenca(i, C.EnterrarMortos) * 0.4 +
      p.traco(i, T.Fe) * 0.15 +
      p.crenca(i, C.Espiritos) * 0.1
    );
  },
  iniciar: (s, i) => {
    const k = corpoParaEnterrar(s, i);
    if (k < 0) return false;
    s.pessoas.alvoRecurso[i] = k;
    irPara(s, i, s.construcoes.x[k] + 1.2, s.construcoes.z[k] + 1.2, 1.5);
    return true;
  },
  chegar: (s, i) => fazerAqui(s, i, 20),
  fazer: (s, i, dt) => {
    const p = s.pessoas;
    p.visual[i] = Visual.Agachado;
    p.timer[i] -= dt;
    if (p.timer[i] > 0) return;
    const k = p.alvoRecurso[i];
    const c = s.construcoes;
    if (k >= 0 && c.ativo[k] && c.tipo[k] === TipoConstrucao.Corpo) {
      const u = c.uid[k];
      const nome = s.nomeDoMorto(u);
      c.remover(k);
      enterrarFora(s, p.bando[i], c.x[k], c.z[k], c.rot[k], u);
      if (!p.sabe(i, K.Enterro)) s.aprenderConhecimento(i, K.Enterro, `enterrando ${nome}`, true);
      p.tristeza[i] = Math.max(0, p.tristeza[i] - 0.25);
      p.sentido[i] = Math.min(100, p.sentido[i] + 25);
      p.definirCrenca(i, C.EnterrarMortos, p.crenca(i, C.EnterrarMortos) + 0.08);
      p.registrar(i, `${s.dataCurta()}: enterrou ${nome}.`);
      s.evento('morte', `${p.nomes[i]} enterrou ${nome}.`, [p.uid[i], u]);
    }
    terminar(s, i);
  },
  pensar: (s, i, indo) => {
    const k = s.pessoas.alvoRecurso[i];
    const nome = k >= 0 ? s.nomeDoMorto(s.construcoes.uid[k]) : 'alguém';
    return indo ? `${nome} merece descansar debaixo da terra.` : `Adeus, ${nome}.`;
  },
};
