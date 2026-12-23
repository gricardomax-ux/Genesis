const chaveMarcados = (idMundo: string) => `genesis-marcados-${idMundo}`;

/** Marcados de um mundo salvo (para exportar). */
export function lerMarcados(idMundo: string): [number, string][] {
  try {
    return JSON.parse(localStorage.getItem(chaveMarcados(idMundo)) ?? '[]') as [number, string][];
  } catch {
    return [];
  }
}

/** Grava (ou apaga, se vazio) os marcados de um mundo importado ou removido. */
export function gravarMarcados(idMundo: string, lista: [number, string][]): void {
  try {
    if (lista.length) localStorage.setItem(chaveMarcados(idMundo), JSON.stringify(lista));
    else localStorage.removeItem(chaveMarcados(idMundo));
  } catch {
    // Sem espaço ou modo privado.
  }
}

/**
 * Pessoas marcadas com estrela pelo jogador. Ficam salvas no aparelho por mundo,
 * e só elas geram notificações.
 */
export class Marcados {
  private mapa = new Map<number, string>();
  private chave = '';

  constructor(private readonly aoMudar: (uids: number[]) => void) {}

  /** Carrega os marcados salvos para este mundo. */
  carregar(idMundo: string): void {
    this.chave = chaveMarcados(idMundo);
    this.mapa.clear();
    try {
      const salvo = JSON.parse(localStorage.getItem(this.chave) ?? '[]') as [number, string][];
      for (const [uid, nome] of salvo) this.mapa.set(uid, nome);
    } catch {
      // Dados corrompidos: começa do zero.
    }
    this.aoMudar(this.uids());
  }

  tem(uid: number): boolean {
    return this.mapa.has(uid);
  }

  /** Marca ou desmarca; devolve se ficou marcado. */
  alternar(uid: number, nome: string): boolean {
    if (this.mapa.has(uid)) this.mapa.delete(uid);
    else this.mapa.set(uid, nome);
    this.salvar();
    return this.mapa.has(uid);
  }

  uids(): number[] {
    return [...this.mapa.keys()];
  }

  lista(): [number, string][] {
    return [...this.mapa.entries()];
  }

  private salvar(): void {
    try {
      localStorage.setItem(this.chave, JSON.stringify(this.lista()));
    } catch {
      // Sem espaço ou modo privado: funciona só nesta sessão.
    }
    this.aoMudar(this.uids());
  }
}
