# Gênesis

Simulador de civilização pré-histórica para celular em que você é Deus. Sandbox puro: sem vitória nem derrota, só observar e brincar.

**Jogar:** https://gricardomax-ux.github.io/genesis/

No Android, abra o link no Chrome e use **⋮ → Adicionar à tela inicial** (ou "Instalar app"). Depois do primeiro acesso o jogo funciona offline e avisa quando houver versão nova.

## Estado atual: marco 1

- Projeto Vite + TypeScript (strict) + three.js, PWA instalável e deploy automático.
- Terreno procedural a partir da semente: ilha, vale ou litoral, com praia, campos, floresta, morros, rio e lago.
- Árvores (comuns, frutíferas e pinheiros), arbustos e pedras desenhados com `InstancedMesh`.
- Câmera de toque (Modo Deus) e controles de PC.

## Como rodar

```bash
npm install
npm run dev      # servidor local em http://localhost:5173/genesis/
npm test         # testes (Vitest)
npm run lint     # ESLint
npm run build    # build de produção em dist/
```

## Como publicar

Todo push na branch `main` roda lint, testes e build e publica no GitHub Pages (`.github/workflows/deploy.yml`).

## Arquitetura (resumo)

```
src/
├─ shared/   código usado pelo worker e pela tela: gerador aleatório com semente, ruído, tipos, protocolo
├─ sim/      simulação dentro de um Web Worker (fonte da verdade do mundo)
├─ render/   three.js: cena, terreno, cenário instanciado, câmera
├─ ui/       interface em HTML/CSS por cima do canvas
└─ pwa.ts    service worker e aviso de nova versão
```

- A simulação roda num **Web Worker** e é **determinística**: mesma semente, mesmo mundo. Ela usa um gerador próprio (sfc32) e nunca `Math.random` (o ESLint bloqueia).
- O worker manda para a tela só o necessário, em arrays tipados transferíveis.
- O terreno é uma grade de 257 × 257 vértices cobrindo 1,6 km × 1,6 km: forma geral (ilha/vale/litoral) + ruído simplex fractal + cristas, depois o lago e o rio são escavados e cada vértice recebe um bioma.
