import { dist, dx, leste, rumoAte } from '../../mundo/geo';
import type { Simulacao } from '../../simulacao';
import { Acao, Fase, Visual } from '../../pessoas/pessoas';
import { T } from '../../pessoas/tracos';
import { C } from '../../cultura/crencas';
import { ajustarRelacaoGrupos } from '../../social/grupos';
import { type DefAcao, IMPOSSIVEL } from './tipos';
import { alvoValido, distancia, envolver, fazerAqui, irAPessoa, irPara, terminar } from '../util';

/** Força física de luta (considera saúde, idade, sexo, temperamento e arma). */
export function forcaLuta(s: Simulacao, i: number): number {
  const p = s.pessoas;
  const id = p.idade[i];
  const fatorIdade = id < 14 ? id / 14 : id > 45 ? Math.max(0.4, 1 - (id - 45) / 40) : 1;
  return (
    (p.saude[i] / 100) *
    fatorIdade *
    (p.sexo[i] === 1 ? 1.15 : 0.9) *
    (0.6 + p.traco(i, T.Agressividade) * 0.4 + p.traco(i, T.Coragem) * 0.2) *
    (1 + p.ferramenta[i] * 0.25)
  );
}

/** A vítima de um ataque decide: revidar ou fugir. */
export function reagirAtaque(s: Simulacao, atacante: number, vitima: number): void {
  const p = s.pessoas;
  if (p.acao[vitima] === Acao.Brigar && p.alvoPessoa[vitima] === atacante) return;
  const minha = forcaLuta(s, vitima);
  const dele = forcaLuta(s, atacante);
  const coragem =
    p.traco(vitima, T.Coragem) * 0.5 + p.traco(vitima, T.Agressividade) * 0.4 + p.raiva[vitima] * 0.3;
  p.medo[vitima] = Math.min(1, p.medo[vitima] + 0.3);
  if (s.encarnado?.uid === p.uid[vitima] && !s.encarnado.vivendo) {
    // Quem corre é o jogador: parado, o corpo se defende.
    if (p.idade[vitima] >= 12) {
      envolver(s, vitima, Acao.Brigar, atacante, 1);
      p.alvoRecurso[vitima] = 8;
    }
    return;
  }
  if (p.idade[vitima] >= 12 && minha / (dele + 0.01) + coragem > 1.25) {
    envolver(s, vitima, Acao.Brigar, atacante, 10);
  } else {
    envolver(s, vitima, Acao.Fugir, atacante, 0);
    p.fase[vitima] = Fase.Livre;
    fugir.iniciar(s, vitima, s.contexto);
    p.acao[vitima] = Acao.Fugir;
  }
}

/** Quem viu a violência fica com raiva/medo do agressor; o grupo da vítima também. */
function testemunhas(s: Simulacao, agressor: number, vitima: number, peso: number): void {
  const p = s.pessoas;
  const n = s.gradePessoas.consultar(p.x[agressor], p.z[agressor], 25, s.bufTemp);
  for (let k = 0; k < n; k++) {
    const w = s.bufTemp[k];
    if (w === agressor || w === vitima) continue;
    const querVitima = p.ehFamilia(w, p.uid[vitima]) ? 1 : Math.max(0, p.afeto(w, p.uid[vitima]));
    p.ajustarRelacao(w, p.uid[agressor], -peso * (0.3 + querVitima), -peso * 0.4, 0, peso * 0.3);
    p.medo[w] = Math.min(1, p.medo[w] + peso * 0.2);
    p.seguranca[w] = Math.max(0, p.seguranca[w] - peso * 15);
  }
  if (p.bando[agressor] !== p.bando[vitima])
    ajustarRelacaoGrupos(s, p.bando[agressor], p.bando[vitima], -peso * 0.15);
}

/** Um golpe de i em j. Retorna true se j morreu. */
function golpe(s: Simulacao, i: number, j: number, letal: boolean): boolean {
  const p = s.pessoas;
  const dano = s.rng.entre(3, 10) * forcaLuta(s, i) * (letal ? 2.4 : 1);
  p.saude[j] -= dano;
  p.raiva[j] = Math.min(1, p.raiva[j] + 0.1);
  if (p.saude[j] <= 0) {
    const nome = p.nomes[i];
    s.morrer(j, letal ? `assassinado por ${nome}` : `numa briga com ${nome}`, i);
    return true;
  }
  return false;
}

export const proteger: DefAcao = {
  nome: ['Correndo para proteger', 'Protegendo'],
  idadeMin: 12,
  pontuar: (s, i, c) => {
    const p = s.pessoas;
    if (c.atacanteDeQuerido < 0) return IMPOSSIVEL;
    return (
      c.afetoVitima *
        (0.5 + p.traco(i, T.Protecao) * 0.6 + p.traco(i, T.Coragem) * 0.5 + p.traco(i, T.Lealdade) * 0.3) -
      p.traco(i, T.Egoismo) * 0.3 -
      p.medo[i] * 0.4
    );
  },
  iniciar: (s, i, c) => {
    irAPessoa(s, i, c.atacanteDeQuerido, 2);
    return true;
  },
  chegar: (s, i) => {
    const p = s.pessoas;
    const j = alvoValido(s, i);
    if (j < 0) return terminar(s, i);
    // Entra na briga contra o agressor.
    p.acao[i] = Acao.Brigar;
    fazerAqui(s, i, 10);
    p.timer[i] = 1.5;
    p.alvoRecurso[i] = 10; // golpes máximos
    const vitima = p.alvoPessoa[j];
    if (vitima >= 0) p.ajustarRelacao(vitima, p.uid[i], 0.2, 0.2, 0.1);
    s.evento(
      'violencia',
      `${p.nomes[i]} defendeu ${vitima >= 0 ? p.nomes[vitima] : 'alguém'} de ${p.nomes[j]}.`,
      [p.uid[i], p.uid[j]],
    );
    reagirAtaque(s, i, j);
  },
  fazer: (s, i) => terminar(s, i),
  pensar: (_s, _i, indo, alvo) =>
    indo ? `${alvo} está atacando alguém que eu amo!` : `Larga! Deixa em paz!`,
};

export const ameacar: DefAcao = {
  nome: ['Indo ameaçar alguém', 'Ameaçando'],
  idadeMin: 12,
  pontuar: (s, i, c) => {
    const p = s.pessoas;
    if (c.inimigo < 0 || c.afetoInimigo > -0.15) return IMPOSSIVEL;
    // Território: estranhos perto do acampamento incomodam mais.
    const g = s.grupos[p.bando[i]];
    const j = c.inimigo;
    const noTerritorio = p.bando[j] !== p.bando[i] && dist(g.x, g.z, p.x[j], p.z[j]) < 60 ? 0.25 : 0;
    return (
      -c.afetoInimigo *
        (0.3 + p.traco(i, T.Agressividade) * 0.6 + p.raiva[i] * 0.5 + p.traco(i, T.Narcisismo) * 0.2) +
      noTerritorio * p.crenca(i, C.EstranhosPerigosos) -
      p.traco(i, T.Amabilidade) * 0.3 -
      p.medo[i] * 0.3 -
      0.12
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
    if (j >= 0) {
      const razao = forcaLuta(s, i) / (forcaLuta(s, j) + 0.01);
      p.ajustarRelacao(j, p.uid[i], -0.15, -0.15, razao > 1 ? 0.05 : 0, Math.min(0.4, razao * 0.2));
      p.ajustarRelacao(i, p.uid[j], -0.05);
      p.raiva[i] = Math.max(0, p.raiva[i] - 0.25);
      p.status[i] = Math.min(100, p.status[i] + 4);
      // Quem é ameaçado pode recuar ou partir para a briga.
      const revida =
        p.traco(j, T.Agressividade) * 0.6 + p.traco(j, T.Coragem) * 0.3 + p.raiva[j] * 0.3 - razao * 0.3;
      if (p.idade[j] >= 12 && s.rng.chance(Math.max(0, Math.min(0.6, revida)))) {
        envolver(s, j, Acao.Brigar, i, 10);
        s.evento('violencia', `${p.nomes[i]} ameaçou ${p.nomes[j]}, que partiu para a briga.`, [
          p.uid[i],
          p.uid[j],
        ]);
      } else {
        p.medo[j] = Math.min(1, p.medo[j] + 0.25);
        p.seguranca[j] = Math.max(0, p.seguranca[j] - 15);
      }
    }
    terminar(s, i);
  },
  pensar: (_s, _i, indo, alvo) => (indo ? `${alvo} precisa saber quem manda aqui.` : `Some daqui, ${alvo}!`),
};

export const brigar: DefAcao = {
  nome: ['Indo brigar', 'Brigando'],
  idadeMin: 10,
  pontuar: (s, i, c) => {
    const p = s.pessoas;
    if (c.inimigo < 0 || c.afetoInimigo > -0.35) return IMPOSSIVEL;
    const j = c.inimigo;
    const razao = forcaLuta(s, i) / (forcaLuta(s, j) + 0.01);
    return (
      -c.afetoInimigo *
        (p.traco(i, T.Agressividade) * 0.8 + p.raiva[i] * 0.8 + p.crenca(i, C.ViolenciaResolve) * 0.4) *
        Math.min(1.5, razao) -
      p.traco(i, T.Amabilidade) * 0.3 -
      p.traco(i, T.Empatia) * 0.2 -
      p.medo[i] * 0.4 -
      (p.saude[i] < 50 ? 0.5 : 0) -
      0.25
    );
  },
  iniciar: (s, i, c) => {
    irAPessoa(s, i, c.inimigo, 1.8);
    s.pessoas.alvoRecurso[i] = 10;
    return true;
  },
  chegar: (s, i) => {
    const p = s.pessoas;
    const primeira = p.alvoRecurso[i] === 10; // não é só uma retomada depois de o outro se afastar
    // Quem alcança o fugitivo já chega batendo.
    fazerAqui(s, i, primeira ? 1.5 : 0.4);
    if (primeira) p.alvoRecurso[i] = 8;
    const j = alvoValido(s, i);
    if (j >= 0 && primeira) {
      s.evento('violencia', `${p.nomes[i]} e ${p.nomes[j]} estão brigando.`, [p.uid[i], p.uid[j]]);
      reagirAtaque(s, i, j);
      testemunhas(s, i, j, 0.4);
    }
  },
  fazer: (s, i, dt) => {
    const p = s.pessoas;
    const j = alvoValido(s, i);
    if (j < 0) return terminar(s, i);
    if (distancia(s, i, j) > 3) {
      // O outro se afastou: persegue um pouco, se ainda tiver raiva.
      if (p.raiva[i] > 0.4) irAPessoa(s, i, j, 1.8);
      else terminar(s, i);
      return;
    }
    p.visual[i] = Visual.Lutando;
    p.rumo[i] = rumoAte(p.x[i], p.z[i], p.x[j], p.z[j]);
    p.timer[i] -= dt;
    if (p.timer[i] > 0) return;
    p.timer[i] = 1.5;
    if (golpe(s, i, j, false)) {
      p.status[i] = Math.min(100, p.status[i] + 10);
      p.registrar(i, `${s.dataCurta()}: matou ${p.nomes[j]} numa briga.`);
      return terminar(s, i);
    }
    p.alvoRecurso[i]--;
    // Desiste quando está muito machucado, ou quando o outro já apanhou bastante.
    if (p.saude[i] < 35 || p.saude[j] < 30 || p.alvoRecurso[i] <= 0) {
      const venci = p.saude[j] < p.saude[i];
      const [v, d] = venci ? [i, j] : [j, i];
      p.ajustarRelacao(d, p.uid[v], -0.1, 0, 0.12, 0.3);
      p.ajustarRelacao(v, p.uid[d], -0.05, 0, -0.05);
      p.status[v] = Math.min(100, p.status[v] + 8);
      p.status[d] = Math.max(0, p.status[d] - 8);
      p.raiva[v] = Math.max(0, p.raiva[v] - 0.5);
      p.lembrar(d, {
        tipo: 'perdeu',
        texto: `Perdi uma briga para ${p.nomes[v]}.`,
        uid: p.uid[v],
        forca: 0.7,
        tempo: s.tempo,
      });
      p.lembrar(v, {
        tipo: 'venceu',
        texto: `Venci uma briga contra ${p.nomes[d]}.`,
        uid: p.uid[d],
        forca: 0.5,
        tempo: s.tempo,
      });
      if (p.acao[j] === Acao.Brigar) terminar(s, j);
      terminar(s, i);
    }
  },
  pensar: (_s, _i, indo, alvo) => (indo ? `Já chega! ${alvo} vai ver só.` : `Toma, ${alvo}!`),
};

export const matar: DefAcao = {
  nome: ['Perseguindo para matar', 'Atacando para matar'],
  idadeMin: 14,
  pontuar: (s, i, c) => {
    const p = s.pessoas;
    if (c.inimigo < 0 || c.afetoInimigo > -0.6) return IMPOSSIVEL;
    const cruel = p.traco(i, T.Crueldade);
    if (cruel < 0.4 && p.raiva[i] < 0.7) return IMPOSSIVEL;
    const j = c.inimigo;
    const razao = forcaLuta(s, i) / (forcaLuta(s, j) + 0.01);
    return (
      -c.afetoInimigo *
        (cruel * 0.8 + p.raiva[i] * 0.5 + p.crenca(i, C.ViolenciaResolve) * 0.4) *
        Math.min(1.3, razao) -
      p.traco(i, T.Empatia) * 0.6 -
      p.traco(i, T.Amabilidade) * 0.3 -
      p.medo[i] * 0.5 -
      0.55
    );
  },
  iniciar: (s, i, c) => {
    irAPessoa(s, i, c.inimigo, 1.6);
    return true;
  },
  chegar: (s, i) => {
    const p = s.pessoas;
    const primeira = p.alvoRecurso[i] < 0;
    fazerAqui(s, i, 1.2);
    if (!primeira) return;
    p.alvoRecurso[i] = 12;
    const j = alvoValido(s, i);
    if (j >= 0) {
      s.evento('violencia', `${p.nomes[i]} atacou ${p.nomes[j]} para matar.`, [p.uid[i], p.uid[j]]);
      reagirAtaque(s, i, j);
      testemunhas(s, i, j, 1);
    }
  },
  fazer: (s, i, dt) => {
    const p = s.pessoas;
    const j = alvoValido(s, i);
    if (j < 0) return terminar(s, i);
    if (distancia(s, i, j) > 3) {
      if (p.alvoRecurso[i]-- > 0) irAPessoa(s, i, j, 1.6);
      else terminar(s, i);
      return;
    }
    p.visual[i] = Visual.Lutando;
    p.rumo[i] = rumoAte(p.x[i], p.z[i], p.x[j], p.z[j]);
    p.timer[i] -= dt;
    if (p.timer[i] > 0) return;
    p.timer[i] = 1.2;
    if (golpe(s, i, j, true)) {
      p.raiva[i] = 0;
      p.registrar(i, `${s.dataCurta()}: matou ${p.nomes[j]}.`);
      return terminar(s, i);
    }
    p.alvoRecurso[i]--;
    if (p.saude[i] < 25 || p.alvoRecurso[i] <= 0) terminar(s, i);
  },
  pensar: (_s, _i, indo, alvo) => (indo ? `${alvo} não vai ver o próximo amanhecer.` : `Morre, ${alvo}!`),
};

export const fugir: DefAcao = {
  nome: ['Fugindo', 'Fugindo'],
  idadeMin: 0,
  pontuar: (s, i, c) => {
    const p = s.pessoas;
    if (c.ameaca < 0) return IMPOSSIVEL;
    const r = p.relacao(i, p.uid[c.ameaca]);
    const medo = r >= 0 ? p.relMedo[r] : 0.5;
    return (
      (medo + p.medo[i]) * (0.6 + p.traco(i, T.Neuroticismo) * 0.4) * (1.2 - p.traco(i, T.Coragem) * 0.6)
    );
  },
  iniciar: (s, i, c) => {
    const p = s.pessoas;
    const j = c.ameaca >= 0 ? c.ameaca : alvoValido(s, i);
    let ax = s.rng.entre(-1, 1);
    let az = s.rng.entre(-1, 1);
    if (j >= 0) {
      ax = dx(p.x[j], p.z[j], p.x[i], p.z[i]);
      az = p.z[i] - p.z[j];
    }
    const d = Math.hypot(ax, az) || 1;
    for (let t = 0; t < 6; t++) {
      const ang = Math.atan2(ax / d, az / d) + s.rng.entre(-0.8, 0.8);
      const dist = s.rng.entre(22, 40);
      const x = p.x[i] + Math.sin(ang) * dist * leste(p.z[i]);
      const z = p.z[i] + Math.cos(ang) * dist;
      if (s.nav.passavel(x, z)) {
        irPara(s, i, x, z, 2);
        if (j >= 0) {
          p.alvoPessoa[i] = j;
          p.alvoUid[i] = p.uid[j];
        }
        return true;
      }
    }
    return false;
  },
  chegar: (s, i) => {
    const p = s.pessoas;
    p.medo[i] = Math.max(0, p.medo[i] - 0.2);
    terminar(s, i);
  },
  fazer: (s, i) => terminar(s, i),
  pensar: (_s, _i, _indo, alvo) => (alvo ? `Preciso fugir de ${alvo}!` : 'Corre!'),
};

/** Procura nas memórias alguém (vivo e não muito longe) de quem a pessoa quer se vingar. */
export function alvoDeVinganca(s: Simulacao, i: number): number {
  const p = s.pessoas;
  let melhor = -1;
  let forca = 0.45;
  for (const m of p.memorias[i]) {
    if ((m.tipo !== 'machucou' && m.tipo !== 'morte' && m.tipo !== 'roubou') || !m.uid) continue;
    const j = p.indiceDoUid(m.uid);
    if (j < 0 || j === i) continue;
    const f = m.forca * (m.tipo === 'morte' ? 1.2 : m.tipo === 'roubou' ? 0.6 : 1);
    if (f > forca && dist(p.x[j], p.z[j], p.x[i], p.z[i]) < 300) {
      forca = f;
      melhor = j;
    }
  }
  return melhor;
}

export const vingar: DefAcao = {
  nome: ['Indo se vingar', 'Se vingando'],
  idadeMin: 14,
  pontuar: (s, i) => {
    const p = s.pessoas;
    const rancor = p.traco(i, T.Rancor);
    if (rancor < 0.35 || s.ehNoite) return IMPOSSIVEL;
    const j = alvoDeVinganca(s, i);
    if (j < 0) return IMPOSSIVEL;
    const razao = forcaLuta(s, i) / (forcaLuta(s, j) + 0.01);
    return (
      (rancor * 0.8 + p.raiva[i] * 0.5 + p.traco(i, T.Agressividade) * 0.3) * Math.min(1.3, razao) -
      p.traco(i, T.Paciencia) * 0.3 -
      p.medo[i] * 0.4 -
      0.35
    );
  },
  iniciar: (s, i) => {
    const j = alvoDeVinganca(s, i);
    if (j < 0) return false;
    irAPessoa(s, i, j, 1.8);
    return true;
  },
  chegar: (s, i) => {
    const p = s.pessoas;
    const j = alvoValido(s, i);
    if (j < 0) return terminar(s, i);
    // Crime grave (mataram alguém querido) e crueldade levam a querer matar; senão, uma surra.
    const grave = p.memorias[i].some((m) => m.uid === p.uid[j] && m.tipo === 'morte');
    const letal = grave && p.traco(i, T.Crueldade) + p.raiva[i] * 0.5 > 0.6;
    s.evento(
      'violencia',
      `${p.nomes[i]} foi se vingar de ${p.nomes[j]}${letal ? ', disposto a matar' : ''}.`,
      [p.uid[i], p.uid[j]],
    );
    // Cumprida a vingança, a lembrança perde força.
    for (const m of p.memorias[i]) if (m.uid === p.uid[j]) m.forca *= 0.4;
    p.acao[i] = letal ? Acao.Matar : Acao.Brigar;
    p.alvoRecurso[i] = letal ? -1 : 10;
    (letal ? matar : brigar).chegar?.(s, i);
  },
  fazer: (s, i) => terminar(s, i),
  pensar: (_s, _i, indo, alvo) => (indo ? `Eu não esqueci o que ${alvo} fez.` : `Agora você paga, ${alvo}!`),
};
