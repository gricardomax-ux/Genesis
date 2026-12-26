import { beforeAll, describe, expect, it } from 'vitest';
import {
  agir,
  acoesPossiveis,
  corpoVisto,
  crescer,
  dormindoEncarnado,
  encarnar,
  pararDeCrescer,
  renascer,
  soltar,
} from '../src/sim/encarnar';
import { ouvirResposta } from '../src/sim/encarnar-feitos';
import { codigoDaProva, Jeito } from '../src/sim/cultura/experimentos';
import { deposito, falta, receitaDe } from '../src/sim/obras';
import { K, N_CONHECIMENTOS } from '../src/sim/cultura/conhecimentos';
import { M } from '../src/shared/materiais';
import { TipoConstrucao } from '../src/sim/mundo/construcoes';
import { dist } from '../src/sim/mundo/geo';
import { Acao, Fase } from '../src/sim/pessoas/pessoas';
import { C } from '../src/sim/cultura/crencas';
import { fotografar, restaurar } from '../src/sim/salvar';
import { Simulacao } from '../src/sim/simulacao';
import type { ConfigMundo } from '../src/shared/tipos';
import type { Terra } from '../src/terra/dados';
import { carregarTerra } from './carregar-terra';

/** A pessoa não sabe mais nada. */
const esquecer = (p: Simulacao['pessoas'], i: number) =>
  void p.conhece.fill(0, i * N_CONHECIMENTOS, (i + 1) * N_CONHECIMENTOS);

const ilha: ConfigMundo = {
  nome: 'T',
  semente: 'corpo',
  tipoTerreno: 'ilha',
  abundancia: 0.5,
  populacao: 60,
};
const naTerra: ConfigMundo = {
  ...ilha,
  semente: '7',
  tipoTerreno: 'terra',
  populacao: 80,
  lugar: { lat: 5.4, lon: 36.2 },
};
const adulto = (s: Simulacao) =>
  s.pessoas.idade.findIndex((v, i) => s.pessoas.vivo[i] === 1 && v > 20 && v < 40);
const entrar = (s: Simulacao, i = adulto(s)) => {
  expect(encarnar(s, s.pessoas.uid[i])).toBe(true);
  return i;
};
const passar = (s: Simulacao, seg: number) => {
  for (let k = 0; k < seg * 20; k++) s.passo(0.5);
};
const empurrar = (s: Simulacao, x: number, z: number, correr = false) =>
  Object.assign(s.encarnado!, { x, z, correr });

describe.each([
  ['no mapa antigo', ilha],
  ['na Terra', naTerra],
])('encarnar %s', (_, config) => {
  let terra: Terra | undefined;
  beforeAll(async () => {
    terra = config.tipoTerreno === 'terra' ? await carregarTerra() : undefined;
  });
  const novo = () => new Simulacao(config, terra);

  it('a pessoa só anda quando o jogador empurra, e nunca entra na água', () => {
    const s = novo();
    const p = s.pessoas;
    const i = entrar(s);
    const [x, z] = [p.x[i], p.z[i]];
    passar(s, 20);
    expect(dist(p.x[i], p.z[i], x, z)).toBe(0);
    empurrar(s, 0, -1);
    passar(s, 3);
    expect(dist(p.x[i], p.z[i], x, z)).toBeGreaterThan(3);
    const andando = p.energia[i];
    empurrar(s, 1, 0, true);
    for (let k = 0; k < 120; k++) {
      passar(s, 1);
      if (!p.vivo[i]) break;
      expect(s.nav.passavel(p.x[i], p.z[i])).toBe(true);
    }
    expect(p.energia[i]).toBeLessThan(andando - 15);
  });

  it('bebe, colhe, come e dorme com o que está à mão', () => {
    const s = novo();
    const p = s.pessoas;
    const i = entrar(s);
    const ids = () => acoesPossiveis(s).map((a) => a.id);
    // Na beira da água.
    const casa = s.campoAgua;
    let [x, z] = [p.x[i], p.z[i]];
    for (let k = 0; k < 400 && casa.distanciaEm(x, z) > 1; k++) {
      const q = casa.proximoPonto(x, z);
      if (!q) break;
      [x, z] = q;
    }
    [p.x[i], p.z[i]] = [x, z];
    p.agua[i] = 30;
    expect(ids()).toContain('beber');
    agir(s, 'beber');
    passar(s, 8);
    expect(p.agua[i]).toBeGreaterThan(95);
    // Ao lado de uma fruta.
    const f = s.recursos.grade.maisProximo(p.x[i], p.z[i], 600, (k) => s.recursos.frutos[k] >= 5);
    expect(f).toBeGreaterThanOrEqual(0);
    [p.x[i], p.z[i]] = [s.recursos.x[f], s.recursos.z[f] + 1.5];
    p.carregando[i] = 0;
    p.comida[i] = 40;
    expect(ids()).toEqual(expect.arrayContaining(['comer', 'colher']));
    agir(s, 'colher');
    passar(s, 7);
    expect(p.carregando[i]).toBeGreaterThan(20);
    agir(s, 'comer');
    passar(s, 6);
    expect(p.comida[i]).toBeGreaterThan(60);
    // Sem fruta para continuar, para de comer em vez de sair andando sozinho.
    agir(s, 'parar');
    expect(corpoVisto(s)!.fazendo).toBe('');
    // Dormir.
    p.energia[i] = 20;
    expect(ids()).toContain('dormir');
    agir(s, 'dormir');
    passar(s, 10);
    expect(dormindoEncarnado(s)).toBe(true);
    const e = p.energia[i];
    passar(s, 10);
    expect(p.energia[i]).toBeGreaterThan(e);
    empurrar(s, 1, 0);
    passar(s, 0.2);
    expect(dormindoEncarnado(s)).toBe(false);
  });

  it('não atravessa parede, mas entra pela porta', () => {
    const s = novo();
    const p = s.pessoas;
    const i = entrar(s);
    const c = s.construcoes;
    // Longe de tudo, para nada mais estar no caminho.
    let livre: [number, number] | null = null;
    for (let k = 0; k < 4000 && !livre; k++) {
      const [x, z] = [p.x[i] + s.rng.entre(-300, 300), p.z[i] + s.rng.entre(-300, 300)];
      let ok = !s.arvorePerto(x, z, 9);
      c.perto(x, z, 14, () => (ok = false));
      for (let a = 0; a < 12 && ok; a++) ok = s.nav.passavel(x + Math.sin(a) * 7, z + Math.cos(a) * 7);
      if (ok) livre = [x, z];
    }
    const [x, z] = livre!;
    for (const tipo of [TipoConstrucao.Cabana, TipoConstrucao.Casa]) {
      const k = c.criar(tipo, x, z, p.bando[i], 1e6, 0);
      // Pelos fundos.
      [p.x[i], p.z[i]] = [x, z - 6];
      empurrar(s, 0, 1);
      for (let t = 0; t < 40; t++) {
        passar(s, 0.1);
        expect(dist(p.x[i], p.z[i], x, z)).toBeGreaterThan(1.9);
      }
      // Pela porta.
      [p.x[i], p.z[i]] = [x, z + 6];
      empurrar(s, 0, -1);
      // Morro acima ou cansado, anda mais devagar.
      let menor = 9;
      for (let t = 0; t < 90; t++) {
        passar(s, 0.1);
        menor = Math.min(menor, dist(p.x[i], p.z[i], x, z));
      }
      expect(menor).toBeLessThan(0.5);
      c.remover(k);
    }
  });

  it('perto do jogador, ninguém fica dentro do corpo de ninguém', () => {
    const s = novo();
    const p = s.pessoas;
    const i = entrar(s);
    const outros = [...p.uid.keys()].filter((j) => p.vivo[j] && j !== i && p.idade[j] > 10).slice(0, 4);
    for (const j of outros) {
      [p.x[j], p.z[j]] = [p.x[i], p.z[i]];
      p.fase[j] = Fase.Fazendo;
      p.acao[j] = Acao.Descansar;
      p.alvoRecurso[j] = -1;
      p.timer[j] = 60;
    }
    passar(s, 6);
    const juntos = [i, ...outros];
    for (const a of juntos)
      for (const b of juntos) if (a < b) expect(dist(p.x[a], p.z[a], p.x[b], p.z[b])).toBeGreaterThan(0.45);
  });

  it('volta à própria vida achando que foi possuída', () => {
    const s = novo();
    const p = s.pessoas;
    const i = entrar(s);
    p.definirCrenca(i, C.Deus, -0.5);
    passar(s, 60);
    const uid = p.uid[i];
    soltar(s);
    expect(s.encarnado).toBeNull();
    expect(p.crenca(i, C.Deus)).toBeGreaterThan(0.5);
    expect(p.memorias[i].some((m) => m.tipo === 'deus')).toBe(true);
    expect(s.detalhes(uid)!.pensamento).toContain('deus');
    passar(s, 5);
    expect(p.fase[i] === Fase.Livre && p.acao[i] === Acao.Explorar).toBe(false);
  });
});

it('sem cuidado, morre; e a tela fica sabendo quem são os filhos', () => {
  const s = new Simulacao(ilha);
  const p = s.pessoas;
  const i = p.filhos.findIndex((f, k) => p.vivo[k] && f.some((u) => p.indiceDoUid(u) >= 0));
  expect(i).toBeGreaterThanOrEqual(0);
  const nome = p.nomes[i];
  entrar(s, i);
  p.agua[i] = p.comida[i] = 0;
  p.saude[i] = 1;
  passar(s, 30);
  expect(s.encarnado).toBeNull();
  expect(s.morteNoCorpo).toMatchObject({ nome, causa: 'de sede' });
  expect(s.morteNoCorpo!.filhos.length).toBeGreaterThan(0);
  expect(encarnar(s, s.morteNoCorpo!.filhos[0].uid)).toBe(true);
});

it('um mundo salvo no meio guarda em quem o jogador estava', () => {
  const s = new Simulacao(ilha);
  const i = entrar(s);
  passar(s, 40);
  const r = restaurar(ilha, fotografar(s));
  expect(r.encarnado?.uid).toBe(s.pessoas.uid[i]);
  soltar(r);
  expect(r.pessoas.memorias[i].some((m) => m.tipo === 'deus')).toBe(true);
});

it('dá para entrar no corpo de uma criança e de um velho', () => {
  const s = new Simulacao(ilha);
  const p = s.pessoas;
  for (const ok of [(v: number) => v > 3 && v < 8, (v: number) => v > 50]) {
    const i = p.idade.findIndex((v, k) => p.vivo[k] === 1 && ok(v));
    if (i < 0) continue;
    entrar(s, i);
    const x = p.x[i];
    empurrar(s, 1, 0);
    passar(s, 2);
    expect(p.x[i]).not.toBe(x);
  }
});

describe('viver no corpo', () => {
  const novo = () => new Simulacao(ilha);
  /** Põe um adulto do mesmo povo, acordado e livre, ao lado da pessoa. */
  const vizinho = (s: Simulacao, i: number) => {
    const p = s.pessoas;
    const j = p.idade.findIndex(
      (v, k) => p.vivo[k] === 1 && k !== i && v > 20 && v < 40 && p.parceiro[k] !== p.uid[i],
    );
    [p.x[j], p.z[j]] = [p.x[i] + 1, p.z[i]];
    p.fase[j] = Fase.Livre;
    p.agua[j] = p.comida[j] = p.energia[j] = 90;
    s.passo(0.5);
    s.encarnado!.alvo = p.uid[j];
    return j;
  };
  const avisos = (s: Simulacao, seg: number) => {
    const l: string[] = [];
    for (let k = 0; k < seg; k++) {
      passar(s, 1);
      const a = corpoVisto(s)?.aviso;
      if (a) l.push(a);
    }
    return l;
  };

  it('caça um bicho por perto e fica com a carne', () => {
    const s = novo();
    const p = s.pessoas;
    const i = entrar(s);
    p.ferramenta[i] = 2;
    let pegou = false;
    for (let t = 0; t < 12 && !pegou; t++) {
      const a = s.animais.maisProximo(p.x[i], p.z[i], 1e4, (k) => s.animais.tipo[k] === 0);
      if (a < 0) break;
      const lugar = [2, -2, 4, -4].find((d) => s.nav.passavel(s.animais.x[a] + d, s.animais.z[a]));
      if (lugar === undefined) continue;
      [p.x[i], p.z[i], p.saude[i], p.carregando[i]] = [s.animais.x[a] + lugar, s.animais.z[a], 100, 0];
      expect(acoesPossiveis(s).map((q) => q.id)).toContain('cacar');
      agir(s, 'cacar');
      pegou = avisos(s, 65).some((q) => q.startsWith('Você abateu'));
      if (pegou) expect(p.carregando[i]).toBeGreaterThan(10);
    }
    expect(pegou).toBe(true);
  });

  it('só faz fogo e obra se souber, e tentando acaba aprendendo', () => {
    const s = novo();
    const p = s.pessoas;
    const i = entrar(s);
    // Um lugar aberto, longe do acampamento.
    const g = s.grupos[p.bando[i]];
    achar: for (let d = 60; d < 200; d += 10)
      for (let a = 0; a < 6; a += 0.5) {
        const [x, z] = [g.x + Math.sin(a) * d, g.z + Math.cos(a) * d];
        if (!s.planoEm(x, z, 9) || !s.nav.passavel(x, z) || s.arvorePerto(x, z, 2)) continue;
        [p.x[i], p.z[i]] = [x, z];
        break achar;
      }
    const vida = () => {
      p.agua[i] = p.comida[i] = p.energia[i] = p.calor[i] = p.saude[i] = 90;
    };
    const ids = () => acoesPossiveis(s).map((a) => a.id);
    esquecer(p, i);
    expect(ids()).not.toContain('lenha');
    expect(ids().filter((x) => x.startsWith('construir'))).toEqual([]);
    let n = 0;
    while (!p.sabe(i, K.Abrigo) && n++ < 80) {
      vida();
      agir(s, 'inventar:2');
      passar(s, 11);
    }
    expect(p.sabe(i, K.Abrigo)).toBe(true);
    expect(n).toBeGreaterThan(2);
    // Sem ninguém para ajudar, tudo depende de quem está no corpo.
    for (const q of s.membros[p.bando[i]]) if (q !== i) p.idade[q] = 4;
    const antes = s.construcoes.contar(TipoConstrucao.Abrigo, p.x[i], p.z[i], 12);
    agir(s, `construir:${TipoConstrucao.Abrigo}`);
    expect(avisos(s, 8).join()).toMatch(/Falta trazer \d+ galhos/);
    // Marcar o lugar não ergue nada: falta trazer e trabalhar.
    expect(s.construcoes.contar(TipoConstrucao.Abrigo, p.x[i], p.z[i], 12)).toBe(antes);
    expect(ids()).not.toContain('obra');
    const obra = s.construcoes.maisProxima(TipoConstrucao.Obra, p.x[i], p.z[i], 12);
    for (const [m, n] of [
      [M.Galho, falta(s, obra, 0)],
      [M.Fibra, 2],
      [M.Folha, 30],
    ]) {
      vida();
      [p.carga[i], p.cargaQtd[i]] = [m + 1, Math.min(n, 30)];
      agir(s, 'entregar');
      passar(s, 3);
      // O que sobra volta na mão.
      if (m === M.Folha) p.carga[i] = p.cargaQtd[i] = 0;
      expect(p.carga[i]).toBe(0);
    }
    // Conforme o desenho do abrigo, pode faltar mais alguma coisa (estacas de osso, por exemplo).
    receitaDe(s, obra).forEach((e, q) => {
      while (falta(s, obra, q) > 0) {
        vida();
        [p.carga[i], p.cargaQtd[i]] = [e.opcoes[0][0] + 1, falta(s, obra, q)];
        agir(s, 'entregar');
        passar(s, 3);
      }
    });
    vida();
    agir(s, 'obra');
    expect(avisos(s, 110).join()).toMatch(/ergueram um abrigo/);
    expect(s.construcoes.tipo[obra]).toBe(TipoConstrucao.Abrigo);
    expect(s.construcoes.contar(TipoConstrucao.Abrigo, p.x[i], p.z[i], 12)).toBe(antes + 1);
    p.aprender(i, K.Fogo);
    // Vira para onde houver chão livre.
    for (let k = 0; k < 8; k++) {
      p.rumo[i] += Math.PI / 4;
      const [x, z] = [p.x[i] + Math.sin(p.rumo[i]) * 2.3, p.z[i] + Math.cos(p.rumo[i]) * 2.3];
      if (s.nav.passavel(x, z) && s.cabe(TipoConstrucao.Fogueira, x, z)) break;
    }
    agir(s, 'lenha');
    expect(avisos(s, 12).join()).toMatch(/fogo pegou/);
    expect(s.fogoAcesoPerto(p.x[i], p.z[i], 6)).toBeGreaterThanOrEqual(0);
  });

  it('testa um material do monte, vê o que acontece e gasta o que se perde', () => {
    const s = novo();
    const p = s.pessoas;
    const i = entrar(s);
    const c = s.construcoes;
    const dep = deposito(s, p.bando[i], true);
    [p.x[i], p.z[i]] = [c.x[dep] + 2, c.z[dep]];
    c.mexer(dep, M.Barro, 3);
    c.mexer(dep, M.Palha, 3);
    const ids = () => acoesPossiveis(s).map((a) => a.id);
    expect(ids()).toContain(`testar:${M.Barro}`);
    agir(s, `testar:${M.Barro}`);
    const mistura = `inventar:p:${codigoDaProva({ jeito: Jeito.Misturar, a: M.Barro, b: M.Palha })}`;
    expect(ids()).toContain(mistura);
    // Só aparece o que leva barro.
    expect(ids().some((x) => x === `testar:${M.Palha}`)).toBe(false);
    agir(s, mistura);
    expect(avisos(s, 12).join()).toMatch(/barro com palha seca sem rachar/);
    expect(c.quantos(dep, M.Barro)).toBe(2);
    expect(c.quantos(dep, M.Palha)).toBe(2);
    expect(acoesPossiveis(s).find((a) => a.id === mistura)?.texto).toMatch(/já viram/);
  });

  it('dá comida, conversa, ensina e briga com quem está perto', () => {
    const s = novo();
    const p = s.pessoas;
    const i = entrar(s);
    const j = vizinho(s, i);
    p.carregando[i] = 30;
    p.comida[j] = 40;
    agir(s, 'p:dar');
    expect(avisos(s, 6).join()).toMatch(/aceitou a comida/);
    expect(p.comida[j]).toBeGreaterThan(60);
    agir(s, 'p:conversar');
    expect(avisos(s, 20).join()).toMatch(/conversa/);
    p.aprender(i, K.Cesto);
    esquecer(p, j);
    // Só o cesto falta: é ele que se oferece.
    for (let n = 0; n < 12 && !p.sabe(j, K.Cesto); n++) {
      esquecer(p, i);
      p.aprender(i, K.Cesto);
      s.encarnado!.alvo = p.uid[j];
      agir(s, `p:ensinar:${K.Cesto}`);
      passar(s, 15);
    }
    expect(p.sabe(j, K.Cesto)).toBe(true);
    s.encarnado!.alvo = p.uid[j];
    const saude = p.saude[j];
    agir(s, 'p:brigar');
    // A outra pessoa pode fugir correndo: aqui ela está encurralada.
    for (let t = 0; t < 12; t++) {
      [p.x[j], p.z[j]] = [p.x[i] + 1, p.z[i]];
      passar(s, 1);
    }
    expect(p.saude[j]).toBeLessThan(saude);
  });

  it('namoro e filho só entre adultos sem parentesco', () => {
    const s = novo();
    const p = s.pessoas;
    const i = entrar(s);
    const j = vizinho(s, i);
    const ids = () => corpoVisto(s)!.perto!.acoes.map((a) => a.id);
    p.mae[i] = p.pai[i] = p.mae[j] = p.pai[j] = 0;
    p.filhos[i] = [];
    p.filhos[j] = [];
    p.parceiro[i] = 0;
    expect(ids()).toContain('p:namorar');
    p.idade[j] = 17;
    expect(ids()).not.toContain('p:namorar');
    p.idade[j] = 25;
    p.mae[i] = p.mae[j] = 999999;
    expect(ids()).not.toContain('p:namorar');
  });

  it('a conversa livre segura a pessoa e a resposta muda o que ela sente e faz', () => {
    const s = novo();
    const p = s.pessoas;
    const i = entrar(s);
    const j = vizinho(s, i);
    agir(s, 'p:falar');
    passar(s, 40);
    const u = p.uid[j];
    expect(corpoVisto(s)!.conversa).toBe(u);
    expect(dist(p.x[i], p.z[i], p.x[j], p.z[j])).toBeLessThan(4);
    const antes = p.afeto(j, p.uid[i]);
    p.carregando[j] = 20;
    p.carregando[i] = 0;
    esquecer(p, i);
    esquecer(p, j);
    const r = { fala: 'Tome.', reacao: 'adorou', atitude: 'dar_comida', lembranca: 'Falou bonito.' } as const;
    // Quem não sabe fazer cesto não consegue ensinar, por mais que explique.
    ouvirResposta(s, u, { ...r, conhecimento: K.Cesto });
    expect(p.afeto(j, p.uid[i])).toBeGreaterThan(antes + 0.05);
    expect(p.carregando[i]).toBeGreaterThan(15);
    expect(p.sabe(j, K.Cesto)).toBe(false);
    expect(p.memorias[j].some((m) => m.texto === 'Falou bonito.')).toBe(true);
    p.aprender(i, K.Cesto);
    ouvirResposta(s, u, { ...r, atitude: 'ir_embora', conhecimento: K.Cesto });
    expect(p.sabe(j, K.Cesto)).toBe(true);
    passar(s, 1);
    expect(corpoVisto(s)!.conversa).toBe(0);
    // Andar também encerra a conversa.
    s.encarnado!.alvo = u;
    agir(s, 'p:falar');
    empurrar(s, 1, 0);
    passar(s, 0.2);
    expect(corpoVisto(s)!.conversa).toBe(0);
  });

  it('nasce como bebê, cresce sozinho e volta a obedecer', () => {
    const s = novo();
    const p = s.pessoas;
    const m = p.idade.findIndex((v, k) => p.vivo[k] === 1 && p.sexo[k] === 0 && v > 20 && v < 30);
    p.gravidez[m] = 5;
    const vivos = p.vivos;
    const u = renascer(s, p.uid[m]);
    expect(u).toBeGreaterThan(0);
    expect(p.vivos).toBeGreaterThanOrEqual(vivos);
    const b = p.indiceDoUid(u);
    expect(p.mae[b]).toBe(p.uid[m]);
    expect(acoesPossiveis(s).map((a) => a.id)).toEqual(['crescer']);
    const anos = crescer(s);
    expect(anos).toBeCloseTo(4, 1);
    for (let k = 0; k < anos * 24000 && p.vivo[b] && s.encarnado; k++) {
      p.saude[b] = p.comida[b] = p.agua[b] = 90;
      s.passo(10);
    }
    expect(p.idade[b]).toBeGreaterThan(4);
    pararDeCrescer(s);
    // Se estava dormindo, primeiro acorda e levanta.
    passar(s, 3);
    const [x, z] = [p.x[b], p.z[b]];
    passar(s, 5);
    expect(dist(p.x[b], p.z[b], x, z)).toBe(0);
    expect(acoesPossiveis(s).some((a) => a.texto === 'Crescer até os 8 anos')).toBe(true);
    // Sem grávidas, não há de quem nascer.
    soltar(s);
    p.gravidez.fill(0);
    expect(renascer(s)).toBe(0);
    expect(s.encarnado).toBeNull();
  });
});
