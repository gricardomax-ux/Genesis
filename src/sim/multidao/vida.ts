/**
 * A vida de quem está longe da câmera, contada de poucos em poucos dias: gente nasce, envelhece, casa,
 * aprende e morre; povos se juntam, se dividem, mudam de lugar, trocam, brigam e descobrem coisas.
 * As chances foram medidas na simulação completa, para o mundo não mudar de rumo por não ser olhado
 * (ver tests/multidao.test.ts).
 */
import { juntarRuas, mesmaMalha } from '../mundo/urbe';
import { SEGUNDOS_POR_ANO, SEGUNDOS_POR_DIA } from '../../shared/calendario';
import { Co } from '../../shared/costumes';
import { praticar, quantoSeguem } from '../cultura/costumes';
import {
  acertarCidade,
  avancoDe,
  chaveSemVaga,
  contarAvanco,
  noMomento,
  noResto,
  peso,
  riscoDeVelhice,
} from '../cidade';
import { invencaoDe } from '../cultura/invencoes';
import { LUGARES, lugarDe, vagasFixas } from '../../shared/lugares';
import { CONHECIMENTOS, K, N_CONHECIMENTOS, passaFacil, somarSaber } from '../cultura/conhecimentos';
import { MOTIVOS } from '../cultura/descobertas';
import { TipoConstrucao } from '../mundo/construcoes';
import { fertilidade } from '../mundo/terra-lugar';
import { dist, leste } from '../mundo/geo';
import { metalDaRegiao, Rocha } from '../../shared/materiais';
import { chaveDoPrimeiro } from '../ia/acoes/oficina';
import { T } from '../pessoas/tracos';
import type { Simulacao } from '../simulacao';
import { chaveGrupos, deixarDeSerAldeia, virarAldeia } from '../social/aldeias';
import {
  acabarGrupo,
  ajustarRelacaoGrupos,
  criarGrupo,
  type Grupo,
  juntarHerancas,
  mudarAcampamento,
  nomeCom,
  relacaoGrupos,
} from '../social/grupos';
import { ajustarBaixas, declararGuerra, emGuerra, guerraEntre } from '../social/guerras';
import { repartirNoResumo, viverCostumes } from './costumes';
import { erguerDoPovo, inventario, precisaErguer } from './erguer';
import { acharLugar } from './lugar';
import type { Ficha } from './ficha';
import type { Resumo } from './multidao';
import { comPessoa, trazerPovo } from './trazer';

const ANO = SEGUNDOS_POR_ANO;
const DIA = SEGUNDOS_POR_DIA;
/** De quantos em quantos dias se conta a vida de cada povo. */
const PASSO_DIAS = 5;
/** Até onde um povo conhece os vizinhos. */
const VIZINHANCA = 450;
const GRAVIDEZ = 24;

/** Uma vez por dia: conta a vida dos povos da vez. */
export function viverMultidao(s: Simulacao): void {
  const { multidao: m } = s;
  if (!m.resumos.size) return;
  const dia = Math.floor(s.tempo / DIA);
  // Num mundo com centenas de povos, conta-se a vida de cada um em pedaços maiores.
  const passo = Math.max(PASSO_DIAS, Math.min(20, Math.round(m.resumos.size / 25)));
  for (const g of [...m.resumos.keys()]) {
    const r = m.resumos.get(g);
    if (!r) continue;
    if ((g + dia) % passo === 0 || s.tempo - r.ultimo > passo * DIA) viverResumo(s, g);
  }
}

/** Conta a vida do povo g até agora. */
export function viverResumo(s: Simulacao, g: number): void {
  const { multidao: m } = s;
  const r = m.resumos.get(g);
  if (!r) return;
  const dt = (s.tempo - r.ultimo) / ANO;
  if (dt <= 0.01) return;
  r.ultimo = s.tempo;
  const grupo = s.grupos[g];
  if (!r.gente.length) return sumir(s, grupo);
  const vizinhos = s
    .gruposPerto(grupo.x, grupo.z, VIZINHANCA)
    .filter((o) => o.id !== g && o.ativo && s.tamanho(o.id) > 0);
  const saber = contarSaber(s, r);
  contarAvanco(grupo, saber, r.gente.length);
  comer(s, grupo, r, saber, vizinhos);
  viverPessoas(s, grupo, r, dt);
  if (!r.gente.length) return sumir(s, grupo);
  casar(s, r, dt, vizinhos);
  aprender(s, r, dt);
  descobrir(s, grupo, r, dt);
  viverCostumes(s, grupo, r, dt, vizinhos);
  conviver(s, grupo, r, dt, vizinhos);
  if (m.resumos.get(g) !== r || !grupo.ativo) return;
  construir(s, grupo, r, dt);
  liderar(s, grupo, r, dt);
  if (r.gente.length) mudar(s, grupo, r, dt);
  if (r.gente.length) acertarCidade(s, g, r);
  grupo.campo = null;
}

function sumir(s: Simulacao, grupo: Grupo): void {
  s.multidao.resumos.delete(grupo.id);
  acabarGrupo(s, grupo.id);
  s.evento('grupo', `${nomeCom(grupo, 'O')} deixou de existir.`);
}

const idadeDe = (s: Simulacao, q: number) => (s.tempo - s.multidao.nasc[q]) / ANO;

/** Quantos sabem cada coisa. */
function contarSaber(s: Simulacao, r: Resumo): Uint16Array {
  const n = new Uint16Array(N_CONHECIMENTOS);
  for (const q of r.gente) {
    somarSaber(s.multidao.sabe, q, n);
  }
  return n;
}

// ---------------------------------------------------------------------------
// Comida
// ---------------------------------------------------------------------------

/** Quanta gente a terra em volta aguenta, com o que o povo sabe fazer nela. */
function sustento(s: Simulacao, grupo: Grupo, saber: Uint16Array, n: number): number {
  const c = s.globo!.terra.clima(grupo.x, grupo.z);
  const sabem = (k: K) => Math.min(1, (saber[k] / Math.max(1, n)) * 1.5);
  const caca =
    300 +
    60 * sabem(K.Lanca) +
    60 * sabem(K.Arco) +
    50 * sabem(K.Armadilha) +
    40 * sabem(K.Pesca) +
    15 * sabem(K.Canoa);
  const roca =
    520 * sabem(K.Agricultura) * (1 + 0.25 * sabem(K.Arado) + 0.15 * sabem(K.Rega) + 0.2 * sabem(K.Moer)) +
    180 * sabem(K.Domesticacao) * (1 + 0.5 * sabem(K.Leite)) +
    120 * sabem(K.Celeiro);
  return (
    (caca + roca) *
    (0.25 + 0.75 * Math.min(1.2, fertilidade(c))) *
    (0.6 + 0.8 * s.config.abundancia) *
    (grupo.avanco?.comida ?? 1)
  );
}

function comer(s: Simulacao, grupo: Grupo, r: Resumo, saber: Uint16Array, vizinhos: Grupo[]): void {
  let gente = s.tamanho(grupo.id);
  for (const o of vizinhos)
    gente += s.tamanho(o.id) * (1 - (0.6 * dist(o.x, o.z, grupo.x, grupo.z)) / VIZINHANCA);
  const aperto = gente / sustento(s, grupo, saber, r.gente.length);
  const alvo = Math.max(0, Math.min(1, 1.12 - 0.62 * aperto));
  r.fartura += (alvo - r.fartura) * 0.25;
  r.felicidade += (0.62 + 0.22 * r.fartura - r.felicidade) * 0.1;
}

// ---------------------------------------------------------------------------
// Nascer e morrer
// ---------------------------------------------------------------------------

/** Mata a pessoa do registro q. */
export function morrerNoResumo(s: Simulacao, q: number, causa: string): void {
  const { multidao: m, pessoas: p } = s;
  const uid = m.uid[q];
  const f = m.fichas[q];
  s.mortes++;
  s.stats.contarMorte(causa === 'na guerra' ? 'violência' : causa);
  const par = m.par[q];
  if (par) {
    const i = p.indiceDoUid(par);
    if (i >= 0 && p.parceiro[i] === uid) p.parceiro[i] = 0;
    s.enviuvar(par, uid);
  }
  const grupo = s.grupos[m.grupo[q]];
  if (grupo.lider === uid) grupo.lider = 0;
  if (f) {
    s.lembrarNome(uid, f.nome);
    s.evento('morte', `${f.nome} (${Math.floor(idadeDe(s, q))} anos) morreu ${causa}.`, [uid]);
  }
  const r = m.resumos.get(grupo.id)!;
  if (m.sabeDe(q, K.Enterro) && r.obras && s.rng.chance(0.5)) {
    // Os túmulos mais velhos o mato cobre.
    if (r.obras.filter((o) => o.tipo === TipoConstrucao.Tumulo).length + r.fazer.length < 14)
      r.fazer.push(TipoConstrucao.Tumulo);
  }
  repartirNoResumo(s, q);
  noResto(s, grupo.id, false, causa);
  m.fechar(q);
}

function viverPessoas(s: Simulacao, grupo: Grupo, r: Resumo, dt: number): void {
  const { multidao: m, rng } = s;
  const fome = Math.max(0, 0.6 - r.fartura) / 0.6;
  const briga = 0.005 * Math.max(0, r.tracos[T.Agressividade] * 2.2 - 0.4);
  const { saude, filhos } = avancoDe(s, grupo.id);
  const doente = 1 - saude;
  for (const q of [...r.gente]) {
    const idade = idadeDe(s, q);
    const riscos: [string, number][] = [
      ['de velhice', riscoDeVelhice(idade, saude)],
      ['de doença', (idade < 5 || idade > 55 ? 0.004 : 0.0015) * doente],
      ['de fome', (idade < 6 ? 0.004 : 0.0025) * doente + fome * fome * (idade < 12 ? 0.22 : 0.09)],
      ['de exaustão', 0.0015 * doente],
      ['numa briga', idade > 14 ? briga : 0],
      ['na caçada', idade > 14 ? 0.001 : 0],
    ];
    let soma = 0;
    for (const [, v] of riscos) soma += v;
    if (rng.chance(1 - Math.exp(-soma * dt))) {
      let x = rng.real() * soma;
      const causa = riscos.find(([, v]) => (x -= v) <= 0) ?? riscos[0];
      morrerNoResumo(s, q, causa[0]);
      continue;
    }
    if (m.sexo[q] !== 0 || idade < 16) continue;
    if (m.parto[q]) {
      if (m.parto[q] <= s.tempo) nascerNoResumo(s, grupo, q);
      continue;
    }
    if (idade > 42) continue;
    // Quem amamenta quase não engravida; mãe bem alimentada volta a engravidar antes.
    const espera = r.fartura > 0.75 ? 2 : 2.7;
    if (s.tempo - m.ultimoParto[q] < espera * ANO) continue;
    const chance = (m.par[q] ? 1.05 : 0.3) * (1 - fome * 0.75) * (1 - filhos);
    if (!rng.chance(1 - Math.exp(-chance * dt))) continue;
    m.parto[q] = s.tempo + (GRAVIDEZ - rng.real() * Math.min(GRAVIDEZ - 1, dt * 40)) * DIA;
    m.paiBebe[q] = m.par[q] || paiPossivel(s, r);
  }
}

function paiPossivel(s: Simulacao, r: Resumo): number {
  const { multidao: m } = s;
  const l = r.gente.filter((q) => m.sexo[q] === 1 && idadeDe(s, q) >= 17 && idadeDe(s, q) < 55);
  return l.length ? m.uid[l[s.rng.inteiro(0, l.length - 1)]] : 0;
}

function nascerNoResumo(s: Simulacao, grupo: Grupo, mae: number): void {
  const { multidao: m, rng } = s;
  const quando = m.parto[mae];
  m.parto[mae] = 0;
  m.ultimoParto[mae] = quando;
  const b = m.criar(s.pessoas.proximoUid++, grupo.id, rng.chance(0.5) ? 1 : 0, quando);
  m.mae[b] = m.uid[mae];
  m.pai[b] = m.paiBebe[mae];
  noResto(s, grupo.id, true);
  s.nascimentos++;
  s.stats.contarNascimento();
  const pai = m.registro(m.paiBebe[mae]);
  const filho = m.sexo[b] ? 'um menino' : 'uma menina';
  for (const q of [mae, pai]) {
    const f = q >= 0 ? m.fichas[q] : null;
    if (!f) continue;
    f.filhos.push(m.uid[b]);
    contar(s, f, `teve ${filho}.`);
    if (s.marcados.has(m.uid[q])) s.evento('nascimento', `${f.nome} teve ${filho}.`, [m.uid[q]]);
  }
  if (rng.chance((0.014 + (idadeDe(s, mae) > 38 ? 0.02 : 0)) * (1 - avancoDe(s, grupo.id).saude)))
    morrerNoResumo(s, mae, 'no parto');
}

/** Mais uma linha na história de alguém que já tem nome. */
function contar(s: Simulacao, f: Ficha, texto: string): void {
  f.hist.push(`${s.dataCurta()}: ${texto}`);
  if (f.hist.length > 40) f.hist.shift();
}

// ---------------------------------------------------------------------------
// Casar
// ---------------------------------------------------------------------------

function casar(s: Simulacao, r: Resumo, dt: number, vizinhos: Grupo[]): void {
  const { multidao: m, rng } = s;
  const solteiro = (q: number, sexo: number) => {
    if (m.par[q] || m.sexo[q] !== sexo) return false;
    const i = idadeDe(s, q);
    return i >= 16 && i < 50;
  };
  const parentes = (a: number, b: number) =>
    m.uid[a] === m.mae[b] ||
    m.uid[a] === m.pai[b] ||
    m.uid[b] === m.mae[a] ||
    m.uid[b] === m.pai[a] ||
    (m.mae[a] !== 0 && m.mae[a] === m.mae[b]) ||
    (m.pai[a] !== 0 && m.pai[a] === m.pai[b]);
  for (const a of [...r.gente]) {
    if (!solteiro(a, 0) || !rng.chance(1 - Math.exp(-0.9 * dt))) continue;
    const serve = (b: number) =>
      solteiro(b, 1) && !parentes(a, b) && Math.abs(idadeDe(s, a) - idadeDe(s, b)) < 14;
    let l = r.gente.filter(serve);
    if (!l.length || rng.chance(0.3)) {
      // Num povo vizinho: um dos dois vai morar com o outro.
      const o = vizinhos.length ? vizinhos[rng.inteiro(0, vizinhos.length - 1)] : undefined;
      const fora = o && !emGuerra(s, m.grupo[a], o.id) ? m.resumos.get(o.id)?.gente.filter(serve) : undefined;
      if (fora?.length) l = fora;
    }
    if (!l.length) continue;
    const b = l[rng.inteiro(0, l.length - 1)];
    m.par[a] = m.uid[b];
    m.par[b] = m.uid[a];
    for (const [q, com] of [
      [a, b],
      [b, a],
    ]) {
      const [f, outro] = [m.fichas[q], m.fichas[com]?.nome];
      if (!f) continue;
      contar(s, f, outro ? `passou a viver com ${outro}.` : 'encontrou alguém para dividir a vida.');
      if (s.marcados.has(m.uid[q]))
        s.evento(
          'casal',
          `${f.nome} ${outro ? `e ${outro} se juntaram` : 'encontrou alguém para dividir a vida'}.`,
          [m.uid[q]],
        );
    }
    if (m.grupo[a] !== m.grupo[b]) {
      const [quem, para] = rng.chance(0.5) ? [a, m.grupo[b]] : [b, m.grupo[a]];
      if (s.grupos[m.grupo[quem]].lider !== m.uid[quem]) levarFamilia(s, quem, para);
    }
  }
}

/** A pessoa muda de povo e leva os filhos pequenos. */
function levarFamilia(s: Simulacao, q: number, para: number): void {
  const { multidao: m } = s;
  const de = m.grupo[q];
  if (de === para) return;
  const uid = m.uid[q];
  for (const f of [...m.resumos.get(de)!.gente])
    if (f !== q && (m.mae[f] === uid || m.pai[f] === uid) && idadeDe(s, f) < 12) m.mudarDeGrupo(f, para);
  m.mudarDeGrupo(q, para);
}

// ---------------------------------------------------------------------------
// Saber
// ---------------------------------------------------------------------------

/** Quem não sabe aprende vendo e sendo ensinado; quanto mais gente sabe, mais rápido. */
function aprender(s: Simulacao, r: Resumo, dt: number): void {
  const { multidao: m, rng } = s;
  const n = contarSaber(s, r);
  const total = r.gente.length;
  const { ensino } = avancoDe(s, m.grupo[r.gente[0]]);
  for (let k = 0; k < N_CONHECIMENTOS; k++) {
    if (!n[k] || n[k] === total) continue;
    const ritmo = (ensino * (0.5 + (2.6 * n[k]) / total)) / (0.6 + CONHECIMENTOS[k].dificuldade);
    const chance = 1 - Math.exp(-ritmo * dt);
    for (const q of r.gente)
      if (!m.sabeDe(q, k) && idadeDe(s, q) >= 2 && m.podeAprender(q, k) && rng.chance(chance))
        m.aprender(q, k);
  }
}

/** Uma cabeça boa, no momento certo, entende algo que ninguém do povo sabia. */
/** O quanto o lugar ajuda a ter esta ideia: sem a pedra certa por perto, só quem ganha de fora chega lá. */
function daqui({ x, z }: Grupo, k: K): number {
  const pedra = k === K.Cobre ? Rocha.Malaquita : k === K.Bronze ? Rocha.Estanho : -1;
  if (pedra < 0) return 1;
  for (const d of [0, 450, 900])
    for (let a = 0; a < (d ? 8 : 1); a++) {
      const t = (a / 8) * Math.PI * 2;
      if (metalDaRegiao(x + Math.sin(t) * d * leste(z), z + Math.cos(t) * d) === pedra) return 1;
    }
  return 0.1;
}

function descobrir(s: Simulacao, grupo: Grupo, r: Resumo, dt: number): void {
  const { multidao: m, rng } = s;
  const cabeca =
    ((0.3 + r.tracos[T.Curiosidade]) * (0.3 + r.tracos[T.Inteligencia]) * (0.5 + r.tracos[T.Criatividade])) /
    0.64;
  const todos = contarSaber(s, r);
  const cada = peso(s, grupo.id);
  let tem: Uint8Array | undefined;
  const temDe = (t: number) => (tem ??= inventario(s, grupo.id, r).tem)[t];
  for (let k = 0; k < N_CONHECIMENTOS; k++) {
    if (todos[k]) continue;
    const v = invencaoDe(k);
    if (v && (!v.requer.every((q) => todos[q]) || !noMomento(v, s.tamanho(grupo.id), temDe))) continue;
    const podem = r.gente.filter((q) => idadeDe(s, q) >= 10 && m.podeAprender(q, k));
    if (!podem.length) continue;
    const chance =
      (CONHECIMENTOS[k].raro ?? 0.028 * Math.exp(-4 * CONHECIMENTOS[k].dificuldade)) *
      podem.length *
      Math.sqrt(cada) *
      cabeca *
      daqui(grupo, k);
    if (!rng.chance(1 - Math.exp(-chance * dt))) continue;
    const q = podem[rng.inteiro(0, podem.length - 1)];
    // Fez algo grande: ganha nome e história na mesma hora.
    comPessoa(s, q, (i) => s.aprenderConhecimento(i, k, MOTIVOS[k] ?? 'teve uma ideia', true));
    s.primeiroCobre.add(chaveDoPrimeiro(grupo.id, k));
  }
}

// ---------------------------------------------------------------------------
// Vizinhos: saber que viaja, trocas, crenças, guerras e uniões
// ---------------------------------------------------------------------------

function conviver(s: Simulacao, grupo: Grupo, r: Resumo, dt: number, vizinhos: Grupo[]): void {
  const { multidao: m, rng } = s;
  const meu = contarSaber(s, r);
  // O que quase ninguém daqui sabe, e um vizinho pode ensinar.
  const falta: number[] = [];
  for (let k = 0; k < N_CONHECIMENTOS; k++) if (meu[k] < 2) falta.push(k);
  // Conversa com um vizinho por vez: no fim das contas, dá no mesmo que um pouco com cada um.
  const conversa = vizinhos.length ? rng.inteiro(0, vizinhos.length - 1) : 0;
  for (const o of vizinhos) {
    const outro = m.resumos.get(o.id);
    const perto = 1 - dist(o.x, o.z, grupo.x, grupo.z) / (VIZINHANCA * 1.1);
    const rel = relacaoGrupos(s, grupo.id, o.id);
    const lutam = emGuerra(s, grupo.id, o.id);
    if (!lutam && rel > -0.4) {
      const chance = 1 - Math.exp(-0.75 * perto * (1 + rel) * dt);
      const dele = !falta.length ? meu : outro ? contarSaber(s, outro) : s.saberDoGrupo(o.id);
      for (const k of falta) {
        if (dele[k] < 2 || !rng.chance(chance * passaFacil(k))) continue;
        const l = r.gente.filter((q) => idadeDe(s, q) >= 8 && !m.sabeDe(q, k) && m.podeAprender(q, k));
        if (l.length) m.aprender(l[rng.inteiro(0, l.length - 1)], k);
      }
      // Só troca com o vizinho o povo em que alguém gosta de trocar.
      const trocam = Math.min(1, ((grupo.seguem[Co.Troca] ?? 0) + (o.seguem[Co.Troca] ?? 0)) * 1.2);
      if (grupo.id < o.id && trocam && rng.chance(1 - Math.exp(-0.45 * perto * trocam * dt))) {
        praticar(s, grupo.id, Co.Troca);
        praticar(s, o.id, Co.Troca);
        const chave = chaveGrupos(grupo.id, o.id);
        s.trocas.set(chave, { n: (s.trocas.get(chave)?.n ?? 0) + 1, ultima: s.tempo });
        ajustarRelacaoGrupos(s, grupo.id, o.id, 0.03);
      }
      if (outro && o === vizinhos[conversa])
        misturarCrencas(s, r, outro, 0.12 * perto * dt * vizinhos.length);
    }
    // Vizinhos vão se acostumando um com o outro; de vez em quando algo estraga tudo.
    if (!outro || grupo.id < o.id) {
      const ofensa = rng.chance(1 - Math.exp(-0.015 * dt)) ? rng.entre(0.4, 1) : 0;
      const dia = 0.1 * perto * dt + rng.normal() * 0.14 * Math.sqrt(dt);
      ajustarRelacaoGrupos(s, grupo.id, o.id, dia - ofensa);
      if (outro) aliar(s, grupo, o, rel, dt);
    }
    guerrear(s, grupo, r, o, rel, lutam, dt * Math.min(1, 6 / vizinhos.length));
    if (m.resumos.get(grupo.id) !== r || r.gente.length < 2) return;
  }
  unir(s, grupo, r, dt, vizinhos);
  if (grupo.ativo && grupo.aldeia) irParaCidade(s, grupo, r, dt, vizinhos);
}

/** Dois povos vizinhos vão ficando parecidos; uma ideia plantada por Deus passa de um para o outro. */
function misturarCrencas(s: Simulacao, a: Resumo, b: Resumo, quanto: number): void {
  for (const id of new Set([...Object.keys(a.crencas), ...Object.keys(b.crencas)])) {
    const [x, y] = [a.crencas[+id] ?? 0, b.crencas[+id] ?? 0];
    const ideia = s.ideias.get(+id);
    if (ideia) {
      // Boato: anda para quem ainda não acredita.
      if (Math.abs(y) > Math.abs(x))
        a.crencas[+id] = x + (y - x) * Math.min(0.5, quanto * 4 * ideia.contagio);
    } else {
      a.crencas[+id] = x + (y - x) * Math.min(0.5, quanto);
      b.crencas[+id] = y + (x - y) * Math.min(0.5, quanto);
    }
  }
}

/** Dois líderes que se dão bem prometem lutar um pelo outro; às vezes, um deles quebra a promessa. */
function aliar(s: Simulacao, a: Grupo, b: Grupo, rel: number, dt: number): void {
  const { rng } = s;
  if (a.aliados.includes(b.id)) {
    if (!rng.chance(1 - Math.exp(-(rel < 0 ? 0.4 : 0.012) * dt))) return;
    a.aliados = a.aliados.filter((g) => g !== b.id);
    b.aliados = b.aliados.filter((g) => g !== a.id);
    ajustarRelacaoGrupos(s, a.id, b.id, -0.6);
    s.evento('alianca', `${nomeCom(a, 'O')} quebrou a aliança com ${nomeCom(b, 'o')}.`);
  } else if (
    a.lider &&
    b.lider &&
    rel > 0.05 &&
    a.aliados.length < 3 &&
    b.aliados.length < 3 &&
    rng.chance(1 - Math.exp(-0.035 * (0.3 + rel) * dt))
  ) {
    a.aliados.push(b.id);
    b.aliados.push(a.id);
    ajustarRelacaoGrupos(s, a.id, b.id, 0.3);
    s.evento('alianca', `${nomeCom(a, 'O')} e ${nomeCom(b, 'o')} fizeram uma aliança.`);
  }
}

const guerreiros = (s: Simulacao, r: Resumo) =>
  r.gente.filter((q) => {
    const i = idadeDe(s, q);
    return i >= 15 && i < 52 && !s.multidao.parto[q];
  });

const pessoas = (n: number) => `${n} ${n === 1 ? 'pessoa' : 'pessoas'}`;

function guerrear(
  s: Simulacao,
  grupo: Grupo,
  r: Resumo,
  o: Grupo,
  rel: number,
  lutam: boolean,
  dt: number,
): void {
  const { multidao: m, rng } = s;
  if (r.gente.length < 8 || s.tamanho(o.id) < 8 || grupo.aliados.includes(o.id) || !grupo.lider) return;
  if (s.tempo - grupo.ultimoAtaque < 12 * DIA || s.tempo - o.ataqueSofrido < 8 * DIA) return;
  const odio = Math.max(0, -rel - 0.15);
  const bravo = Math.max(0, r.tracos[T.Agressividade] * 1.4 - 0.2);
  const vontade =
    (odio * 0.7 + (1 - r.fartura) * 0.05 + (lutam ? 0.6 : 0)) *
    bravo *
    (1 - quantoSeguem(grupo, Co.Conselho) * 0.6);
  if (!rng.chance(1 - Math.exp(-vontade * dt))) return;
  const outro = m.resumos.get(o.id);
  if (!outro) {
    // O outro povo está sendo visto: esta guerra se vive por inteiro.
    if (!trazerPovo(s, grupo.id)) return;
    s.acordados.set(grupo.id, s.tempo + 30 * DIA);
    ajustarRelacaoGrupos(s, grupo.id, o.id, -0.3);
    return;
  }
  const [a, b] = [guerreiros(s, r), guerreiros(s, outro)];
  // Uma cidade manda muito mais gente do que as pessoas que se acompanha nela.
  const [pa, pb] = [peso(s, grupo.id), peso(s, o.id)];
  const [fa, fb] = [avancoDe(s, grupo.id).guerra, avancoDe(s, o.id).guerra];
  const [ta, tb] = [a.length * pa, b.length * pb];
  const vao = Math.min(14 + Math.round(ta * 0.08), Math.round(ta * rng.entre(0.4, 0.8)));
  if (vao < 4 || ta * fa < tb * fb * 0.75) return;
  const motivo = rel < -0.3 ? 'por rixas antigas' : 'pela comida guardada lá';
  let w = guerraEntre(s, grupo.id, o.id);
  if (!w) {
    w = declararGuerra(s, grupo.id, o.id, motivo);
    s.evento('guerra', `${nomeCom(grupo, 'O')} foi à guerra contra ${nomeCom(o, 'o')}, ${motivo}.`);
  }
  w.ultimo = grupo.ultimoAtaque = o.ataqueSofrido = s.tempo;
  const defendem = Math.max(1, (tb * 0.7 * fb) / fa);
  const cair = (l: number[], chance: number, de: Grupo, lutaram: number) => {
    // Quem é só contado cai na mesma medida.
    const resto = Math.min(de.fora, Math.round(Math.max(0, lutaram - l.length) * chance));
    de.fora -= resto;
    s.mortes += resto;
    s.stats.contarMorte('violência', resto);
    let n = 0;
    for (const q of l)
      if (n < 4 && m.uid[q] && rng.chance(chance)) {
        morrerNoResumo(s, q, 'na guerra');
        n++;
      }
    return n + resto;
  };
  const deles = cair(b, 0.05 * Math.min(2, vao / defendem), o, Math.min(tb, vao * 1.5));
  const nossos = cair(a.slice(0, vao), 0.05 * Math.min(2, defendem / vao), grupo, vao);
  ajustarBaixas(w, grupo.id, nossos, deles);
  ajustarRelacaoGrupos(s, grupo.id, o.id, -0.12);
  const perdas = nossos ? ` Perderam ${pessoas(nossos)}.` : '';
  const venceu = deles > nossos || (deles === nossos && vao > defendem);
  if (venceu) {
    r.fartura = Math.min(1, r.fartura + 0.15);
    outro.fartura = Math.max(0, outro.fartura - 0.15);
  }
  s.evento(
    'guerra',
    venceu
      ? `${vao} guerreiros ${nomeCom(grupo, 'do')} atacaram ${nomeCom(o, 'o')}${deles ? `, mataram ${pessoas(deles)}` : ''} e levaram comida.${perdas}`
      : `${nomeCom(o, 'O')} resistiu ao ataque de ${vao} guerreiros ${nomeCom(grupo, 'do')}.${perdas}`,
  );
}

/** Famílias pequenas se juntam a um vizinho para não ficarem sozinhas. */
function unir(s: Simulacao, grupo: Grupo, r: Resumo, dt: number, vizinhos: Grupo[]): void {
  const { multidao: m, rng } = s;
  if (!grupo.ativo || !r.gente.length || grupo.aldeia || grupo.fora) return;
  const n = r.gente.length;
  const adultos = r.gente.filter((q) => idadeDe(s, q) >= 16).length;
  const sozinhos = n < 4 || !adultos;
  if (!sozinhos && (n > 26 || !rng.chance(1 - Math.exp((-0.8 / (n + 1)) * dt)))) return;
  let melhor: Grupo | undefined;
  let nota = -Infinity;
  for (const o of vizinhos) {
    const t = s.tamanho(o.id);
    if (t + n > (o.aldeia ? 100 : 50) || emGuerra(s, grupo.id, o.id)) continue;
    const v =
      relacaoGrupos(s, grupo.id, o.id) - dist(o.x, o.z, grupo.x, grupo.z) / 500 + (o.aldeia ? 0.2 : 0);
    if (v > nota && (sozinhos || v > -0.7)) [melhor, nota] = [o, v];
  }
  if (!melhor) {
    if (!adultos) for (const q of [...r.gente]) morrerNoResumo(s, q, 'de fome');
    return;
  }
  // O vizinho está sendo visto: a família aparece e vai a pé até lá.
  if (!m.resumos.has(melhor.id)) {
    if (trazerPovo(s, grupo.id)) s.receberFamilia(melhor.id, grupo.id);
    return;
  }
  entrarEm(s, grupo, r, melhor);
}

/** Uma aldeia pequena ao lado de uma cidade acaba fazendo parte dela. */
function irParaCidade(s: Simulacao, grupo: Grupo, r: Resumo, dt: number, vizinhos: Grupo[]): void {
  const n = s.tamanho(grupo.id);
  // As ruas da cidade chegaram à porta: a aldeia vira um bairro dela.
  for (const o of vizinhos)
    if (
      o.tracado &&
      // Duas cidades já formadas só encostam uma na outra: as ruas de cada uma seguem para um lado.
      (!grupo.tracado || mesmaMalha(grupo.tracado, o.tracado)) &&
      s.tamanho(o.id) > Math.max(300, n * 1.4) &&
      s.multidao.resumos.has(o.id) &&
      dist(o.x, o.z, grupo.x, grupo.z) < o.tracado.raio + 85 &&
      !emGuerra(s, grupo.id, o.id) &&
      relacaoGrupos(s, grupo.id, o.id) > -0.35 &&
      s.rng.chance(1 - Math.exp(-0.35 * dt))
    )
      return entrarEm(s, grupo, r, o, true);
  if (!s.rng.chance(1 - Math.exp(-0.05 * dt))) return;
  for (const o of vizinhos) {
    const t = s.tamanho(o.id);
    const cabe = 34 * avancoDe(s, o.id).cidade;
    if (!o.aldeia || t < 90 || t < n * 3 || t + n > cabe || !s.multidao.resumos.has(o.id)) continue;
    if (emGuerra(s, grupo.id, o.id) || relacaoGrupos(s, grupo.id, o.id) < -0.2) continue;
    return entrarEm(s, grupo, r, o);
  }
}

/** As casas e as ruas do bairro novo passam a ser da cidade. */
function herdarCidade(s: Simulacao, grupo: Grupo, r: Resumo, o: Grupo, para: Resumo): void {
  const c = s.construcoes;
  if (r.obras) para.obras?.push(...r.obras.filter((q) => q.tipo !== TipoConstrucao.Fogueira));
  else
    for (let k = 0; k < c.usados; k++)
      if (c.ativo[k] && c.grupo[k] === grupo.id) {
        if (c.tipo[k] === TipoConstrucao.Fogueira || c.tipo[k] === TipoConstrucao.Deposito) c.remover(k);
        else c.grupo[k] = o.id;
      }
  for (const v of s.vias) if (v.sitio && v.a === grupo.id) v.a = v.b = o.id;
  s.versaoVias++;
  juntarRuas(s, grupo, o);
}

/** O povo inteiro passa a viver com o outro. */
function entrarEm(s: Simulacao, grupo: Grupo, r: Resumo, melhor: Grupo, bairro = false): void {
  const { multidao: m } = s;
  const n = r.gente.length;
  const para = m.resumos.get(melhor.id)!;
  melhor.fora += grupo.fora;
  grupo.fora = 0;
  const parte = n / (n + para.gente.length);
  para.tracos = para.tracos.map((v, t) => v + (r.tracos[t] - v) * parte);
  misturarCrencas(s, para, r, parte);
  juntarHerancas(grupo, melhor);
  for (const q of [...r.gente]) m.mudarDeGrupo(q, melhor.id);
  if (bairro) herdarCidade(s, grupo, r, melhor, para);
  m.resumos.delete(grupo.id);
  const nome = nomeCom(grupo, 'O');
  acabarGrupo(s, grupo.id);
  if (melhor.nome.startsWith('Família') && s.tamanho(melhor.id) >= 14) melhor.lideranca = true;
  s.evento(
    'grupo',
    bairro
      ? `${nome} virou um bairro ${nomeCom(melhor, 'do')} (${s.tamanho(melhor.id)} pessoas).`
      : `${nome} foi viver com ${nomeCom(melhor, 'o')} (${s.tamanho(melhor.id)} pessoas).`,
  );
}

// ---------------------------------------------------------------------------
// Construir, liderar, mudar de lugar
// ---------------------------------------------------------------------------

function construir(s: Simulacao, grupo: Grupo, r: Resumo, dt: number): void {
  const n = s.tamanho(grupo.id);
  const sabe = contarSaber(s, r);
  const tem = inventario(s, grupo.id, r);
  for (const l of LUGARES)
    if ((s.semFonte.get(chaveSemVaga(grupo.id, l.tipo)) ?? 0) > s.tempo) tem.tem[l.tipo] = 255;
  const vezes = Math.min(4 + Math.floor(Math.min(n, 600) / 100), Math.ceil(dt * 8 * (1 + n / 30)));
  for (let v = 0; v < vezes; v++) {
    const tipo = precisaErguer(s, grupo.id, r, sabe, tem);
    if (tipo < 0) break;
    tem.tem[tipo]++;
    tem.vagas += vagasFixas(tipo);
    if (tipo === TipoConstrucao.Casa || tipo === TipoConstrucao.Cabana) tem.vagas += 5;
    else if (tipo === TipoConstrucao.Abrigo) tem.vagas += 3;
    if (r.obras) r.fazer.push(tipo);
    // Não coube: desta vez fica para trás, sem segurar o resto.
    else if (erguerDoPovo(s, grupo.id, tipo, -1) < 0) {
      v--;
      tem.tem[tipo] = 255;
      if (lugarDe(tipo)) s.semFonte.set(chaveSemVaga(grupo.id, tipo), s.tempo + ANO / 2);
    }
  }
  // Casas de barro tomam o lugar dos abrigos de galhos.
  if (r.obras && tem.tem[TipoConstrucao.Casa] * 5.5 >= n)
    r.obras = r.obras.filter((o) => o.tipo !== TipoConstrucao.Abrigo || !s.rng.chance(0.3));
  const casas =
    tem.tem[TipoConstrucao.Casa] + tem.tem[TipoConstrucao.Sobrado] + tem.tem[TipoConstrucao.Predio];
  const rocas = tem.tem[TipoConstrucao.Roca];
  if (!grupo.aldeia) {
    if (casas >= 2 && n >= 12 && s.tempo - grupo.fundado > ANO && (rocas || tem.tem[TipoConstrucao.Curral]))
      virarAldeia(s, grupo, casas, rocas > 0);
  } else if ((!casas && !grupo.tracado) || n < 6) deixarDeSerAldeia(s, grupo);
}

/** Quem os outros respeitam: ambição ninguém vê de longe, mas idade e sorte contam. */
function liderar(s: Simulacao, grupo: Grupo, r: Resumo, dt: number): void {
  const { multidao: m, rng } = s;
  const n = r.gente.length;
  if (!grupo.lideranca) {
    if (n < 8 || !rng.chance(1 - Math.exp(-0.35 * dt))) return;
    grupo.lideranca = true;
  }
  if (n < 3) {
    grupo.lider = 0;
    return;
  }
  if (grupo.lider && m.registro(grupo.lider) >= 0) return;
  let melhor = -1;
  let nota = -Infinity;
  for (const q of r.gente) {
    const idade = idadeDe(s, q);
    if (idade < 18) continue;
    const v = Math.min(1, idade / 45) * 0.6 + rng.real() + (m.fichas[q] ? 0.1 : 0) - (idade > 60 ? 0.4 : 0);
    if (v > nota) [melhor, nota] = [q, v];
  }
  if (melhor < 0) return;
  // Virou líder: ganha nome na mesma hora.
  comPessoa(s, melhor, (i) => {
    const p = s.pessoas;
    grupo.lider = p.uid[i];
    p.status[i] = Math.min(100, p.status[i] + 25);
    if (grupo.nome.startsWith('Família') && n >= 14) grupo.nome = `Bando de ${p.nomes[i]}`;
    p.registrar(i, `${s.dataCurta()}: virou líder ${nomeCom(grupo, 'do')}.`);
    s.evento('lider', `${p.nomes[i]} virou líder ${nomeCom(grupo, 'do')}.`, [p.uid[i]]);
  });
}

function mudar(s: Simulacao, grupo: Grupo, r: Resumo, dt: number): void {
  const { multidao: m, rng } = s;
  const n = s.tamanho(grupo.id);
  const aperto = Math.max(0, 0.55 - r.fartura) / 0.55;
  // Já procurou há pouco e não achou nada: espera um ano.
  const chave = grupo.id * 64 + 62;
  if ((s.semFonte.get(chave) ?? 0) > s.tempo) return;
  const procurar = (min: number, max: number) => {
    // Em volta já está cheio: alguém vai desbravar terra longe.
    const l = acharLugar(s, grupo.id, min, max) ?? acharLugar(s, grupo.id, max, 4500);
    if (!l) s.semFonte.set(chave, s.tempo + ANO);
    return l;
  };
  // Falta comida: o povo inteiro vai atrás de terra melhor, se não tem casas e roças a perder.
  if (!grupo.tracado && rng.chance(1 - Math.exp(-(grupo.aldeia ? 0.04 : 0.45) * aperto * dt))) {
    const lugar = procurar(180, 450 + aperto * 2500);
    if (lugar) {
      if (grupo.aldeia) deixarDeSerAldeia(s, grupo);
      mudarAcampamento(s, grupo.id, lugar[0], lugar[1]);
      grupo.fundado = s.tempo;
      if (r.obras) r.obras = [];
      r.fazer = [];
      s.evento('grupo', `${nomeCom(grupo, 'O')} foi para um novo acampamento, em busca de comida.`);
      return;
    }
  }
  // Com a terra em volta já tomada, sai mais caro recomeçar do zero do que se apertar.
  const cheio = Math.max(1, m.resumos.size / 130) ** 1.5;
  const limite = (grupo.aldeia ? 34 * avancoDe(s, grupo.id).cidade * cheio : 16 * cheio) * (1 - aperto * 0.4);
  if (n <= limite || s.tempo - grupo.ultimaDivisao < 8 * DIA) return;
  const chance = (0.1 + Math.min(4, (n - limite) / Math.max(20, limite * 0.4)) * 0.35) * (1 + aperto * 2);
  if (!rng.chance(1 - Math.exp(-chance * dt))) return;
  const chefes = r.gente.filter((q) => idadeDe(s, q) >= 18 && idadeDe(s, q) < 50 && m.uid[q] !== grupo.lider);
  if (chefes.length < 6) return;
  const lugar = procurar(140 + aperto * 400, 320 + aperto * 2500);
  if (!lugar) return;
  // De uma cidade sai uma leva de colonos, e não metade dela.
  const alvo = Math.max(6, Math.min(Math.round(n * rng.entre(0.25, 0.45)), 60 + Math.round(n * 0.04)));
  const contados = grupo.fora ? Math.max(0, alvo - Math.round(r.gente.length * 0.4)) : 0;
  const g = criarGrupo(s, 'Família', lugar[0], lugar[1]);
  const novo = s.grupos[g];
  novo.lideranca = true;
  m.resumos.set(g, {
    ...r,
    gente: [],
    tracos: r.tracos.map((v) => Math.max(0, Math.min(1, v + rng.normal() * r.desvio * 0.2))),
    crencas: Object.fromEntries(Object.entries(r.crencas).map(([k, v]) => [k, v + rng.normal() * 0.05])),
    desde: s.tempo,
    obras: r.obras ? [] : null,
    fazer: [],
  });
  juntarHerancas(grupo, novo);
  grupo.ultimaDivisao = s.tempo;
  const chefe = chefes[rng.inteiro(0, chefes.length - 1)];
  const uid = m.uid[chefe];
  const levar = (q: number) => {
    if (m.grupo[q] !== grupo.id) return;
    const par = m.registro(m.par[q]);
    levarFamilia(s, q, g);
    if (par >= 0 && m.grupo[par] === grupo.id && m.uid[par] !== grupo.lider) levarFamilia(s, par, g);
  };
  levar(chefe);
  for (let t = 0; t < 60 && m.tamanho(g) < alvo - contados; t++)
    levar(chefes[rng.inteiro(0, chefes.length - 1)]);
  const vaoJunto = Math.min(contados, grupo.fora);
  grupo.fora -= vaoJunto;
  novo.fora = vaoJunto;
  novo.avanco = grupo.avanco;
  const foram = s.tamanho(g) - 1;
  comPessoa(s, m.registro(uid), (i) => {
    const p = s.pessoas;
    novo.lider = uid;
    novo.nome = `Bando de ${p.nomes[i]}`;
    p.status[i] = Math.min(100, p.status[i] + 20);
    p.registrar(i, `${s.dataCurta()}: fundou ${nomeCom(novo, 'o')}.`);
    s.evento(
      'grupo',
      `${p.nomes[i]} saiu ${nomeCom(grupo, 'do')} com ${foram} pessoas e fundou ${nomeCom(novo, 'o')}.`,
      [uid],
    );
  });
}
