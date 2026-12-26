import { dx } from '../mundo/geo';
import type { Simulacao } from '../simulacao';
import { Tarefa } from '../ia/oficio';
import { Acao, Fase, Lamina } from '../pessoas/pessoas';
import { T } from '../pessoas/tracos';
import { CONHECIMENTOS, K, N_CONHECIMENTOS } from './conhecimentos';
import { ehObra } from '../obras';
import { TipoConstrucao } from '../mundo/construcoes';
import { noMomento, peso } from '../cidade';
import { raioDoPovo } from '../mundo/urbe';
import { DIAS_POR_ANO, SEGUNDOS_POR_ANO } from '../../shared/calendario';
import { M } from '../../shared/materiais';
import { lugarDe, alcanceDe } from '../../shared/lugares';
import { INVENCOES } from './invencoes';

/**
 * Descobertas nascem da experiência, nunca de um sorteio ou de uma meta de era.
 *
 * Cada situação vivida dá um pouco de "entendimento" sobre algo: lascar pedra solta faíscas
 * (fogo), restos de comida jogados em volta do acampamento brotam (plantar), um bicho que cai vivo na armadilha
 * (domesticar), passar frio dormindo (abrigo)... Quem é curioso, inteligente e criativo
 * entende mais com a mesma experiência. Quando o entendimento chega a 1, a pessoa tem a ideia.
 *
 * Algumas coisas passam por tentativa: com meio entendimento a pessoa já tenta plantar ou
 * prender um bicho, e só aprende de verdade se der certo.
 *
 * Também se aprende vendo alguém fazer e sendo ensinado. Se todos que sabem morrem sem
 * ensinar, o conhecimento se perde. Nada disso tem ordem ou data marcada.
 */

/** A partir de quanto entendimento a pessoa já arrisca tentar (plantar, domar). */
export const TENTATIVA = 0.5;

/** Os requisitos de um conhecimento já são conhecidos pela pessoa? */
export function podeAprender(s: Simulacao, i: number, k: number): boolean {
  const p = s.pessoas;
  if (!CONHECIMENTOS[k]) return false;
  for (const r of CONHECIMENTOS[k].requer) if (!p.sabe(i, r)) return false;
  return true;
}

/** Quanto a cabeça da pessoa aproveita uma experiência (curiosidade, inteligência, criatividade). */
export function mente(s: Simulacao, i: number): number {
  const p = s.pessoas;
  return (
    (0.3 + p.traco(i, T.Curiosidade)) *
    (0.3 + p.traco(i, T.Inteligencia)) *
    (0.5 + p.traco(i, T.Criatividade))
  );
}

export const MOTIVOS: Record<number, string> = {
  [K.Fogo]: 'entendeu como fazer fogo',
  [K.Ferramenta]: 'percebeu que pedra lascada corta',
  [K.Lanca]: 'teve a ideia de prender uma ponta num pau',
  [K.Armadilha]: 'pensou num jeito de pegar bicho sem correr atrás',
  [K.Pesca]: 'aprendeu sozinho a pegar peixe',
  [K.Cesto]: 'trançou galhos para carregar mais',
  [K.Abrigo]: 'juntou galhos para se proteger do frio',
  [K.Cabana]: 'pensou num abrigo mais firme',
  [K.Roupa]: 'se cobriu com a pele de um bicho',
  [K.Musica]: 'começou a bater ritmos e cantar',
  [K.Arco]: 'inventou um jeito de atirar de longe',
  [K.Ceramica]: 'viu o barro endurecer no fogo',
  [K.Casa]: 'cansou de molhar e cobriu a parede de barro',
  [K.Celeiro]: 'viu a colheita apodrecer no chão e quis guardá-la no alto',
  [K.Cola]: 'viu que a resina quente gruda e endurece',
  [K.Machado]: 'prendeu a pedra num cabo e bateu com muito mais força',
  [K.Jangada]: 'amarrou troncos que boiam e subiu em cima',
  [K.Forno]: 'fechou o fogo entre paredes de barro para esquentar mais',
  [K.Cobre]: 'tirou metal de uma pedra verde',
  [K.Moer]: 'esmagou grão entre duas pedras e viu que enchia mais',
  [K.Fiar]: 'torceu fibras até virarem um fio sem fim',
  [K.Tear]: 'esticou fios num pau e trançou outros no meio',
  [K.Leite]: 'viu o filhote mamar e provou o leite da cabra',
  [K.Poco]: 'cavou atrás de barro e achou água no fundo',
  [K.Arado]: 'arrastou um galho pontudo e a terra se abriu',
  [K.Rega]: 'viu que a planta perto da água cresce mais',
  [K.Tijolo]: 'pôs um pedaço de parede no forno e ele virou pedra',
  [K.Canoa]: 'viu um tronco oco boiar como folha',
  [K.Roda]: 'viu um tronco rolar com o peso em cima e cortou uma fatia dele',
  [K.Bronze]: 'derreteu a pedra escura junto com o cobre',
  ...Object.fromEntries(INVENCOES.map((v) => [v.k, v.motivo])),
};

/** O que passa pela cabeça de quem tem a ideia (aparece num balão sobre a pessoa). */
export const FALAS_IDEIA: Record<number, string[]> = {
  [K.Fogo]: [
    'E se eu bater uma pedra na outra perto da palha seca?',
    'O fogo come galho seco... dá pra guardar ele aqui!',
  ],
  [K.Ferramenta]: ['Essa pedra quebrada corta! E se eu lascar outra de propósito?'],
  [K.Lanca]: ['E se eu prender essa pedra pontuda num pau?'],
  [K.Armadilha]: ['E se o bicho cair num buraco coberto de folhas?'],
  [K.Pesca]: ['Os peixes passam sempre por aqui... dá pra pegar!'],
  [K.Cesto]: ['Se eu trançar esses galhos, carrego muito mais de uma vez.'],
  [K.Abrigo]: ['Se eu juntar galhos assim, o vento não passa.'],
  [K.Cabana]: ['Com troncos e barro dá pra fazer uma casa de verdade.'],
  [K.Roupa]: ['A pele do bicho é quente... e se eu vestir?'],
  [K.Pintura]: ['Esse carvão risca a pedra! Dá pra desenhar o bicho.'],
  [K.Enterro]: ['Não quero deixar ele aí... vamos cobrir com terra.'],
  [K.Ritual]: ['Se a gente fizer isso todo mundo junto, os espíritos escutam.'],
  [K.Musica]: ['Bater nesse tronco faz um som bonito... e se eu cantar junto?'],
  [K.Arco]: ['Esse galho envergado joga a vara longe!'],
  [K.Agricultura]: ['As sementes que jogamos aqui brotaram... e se a gente plantar de propósito?'],
  [K.Domesticacao]: ['Esse bicho já não foge de mim... e se ele ficar com a gente?'],
  [K.Ceramica]: ['O barro endureceu no fogo! Dá pra fazer um pote.'],
  [K.Casa]: ['Se eu cobrir os galhos com barro, a chuva não entra mais.'],
  [K.Celeiro]: ['Se a comida ficar no alto e seca, os ratos não pegam. Vai durar o inverno!'],
  [K.Cola]: ['A resina quente gruda em tudo... e depois não solta mais!'],
  [K.Machado]: ['Com um cabo, a pedra bate muito mais forte!'],
  [K.Jangada]: ['Um tronco boia. Vários amarrados aguentam a gente em cima!'],
  [K.Forno]: ['Se eu fechar o fogo com barro, o calor não escapa.'],
  [K.Cobre]: ['A pedra verde chorou uma gota que brilha... e ela endureceu!'],
  [K.Moer]: ['Grão esmagado vira pó... e esse pó na pedra quente é bom!'],
  [K.Fiar]: ['Se eu torcer e puxar, o fio não acaba nunca!'],
  [K.Tear]: ['Um fio por cima, outro por baixo... isso cobre o corpo!'],
  [K.Leite]: ['O filhote vive disso. Por que não a gente?'],
  [K.Poco]: ['Tem água embaixo da terra! Aqui, pertinho de casa!'],
  [K.Arado]: ['Arrastando assim eu abro a terra toda antes do sol subir!'],
  [K.Rega]: ['Se a chuva não vem, eu levo a água.'],
  [K.Tijolo]: ['Barro queimado não derrete na chuva. E se a parede toda for assim?'],
  [K.Canoa]: ['Um tronco só, vazio por dentro... e a água não entra!'],
  [K.Roda]: ['Ela rola! Se eu prender duas numa vara, o peso anda sozinho!'],
  [K.Bronze]: ['Misturados, eles ficam mais duros que cada um sozinho!'],
  ...Object.fromEntries(INVENCOES.map((v) => [v.k, [v.fala]])),
};

/**
 * Uma experiência que ensina um pouco sobre `k`. Retorna true se a pessoa teve a ideia agora.
 * `quanto` é o valor para uma mente média; o requisito precisa ser conhecido.
 */
export function entender(s: Simulacao, i: number, k: number, quanto: number): boolean {
  const p = s.pessoas;
  if (p.sabe(i, k) || !podeAprender(s, i, k)) return false;
  const o = i * N_CONHECIMENTOS + k;
  p.entendimento[o] += quanto * mente(s, i);
  if (p.entendimento[o] < 1) return false;
  return s.aprenderConhecimento(i, k, MOTIVOS[k] ?? 'teve uma ideia', true);
}

/**
 * O que a pessoa vive no dia a dia. Nas ideias raras, viver a mesma coisa não vai somando até todo
 * mundo entender: é um estalo que quase ninguém tem, e um povo pode passar a vida inteira sem ele.
 */
export function experiencia(s: Simulacao, i: number, k: number, quanto: number): boolean {
  const raro = CONHECIMENTOS[k].raro;
  if (!raro) return entender(s, i, k, quanto);
  if (s.pessoas.sabe(i, k) || !podeAprender(s, i, k)) return false;
  if (!s.rng.chance((quanto * mente(s, i) * raro) / VIVIDO[k])) return false;
  return s.aprenderConhecimento(i, k, MOTIVOS[k] ?? 'teve uma ideia', true);
}

/**
 * Quanto um adulto que já sabe o que vem antes vive de cada coisa em um ano (medido em mundos de
 * verdade). Serve para o estalo ter a mesma chance aqui e nos povos distantes.
 */
const VIVIDO: Record<number, number> = {
  [K.Moer]: 0.1,
  [K.Fiar]: 0.045,
  [K.Tear]: 0.025,
  [K.Leite]: 0.023,
  [K.Poco]: 0.0082,
  [K.Arado]: 0.0145,
  [K.Rega]: 0.0006,
  [K.Tijolo]: 0.028,
  [K.Canoa]: 0.055,
  [K.Roda]: 0.0073,
  [K.Bronze]: 0.008,
};

/** Já entende o bastante para tentar (mesmo sem saber de verdade)? */
export function podeTentar(s: Simulacao, i: number, k: number): boolean {
  const p = s.pessoas;
  return p.sabe(i, k) || (p.entendimento[i * N_CONHECIMENTOS + k] >= TENTATIVA && podeAprender(s, i, k));
}

/**
 * Uma vez por dia: experiências que vêm do lugar e da estação, não de uma ação.
 * - restos de comida jogados em volta do acampamento brotam (plantar);
 * - fogo natural de raio, no verão, ensina quem está perto (fogo).
 */
export function experienciasDiarias(s: Simulacao): void {
  const p = s.pessoas;
  // Restos de comida jogados em volta do acampamento brotam na primavera e no verão.
  // (Os restos vão apodrecendo; o que caiu no outono ainda pode brotar na primavera.)
  const brotos = new Float32Array(s.grupos.length);
  for (let g = 0; g < s.grupos.length; g++) {
    const sem = s.sementes[g] ?? 0;
    s.situar(s.grupos[g].x, s.grupos[g].z);
    const brotam = s.estacao === 'Primavera' || s.estacao === 'Verão';
    if (brotam) brotos[g] = Math.min(1, sem / 600);
    s.sementes[g] = sem * 0.95;
  }
  s.situarEmCasa();
  // Fogo de raio no verão (natureza, não progresso): às vezes uma árvore pega fogo.
  if (s.estacao === 'Verão' && s.rng.chance(0.12)) s.raioIncendio();
  const comidaNoChao = s.grupos.map((g) => {
    if (!g.ativo || !s.rocasDoGrupo(g.id).length) return false;
    const k = s.pilhaDoGrupo(g.id, false);
    return k >= 0 && s.construcoes.tipo[k] === TipoConstrucao.Pilha && s.construcoes.valor[k] > 40;
  });
  const criam = s.grupos.map((g) => {
    const k = g.ativo ? s.curralDoGrupo(g.id, false) : -1;
    return k >= 0 && s.construcoes.valor[k] >= 3;
  });
  // A roça que ninguém molhou murcha em dia de sol forte.
  const secas = s.grupos.map(
    (g) => g.ativo && s.rocasDoGrupo(g.id).length > 0 && s.crescimentoEm(g.x, g.z) < 0.9,
  );
  for (let i = 0; i < p.usados; i++) {
    if (!p.vivo[i] || p.idade[i] < 8) continue;
    const g = s.grupos[p.bando[i]];
    const perto = g && Math.abs(dx(g.x, g.z, p.x[i], p.z[i])) < 40 && Math.abs(p.z[i] - g.z) < 40;
    if (perto && brotos[p.bando[i]] > 0) experiencia(s, i, K.Agricultura, 0.006 * brotos[p.bando[i]]);
    if (perto && g && s.rocasDoGrupo(g.id).length) {
      // Quem planta fica: morar anos no mesmo abrigo que molha faz pensar numa casa de verdade.
      const parado = s.tempo - g.fundado > SEGUNDOS_POR_ANO / 2;
      if (parado)
        experiencia(
          s,
          i,
          K.Casa,
          /chuva|tempestade/.test(s.climaEm(s.pessoas.x[i], s.pessoas.z[i])) ? 0.03 : 0.005,
        );
      // Comida da roça apodrecendo no chão faz pensar num jeito de guardar.
      if (comidaNoChao[g.id]) experiencia(s, i, K.Celeiro, 0.012);
    }
    if (perto && g) {
      // A criação dá cria, e quem cuida dela vê o filhote mamar.
      if (criam[g.id]) experiencia(s, i, K.Leite, 0.0022);
      if (secas[g.id]) experiencia(s, i, K.Rega, 0.0035);
    }
    const fogo = s.fogoNaturalPerto(p.x[i], p.z[i], 60);
    if (fogo) experiencia(s, i, K.Fogo, 0.25);
  }
}

/**
 * Uma vez por dia: o estalo das invenções maiores. Numa cidade há mais cabeças, mas muitas pensam a
 * mesma coisa: o dobro de gente não tem o dobro de ideias. A chance é a mesma dos povos distantes, e quem está
 * fazendo algo que tem a ver com a ideia tem mais chance de ser quem a tem.
 */
export function estalosDiarios(s: Simulacao): void {
  const p = s.pessoas;
  for (const g of s.gruposCheios) {
    const membros = s.membros[g.id];
    const sabem = s.saberDoGrupo(g.id);
    const gente = s.tamanho(g.id);
    const raio = raioDoPovo(s, g.id) + 10;
    const tem = (t: TipoConstrucao) => {
      const k = s.construcoes.maisProxima(
        t,
        g.x,
        g.z,
        alcanceDe(t, raio),
        (q) => s.construcoes.grupo[q] === g.id,
      );
      return k >= 0 ? 1 : 0;
    };
    for (const v of INVENCOES) {
      if (sabem[v.k] || !v.requer.every((q) => sabem[q]) || !noMomento(v, gente, tem)) continue;
      const chance = ((v.raro / DIAS_POR_ANO) * Math.sqrt(peso(s, g.id))) / 0.64;
      for (const i of membros) {
        if (p.idade[i] < 10 || !podeAprender(s, i, v.k)) continue;
        const perto = v.fazendo.includes(p.acao[i]) ? 2.2 : 0.8;
        if (!s.rng.chance(chance * mente(s, i) * perto)) continue;
        s.aprenderConhecimento(i, v.k, MOTIVOS[v.k], true);
        break;
      }
    }
  }
}

const derrubando = (s: Simulacao, j: number) =>
  s.pessoas.tarefa[j] === Tarefa.Derrubar && s.pessoas.sabe(j, K.Machado) ? K.Machado : -1;

/** Conhecimento que fica visível quando alguém faz a ação (para quem observa), ou -1. */
export function conhecimentoVisivel(s: Simulacao, j: number): number {
  const p = s.pessoas;
  if (p.fase[j] !== Fase.Fazendo) return -1;
  switch (p.acao[j]) {
    case Acao.FazerFogo:
      return K.Fogo;
    case Acao.FazerFerramenta:
      return p.lamina[j] === Lamina.Ferro && p.sabe(j, K.Ferro)
        ? K.Ferro
        : p.lamina[j] === Lamina.Bronze && p.sabe(j, K.Bronze)
          ? K.Bronze
          : p.lamina[j] === Lamina.Cobre && p.sabe(j, K.Cobre)
            ? K.Cobre
            : p.sabe(j, K.Lanca)
              ? K.Lanca
              : K.Ferramenta;
    case Acao.Juntar:
      return derrubando(s, j);
    case Acao.Fundir:
      return p.material[j] === M.Barro ? K.Tijolo : p.material[j] === M.Cobre ? K.Bronze : K.Cobre;
    case Acao.Fiar:
      return K.Fiar;
    case Acao.Tecer:
      return K.Tear;
    case Acao.Moer:
      return K.Moer;
    case Acao.Ordenhar:
      return K.Leite;
    case Acao.Regar:
      return K.Rega;
    case Acao.Pescar:
      if (p.tarefa[j] === Tarefa.Navegar)
        return p.sabe(j, K.Canoa) ? K.Canoa : p.sabe(j, K.Jangada) ? K.Jangada : -1;
      return p.sabe(j, K.Pesca) ? K.Pesca : -1;
    case Acao.Construir:
      if (p.tarefa[j] === Tarefa.Derrubar) return derrubando(s, j);
      if (!ehObra(s, p.alvoRecurso[j])) return -1;
      switch (s.construcoes.aux[p.alvoRecurso[j]]) {
        case TipoConstrucao.Cabana:
          return K.Cabana;
        case TipoConstrucao.Casa:
          return K.Casa;
        case TipoConstrucao.Celeiro:
          return K.Celeiro;
        case TipoConstrucao.Jangada:
          return K.Jangada;
        case TipoConstrucao.Forno:
          return K.Forno;
        case TipoConstrucao.Canoa:
          return K.Canoa;
        case TipoConstrucao.Poco:
          return K.Poco;
        case TipoConstrucao.Tear:
          return K.Tear;
        case TipoConstrucao.Moenda:
          return K.Moer;
        case TipoConstrucao.Carrinho:
          return K.Roda;
        case TipoConstrucao.Arado:
          return K.Arado;
      }
      return lugarDe(s.construcoes.aux[p.alvoRecurso[j]])?.k ?? K.Abrigo;
    case Acao.Trabalhar:
      return lugarDe(s.construcoes.tipo[p.alvoRecurso[j]])?.k ?? -1;
    case Acao.Ritual:
      return p.sabe(j, K.Ritual) ? K.Ritual : p.sabe(j, K.Musica) ? K.Musica : -1;
    case Acao.PintarCaverna:
      return K.Pintura;
    case Acao.Enterrar:
      return K.Enterro;
    case Acao.Cacar:
      return p.sabe(j, K.Arco)
        ? K.Arco
        : p.ferramenta[j] === 2
          ? K.Lanca
          : p.sabe(j, K.Armadilha)
            ? K.Armadilha
            : -1;
    case Acao.Coletar:
      return p.sabe(j, K.Cesto) ? K.Cesto : -1;
    case Acao.Plantar:
      return p.veiculo[j] && p.sabe(j, K.Arado) ? K.Arado : p.sabe(j, K.Agricultura) ? K.Agricultura : -1;
    case Acao.Domesticar:
      return p.sabe(j, K.Domesticacao) ? K.Domesticacao : -1;
    case Acao.GuardarComida:
      return p.sabe(j, K.Ceramica) ? K.Ceramica : -1;
    case Acao.Aquecer:
      return p.sabe(j, K.Roupa) ? K.Roupa : -1;
  }
  return -1;
}

/**
 * Na hora de decidir, a pessoa olha o que os vizinhos estão fazendo e pode aprender só de ver
 * (imitação). Quem é aberto a novidades e inteligente aprende mais rápido.
 */
export function observarVizinhos(s: Simulacao, i: number): void {
  const p = s.pessoas;
  const c = s.contexto;
  if (p.idade[i] < 4) return;
  const talento =
    (0.3 + p.traco(i, T.Inteligencia)) * (0.3 + p.traco(i, T.Abertura)) - p.traco(i, T.Tradicao) * 0.2;
  if (talento <= 0) return;
  for (let n = 0; n < c.n; n++) {
    const j = c.viz[n];
    if (j === i) continue;
    const k = conhecimentoVisivel(s, j);
    if (k < 0 || p.sabe(i, k) || !podeAprender(s, i, k)) continue;
    const dificil = 0.5 + CONHECIMENTOS[k].dificuldade;
    if (s.rng.chance((0.012 * talento) / dificil)) {
      s.aprenderConhecimento(i, k, `aprendeu observando ${p.nomes[j]}`);
      return;
    }
  }
}
