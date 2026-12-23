// Monta o servidor das frases livres no formato que a Vercel publica (.vercel/output):
// uma função só, já com tudo dentro. O jogo em si continua no GitHub Pages.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { build } from 'esbuild';

const saida = '.vercel/output';
const funcao = `${saida}/functions/index.func`;
rmSync(saida, { recursive: true, force: true });
mkdirSync(funcao, { recursive: true });
await build({
  entryPoints: ['servidor/vercel.ts'],
  outfile: `${funcao}/index.js`,
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'cjs',
  footer: { js: 'module.exports = module.exports.default;' },
});
writeFileSync(
  `${funcao}/.vc-config.json`,
  JSON.stringify({
    runtime: 'nodejs22.x',
    handler: 'index.js',
    launcherType: 'Nodejs',
    shouldAddHelpers: false,
    maxDuration: 60,
  }),
);
writeFileSync(
  `${saida}/config.json`,
  JSON.stringify({ version: 3, routes: [{ src: '/.*', dest: '/index' }] }),
);
console.log('Servidor montado.');
