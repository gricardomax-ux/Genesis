/**
 * Pessoas marcadas com estrela pelo jogador. Ficam salvas no aparelho por mundo (semente),
 * e só elas geram notificações.
 */
export class Marcados {
  private mapa = new Map<number, string>();
  private chave = '';

  constructor(private readonly aoMudar: (uids: number[]) => void) {}

  /** Carrega os marcados salvos para este mundo. */
  carregar(semente: string): void {
    this.chave = `genesis-marcados-${semente}`;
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
