import type { Simulacao } from '../../simulacao';
import { Acao, Fase, MAX_RELACOES, Visual } from '../../pessoas/pessoas';
import { T } from '../../pessoas/tracos';
import { C } from '../../cultura/crencas';
import {
  afetoPeloGrupo,
  ajustarRelacaoGrupos,
  criarGrupo,
  escolherAcampamento,
  mudarAcampamento,
  relacaoGrupos,
  saoAliados,
  trocarDeGrupo,
} from '../../social/grupos';
import { type DefAcao, falta, IMPOSSIVEL } from './tipos';
import { alvoValido, fazerAqui, irAPessoa, irPara, irParaAcampamento, terminar } from '../util';

const DIA = 600;

function souLider(s: Simulacao, i: number): boolean {
  const g = s.grupos[s.pessoas.bando[i]];
  return !!g && g.lider === s.pessoas.uid[i];
}

/** Quanto falta comida em volta do acampamento (0 = farto, 1 = nada). */
export function escassezNoAcampamento(s: Simulacao, g: number): number {
  const grupo = s.grupos[g];
  let frutas = 0;
  const r2 = 160 * 160;
  for (let k = 0; k < s.recursos.quantidade; k++) {
    if ((s.recursos.x[k] - grupo.x) ** 2 + (s.recursos.z[k] - grupo.z) ** 2 < r2)
      frutas += s.recursos.frutos[k];
  }
  const membros = Math.max(1, s.membros[g].length);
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
    if (s.tick % 7 !== i % 7) return IMPOSSIVEL; // avaliado raramente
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
    p.registrar(i, `${s.dataCurta()}: deixou o ${antigo.nome} e foi para o ${novo.nome}.`);
    s.evento('grupo', `${p.nomes[i]} deixou o ${antigo.nome} e se juntou ao ${novo.nome}.`, [p.uid[i]]);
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

export const formarGrupo: DefAcao = {
  nome: ['Fundando um novo grupo', 'Fundando um novo grupo'],
  idadeMin: 18,
  pontuar: (s, i) => {
    const p = s.pessoas;
    if (s.tick % 11 !== i % 11 || s.ehNoite) return IMPOSSIVEL;
    const g = s.grupos[p.bando[i]];
    if (!g || g.lider === p.uid[i] || s.tempo - g.ultimaDivisao < 8 * DIA) return IMPOSSIVEL;
    const tamanho = s.membros[g.id].length;
    if (tamanho < 16) return IMPOSSIVEL;
    const odeioLider = g.lider ? -Math.min(0, p.afeto(i, g.lider)) : 0;
    const lotado = Math.max(0, (tamanho - 22) / 20);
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
    // Quem vai junto: família próxima e amigos de verdade.
    const seguidores: number[] = [];
    for (const j of s.membros[antigo.id]) {
      if (j === i || p.idade[j] < 12) continue;
      const familia = p.ehFamilia(i, p.uid[j]) && p.idade[j] >= 12;
      const af = p.afeto(j, p.uid[i]);
      const fidelidadeAntiga = antigo.lider ? Math.max(0, p.afeto(j, antigo.lider)) : 0;
      // Quem pensa parecido com o fundador (e diferente do grupo) tende a ir junto.
      const ideias = similaridadeCrencas(s, i, j) * p.dissidencia[j] * 0.6;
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
    ajustarRelacaoGrupos(s, g, antigo.id, -0.2);
    p.status[i] = Math.min(100, p.status[i] + 20);
    p.registrar(i, `${s.dataCurta()}: fundou o ${s.grupos[g].nome}.`);
    s.evento(
      'grupo',
      `${p.nomes[i]} saiu do ${antigo.nome} com ${seguidores.length} pessoas e fundou o ${s.grupos[g].nome}.`,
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
    if (!souLider(s, i) || s.ehNoite || s.tick % 13 !== i % 13) return IMPOSSIVEL;
    const g = s.grupos[p.bando[i]];
    if (s.tempo - g.fundado < 5 * DIA) return IMPOSSIVEL;
    const esc = escassezNoAcampamento(s, g.id);
    if (esc < 0.55) return IMPOSSIVEL;
    return esc * 0.9 + p.traco(i, T.Abertura) * 0.2 - p.traco(i, T.Tradicao) * 0.3 - 0.3;
  },
  iniciar: (s, i) => {
    const p = s.pessoas;
    const g = s.grupos[p.bando[i]];
    const lugar = escolherAcampamento(s, g.x, g.z, 180, 450, g.id);
    if (!lugar) return false;
    mudarAcampamento(s, g.id, lugar[0], lugar[1]);
    g.fundado = s.tempo;
    s.evento('grupo', `${p.nomes[i]} levou o ${g.nome} para um novo acampamento, em busca de comida.`, [
      p.uid[i],
    ]);
    for (const j of s.membros[g.id]) p.registrar(j, `${s.dataCurta()}: o grupo migrou para um novo lugar.`);
    irPara(s, i, lugar[0], lugar[1], 4);
    return true;
  },
  chegar: (s, i) => terminar(s, i),
  fazer: (s, i) => terminar(s, i),
  pensar: (_s, _i, indo) => (indo ? 'Aqui não tem mais comida. Vamos embora!' : 'Este lugar parece bom.'),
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
          destino = criarGrupo(s, `Exilados de ${antigo.nome.replace(/^Bando de /, '')}`, lugar[0], lugar[1]);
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
        p.registrar(j, `${s.dataCurta()}: foi expulso do ${antigo.nome}.`);
        s.evento('grupo', `${p.nomes[i]} expulsou ${p.nomes[j]} do ${antigo.nome}.`, [p.uid[i], p.uid[j]]);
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
  for (const g of s.grupos) {
    if (!g.ativo || g.id === p.bando[i] || !g.lider || saoAliados(s, p.bando[i], g.id) !== aliado) continue;
    const j = p.indiceDoUid(g.lider);
    if (j < 0) continue;
    const d = Math.hypot(p.x[j] - p.x[i], p.z[j] - p.z[i]);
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
    if (!souLider(s, i) || s.ehNoite || s.tick % 5 !== i % 5) return IMPOSSIVEL;
    if (s.grupos[p.bando[i]].aliados.length >= 2) return IMPOSSIVEL;
    const j = outroLiderPerto(s, i, false);
    if (j < 0) return IMPOSSIVEL;
    const rel = relacaoGrupos(s, p.bando[i], p.bando[j]);
    if (rel < -0.3) return IMPOSSIVEL;
    return (
      0.05 +
      rel * 0.6 +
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
        s.evento('alianca', `O ${s.grupos[a].nome} e o ${s.grupos[b].nome} fizeram uma aliança.`, [
          p.uid[i],
          p.uid[j],
        ]);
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
    if (!souLider(s, i) || s.tick % 9 !== i % 9) return IMPOSSIVEL;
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
    s.evento('alianca', `${p.nomes[i]}, do ${g.nome}, traiu a aliança com o ${outro.nome}.`, [p.uid[i]]);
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
