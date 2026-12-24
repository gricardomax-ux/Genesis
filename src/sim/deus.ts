/** Os poderes de Deus sobre o mundo: raio, cura, fartura, praga, sinal e o tempo que faz. */
import { dist, dist2, dx, leste } from './mundo/geo';
import type { Simulacao } from './simulacao';
import type { EfeitoVisto, Poder } from '../shared/poderes';
import { SEGUNDOS_POR_DIA } from '../shared/calendario';
import { Acao, Fase } from './pessoas/pessoas';
import { T } from './pessoas/tracos';
import { NOMES_CONSTRUCAO, ROCA_CHEIA, TipoConstrucao } from './mundo/construcoes';
import { fazerAqui, irPara } from './ia/util';
import { interpretar } from './cultura/leituras';
import { nomeCom } from './social/grupos';

/** Até onde se vê cada coisa (m). */
const VISTA = { raio: 260, cura: 60, fartura: 110, praga: 45, sinal: 1e9 };
/** Quantos dias dura a praga em cada um. */
const DIAS_DOENTE = 4;
/** Quantos dias quem sarou fica protegido. */
const DIAS_IMUNE = 60;

function emVolta(s: Simulacao, x: number, z: number, raio: number): number[] {
  const p = s.pessoas;
  const out: number[] = [];
  for (let i = 0; i < p.usados; i++) if (p.vivo[i] && dist2(p.x[i], p.z[i], x, z) <= raio * raio) out.push(i);
  return out;
}

const mostrar = (s: Simulacao, tipo: EfeitoVisto['tipo'], x: number, z: number) => {
  s.efeitos.push({ tipo, x, z });
  if (s.efeitos.length > 12) s.efeitos.shift();
};

/** Usa um poder. x e z só importam para os que são num lugar do mapa. */
export function usarPoder(s: Simulacao, poder: Poder, x = 0, z = 0): void {
  switch (poder) {
    case 'raio':
      return cairRaio(s, x, z, true);
    case 'cura':
      return curar(s, x, z);
    case 'fartura':
      return fartura(s, x, z);
    case 'praga':
      return praga(s, x, z);
    case 'sinal':
      mostrar(s, 'sinal', x, z);
      s.evento('deus', 'Uma luz enorme apareceu no céu.');
      reagir(s, emVolta(s, x, z, 400), 0.35);
      s.leituras.push(interpretar(s, 'sinal', emVolta(s, x, z, VISTA.sinal), 0.9));
      return;
    case 'limpar':
      s.clima.mudar('limpo', s.tempo, true, s.rng);
      return;
    case 'chuva': {
      const alivio = s.clima.tipo === 'seca';
      s.clima.mudar('chuva', s.tempo, true, s.rng);
      if (!alivio) return;
      s.evento('deus', 'A chuva voltou e acabou com a seca.');
      s.leituras.push(interpretar(s, 'chuva', emVolta(s, 0, 0, 1e9), 0.9));
      return;
    }
    case 'tempestade':
      s.clima.mudar('tempestade', s.tempo, true, s.rng);
      s.evento('deus', 'Uma tempestade terrível cobriu o mundo.');
      s.leituras.push(interpretar(s, 'tempestade', emVolta(s, 0, 0, 1e9), 0.7));
      return;
    case 'seca':
      // O povo só percebe a seca quando ela dura (ver passoClima).
      s.clima.mudar('seca', s.tempo, true, s.rng);
      s.evento('deus', 'O céu fechou: começou uma seca.');
  }
}

/** Quem está perto se assusta e corre, ou cai de joelhos. */
function reagir(s: Simulacao, quem: number[], susto: number, x?: number, z?: number): void {
  const p = s.pessoas;
  for (const i of quem) {
    if (!p.vivo[i]) continue;
    const medo = susto * (1.3 - p.traco(i, T.Coragem) * 0.7);
    p.medo[i] = Math.min(1, p.medo[i] + medo);
    if (p.idade[i] < 5) continue;
    const ex = x === undefined || z === undefined ? 0 : dx(x, z, p.x[i], p.z[i]);
    const ez = p.z[i] - (z ?? p.z[i]);
    const d = Math.hypot(ex, ez);
    if (x !== undefined && d < 45 && s.rng.chance(0.4 + medo)) {
      const a = d > 0.5 ? Math.atan2(ex, ez) : s.rng.entre(-Math.PI, Math.PI);
      const longe = s.rng.entre(20, 38);
      const [tx, tz] = [p.x[i] + Math.sin(a) * longe * leste(p.z[i]), p.z[i] + Math.cos(a) * longe];
      if (s.nav.passavel(tx, tz)) {
        p.acao[i] = Acao.Fugir;
        p.alvoPessoa[i] = -1;
        irPara(s, i, tx, tz, 2);
        continue;
      }
    }
    if (p.agua[i] > 25 && p.comida[i] > 20 && s.rng.chance(0.25 + p.traco(i, T.Fe) * 0.5)) {
      p.acao[i] = Acao.Ritual;
      fazerAqui(s, i, s.rng.entre(8, 16));
    }
  }
}

/** Raio: mata ou fere quem está embaixo, queima a construção ou a árvore que acertar. */
export function cairRaio(s: Simulacao, x: number, z: number, divino: boolean): void {
  const p = s.pessoas;
  mostrar(s, 'raio', x, z);
  let mortos = 0;
  const vitimas: string[] = [];
  for (const i of emVolta(s, x, z, 7)) {
    const d = dist(p.x[i], p.z[i], x, z);
    const o = p.sexo[i] === 0 ? 'a' : 'o';
    p.saude[i] -= d < 2.2 ? s.rng.entre(70, 160) : s.rng.entre(20, 55) * (1 - d / 9);
    if (p.saude[i] <= 0) {
      vitimas.push(p.nomes[i]);
      s.morrer(i, `atingid${o} por um raio`);
      mortos++;
    } else {
      p.registrar(i, `${s.dataCurta()}: foi atingid${o} por um raio e sobreviveu.`);
      s.eventoPessoal(i, 'deus', `${p.nomes[i]} foi atingid${o} por um raio e sobreviveu.`);
    }
  }
  for (let a = 0; a < s.animais.usados; a++)
    if (s.animais.vivo[a] && dist(s.animais.x[a], s.animais.z[a], x, z) < 4) s.animais.matar(a);
  const c = s.construcoes;
  for (const t of [
    TipoConstrucao.Casa,
    TipoConstrucao.Celeiro,
    TipoConstrucao.Cabana,
    TipoConstrucao.Abrigo,
    TipoConstrucao.Totem,
  ]) {
    const k = c.maisProxima(t, x, z, 4);
    if (k < 0) continue;
    c.remover(k);
    const g = s.grupos[c.grupo[k]];
    const oque =
      t === TipoConstrucao.Totem || t === TipoConstrucao.Celeiro
        ? `o ${NOMES_CONSTRUCAO[t]}`
        : `${t === TipoConstrucao.Abrigo ? 'um' : 'uma'} ${NOMES_CONSTRUCAO[t]}`;
    if (g) s.evento('deus', `Um raio queimou ${oque} ${nomeCom(g, 'do')}.`);
    break;
  }
  s.queimarArvore(x, z);
  const quem = emVolta(s, x, z, VISTA.raio);
  reagir(s, quem, divino ? 0.7 : 0.45, x, z);
  if (divino && !mortos) s.evento('deus', 'Um raio caiu de um céu sem aviso.');
  // Um raio qualquer da natureza marca pouco; se matou alguém, marca de verdade.
  const r = interpretar(s, 'raio', quem, divino ? 0.85 : mortos ? 0.6 : 0.2, mortos);
  if (divino) s.leituras.push(r);
}

function curar(s: Simulacao, x: number, z: number): void {
  const p = s.pessoas;
  mostrar(s, 'cura', x, z);
  let n = 0;
  for (const i of emVolta(s, x, z, 25)) {
    if (p.doente[i] > 0 || p.saude[i] < 80) {
      n++;
      p.registrar(i, `${s.dataCurta()}: foi curad${p.sexo[i] === 0 ? 'a' : 'o'} de repente.`);
      s.eventoPessoal(i, 'deus', `${p.nomes[i]} ficou bem de repente.`);
    }
    p.saude[i] = 100;
    p.doente[i] = 0;
    p.medo[i] = 0;
    p.tristeza[i] *= 0.5;
    p.felicidade[i] = Math.min(1, p.felicidade[i] + 0.3);
  }
  s.evento(
    'deus',
    n ? `Uma luz curou ${n} ${n === 1 ? 'pessoa' : 'pessoas'}.` : 'Uma luz quente desceu do céu.',
  );
  const quem = emVolta(s, x, z, VISTA.cura);
  reagir(s, quem, 0);
  s.leituras.push(interpretar(s, 'cura', quem, n ? 0.85 : 0.45));
}

/** Árvores e arbustos carregam de frutas, roças crescem e o povo mais perto ganha comida. */
function fartura(s: Simulacao, x: number, z: number): void {
  mostrar(s, 'fartura', x, z);
  const r = s.recursos;
  r.encher(x, z, 70);
  const c = s.construcoes;
  for (let k = 0; k < c.usados; k++)
    if (c.ativo[k] && c.tipo[k] === TipoConstrucao.Roca && dist(c.x[k], c.z[k], x, z) < 70)
      c.valor[k] = ROCA_CHEIA;
  let perto = -1;
  let d2 = 80 * 80;
  for (const g of s.grupos) {
    const d = dist2(g.x, g.z, x, z);
    if (g.ativo && d < d2) {
      d2 = d;
      perto = g.id;
    }
  }
  if (perto >= 0) {
    const pilha = s.pilhaDoGrupo(perto, true);
    if (pilha >= 0) c.valor[pilha] += 220;
  }
  c.versao++;
  s.evento('deus', 'De um dia para o outro, a terra se encheu de comida.');
  const quem = emVolta(s, x, z, VISTA.fartura);
  for (const i of quem) s.pessoas.felicidade[i] = Math.min(1, s.pessoas.felicidade[i] + 0.2);
  s.leituras.push(interpretar(s, 'fartura', quem, 0.75));
}

function adoecer(s: Simulacao, i: number): void {
  const p = s.pessoas;
  p.doente[i] = DIAS_DOENTE * s.rng.entre(0.7, 1.3);
  p.imuneAte[i] = s.tempo + DIAS_IMUNE * SEGUNDOS_POR_DIA;
  p.registrar(i, `${s.dataCurta()}: pegou a praga.`);
  s.eventoPessoal(i, 'deus', `${p.nomes[i]} pegou a praga.`);
}

function praga(s: Simulacao, x: number, z: number): void {
  const p = s.pessoas;
  mostrar(s, 'praga', x, z);
  const atingidos = emVolta(s, x, z, 15);
  let n = 0;
  for (const i of atingidos)
    if (s.rng.chance(0.8)) {
      adoecer(s, i);
      p.saude[i] = Math.min(p.saude[i], 75);
      n++;
    }
  if (n) s.evento('deus', `Uma praga começou: ${n} ${n === 1 ? 'pessoa adoeceu' : 'pessoas adoeceram'}.`);
  s.leituras.push(interpretar(s, 'praga', n ? emVolta(s, x, z, VISTA.praga) : [], 0.75));
}

/**
 * A praga no corpo de quem está doente (chamada a cada 10 ticks): tira saúde e passa para quem
 * chega perto. `porDia` = fração de dia passada.
 */
export function sofrerPraga(s: Simulacao, i: number, porDia: number): void {
  const p = s.pessoas;
  p.doente[i] = Math.max(0, p.doente[i] - porDia);
  const fraco = p.idade[i] < 6 || p.idade[i] > 50 ? 1.5 : 1;
  p.saude[i] -= 24 * fraco * porDia;
  if (!s.rng.chance(Math.min(0.5, 3 * porDia))) return;
  const n = s.gradePessoas.consultar(p.x[i], p.z[i], 4, s.bufTemp);
  if (!n) return;
  const j = s.bufTemp[s.rng.inteiro(0, n - 1)];
  if (j !== i && p.vivo[j] && !p.doente[j] && p.imuneAte[j] < s.tempo) adoecer(s, j);
}

/** Uma vez por segundo de jogo: o tempo muda, raios caem e o povo repara na seca. */
export function passoClima(s: Simulacao, dt: number): void {
  const c = s.clima;
  if (c.tipo === 'limpo') return;
  if (s.tempo >= c.ate) {
    if (c.tipo === 'seca') s.evento('deus', 'A seca acabou.');
    c.mudar('limpo', s.tempo, false, s.rngClima);
    return;
  }
  if (c.chovendo) {
    // A chuva gasta mais depressa o fogo a céu aberto.
    const o = s.construcoes;
    const gasto = dt * (c.tipo === 'tempestade' ? 1.2 : 0.4);
    for (let k = 0; k < o.usados; k++)
      if (o.ativo[k] && o.tipo[k] === TipoConstrucao.Fogueira && o.valor[k] > gasto + 1) o.valor[k] -= gasto;
  }
  if (c.tipo === 'tempestade' && s.tempo >= c.proximoRaio) {
    const rng = s.rngClima;
    c.proximoRaio = s.tempo + rng.entre(9, 24);
    // Quase sempre cai no mato; às vezes, perto de gente.
    const meio = s.globo ? 700 : s.terreno.tamanho * 0.42;
    let x = rng.entre(-meio, meio);
    let z = rng.entre(-meio, meio);
    const povos = s.globo ? s.grupos.filter((g) => g.ativo) : [];
    if (povos.length) {
      const g = povos[rng.inteiro(0, povos.length - 1)];
      x = g.x + x * leste(g.z);
      z += g.z;
    }
    const i = rng.inteiro(0, Math.max(0, s.pessoas.usados - 1));
    if (rng.chance(0.35) && s.pessoas.vivo[i]) {
      x = s.pessoas.x[i] + rng.entre(-40, 40) * leste(s.pessoas.z[i]);
      z = s.pessoas.z[i] + rng.entre(-40, 40);
    }
    if (s.nav.passavel(x, z)) cairRaio(s, x, z, false);
    else mostrar(s, 'raio', x, z);
  }
  if (c.notarEm && s.tempo >= c.notarEm) {
    c.notarEm = 0;
    s.leituras.push(interpretar(s, 'seca', emVolta(s, 0, 0, 1e9), 0.8));
  }
}

/** Está fazendo algo em que a chuva não incomoda (dormindo numa cabana ou num abrigo)? */
export function abrigado(s: Simulacao, i: number): boolean {
  const p = s.pessoas;
  return p.acao[i] === Acao.Dormir && p.fase[i] === Fase.Fazendo && s.cama[i] >= 0;
}
