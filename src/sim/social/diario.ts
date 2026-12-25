/** Diário do mundo: acontecimentos importantes em linguagem natural. */
export type TipoEvento =
  | 'nascimento'
  | 'morte'
  | 'violencia'
  | 'roubo'
  | 'lider'
  | 'grupo'
  | 'alianca'
  | 'casal'
  | 'descoberta'
  | 'ideia'
  | 'deus'
  | 'aldeia'
  | 'povo'
  | 'troca'
  | 'guerra'
  | 'costume'
  | 'outro';

export interface Evento {
  /** Tempo do mundo (segundos de jogo). */
  tempo: number;
  tipo: TipoEvento;
  texto: string;
  /** Pessoas envolvidas (uids). */
  uids: number[];
}

const MAX_EVENTOS = 3000;

export class Diario {
  readonly eventos: Evento[] = [];
  /** Contadores desde o início do mundo. */
  readonly contagem: Record<TipoEvento, number> = {
    nascimento: 0,
    morte: 0,
    violencia: 0,
    roubo: 0,
    lider: 0,
    grupo: 0,
    alianca: 0,
    casal: 0,
    descoberta: 0,
    ideia: 0,
    deus: 0,
    aldeia: 0,
    povo: 0,
    troca: 0,
    guerra: 0,
    costume: 0,
    outro: 0,
  };
  /** Índice do primeiro evento ainda não enviado para a tela. */
  enviados = 0;

  registrar(tempo: number, tipo: TipoEvento, texto: string, uids: number[] = []): void {
    this.eventos.push({ tempo, tipo, texto, uids });
    this.contagem[tipo]++;
    if (this.eventos.length > MAX_EVENTOS) {
      this.eventos.shift();
      this.enviados = Math.max(0, this.enviados - 1);
    }
  }

  /** Eventos novos desde o último envio. */
  novos(): Evento[] {
    const n = this.eventos.slice(this.enviados);
    this.enviados = this.eventos.length;
    return n;
  }
}
