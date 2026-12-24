import { Acao } from '../sim/pessoas/pessoas';
import type { OrdemPedida } from '../shared/ordens';

/** Os que se fazem contra ou para alguém: a ordem diz quem. */
export const CONTRA: number[] = [Acao.Matar, Acao.Brigar, Acao.Ameacar, Acao.Expulsar];
/** Não viram ordem: ou o corpo já cuida disso, ou é coisa de cada um. */
export const NUNCA: number[] = [
  Acao.Cortejar,
  Acao.Acasalar,
  Acao.AbandonarFilho,
  Acao.SeguirLider,
  Acao.Descansar,
  Acao.Dormir,
  Acao.Comer,
  Acao.Beber,
];

/** Ações que são, na verdade, ir viver em outro lugar; e as que não podem ser mandadas. */
export function acertarOrdem(o: OrdemPedida): OrdemPedida | undefined {
  if (o.tipo === 'ir') return o.alvoUid === undefined && o.alvoGrupo === undefined ? undefined : o;
  if (o.tipo === 'mudar')
    return o.direcao === 'alvo' && o.alvoUid === undefined && o.alvoGrupo === undefined
      ? { ...o, direcao: 'qualquer' }
      : o;
  if (NUNCA.includes(o.acao)) return undefined;
  if (o.acao === Acao.Migrar) return { ...o, tipo: 'mudar', comPovo: true };
  if (o.acao === Acao.FormarGrupo) return { ...o, tipo: 'mudar', comPovo: true, separar: true };
  if (o.acao === Acao.SairGrupo) return { ...o, tipo: 'mudar', comPovo: false };
  if (CONTRA.includes(o.acao) && o.alvoUid === undefined) return undefined;
  return o;
}
