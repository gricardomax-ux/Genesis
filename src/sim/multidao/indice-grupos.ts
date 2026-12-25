import { LARGURA } from '../../terra/dados';
import { dist, leste } from '../mundo/geo';
import type { Grupo } from '../social/grupos';

const CELULA = 500;
const COLUNAS = LARGURA / CELULA;

/** Acha os povos perto de um lugar sem olhar um por um. Refeito quando algum nasce, acaba ou se muda. */
export class IndiceGrupos {
  readonly #celulas = new Map<number, Grupo[]>();
  #versao = -1;

  perto(s: { grupos: readonly Grupo[]; versaoGrupos: number }, x: number, z: number, raio: number): Grupo[] {
    if (this.#versao !== s.versaoGrupos) {
      this.#versao = s.versaoGrupos;
      this.#celulas.clear();
      for (const g of s.grupos) {
        if (!g.ativo) continue;
        const k = chave(Math.floor(g.x / CELULA), Math.floor(g.z / CELULA));
        const l = this.#celulas.get(k);
        if (l) l.push(g);
        else this.#celulas.set(k, [g]);
      }
    }
    const achados: Grupo[] = [];
    const rx = Math.min(LARGURA / 2 - CELULA, raio * leste(z) * 1.02);
    for (let cz = Math.floor((z - raio) / CELULA); cz <= Math.floor((z + raio) / CELULA); cz++)
      for (let cx = Math.floor((x - rx) / CELULA); cx <= Math.floor((x + rx) / CELULA); cx++) {
        const l = this.#celulas.get(chave(cx, cz));
        if (l) for (const g of l) if (dist(g.x, g.z, x, z) < raio) achados.push(g);
      }
    return achados.sort((a, b) => a.id - b.id);
  }
}

const chave = (cx: number, cz: number) => (cz + COLUNAS) * COLUNAS + (((cx % COLUNAS) + COLUNAS) % COLUNAS);
