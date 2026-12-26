/**
 * Frases que falam de como construir: "faça uma casa de pedra com quatro paredes e duas portas", "ergam
 * uma cabana sobre estacas". Daqui sai o que mudar no plano; quem ouve decide o que faz com isso.
 */
import { M } from '../shared/materiais';
import { Enfeite, Fogo, Forma, Parede, PADRAO, type Plano, Telhado } from '../shared/plano';
import type { Desejo } from '../sim/planejar';
import { normalizar } from './gramatica';

const NUMEROS: Record<string, number> = {
  um: 1,
  uma: 1,
  dois: 2,
  duas: 2,
  tres: 3,
  quatro: 4,
  cinco: 5,
  seis: 6,
  sete: 7,
  oito: 8,
  nove: 9,
  dez: 10,
  doze: 12,
  quinze: 15,
  vinte: 20,
};
const N = `(\\d+|${Object.keys(NUMEROS).join('|')}|muit[oa]s|varias|varios|mais|bastante)`;
const numero = (t: string, muitos: number): number => NUMEROS[t] ?? (/^\d+$/.test(t) ? Number(t) : muitos);

/** Do que se fala: palavra e tipo de construção. */
const COISAS: [RegExp, number][] = [
  [/\b(pocos?|cacimbas?)\b/, 22],
  [/\b(teares|tear)\b/, 20],
  [/\b(carrinhos?|carrocas?|carros? de mao)\b/, 23],
  [/\b(arados?)\b/, 24],
  [/\b(canoas?)\b/, 25],
  [/\b(celeiros?|armazem|armazens|deposito de comida)\b/, 12],
  [/\b(totens?|totem)\b/, 4],
  [/\b(currais|curral|cercado)\b/, 10],
  [/\b(cercas?|palicadas?|muralhas?|muros?)\b/, 3],
  [/\b(cabanas?|choupanas?|chocas?|ocas?|malocas?|palafitas?)\b/, 2],
  [/\b(abrigos?|tendas?|barracas?)\b/, 1],
  [/\b(casas?|casarao|casaroes|moradias?|lares?|sobrados?|chales?)\b/, 11],
];
/** Palavras de quem manda fazer (e não de quem conta ou proíbe). */
const FAZER =
  /\b(fac[ao]m?|fazer|faz|construir|constru[ai]m?|constroi|constroem|ergu?[ae]r?m?|ergue|erguer|levant\w+|mont\w+|cri[ae]\w*|us[ea]\w*|coloque\w*|coloqu\w+|ponha\w*|por|abr[ai]\w*|abrir|aument\w+|amplie\w*|pint[ea]\w*|cubr\w+|cobrir|quero|deve\w*|precis\w+|tente\w*|tentar|melhor\w*|moremos|mor[ae]m?|refor\w+|comec\w+|inven\w+)\b/;
const NEGA = /\b(nao|nunca|jamais|parem|pare|proibido|destru\w+|queim\w+|derrub\w+)\b/;

const PAREDES: [RegExp, Parede, string][] = [
  [/\b(tijolos?)\b/, Parede.Tijolo, 'paredes de tijolo'],
  [/\b(pedras?|rochas?)\b/, Parede.Pedra, 'paredes de pedra'],
  [/\b(troncos?|toras?|madeiras?)\b/, Parede.Tronco, 'paredes de tronco'],
  [/\b(barro|argila|lama|adobe)\b/, Parede.Barro, 'paredes de barro'],
  [/\b(peles?|couros?)\b/, Parede.Pele, 'paredes de pele'],
  [/\b(palhas?|capim)\b/, Parede.Palha, 'paredes de palha'],
  [/\b(galhos?|varas?)\b/, Parede.Tranca, 'paredes de varas'],
];
const COBRES: [RegExp, M, string][] = [
  [/\b(palhas?|capim)\b/, M.Palha, 'telhado de palha'],
  [/\b(folhas?)\b/, M.Folha, 'telhado de folhas'],
  [/\b(cascas?)\b/, M.Casca, 'telhado de casca'],
  [/\b(peles?|couros?)\b/, M.Pele, 'telhado de peles'],
  [/\b(galhos?)\b/, M.Galho, 'telhado de galhos'],
];

/** O que a frase pede para construir, ou null se ela não fala disso. */
export function lerObra(frase: string): Desejo | null {
  let t = normalizar(frase);
  const coisa = COISAS.map(([r, tipo]) => [t.search(r), tipo] as const)
    .filter(([k]) => k >= 0)
    .sort((a, b) => a[0] - b[0])[0];
  if (!coisa || !FAZER.test(t) || NEGA.test(t)) return null;
  const tipo = coisa[1];
  const d: Desejo = { tipo, muda: {}, soma: {}, enfeites: 0, partes: [] };
  const casa = tipo === 2 || tipo === 11 || tipo === 12;
  const muda = (m: Partial<Plano>, texto: string) => {
    Object.assign(d.muda, m);
    d.partes.push(texto);
  };
  const soma = (m: Desejo['soma'], texto: string) => {
    Object.assign(d.soma, m);
    d.partes.push(texto);
  };
  /** Acha "quatro portas", tira da frase e devolve o número. */
  const quantas = (nome: string, muitos: number): number => {
    const m = new RegExp(`\\b${N} (?:\\w+ )?(?:${nome})\\b`).exec(t);
    if (m) {
      t = t.replace(m[0], ' ');
      return numero(m[1], muitos);
    }
    return new RegExp(`\\b(?:${nome})\\b`).test(t) ? 1 : 0;
  };
  // "Quatro paredes" é uma casa de cantos; "quatro peças de madeira", o dobro de esteios.
  const paredes = quantas('paredes', 0);
  if (casa && paredes >= 4) muda({ forma: Forma.Reta }, 'quatro paredes');
  if (casa && /\b(redond[ao]s?|circular|oval)\b/.test(t)) muda({ forma: Forma.Redonda }, 'forma redonda');
  if (casa && /\b(quadrad[ao]s?|retangular\w*|ret[ao]s?|cantos)\b/.test(t.replace(/tet\w* ret\w*/g, '')))
    muda({ forma: Forma.Reta }, 'cantos retos');
  // O telhado primeiro, para "telhado de palha" não virar parede.
  const teto = /\b(?:telhados?|tetos?|coberturas?|cobert[ao]s?|cubram|cobrir)( \w+){0,6}/.exec(t);
  if (teto && (casa || tipo === 1)) {
    const q = teto[0].split(/ (?:e|com|sobre|em cima|parede\w*)\b/)[0];
    const c = COBRES.find(([r]) => r.test(q));
    if (c) muda({ cobre: c[1], ...(tipo === 1 || !casa ? {} : { telhado: Telhado.Duas }) }, c[2]);
    if (casa && /\b(ret[ao]|plan[ao]|laje|barro)\b/.test(q))
      muda({ telhado: Telhado.Reto, forma: Forma.Reta }, 'teto reto de barro');
    if (/\b(gross[ao]|refor\w+)\b/.test(q)) soma({ camadas: 2 }, 'cobertura mais grossa');
    t = t.replace(q, ' ');
  }
  if (casa && /quatro aguas/.test(frase.toLowerCase().replace('á', 'a')))
    muda({ telhado: Telhado.Quatro, forma: Forma.Reta }, 'telhado de quatro águas');
  if (casa) {
    const portas = quantas('portas?|entradas?|saidas?', 2);
    if (portas > 1) muda({ portas: 2 }, 'duas portas');
    const janelas = quantas('janelas?|aberturas?', 3);
    if (janelas)
      muda(
        { janelas: Math.min(6, janelas) },
        janelas === 1 ? 'uma janela' : `${Math.min(6, janelas)} janelas`,
      );
    const comodos = quantas('comodos?|quartos?|salas?|puxadinhos?|anexos?', 2);
    if (comodos)
      muda(
        {
          anexos: Math.min(2, /quarto|sala|comodo/.test(normalizar(frase)) && comodos > 1 ? comodos - 1 : 1),
        },
        'mais cômodos',
      );
    const andares = quantas('andares|andar|pisos', 2);
    if (andares > 1 || /\b(segundo andar|sobrado)\b/.test(normalizar(frase)))
      muda({ andares: 2 }, 'dois andares');
    if (/\b(varandas?|alpendres?)\b/.test(t)) muda({ varanda: 1, forma: Forma.Reta }, 'varanda');
    if (/\b(estacas|palafitas?|suspens[ao]s?|no alto|elevad[ao]s?)\b/.test(t))
      muda({ piso: 1 }, 'piso sobre estacas');
    if (/\b(chamines?)\b/.test(t)) muda({ fogo: Fogo.Chamine }, 'chaminé');
    else if (/\b(fogo|fogueira|lareira|fogao)( \w+)? (dentro|no meio)\b|\blareiras?\b|\bfogao\b/.test(t))
      muda({ fogo: Fogo.Chao }, 'fogo dentro');
    if (
      /\b(pedras?|rochas?)( \w+){0,2} (no pe|embaixo|na base)|\b(base|alicerces?|fundacao)( \w+)? pedras?\b|\balicerces?\b/.test(
        t,
      )
    ) {
      muda({ base: 3 }, 'base de pedra');
      t = t.replace(/pedras?|rochas?/, ' ');
    }
  }
  const esteios = quantas('esteios?|estacas|pilares|pilar|colunas?|pecas?|postes?|mouroes', 0);
  if (esteios > 1 && casa) {
    // "4 peças em vez de 2": o número diz a proporção, não a conta final.
    const troca = new RegExp(`\\b(?:em vez de|ao inves de|no lugar de) (?:\\w+ )?${N}`).exec(
      normalizar(frase),
    );
    const vezes = troca ? esteios / Math.max(1, numero(troca[1], 2)) : 0;
    if (vezes > 1) muda({ esteios: Math.round(PADRAO[tipo].esteios * Math.min(2.5, vezes)) }, 'mais esteios');
    else muda({ esteios: Math.max(4, Math.min(30, esteios)) }, `${esteios} esteios`);
  } else if (/\b(refor\w+|resistentes?|firmes?|fortes?|segur[ao]s?)\b/.test(t) && (casa || tipo === 1))
    soma({ esteios: 4 }, 'mais esteios');
  if (casa && !d.partes.includes('piso sobre estacas')) {
    const m = PAREDES.find(([r]) => r.test(t));
    if (m) muda({ parede: m[1] }, m[2]);
  } else if (casa) {
    const m = PAREDES.find(([r, w]) => w !== Parede.Tranca && w !== Parede.Pedra && r.test(t));
    if (m) muda({ parede: m[1] }, m[2]);
  }
  if (tipo === 1) {
    const c = COBRES.find(([r]) => r.test(t));
    if (c)
      muda(
        { cobre: c[1] },
        `cobertura de ${['palha', 'folhas', 'casca', 'peles', 'galhos'][COBRES.indexOf(c)]}`,
      );
  }
  const grande =
    /\b(maior|maiores|grandes?|enormes?|gigantes?|compridas?|larg[ao]s?|espacos[ao]s?|casaroes|casarao)\b/.test(
      t,
    );
  if (grande && (casa || tipo === 1)) soma({ larg: tipo === 11 ? 2.4 : 0.9 }, 'mais espaço');
  if (/\b(pequen[ao]s?|menor|menores)\b/.test(t) && (casa || tipo === 1))
    soma({ larg: -1 }, 'tamanho pequeno');
  if (/\b(alt[ao]s?|mais alt[ao])\b/.test(t.replace(/no alto/g, '')) && tipo !== 4)
    soma({ alto: 0.45 }, 'mais altura');
  if (tipo === 4) {
    const rostos = quantas('rostos?|caras?|faces?|cabecas?', 4);
    if (rostos) muda({ camadas: Math.max(1, Math.min(5, rostos)) }, `${Math.min(5, rostos)} rostos`);
    else if (grande || /\balt[ao]\b/.test(t)) soma({ camadas: 2 }, 'mais altura');
  }
  if (tipo === 3 && (/palicada|muralha|muro/.test(t) || /\b(fechad[ao]|fortes?|refor\w+)\b/.test(t)))
    muda({ alto: 2.1, esteios: 95 }, 'mourões altos e juntos');
  const enfeite = (r: RegExp, e: Enfeite, texto: string) => {
    if (!r.test(t) || tipo === 3 || tipo === 10) return;
    d.enfeites |= e;
    d.partes.push(texto);
  };
  enfeite(
    /\b(pint\w+|colorid[ao]s?|tinta|faixas?|enfeit\w+|bonit[ao]s?|decor\w+)\b/,
    Enfeite.Faixa,
    'pintura',
  );
  enfeite(/\bmaos\b/, Enfeite.Maos, 'mãos pintadas');
  enfeite(/\bchifres?\b/, Enfeite.Chifres, 'chifres na entrada');
  enfeite(/\b(cranios?|caveiras?)\b/, Enfeite.Cranio, 'crânio na entrada');
  enfeite(/\bbancos?\b/, Enfeite.Banco, 'banco de pedra');
  return d;
}
