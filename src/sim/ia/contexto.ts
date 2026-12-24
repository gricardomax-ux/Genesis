import type { Simulacao } from '../simulacao';
import { Acao, Fase, N_ACOES } from '../pessoas/pessoas';
import { C } from '../cultura/crencas';

/** Raio da percepção de cada pessoa, em metros. */
export const RAIO_PERCEPCAO = 32;

/**
 * O que a pessoa percebe à sua volta no momento de decidir.
 * Calculado uma vez por decisão, numa passada pelos vizinhos, e usado por todas as ações.
 */
export class Contexto {
  viz = new Int32Array(48);
  n = 0;
  /** Quantos vizinhos estão fazendo cada ação (influência social). */
  acoes = new Uint8Array(N_ACOES);
  mesmoGrupo = 0;
  amigo = -1; // vizinho com maior afeto
  afetoAmigo = 0;
  inimigo = -1; // vizinho com menor afeto
  afetoInimigo = 0;
  estranho = -1; // vizinho de outro grupo que eu não conheço
  famintoQuerido = -1; // família ou amigo com fome
  comComida = -1; // vizinho carregando comida (não-família), alvo de roubo
  atacanteDeQuerido = -1; // alguém atacando um familiar ou amigo
  afetoVitima = 0;
  ameaca = -1; // alguém me atacando ou que me dá muito medo
  parceiroPerto = -1;
  pretendente = -1; // alguém do sexo oposto, adulto, disponível
  aprendiz = -1; // vizinho que não sabe algo que eu sei
  conhecimentoParaEnsinar = -1;
  mestre = -1; // vizinho que sabe algo que eu não sei
  conhecimentoParaAprender = -1;
  liderPerto = -1;

  calcular(s: Simulacao, i: number): void {
    const p = s.pessoas;
    this.n = s.gradePessoas.consultar(p.x[i], p.z[i], RAIO_PERCEPCAO, this.viz);
    this.acoes.fill(0);
    this.mesmoGrupo = 0;
    this.amigo = this.inimigo = this.estranho = this.famintoQuerido = this.comComida = -1;
    this.atacanteDeQuerido = this.ameaca = this.parceiroPerto = this.pretendente = -1;
    this.aprendiz = this.mestre = this.liderPerto = -1;
    this.conhecimentoParaEnsinar = this.conhecimentoParaAprender = -1;
    this.afetoAmigo = 0;
    this.afetoInimigo = 0;
    this.afetoVitima = 0;
    const meuGrupo = p.bando[i];
    const lider = s.grupos[meuGrupo]?.lider ?? 0;
    const adulto = p.idade[i] >= 16;
    const estranhosPerigosos = p.crenca(i, C.EstranhosPerigosos);
    let piorFome = 101;
    let maisComida = 15;
    let medoMax = 0.5;
    const meus = p.conheceBits[i];
    for (let k = 0; k < this.n; k++) {
      const j = this.viz[k];
      if (j === i) continue;
      const uj = p.uid[j];
      if (p.fase[j] !== Fase.Livre) this.acoes[p.acao[j]]++;
      if (p.bando[j] === meuGrupo) this.mesmoGrupo++;
      if (uj === lider) this.liderPerto = j;
      const r = p.relacao(i, uj);
      const afeto = r >= 0 ? p.relAfeto[r] : 0;
      const familia = p.ehFamilia(i, uj);
      if (r >= 0 && afeto > this.afetoAmigo) {
        this.afetoAmigo = afeto;
        this.amigo = j;
      }
      // Hostilidade: afeto negativo, ou estranho para quem acha estranhos perigosos.
      let hostil = afeto;
      if (r < 0 && p.bando[j] !== meuGrupo) {
        if (this.estranho < 0) this.estranho = j;
        hostil = -estranhosPerigosos * 0.6;
      }
      if (hostil < this.afetoInimigo) {
        this.afetoInimigo = hostil;
        this.inimigo = j;
      }
      if ((familia || afeto > 0.35) && p.comida[j] < 40 && p.comida[j] < piorFome) {
        piorFome = p.comida[j];
        this.famintoQuerido = j;
      }
      if (!familia && p.carregando[j] > maisComida) {
        maisComida = p.carregando[j];
        this.comComida = j;
      }
      // Alguém atacando: olha para quem ele mira.
      const aj = p.acao[j];
      if ((aj === Acao.Brigar || aj === Acao.Matar || aj === Acao.Atacar) && p.fase[j] !== Fase.Livre) {
        const alvo = p.alvoPessoa[j];
        if (alvo === i) this.ameaca = j;
        else if (alvo >= 0) {
          const ua = p.uid[alvo];
          const af = p.ehFamilia(i, ua) ? 0.8 : p.afeto(i, ua);
          if (af > 0.3 && af > this.afetoVitima) {
            this.afetoVitima = af;
            this.atacanteDeQuerido = j;
          }
        }
      }
      if (r >= 0 && p.relMedo[r] > medoMax && this.ameaca < 0) {
        medoMax = p.relMedo[r];
        this.ameaca = j;
      }
      // Namorar quem está com um deus no corpo, não: quem escolhe ali é o jogador.
      const possuido = s.encarnado?.uid === uj;
      if (uj === p.parceiro[i] && !possuido) this.parceiroPerto = j;
      if (
        adulto &&
        !possuido &&
        this.pretendente < 0 &&
        p.sexo[j] !== p.sexo[i] &&
        p.idade[j] >= 16 &&
        p.idade[j] < 50 &&
        afeto > -0.1 &&
        uj !== p.mae[i] &&
        uj !== p.pai[i] &&
        !p.filhos[i].includes(uj)
      ) {
        this.pretendente = j;
      }
      // Ensinar e aprender: compara o que cada um sabe (bits).
      if (this.aprendiz < 0 && (familia || afeto > 0.1)) {
        const ensinavel = meus & ~p.conheceBits[j];
        if (ensinavel) {
          this.aprendiz = j;
          this.conhecimentoParaEnsinar = 31 - Math.clz32(ensinavel & -ensinavel);
        }
      }
      if (this.mestre < 0) {
        const novo = p.conheceBits[j] & ~meus;
        if (novo) {
          this.mestre = j;
          this.conhecimentoParaAprender = 31 - Math.clz32(novo & -novo);
        }
      }
    }
  }
}
