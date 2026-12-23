import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['dist', 'dev-dist', '.wrangler', 'node_modules'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    // Scripts de build rodam no Node.
    files: ['scripts/**'],
    languageOptions: { globals: { Buffer: 'readonly', console: 'readonly', process: 'readonly' } },
  },
  {
    rules: {
      // A simulação precisa ser determinística: nada de Math.random.
      'no-restricted-properties': [
        'error',
        { object: 'Math', property: 'random', message: 'Use o gerador com semente (src/shared/rng.ts).' },
      ],
    },
  },
);
