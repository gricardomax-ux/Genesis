/** As construções de quem vive em resumo: o que o povo tem, do que precisa e onde põe. */
import { efeitosDe, type Plano, temPlano } from '../../shared/plano';
import { LUGARES, lugarDe, vagasFixas } from '../../shared/lugares';
import { casasDoPovo, faltaLugar, raioDaCidade } from '../cidade';
import { acharLote, ficouParaTras, foraDasRuas, ondeFica, raioDoPovo, vale } from '../mundo/urbe';
import { K } from '../cultura/conhecimentos';
import { C } from '../cultura/crencas';
import { lugarDaJangada } from '../ia/jangada';
import {
  ehBarco,
  ehVolta,
  N_TIPOS_CONSTRUCAO,
  RAIO_CONSTRUCAO,
  ROCA_CHEIA,
  TipoConstrucao,
} from '../mundo/construcoes';
import { beiraDaEstrada, lugarDaEstacao } from '../mundo/estradas';
import { leste } from '../mundo/geo';
import { lugarDaRoca } from '../mundo/campos';
import {
  cabemNoPovo,
  CAIS,
  estaleiro,
  ficaLonge,
  lugarDoTrapiche,
  quantosLonge,
  sitioLivre,
} from '../mundo/sitios';
import { abrirObra, concluir, deposito } from '../obras';
import { planoAntigo } from '../planejar';
import type { Simulacao } from '../simulacao';
import type { ObraGuardada, Resumo } from './multidao';

/** Coisas que se acabam sozinhas e não vale guardar. */
const PASSAGEIRAS = new Set<number>([
  TipoConstrucao.Corpo,
  TipoConstrucao.ArvoreCaida,
  TipoConstrucao.Carcaca,
]);
/** Gente que dorme em cada moradia comum, para as que ainda não foram desenhadas. */
const DORMEM: Partial<Record<number, number>> = {
  [TipoConstrucao.Abrigo]: 3,
  [TipoConstrucao.Cabana]: 5,
  [TipoConstrucao.Casa]: 6,
};

/** Tira do mundo as construções destes povos e as guarda com eles. */
export function tirarObras(s: Simulacao, povos: Map<number, Resumo>): void {
  const c = s.construcoes;
  for (const r of povos.values()) r.obras = [];
  for (let k = 0; k < c.usados; k++) {
    const r = c.ativo[k] ? povos.get(c.grupo[k]) : undefined;
    if (!r) continue;
    if (!PASSAGEIRAS.has(c.tipo[k])) {
      const o: ObraGuardada = {
        tipo: c.tipo[k],
        x: c.x[k],
        z: c.z[k],
        valor: c.valor[k],
        rot: c.rot[k],
        uid: c.uid[k],
        aux: c.aux[k],
        acabamento: c.acabamento[k],
        dano: c.dano[k],
      };
      const plano = c.planos.get(k);
      const itens = c.itens.get(k);
      if (plano) o.plano = plano;
      if (itens) o.itens = itens;
      r.obras!.push(o);
    }
    c.remover(k);
  }
  // Uma obra que ficou no meio: o povo terminou enquanto ninguém via.
  for (const r of povos.values())
    r.obras = r.obras!.filter((o) => {
      if (o.tipo !== TipoConstrucao.Obra) return true;
      if (!ehBarco(o.aux)) r.fazer.push(o.aux);
      return false;
    });
}

/** Quantas de cada tipo o povo tem, e quanta gente dorme sob um teto. */
export function inventario(s: Simulacao, g: number, r: Resumo): { tem: Uint8Array; vagas: number } {
  const tem = new Uint8Array(N_TIPOS_CONSTRUCAO);
  let vagas = 0;
  const contar = (tipo: number, plano: Plano | undefined) => {
    if (tem[tipo] < 255) tem[tipo]++;
    vagas += vagasFixas(tipo);
    if (DORMEM[tipo]) vagas += plano ? efeitosDe(plano, tipo).vagas : DORMEM[tipo];
  };
  if (r.obras) for (const o of r.obras) contar(o.tipo, o.plano);
  else {
    const c = s.construcoes;
    const { x, z } = s.grupos[g];
    c.perto(x, z, Math.max(60, raioDoPovo(s, g) + 60), (k) => {
      if (c.grupo[k] !== g) return;
      if (vale(s, g, k)) contar(c.oQueE(k), c.planoDe(k));
      // Continua de pé e cuidado, mesmo sem ninguém à vista cuidando.
      if (c.tipo[k] === TipoConstrucao.Roca) c.aux[k] = s.tempo + 3600;
      else if (c.tipo[k] === TipoConstrucao.Fogueira) c.valor[k] = Math.max(c.valor[k], 5400);
      else if (temPlano(c.tipo[k]) && c.dano[k] > 0.85) {
        c.dano[k] = 0.05;
        c.mudouNaTela();
      }
    });
  }
  // O que fica longe se conta pela estrada que leva até lá, ou pelo cais.
  if (!r.obras) for (const l of LUGARES) if (ficaLonge(l.tipo)) tem[l.tipo] = quantosLonge(s, g, l.tipo);
  for (const t of r.fazer) contar(t, undefined);
  return { tem, vagas };
}

/** O que o povo mais precisa erguer agora, ou -1. `sabe`: quantos do povo sabem cada coisa. */
export function precisaErguer(
  s: Simulacao,
  g: number,
  r: Resumo,
  sabe: Uint16Array,
  { tem, vagas }: { tem: Uint8Array; vagas: number },
): number {
  const n = s.tamanho(g);
  const k = (q: K) => sabe[q] > 0;
  const urbana = !!s.grupos[g].tracado;
  const comum = (q: K) => sabe[q] > r.gente.length * 0.15;
  const passou = (t: TipoConstrucao) => ficouParaTras(t, n, urbana, comum);
  if (!tem[TipoConstrucao.Fogueira] && k(K.Fogo)) return TipoConstrucao.Fogueira;
  const { aldeia } = s.grupos[g];
  const rocas = aldeia
    ? Math.max(3, Math.min(14, Math.ceil(n / 5)))
    : Math.max(2, Math.min(6, Math.ceil(n / 7)));
  if (k(K.Agricultura) && tem[TipoConstrucao.Roca] < rocas) return TipoConstrucao.Roca;
  const fixo = tem[TipoConstrucao.Roca] > 0 || tem[TipoConstrucao.Curral] > 0;
  const casas = tem[TipoConstrucao.Casa];
  if (fixo && k(K.Casa) && vagas < n && casas < casasDoPovo(k(K.Sobrado)) && !passou(TipoConstrucao.Casa))
    return TipoConstrucao.Casa;
  if (
    vagas < n &&
    k(K.Abrigo) &&
    !passou(k(K.Cabana) ? TipoConstrucao.Cabana : TipoConstrucao.Abrigo) &&
    tem[TipoConstrucao.Abrigo] + tem[TipoConstrucao.Cabana] < 14
  )
    return k(K.Cabana) ? TipoConstrucao.Cabana : TipoConstrucao.Abrigo;
  if (fixo && k(K.Celeiro) && tem[TipoConstrucao.Celeiro] < (n > 45 ? 2 : 1)) return TipoConstrucao.Celeiro;
  if (k(K.Domesticacao) && !tem[TipoConstrucao.Curral] && n >= 8) return TipoConstrucao.Curral;
  if (!tem[TipoConstrucao.Deposito]) return TipoConstrucao.Deposito;
  if (n >= 5 && k(K.Forno) && !tem[TipoConstrucao.Forno] && !passou(TipoConstrucao.Forno))
    return TipoConstrucao.Forno;
  const falta = (q: K, t: TipoConstrucao, quantos = 1) => k(q) && tem[t] < quantos && !passou(t);
  if (fixo && falta(K.Moer, TipoConstrucao.Moenda, n > 30 ? 2 : 1)) return TipoConstrucao.Moenda;
  const { x, z } = s.grupos[g];
  if (fixo && falta(K.Poco, TipoConstrucao.Poco) && s.campoAgua.distanciaEm(x, z) > 30)
    return TipoConstrucao.Poco;
  if (n >= 5 && falta(K.Tear, TipoConstrucao.Tear, n > 40 ? 2 : 1)) return TipoConstrucao.Tear;
  if (n >= 5 && falta(K.Roda, TipoConstrucao.Carrinho, n > 30 ? 2 : 1)) return TipoConstrucao.Carrinho;
  if (fixo && falta(K.Arado, TipoConstrucao.Arado, n > 40 ? 2 : 1)) return TipoConstrucao.Arado;
  if (fixo) {
    const t = faltaLugar(
      k,
      n,
      (t) => tem[t],
      (l) => cabemNoPovo(s, g, l, (t) => tem[t]),
      urbana,
      passou,
    );
    if (t >= 0) return t;
  }
  if (
    k(K.Ritual) &&
    n >= 8 &&
    !passou(TipoConstrucao.Totem) &&
    !tem[TipoConstrucao.Totem] &&
    (r.crencas[C.Espiritos] ?? 0) > 0.1
  )
    return TipoConstrucao.Totem;
  if (
    (r.crencas[C.NaturezaTemDono] ?? 0) > 0.4 &&
    !tem[TipoConstrucao.Cerca] &&
    !passou(TipoConstrucao.Cerca)
  )
    return TipoConstrucao.Cerca;
  return -1;
}

/** Do que não pode faltar lugar ao que se ajeita em qualquer canto. */
const ORDEM: number[] = [
  TipoConstrucao.Fogueira,
  TipoConstrucao.Deposito,
  TipoConstrucao.Casa,
  TipoConstrucao.Curral,
  TipoConstrucao.Celeiro,
  TipoConstrucao.Cabana,
  TipoConstrucao.Forno,
  TipoConstrucao.Poco,
  TipoConstrucao.Tear,
  TipoConstrucao.Moenda,
  ...LUGARES.map((l) => l.tipo),
  TipoConstrucao.Totem,
  TipoConstrucao.Abrigo,
  TipoConstrucao.Roca,
  TipoConstrucao.Cerca,
  TipoConstrucao.Carrinho,
  TipoConstrucao.Arado,
  TipoConstrucao.Tumulo,
];

/** Ergue tudo o que o povo fez enquanto as construções dele estavam guardadas. */
export function erguerOFeito(s: Simulacao, g: number, r: Resumo, autores: number[]): void {
  const fila = [...r.fazer].sort((a, b) => ORDEM.indexOf(a) - ORDEM.indexOf(b));
  r.fazer = [];
  for (const tipo of fila)
    erguerDoPovo(s, g, tipo, autores.length ? autores[s.rng.inteiro(0, autores.length - 1)] : -1);
}

/** Ergue de uma vez algo que o povo g fez longe da vista. `i`: quem planejou, ou -1. */
export function erguerDoPovo(s: Simulacao, g: number, tipo: number, i: number): number {
  const c = s.construcoes;
  const grupo = s.grupos[g];
  const { rng } = s;
  if (tipo === TipoConstrucao.Deposito) return deposito(s, g, true);
  if (tipo === TipoConstrucao.Fogueira) return s.erguer(tipo, grupo.x, grupo.z, g, 2400);
  if (grupo.tracado && ondeFica(tipo) !== 'solto') {
    const l = acharLote(s, g, tipo, RAIO_CONSTRUCAO[tipo]);
    return l ? pronta(s, tipo, l.x, l.z, g, i) : -1;
  }
  if (tipo === TipoConstrucao.Trapiche) {
    const l = lugarDoTrapiche(s, g);
    return l ? pronta(s, tipo, l.x, l.z, g, i) : -1;
  }
  if (lugarDe(tipo)?.fora) {
    const l = sitioLivre(s, g, tipo);
    return l ? pronta(s, tipo, l.x, l.z, g, i) : -1;
  }
  if (CAIS[tipo]) {
    const l = estaleiro(s, g, tipo);
    return l ? pronta(s, tipo, l[0], l[1], g, i) : -1;
  }
  if (tipo === TipoConstrucao.Roca) {
    const l = lugarDaRoca(s, g);
    if (l) {
      const k = c.criar(tipo, l.x, l.z, g, rng.entre(0.2, 0.7) * ROCA_CHEIA, l.rot, 0);
      if (k >= 0) c.aux[k] = s.tempo;
      return k;
    }
  }
  if (ehBarco(tipo)) {
    const l = lugarDaJangada(s, g);
    return l ? pronta(s, tipo, l[0], l[1], g, i) : -1;
  }
  if (ehVolta(tipo)) return pronta(s, tipo, grupo.x, grupo.z, g, i);
  if (tipo === TipoConstrucao.Poste) {
    const l = beiraDaEstrada(s, g, raioDoPovo(s, g));
    return l ? pronta(s, tipo, l[0], l[1], g, i) : -1;
  }
  if (tipo === TipoConstrucao.Estacao) {
    const l = lugarDaEstacao(s, g);
    return l ? pronta(s, tipo, l.x, l.z, g, i) : -1;
  }
  const longe = tipo === TipoConstrucao.Roca || tipo === TipoConstrucao.Tumulo;
  const ate = raioDaCidade(s.tamanho(g));
  const alem = foraDasRuas(s, g);
  // Começa perto do fogo e vai abrindo até achar lugar.
  for (let t = 0; t < 90; t++) {
    const raio = longe
      ? alem + rng.entre(alem ? 4 : 24, 46 + t * 0.4)
      : alem + rng.entre(9, Math.min(ate, 16 + t * 1.5)) + (tipo === TipoConstrucao.Curral ? 12 : 0);
    const a = rng.entre(0, Math.PI * 2);
    const x = grupo.x + Math.sin(a) * raio * leste(grupo.z);
    const z = grupo.z + Math.cos(a) * raio;
    if (!s.nav.passavel(x, z) || !s.cabe(tipo, x, z, grupo)) continue;
    if (tipo === TipoConstrucao.Tumulo) {
      if (!s.chaoSeco(x, z, 1.5)) continue;
      return c.criar(tipo, x, z, g, 0, a);
    }
    if (!longe && !s.planoEm(x, z, 2.5)) continue;
    if (tipo === TipoConstrucao.Roca) {
      if (!s.chaoSeco(x, z, 4.5)) continue;
      const k = c.criar(tipo, x, z, g, rng.entre(0.2, 0.7) * ROCA_CHEIA, a, 0);
      if (k >= 0) c.aux[k] = s.tempo;
      return k;
    }
    if (tipo === TipoConstrucao.Curral) return c.criar(tipo, x, z, g, rng.inteiro(2, 6), a);
    const k = pronta(s, tipo, x, z, g, i);
    if (k >= 0) return k;
  }
  return -1;
}

function pronta(s: Simulacao, tipo: number, x: number, z: number, g: number, i: number): number {
  const c = s.construcoes;
  const k = abrirObra(s, tipo, x, z, g, s.rng.entre(0, Math.PI * 2), i >= 0 ? s.pessoas.uid[i] : 0);
  if (k < 0) return -1;
  if (i < 0 && temPlano(tipo)) {
    // Ninguém ali tem rosto ainda: sai como o povo costuma fazer, com as pequenas diferenças de sempre.
    const modelo = s.grupos[g].modelos[tipo]?.plano;
    const plano = planoAntigo(tipo, c.x[k], c.z[k], 0);
    c.definirPlano(k, modelo ? { ...modelo, semente: plano.semente, novidade: '', toques: [] } : plano);
    c.itens.delete(k);
  }
  concluir(s, k);
  c.dano[k] = temPlano(tipo) ? s.rng.real() * 0.4 : 0;
  return k;
}
