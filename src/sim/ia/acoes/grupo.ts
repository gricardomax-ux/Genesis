import { COSTUMES } from '../../../shared/costumes';
import { dist } from '../../mundo/geo';
import { nomeCom } from '../../social/grupos';
import type { Simulacao } from '../../simulacao';
import { Acao, Fase, MAX_RELACOES, Visual } from '../../pessoas/pessoas';
import { T } from '../../pessoas/tracos';
import { C } from '../../cultura/crencas';
import { recusamJuntos } from '../../cultura/costumes';
import {
  acabarGrupo,
  afetoPeloGrupo,
  ajustarRelacaoGrupos,
  criarGrupo,
  escolherAcampamento,
  juntarHerancas,
  mudarAcampamento,
  OBJETIVOS,
  recontarMembros,
  relacaoGrupos,
  saoAliados,
  trocarDeGrupo,
} from '../../social/grupos';
import { type DefAcao, falta, IMPOSSIVEL } from './tipos';
import { chaveGrupos, deixarDeSerAldeia, estoqueDoGrupo } from '../../social/aldeias';
import { emGuerra, guerrasDe } from '../../social/guerras';
import { alvoValido, fazerAqui, irAPessoa, irPara, irParaAcampamento, terminar } from '../util';

const DIA = 600;

function souLider(s: Simulacao, i: number): boolean {
  const g = s.grupos[s.pessoas.bando[i]];
  return !!g && g.lider === s.pessoas.uid[i];
}

/** Quanto falta comida em volta do acampamento (0 = farto, 1 = nada). */
export function escassezNoAcampamento(s: Simulacao, g: number): number {
  const grupo = s.grupos[g];
  let frutas = s.recursos.emVolta(grupo.x, grupo.z, 160, false);
  const membros = Math.max(1, s.membros[g].length);
  // Quem planta e guarda não depende só do que o mato dá.
  for (const k of s.rocasDoGrupo(g)) frutas += s.construcoes.valor[k] / 13;
  frutas += estoqueDoGrupo(s, g) / 13;
  return Math.max(0, Math.min(1, 1 - frutas / (membros * 4)));
}

/** Amigo (maior afeto) de i que está em outro grupo ativo. */
function amigoDeFora(s: Simulacao, i: number): number {
  const p = s.pessoas;
  let melhor = -1;
  let maior = 0.25;
  for (let k = 0; k < MAX_RELACOES; k++) {
    const r = i * MAX_RELACOES + k;
    const u = p.relUid[r];
    if (!u || p.relAfeto[r] <= maior) continue;
    const j = p.indiceDoUid(u);
    if (j < 0 || p.bando[j] === p.bando[i] || !s.grupos[p.bando[j]]?.ativo) continue;
    maior = p.relAfeto[r];
    melhor = j;
  }
  return melhor;
}

/** Nome para um grupo novo: "Bando de <fundador>". */
function nomeNovoGrupo(s: Simulacao, i: number): string {
  return `Bando de ${s.pessoas.nomes[i]}`;
}

export const liderar: DefAcao = {
  nome: ['Reunindo o grupo', 'Falando ao grupo'],
  idadeMin: 16,
  pontuar: (s, i) => {
    const p = s.pessoas;
    if (!souLider(s, i) || s.ehNoite) return IMPOSSIVEL;
    return falta(p.status[i]) * 0.4 + p.traco(i, T.Extroversao) * 0.15 + p.traco(i, T.Ambicao) * 0.15 + 0.02;
  },
  iniciar: (s, i) => {
    if (!irParaAcampamento(s, i, 4)) fazerAqui(s, i, 12);
    return true;
  },
  chegar: (s, i) => fazerAqui(s, i, 12),
  fazer: (s, i, dt) => {
    const p = s.pessoas;
    p.visual[i] = Visual.Parado;
    p.timer[i] -= dt;
    if (p.timer[i] > 0) return;
    const n = s.gradePessoas.consultar(p.x[i], p.z[i], 22, s.bufTemp);
    let ouvintes = 0;
    const carisma = 0.4 + p.traco(i, T.Extroversao) * 0.4 + p.traco(i, T.Manipulacao) * 0.2;
    for (let k = 0; k < n; k++) {
      const j = s.bufTemp[k];
      if (j === i || p.bando[j] !== p.bando[i]) continue;
      ouvintes++;
      p.ajustarRelacao(j, p.uid[i], 0.02 * carisma, 0.02, 0.04 * carisma);
      p.seguranca[j] = Math.min(100, p.seguranca[j] + 8);
      // O líder espalha as próprias crenças mais fortes.
      for (const c of [C.TriboPrimeiro, C.ForteManda, C.Espiritos, C.EstranhosPerigosos, C.DividirComida]) {
        const minha = p.crenca(i, c);
        if (Math.abs(minha) > 0.4) {
          const dele = p.crenca(j, c);
          const peso = 0.05 * carisma * (0.5 + p.traco(j, T.Conformismo));
          p.definirCrenca(j, c, dele + (minha - dele) * peso);
        }
      }
    }
    p.status[i] = Math.min(100, p.status[i] + 3 + ouvintes);
    terminar(s, i);
  },
  pensar: (_s, _i, indo) => (indo ? 'O grupo precisa me ouvir.' : 'Escutem! Juntos somos mais fortes.'),
};

export const seguirLider: DefAcao = {
  nome: ['Indo atrás do líder', 'Seguindo o líder'],
  idadeMin: 8,
  pontuar: (s, i, c) => {
    const p = s.pessoas;
    const g = s.grupos[p.bando[i]];
    if (!g || !g.lider || g.lider === p.uid[i] || s.ehNoite) return IMPOSSIVEL;
    const l = c.liderPerto >= 0 ? c.liderPerto : p.indiceDoUid(g.lider);
    if (l < 0) return IMPOSSIVEL;
    // Só vale a pena se o líder está fazendo algo que dá para acompanhar.
    const a = p.acao[l];
    if (
      a !== Acao.Cacar &&
      a !== Acao.Coletar &&
      a !== Acao.Construir &&
      a !== Acao.Ritual &&
      a !== Acao.Liderar
    )
      return IMPOSSIVEL;
    const r = p.relacao(i, g.lider);
    const respeito = r >= 0 ? p.relRespeito[r] + p.relAfeto[r] * 0.3 : 0.1;
    return (p.traco(i, T.Conformismo) * 0.35 + p.traco(i, T.Lealdade) * 0.25 + respeito * 0.4) * 0.8 - 0.1;
  },
  iniciar: (s, i) => {
    const p = s.pessoas;
    const l = p.indiceDoUid(s.grupos[p.bando[i]].lider);
    if (l < 0) return false;
    irAPessoa(s, i, l, 4);
    return true;
  },
  chegar: (s, i) => {
    const p = s.pessoas;
    const l = alvoValido(s, i);
    if (l < 0) return terminar(s, i);
    p.seguranca[i] = Math.min(100, p.seguranca[i] + 10);
    p.ajustarRelacao(i, p.uid[l], 0.01, 0.01, 0.02);
    // Faz o mesmo que o líder.
    const a = p.acao[l];
    terminar(s, i);
    if (a === Acao.Liderar) return;
    if (!s.iniciarAcao(i, a)) terminar(s, i);
  },
  fazer: (s, i) => terminar(s, i),
  pensar: (_s, _i, indo, alvo) =>
    indo ? `${alvo} sabe o que faz. Vou com ${alvo}.` : `Fazendo o que ${alvo} mandou.`,
};

export const sairGrupo: DefAcao = {
  nome: ['Deixando o grupo', 'Deixando o grupo'],
  idadeMin: 15,
  pontuar: (s, i) => {
    const p = s.pessoas;
    if (!s.deVezEmQuando(i, 7)) return IMPOSSIVEL; // avaliado raramente
    const afeto = afetoPeloGrupo(s, i);
    const g = s.grupos[p.bando[i]];
    const odeioLider = g?.lider ? Math.min(0, p.afeto(i, g.lider)) : 0;
    const diss = p.dissidencia[i];
    if (afeto > -0.1 && odeioLider > -0.4 && diss < 0.45) return IMPOSSIVEL;
    if (amigoDeFora(s, i) < 0) return IMPOSSIVEL;
    return (
      -afeto * 1.2 -
      odeioLider * 0.8 +
      Math.max(0, diss - 0.3) * 0.8 -
      p.traco(i, T.Lealdade) * 0.4 -
      p.traco(i, T.Tradicao) * 0.2 -
      0.1
    );
  },
  iniciar: (s, i) => {
    const p = s.pessoas;
    const j = amigoDeFora(s, i);
    if (j < 0) return false;
    const antigo = s.grupos[p.bando[i]];
    const novo = s.grupos[p.bando[j]];
    trocarDeGrupo(s, i, novo.id);
    p.registrar(i, `${s.dataCurta()}: deixou ${nomeCom(antigo, 'o')} e foi para ${nomeCom(novo, 'o')}.`);
    s.evento('grupo', `${p.nomes[i]} deixou ${nomeCom(antigo, 'o')} e se juntou ${nomeCom(novo, 'ao')}.`, [
      p.uid[i],
    ]);
    irAPessoa(s, i, j, 3);
    return true;
  },
  chegar: (s, i) => terminar(s, i),
  fazer: (s, i) => terminar(s, i),
  pensar: (_s, _i, indo, alvo) =>
    indo ? `Aqui ninguém gosta de mim. Vou ficar com ${alvo}.` : 'Uma vida nova.',
};

/** Similaridade das crenças de i e j (0 = opostas, 1 = iguais). */
function similaridadeCrencas(s: Simulacao, i: number, j: number): number {
  const p = s.pessoas;
  const n = s.crencas.lista.length;
  let d = 0;
  let k = 0;
  for (let c = 0; c < n; c++) {
    const a = p.crenca(i, c);
    const b = p.crenca(j, c);
    if (Math.abs(a) < 0.1 && Math.abs(b) < 0.1) continue;
    d += Math.abs(a - b);
    k++;
  }
  return k ? Math.max(0, 1 - d / k / 1.2) : 0.5;
}

/** Se a maioria que saiu recusa um mesmo costume dali, foi por isso que saiu. */
function motivo(s: Simulacao, i: number, com: number[], costumes: number): string {
  const { recusa } = s.pessoas;
  const c = COSTUMES.findIndex((_, k) => {
    const bit = 1 << k;
    return costumes & recusa[i] & bit && com.filter((j) => recusa[j] & bit).length * 2 >= com.length;
  });
  return c < 0 ? '' : ` Não queriam viver como os outros: recusam ${COSTUMES[c].nome.toLowerCase()}.`;
}

export const formarGrupo: DefAcao = {
  nome: ['Fundando um novo grupo', 'Fundando um novo grupo'],
  idadeMin: 18,
  pontuar: (s, i) => {
    const p = s.pessoas;
    if (!s.deVezEmQuando(i, 11) || s.ehNoite) return IMPOSSIVEL;
    const g = s.grupos[p.bando[i]];
    if (!g || g.lider === p.uid[i] || s.tempo - g.ultimaDivisao < 8 * DIA) return IMPOSSIVEL;
    const tamanho = s.membros[g.id].length;
    // Numa aldeia cabe muito mais gente antes de o lugar ficar apertado.
    if (tamanho < (g.aldeia ? 30 : 16)) return IMPOSSIVEL;
    const odeioLider = g.lider ? -Math.min(0, p.afeto(i, g.lider)) : 0;
    const lotado = Math.max(0, (tamanho - (g.aldeia ? 50 : 22)) / 20);
    return (
      p.traco(i, T.Ambicao) * 0.4 +
      p.traco(i, T.Narcisismo) * 0.2 +
      odeioLider * 0.6 +
      lotado * 0.4 +
      Math.max(0, p.dissidencia[i] - 0.25) * 0.9 +
      escassezNoAcampamento(s, g.id) * 0.3 -
      p.traco(i, T.Lealdade) * 0.35 -
      p.traco(i, T.Conformismo) * 0.2 -
      0.45
    );
  },
  iniciar: (s, i) => {
    const p = s.pessoas;
    const antigo = s.grupos[p.bando[i]];
    // Quem vai junto: família próxima, amigos de verdade e quem recusa os mesmos costumes.
    const recusam = (j: number) => Math.min(2, recusamJuntos(s, i, j));
    const seguidores: number[] = [];
    for (const j of s.membros[antigo.id]) {
      if (j === i || p.idade[j] < 12) continue;
      const familia = p.ehFamilia(i, p.uid[j]) && p.idade[j] >= 12;
      const af = p.afeto(j, p.uid[i]);
      const fidelidadeAntiga = antigo.lider ? Math.max(0, p.afeto(j, antigo.lider)) : 0;
      // Quem pensa parecido com o fundador (e diferente do grupo) tende a ir junto.
      const ideias = (similaridadeCrencas(s, i, j) * 0.6 + recusam(j) * 0.4) * p.dissidencia[j];
      if (familia || ((af > 0.3 || ideias > 0.25) && s.rng.chance(af + ideias - fidelidadeAntiga * 0.5)))
        seguidores.push(j);
    }
    if (seguidores.length < 2) return false;
    const lugar = escolherAcampamento(s, antigo.x, antigo.z, 140, 320, antigo.id);
    if (!lugar) return false;
    const g = criarGrupo(s, nomeNovoGrupo(s, i), lugar[0], lugar[1]);
    antigo.ultimaDivisao = s.tempo;
    for (const j of [i, ...seguidores]) trocarDeGrupo(s, j, g);
    s.grupos[g].lider = p.uid[i];
    s.grupos[g].lideranca = true;
    ajustarRelacaoGrupos(s, g, antigo.id, -0.2);
    p.status[i] = Math.min(100, p.status[i] + 20);
    p.registrar(i, `${s.dataCurta()}: fundou ${nomeCom(s.grupos[g], 'o')}.`);
    s.evento(
      'grupo',
      `${p.nomes[i]} saiu ${nomeCom(antigo, 'do')} com ${seguidores.length} pessoas e fundou ${nomeCom(s.grupos[g], 'o')}.${motivo(s, i, seguidores, antigo.costumes)}`,
      [p.uid[i]],
    );
    irPara(s, i, lugar[0], lugar[1], 4);
    return true;
  },
  chegar: (s, i) => terminar(s, i),
  fazer: (s, i) => terminar(s, i),
  pensar: (_s, _i, indo) =>
    indo ? 'Chega de obedecer. Vamos fazer nosso próprio grupo.' : 'Aqui será nosso lugar.',
};

export const migrar: DefAcao = {
  nome: ['Levando o grupo para outro lugar', 'Migrando'],
  idadeMin: 16,
  pontuar: (s, i) => {
    const p = s.pessoas;
    if (!souLider(s, i) || s.ehNoite || !s.deVezEmQuando(i, 13)) return IMPOSSIVEL;
    const g = s.grupos[p.bando[i]];
    if (s.tempo - g.fundado < 5 * DIA || s.marchas.has(g.id) || g.tracado) return IMPOSSIVEL;
    const esc = escassezNoAcampamento(s, g.id);
    // Ninguém larga casas e roças sem estar passando fome de verdade.
    if (esc < (g.aldeia ? 0.95 : 0.55)) return IMPOSSIVEL;
    return esc * 0.9 + p.traco(i, T.Abertura) * 0.2 - p.traco(i, T.Tradicao) * 0.3 - 0.3;
  },
  iniciar: (s, i) => {
    const p = s.pessoas;
    const g = s.grupos[p.bando[i]];
    const lugar = escolherAcampamento(s, g.x, g.z, 180, 450, g.id);
    if (!lugar) return false;
    if (g.aldeia) deixarDeSerAldeia(s, g);
    mudarAcampamento(s, g.id, lugar[0], lugar[1]);
    g.fundado = s.tempo;
    s.evento(
      'grupo',
      `${p.nomes[i]} levou ${nomeCom(g, 'o')} para um novo acampamento, em busca de comida.`,
      [p.uid[i]],
    );
    for (const j of s.membros[g.id]) p.registrar(j, `${s.dataCurta()}: o grupo migrou para um novo lugar.`);
    irPara(s, i, lugar[0], lugar[1], 4);
    return true;
  },
  chegar: (s, i) => terminar(s, i),
  fazer: (s, i) => terminar(s, i),
  pensar: (s, i, indo, alvo) => {
    if (!s.marchas.has(s.pessoas.bando[i]))
      return indo ? 'Aqui não tem mais comida. Vamos embora!' : 'Este lugar parece bom.';
    return alvo ? `Vamos todos com ${alvo}. Espero que valha a pena.` : 'A voz mandou partir, e eu vou.';
  },
};

export const expulsar: DefAcao = {
  nome: ['Indo expulsar alguém', 'Expulsando'],
  idadeMin: 18,
  pontuar: (s, i, c) => {
    const p = s.pessoas;
    if (!souLider(s, i) || c.inimigo < 0) return IMPOSSIVEL;
    const j = c.inimigo;
    if (p.bando[j] !== p.bando[i] || c.afetoInimigo > -0.5 || p.ehFamilia(i, p.uid[j])) return IMPOSSIVEL;
    return (
      -c.afetoInimigo * (0.4 + p.traco(i, T.Agressividade) * 0.3 + p.traco(i, T.Rancor) * 0.3) -
      p.traco(i, T.Empatia) * 0.3 -
      0.3
    );
  },
  iniciar: (s, i, c) => {
    irAPessoa(s, i, c.inimigo, 2.5);
    return true;
  },
  chegar: (s, i) => fazerAqui(s, i, 3),
  fazer: (s, i, dt) => {
    const p = s.pessoas;
    p.visual[i] = Visual.Lutando;
    p.timer[i] -= dt;
    if (p.timer[i] > 0) return;
    const j = alvoValido(s, i);
    if (j >= 0 && p.bando[j] === p.bando[i]) {
      const antigo = s.grupos[p.bando[i]];
      // O expulso vai para um grupo onde tenha amigos, ou vira um solitário.
      const amigo = amigoDeFora(s, j);
      let destino = amigo >= 0 ? p.bando[amigo] : -1;
      if (destino < 0) {
        const lugar = escolherAcampamento(s, antigo.x, antigo.z, 150, 350, antigo.id);
        if (lugar)
          destino = criarGrupo(
            s,
            `Bando exilado de ${antigo.nome.replace(/^(Bando|Família)( exilado)? de /, '')}`,
            lugar[0],
            lugar[1],
          );
      }
      if (destino >= 0) {
        trocarDeGrupo(s, j, destino);
        p.raiva[j] = Math.min(1, p.raiva[j] + 0.5);
        p.ajustarRelacao(j, p.uid[i], -0.4, -0.4);
        p.lembrar(j, {
          tipo: 'machucou',
          texto: `${p.nomes[i]} me expulsou do grupo.`,
          uid: p.uid[i],
          forca: 0.8,
          tempo: s.tempo,
        });
        p.registrar(j, `${s.dataCurta()}: foi expulso ${nomeCom(antigo, 'do')}.`);
        s.evento('grupo', `${p.nomes[i]} expulsou ${p.nomes[j]} ${nomeCom(antigo, 'do')}.`, [
          p.uid[i],
          p.uid[j],
        ]);
        p.status[i] = Math.min(100, p.status[i] + 6);
        if (p.fase[j] !== Fase.Livre) terminar(s, j);
      }
    }
    terminar(s, i);
  },
  pensar: (_s, _i, indo, alvo) =>
    indo ? `${alvo} não é mais bem-vindo aqui.` : `Vai embora, ${alvo}, e não volte!`,
};

/** Líder de outro grupo (aliado ou não) a até 400 m. */
function outroLiderPerto(s: Simulacao, i: number, aliado: boolean): number {
  const p = s.pessoas;
  let melhor = -1;
  let dm = 400;
  for (const g of s.gruposCheios) {
    if (g.id === p.bando[i] || !g.lider || saoAliados(s, p.bando[i], g.id) !== aliado) continue;
    if (emGuerra(s, p.bando[i], g.id)) continue;
    const j = p.indiceDoUid(g.lider);
    if (j < 0 || Math.abs(p.z[j] - p.z[i]) > dm) continue;
    const d = dist(p.x[j], p.z[j], p.x[i], p.z[i]);
    if (d < dm) {
      dm = d;
      melhor = j;
    }
  }
  return melhor;
}

export const fazerAlianca: DefAcao = {
  nome: ['Indo propor aliança', 'Negociando aliança'],
  idadeMin: 18,
  pontuar: (s, i) => {
    const p = s.pessoas;
    if (!souLider(s, i) || s.ehNoite || !s.deVezEmQuando(i, 5)) return IMPOSSIVEL;
    if (s.grupos[p.bando[i]].aliados.length >= 2) return IMPOSSIVEL;
    const j = outroLiderPerto(s, i, false);
    if (j < 0) return IMPOSSIVEL;
    const rel = relacaoGrupos(s, p.bando[i], p.bando[j]);
    if (rel < -0.3) return IMPOSSIVEL;
    return (
      0.05 +
      rel * 0.6 +
      // Quem troca há tempo já confia; quem tem um inimigo procura amigos.
      Math.min(0.2, (s.trocas.get(chaveGrupos(p.bando[i], p.bando[j]))?.n ?? 0) * 0.02) +
      (guerrasDe(s, p.bando[i]).length ? 0.2 : 0) +
      p.traco(i, T.Amabilidade) * 0.3 +
      p.traco(i, T.Inteligencia) * 0.1 -
      p.crenca(i, C.EstranhosPerigosos) * 0.3 -
      p.traco(i, T.Desconfianca) * 0.2
    );
  },
  iniciar: (s, i) => {
    const j = outroLiderPerto(s, i, false);
    if (j < 0) return false;
    irAPessoa(s, i, j, 2.5);
    return true;
  },
  chegar: (s, i) => fazerAqui(s, i, 10),
  fazer: (s, i, dt) => {
    const p = s.pessoas;
    p.timer[i] -= dt;
    if (p.timer[i] > 0) return;
    const j = alvoValido(s, i);
    if (j >= 0) {
      const a = p.bando[i];
      const b = p.bando[j];
      const aceita =
        0.25 +
        relacaoGrupos(s, a, b) * 0.6 +
        p.afeto(j, p.uid[i]) * 0.4 +
        p.traco(j, T.Amabilidade) * 0.3 -
        p.traco(j, T.Desconfianca) * 0.3;
      if (s.rng.chance(Math.max(0.02, Math.min(0.9, aceita)))) {
        s.grupos[a].aliados.push(b);
        s.grupos[b].aliados.push(a);
        ajustarRelacaoGrupos(s, a, b, 0.3);
        p.ajustarRelacao(i, p.uid[j], 0.2, 0.25);
        p.ajustarRelacao(j, p.uid[i], 0.2, 0.25);
        s.evento(
          'alianca',
          `${nomeCom(s.grupos[a], 'O')} e ${nomeCom(s.grupos[b], 'o')} fizeram uma aliança.`,
          [p.uid[i], p.uid[j]],
        );
      } else {
        ajustarRelacaoGrupos(s, a, b, 0.03);
      }
    }
    terminar(s, i);
  },
  pensar: (_s, _i, indo, alvo) =>
    indo ? `Se o grupo de ${alvo} ficar do nosso lado, ninguém nos ataca.` : `Vamos ser amigos, ${alvo}.`,
};

export const trairAlianca: DefAcao = {
  nome: ['Traindo a aliança', 'Traindo a aliança'],
  idadeMin: 18,
  pontuar: (s, i) => {
    const p = s.pessoas;
    if (!souLider(s, i) || !s.deVezEmQuando(i, 9)) return IMPOSSIVEL;
    const g = s.grupos[p.bando[i]];
    if (g.aliados.length === 0) return IMPOSSIVEL;
    const sujo = p.traco(i, T.Manipulacao) + p.traco(i, T.Desonestidade) + p.traco(i, T.Ganancia);
    if (sujo < 1.6) return IMPOSSIVEL;
    return (sujo - 1.6) * 0.8 + falta(p.comida[i]) * 0.3 - p.traco(i, T.Lealdade) * 0.6 - 0.2;
  },
  iniciar: (s, i) => {
    const p = s.pessoas;
    const g = s.grupos[p.bando[i]];
    const b = g.aliados[s.rng.inteiro(0, g.aliados.length - 1)];
    const outro = s.grupos[b];
    g.aliados = g.aliados.filter((x) => x !== b);
    outro.aliados = outro.aliados.filter((x) => x !== g.id);
    ajustarRelacaoGrupos(s, g.id, b, -0.6);
    // O líder traído guarda rancor.
    const l = p.indiceDoUid(outro.lider);
    if (l >= 0) {
      p.ajustarRelacao(l, p.uid[i], -0.5, -0.7);
      p.lembrar(l, {
        tipo: 'machucou',
        texto: `${p.nomes[i]} traiu nossa aliança.`,
        uid: p.uid[i],
        forca: 0.8,
        tempo: s.tempo,
      });
    }
    p.status[i] = Math.min(100, p.status[i] + 5);
    s.evento('alianca', `${p.nomes[i]}, ${nomeCom(g, 'do')}, traiu a aliança com ${nomeCom(outro, 'o')}.`, [
      p.uid[i],
    ]);
    // Aproveita para pegar a comida deles, se houver.
    const pilha = s.pilhaDoGrupo(b, false);
    if (pilha >= 0 && s.construcoes.valor[pilha] > 20) {
      p.acao[i] = Acao.RoubarComida;
      p.alvoPessoa[i] = -1;
      p.alvoRecurso[i] = pilha;
      irPara(s, i, s.construcoes.x[pilha] + 1, s.construcoes.z[pilha] + 1, 2);
      return true;
    }
    terminar(s, i);
    return true;
  },
  fazer: (s, i) => terminar(s, i),
  pensar: (s, i) => frase2(s, i),
};

function frase2(s: Simulacao, i: number): string {
  return s.pessoas.traco(i, T.Manipulacao) > 0.6 ? 'Eles confiaram em mim. Que tolos.' : 'Cada um por si.';
}

/** Quanto cada motivo pesa agora para i: [caçar juntos, se proteger, ninguém passar fome, enfrentar o frio]. */
export function motivosDeUniao(s: Simulacao, i: number): number[] {
  const p = s.pessoas;
  const fome = 1 - p.comida[i] / 100;
  const frio = s.estacao === 'Inverno' || s.estacao === 'Outono' ? 0.3 : 0;
  return [
    (p.ferramenta[i] > 0 ? 0.25 : 0.1) + fome * 0.35 + p.traco(i, T.Coragem) * 0.15,
    (1 - p.seguranca[i] / 100) * 0.6 + p.medo[i] * 0.4,
    escassezNoAcampamento(s, p.bando[i]) * 0.5 + fome * 0.3,
    frio + (1 - p.calor[i] / 100) * 0.5,
  ];
}

/** Família/bando vizinho que dá para convidar, e quem fala por ele (líder ou o adulto mais velho). */
function familiaParaConvidar(s: Simulacao, i: number): number {
  const p = s.pessoas;
  const meu = s.grupos[p.bando[i]];
  const meus = s.membros[meu.id].length;
  let melhor = -1;
  let dm = 320;
  for (const g of s.gruposCheios) {
    if (g.id === meu.id || Math.abs(g.z - meu.z) > dm) continue;
    const n = s.membros[g.id].length;
    // Um bando não alimenta muita gente; uma aldeia, sim.
    if (n === 0 || g.aldeia || n + meus > (meu.aldeia ? 100 : 50)) continue;
    if (relacaoGrupos(s, meu.id, g.id) < -0.3 || emGuerra(s, meu.id, g.id)) continue;
    // Famílias sem líder são as mais fáceis de convencer: contam como se estivessem mais perto.
    const d = dist(g.x, g.z, meu.x, meu.z) * (g.lider ? 1.8 : 1);
    if (d >= dm) continue;
    let chefe = g.lider ? p.indiceDoUid(g.lider) : -1;
    if (chefe < 0)
      for (const j of s.membros[g.id])
        if (p.idade[j] >= 18 && (chefe < 0 || p.idade[j] > p.idade[chefe])) chefe = j;
    if (chefe < 0) continue;
    dm = d;
    melhor = chefe;
  }
  return melhor;
}

/**
 * Unir famílias: alguém ambicioso, num aperto (fome, medo, frio, caça difícil), tem a ideia de juntar
 * forças e vai convencer outra família. Se aceitarem, todos passam a viver juntos e quem propôs
 * vira o líder. É assim que a liderança nasce: ninguém começa mandando.
 */
export const unir: DefAcao = {
  nome: ['Indo chamar outra família', 'Propondo viverem juntos'],
  idadeMin: 18,
  pontuar: (s, i) => {
    const p = s.pessoas;
    if (s.ehNoite || !s.deVezEmQuando(i, 7)) return IMPOSSIVEL;
    const g = s.grupos[p.bando[i]];
    if (!g || (g.lider && g.lider !== p.uid[i]) || s.membros[g.id].length >= (g.aldeia ? 95 : 45))
      return IMPOSSIVEL;
    if (s.tempo - (s.ultimaProposta.get(p.uid[i]) ?? -1e9) < 4 * DIA) return IMPOSSIVEL;
    if (familiaParaConvidar(s, i) < 0) return IMPOSSIVEL;
    const motivo = Math.max(...motivosDeUniao(s, i));
    const jeito = p.traco(i, T.Ambicao) * 0.5 + p.traco(i, T.Extroversao) * 0.3 + p.traco(i, T.Coragem) * 0.2;
    return (
      -0.26 +
      jeito * 0.45 +
      motivo * 0.35 +
      p.crenca(i, C.TriboPrimeiro) * 0.1 -
      p.traco(i, T.Desconfianca) * 0.15
    );
  },
  iniciar: (s, i) => {
    const p = s.pessoas;
    const j = familiaParaConvidar(s, i);
    if (j < 0) return false;
    const m = motivosDeUniao(s, i);
    p.alvoRecurso[i] = m.indexOf(Math.max(...m));
    s.ultimaProposta.set(p.uid[i], s.tempo);
    irAPessoa(s, i, j, 2.5);
    return true;
  },
  chegar: (s, i) => fazerAqui(s, i, 12),
  fazer: (s, i, dt) => {
    const p = s.pessoas;
    p.visual[i] = Visual.Parado;
    p.timer[i] -= dt;
    if (p.timer[i] > 0) return;
    const j = alvoValido(s, i);
    const motivo = OBJETIVOS[p.alvoRecurso[i]] ?? OBJETIVOS[0];
    if (j >= 0 && p.bando[j] !== p.bando[i]) {
      const meu = s.grupos[p.bando[i]];
      const deles = s.grupos[p.bando[j]];
      const r = p.relacao(j, p.uid[i]);
      const necessidade =
        (1 - p.comida[j] / 100) * 0.3 +
        (1 - p.seguranca[j] / 100) * 0.3 +
        (1 - p.calor[j] / 100) * 0.2 +
        (s.membros[deles.id].length < 6 ? 0.15 : 0);
      const aceita =
        0.1 +
        (r >= 0 ? p.relAfeto[r] * 0.5 + p.relConfianca[r] * 0.3 + p.relRespeito[r] * 0.3 : -0.05) +
        necessidade * 0.5 +
        p.traco(j, T.Conformismo) * 0.15 +
        p.crenca(j, C.TriboPrimeiro) * 0.1 +
        relacaoGrupos(s, meu.id, deles.id) * 0.4 -
        p.traco(j, T.Teimosia) * 0.2 -
        p.traco(j, T.Desconfianca) * 0.2 -
        p.crenca(j, C.EstranhosPerigosos) * 0.15 -
        (deles.lider ? 0.3 : 0) +
        // Casas firmes e comida guardada atraem.
        (meu.aldeia ? 0.15 + Math.min(0.15, estoqueDoGrupo(s, meu.id) / 2000) : 0) -
        (s.membros[deles.id].length > s.membros[meu.id].length * 1.5 ? 0.15 : 0) +
        (p.traco(i, T.Extroversao) + p.traco(i, T.Manipulacao)) * 0.1;
      if (s.rng.chance(Math.max(0.03, Math.min(0.85, aceita))))
        juntarFamilias(s, i, deles.id, p.alvoRecurso[i]);
      else {
        p.ajustarRelacao(i, p.uid[j], -0.04);
        s.pensamentosDeus.set(p.uid[i], {
          texto: 'Não quiseram... sozinhos vai ser mais difícil.',
          ate: s.tempo + 600,
        });
        s.eventoPessoal(
          i,
          'grupo',
          `${p.nomes[i]} chamou ${nomeCom(deles, 'o')} para viverem juntos (${motivo}), mas não quiseram.`,
        );
      }
    }
    terminar(s, i);
  },
  pensar: (s, i, indo, alvo) => {
    const motivo = OBJETIVOS[s.pessoas.alvoRecurso[i]] ?? OBJETIVOS[0];
    return indo
      ? `Sozinhos não vamos longe. Vou chamar a família de ${alvo} para ${motivo}.`
      : `${alvo}, juntos a gente consegue ${motivo}. Venham viver com a gente!`;
  },
};

/** A família `g` vem viver com o grupo de i, e i vira o líder. */
export function juntarFamilias(s: Simulacao, i: number, g: number, objetivo: number): void {
  const p = s.pessoas;
  const meu = s.grupos[p.bando[i]];
  const deles = s.grupos[g];
  const nomeDeles = nomeCom(deles, 'o');
  const novos = [...s.membros[g]];
  for (const m of novos) {
    p.bando[m] = meu.id;
    p.ajustarRelacao(m, p.uid[i], 0.1, 0.15, 0.2);
    p.registrar(m, `${s.dataCurta()}: foi viver com ${nomeCom(meu, 'o')}, liderado por ${p.nomes[i]}.`);
  }
  juntarHerancas(deles, meu);
  acabarGrupo(s, g);
  // Gente nova se conhece aos poucos.
  const antigos = s.membros[meu.id];
  for (const m of novos)
    for (let t = 0; t < 3 && antigos.length; t++) {
      const o = antigos[s.rng.inteiro(0, antigos.length - 1)];
      const af = s.rng.normal() * 0.15 + 0.1;
      p.ajustarRelacao(m, p.uid[o], af, af * 0.5);
      p.ajustarRelacao(o, p.uid[m], af, af * 0.5);
    }
  const primeiraVez = !meu.lideranca || meu.lider !== p.uid[i];
  meu.lider = p.uid[i];
  meu.lideranca = true;
  meu.objetivo = objetivo;
  if (meu.nome.startsWith('Família')) meu.nome = `Bando de ${p.nomes[i]}`;
  recontarMembros(s);
  p.status[i] = Math.min(100, p.status[i] + 20);
  const total = s.membros[meu.id].length;
  const motivo = OBJETIVOS[objetivo] ?? OBJETIVOS[0];
  p.registrar(i, `${s.dataCurta()}: convenceu ${nomeDeles} a viver junto para ${motivo} e virou líder.`);
  const ela = p.sexo[i] === 0;
  s.evento(
    'lider',
    primeiraVez
      ? `${p.nomes[i]} convenceu ${nomeDeles} a se juntar a ${ela ? 'ela' : 'ele'} para ${motivo}. ${p.nomes[i]} agora lidera ${nomeCom(meu, 'o')} (${total} pessoas).`
      : `${nomeDeles[0].toUpperCase()}${nomeDeles.slice(1)} se juntou ${nomeCom(meu, 'ao')}, de ${p.nomes[i]} (${total} pessoas).`,
    [p.uid[i]],
  );
}
