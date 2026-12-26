/** O que aparece no cartão quando o jogador toca numa construção. */
import type { ConstrucaoVista } from '../shared/protocolo';
import { chamar, descrever, efeitosDe, ehMoradia } from '../shared/plano';
import { lugarDe } from '../shared/lugares';
import { Acao, Fase } from './pessoas/pessoas';
import { casaDaCama } from './ia/acoes/sobrevivencia';
import { TipoConstrucao } from './mundo/construcoes';
import { aObra, pontoDaObra } from './obras';
import type { Simulacao } from './simulacao';

const maiuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const juntarFrases = (l: string[]) =>
  l.length > 1 ? `${l.slice(0, -1).join(', ')} e ${l[l.length - 1]}` : (l[0] ?? '');

export function verConstrucao(s: Simulacao, k: number): ConstrucaoVista | null {
  const c = s.construcoes;
  const plano = c.ativo[k] ? c.planoDe(k) : undefined;
  if (!plano) return null;
  const p = s.pessoas;
  const tipo = c.oQueE(k);
  const emObra = c.tipo[k] === TipoConstrucao.Obra;
  const e = efeitosDe(plano, tipo);
  const quem = (uid: number) => {
    const i = uid ? p.indiceDoUid(uid) : -1;
    return i >= 0 ? { uid, nome: p.nomes[i] } : undefined;
  };
  const linhas: string[] = [];
  if (emObra) {
    const ponto = pontoDaObra(s, k);
    if (ponto) linhas.push(`${ponto}.`);
  }
  const autor = quem(c.uid[k]);
  const origem = quem(plano.origem);
  if (plano.toques.length) {
    const fez = juntarFrases(plano.toques);
    linhas.push(
      origem
        ? `Copiou ${/^a /.test(aObra(tipo)) ? 'a' : 'o'} de ${origem.nome}, mas ${fez}.`
        : `${maiuscula(fez)}.`,
    );
  }
  if (plano.quedas)
    linhas.push(
      plano.quedas === 1
        ? 'Caiu uma vez antes de ficar de pé.'
        : `Caiu ${plano.quedas} vezes antes de ficar de pé.`,
    );
  const lugar = lugarDe(tipo);
  if (lugar && !emObra) {
    linhas.push(lugar.sobre);
    let n = 0;
    for (let i = 0; i < p.usados; i++)
      if (p.vivo[i] && p.acao[i] === Acao.Trabalhar && p.fase[i] === Fase.Fazendo && p.alvoRecurso[i] === k)
        n++;
    if (n) linhas.push(n === 1 ? 'Há uma pessoa trabalhando aqui.' : `Há ${n} pessoas trabalhando aqui.`);
  }
  if (!emObra && ehMoradia(tipo)) {
    let dentro = 0;
    for (let i = 0; i < p.usados; i++)
      if (p.vivo[i] && s.cama[i] >= 0 && casaDaCama(s.cama[i]) === k) dentro++;
    linhas.push(`Dormem até ${e.vagas}${dentro ? `. Agora há ${dentro} lá dentro` : ''}.`);
  }
  if (!emObra && e.calor > 0 && tipo !== TipoConstrucao.Totem && tipo !== TipoConstrucao.Cerca) {
    const d = c.dano[k];
    linhas.push(
      d > 1.4
        ? 'O telhado está caindo aos pedaços.'
        : d > 0.85
          ? 'O telhado está gasto e já entra chuva.'
          : e.firmeza < 0.62
            ? 'Balança quando venta forte.'
            : e.firmeza > 0.9
              ? 'Muito firme.'
              : 'Firme.',
    );
  }
  return {
    lugar: k,
    nome: maiuscula(chamar(plano, tipo)),
    emObra,
    autor: autor ?? null,
    pecas: descrever(plano, tipo),
    linhas,
  };
}
