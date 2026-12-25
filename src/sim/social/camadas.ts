import type { Simulacao } from '../simulacao';
import { MAX_CRENCAS } from '../pessoas/pessoas';
import { nomeCom } from './grupos';
import { somarCrentes } from '../multidao/contas';
import type { ItemLegenda, ModoCamada } from '../../shared/protocolo';
import { CORES_SERIE, DIVERGENTE, empacotar } from '../../shared/cores';

const SEM_GRUPO = 0x8a8a8a;
const OUTRA = 0xc8b89a;
const NENHUMA = 0x4a423b;
/** Força a partir da qual a crença conta como "dominante". */
const FORTE = 0.3;

const NIVEIS_HUMOR = ['Muito infeliz', 'Infeliz', 'Neutro', 'Feliz', 'Muito feliz'];
const NIVEIS_FORCA = ['Rejeita com força', 'Rejeita', 'Indiferente', 'Acredita', 'Acredita com força'];

/** Faixa de -1..1 em 5 degraus da escala divergente. */
function degrau(v: number): number {
  return v < -0.6 ? 0 : v < -0.2 ? 1 : v <= 0.2 ? 2 : v <= 0.6 ? 3 : 4;
}

/**
 * Cor de cada pessoa na camada escolhida, alinhada com o quadro (índice = espaço da pessoa).
 * Cores empacotadas como RGB + 1 (0 = sem cor). A legenda diz o que cada cor quer dizer.
 */
export function coresDaCamada(
  s: Simulacao,
  modo: ModoCamada,
  crenca = -1,
): { cores: Uint32Array; legenda: ItemLegenda[] } {
  const p = s.pessoas;
  const cores = new Uint32Array(p.usados);
  const legenda: ItemLegenda[] = [];
  if (modo === 'nenhuma') return { cores, legenda };

  if (modo === 'grupo') {
    const corGrupo = new Map<number, number>();
    for (const g of s.grupos) {
      if (!g.ativo) continue;
      const [r, gg, b] = g.cor;
      corGrupo.set(g.id, Math.round(r * 255) * 65536 + Math.round(gg * 255) * 256 + Math.round(b * 255));
    }
    for (let i = 0; i < p.usados; i++) {
      if (!p.vivo[i]) continue;
      cores[i] = (corGrupo.get(p.bando[i]) ?? SEM_GRUPO) + 1;
    }
    const grandes = s.grupos
      .filter((g) => g.ativo && s.tamanho(g.id) > 0)
      .sort((a, b) => s.tamanho(b.id) - s.tamanho(a.id))
      .slice(0, 8);
    for (const g of grandes)
      legenda.push({ cor: corGrupo.get(g.id)!, texto: `${nomeCom(g, 'O')} (${s.tamanho(g.id)})` });
    legenda.push({ cor: SEM_GRUPO, texto: 'Sem grupo' });
    return { cores, legenda };
  }

  if (modo === 'humor') {
    const pal = DIVERGENTE.map(empacotar);
    for (let i = 0; i < p.usados; i++) {
      if (!p.vivo[i]) continue;
      cores[i] = pal[degrau(p.felicidade[i] * 2 - 1)] + 1;
    }
    NIVEIS_HUMOR.forEach((t, k) => legenda.push({ cor: pal[k], texto: t }));
    return { cores, legenda };
  }

  if (modo === 'forca') {
    const pal = DIVERGENTE.map(empacotar);
    for (let i = 0; i < p.usados; i++) {
      if (!p.vivo[i]) continue;
      cores[i] = pal[degrau(crenca >= 0 ? p.crenca(i, crenca) : 0)] + 1;
    }
    NIVEIS_FORCA.forEach((t, k) => legenda.push({ cor: pal[k], texto: t }));
    return { cores, legenda };
  }

  // Crença dominante: a mais forte de cada um. As 6 mais comuns ganham cor própria.
  const dominante = new Int32Array(p.usados).fill(-1);
  const contagem = new Map<number, number>();
  for (let i = 0; i < p.usados; i++) {
    if (!p.vivo[i]) continue;
    const o = i * MAX_CRENCAS;
    let melhor = -1;
    let forca = FORTE;
    for (let k = 0; k < MAX_CRENCAS; k++) {
      const f = p.crencaForca[o + k];
      if (p.crencaId[o + k] >= 0 && f >= forca) {
        forca = f;
        melhor = p.crencaId[o + k];
      }
    }
    dominante[i] = melhor;
    if (melhor >= 0) contagem.set(melhor, (contagem.get(melhor) ?? 0) + 1);
  }
  somarCrentes(s, contagem, FORTE + 0.1);
  const top = [...contagem].sort((a, b) => b[1] - a[1]).slice(0, CORES_SERIE.length);
  const corDe = new Map<number, number>();
  top.forEach(([id, n], k) => {
    const cor = empacotar(CORES_SERIE[k]);
    corDe.set(id, cor);
    legenda.push({ cor, texto: `${s.crencas.texto(id)} (${n})` });
  });
  for (let i = 0; i < p.usados; i++) {
    if (!p.vivo[i]) continue;
    const d = dominante[i];
    cores[i] = (d < 0 ? NENHUMA : (corDe.get(d) ?? OUTRA)) + 1;
  }
  if (contagem.size > top.length) legenda.push({ cor: OUTRA, texto: 'Outra crença' });
  legenda.push({ cor: NENHUMA, texto: 'Nenhuma crença forte' });
  return { cores, legenda };
}

/** As crenças com mais gente que acredita (para escolher na camada "força de uma crença"). */
export function crencasComuns(s: Simulacao, max = 10): { id: number; texto: string }[] {
  const p = s.pessoas;
  const n = new Map<number, number>();
  for (let i = 0; i < p.usados; i++) {
    if (!p.vivo[i]) continue;
    const o = i * MAX_CRENCAS;
    for (let k = 0; k < MAX_CRENCAS; k++) {
      const id = p.crencaId[o + k];
      if (id >= 0 && Math.abs(p.crencaForca[o + k]) >= FORTE) n.set(id, (n.get(id) ?? 0) + 1);
    }
  }
  somarCrentes(s, n, FORTE);
  return [...n]
    .sort((a, b) => b[1] - a[1])
    .slice(0, max)
    .map(([id]) => ({ id, texto: s.crencas.texto(id) }));
}
