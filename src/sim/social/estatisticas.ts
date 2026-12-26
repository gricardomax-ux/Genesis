import { costumesDoPovo } from '../cultura/costumes';
import type { Simulacao } from '../simulacao';
import { MAX_CRENCAS } from '../pessoas/pessoas';
import { type Grupo, OBJETIVOS, nomeCom } from './grupos';
import { somarCrentes } from '../multidao/contas';
import { descreverObras, parceirosDeTroca } from './aldeias';
import { guerrasDe } from './guerras';
import { SEGUNDOS_POR_ANO } from '../../shared/calendario';
import type { EstatisticasVistas } from '../../shared/protocolo';

/** Força a partir da qual alguém "acredita" (para contar crentes). */
const CRENTE = 0.3;
/** Quantas amostras diárias guardar antes de juntar de duas em duas. */
const MAX_AMOSTRAS = 800;
/** Povos na lista da tela: os maiores. */
const MAX_NA_LISTA = 100;

/**
 * Estatísticas da sociedade: uma amostra por dia (população, nascimentos, mortes, violência,
 * felicidade, grupos e quantos acreditam em cada crença), para os gráficos de evolução.
 */
export class Estatisticas {
  /** Dia de cada amostra (pode pular dias depois de juntar amostras antigas). */
  dias: number[] = [];
  populacao: number[] = [];
  nascimentos: number[] = [];
  mortes: number[] = [];
  violencia: number[] = [];
  felicidade: number[] = [];
  grupos: number[] = [];
  /** crença → crentes por amostra (alinhado com `dias`). */
  crencas = new Map<number, number[]>();
  /** Mortes por causa desde o começo. */
  readonly causas = new Map<string, number>();
  violenciaTotal = 0;

  // Contadores do dia corrente.
  private nascDia = 0;
  private mortesDia = 0;
  private violDia = 0;

  contarNascimento(n = 1): void {
    this.nascDia += n;
  }

  contarViolencia(): void {
    this.violDia++;
    this.violenciaTotal++;
  }

  contarMorte(causa: string, n = 1): void {
    if (!n) return;
    this.mortesDia += n;
    const c = resumirCausa(causa);
    this.causas.set(c, (this.causas.get(c) ?? 0) + n);
  }

  /** Fecha o dia: tira a amostra e zera os contadores. */
  amostrar(s: Simulacao, dia: number): void {
    const p = s.pessoas;
    let vivos = 0;
    let fel = 0;
    const crentes = new Map<number, number>();
    for (let i = 0; i < p.usados; i++) {
      if (!p.vivo[i]) continue;
      vivos++;
      fel += p.felicidade[i];
      const o = i * MAX_CRENCAS;
      for (let k = 0; k < MAX_CRENCAS; k++) {
        const id = p.crencaId[o + k];
        if (id >= 0 && p.crencaForca[o + k] >= CRENTE) crentes.set(id, (crentes.get(id) ?? 0) + 1);
      }
    }
    for (const r of s.multidao.resumos.values()) {
      vivos += r.gente.length;
      fel += r.felicidade * r.gente.length;
    }
    // Quem é só contado vive como os outros da mesma cidade.
    const media = vivos ? fel / vivos : 0;
    const fora = s.foraDeVista;
    vivos += fora;
    fel += fora * media;
    somarCrentes(s, crentes, CRENTE);
    const n = this.dias.length;
    this.dias.push(dia);
    this.populacao.push(vivos);
    this.nascimentos.push(this.nascDia);
    this.mortes.push(this.mortesDia);
    this.violencia.push(this.violDia);
    this.felicidade.push(vivos ? (fel / vivos) * 100 : 0);
    this.grupos.push(s.grupos.filter((g) => g.ativo).length);
    for (const [id, c] of crentes) {
      let serie = this.crencas.get(id);
      if (!serie) {
        serie = new Array<number>(n).fill(0);
        this.crencas.set(id, serie);
      }
      serie.push(c);
    }
    for (const serie of this.crencas.values()) if (serie.length === n) serie.push(0);
    this.nascDia = this.mortesDia = this.violDia = 0;
    if (this.dias.length > MAX_AMOSTRAS) this.juntar();
  }

  /** Junta as amostras de duas em duas (contagens somam, níveis tiram média). */
  private juntar(): void {
    const media = (a: number[]) =>
      a.filter((_, k) => k % 2 === 0).map((v, k) => (v + (a[k * 2 + 1] ?? v)) / 2);
    const soma = (a: number[]) => a.filter((_, k) => k % 2 === 0).map((v, k) => v + (a[k * 2 + 1] ?? 0));
    this.dias = this.dias.filter((_, k) => k % 2 === 0);
    this.populacao = media(this.populacao);
    this.felicidade = media(this.felicidade);
    this.grupos = media(this.grupos);
    this.nascimentos = soma(this.nascimentos);
    this.mortes = soma(this.mortes);
    this.violencia = soma(this.violencia);
    for (const [id, serie] of this.crencas) this.crencas.set(id, media(serie));
  }

  /** Resumo para a tela de estatísticas. */
  vista(s: Simulacao): EstatisticasVistas {
    const temLider = (g: Grupo) => g.lideranca && s.vive(g.lider);
    const atual = new Map<number, number>();
    for (const [id, serie] of this.crencas) atual.set(id, serie[serie.length - 1] ?? 0);
    const top = [...atual]
      .filter(([, c]) => c > 0)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([id, c]) => ({ id, texto: s.crencas.texto(id), crentes: c, serie: this.crencas.get(id)! }));
    const vivos = s.grupos.filter((g) => g.ativo && s.tamanho(g.id) > 0);
    const grupos = vivos
      .sort((a, b) => s.tamanho(b.id) - s.tamanho(a.id) || a.id - b.id)
      .slice(0, MAX_NA_LISTA)
      .map((g) => {
        return {
          id: g.id,
          nome: g.nome,
          tamanho: s.tamanho(g.id),
          lider: temLider(g) ? s.nomeConhecido(g.lider) : '',
          liderUid: temLider(g) ? g.lider : 0,
          objetivo: g.objetivo >= 0 ? OBJETIVOS[g.objetivo] : '',
          cor: g.cor,
          x: g.x,
          z: g.z,
          aldeiaHa: g.aldeia ? Math.floor((s.tempo - g.aldeiaDesde) / SEGUNDOS_POR_ANO) : -1,
          obras: descreverObras(s, g.id),
          aliados: g.aliados.filter((a) => s.grupos[a]?.ativo).map((a) => nomeCom(s.grupos[a], 'o')),
          guerras: guerrasDe(s, g.id).map((w) => nomeCom(s.grupos[w.a === g.id ? w.b : w.a], 'o')),
          trocas: parceirosDeTroca(s, g.id).map((o) => nomeCom(s.grupos[o], 'o')),
          ...costumesDoPovo(s, g),
        };
      });
    return {
      dias: this.dias,
      populacao: this.populacao,
      nascimentos: this.nascimentos,
      mortes: this.mortes,
      violencia: this.violencia,
      felicidade: this.felicidade,
      grupos,
      totalGrupos: vivos.length,
      comLider: vivos.filter(temLider).length,
      crencas: top,
      causas: [...this.causas].sort((a, b) => b[1] - a[1]),
      totalNascimentos: s.nascimentos,
      totalMortes: s.mortes,
      totalViolencia: this.violenciaTotal,
    };
  }
}

/** "atacada por uma fera, sozinha na noite" → "fera"; "de fome" → "fome". */
function resumirCausa(causa: string): string {
  if (/fera/.test(causa)) return 'atacado por fera';
  if (/assassin|briga/.test(causa)) return 'violência';
  if (/ferido por/.test(causa)) return 'na caçada';
  return causa.replace(/^de /, '').replace(/^no /, '');
}
