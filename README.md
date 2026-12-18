# Gênesis

Simulador de civilização pré-histórica para celular em que você é Deus. Sandbox puro: sem vitória nem derrota, só observar e brincar.

**Jogar:** https://gricardomax-ux.github.io/Genesis/

No Android, abra o link no Chrome e use **⋮ → Adicionar à tela inicial** (ou "Instalar app"). Depois do primeiro acesso o jogo funciona offline e avisa quando houver versão nova.

## Estado atual: marco 3

- **Marco 1:** Vite + TypeScript (strict) + three.js, PWA instalável e offline, deploy automático, terreno procedural (ilha, vale, litoral), câmera de toque.
- **Marco 2:**
  - Centenas de pessoas (padrão 300, de 50 a 800) em bandos familiares, cada uma com nome inventado, sexo, idade e aparência própria.
  - Necessidades de comida, água, energia e saúde. As pessoas coletam frutas (que se renovam conforme a estação), cavam raízes, bebem no rio e no lago e dormem à noite no acampamento do bando.
  - Morte por fome, sede ou exaustão (nascimentos chegam no marco 3).
  - Dia e noite (céu, sol, lua e estrelas) e quatro estações que mudam a cor da vegetação e a quantidade de comida.
  - Toque numa pessoa para abrir o painel com necessidades, ação atual e pensamento. Botão "Seguir".
  - Tempo: pausar, 1x, 2x, 5x, 20x, 100x e "+1 ano".
- **Marco 3:**
  - Personalidade completa: 32 traços (Big Five, traços sombrios como egoísmo, crueldade e manipulação, e outros como coragem, fé e libido), herdados dos pais com mutação e moldados por quem cria a criança.
  - Crenças com força (de "rejeita" a "acredita"), que passam de pessoa para pessoa nas conversas e dos líderes para o grupo. Cada bando começa com uma cultura própria.
  - Relações (afeto, confiança, respeito, medo), memórias que se apagam com o tempo, fofoca que mancha reputações e histórico de vida.
  - Necessidades novas: calor (estações, fogo, abrigos, roupa), segurança, companhia, reprodução, status, sentido e curiosidade. Emoções: felicidade, medo, raiva e tristeza.
  - IA por utilidade com 40 ações: coletar, caçar (sozinho ou em grupo, até mamutes), pescar, fazer fogo, ferramentas e abrigos, guardar, dividir e roubar comida, conversar, ensinar e imitar, cortejar, ter filhos, cuidar e abandonar filhos, proteger, ameaçar, brigar, matar, fugir, se vingar, rezar e erguer totens, pintar cavernas, enterrar os mortos, liderar, seguir o líder, sair do grupo, fundar outro, migrar, expulsar, fazer e trair alianças.
  - Nascimentos (gravidez de 24 dias), morte por velhice, doença, frio, fome, sede, parto e violência. Corpos, túmulos, luto e órfãos acolhidos.
  - Grupos com líder eleito informalmente, acampamentos, divisões, exílios e alianças.
  - Animais (cervos, javalis, mamutes), cavernas, fogueiras com brilho à noite, abrigos, cabanas, cercas, totens, pinturas, pilhas de comida.
  - Painel da pessoa com as abas Resumo, Mente, Relações (toque para ir até a pessoa), Memórias e Histórico. Acontecimentos importantes aparecem no canto da tela.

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
│  ├─ mundo/    terreno, navegação, recursos, animais, construções
│  ├─ pessoas/  dados das pessoas (arrays tipados), traços, aparência, nomes
│  ├─ cultura/  crenças e conhecimentos
│  ├─ social/   grupos, líderes, alianças, diário de acontecimentos
│  └─ ia/       contexto (o que cada um percebe), movimento e as 40 ações (ia/acoes)
├─ render/   three.js: cena, terreno, cenário instanciado, câmera
├─ ui/       interface em HTML/CSS por cima do canvas
└─ pwa.ts    service worker e aviso de nova versão
```

- A simulação roda num **Web Worker** e é **determinística**: mesma semente, mesmo mundo. Ela usa um gerador próprio (sfc32) e nunca `Math.random` (o ESLint bloqueia).
- O worker manda para a tela só o necessário, em arrays tipados transferíveis.
- **Ticks fixos** de 0,1 s de jogo (10 por segundo em 1x). Acima de 20x e no "+1 ano", cada tick vale mais tempo para não travar o celular.
- **Pessoas em arrays tipados** (estrutura de arrays): posição, necessidades, ação. Nomes e aparência ficam em objetos comuns.
- **IA por utilidade:** cada uma das 40 ações (em `sim/ia/acoes`) sabe pontuar o quanto a pessoa quer fazê-la agora, a partir de necessidades, emoções, traços, crenças, relações e do que ela percebe em volta (`Contexto`). A escolha é um sorteio "softmax": pessoas impulsivas são mais imprevisíveis. Ações "imitáveis" ficam mais prováveis quando muita gente perto está fazendo. Nada é roteirizado: guerras, roubos e alianças surgem dessas regras.
- Cada ação tem um ajuste de peso por pessoa (`pesoAcao`), que as ideias plantadas por Deus vão usar a partir do marco 5.
- **Movimento:** para água e acampamentos, **campos de fluxo** (Dijkstra a partir dos destinos, calculado uma vez); para os outros destinos, desvio simples de obstáculos. **Grades espaciais** acham a fruta mais próxima e os vizinhos de cada pessoa rápido.
- **Desenho das pessoas:** um único `InstancedMesh` com balanço de pernas e braços no shader; de longe, viram pontinhos; quem está fora da câmera não é desenhado.
- O terreno é uma grade de 257 × 257 vértices cobrindo 1,6 km × 1,6 km: forma geral (ilha/vale/litoral) + ruído simplex fractal + cristas, depois o lago e o rio são escavados e cada vértice recebe um bioma.
