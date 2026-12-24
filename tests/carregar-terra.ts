import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { ARQUIVOS, compactar, montar, Terra, type Arquivo } from '../src/terra/dados';

/** O planeta de verdade, lido dos arquivos do jogo. */
export function carregarTerra(): Terra {
  const b = {} as Record<Arquivo, Uint8Array>;
  for (const a of ARQUIVOS) b[a] = new Uint8Array(gunzipSync(readFileSync(`public/terra/${a}.bin`)));
  return new Terra(compactar(montar(b)));
}
