// Gera os ícones PNG do PWA (192 e 512) sem dependências externas.
// Desenho: céu terroso ao entardecer, um sol dourado "divino" e montes low poly.
import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';

const crcTable = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(tipo, dados) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(dados.length);
  const td = Buffer.concat([Buffer.from(tipo), dados]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(tam, pixel) {
  const linhas = Buffer.alloc(tam * (tam * 4 + 1));
  for (let y = 0; y < tam; y++) {
    linhas[y * (tam * 4 + 1)] = 0;
    for (let x = 0; x < tam; x++) {
      const [r, g, b] = pixel(x / tam, y / tam);
      const o = y * (tam * 4 + 1) + 1 + x * 4;
      linhas[o] = r;
      linhas[o + 1] = g;
      linhas[o + 2] = b;
      linhas[o + 3] = 255;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(tam, 0);
  ihdr.writeUInt32BE(tam, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(linhas)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));

function pixel(x, y) {
  // Céu: gradiente de vinho para laranja.
  let cor = mix([62, 30, 40], [226, 128, 64], Math.min(1, y * 1.4));
  // Halo e sol dourado.
  const d = Math.hypot(x - 0.5, y - 0.46);
  if (d < 0.36) cor = mix(cor, [255, 214, 120], ((0.36 - d) / 0.36) * 0.55);
  if (d < 0.17) cor = [255, 226, 140];
  // Montes (triângulos) em duas camadas.
  const monteFundo = 0.62 - 0.22 * Math.max(0, 1 - Math.abs(x - 0.28) / 0.34);
  const monteFrente = 0.7 - 0.2 * Math.max(0, 1 - Math.abs(x - 0.72) / 0.3);
  if (y > monteFundo) cor = x < 0.28 ? [92, 60, 44] : [74, 48, 36];
  if (y > monteFrente) cor = x < 0.72 ? [58, 84, 50] : [46, 68, 40];
  if (y > 0.8) cor = mix([40, 60, 36], [30, 24, 20], (y - 0.8) / 0.2);
  return cor;
}

mkdirSync('public/icons', { recursive: true });
for (const tam of [192, 512]) writeFileSync(`public/icons/icon-${tam}.png`, png(tam, pixel));
console.log('Ícones gerados em public/icons/');
