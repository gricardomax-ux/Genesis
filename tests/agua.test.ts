import { describe, expect, it } from 'vitest';
import { gerarTerreno } from '../src/sim/mundo/terreno';
import { Simulacao } from '../src/sim/simulacao';
import { usarPoder } from '../src/sim/deus';
import { fotografar, restaurar } from '../src/sim/salvar';
import { TipoConstrucao } from '../src/sim/mundo/construcoes';
import { acimaDaAgua, molhado } from '../src/shared/terreno-util';
import type { ConfigMundo, TipoTerreno } from '../src/shared/tipos';

const config = (tipoTerreno: TipoTerreno, semente: string): ConfigMundo => ({
  nome: 'T',
  semente,
  tipoTerreno,
  abundancia: 0.5,
  populacao: 200,
});

/** O que cai onde cair: gente, bicho, árvore; e o que se pinta na caverna. */
const NATURAIS = [
  TipoConstrucao.Corpo,
  TipoConstrucao.Pintura,
  TipoConstrucao.ArvoreCaida,
  TipoConstrucao.Carcaca,
];

/** Construções (fora corpos e pinturas) com alguma parte da base na água. */
function naAgua(s: Simulacao): string[] {
  const c = s.construcoes;
  const ruins: string[] = [];
  for (let k = 0; k < c.usados; k++) {
    if (!c.ativo[k] || NATURAIS.includes(c.tipo[k])) continue;
    const r = c.raioDe(k);
    for (let a = 0; a < 24; a++) {
      const x = c.x[k] + Math.sin((a / 24) * Math.PI * 2) * r;
      const z = c.z[k] + Math.cos((a / 24) * Math.PI * 2) * r;
      if (acimaDaAgua(s.terreno, x, z) < 0.05) {
        ruins.push(`tipo ${c.tipo[k]} em ${c.x[k].toFixed(0)},${c.z[k].toFixed(0)}`);
        break;
      }
    }
  }
  return ruins;
}

const rodar = (s: Simulacao, dias: number) => {
  for (let k = 0; k < dias * 600; k++) s.passo(10);
};

describe('água e terra', () => {
  for (const tipo of ['ilha', 'vale', 'litoral'] as TipoTerreno[]) {
    it(`${tipo}: rios e lagos nunca ficam acima do chão ao lado`, () => {
      for (let s = 0; s < 25; s++) {
        const t = gerarTerreno(config(tipo, 'agua' + s));
        let pior = 0;
        for (let j = 1; j < t.n - 1; j++)
          for (let i = 1; i < t.n - 1; i++) {
            const k = j * t.n + i;
            if (!molhado(t, k)) continue;
            for (const d of [1, -1, t.n, -t.n]) {
              const nivel = molhado(t, k + d) ? t.aguaDoce[k + d] : Math.max(0, t.alturas[k + d]);
              pior = Math.max(pior, t.aguaDoce[k] - nivel);
            }
          }
        // Só a descida natural do próprio rio, de um ponto (6 m) para o outro.
        expect(pior, `semente agua${s}`).toBeLessThan(1.6);
      }
    }, 30000);

    it(`${tipo}: nenhuma construção invade a água`, () => {
      const s = new Simulacao(config(tipo, 'a'));
      rodar(s, 25);
      expect(s.construcoes.usados).toBeGreaterThan(30);
      expect(naAgua(s)).toEqual([]);
    }, 60000);
  }

  it('o raio não cria fogueira; numa árvore, ela pega fogo', () => {
    const s = new Simulacao(config('ilha', 'raio-fogo'));
    const antes = s.construcoes.contar(TipoConstrucao.Fogueira, 0, 0, 2000);
    const [x, z] = s.cenario.arvores;
    usarPoder(s, 'raio', x, z);
    usarPoder(s, 'raio', s.pessoas.x[0], s.pessoas.z[0]);
    expect(s.construcoes.contar(TipoConstrucao.Fogueira, 0, 0, 2000)).toBe(antes);
    expect(s.fogoNaturalPerto(x, z, 5)).toBe(true);
  });

  it('mundo salvo antes da correção abre com tudo em terra seca', () => {
    const s = new Simulacao(config('ilha', 'antigo'));
    rodar(s, 6);
    const f = fotografar(s);
    delete f.versaoTerreno;
    const c = f.construcoes as { x: Float32Array; z: Float32Array };
    // Simula o terreno antigo: joga metade das construções no lago ou no mar.
    for (let k = 0; k < s.construcoes.usados; k += 2) c.x[k] = c.z[k] = 700;
    const b = restaurar(config('ilha', 'antigo'), f);
    expect(naAgua(b)).toEqual([]);
    rodar(b, 3);
    expect(naAgua(b)).toEqual([]);
    expect(b.pessoas.vivos).toBeGreaterThan(150);
  }, 60000);
});
