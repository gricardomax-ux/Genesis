import { casar } from '../../cultura/costumes';
import { dist, rumoAte } from '../../mundo/geo';
import { Acao, Fase, Visual } from '../../pessoas/pessoas';
import { T } from '../../pessoas/tracos';
import { C } from '../../cultura/crencas';
import { CONHECIMENTOS } from '../../cultura/conhecimentos';
import { ajustarRelacaoGrupos, nomeCom } from '../../social/grupos';
import { type DefAcao, falta, frase, IMPOSSIVEL } from './tipos';
import { alvoValido, envolver, fazerAqui, irAPessoa, irPara, terminar } from '../util';

export const dividirComida: DefAcao = {
  nome: ['Indo dividir comida', 'Dividindo comida'],
  idadeMin: 6,
  pontuar: (s, i, c) => {
    const p = s.pessoas;
    if (p.carregando[i] < 15 || c.famintoQuerido < 0) return IMPOSSIVEL;
    const j = c.famintoQuerido;
    const filho = p.filhos[i].includes(p.uid[j]) ? p.traco(i, T.Protecao) * 0.5 : 0;
    return (
      (0.2 +
        p.traco(i, T.Empatia) * 0.6 +
        p.traco(i, T.Amabilidade) * 0.2 +
        p.crenca(i, C.DividirComida) * 0.4 -
        p.traco(i, T.Egoismo) * 0.6 -
        p.traco(i, T.Ganancia) * 0.3 +
        filho) *
      (0.4 + falta(p.comida[j]))
    );
  },
  iniciar: (s, i, c) => {
    irAPessoa(s, i, c.famintoQuerido);
    return true;
  },
  chegar: (s, i) => fazerAqui(s, i, 2),
  fazer: (s, i, dt) => {
    const p = s.pessoas;
    p.timer[i] -= dt;
    if (p.timer[i] > 0) return;
    const j = alvoValido(s, i);
    if (j >= 0) {
      const v = Math.min(p.carregando[i], 30);
      p.carregando[i] -= v;
      const comer = Math.min(v, 100 - p.comida[j]);
      p.comida[j] += comer;
      p.carregando[j] += v - comer;
      p.ajustarRelacao(j, p.uid[i], 0.12, 0.1, 0.03);
      p.ajustarRelacao(i, p.uid[j], 0.03);
      p.lembrar(j, {
        tipo: 'ajudou',
        texto: `${p.nomes[i]} dividiu comida comigo.`,
        uid: p.uid[i],
        forca: 0.6,
        tempo: s.tempo,
      });
      if (p.bando[i] !== p.bando[j]) ajustarRelacaoGrupos(s, p.bando[i], p.bando[j], 0.02);
      p.status[i] = Math.min(100, p.status[i] + 3);
    }
    terminar(s, i);
  },
  pensar: (_s, _i, indo, alvo) =>
    indo ? `${alvo} está com fome. Vou dividir o que tenho.` : `Toma, ${alvo}, come.`,
};

export const roubarComida: DefAcao = {
  nome: ['Indo roubar comida', 'Roubando comida'],
  idadeMin: 6,
  pontuar: (s, i, c) => {
    const p = s.pessoas;
    const fome = falta(p.comida[i]);
    const desonesto = p.traco(i, T.Desonestidade);
    if (desonesto < 0.45 && p.comida[i] > 15) return IMPOSSIVEL;
    if (p.comida[i] > 70 && p.traco(i, T.Ganancia) < 0.7) return IMPOSSIVEL;
    const temAlvo = c.comComida >= 0 || s.pilhaAlheiaPerto(i) >= 0;
    if (!temAlvo) return IMPOSSIVEL;
    let u =
      (fome * fome * 1.2 + p.traco(i, T.Ganancia) * 0.25 + p.traco(i, T.Inveja) * 0.15) * desonesto +
      p.crenca(i, C.RoubarComFome) * fome * 0.6 -
      p.traco(i, T.Empatia) * 0.3 -
      p.crenca(i, C.DividirComida) * 0.2 -
      0.25;
    if (c.comComida >= 0 && p.afeto(i, p.uid[c.comComida]) > 0.3) u -= 0.5;
    return u;
  },
  iniciar: (s, i, c) => {
    const p = s.pessoas;
    if (c.comComida >= 0) {
      p.alvoRecurso[i] = -1;
      irAPessoa(s, i, c.comComida);
      return true;
    }
    const pilha = s.pilhaAlheiaPerto(i);
    if (pilha < 0) return false;
    p.alvoPessoa[i] = -1;
    p.alvoRecurso[i] = pilha;
    irPara(s, i, s.construcoes.x[pilha] + 1, s.construcoes.z[pilha] + 1, 2);
    return true;
  },
  chegar: (s, i) => fazerAqui(s, i, 2),
  fazer: (s, i, dt) => {
    const p = s.pessoas;
    p.visual[i] = Visual.Agachado;
    p.timer[i] -= dt;
    if (p.timer[i] > 0) return;
    const j = alvoValido(s, i);
    if (j >= 0) {
      const v = p.carregando[j] * 0.5;
      p.carregando[j] -= v;
      p.carregando[i] += v;
      const dormindo = p.acao[j] === Acao.Dormir && p.fase[j] === Fase.Fazendo;
      const percebeu = s.rng.chance(dormindo ? 0.15 : 0.35 + p.traco(j, T.Desconfianca) * 0.4);
      if (percebeu) {
        p.raiva[j] = Math.min(1, p.raiva[j] + 0.5);
        p.ajustarRelacao(j, p.uid[i], -0.4, -0.5);
        p.lembrar(j, {
          tipo: 'roubou',
          texto: `${p.nomes[i]} roubou minha comida!`,
          uid: p.uid[i],
          forca: 0.9,
          tempo: s.tempo,
        });
        if (p.bando[i] !== p.bando[j]) ajustarRelacaoGrupos(s, p.bando[i], p.bando[j], -0.08);
        s.evento('roubo', `${p.nomes[i]} roubou comida de ${p.nomes[j]}.`, [p.uid[i], p.uid[j]]);
      } else {
        s.evento('roubo', `${p.nomes[i]} roubou comida de ${p.nomes[j]} às escondidas.`, [
          p.uid[i],
          p.uid[j],
        ]);
      }
    } else {
      const pilha = p.alvoRecurso[i];
      if (pilha >= 0 && s.construcoes.ativo[pilha]) {
        const v = Math.min(40, s.construcoes.valor[pilha]);
        s.construcoes.valor[pilha] -= v;
        p.carregando[i] += v;
        const dono = s.construcoes.grupo[pilha];
        // Quem é do grupo dono e está perto percebe.
        const n = s.gradePessoas.consultar(p.x[i], p.z[i], 25, s.bufTemp);
        let viu = 0;
        for (let k = 0; k < n; k++) {
          const w = s.bufTemp[k];
          if (p.bando[w] !== dono || (p.acao[w] === Acao.Dormir && p.fase[w] === Fase.Fazendo)) continue;
          viu++;
          p.raiva[w] = Math.min(1, p.raiva[w] + 0.35);
          p.ajustarRelacao(w, p.uid[i], -0.3, -0.4);
          p.lembrar(w, {
            tipo: 'roubou',
            texto: `${p.nomes[i]} roubou a comida do nosso grupo!`,
            uid: p.uid[i],
            forca: 0.7,
            tempo: s.tempo,
          });
        }
        ajustarRelacaoGrupos(s, p.bando[i], dono, viu > 0 ? -0.12 : -0.03);
        s.evento(
          'roubo',
          `${p.nomes[i]} roubou comida da pilha ${s.grupos[dono] ? nomeCom(s.grupos[dono], 'do') : 'de outro grupo'}${viu ? '' : ' sem ninguém ver'}.`,
          [p.uid[i]],
        );
      }
    }
    terminar(s, i);
  },
  pensar: (s, i, indo, alvo) => {
    if (!indo) return 'Rápido, antes que alguém veja...';
    if (alvo) return `Estou com fome e acho que ${alvo} está escondendo comida.`;
    const pilha = s.pessoas.alvoRecurso[i];
    const g = pilha >= 0 ? s.grupos[s.construcoes.grupo[pilha]] : null;
    return `Estou com fome e ${g ? nomeCom(g, 'o') : 'o outro grupo'} tem comida guardada...`;
  },
};

export const conversar: DefAcao = {
  nome: ['Indo conversar', 'Conversando'],
  idadeMin: 3,
  pontuar: (s, i, c) => {
    const p = s.pessoas;
    if (c.n <= 1 || s.ehNoite) return IMPOSSIVEL;
    return falta(p.companhia[i]) * 0.8 * (0.5 + p.traco(i, T.Extroversao)) + 0.04;
  },
  iniciar: (s, i, c) => {
    const p = s.pessoas;
    let alvo = c.amigo;
    // Às vezes puxa conversa com alguém novo (principalmente os extrovertidos).
    if (alvo < 0 || s.rng.chance(p.traco(i, T.Extroversao) * 0.3)) {
      const k = c.viz[s.rng.inteiro(0, c.n - 1)];
      if (k !== i) alvo = k;
    }
    if (alvo < 0 || alvo === i) return false;
    if (
      p.bando[alvo] !== p.bando[i] &&
      p.afeto(i, p.uid[alvo]) === 0 &&
      p.crenca(i, C.EstranhosPerigosos) > 0.4
    )
      return false;
    irAPessoa(s, i, alvo, 2.2);
    return true;
  },
  chegar: (s, i) => {
    const p = s.pessoas;
    const j = alvoValido(s, i);
    const segundos = s.rng.entre(8, 14);
    fazerAqui(s, i, segundos);
    // O outro para para conversar se não estiver ocupado com algo importante.
    if (j >= 0 && (p.fase[j] === Fase.Livre || p.acao[j] === Acao.Descansar || p.acao[j] === Acao.Explorar)) {
      envolver(s, j, Acao.Conversar, i, segundos);
    }
  },
  fazer: (s, i, dt) => {
    const p = s.pessoas;
    p.visual[i] = Visual.Parado;
    const j = alvoValido(s, i);
    if (j >= 0) p.rumo[i] = rumoAte(p.x[i], p.z[i], p.x[j], p.z[j]);
    p.timer[i] -= dt;
    if (p.timer[i] > 0) return;
    if (j >= 0) s.aoConversar(i, j);
    terminar(s, i);
  },
  pensar: (s, i, indo, alvo) =>
    indo
      ? `Vou conversar com ${alvo}.`
      : frase(s, i, [
          `Falando com ${alvo} sobre a caça.`,
          `${alvo} tem histórias boas.`,
          `Rindo com ${alvo}.`,
          `Contando a ${alvo} o que vi hoje.`,
        ]),
};

export const ensinar: DefAcao = {
  nome: ['Indo ensinar', 'Ensinando'],
  idadeMin: 12,
  pontuar: (s, i, c) => {
    const p = s.pessoas;
    if (c.aprendiz < 0 || s.ehNoite) return IMPOSSIVEL;
    const filho = p.filhos[i].includes(p.uid[c.aprendiz]) ? p.traco(i, T.Protecao) * 0.3 : 0;
    return (
      0.1 +
      (p.traco(i, T.Conscienciosidade) + p.traco(i, T.Amabilidade)) * 0.15 +
      filho -
      p.traco(i, T.Egoismo) * 0.2
    );
  },
  iniciar: (s, i, c) => {
    s.pessoas.alvoRecurso[i] = c.conhecimentoParaEnsinar;
    irAPessoa(s, i, c.aprendiz, 2);
    return true;
  },
  chegar: (s, i) => {
    const p = s.pessoas;
    fazerAqui(s, i, 12);
    const j = alvoValido(s, i);
    if (j >= 0 && (p.fase[j] === Fase.Livre || p.acao[j] === Acao.Descansar || p.acao[j] === Acao.Explorar)) {
      envolver(s, j, Acao.Aprender, i, 12);
      p.alvoRecurso[j] = p.alvoRecurso[i]; // o aluno presta atenção no mesmo conhecimento
    }
  },
  fazer: (s, i, dt) => {
    const p = s.pessoas;
    p.visual[i] = Visual.Agachado;
    p.timer[i] -= dt;
    if (p.timer[i] > 0) return;
    const j = alvoValido(s, i);
    const k = p.alvoRecurso[i];
    if (j >= 0 && k >= 0 && !p.sabe(j, k) && s.rng.chance(0.3 + p.traco(j, T.Inteligencia) * 0.5)) {
      s.aprenderConhecimento(j, k, `aprendeu com ${p.nomes[i]}`);
      p.ajustarRelacao(j, p.uid[i], 0.08, 0.05, 0.08);
      p.status[i] = Math.min(100, p.status[i] + 4);
    }
    terminar(s, i);
  },
  pensar: (s, i, indo, alvo) => {
    const k = s.pessoas.alvoRecurso[i];
    const nome = CONHECIMENTOS[k]?.nome.toLowerCase() ?? 'algo';
    return indo ? `Vou ensinar ${alvo} a fazer ${nome}.` : `Olha, ${alvo}: é assim que se faz.`;
  },
};

export const aprender: DefAcao = {
  nome: ['Indo observar alguém', 'Aprendendo'],
  idadeMin: 3,
  pontuar: (s, i, c) => {
    const p = s.pessoas;
    if (c.mestre < 0 || s.ehNoite) return IMPOSSIVEL;
    return (
      falta(p.curiosidade[i]) * 0.45 * (0.3 + p.traco(i, T.Curiosidade)) +
      p.traco(i, T.Abertura) * 0.12 +
      0.03
    );
  },
  iniciar: (s, i, c) => {
    s.pessoas.alvoRecurso[i] = c.conhecimentoParaAprender;
    irAPessoa(s, i, c.mestre, 3);
    return true;
  },
  chegar: (s, i) => fazerAqui(s, i, 12),
  fazer: (s, i, dt) => {
    const p = s.pessoas;
    p.visual[i] = Visual.Parado;
    p.timer[i] -= dt;
    if (p.timer[i] > 0) return;
    const j = alvoValido(s, i);
    const k = p.alvoRecurso[i];
    if (j >= 0 && k >= 0 && !p.sabe(i, k) && s.rng.chance(0.12 + p.traco(i, T.Inteligencia) * 0.3)) {
      s.aprenderConhecimento(i, k, `aprendeu observando ${p.nomes[j]}`);
      p.ajustarRelacao(i, p.uid[j], 0.04, 0, 0.06);
    }
    p.curiosidade[i] = Math.min(100, p.curiosidade[i] + 20);
    terminar(s, i);
  },
  pensar: (s, i, indo, alvo) => {
    const k = s.pessoas.alvoRecurso[i];
    const nome = CONHECIMENTOS[k]?.nome.toLowerCase() ?? 'aquilo';
    return indo ? `${alvo} sabe ${nome}. Quero ver como faz.` : `Então é assim que ${alvo} faz...`;
  },
};

export const cortejar: DefAcao = {
  nome: ['Indo cortejar', 'Cortejando'],
  idadeMin: 16,
  pontuar: (s, i, c) => {
    const p = s.pessoas;
    if (p.idade[i] > 50) return IMPOSSIVEL;
    const alvo = c.parceiroPerto >= 0 ? c.parceiroPerto : c.pretendente;
    if (alvo < 0) return IMPOSSIVEL;
    // Traição só passa pela cabeça de quem é pouco leal e não acredita em casal para a vida toda.
    if (
      p.parceiro[i] !== 0 &&
      alvo !== c.parceiroPerto &&
      (p.traco(i, T.Lealdade) > 0.4 || p.crenca(i, C.CasalParaVida) > 0.25)
    )
      return IMPOSSIVEL;
    // Ter parceiro e cortejar outra pessoa é traição: só os pouco leais e com muita libido.
    const fiel =
      p.parceiro[i] !== 0 && alvo !== c.parceiroPerto
        ? 0.5 + (p.crenca(i, C.CasalParaVida) + p.traco(i, T.Lealdade)) * 0.9 - p.traco(i, T.Libido) * 0.4
        : 0;
    return (
      falta(p.reproducao[i]) * 0.9 * (0.4 + p.traco(i, T.Libido)) +
      (p.parceiro[i] === 0 ? 0.15 : 0) -
      fiel -
      (p.parceiro[i] !== 0 && alvo === c.parceiroPerto ? 0.3 : 0)
    );
  },
  iniciar: (s, i, c) => {
    const alvo = c.parceiroPerto >= 0 ? c.parceiroPerto : c.pretendente;
    if (alvo < 0) return false;
    irAPessoa(s, i, alvo, 1.6);
    return true;
  },
  chegar: (s, i) => fazerAqui(s, i, 6),
  fazer: (s, i, dt) => {
    const p = s.pessoas;
    p.timer[i] -= dt;
    if (p.timer[i] > 0) return;
    const j = alvoValido(s, i);
    if (j < 0) return terminar(s, i);
    const ocupado = p.parceiro[j] !== 0 && p.parceiro[j] !== p.uid[i];
    const fidelidade = ocupado ? 0.3 + (p.crenca(j, C.CasalParaVida) + p.traco(j, T.Lealdade)) * 0.8 : 0;
    const aceita =
      0.2 +
      p.afeto(j, p.uid[i]) * 0.6 +
      p.traco(j, T.Libido) * 0.25 +
      falta(p.reproducao[j]) * 0.3 -
      fidelidade;
    if (s.rng.chance(Math.max(0.03, Math.min(0.95, aceita)))) {
      p.ajustarRelacao(i, p.uid[j], 0.2, 0.08);
      p.ajustarRelacao(j, p.uid[i], 0.2, 0.08);
      if (p.parceiro[i] === 0 && p.parceiro[j] === 0) {
        p.parceiro[i] = p.uid[j];
        p.parceiro[j] = p.uid[i];
        const texto = `${p.nomes[i]} e ${p.nomes[j]} formaram um casal.`;
        s.evento('casal', texto, [p.uid[i], p.uid[j]]);
        p.registrar(i, `${s.dataCurta()}: formou um casal com ${p.nomes[j]}.`);
        p.registrar(j, `${s.dataCurta()}: formou um casal com ${p.nomes[i]}.`);
        casar(s, i, j);
      } else if (ocupado || (p.parceiro[i] !== 0 && p.parceiro[i] !== p.uid[j])) {
        // Traição: o parceiro de alguém pode descobrir.
        for (const [quem, traido] of [
          [i, p.indiceDoUid(p.parceiro[i])],
          [j, p.indiceDoUid(p.parceiro[j])],
        ]) {
          if (traido < 0 || traido === i || traido === j) continue;
          if (s.rng.chance(0.12 + p.traco(traido, T.Desconfianca) * 0.25)) {
            const outro = quem === i ? j : i;
            p.raiva[traido] = Math.min(1, p.raiva[traido] + 0.6);
            p.ajustarRelacao(traido, p.uid[quem], -0.5, -0.6);
            p.ajustarRelacao(traido, p.uid[outro], -0.6, -0.4);
            p.lembrar(traido, {
              tipo: 'machucou',
              texto: `${p.nomes[quem]} me traiu com ${p.nomes[outro]}.`,
              uid: p.uid[outro],
              forca: 0.9,
              tempo: s.tempo,
            });
            s.evento(
              'casal',
              `${p.nomes[traido]} descobriu que ${p.nomes[quem]} ${p.sexo[traido] === 0 ? 'a' : 'o'} traiu com ${p.nomes[outro]}.`,
              [p.uid[traido], p.uid[quem], p.uid[outro]],
            );
          }
        }
      }
      p.alvoRecurso[i] = 1; // deu certo
    } else {
      p.ajustarRelacao(i, p.uid[j], -0.04);
      p.raiva[i] = Math.min(1, p.raiva[i] + p.traco(i, T.Narcisismo) * 0.2);
      p.alvoRecurso[i] = 0;
    }
    terminar(s, i);
  },
  pensar: (_s, _i, indo, alvo) => (indo ? `${alvo} é tão especial...` : `Tentando impressionar ${alvo}.`),
};

export const acasalar: DefAcao = {
  nome: ['Indo ficar com o parceiro', 'Juntos'],
  idadeMin: 16,
  pontuar: (s, i, c) => {
    const p = s.pessoas;
    const j = c.parceiroPerto;
    if (j < 0 || p.idade[j] < 16) return IMPOSSIVEL;
    return (
      falta(p.reproducao[i]) * 1.1 * (0.4 + p.traco(i, T.Libido)) * (s.ehNoite || s.hora > 18 ? 1.3 : 0.8)
    );
  },
  iniciar: (s, i, c) => {
    irAPessoa(s, i, c.parceiroPerto, 1.2);
    return true;
  },
  chegar: (s, i) => {
    const p = s.pessoas;
    fazerAqui(s, i, 8);
    const j = alvoValido(s, i);
    if (j >= 0 && p.fase[j] !== Fase.Fazendo) envolver(s, j, Acao.Acasalar, i, 8);
  },
  fazer: (s, i, dt) => {
    const p = s.pessoas;
    p.visual[i] = Visual.Parado;
    p.timer[i] -= dt;
    if (p.timer[i] > 0) return;
    const j = alvoValido(s, i);
    if (j >= 0 && s.encarnado?.uid !== p.uid[j]) {
      p.reproducao[i] = p.reproducao[j] = 100;
      p.ajustarRelacao(i, p.uid[j], 0.05);
      p.ajustarRelacao(j, p.uid[i], 0.05);
      const mulher = p.sexo[i] === 0 ? i : p.sexo[j] === 0 ? j : -1;
      const homem = mulher === i ? j : i;
      if (mulher >= 0 && p.sexo[homem] === 1) s.tentarEngravidar(mulher, homem);
    }
    terminar(s, i);
  },
  pensar: (_s, _i, indo, alvo) => (indo ? `Quero ficar com ${alvo}.` : `Junto de ${alvo}.`),
};

export const cuidarFilho: DefAcao = {
  nome: ['Indo cuidar do filho', 'Cuidando do filho'],
  idadeMin: 14,
  pontuar: (s, i) => {
    const p = s.pessoas;
    const f = s.filhoQuePrecisa(i);
    if (f < 0) return IMPOSSIVEL;
    const longe = dist(p.x[f], p.z[f], p.x[i], p.z[i]) > 25 ? 0.25 : 0;
    return (
      p.traco(i, T.Protecao) * 0.45 +
      falta(p.comida[f]) * 1.3 +
      longe +
      (p.sexo[i] === 0 ? 0.15 : 0) -
      p.traco(i, T.Egoismo) * 0.25
    );
  },
  iniciar: (s, i) => {
    const f = s.filhoQuePrecisa(i);
    if (f < 0) return false;
    irAPessoa(s, i, f, 1.5);
    return true;
  },
  chegar: (s, i) => fazerAqui(s, i, 5),
  fazer: (s, i, dt) => {
    const p = s.pessoas;
    p.visual[i] = Visual.Agachado;
    p.timer[i] -= dt;
    if (p.timer[i] > 0) return;
    const f = alvoValido(s, i);
    if (f >= 0) {
      let dado: number;
      if (p.carregando[i] > 0) {
        dado = Math.min(p.carregando[i], 30);
        p.carregando[i] -= dado;
      } else if (p.idade[f] < 3 && p.sexo[i] === 0) {
        dado = 20; // amamenta
        p.comida[i] = Math.max(0, p.comida[i] - 6);
      } else {
        // Divide um pouco da própria comida.
        dado = Math.min(15, Math.max(0, p.comida[i] - 40));
        p.comida[i] -= dado;
      }
      if (dado === 0 && p.comida[f] < 50) {
        // Não tenho nada para dar: vou buscar frutas para a criança.
        terminar(s, i);
        if (s.iniciarAcao(i, Acao.Coletar)) return;
      }
      p.comida[f] = Math.min(100, p.comida[f] + dado);
      p.seguranca[f] = Math.min(100, p.seguranca[f] + 20);
      p.ajustarRelacao(f, p.uid[i], 0.04, 0.03);
      p.ajustarRelacao(i, p.uid[f], 0.02);
    }
    terminar(s, i);
  },
  pensar: (_s, _i, indo, alvo) => (indo ? `Preciso cuidar de ${alvo}.` : `Aqui, ${alvo}, come um pouco.`),
};

export const abandonarFilho: DefAcao = {
  nome: ['Abandonando o filho', 'Abandonando o filho'],
  idadeMin: 14,
  pontuar: (s, i) => {
    const p = s.pessoas;
    const prot = p.traco(i, T.Protecao);
    const ego = p.traco(i, T.Egoismo);
    if (prot > 0.35 || ego < 0.55 || p.comida[i] > 35) return IMPOSSIVEL;
    const f = s.filhoQuePrecisa(i);
    if (f < 0 || p.idade[f] > 6) return IMPOSSIVEL;
    return (
      (ego - prot) * 0.7 * falta(p.comida[i]) + p.traco(i, T.Crueldade) * 0.2 - p.traco(i, T.Empatia) * 0.3
    );
  },
  iniciar: (s, i) => {
    const p = s.pessoas;
    const f = s.filhoQuePrecisa(i);
    if (f < 0) return false;
    p.abandonado[f] = 1;
    p.tristeza[f] = Math.min(1, p.tristeza[f] + 0.6);
    p.ajustarRelacao(f, p.uid[i], -0.5, -0.6);
    p.lembrar(f, {
      tipo: 'machucou',
      texto: `${p.nomes[i]} me abandonou.`,
      uid: p.uid[i],
      forca: 1,
      tempo: s.tempo,
    });
    s.evento('outro', `${p.nomes[i]} abandonou ${p.sexo[f] === 0 ? 'a filha' : 'o filho'} ${p.nomes[f]}.`, [
      p.uid[i],
      p.uid[f],
    ]);
    p.registrar(i, `${s.dataCurta()}: abandonou ${p.nomes[f]}.`);
    terminar(s, i);
    return true;
  },
  fazer: (s, i) => terminar(s, i),
  pensar: () => 'Não consigo cuidar de mim e de uma criança...',
};
