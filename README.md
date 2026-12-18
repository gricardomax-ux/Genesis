# Gênesis

Simulador de civilização pré-histórica para celular em que você é Deus. Sandbox puro: sem vitória nem derrota, só observar e brincar.

**Jogar:** https://gricardomax-ux.github.io/Genesis/

No Android, abra o link no Chrome e use **⋮ → Adicionar à tela inicial** (ou "Instalar app"). Depois do primeiro acesso o jogo funciona offline e avisa quando houver versão nova.

## Estado atual: marco 2

- **Marco 1:** Vite + TypeScript (strict) + three.js, PWA instalável e offline, deploy automático, terreno procedural (ilha, vale, litoral), câmera de toque.
- **Marco 2:**
  - Centenas de pessoas (padrão 300, de 50 a 800) em bandos familiares, cada uma com nome inventado, sexo, idade e aparência própria.
  - Necessidades de comida, água, energia e saúde. As pessoas coletam frutas (que se renovam conforme a estação), cavam raízes, bebem no rio e no lago e dormem à noite no acampamento do bando.
  - Morte por fome, sede ou exaustão (nascimentos chegam no marco 3).
  - Dia e noite (céu, sol, lua e estrelas) e quatro estações que mudam a cor da vegetação e a quantidade de comida.
  - Toque numa pessoa para abrir o painel com necessidades, ação atual e pensamento. Botão "Seguir".
  - Tempo: pausar, 1x, 2x, 5x, 20x, 100x e "+1 ano".

## Como rodar

```bash
npm install
npm run dev      # servidor local em http://localhost:5173/Genesis/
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
- **Ticks fixos** de 0,1 s de jogo (10 por segundo em 1x). Acima de 20x e no "+1 ano", cada tick vale mais tempo para não travar o celular.
- **Pessoas em arrays tipados** (estrutura de arrays): posição, necessidades, ação. Nomes e aparência ficam em objetos comuns.
- **IA por utilidade:** cada ação recebe uma pontuação a partir das necessidades e a escolha é um sorteio "softmax". As pessoas repensam a cada 2 segundos de jogo, em momentos espalhados.
- **Movimento:** para água e acampamentos, **campos de fluxo** (Dijkstra a partir dos destinos, calculado uma vez); para os outros destinos, desvio simples de obstáculos. Uma **grade espacial** acha a fruta mais próxima rápido.
- **Desenho das pessoas:** um único `InstancedMesh` com balanço de pernas e braços no shader; de longe, viram pontinhos; quem está fora da câmera não é desenhado.
- O terreno é uma grade de 257 × 257 vértices cobrindo 1,6 km × 1,6 km: forma geral (ilha/vale/litoral) + ruído simplex fractal + cristas, depois o lago e o rio são escavados e cada vértice recebe um bioma.
