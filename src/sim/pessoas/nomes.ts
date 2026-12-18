import type { Rng } from '../../shared/rng';

/**
 * Gerador de nomes "pré-históricos" inventados, feitos de sílabas.
 * Nomes femininos tendem a terminar em vogais abertas (a, i, e); masculinos em o, u ou consoante.
 * Guarda os nomes já usados para não repetir.
 */
const INICIOS = [
  'k',
  't',
  'r',
  'm',
  'n',
  'b',
  'g',
  'd',
  's',
  'v',
  'z',
  'h',
  'l',
  'p',
  'y',
  'ch',
  'nh',
  'tr',
  'kr',
  'gr',
  'dr',
];
const VOGAIS = ['a', 'a', 'e', 'i', 'o', 'u', 'u', 'ai', 'ao', 'ei'];
const FINAIS_FEM = ['a', 'i', 'e', 'ia', 'na', 'ra', 'li', 'ka', 'mi'];
const FINAIS_MASC = ['o', 'u', 'k', 'r', 'n', 'ko', 'ru', 'tor', 'mak', 'gu'];

export class GeradorNomes {
  private usados = new Set<string>();

  constructor(private readonly rng: Rng) {}

  private silaba(): string {
    return this.rng.escolher(INICIOS) + this.rng.escolher(VOGAIS);
  }

  private tentar(feminino: boolean): string {
    const nSilabas = this.rng.chance(0.55) ? 1 : this.rng.chance(0.8) ? 2 : 0;
    let nome = '';
    // Às vezes começa com vogal (Uvo, Ama).
    if (this.rng.chance(0.18)) nome += this.rng.escolher(['a', 'u', 'o', 'i', 'e']);
    for (let s = 0; s < nSilabas; s++) nome += this.silaba();
    nome += this.rng.chance(0.5) ? this.rng.escolher(INICIOS).slice(0, 1) : '';
    nome += this.rng.escolher(feminino ? FINAIS_FEM : FINAIS_MASC);
    // Evita sequências estranhas de 3 consoantes ou vogais repetidas demais.
    nome = nome.replace(/([^aeiou])\1/g, '$1').replace(/([aeiou])\1\1/g, '$1$1');
    return nome.charAt(0).toUpperCase() + nome.slice(1);
  }

  /** Gera um nome novo, sem repetir (depois de muitas tentativas, acrescenta um sufixo). */
  gerar(feminino: boolean): string {
    for (let t = 0; t < 30; t++) {
      const nome = this.tentar(feminino);
      if (nome.length >= 3 && nome.length <= 9 && !this.usados.has(nome)) {
        this.usados.add(nome);
        return nome;
      }
    }
    let k = 2;
    const base = this.tentar(feminino);
    while (this.usados.has(`${base} ${k}`)) k++;
    const nome = `${base} ${k}`;
    this.usados.add(nome);
    return nome;
  }

  /** Marca nomes como usados (ao carregar um save). */
  reservar(nomes: Iterable<string>): void {
    for (const n of nomes) this.usados.add(n);
  }
}
