import { describe, expect, it } from 'vitest';
import { interpretar } from '../src/ia/julgamento';
import { lerObra } from '../src/ideias/obra';
import { M } from '../src/shared/materiais';
import {
  descrever,
  efeitosDe,
  Enfeite,
  Fogo,
  Forma,
  naParedeDo,
  PADRAO,
  Parede,
  pecasDe,
  type Plano,
  portaDo,
  raioDoPlano,
  receitaDoPlano,
  Telhado,
  vagaDo,
} from '../src/shared/plano';
import type { ConfigMundo } from '../src/shared/tipos';
import { K } from '../src/sim/cultura/conhecimentos';
import { envelhecer, reformaDoPovo } from '../src/sim/desgaste';
import { darOrdens } from '../src/sim/ia/ordens';
import { casaDaCama } from '../src/sim/ia/acoes/sobrevivencia';
import { TipoConstrucao } from '../src/sim/mundo/construcoes';
import {
  abrirObra,
  concluir,
  entregar,
  erguerPronta,
  falta,
  receitaDe,
  reabrir,
  trabalhar,
} from '../src/sim/obras';
import { N_TRACOS, T } from '../src/sim/pessoas/tracos';
import { ajeitar, guardarModelo, ousadia, planejar, reforcar } from '../src/sim/planejar';
import { fotografar, restaurar } from '../src/sim/salvar';
import { Simulacao } from '../src/sim/simulacao';
import { verConstrucao } from '../src/sim/ver-construcao';
import { carregarTerra } from './carregar-terra';

const config: ConfigMundo = {
  nome: 'T',
  semente: '7',
  tipoTerreno: 'terra',
  abundancia: 0.5,
  populacao: 80,
  lugar: { lat: 5.4, lon: 36.2 },
};
const novo = () => new Simulacao(config, carregarTerra());
const Cabana = TipoConstrucao.Cabana;
const Casa = TipoConstrucao.Casa;
const Abrigo = TipoConstrucao.Abrigo;
const Celeiro = TipoConstrucao.Celeiro;
const Totem = TipoConstrucao.Totem;
const Obra = TipoConstrucao.Obra;
const adultos = (s: Simulacao) =>
  [...s.pessoas.idade.keys()].filter(
    (i) => s.pessoas.vivo[i] && s.pessoas.idade[i] > 20 && s.pessoas.idade[i] < 50,
  );
const igual = (p: Plano) => JSON.stringify({ ...p, semente: 0, origem: 0 });
const por = (s: Simulacao, i: number, t: number, v: number) => void (s.pessoas.tracos[i * N_TRACOS + t] = v);
/** Uma frase aceita, sem mais nada além do texto. */
const resolver = (texto: string) =>
  interpretar(
    {
      pensamento: 'Vou fazer isso.',
      veredito: 'aceitou',
      crenca: 'Podemos construir melhor',
      forca: 'media',
      crencas: [],
      acoes: [],
      tracos: [],
      conhecimentos: [],
      alvo_nome: '',
      alvo_sentimento: 'nenhum',
    },
    texto,
    (n) => ({ alvoUid: Number(n) }),
  ).ideia;
/** Traz tudo o que falta e trabalha até a obra acabar (ou cair). */
function terminar(s: Simulacao, k: number, vezes = 400): string {
  for (let v = 0; v < vezes; v++) {
    const r = receitaDe(s, k);
    for (let e = 0; e < r.length; e++) if (falta(s, k, e) > 0) entregar(s, k, r[e].opcoes[0][0], 99);
    const q = trabalhar(s, k, 40);
    if (q === 'pronta') return q;
  }
  return 'parada';
}

describe('plano', () => {
  it('cada peça entra na sua parte da obra e nada fica fora do lugar', () => {
    const planos: [number, Plano][] = [1, 2, 4, 11, 12].map((t) => [t, PADRAO[t]]);
    planos.push(
      [
        Casa,
        {
          ...PADRAO[Casa],
          andares: 2,
          base: 3,
          anexos: 2,
          varanda: 1,
          janelas: 6,
          portas: 2,
          fogo: Fogo.Chamine,
          enfeites: 63,
        },
      ],
      [Casa, { ...PADRAO[Casa], telhado: Telhado.Quatro }],
      [Casa, { ...PADRAO[Casa], telhado: Telhado.Reto, parede: Parede.Pedra }],
      [Casa, { ...PADRAO[Casa], telhado: Telhado.Uma, parede: Parede.Tronco }],
      [Cabana, { ...PADRAO[Cabana], piso: 1, janelas: 3, anexos: 1 }],
    );
    for (const [tipo, p] of planos)
      for (const longe of [false, true]) {
        const l = pecasDe(p, tipo, longe);
        const n = receitaDoPlano(p, tipo).length;
        expect(l.length).toBeGreaterThan(longe ? 0 : 15);
        if (longe) expect(l.length).toBeLessThan(75);
        for (const q of l) {
          for (const v of [q.x, q.y, q.z, q.larg, q.alto, q.fundo, q.giro, q.de, q.fim])
            expect(v).not.toBeNaN();
          expect(q.fim).toBeLessThanOrEqual(n + 1e-9);
          expect(q.fim).toBeGreaterThan(q.de);
          // Mede do chão que a obra reservou.
          if (!q.ate) expect(Math.hypot(q.x, q.z)).toBeLessThan(raioDoPlano(p) + 1.6);
        }
      }
  });

  it('mais peças mudam o que a construção é: firmeza, gente e calor', () => {
    const c = PADRAO[Casa];
    const f = (m: Partial<Plano>) => efeitosDe({ ...c, ...m }, Casa);
    const base = f({});
    expect(base.vagas).toBe(8);
    expect(base.firmeza).toBeGreaterThan(0.8);
    expect(f({ anexos: 1 }).vagas).toBe(11);
    expect(f({ esteios: 5 }).firmeza).toBeLessThan(base.firmeza - 0.1);
    expect(f({ andares: 2 }).firmeza).toBeLessThan(0.62);
    expect(f({ andares: 2, esteios: 16, base: 3, parede: Parede.Pedra }).firmeza).toBeGreaterThan(0.62);
    expect(f({ janelas: 5, portas: 2 }).calor).toBeLessThan(base.calor);
    expect(f({ fogo: Fogo.Chao }).calor).toBeGreaterThan(base.calor);
    expect(efeitosDe(PADRAO[Abrigo], Abrigo).vagas).toBe(4);
    expect(efeitosDe(PADRAO[Cabana], Cabana).vagas).toBe(6);
    expect(efeitosDe(PADRAO[Celeiro], Celeiro).vagas).toBe(0);
  });

  it('dá para entrar pela porta e deitar do lado de dentro', () => {
    for (const p of [PADRAO[Casa], PADRAO[Cabana], { ...PADRAO[Casa], portaX: 1.5, larg: 9 }]) {
      const [x, z] = portaDo(p);
      for (let f = z; f > 0; f -= 0.1) expect(naParedeDo(p, x, f)).toBe(false);
      expect(
        naParedeDo(p, x + 1.2, p.forma === Forma.Reta ? p.fundo / 2 : Math.sqrt((p.larg / 2) ** 2 - 1.44)),
      ).toBe(true);
      const n = efeitosDe(p, Casa).vagas;
      const lugares = Array.from({ length: n }, (_, v) => vagaDo(p, Casa, v));
      for (const [a, b] of lugares) expect(naParedeDo(p, a * 0.8, b * 0.8)).toBe(false);
      expect(new Set(lugares.map((l) => l.map((v) => v.toFixed(2)).join())).size).toBe(n);
    }
  });

  it('se cair, a pessoa entende o que faltou e reforça até ficar de pé', () => {
    let p = ajeitar({ ...PADRAO[Casa], andares: 2, base: 0, esteios: 8 }, Casa);
    let n = 0;
    while (efeitosDe(p, Casa).firmeza < 0.62 && n++ < 10) p = reforcar({ ...p, quedas: n }, Casa).plano;
    expect(n).toBeLessThan(8);
    expect(p.esteios).toBeGreaterThan(8);
  });
});

describe('imaginar', () => {
  it('ninguém copia igual, e só os criativos fazem o que nunca viram', () => {
    const s = novo();
    const p = s.pessoas;
    const l = adultos(s);
    const [i, dono] = l;
    const g = s.grupos[p.bando[i]];
    const modelo = ajeitar({ ...PADRAO[Casa], semente: 5 }, Casa);
    g.modelos = { [Casa]: { plano: modelo, uid: p.uid[dono], valor: 1 } };
    const fazer = (criatividade: number, tradicao: number) => {
      por(s, i, T.Criatividade, criatividade);
      por(s, i, T.Abertura, criatividade);
      por(s, i, T.Tradicao, tradicao);
      por(s, i, T.Conformismo, tradicao);
      return Array.from({ length: 60 }, () => planejar(s, i, Casa));
    };
    const copiam = fazer(0.1, 0.9);
    expect(ousadia(s, i)).toBe(0);
    expect(copiam.filter((q) => q.novidade).length).toBe(0);
    expect(copiam.every((q) => q.toques.length > 0)).toBe(true);
    expect(copiam.every((q) => igual(q) !== igual(modelo))).toBe(true);
    expect(copiam.some((q) => q.origem === p.uid[dono])).toBe(true);
    expect(new Set(copiam.map(igual)).size).toBeGreaterThan(10);
    const inventam = fazer(0.95, 0.1);
    expect(inventam.filter((q) => q.novidade).length).toBeGreaterThan(20);
    expect(new Set(inventam.map((q) => q.novidade)).size).toBeGreaterThan(4);
  });

  it('o que alguém inventa passa a ser copiado pelos outros', () => {
    const s = novo();
    const [a, b] = adultos(s);
    const p = s.pessoas;
    const g = s.grupos[p.bando[b]];
    const k = erguerPronta(s, Cabana, g.x + 8, g.z + 8, g.id, p.uid[a]);
    expect(k).toBeGreaterThanOrEqual(0);
    s.construcoes.definirPlano(k, { ...PADRAO[Cabana], janelas: 2, novidade: 'janela', enfeites: 63 });
    p.status[a] = 95;
    guardarModelo(s, k);
    for (const t of [T.Criatividade, T.Abertura, T.Curiosidade, T.Desconfianca]) por(s, b, t, 0.05);
    const l = Array.from({ length: 30 }, () => planejar(s, b, Cabana));
    expect(l.filter((q) => q.janelas > 0 && q.origem === p.uid[a]).length).toBeGreaterThan(15);
    expect(l.every((q) => !q.novidade)).toBe(true);
  });
});

describe('na obra', () => {
  it('casa sem esteio cai, e a mesma obra recomeça mais firme', () => {
    const s = novo();
    const p = s.pessoas;
    const i = adultos(s)[0];
    const g = s.grupos[p.bando[i]];
    const k = abrirObra(s, Casa, g.x + 6, g.z + 6, g.id, 0, p.uid[i], 60);
    const fraco = { ...PADRAO[Casa], andares: 2, base: 0, esteios: 4 };
    s.construcoes.definirPlano(k, fraco);
    s.construcoes.itens.set(k, [...new Array<number>(2 + receitaDe(s, k).length * 2).fill(0), s.tempo]);
    expect(terminar(s, k)).toBe('pronta');
    const fim = s.construcoes.planoDe(k)!;
    expect(fim.quedas).toBeGreaterThan(0);
    expect(efeitosDe(fim, Casa).firmeza).toBeGreaterThan(efeitosDe(fraco, Casa).firmeza + 0.2);
    expect(verConstrucao(s, k)!.linhas.join()).toMatch(/Caiu .* antes de ficar de pé/);
  });

  it('o telhado gasta, o povo conserta e o que já existe é aproveitado', () => {
    const s = novo();
    const g = s.grupos.find((q) => q.ativo)!;
    const c = s.construcoes;
    const k = erguerPronta(s, Cabana, g.x + 8, g.z + 8, g.id);
    for (let d = 0; d < 200 && c.dano[k] < 0.9; d++) envelhecer(s);
    expect(c.dano[k]).toBeGreaterThan(0.85);
    expect(reformaDoPovo(s, g.id)).toBe(k);
    reabrir(s, k);
    expect(c.tipo[k]).toBe(Obra);
    const n = receitaDe(s, k).length;
    for (let e = 0; e < n - 1; e++) expect(falta(s, k, e)).toBe(0);
    expect(falta(s, k, n - 1)).toBeGreaterThan(0);
    expect(terminar(s, k)).toBe('pronta');
    expect(c.dano[k]).toBe(0);
  });

  it('sem ninguém por perto, um dia a casa cai', () => {
    const s = novo();
    const g = s.grupos.find((q) => q.ativo)!;
    const k = erguerPronta(s, Cabana, g.x + 8, g.z + 8, g.id);
    for (let d = 0; d < 500 && s.construcoes.ativo[k]; d++) envelhecer(s);
    expect(s.construcoes.ativo[k]).toBe(0);
    expect(s.construcoes.planos.has(k)).toBe(false);
  });
});

describe('inspirar um jeito de construir', () => {
  it('entende as peças pedidas', () => {
    const d = lerObra('Faça uma casa de pedra com quatro paredes, duas portas e três janelas')!;
    expect(d.tipo).toBe(Casa);
    expect(d.muda).toMatchObject({ forma: Forma.Reta, parede: Parede.Pedra, portas: 2, janelas: 3 });
    expect(lerObra('construam uma cabana redonda com telhado de folhas sobre estacas')!.muda).toMatchObject({
      forma: Forma.Redonda,
      cobre: M.Folha,
      piso: 1,
    });
    expect(lerObra('usem 4 esteios em vez de 2 na casa')!.muda.esteios).toBe(20);
    expect(lerObra('faça uma casa de dois andares com varanda e chaminé')!.muda).toMatchObject({
      andares: 2,
      varanda: 1,
      fogo: Fogo.Chamine,
    });
    expect(lerObra('ergam um totem com cinco rostos')!.muda.camadas).toBe(5);
    expect(lerObra('faça um abrigo de peles com chifres na entrada')).toMatchObject({
      tipo: Abrigo,
      muda: { cobre: M.Pele },
      enfeites: Enfeite.Chifres,
    });
    expect(lerObra('façam uma casa maior')!.soma.larg).toBeGreaterThan(1);
    // Isto não é pedido de construir.
    expect(lerObra('volte para casa')).toBeNull();
    expect(lerObra('não faça casas')).toBeNull();
    expect(lerObra('procure pedras')).toBeNull();
  });

  it('quem sabe faz do jeito pedido, com o toque dele', () => {
    const s = novo();
    const p = s.pessoas;
    const i = adultos(s)[0];
    p.aprender(i, K.Casa);
    darOrdens(s, resolver('faça uma casa de pedra com duas portas e três janelas'), [i]);
    const o = s.ordens.get(p.uid[i])!;
    expect(o.obra).toBe(Casa);
    const plano = planejar(s, i, Casa, o.jeito);
    expect(plano).toMatchObject({ parede: Parede.Pedra, portas: 2, janelas: 3 });
    expect(plano.toques.length).toBeGreaterThan(0);
    expect(descrever(plano, Casa).join()).toMatch(/paredes de pedra.*duas portas.*três janelas/);
  });

  it('a ordem de construir só se cumpre quando a obra fica de pé', () => {
    const s = novo();
    const p = s.pessoas;
    const i = p.idade.findIndex((q, j) => q > 20 && !!p.vivo[j]);
    for (const k of [K.Abrigo, K.Cabana, K.Casa]) p.aprender(i, k);
    darOrdens(s, resolver('faça uma casa com duas portas'), [i]);
    const g = s.grupos[p.bando[i]];
    const k = abrirObra(s, Casa, g.x + 9, g.z, g.id, 0, p.uid[i], 60, s.ordens.get(p.uid[i])!.jeito);
    expect(k).toBeGreaterThanOrEqual(0);
    expect(s.ordens.get(p.uid[i])!.fez).toBe(false);
    concluir(s, k);
    expect(s.ordens.get(p.uid[i])!.fez).toBe(true);
  });

  it('quem não sabe fazer casa vai, antes, tentar descobrir como', () => {
    const s = novo();
    const p = s.pessoas;
    const i = adultos(s).find((q) => !p.sabe(q, K.Casa))!;
    darOrdens(s, resolver('faça uma casa de pedra'), [i]);
    expect(s.ordens.get(p.uid[i])?.obra).toBeUndefined();
    expect(s.ordens.get(p.uid[i])).toMatchObject({ tipo: 'tentar', depois: { jeito: { tipo: Casa } } });
  });
});

it('um mundo de antes das peças abre com as casas e as camas no lugar', () => {
  const s = novo();
  const g = s.grupos.find((q) => q.ativo)!;
  const c = s.construcoes;
  const k = erguerPronta(s, Casa, g.x + 8, g.z + 8, g.id);
  const totem = erguerPronta(s, Totem, g.x - 9, g.z - 9, g.id);
  const obra = abrirObra(s, Celeiro, g.x + 12, g.z - 12, g.id, 0, 0, 60);
  const i = s.membros[g.id][0];
  const f = structuredClone(fotografar(s)) as { construcoes: Record<string, unknown>; cama: Int32Array };
  delete f.construcoes.planos;
  delete f.construcoes.dano;
  (f.construcoes.itens as Map<number, number[]>).set(obra, [1, 3, 5, 0, 0, 0, 2, 0, 0, 0, 7]);
  f.cama[i] = k * 8 + 3;
  const r = restaurar(config, f as never, carregarTerra());
  expect(casaDaCama(r.cama[i])).toBe(k);
  expect(r.cama[i] % 32).toBe(3);
  for (const q of [k, totem]) expect(r.construcoes.planos.has(q)).toBe(true);
  expect(r.construcoes.itens.get(obra)!.length).toBe(3 + receitaDe(r, obra).length * 2);
  expect(r.construcoes.tipo[k]).toBe(c.tipo[k]);
  for (let n = 0; n < 200; n++) r.passo(10);
});
