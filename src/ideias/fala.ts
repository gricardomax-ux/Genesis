/**
 * Como transformar as partes das ideias em português natural:
 * - a fala de Deus, no imperativo para "vocês": "Tenham muito medo do fogo", "Amem a Deus acima de tudo";
 * - a crença que fica na cabeça de quem aceita: "Devemos ter medo do fogo";
 * - o pensamento curto de quem ouve: "Ter medo do fogo? Mas o fogo me aquece... não."
 * A intensidade muda de palavra e de lugar conforme o tipo de ação (sentimento, costume, evitar).
 */

/** Imperativos irregulares (forma "vocês"). */
const IRREGULARES: Record<string, string> = {
  ter: 'tenham',
  fazer: 'façam',
  dar: 'deem',
  ser: 'sejam',
  ver: 'vejam',
  pôr: 'ponham',
  trazer: 'tragam',
  dizer: 'digam',
  ouvir: 'ouçam',
  pedir: 'peçam',
  perder: 'percam',
  ir: 'vão',
  vir: 'venham',
  saber: 'saibam',
  sair: 'saiam',
  cair: 'caiam',
  crer: 'creiam',
  ler: 'leiam',
  rir: 'riam',
  servir: 'sirvam',
  sentir: 'sintam',
  mentir: 'mintam',
  seguir: 'sigam',
  perseguir: 'persigam',
  conseguir: 'consigam',
  dormir: 'durmam',
  cobrir: 'cubram',
  descobrir: 'descubram',
  vestir: 'vistam',
  repetir: 'repitam',
  preferir: 'prefiram',
  competir: 'compitam',
  odiar: 'odeiem',
  incendiar: 'incendeiem',
  querer: 'queiram',
  poder: 'possam',
  medir: 'meçam',
  valer: 'valham',
  moer: 'moam',
  erguer: 'ergam',
};

/** Imperativo "vocês" de um verbo no infinitivo (só a palavra do verbo). */
export function conjugar(inf: string): string {
  const v = inf.toLowerCase();
  if (IRREGULARES[v]) return IRREGULARES[v];
  if (v.endsWith('guir')) return v.slice(0, -4) + 'gam';
  if (v.endsWith('uir')) return v.slice(0, -2) + 'am'; // construir → construam
  if (v.endsWith('ear')) return v.slice(0, -2) + 'iem'; // passear → passeiem
  if (v.endsWith('car')) return v.slice(0, -3) + 'quem';
  if (v.endsWith('çar')) return v.slice(0, -3) + 'cem';
  if (v.endsWith('gar')) return v.slice(0, -3) + 'guem';
  if (v.endsWith('ar')) return v.slice(0, -2) + 'em';
  if (v.endsWith('cer')) return v.slice(0, -3) + 'çam';
  if (v.endsWith('ger') || v.endsWith('gir')) return v.slice(0, -3) + 'jam';
  if (v.endsWith('er') || v.endsWith('ir')) return v.slice(0, -2) + 'am';
  return v;
}

/** É uma palavra no infinitivo (verbo)? */
export function ehInfinitivo(p: string): boolean {
  const v = p.toLowerCase().replace(/-se$/, '');
  if (NAO_VERBOS.has(v)) return false;
  return v === 'pôr' || v === 'ir' || /^[a-zçãéêíóôõú]+(ar|er|ir)$/.test(v);
}
const NAO_VERBOS = new Set(['lugar', 'mar', 'colher', 'mulher', 'prazer', 'jantar', 'altar', 'par', 'ar']);

/** Conjuga a primeira palavra-verbo de uma expressão ("ter medo de" → "tenham medo de"). */
export function imperativo(expr: string): string {
  if (expr === 'ser leal a') return 'sejam leais a';
  const w = expr.split(' ');
  const k = w[0] === 'se' || w[0] === 'nunca' || w[0] === 'não' || w[0] === 'só' ? 1 : 0;
  const v = w[k];
  w[k] = v.endsWith('-se') ? conjugar(v.slice(0, -3)) + '-se' : conjugar(v);
  return w.join(' ');
}

/** Expressão no infinitivo dita como dever: "ter medo do fogo" → "Devemos ter medo do fogo". */
export function comoCrenca(expr: string): string {
  const w = expr.split(' ');
  const neg = w[0] === 'nunca' || w[0] === 'não' ? w.shift() : '';
  let resto = w.join(' ');
  resto = resto
    .replace(/^se /, 'nos ')
    .replace(/^(\S+)-se\b/, 'nos $1')
    .replace(/^ser leal\b/, 'ser leais');
  const base = neg ? `${neg} devemos ${resto}` : `devemos ${resto}`;
  return base.charAt(0).toUpperCase() + base.slice(1);
}

/** Tipo de ação, para escolher as palavras de intensidade. */
export type ClasseVerbo = 'sentimento' | 'costume' | 'evitar' | 'nunca';

const SENTIMENTOS = new Set(
  (
    'temer|ter medo de|adorar|amar|odiar|detestar|desejar|respeitar|desprezar|invejar|admirar|ter nojo de|ter pena de|' +
    'sentir saudade de|confiar em|desconfiar de|duvidar de|acreditar em|pensar em|ter vergonha de|ter orgulho de|' +
    'ter curiosidade por|se fascinar por|se encantar com|se irritar com|sentir paz perto de|ter esperança em|' +
    'sentir gratidão por|sentir culpa por|estranhar|cultuar|venerar|honrar|cobiçar|ser leal a|sonhar com'
  ).split('|'),
);
const EVITAR = new Set(
  'evitar|fugir de|se esconder de|viver longe de|abandonar|renunciar a|ignorar|esquecer'.split('|'),
);

export function classeDoVerbo(texto: string): ClasseVerbo {
  if (texto.startsWith('nunca ')) return 'nunca';
  if (SENTIMENTOS.has(texto)) return 'sentimento';
  if (EVITAR.has(texto)) return 'evitar';
  return 'costume';
}

/** Palavras de intensidade por classe (0 = levemente ... 6 = acima de tudo). "^" = vai antes do alvo. */
const INTENSIDADE: Record<ClasseVerbo, string[]> = {
  sentimento: [
    '^um pouquinho',
    '^um pouco',
    '^bastante',
    '^muito',
    '^profundamente',
    'do fundo da alma',
    'acima de tudo',
  ],
  costume: [
    'de vez em quando',
    'às vezes',
    'com frequência',
    'sempre que puderem',
    'todo dia',
    'o tempo todo',
    'antes de qualquer outra coisa',
  ],
  evitar: [
    'se puderem',
    'quando der',
    'sempre que puderem',
    'sempre',
    'sem exceção',
    'a qualquer custo',
    'acima de tudo',
  ],
  nunca: ['', '', '', '', 'de jeito nenhum', 'por nada neste mundo', 'por nada neste mundo'],
};

/** Substantivos femininos das expressões "ter/sentir X" (para "muita saudade"). */
const FEMININOS = new Set([
  'saudade',
  'pena',
  'vergonha',
  'curiosidade',
  'esperança',
  'gratidão',
  'culpa',
  'paz',
]);

/**
 * Fala de Deus para verbo + alvo (já contraídos pelo chamador via `juntar`).
 * `verbo` é o texto no infinitivo e `alvo` o texto do alvo; `juntar` faz "de" + "o" = "do".
 */
export function falaVerbo(
  verbo: string,
  alvo: string,
  int: number,
  juntar: (v: string, a: string) => string,
): string {
  const classe = classeDoVerbo(verbo);
  const palavra = INTENSIDADE[classe][int] ?? '';
  const antes = palavra.startsWith('^');
  const pal = palavra.replace('^', '');
  const w = imperativo(verbo).split(' ');
  let frase: string;
  if (antes && (w[0] === 'tenham' || w[0] === 'sintam') && w.length >= 3) {
    // "tenham medo de" → "tenham muito medo de" / "tenham um pouco de medo de".
    const subst = w[1];
    const fem = FEMININOS.has(subst);
    const p = int <= 1 ? `${pal} de` : int === 2 ? 'bastante' : fem ? 'muita' : 'muito';
    const extra = int === 4 ? ' de verdade' : '';
    frase = juntar([w[0], p, ...w.slice(1)].join(' '), alvo) + extra;
  } else if (antes) {
    // Advérbio logo depois do verbo conjugado: "temam muito o fogo", "se encantem muito com o sol".
    const k = w[0] === 'se' ? 2 : 1;
    frase = juntar([...w.slice(0, k), pal, ...w.slice(k)].join(' '), alvo);
  } else {
    frase = juntar(w.join(' '), alvo) + (pal ? ` ${pal}` : '');
  }
  return frase.charAt(0).toUpperCase() + frase.slice(1);
}

/** Frases especiais das ideias prontas que não saem certas pela regra. */
const FALAS_ESPECIAIS: Record<string, string> = {
  'Ser corajoso acima de tudo': 'Sejam corajosos acima de tudo',
  'Ser curioso com tudo': 'Sejam curiosos com tudo',
  'Pensar primeiro em si mesmo': 'Pensem primeiro em vocês mesmos',
  'Cantar enquanto se trabalha': 'Cantem enquanto trabalham',
  'Ensinar às crianças tudo o que se sabe': 'Ensinem às crianças tudo o que vocês sabem',
  'Só comer o que se planta': 'Só comam o que vocês plantarem',
  'Ter paciência com tudo': 'Tenham paciência com tudo',
  'Ser generoso com todos': 'Sejam generosos com todos',
  'Pular o fogo para se purificar': 'Pulem o fogo para se purificar',
};

/** É uma afirmação ("O sol é o pai de todos") e não uma ordem? */
export function ehAfirmacao(texto: string): boolean {
  const w = texto.split(' ');
  const k = ['nunca', 'não', 'só'].includes(w[0].toLowerCase()) ? 1 : 0;
  if (!ehInfinitivo(w[k])) return true;
  // Infinitivo como sujeito: "Mentir é proibido", "Andar para trás traz sorte".
  return /\s(é|são|dá|traz|tem)\s/.test(` ${texto} `);
}

/** Fala de Deus para uma ideia pronta escrita no infinitivo (cada ordem da frase é conjugada). */
export function falaInfinitivo(texto: string): string {
  if (FALAS_ESPECIAIS[texto]) return FALAS_ESPECIAIS[texto];
  if (ehAfirmacao(texto)) return texto;
  // Conjuga o começo de cada pedaço (separado por ":" ou ",") e o verbo depois de "e" que fecha uma lista de ordens.
  const pedacos = texto.split(/([:,]\s*)/);
  const out = pedacos.map((pd, n) => {
    if (n % 2 === 1) return pd;
    const w = pd.split(' ');
    const k = ['nunca', 'não', 'só', 'Nunca', 'Não', 'Só'].includes(w[0]) ? 1 : 0;
    if (!w[k] || !ehInfinitivo(w[k])) return pd;
    const maiusc = w[k].charAt(0) === w[k].charAt(0).toUpperCase();
    w[k] = conjugar(w[k].replace(/-se$/, '')) + (w[k].endsWith('-se') ? '-se' : '');
    if (maiusc) w[k] = w[k].charAt(0).toUpperCase() + w[k].slice(1);
    // "cobrir e regar" → "cubram e reguem"
    for (let j = k + 1; j < w.length - 1; j++)
      if (w[j] === 'e' && ehInfinitivo(w[j + 1])) w[j + 1] = conjugar(w[j + 1]);
    return w.join(' ');
  });
  return out.join('');
}

/** Crenças especiais das ideias prontas. */
const CRENCAS_ESPECIAIS: Record<string, string> = {
  'Ser corajoso acima de tudo': 'Devemos ser corajosos acima de tudo',
  'Ser curioso com tudo': 'Devemos ser curiosos com tudo',
  'Ser generoso com todos': 'Devemos ser generosos com todos',
  'Pensar primeiro em si mesmo': 'Devemos pensar primeiro em nós mesmos',
  'Cantar enquanto se trabalha': 'Devemos cantar enquanto trabalhamos',
  'Ensinar às crianças tudo o que se sabe': 'Devemos ensinar às crianças tudo o que sabemos',
  'Só comer o que se planta': 'Devemos comer só o que plantamos',
  'Pular o fogo para se purificar': 'Devemos pular o fogo para nos purificar',
};

/** Crença de uma ideia pronta: afirmações ficam como estão; ordens viram "Devemos ...". */
export function crencaDePronta(texto: string): string {
  if (CRENCAS_ESPECIAIS[texto]) return CRENCAS_ESPECIAIS[texto];
  if (ehAfirmacao(texto)) return texto;
  const t = texto.charAt(0).toLowerCase() + texto.slice(1);
  if (t.startsWith('só ')) return `Devemos ${t}`;
  return comoCrenca(t.split(':')[0]);
}
