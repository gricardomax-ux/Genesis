import { INTENSIDADES, INTENSIDADE_PADRAO, MODIFICADORES } from './partes';
import { VERBOS } from './verbos';
import { ALVOS, alvoGrupo, alvoPessoa, type Alvo } from './alvos';
import { PRESETS } from './presets';
import { falaInfinitivo, imperativo } from './fala';
import { compativel, normalizar, textoIdeia, type IdeiaEscolhida } from './gramatica';

/**
 * Busca instantânea de ideias (a lupa).
 *
 * Não geramos as centenas de milhares de combinações: cada parte (verbos, alvos, intensidades,
 * modificadores, ideias prontas, nomes) é indexada separadamente por palavra. Na busca, cada
 * palavra digitada é comparada com o vocabulário (tolerando acento, começo de palavra e erro de
 * digitação), as partes ganham pontos e só as melhores são combinadas.
 */

const PARADAS = new Set(
  'o a os as um uma uns umas de do da dos das em no na nos nas e ou que se ao aos para pra por pelo pela com sem ser isso'.split(
    ' ',
  ),
);

/** Palavras úteis de um texto (normalizadas, sem palavras de ligação). */
export function palavras(t: string): string[] {
  return normalizar(t)
    .split(/[\s-]+/)
    .filter((w) => w.length > 0 && !PARADAS.has(w));
}

type TipoParte = 'v' | 'a' | 'i' | 'm' | 'p';

interface Parte {
  tipo: TipoParte;
  /** Índice no vetor de origem (alvos dinâmicos: posição em `dinamicos`). */
  id: number;
  proprias: number;
  alvo?: Alvo;
}

/** Postagem: em qual parte a palavra aparece e se é uma palavra própria (índice) ou sinônimo (-1). */
type Postagem = [parte: number, propria: number];

/** Distância de edição com limite (troca de letras vizinhas conta 1). Devolve limite+1 se passar. */
function distancia(a: string, b: string, limite: number): number {
  if (Math.abs(a.length - b.length) > limite) return limite + 1;
  let ant2: number[] = [];
  let ant = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let menor = i;
    for (let j = 1; j <= b.length; j++) {
      const custo = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(ant[j] + 1, cur[j - 1] + 1, ant[j - 1] + custo);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, ant2[j - 2] + 1);
      cur[j] = v;
      if (v < menor) menor = v;
    }
    if (menor > limite) return limite + 1;
    ant2 = ant;
    ant = cur;
  }
  return ant[b.length];
}

/** Quão parecida a palavra digitada `q` é da palavra do índice `w` (0 a 1). */
export function parecido(q: string, w: string): number {
  if (q === w) return 1;
  if (w.startsWith(q)) return q.length >= 3 ? 0.85 : q.length === 2 ? 0.4 : 0;
  if (w.length >= 3 && q.startsWith(w)) return 0.7;
  if (q.length === 3 && w.length === 4 && distancia(q, w, 1) <= 1) return 0.5;
  if (q.length >= 4) {
    const d = distancia(q, w, q.length >= 7 ? 2 : 1);
    if (d <= 1) return 0.7;
    if (d === 2) return 0.5;
  }
  return 0;
}

export interface Resultado {
  ideia: IdeiaEscolhida;
  texto: string;
  pontos: number;
}

export interface NomeDinamico {
  uid?: number;
  grupo?: number;
  nome: string;
}

export class BuscaIdeias {
  private partes: Parte[] = [];
  private vocab = new Map<string, Postagem[]>();
  private nFixas = 0;
  private vocabFixo = new Map<string, Postagem[]>();

  constructor() {
    VERBOS.forEach((v, id) => this.add('v', id, v.texto, `${v.sin ?? ''} ${imperativo(v.texto)}`));
    ALVOS.forEach((a, id) => this.add('a', id, a.texto, a.sin, a));
    INTENSIDADES.forEach((x, id) => this.add('i', id, x.texto, x.sin));
    MODIFICADORES.forEach((x, id) => this.add('m', id, x.texto, x.sin));
    PRESETS.forEach((p, id) =>
      this.add('p', id, p.texto, `${p.sin ?? ''} ${p.categoria} ${falaInfinitivo(p.texto)}`),
    );
    this.nFixas = this.partes.length;
    this.vocabFixo = new Map([...this.vocab].map(([k, v]) => [k, [...v]]));
  }

  private add(tipo: TipoParte, id: number, texto: string, sin?: string, alvo?: Alvo) {
    const idx = this.partes.length;
    const proprias = palavras(texto);
    this.partes.push({ tipo, id, proprias: proprias.length, alvo });
    const postar = (w: string, p: number) => {
      let l = this.vocab.get(w);
      if (!l) this.vocab.set(w, (l = []));
      l.push([idx, p]);
    };
    proprias.forEach((w, i) => postar(w, i));
    if (sin) for (const w of palavras(sin)) if (!proprias.includes(w)) postar(w, -1);
  }

  /** Troca os nomes de pessoas e bandos que existem agora (alvos dinâmicos). */
  definirNomes(nomes: NomeDinamico[]) {
    this.partes.length = this.nFixas;
    this.vocab = new Map([...this.vocabFixo].map(([k, v]) => [k, [...v]]));
    nomes.forEach((n, i) => {
      const alvo = n.uid !== undefined ? alvoPessoa(n.uid, n.nome) : alvoGrupo(n.grupo ?? 0, n.nome);
      this.add('a', -1 - i, alvo.texto, n.grupo !== undefined ? 'bando grupo tribo' : undefined, alvo);
    });
  }

  buscar(consulta: string, limite = 30): Resultado[] {
    const q = palavras(consulta);
    if (q.length === 0) return [];
    const nQ = q.length;
    const nP = this.partes.length;
    // pontos[parte*nQ + t] = quão bem a palavra digitada t casa com a parte.
    const pontos = new Float32Array(nP * nQ);
    const acertoProprio = new Map<number, Set<number>>();
    q.forEach((t, ti) => {
      for (const [w, posts] of this.vocab) {
        const s = parecido(t, w);
        if (s === 0) continue;
        for (const [p, propria] of posts) {
          const v = propria >= 0 ? s : s * 0.9;
          if (v > pontos[p * nQ + ti]) pontos[p * nQ + ti] = v;
          if (propria >= 0 && s >= 0.7) {
            let set = acertoProprio.get(p);
            if (!set) acertoProprio.set(p, (set = new Set()));
            set.add(propria);
          }
        }
      }
    });
    const soma = (p: number) => {
      let s = 0;
      for (let t = 0; t < nQ; t++) s += pontos[p * nQ + t];
      return s;
    };
    const cobertura = (p: number) => (acertoProprio.get(p)?.size ?? 0) / Math.max(1, this.partes[p].proprias);

    // Melhores de cada tipo.
    const melhores: Record<TipoParte, { p: number; s: number }[]> = { v: [], a: [], i: [], m: [], p: [] };
    for (let p = 0; p < nP; p++) {
      const s = soma(p);
      if (s > 0) melhores[this.partes[p].tipo].push({ p, s: s + 0.15 * cobertura(p) });
    }
    for (const k of Object.keys(melhores) as TipoParte[]) melhores[k].sort((a, b) => b.s - a.s);

    // Sem verbo achado: usa os verbos mais comuns (os primeiros da lista).
    let verbos = melhores.v.slice(0, 14).map((x) => x.p);
    if (verbos.length === 0)
      verbos = this.partes.flatMap((pt, p) => (pt.tipo === 'v' && pt.id < 12 ? [p] : []));
    const temAlvo = melhores.a.length > 0;
    const alvos = melhores.a.slice(0, 20).map((x) => x.p);
    const ints = melhores.i.slice(0, 2).map((x) => x.p);
    const mods = melhores.m.slice(0, 3).map((x) => x.p);

    const combinar = (partes: number[]) => {
      let s = 0;
      for (let t = 0; t < nQ; t++) {
        let m = 0;
        let tot = 0;
        for (const p of partes) {
          const v = pontos[p * nQ + t];
          tot += v;
          if (v > m) m = v;
        }
        // Palavra explicada por duas peças ao mesmo tempo é redundância: pequena penalidade.
        s += m - 0.15 * (tot - m);
      }
      for (const p of partes) s += 0.15 * cobertura(p);
      return s;
    };
    /** Acrescenta a peça só se ela cobre palavras que o resto não cobria. */
    const talvez = (base: number[], extras: number[]) => {
      const sBase = combinar(base);
      for (const e of extras) {
        const c = [...base, e];
        if (combinar(c) - sBase > 0.3) return c;
      }
      return base;
    };

    const res: Resultado[] = [];
    const vistos = new Set<string>();
    const empurrar = (ideia: IdeiaEscolhida, s: number) => {
      const texto = textoIdeia(ideia);
      if (vistos.has(texto)) return;
      vistos.add(texto);
      res.push({ ideia, texto, pontos: s });
    };

    if (temAlvo) {
      for (const pv of verbos) {
        const v = VERBOS[this.partes[pv].id];
        for (const pa of alvos) {
          const alvo = this.partes[pa].alvo as Alvo;
          if (!compativel(v, alvo)) continue;
          let comb = talvez([pv, pa], ints);
          comb = talvez(comb, mods);
          const pi = comb.find((p) => this.partes[p].tipo === 'i');
          const pm = comb.find((p) => this.partes[p].tipo === 'm');
          const ideia: IdeiaEscolhida = {
            tipo: 'gerada',
            verbo: v.id,
            alvo: alvo.id >= 0 ? alvo.id : -1,
            int: pi !== undefined ? this.partes[pi].id : INTENSIDADE_PADRAO,
            mod: pm !== undefined ? this.partes[pm].id : -1,
          };
          if (alvo.uid !== undefined) Object.assign(ideia, { alvoUid: alvo.uid, alvoNome: alvo.texto });
          if (alvo.grupo !== undefined)
            Object.assign(ideia, { alvoGrupo: alvo.grupo, alvoNome: alvo.texto.replace(/^o /, '') });
          empurrar(ideia, combinar(comb));
        }
      }
    }
    for (const { p, s } of melhores.p.slice(0, 10)) {
      // Ideia pronta: precisa casar bem com o que foi digitado.
      const pi = ints[0];
      const extraInt = pi !== undefined && combinar([p, pi]) - s > 0.3;
      empurrar(
        { tipo: 'preset', id: this.partes[p].id, int: extraInt ? this.partes[pi].id : INTENSIDADE_PADRAO },
        s * 0.95,
      );
    }
    res.sort((a, b) => b.pontos - a.pontos);
    const top = res.slice(0, limite - 1);

    // Texto livre: sempre oferecido; vai para o topo se nada casou bem.
    const melhorV = melhores.v[0] ? this.partes[melhores.v[0].p].id : -1;
    const pa0 = melhores.a[0]?.p;
    const melhorA = pa0 !== undefined && this.partes[pa0].id >= 0 ? this.partes[pa0].id : -1;
    const livre: Resultado = {
      ideia: {
        tipo: 'livre',
        texto: consulta.trim(),
        verbo: melhorV,
        alvo: melhorA,
        int: INTENSIDADE_PADRAO,
      },
      texto: `“${consulta.trim()}” (do seu jeito)`,
      pontos: 0,
    };
    if (top.length === 0 || top[0].pontos < 0.6 * nQ) top.unshift(livre);
    else top.push(livre);
    return top;
  }
}
