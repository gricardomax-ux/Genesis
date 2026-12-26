/**
 * Obras: nada aparece pronto. Alguém escolhe o lugar, o povo traz o material de cada parte e trabalha
 * nela, e a construção sobe do chão conforme o que já foi trazido e feito. Também cuida do monte de
 * materiais do acampamento.
 */
import { lugarDaEstacao, rumoDaEstrada } from './mundo/estradas';
import { M, MATERIAIS, quantos, RECEITAS, type Etapa } from '../shared/materiais';
import { lugarDe, LUGARES_POR_TIPO, LONGE_DA_CIDADE, alcanceDe } from '../shared/lugares';
import {
  efeitosDe,
  type EtapaDoPlano,
  Forma,
  Fogo,
  Parede,
  Parte,
  type Plano,
  raioDoPlano,
  receitaDoPlano,
  temPlano,
  Enfeite,
} from '../shared/plano';
import { limparLugar } from './mundo/arvores';
import {
  ehBarco,
  ehVolta,
  NOMES_CONSTRUCAO,
  RAIO_CONSTRUCAO,
  RAIO_MURALHA,
  TipoConstrucao,
} from './mundo/construcoes';
import { dist, leste } from './mundo/geo';
import { lugarDoTrapiche, sitioLivre } from './mundo/sitios';
import { acharLote, aplainarPara, derrubar, ondeFica, raioDoPovo, tracadoDe } from './mundo/urbe';
import { CARRINHO_LEVA, puxando } from './ia/puxar';
import { caber, type Desejo, planejar, reforcar } from './planejar';
import type { Simulacao } from './simulacao';

/** Começo de `itens` de uma obra: a parte em que está e o trabalho já feito nela. */
const ETAPA = 0;
const TRABALHO = 1;
const CABECA = 2;
/** Marca de "não havia nada que servisse por aqui": a parte sai sem esse material. */
const SEM = 255;
/** Até onde a obra de um povo é vista como dele. */
const RAIO_OBRA = 60;

/** O que a obra k pede, conforme o plano de quem a começou. */
export function receitaDe(s: Simulacao, k: number): Etapa[] {
  const c = s.construcoes;
  const tipo = c.aux[k];
  return temPlano(tipo)
    ? receitaDoPlano(c.planoDe(k)!, tipo)
    : (RECEITAS[tipo] ?? lugarDe(tipo)?.receita ?? []);
}
const parteDe = (e: Etapa | undefined): Parte | -1 => (e as EtapaDoPlano | undefined)?.parte ?? -1;
/** Sem o material por perto, esta parte simplesmente não é feita. */
export const ehOpcional = (e: Etapa): boolean => !!(e as EtapaDoPlano).opcional;

export function ehObra(s: Simulacao, k: number, g = -1): boolean {
  const c = s.construcoes;
  return k >= 0 && !!c.ativo[k] && c.tipo[k] === TipoConstrucao.Obra && (g < 0 || c.grupo[k] === g);
}

/** Marca no chão o lugar de uma obra. Devolve -1 se não couber em terra seca. */
export function abrirObra(
  s: Simulacao,
  tipo: TipoConstrucao,
  x: number,
  z: number,
  g: number,
  rot: number,
  uid: number,
  alcance = 5,
  desejo?: Desejo,
): number {
  const i = uid ? s.pessoas.indiceDoUid(uid) : -1;
  let plano = temPlano(tipo) && i >= 0 ? planejar(s, i, tipo, desejo) : undefined;
  // Entre escolher o lugar e chegar nele, outra pessoa pode ter marcado a mesma vaga.
  const cerca = ehVolta(tipo);
  const naRua = !!tracadoDe(s, g) && ondeFica(tipo) !== 'solto';
  let vira = rot;
  let sai: number[] = [];
  const procurar = (raio: number): [number, number] | null => {
    if (tipo === TipoConstrucao.Estacao) {
      const l = lugarDaEstacao(s, g);
      if (!l) return null;
      vira = l.rot;
      return [l.x, l.z];
    }
    if (tipo === TipoConstrucao.Trapiche) {
      const l = lugarDoTrapiche(s, g);
      if (!l) return null;
      vira = l.rot;
      return [l.x, l.z];
    }
    if (lugarDe(tipo)?.fora) {
      const l = sitioLivre(s, g, tipo);
      if (l) {
        vira = l.rot;
        return [l.x, l.z];
      }
    }
    if (naRua) {
      const l = acharLote(s, g, tipo, raio, [x, z]);
      if (!l) return null;
      [vira, sai] = [l.rot, l.tirar];
      return [l.x, l.z];
    }
    const l = s.lugarSeco(x, z, raio, cerca ? 0 : alcance);
    return l && (cerca || s.cabe(tipo, ...l, undefined, raio)) ? l : null;
  };
  let raio = plano ? raioDoPlano(plano) : RAIO_CONSTRUCAO[tipo];
  // Na cidade, uma casa comum se ajeita num lote.
  if (naRua && plano && raio > 4.7) raio = raioDoPlano((plano = caber(plano, tipo)));
  let lugar = procurar(raio);
  if (!lugar && plano) {
    // Não coube como a pessoa queria: ela aperta o plano.
    plano = caber(plano, tipo);
    raio = raioDoPlano(plano);
    lugar = procurar(raio);
  }
  if (!lugar) return -1;
  const c = s.construcoes;
  if (sai.length) sai.forEach((k) => derrubar(s, k));
  if (lugarDe(tipo)?.fora && tipo !== TipoConstrucao.Mina && tipo !== TipoConstrucao.Porto)
    aplainarPara(s, g, tipo, ...lugar, raio);
  const virado = !naRua && tipo === TipoConstrucao.Poste ? (rumoDaEstrada(s, ...lugar) ?? rot) : vira;
  const k = c.criar(tipo, ...lugar, g, 0, virado, uid);
  if (k < 0) return -1;
  if (!cerca) limparLugar(s, ...lugar, raio);
  else limparVolta(s, ...lugar, raio || RAIO_MURALHA);
  c.tipo[k] = TipoConstrucao.Obra;
  c.aux[k] = tipo;
  c.definirPlano(k, plano);
  const n = receitaDe(s, k).length;
  c.itens.set(k, [...new Array<number>(CABECA + n * 2).fill(0), s.tempo]);
  c.versao++;
  return k;
}

/** Nada cresce na linha da cerca ou da muralha. */
function limparVolta(s: Simulacao, x: number, z: number, raio: number): void {
  const r = Math.min(raio, RAIO_MURALHA);
  const n = Math.ceil((r * 2 * Math.PI) / 4);
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2;
    limparLugar(s, x + Math.sin(a) * r * leste(z), z + Math.cos(a) * r, 3.4, true);
  }
}

/** Obras em andamento do povo, da mais adiantada à mais nova. */
export function obrasDoGrupo(s: Simulacao, g: number): number[] {
  const grupo = s.grupos[g];
  if (!grupo) return [];
  const c = s.construcoes;
  const l: number[] = [];
  const raio = Math.max(RAIO_OBRA, raioDoPovo(s, g));
  c.doTipo(TipoConstrucao.Obra, grupo.x, grupo.z, LONGE_DA_CIDADE, (k, d2) => {
    if (c.grupo[k] === g && (d2 < alcanceDe(c.aux[k], raio) ** 2 || ehBarco(c.aux[k]))) l.push(k);
  });
  return l.sort((a, b) => c.valor[b] - c.valor[a] || a - b);
}

/** Quantas obras de um tipo o povo já começou. */
export function obrasDoTipo(s: Simulacao, g: number, tipo: TipoConstrucao): number {
  let n = 0;
  for (const k of obrasDoGrupo(s, g)) if (s.construcoes.aux[k] === tipo) n++;
  return n;
}

export const etapaAtual = (s: Simulacao, k: number): number => s.construcoes.itens.get(k)?.[ETAPA] ?? 0;

/** A etapa em andamento, com o que as mãos fazem nela. */
export function etapaDe(s: Simulacao, k: number): Etapa | undefined {
  return receitaDe(s, k)[etapaAtual(s, k)];
}

/** Material escolhido para uma etapa (ou -1 se ainda não se escolheu, -2 se vai sem). */
export function materialDaEtapa(s: Simulacao, k: number, e: number): number {
  const n = receitaDe(s, k).length;
  const m = s.construcoes.itens.get(k)?.[CABECA + n + e] ?? 0;
  return m === SEM ? -2 : m - 1;
}

export function escolherMaterial(s: Simulacao, k: number, e: number, m: number): void {
  const it = s.construcoes.itens.get(k);
  const receita = receitaDe(s, k);
  if (!it || !receita[e]) return;
  it[CABECA + receita.length + e] = m === -2 ? SEM : m + 1;
}

/** Troca o plano de uma obra no meio do caminho: o que já foi feito e trazido continua valendo. */
function trocarPlano(s: Simulacao, k: number, plano: Plano): void {
  const c = s.construcoes;
  const it = c.itens.get(k);
  if (!it) return;
  const antes = receitaDe(s, k).map(parteDe);
  const n = antes.length;
  c.definirPlano(k, plano);
  const agora = receitaDe(s, k).map(parteDe);
  const novo = new Array<number>(CABECA + agora.length * 2).fill(0);
  agora.forEach((q, e) => {
    const a = antes.indexOf(q);
    if (a < 0) return;
    novo[CABECA + e] = it[CABECA + a];
    novo[CABECA + agora.length + e] = it[CABECA + n + a];
  });
  // Continua da mesma parte; se ela deixou de existir, da seguinte.
  const em = antes[it[ETAPA]];
  const e = agora.findIndex((q) => q >= em);
  novo[ETAPA] = e < 0 ? agora.length - 1 : e;
  novo[TRABALHO] = agora[novo[ETAPA]] === em ? it[TRABALHO] : 0;
  novo.push(it.at(-1)!);
  c.itens.set(k, novo);
  c.versao++;
}

/** Uma obra de um mundo antigo, cuja receita mudou de tamanho, começa a conta de novo. */
export function conferirObra(s: Simulacao, k: number): void {
  const c = s.construcoes;
  const n = receitaDe(s, k).length;
  if (c.itens.get(k)?.length === CABECA + n * 2 + 1) return;
  c.itens.set(k, [...new Array<number>(CABECA + n * 2).fill(0), s.tempo]);
  c.valor[k] = 0;
}

const SEM_ISSO: Partial<Record<number, RegExp>> = {
  [Parte.Base]: /pedra no pé|fiada de pedra/,
  [Parte.Parede]: /^fez de (pedra|troncos|palha|tijolo)/,
  [Parte.Puxado]: /cômodo|varanda/,
  [Parte.Fogo]: /fogo dentro|chaminé/,
  [Parte.Chamine]: /chaminé/,
  [Parte.Pintura]: /pintou|tinta|mãos/,
  [Parte.Osso]: /chifres|crânio/,
  [Parte.Volta]: /pedras claras|banco/,
};

/** Não há por aqui o que esta parte pede: ela sai de outro jeito, ou não sai. */
export function seguirSem(s: Simulacao, k: number, e: number): void {
  const p = s.construcoes.planoDe(k);
  const parte = parteDe(receitaDe(s, k)[e]);
  const c: Partial<Plano> | null =
    !p || p.forma === Forma.Mastro || p.forma === Forma.Cercado
      ? null
      : parte === Parte.Base
        ? { base: 0 }
        : (parte === Parte.Parede && p.parede !== Parede.Tranca && p.parede !== Parede.Barro) ||
            parte === Parte.Barro
          ? { parede: p.parede === Parede.Tijolo ? Parede.Barro : Parede.Tranca }
          : parte === Parte.Puxado
            ? { anexos: 0, varanda: 0 }
            : parte === Parte.Fogo
              ? { fogo: Fogo.Sem }
              : parte === Parte.Chamine
                ? { fogo: Fogo.Chao }
                : parte === Parte.Pintura
                  ? { enfeites: p.enfeites & ~(Enfeite.Faixa | Enfeite.Maos) }
                  : parte === Parte.Osso
                    ? { enfeites: p.enfeites & ~(Enfeite.Chifres | Enfeite.Cranio) }
                    : parte === Parte.Volta
                      ? { enfeites: p.enfeites & ~(Enfeite.Pedras | Enfeite.Banco) }
                      : null;
  if (c) {
    // O que não deu para fazer deixa de ser o toque da pessoa.
    const some = SEM_ISSO[parte];
    trocarPlano(s, k, { ...p!, ...c, toques: some ? p!.toques.filter((t) => !some.test(t)) : p!.toques });
  } else escolherMaterial(s, k, e, -2);
}

/**
 * Abre de novo uma construção pronta: para trocar a cobertura gasta ou, com um `plano` novo, para
 * emendar o que falta nela. O que já existe conta como trazido.
 */
export function reabrir(s: Simulacao, k: number, plano?: Plano): void {
  const c = s.construcoes;
  const tipo = c.tipo[k];
  const antigo = c.planoDe(k)!;
  const antes = new Map(receitaDoPlano(antigo, tipo).map((e) => [e.parte, e]));
  // O que ela tinha de novo já foi contado quando ficou de pé.
  const novo = plano ?? { ...antigo, novidade: '' };
  c.definirPlano(k, novo);
  if (tipo === TipoConstrucao.Celeiro && c.valor[k] > 0) {
    // A comida espera do lado de fora; quando o celeiro fica pronto, volta para dentro.
    const pilha = c.maisProxima(TipoConstrucao.Pilha, c.x[k], c.z[k], 48, (q) => c.grupo[q] === c.grupo[k]);
    if (pilha >= 0) c.valor[pilha] += c.valor[k];
    else c.criar(TipoConstrucao.Pilha, c.x[k] + 3, c.z[k], c.grupo[k], c.valor[k], 0, 0);
  }
  c.tipo[k] = TipoConstrucao.Obra;
  c.aux[k] = tipo;
  const receita = receitaDoPlano(novo, tipo);
  const n = receita.length;
  const it = new Array<number>(CABECA + n * 2).fill(0);
  let comeca = n - 1;
  receita.forEach((e, q) => {
    const velha = antes.get(e.parte);
    const precisa = e.opcoes[0][1];
    // Da cobertura velha, uma parte ainda serve.
    const fica = e.parte === Parte.Cobrir ? 0.45 : 1;
    const tem = velha ? Math.min(precisa, Math.floor(velha.opcoes[0][1] * fica)) : 0;
    if (tem) [it[CABECA + q], it[CABECA + n + q]] = [tem, e.opcoes[0][0] + 1];
    if (tem < precisa && q < comeca) comeca = q;
  });
  it[ETAPA] = comeca;
  it.push(s.tempo);
  c.itens.set(k, it);
  c.valor[k] = comeca;
  c.versao++;
}

/** Quanto do material da etapa ainda falta chegar. */
export function falta(s: Simulacao, k: number, e: number): number {
  const m = materialDaEtapa(s, k, e);
  if (m === -2) return 0;
  const opcoes = receitaDe(s, k)[e]?.opcoes ?? [];
  const [, precisa] = opcoes.find(([q]) => q === m) ?? opcoes[0] ?? [0, 0];
  return Math.max(0, precisa - (s.construcoes.itens.get(k)?.[CABECA + e] ?? 0));
}

/** Em que etapa este material ainda entra, ou -1. */
export function ondeEntra(s: Simulacao, k: number, m: number): number {
  const receita = receitaDe(s, k);
  for (let e = etapaAtual(s, k); e < receita.length; e++) {
    const escolhido = materialDaEtapa(s, k, e);
    const serve = escolhido === m || (escolhido === -1 && receita[e].opcoes.some(([q]) => q === m));
    if (serve && falta(s, k, e) > 0) return e;
  }
  return -1;
}

/** Entrega material na obra. Devolve quanto sobrou na mão. */
export function entregar(s: Simulacao, k: number, m: number, qtd: number): number {
  const it = s.construcoes.itens.get(k);
  let resta = qtd;
  while (it && resta > 0) {
    const e = ondeEntra(s, k, m);
    if (e < 0) break;
    if (materialDaEtapa(s, k, e) === -1) escolherMaterial(s, k, e, m);
    const n = Math.min(resta, falta(s, k, e));
    it[CABECA + e] += n;
    resta -= n;
  }
  return resta;
}

/** Segundos de trabalho que o material já trazido permite na etapa atual. */
export function trabalhoPossivel(s: Simulacao, k: number): number {
  const et = etapaDe(s, k);
  const it = s.construcoes.itens.get(k);
  if (!et || !it) return 0;
  return Math.max(0, et.trabalho * parteTrazida(s, k, it[ETAPA]) - it[TRABALHO]);
}

/** Vale pôr as mãos na obra agora? (Com tudo trazido, sempre; senão, só se render um pouco.) */
export const daParaTrabalhar = (s: Simulacao, k: number): boolean =>
  trabalhoPossivel(s, k) > (falta(s, k, etapaAtual(s, k)) > 0 ? 0.5 : 0);

/** Quando a obra foi marcada no chão. */
export const abertaEm = (s: Simulacao, k: number): number => s.construcoes.itens.get(k)?.at(-1) ?? 0;

function parteTrazida(s: Simulacao, k: number, e: number): number {
  const f = falta(s, k, e);
  if (f <= 0) return 1;
  const tem = s.construcoes.itens.get(k)?.[CABECA + e] ?? 0;
  return tem / (tem + f);
}

/**
 * Alguém trabalha `dt` segundos na obra. A parte só avança até onde vai o material.
 * Devolve 'pronta' quando a última parte termina, 'parada' se falta material.
 */
export function trabalhar(s: Simulacao, k: number, dt: number): 'segue' | 'parada' | 'pronta' {
  const c = s.construcoes;
  const it = c.itens.get(k);
  const receita = receitaDe(s, k);
  if (!it || !receita.length) return 'parada';
  const et = receita[it[ETAPA]];
  const pode = trabalhoPossivel(s, k);
  it[TRABALHO] += Math.min(dt, pode);
  if (it[TRABALHO] >= et.trabalho - 0.01) {
    it[ETAPA]++;
    it[TRABALHO] = 0;
    c.versao++;
    if (it[ETAPA] >= receita.length) {
      if (desabou(s, k)) return 'parada';
      concluir(s, k);
      return 'pronta';
    }
  } else if (pode <= dt) {
    c.valor[k] = progresso(it, receita);
    return 'parada';
  }
  c.valor[k] = progresso(it, receita);
  return 'segue';
}

const progresso = (it: number[], receita: Etapa[]) =>
  it[ETAPA] + it[TRABALHO] / (receita[it[ETAPA]]?.trabalho ?? 1);

/** Abaixo desta firmeza a construção pode não aguentar o próprio peso. */
const FIRME = 0.62;

/**
 * Com o teto em cima vem o peso todo. Pouca firmeza, e a casa vem abaixo: metade do material se perde
 * e quem planejou entende o que faltou.
 */
function desabou(s: Simulacao, k: number): boolean {
  const c = s.construcoes;
  const tipo = c.aux[k];
  const plano = c.planoDe(k);
  // Uma construção reaberta (já gasta) aguentou de pé até aqui.
  if (!plano || !temPlano(tipo) || c.dano[k] > 0) return false;
  const falta = FIRME - efeitosDe(plano, tipo).firmeza;
  if (falta <= 0 || !s.rng.chance(Math.min(0.9, falta * 3.2))) return false;
  const it = c.itens.get(k)!;
  const n = receitaDe(s, k).length;
  // A base de pedra fica; o resto volta para o chão.
  const e = Math.max(
    0,
    receitaDe(s, k).findIndex((q) => parteDe(q) === Parte.Esteios),
  );
  for (let q = e; q < n; q++) it[CABECA + q] = Math.floor(it[CABECA + q] * 0.55);
  [it[ETAPA], it[TRABALHO], c.valor[k]] = [e, 0, e];
  const i = s.pessoas.indiceDoUid(c.uid[k]);
  const { plano: novo, licao } = reforcar({ ...plano, quedas: plano.quedas + 1 }, tipo);
  trocarPlano(s, k, novo);
  if (i >= 0) {
    const p = s.pessoas;
    s.balao(p.uid[i], `Caiu tudo! ${licao}`);
    p.registrar(i, `${s.dataCurta()}: ${aObra(tipo)} caiu antes de ficar pronta. ${licao}`);
    p.lembrar(i, {
      tipo: 'obra',
      texto: `${maiuscula(aObra(tipo))} caiu. ${licao}`,
      forca: 0.6,
      tempo: s.tempo,
    });
    s.eventoPessoal(i, 'outro', `${maiuscula(aObra(tipo))} de ${p.nomes[i]} caiu antes de ficar pronta.`);
  }
  return true;
}
const maiuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/** A última parte ficou pronta: a obra vira a construção. */
export function concluir(s: Simulacao, k: number): void {
  const c = s.construcoes;
  const tipo = c.aux[k] as TipoConstrucao;
  const receita = receitaDe(s, k);
  const plano = c.planos.get(k);
  const cobre = tipo >= TipoConstrucao.Jangada ? -1 : materialDaEtapa(s, k, receita.length - 1);
  c.tipo[k] = tipo;
  c.aux[k] = 0;
  c.valor[k] = 0;
  c.acabamento[k] = cobre >= 0 ? cobre + 1 : 0;
  c.dano[k] = 0;
  // O telhado fica do material que se achou, e não do que se queria.
  if (cobre >= 0 && plano && plano.cobre !== cobre) c.definirPlano(k, { ...plano, cobre });
  c.itens.delete(k);
  c.versao++;
  s.obraPronta(k);
}

/** Uma obra pronta na hora (testes, mundos começando). */
export function erguerPronta(
  s: Simulacao,
  tipo: TipoConstrucao,
  x: number,
  z: number,
  g: number,
  uid = 0,
): number {
  const k = abrirObra(s, tipo, x, z, g, 0, uid);
  if (k >= 0) concluir(s, k);
  return k;
}

const ARTIGO = [
  'a fogueira',
  'o abrigo',
  'a cabana',
  'a cerca',
  'o totem',
  '',
  '',
  '',
  '',
  'a roça',
  'o curral',
  'a casa',
  'o celeiro',
  '',
  '',
  '',
  '',
  'a jangada',
  'o forno',
  '',
  'o tear',
  'a pedra de moer',
  'o poço',
  'o carrinho',
  'o arado',
  'a canoa',
  ...LUGARES_POR_TIPO.map((l) => l.o),
];
/** "uma cabana", "um abrigo". */
export const umaObra = (tipo: number): string => aObra(tipo).replace(/^a /, 'uma ').replace(/^o /, 'um ');
export const aObra = (tipo: number): string => ARTIGO[tipo] || NOMES_CONSTRUCAO[tipo] || 'a obra';

/** O que ainda falta trazer, em palavras: "3 troncos e 12 galhos". */
export function faltas(s: Simulacao, k: number, quantas = 2): string {
  const receita = receitaDe(s, k);
  const l: [number, number][] = [];
  for (let e = etapaAtual(s, k); e < receita.length; e++) {
    const f = falta(s, k, e);
    if (f <= 0) continue;
    const e0 = materialDaEtapa(s, k, e);
    const m = e0 >= 0 ? e0 : receita[e].opcoes[0][0];
    const ja = l.find((q) => q[0] === m);
    if (ja) ja[1] += Math.ceil(f);
    else if (l.length < quantas) l.push([m, Math.ceil(f)]);
  }
  return l.map(([m, n]) => quantos(m, n)).join(' e ');
}

/** O mesmo, com o verbo: "faltam 3 pedras", "falta 1 tronco". */
export function aindaFalta(s: Simulacao, k: number, quantas = 2): string {
  const f = faltas(s, k, quantas);
  return f && `${f.startsWith('1 ') ? 'falta' : 'faltam'} ${f}`;
}

/** Em que pé está a obra: "Fincando os esteios. Ainda faltam 3 galhos". */
export function pontoDaObra(s: Simulacao, k: number): string {
  const e = etapaDe(s, k);
  const f = aindaFalta(s, k);
  return e ? `${maiuscula(e.fazendo)}${f && `. Ainda ${f}`}` : '';
}

/** Materiais já trazidos e ainda não usados: [material, quantos]. */
export function trazidos(s: Simulacao, k: number): [number, number][] {
  const it = s.construcoes.itens.get(k);
  const receita = receitaDe(s, k);
  const l: [number, number][] = [];
  if (!it) return l;
  for (let e = it[ETAPA]; e < receita.length; e++) {
    const m = materialDaEtapa(s, k, e);
    const gasto = e === it[ETAPA] ? it[TRABALHO] / receita[e].trabalho : 0;
    const total = it[CABECA + e] + falta(s, k, e);
    const n = Math.round(it[CABECA + e] - total * gasto);
    if (m >= 0 && n > 0) l.push([m, n]);
  }
  return l;
}

// ---------------------------------------------------------------------------
// Monte de materiais do acampamento
// ---------------------------------------------------------------------------

export function deposito(s: Simulacao, g: number, criar = false): number {
  const grupo = s.grupos[g];
  if (!grupo) return -1;
  const c = s.construcoes;
  const k = c.maisProxima(
    TipoConstrucao.Deposito,
    grupo.x,
    grupo.z,
    grupo.tracado ? raioDoPovo(s, g) : 45,
    (q) => c.grupo[q] === g,
  );
  if (k >= 0 || !criar) return k;
  if (grupo.tracado) {
    const l = acharLote(s, g, TipoConstrucao.Deposito, RAIO_CONSTRUCAO[TipoConstrucao.Deposito]);
    if (l) {
      l.tirar.forEach((q) => c.remover(q));
      return c.criar(TipoConstrucao.Deposito, l.x, l.z, g, 0, l.rot);
    }
  }
  for (let t = 0; t < 14; t++) {
    const a = s.rng.entre(0, Math.PI * 2);
    const d = 6 + t * 0.6;
    const x = grupo.x + Math.sin(a) * d * leste(grupo.z);
    const z = grupo.z + Math.cos(a) * d;
    if (s.nav.passavel(x, z) && s.cabe(TipoConstrucao.Deposito, x, z, grupo))
      return s.erguer(TipoConstrucao.Deposito, x, z, g, 0, a, 0, 4);
  }
  return -1;
}

/** Larga no monte do povo o que a pessoa traz nas mãos. */
export function guardarCarga(s: Simulacao, i: number): boolean {
  const p = s.pessoas;
  if (!p.carga[i]) return false;
  const d = deposito(s, p.bando[i], true);
  if (d >= 0) {
    s.construcoes.mexer(d, p.carga[i] - 1, p.cargaQtd[i]);
    s.construcoes.mudouNaTela();
  }
  p.carga[i] = p.cargaQtd[i] = 0;
  return d >= 0;
}

/** Pôr algo no monte sem ninguém carregar (couro de um bicho do curral, por exemplo). */
export function guardarNoMonte(s: Simulacao, g: number, m: M, n: number): void {
  const d = deposito(s, g, true);
  if (d >= 0) s.construcoes.mexer(d, m, n);
}

/** Montes que a tela desenha: x, z, material, quantos. */
export function montes(s: Simulacao): Float32Array {
  const c = s.construcoes;
  const out: number[] = [];
  /** Um monte de cada material, lado a lado em volta de um ponto. */
  const arrumar = (k: number, l: [number, number][], raio: number) => {
    l.forEach(([m, n], q) => {
      const a = c.rot[k] + 0.6 + (q / Math.max(6, l.length)) * Math.PI * 2;
      out.push(c.x[k] + Math.sin(a) * raio * leste(c.z[k]), c.z[k] + Math.cos(a) * raio, m, n);
    });
  };
  for (const [k, it] of c.itens) {
    if (!c.ativo[k]) continue;
    if (c.tipo[k] === TipoConstrucao.Deposito) {
      // Na cidade fica tudo dentro do armazém.
      if (tracadoDe(s, c.grupo[k])) continue;
      const l = it.map((n, m): [number, number] => [m, Math.floor(n)]).filter(([, n]) => n > 0);
      arrumar(k, l, l.length > 1 ? 1.5 : 0);
    } else if (c.tipo[k] === TipoConstrucao.Obra) arrumar(k, trazidos(s, k), c.raioDe(k) + 0.4);
  }
  return Float32Array.from(out);
}

/** Quem mora aqui e está a menos de `raio` do acampamento. */
export function noAcampamento(s: Simulacao, i: number, raio: number): boolean {
  const g = s.grupos[s.pessoas.bando[i]];
  return !!g && dist(g.x, g.z, s.pessoas.x[i], s.pessoas.z[i]) < raio;
}

/** Quanto a pessoa leva de um material por viagem. */
export function cabeNaMao(s: Simulacao, i: number, m: number, cesto: boolean): number {
  const d = MATERIAIS[m];
  const v =
    d.leva *
    (puxando(s, i) === TipoConstrucao.Carrinho ? CARRINHO_LEVA : cesto && d.noCesto ? 1.6 : 1) *
    (s.pessoas.idade[i] < 14 ? 0.5 : 1);
  return Math.max(1, Math.round(v));
}
