# Gênesis

Simulador de civilização pré-histórica para celular em que você é Deus. Sandbox puro: sem vitória nem derrota, só observar e brincar.

**Jogar:** https://gricardomax-ux.github.io/Genesis/

No Android, abra o link no Chrome e use **⋮ → Adicionar à tela inicial** (ou "Instalar app"). Depois do primeiro acesso o jogo funciona offline e avisa quando houver versão nova.

## Estado atual: v1 (marcos 1 a 7) e atualizações

- **Marco 1:** Vite + TypeScript (strict) + three.js, PWA instalável e offline, deploy automático, terreno procedural (ilha, vale, litoral), câmera de toque.
- **Marco 2:**
  - Centenas de pessoas (padrão 300, de 50 a 800) em bandos familiares, cada uma com nome inventado, sexo, idade e aparência própria.
  - Necessidades de comida, água, energia e saúde. As pessoas coletam frutas (que se renovam conforme a estação), cavam raízes, bebem no rio e no lago e dormem à noite no acampamento do bando.
  - Morte por fome, sede ou exaustão (nascimentos chegam no marco 3).
  - Dia e noite (céu, sol, lua e estrelas) e quatro estações que mudam a cor da vegetação e a quantidade de comida.
  - Toque numa pessoa para abrir o painel com necessidades, ação atual e pensamento. Botão "Seguir".
  - Tempo: pausar, 1x, 2x, 5x, 20x, 100x, "+1 ano" e "+10" anos (dá para parar no meio).
- **Marco 3:**
  - Personalidade completa: 32 traços (Big Five, traços sombrios como egoísmo, crueldade e manipulação, e outros como coragem, fé e libido), herdados dos pais com mutação e moldados por quem cria a criança.
  - Crenças com força (de "rejeita" a "acredita"), que passam de pessoa para pessoa nas conversas e dos líderes para o grupo. Cada bando começa com uma cultura própria.
  - Relações (afeto, confiança, respeito, medo), memórias que se apagam com o tempo, fofoca que mancha reputações e histórico de vida.
  - Necessidades novas: calor (estações, fogo, abrigos, roupa), segurança, companhia, reprodução, status, sentido e curiosidade. Emoções: felicidade, medo, raiva e tristeza.
  - IA por utilidade com 40 ações: coletar, caçar (sozinho ou em grupo, até mamutes), pescar, fazer fogo, ferramentas e abrigos, guardar, dividir e roubar comida, conversar, ensinar e imitar, cortejar, ter filhos, cuidar e abandonar filhos, proteger, ameaçar, brigar, matar, fugir, se vingar, rezar e erguer totens, pintar cavernas, enterrar os mortos, liderar, seguir o líder, sair do grupo, fundar outro, migrar, expulsar, fazer e trair alianças.
  - Nascimentos (gravidez de 24 dias), morte por velhice, doença, frio, fome, sede, parto e violência. Corpos, túmulos, luto e órfãos acolhidos.
  - Grupos com acampamentos, divisões, exílios e alianças (a liderança passou a nascer das pessoas: veja "Vida mais real").
  - Animais (cervos, javalis, cabras, mamutes), cavernas, fogueiras com brilho à noite, abrigos, cabanas, cercas, totens, pinturas, pilhas de comida.
  - Painel da pessoa com as abas Resumo, Mente, Relações (toque para ir até a pessoa), Memórias e Histórico.
- **Marco 4:**
  - Influência social diária: crenças fluem pelas relações, pesando afeto, respeito e prestígio (líderes pesam mais). Conformistas seguem a maioria; os "do contra" rejeitam justamente o que todos pensam. Abertura acelera; teimosia e tradição freiam; crenças compatíveis entram mais fácil; o que não é reforçado se apaga.
  - Hábitos: ver muita gente fazendo algo vira costume (e aversão para os do contra). Quem pensa diferente do grupo acumula dissidência e pode sair ou fundar outro bando levando quem pensa igual. Grupos com crenças opostas passam a se estranhar.
  - **Sem roteiro de eras.** Nada empurra a sociedade para a próxima fase. As ideias nascem do que as pessoas vivem: lascar pedra solta faíscas (fogo), noites frias (abrigo), mãos cheias (cesto), errar a caça (ferramenta, lança, armadilha, arco), pele de bicho no inverno (roupa), restos de comida que brotam em volta do acampamento (plantar), bicho que cai vivo na armadilha (domesticar), fogueira perto do rio (cerâmica), fogo de raio no verão. Quem é curioso, inteligente e criativo aproveita mais cada experiência. Plantar e domar passam por tentativa: só se aprende de verdade se der certo.
  - Também se aprende vendo e sendo ensinado. Se todos que sabem morrem sem ensinar, o conhecimento se perde (e pode ser redescoberto). Pode acontecer em qualquer ordem, ou nunca.
  - Sem teto de população: o tamanho do povo depende de comida real, doença (crianças e famintos adoecem mais), partos e amamentação (o caçula pequeno segura a próxima gravidez). Plantar e criar dão mais comida e, por consequência, mais gente sobrevive.
  - Neolítico possível: roças que crescem com cuidado e são colhidas, currais que dão carne, potes de cerâmica que conservam a comida. Cesto, arco, armadilha e música têm efeito no jogo.
  - Linha do tempo (botão Descobertas): o que foi descoberto, perdido e redescoberto, quem e de que bando, e quanto da população sabe hoje.
  - Futuro: escolher o período em que o mundo começa (pré-história, Neolítico, Roma, Idade Média, hoje). A era define só o ponto de partida.
  - Marcar pessoas com ★ (salvo por mundo no aparelho): lista de marcados, estrela sobre a cabeça e notificações **só** do que acontece com quem está marcado (filhos, brigas, liderança, ideias aprendidas, doença, morte).
- **Marco 5: ideias plantadas por Deus.**
  - Gramática: **[ação] + [alvo] + [força] + [detalhe opcional]**, como "Temer o fogo muito, só à noite". São 180 ações, 530 alvos (natureza, lugares, animais, plantas, objetos, comida, pessoas, conceitos, atividades, deuses, corpo), 7 forças, 43 detalhes e cerca de 200 ideias prontas (técnicas, religião, Deus, morte, sociedade, família, guerra e paz, costumes, ideias estranhas…). Ação e alvo só combinam se fizer sentido (não dá para "comer o trovão"). Contando pessoas e bandos vivos como alvos, são dezenas de milhões de ideias.
  - Ideias também podem ser escritas do seu jeito (texto livre): viram uma crença nova com exatamente aquele texto.
  - **Lupa 💡:** busca instantânea (poucos milissegundos), sem gerar as combinações na memória: cada parte é indexada separadamente e só as melhores são combinadas. Tolera falta de acento, letras trocadas e erros de digitação ("tmer o fógo" acha "Temer o fogo"). Abas: Buscar, Construir (colunas de ação, alvo filtrado por categoria e compatibilidade, força e detalhe), Prontas, Recentes, Favoritas e Espalhando (quantos acreditam em cada ideia). Botão 🎲 para uma ideia aleatória. Também abre pelo 💡 no painel da pessoa.
  - Plantar em: só a pessoa selecionada, o bando dela, todos perto dela, o centro da tela (o raio cresce com o zoom) ou um bando escolhido. O celular vibra ao plantar.
  - Cada pessoa decide se aceita, fica em dúvida ou rejeita, conforme a sugestionabilidade, a fé, a abertura, a teimosia, a tradição, as crenças que já tem (compatíveis ou opostas), o desespero (fome, doença e tristeza fazem aceitar mais), a força da ideia (ideias extremas são mais difíceis) e se acredita em Deus. Aparece um ícone sobre a cabeça (✓, ~ ou ✗) e um balão com o que ela pensou ("Temer o fogo? Mas o fogo é sagrado... não."), que também fica no painel dela por um tempo.
  - A ideia vira **dados**: uma crença nova (ou reforço de uma existente), ajustes nas crenças básicas, peso das ações (temer o fogo diminui a vontade de fazer fogo; adorar o sol leva a rituais), conhecimentos (Deus pode ensinar agricultura: "faça um risco no chão, ponha a semente, cubra e regue"), relações (amar ou temer alguém ou um bando) e pequenas mudanças de traços.
  - Ideias aceitas se espalham de boca em boca: quem acredita fala do assunto, e quem ouve adere conforme a confiança, a abertura e a compatibilidade. Detalhes como "e ensinar isso aos outros" espalham mais; "em segredo", menos. Sem reforço, a ideia se apaga; os "do contra" passam a ser contra.
  - Notificações de marcados: aceitou, rejeitou ou ficou em dúvida, ouviu de alguém, passou a acreditar.
- **Vida mais real (entre os marcos 5 e 6):**
  - Frases naturais: as ideias e os pensamentos soam como fala de gente ("Amem a Deus acima de tudo", "Tenham um pouco de medo do fogo", "Uma voz me disse pra cantar enquanto trabalho").
  - **Ninguém nasce com chefe.** O mundo começa com famílias soltas, sem líder. Alguém ambicioso pode convencer famílias vizinhas a se unirem por um objetivo (caçar juntos, se proteger, ninguém passar fome, enfrentar o frio) e passa a liderar o bando, que trabalha por esse objetivo. Deus também pode mandar seguir alguém ("Seguir Fulano") ou plantar a ideia de escolher um líder.
  - Vida no acampamento: as famílias acampam perto da água. No fim do dia o bando senta em volta da fogueira. À noite cada família dorme junta, deitada **dentro** do abrigo (4 vagas) ou da cabana (6 vagas); quem não acha lugar dorme em volta do fogo. Ficar sozinho dá insegurança, e quem dorme isolado, longe do fogo, pode ser atacado por uma fera.
  - Animações das ações, com objetos na mão: vara de pescar, lança na caçada, pedra sendo lascada, graveto e fumaça ao acender o fogo, trouxa nos braços, colher de joelhos, martelar, gesticular, rezar, comer, beber, pintar, cavar, lutar e ninar.
  - **Ideias nascendo à vista:** quando alguém tem uma ideia nova para o grupo, aparece um balão com o que passou pela cabeça ("E se eu prender essa pedra pontuda num pau?"), e quem está perto chega para ver.
  - Correções: a água de rios e lagos agora acompanha o terreno, sem degraus nem "flutuar". As construções ficam em chão plano e seco, nunca penduradas em encostas nem na beira da água.
  - Pesca na beira da água (a vara fica sobre a água), pinturas desenhadas na própria rocha da caverna e líderes marcados com um losango na cor do seu povo, visível de longe.
- **Marco 6: observar e mexer.**
  - Mexer na mente: no painel da pessoa (aba Mente), "Mexer na mente" abre controles deslizantes para cada um dos 32 traços e para a força de cada crença. A pessoa só sente "algo mudar por dentro".
  - Sociedade (estatísticas): pessoas vivas, nascimentos, mortes, felicidade média, atos de violência, causas de morte e gráficos de evolução (toque no gráfico para ver o valor do dia). Aba Grupos com tamanho, objetivo e líder (toque no líder para ir até ele). Aba Crenças com a evolução das crenças mais populares. Aba Descobertas com a linha do tempo.
  - Diário do mundo: tudo o que aconteceu, em linguagem natural e com data ("Ano 3, verão: Raka matou Uvo por causa de comida."), filtrável por tipo (nascimentos, mortes, violência, líderes e grupos, alianças, casais, descobertas, ideias), por nome e só com os marcados. Toque num acontecimento para ir até a pessoa.
  - Camadas: pintar as pessoas (roupa de perto, pontinho de longe) por grupo, humor, ideologia (crença mais forte) ou força de uma crença escolhida, com legenda na tela. Linhas de relação da pessoa selecionada: família (azul), amizade (verde) e inimizade (laranja).
- **Marco 7: criar universo, salvar e polimento.**
  - Menu inicial: Continuar, Novo mundo, Carregar mundo e Configurações. Ao criar, você escolhe nome, semente, população (50 a 800), comida na terra, maldade e diversidade de personalidades. Só a Pré-história está ativa; as outras eras aparecem como "em breve".
  - **Mundos salvos no aparelho (IndexedDB):** vários mundos, salvos a cada 2 minutos, ao sair e ao minimizar. Dá para exportar para um arquivo JSON e importar em outro aparelho (sempre entra como um mundo novo). Com o jogo minimizado, o mundo fica parado.
  - **Tela deitada:** ao entrar num mundo, o jogo vai para tela cheia e deita (Android). Onde o navegador não deixa travar, como no iPhone, um aviso pede para virar o celular. Dá para desligar nas configurações. Deitado, os botões ficam à direita e os painéis à esquerda, com o mapa visível ao lado.
  - Botão voltar do celular: fecha o que estiver aberto; sem nada aberto, salva e volta ao menu.
  - Visual: chão com capim, terra, pedra nas encostas e areia molhada; água com ondas, reflexo do céu, brilho do sol e espuma na praia; árvores irregulares que balançam com o vento; sombras no chão. Todas as texturas são feitas por código.
  - Qualidade baixa, média ou alta (nitidez e a distância em que as pessoas viram pontinhos), além da resolução que se ajusta sozinha.
- **Atualização: gente, bichos e cabanas realistas.** Corpos com juntas e movimento, cervos, javalis e mamutes modelados, cabanas de palha, tendas de couro, totens e fogo que ilumina o chão.
- **Atualização: poderes de Deus.**
  - Botão Poderes. Num lugar do mapa: curar, fartura, sinal no céu, raio e praga. No mundo todo: chuva, tempestade, seca e céu limpo.
  - O tempo mexe com a vida: chuva faz as plantas crescerem, tempestade traz frio e raios, seca faz faltar comida. Também chove sozinho.
  - Quem vê tira a própria conclusão, conforme a personalidade e as crenças. O mesmo raio pode ser ira, presente ou nada. As conclusões viram crenças que se espalham, dividem grupos, causam brigas e às vezes ganham um pregador. Repetir o mesmo poder impressiona menos.
- **Atualização: som.** Vento, água, chuva, trovão, fogueira, passarinhos, grilos, bichos e vozes numa língua inventada, tudo feito por código. O som muda com o zoom, a hora e o lugar. Volume em Menu → Configurações.
- **Atualização: aldeias.** Nada tem data marcada: só acontece se o povo chegar lá.
  - Quem tem roça ou criação e sabe cerâmica pode descobrir a **casa de barro** (8 vagas) e depois o **celeiro**, onde a comida quase não estraga. Um povo que ergue casas e fica no lugar vira uma aldeia, com nome no mapa.
  - **Trilhas:** onde muita gente pisa, o capim some e fica terra batida. Andar nela é mais rápido, então mais gente passa por ali. Sem uso, o mato volta.
  - **Trocas:** alguém leva o que sobra (comida, pedra, conchas, potes, peles) a um vizinho que não tem e volta com o que falta. Junto vão os conhecimentos.
  - **Guerra e paz:** um líder com fome, ganância ou rancor pode chamar guerreiros contra outro povo. Uns lutam, outros fogem, aliados ajudam, casas pegam fogo e comida é levada. Com mortos demais, um líder vai pedir paz, que pode ser recusada.
  - Aba Grupos com casas, roças, celeiro, alianças, guerras e trocas de cada povo (toque para ir até lá). Diário com Aldeias, Guerras e Trocas. Novas ideias para plantar: casa de barro, celeiro, trocar, atacar os vizinhos, pedir paz.
- **Atualização: frases livres com IA (opcional).**
  - Na 💡, aba **Escrever**, você fala qualquer coisa com uma pessoa e uma IA julga, pela personalidade, pelas crenças, pelas lembranças e pelo que ela está passando, se ela aceita, fica em dúvida ou rejeita, e o que pensou. O que muda nela entra na simulação e se espalha como as outras ideias.
  - Falando com um grupo, a IA só interpreta a frase (um pedido só) e cada pessoa decide pelas regras do jogo.
  - Precisa de internet. O jogo fala com um servidor pequeno (`servidor/`, na Vercel), que guarda a chave da IA e nunca a mostra. São enviados a frase e a descrição da pessoa do jogo. Sem internet, as outras abas funcionam como antes.
- **Atualização: procurar pessoas.** Em Sociedade → 🔍 Pessoas, procure por nome (aceita pedaço e uma letra errada), povo, idade, jeito ("mulher corajosa"), estado ("doente", "com fome"), o que sabe ("sabe pescar") ou no que acredita. Dá para juntar tudo na mesma busca. Toque no resultado para ir até a pessoa.
- **Atualização: o mundo é a Terra.** O mapa do mundo real em miniatura (80 km por 40 km: 1 m no jogo ≈ 500 m), com litoral, relevo, rios, lagos e climas de verdade, do globo visto do espaço até o chão, com o Sol e a Lua no lugar certo.
  - Ao criar um mundo, você toca no globo onde a civilização nasce. O recomendado é o vale do Omo, na Etiópia. Se não houver água doce no lugar, o povo começa na mais próxima.
  - Cada lugar tem sua hora, sua estação (invertida no sul), seu calor e sua fartura. Elefantes nas terras quentes, mamutes nas frias.
  - Do alto, um nome mostra onde há gente. Os mundos antigos (ilha, vale, litoral) continuam abrindo.
- **Atualização: encarnar (etapa 1).** No painel da pessoa, Encarnar põe o jogador no corpo dela, visto por trás.
  - O círculo anda (até a borda, corre) e arrastar a tela vira o olhar. Botões aparecem conforme o que há por perto: beber, comer, colher, guardar, sentar no fogo, cavar raízes, dormir.
  - A fome, a sede, o cansaço e o frio são os da pessoa, e ela pode morrer: aí se escolhe entre um filho e o céu. No corpo não há poderes, e dormindo o tempo passa mais depressa.
  - Ao voltar ao céu, a pessoa segue a vida achando que um deus a possuiu, e a história se espalha. As regras ficam em `sim/encarnar.ts`.
- **Atualização: encarnar (etapas 2 e 3).** Viver de verdade no corpo de alguém.
  - Dá para caçar, pescar, acender e alimentar o fogo, lascar pedra, fazer lança, plantar, domar, enterrar e construir, mas só o que a pessoa sabe. Em "Tentar algo novo", a prática ensina o que falta.
  - Tocando em alguém (ou chegando perto): conversar, dar e pedir comida, ensinar, aprender, chamar para caçar, namorar e ter filhos (só entre maiores de 18 sem parentesco), juntar famílias, mudar de povo e brigar. Todos têm vontade própria e podem dizer não.
  - "Falar com as suas palavras" abre uma conversa livre: a IA responde pela pessoa, e a resposta muda o que ela sente, lembra e faz. Usa o mesmo servidor das frases livres. São enviados a frase, a conversa recente e a descrição dos dois.
  - Dá para nascer: no painel de uma grávida ou ao morrer. "Crescer" passa os anos da infância até os 4, 8, 12 e 16. O que se faz no corpo fica em `sim/encarnar-feitos.ts`.

- **Atualização: recursos de verdade, planejamento e texturas novas.** Nada mais surge do nada.
  - Doze materiais: tronco, galho, casca, folha, palha, cipó, pedra, pedra de lascar, barro, pele, osso e ocre. Cada um sai de um lugar (o barro da beira da água, a pele do bicho caçado, o tronco da árvore derrubada) e tem limite do que se carrega. A lista e as receitas ficam em `shared/materiais.ts`.
  - A árvore leva golpes, cai, vira toras e galhos e deixa um toco, que rebrota ao longo de seis anos.
  - Construir é trabalho: alguém marca o lugar, chama ajuda, o povo vê o que falta, busca, entrega e trabalha etapa por etapa (`sim/obras.ts` e `sim/ia/oficio.ts`). O telhado muda conforme o que há por perto: palha, folha, casca, pele ou galhos.
  - Na tela, a obra aparece peça por peça, com os materiais empilhados ao lado e a carga nas mãos, no ombro ou no cesto de quem leva (`render/obras-geo.ts` e `render/montes-geo.ts`).
  - Dezoito texturas com relevo, feitas por código (`render/materiais.ts`), usadas em tudo: chão, plantas, bichos, roupas, ferramentas e construções.
  - Passar um ano ficou cerca de 40% mais rápido.
- **Atualização: inventar combinando.** Ninguém recebe a invenção pronta: as pessoas testam.
  - Cada material tem propriedades (duro, corta, boia, queima, amarra, gruda, tinge, tem metal) e há quatro novos: resina, pedra verde, carvão e cobre. O que acontece ao bater, amarrar, misturar, pôr no fogo ou na água sai dessas propriedades (`sim/cultura/experimentos.ts`), e a maioria das tentativas não serve para nada. O povo lembra do que já viu e não repete à toa.
  - Conhecimentos novos: cola de resina, machado com cabo, jangada, forno de barro e cobre. O tronco que boia leva à jangada; a pedra verde só escurece na fogueira, mas no forno com carvão escorre cobre.
  - A jangada é montada na margem, vai para a água e leva um pescador até o meio. O cobre vira machado e lança que quase não quebram.
  - Encarnado, em "Tentar algo novo", o jogador escolhe um material que está à mão e o que fazer com ele.
- **Atualização: ideias viram tentativas.** Aceitar uma técnica não ensina mais na hora.
  - Quem aceita começa pelo que falta saber, vai atrás do material (até longe, se não houver perto), tenta, erra, muda alguma coisa e tenta de novo. Pode acertar, desistir ou não achar o que precisa. O que cada técnica pede e como costuma dar errado fica em `sim/cultura/ensaios.ts`; o passo a passo, em `sim/ia/tentar.ts`.
  - O povo lembra dos erros já vistos, e quem está por perto aprende um pouco. Falando com muita gente, uma pessoa de cada povo tenta.
  - Frases livres podem pedir uma mistura ("misture resina com carvão") ou algo que o jogo não conhece ("uma roda"). A IA só conta o que daria errado e se é possível; a coisa nova entra na história e na memória do povo, sem efeito prático no mundo.
  - Agricultura só se entende depois de ver a roça crescer. Na lupa há ideias prontas de experimentos.
- **Atualização: peças.** Ninguém ergue mais uma construção pronta: ela é um plano feito de peças (base, esteios, paredes, portas, janelas, telhado, chaminé, enfeites).
  - Cada um monta a sua: quase todos copiam a de alguém e mudam um detalhe; só os mais criativos arriscam algo novo (planta redonda, estacas, dois andares, varanda). O que dá certo é copiado e se espalha.
  - As peças contam: poucos esteios podem derrubar a obra, parede grossa guarda calor, cômodo a mais abriga mais gente. O telhado gasta com o tempo e as tempestades, e o povo conserta ou amplia.
  - O jogador não constrói, só inspira, até no jeito: "faça uma casa de pedra com duas portas". A ordem só se cumpre quando a obra fica de pé.
  - Tocar numa construção mostra quem fez, de quem copiou, o que mudou e de que peças é feita. De longe as peças viram formas simples.
  - A receita fica em `shared/plano.ts`, a escolha em `sim/planejar.ts`, o desgaste em `sim/desgaste.ts` e o desenho em `render/pecas-mesh.ts`. Jangada e forno ainda têm receita fixa.
- **Atualização: multidão.** O mundo pode ter muito mais gente do que o celular consegue mostrar vivendo passo a passo.
  - Quem está perto da câmera vive por inteiro. Quem está longe vive em resumo: cada pessoa continua existindo, com idade, família e o que sabe, e a vida do povo dela é contada a cada 5 dias (nascer, casar, aprender, descobrir, brigar, se dividir, mudar de lugar, erguer casas).
  - Quando a câmera chega, todos aparecem, com as mesmas famílias e tudo o que ergueram nesse tempo. É aí que ganham nome, rosto e jeito, e dali em diante são essa pessoa para sempre. Quem faz algo grande longe (descobre algo, vira líder) ganha nome na hora.
  - Vivem sempre por inteiro: os 500 mais perto, todos à vista (até uns 1.700), o corpo em que o jogador está, quem cumpre uma ordem ou está em guerra e os povos dos marcados.
  - As chances vêm da simulação completa, medida em três lugares do mundo, para o rumo não mudar por ninguém estar olhando. O código fica em `sim/multidao/`.
- **Atualização: costumes.** Doze jeitos de conviver que o próprio povo inventa, ou não: dar presentes, trocar, levar fiado, riscar o que cada um deve, ter o que é seu, deixar herança, viver de um ofício, ter aprendiz, dia de feira, dinheiro, contar histórias e ensinar as crianças juntas (`shared/costumes.ts`).
  - Nada é liberado por data. Um costume começa em alguém criativo, com o jeito certo e na situação certa. Quem vê decide pela própria personalidade: copia, recusa ou espera. Quem recusa pode mudar de ideia (a fome faz alguns aceitarem dinheiro, e isso mexe um pouco no jeito deles) ou ir embora com quem também recusa. O que ninguém pratica se perde e pode ser redescoberto.
  - As coisas são feitas, trocadas, gastas e deixadas de verdade: machados, potes, cestos, roupas, lâminas de cobre e contas de concha, osso ou pedra verde. Quem vive de um ofício trabalha numa esteira com o que tem pronto.
  - Pela 💡 o jogador inspira um costume. A pessoa sai com vontade de tentar, começando pelo que vem antes dele.
  - Longe da câmera valem as mesmas contas (`sim/multidao/costumes.ts`).
- **Atualização: a cadeia, da roda ao bronze.** Onze invenções novas: moer o grão, fiar, tear, tirar leite, poço, arado, regar a roça, tijolo, canoa, roda e bronze.
  - Cada uma pede o que vem antes, mas nenhuma tem data: é um estalo raro de quem está fazendo algo parecido (a roda vem de tanto carregar tronco). A ordem muda de mundo para mundo, a ideia demora a passar de um povo a outro, e um povo pode nunca chegar lá. O ritmo é o mesmo perto e longe da câmera (`raro` em `sim/cultura/conhecimentos.ts`).
  - Tudo é feito e usado de verdade: o fio vira pano no tear e o pano vira roupa, que gasta; o carrinho leva quatro vezes mais e fica onde foi largado; o arado rasga a terra antes de semear; a roça molhada cresce na seca; o bronze pede cobre e a pedra de estanho, que só existe em algumas regiões e viaja de troca em troca.
  - A cabra selvagem é o único bicho que aceita viver no curral, e dá leite.
  - O código fica em `sim/ia/puxar.ts`, `sim/ia/acoes/oficina.ts`, `sim/ia/acoes/comida-nova.ts` e `render/cadeia-geo.ts`.
- **Atualização: a cadeia, da escrita às cidades.** O povo pode chegar a escrita, contas e medidas, ferro, estradas, moinho, templo, mercado, muralha, vela, sobrado, fonte e remédio, cada um na sua hora ou nunca.
  - Cada invenção é uma linha em `sim/cultura/invencoes.ts` (o que pede, quem costuma ter a ideia, o que muda na vida) e cada lugar de trabalho uma linha em `shared/lugares.ts` (receita, o que se gasta e o que sai dali). A simulação completa, os povos distantes, o cartão e a tela leem as mesmas tabelas.
  - **Cidades sem limite:** o jogo acompanha uma parte da gente pessoa por pessoa; o resto é contado e vive na mesma medida (`sim/cidade.ts`). A aldeia que cresce vira vila, cidade e metrópole.
  - **Estradas:** ligam povos que se dão bem, abertas pedaço a pedaço por quem trabalha nelas (`sim/mundo/estradas.ts`). O traçado (`sim/mundo/tracar.ts`) sai da ponta de uma rua, só faz curva larga, foge de ladeira e margem, cruza o rio no lugar estreito e entra na estrada que já existe em vez de correr ao lado dela. A altura do piso, os cortes, os aterros e as pontes são acertados para a rede inteira (`sim/mundo/rede.ts`).
  - **Costumes novos:** festa num dia certo, casar na frente de todos, conselho, mercador e moeda de metal.
  - **Nada no meio do mato:** fábrica, siderúrgica, refinaria e usina ficam em quarteirões de indústria, com rua, muro e pátio (`sim/mundo/urbe.ts`). Mina, poço de petróleo, usina nuclear, aeroporto, parque solar e porto só começam depois que a estrada até lá fica pronta (`sim/mundo/sitios.ts`).
  - **Barco grande precisa de cais:** o veleiro encosta no trapiche; a caravela e o cargueiro, no porto. Os dois só existem no mar ou em lago fundo, nunca em rio.
- **Atualização: a cadeia, do vidro ao trem.** Vidro, papel, imprensa, pólvora, lente, relógio, ciência, vacina, navio, mina, aço, vapor, fábrica e trem.
  - Treze construções novas, com gente trabalhando, fumaça e partes que se mexem (`render/industria-geo.ts`). O relógio da torre marca a hora do mundo.
  - Carroças passam pelas estradas prontas. Quando os dois lados sabem fazer trem, o povo abre uma linha própria, de estação a estação na beira das cidades, e o trem passa a ir e voltar (`render/trafego-mesh.ts`).
  - A roupa segue a técnica: pele, pano na cintura, túnica cosida (ferro) e camisa, calça ou vestido (fábrica).
  - Correção: em cidade murada, o caminho até a água ignorava a muralha, e muita gente morria de sede parada junto dela. Agora os caminhos passam pelos portões (`sim/mundo/campo-murado.ts`).
- **Atualização: a cadeia, da eletricidade até hoje.** Eletricidade, lâmpada, telégrafo, telefone, petróleo, motor, carro, trator, avião, concreto, prédio, rádio, televisão, antibiótico, plástico, energia nuclear, foguete, computador, satélite, internet, celular e energia solar.
  - Catorze construções novas em `render/moderna-geo.ts`. As grandes ou barulhentas ficam fora da cidade (`fora` em `shared/lugares.ts`), e os postes, na beira das ruas.
  - De noite, janelas e postes acendem, e as cidades com luz elétrica aparecem do espaço (`terra/luzes.ts`), com os satélites em volta.
  - Quem tem carro asfalta as estradas. Carros, caminhões, tratores e aviões andam conforme a gente que vive ali.
  - Nada é liberado por data: num mundo de teste, sem ajuda, o primeiro trem apareceu perto do ano 280.
  - Pular anos ficou bem mais rápido: enquanto ninguém vê, só vivem passo a passo os marcados e quem o jogador vive.
  - Correção: onde as muralhas de duas cidades se cruzavam, quem ficava no meio ia e voltava até morrer de sede.
- **Atualização: cidades com ruas.** Quem inventa a rua risca uma malha em volta da praça e deixa para trás o que era do acampamento.
  - Ruas, calçadas, quarteirões, lotes e parques seguem a mesma conta na simulação e na tela (`shared/tracado.ts`); o povo abre, calça e asfalta trecho a trecho (`sim/mundo/urbe.ts`), e a cidade cresce um quarteirão por vez, com ponte sobre rio estreito.
  - Terraplenagem: o povo corta morro e aterra baixada (`shared/aterros.ts`); a altura do chão muda para todos. A cidade inteira fica num chão quase plano, sem morro sobrando no meio, e as encostas em volta descem suaves até as ruas.
  - Totem, cerca, cabana, poço, tear e outros somem quando algo melhor já é de todo dia. Na cidade, a fogueira vira coreto, o celeiro vira armazém e a esteira vira banca de feira (`render/urbano-geo.ts`, `render/ruas-mesh.ts`).
  - Cada construção tem o próprio lote; `tests/urbe.test.ts` confere que nada fica em cima de nada.
- **Desempenho.** Só vai para a placa de vídeo o que a câmera vê (`render/peneira.ts`), com uma forma simples para o que está longe, e cada ponto das malhas é calculado uma vez só (`render/malha-leve.ts`). Se o fps cai de 50, o jogo corta sozinho um pouco de detalhe e de nitidez, e devolve quando há folga.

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

O servidor das frases livres é publicado pela Vercel, ligada a este repositório (`vercel.json` e `npm run servidor`, que monta uma função só). A chave fica no painel da Vercel, como variável de ambiente `ANTHROPIC_API_KEY`, nunca no código. O endereço dele vai em `src/ia/endereco.ts`.

## Arquitetura (resumo)

```
src/
├─ shared/   código usado pelo worker e pela tela: gerador aleatório com semente, ruído, tipos, protocolo
├─ sim/      simulação dentro de um Web Worker (fonte da verdade do mundo)
│  ├─ mundo/    terreno, navegação, recursos, animais, construções, trilhas
│  ├─ pessoas/  dados das pessoas (arrays tipados), traços, aparência, nomes
│  ├─ cultura/  crenças, conhecimentos, descobertas e influência social
│  ├─ multidao/ quem vive longe da câmera, em resumo
│  ├─ social/   grupos, líderes, alianças, aldeias, trocas, guerras, diário de acontecimentos
│  └─ ia/       contexto (o que cada um percebe), movimento e as ações (ia/acoes)
├─ render/   three.js: cena, terreno, cenário instanciado, câmera
├─ ideias/   gramática das ideias (ações, alvos, forças, detalhes, prontas) e a busca da lupa
├─ ia/       frases livres: descrição da pessoa, pedido ao servidor e conferência da resposta
├─ ui/       interface em HTML/CSS por cima do canvas
└─ pwa.ts    service worker e aviso de nova versão
```

- A simulação roda num **Web Worker** e é **determinística**: mesma semente, mesmo mundo. Ela usa um gerador próprio (sfc32) e nunca `Math.random` (o ESLint bloqueia).
- O worker manda para a tela só o necessário, em arrays tipados transferíveis.
- **Ticks fixos** de 0,1 s de jogo (10 por segundo em 1x). Acima de 20x e no "+1 ano", cada tick vale mais tempo para não travar o celular.
- **Pessoas em arrays tipados** (estrutura de arrays): posição, necessidades, ação. Nomes e aparência ficam em objetos comuns.
- **IA por utilidade:** cada uma das 65 ações (em `sim/ia/acoes`) sabe pontuar o quanto a pessoa quer fazê-la agora, a partir de necessidades, emoções, traços, crenças, relações e do que ela percebe em volta (`Contexto`). A escolha é um sorteio "softmax": pessoas impulsivas são mais imprevisíveis. Ações "imitáveis" ficam mais prováveis quando muita gente perto está fazendo. Nada é roteirizado: guerras, roubos e alianças surgem dessas regras.
- Cada ação tem um ajuste de peso por pessoa (`pesoAcao`), recalculado todo dia a partir das ideias em que a pessoa acredita (`sim/cultura/ideias.ts`).
- **Ideias:** as partes ficam em `src/ideias/` como dados escritos à mão, com efeitos numa mini-linguagem (`c:FogoSagrado+0.3 a:FazerFogo-0.2 k:Agricultura t:Coragem+0.05`) validada pelos testes. A busca (`ideias/busca.ts`) indexa cada palavra das partes e combina só as melhores; a tela manda ao worker só a escolha (índices), e o worker resolve os efeitos.
- **Frases livres:** `ia/julgamento.ts` descreve a pessoa e confere tudo o que volta: só nomes conhecidos valem, e a intensidade vem em palavras ("mais", "muito_mais") que o jogo converte em números. As instruções e o formato da resposta ficam em `servidor/instrucoes.ts`, para a chave só servir ao jogo. O resultado chega ao worker como uma ideia já resolvida (`plantarResolvida`).
- **Movimento:** para água e acampamentos, **campos de fluxo** (Dijkstra a partir dos destinos, calculado uma vez); para os outros destinos, desvio simples de obstáculos. **Grades espaciais** acham a fruta mais próxima e os vizinhos de cada pessoa rápido.
- **Desenho das pessoas:** um único `InstancedMesh` com balanço de pernas e braços no shader; de longe, viram pontinhos; quem está fora da câmera não é desenhado.
- O terreno é uma grade de 257 × 257 vértices cobrindo 1,6 km × 1,6 km: forma geral (ilha/vale/litoral) + ruído simplex fractal + cristas, depois o lago e o rio são escavados e cada vértice recebe um bioma.

### Como a gente vive no globo

- A simulação usa metros do mapa (x para leste, z para sul) e mede distâncias por `sim/mundo/geo.ts`, que corrige o estreitamento perto dos polos e a emenda do mapa. Nos mapas antigos ele não muda nada.
- `sim/mundo/terra-*.ts` calculam chão, água, caminhos, plantas e trilhas aos pedaços, só onde alguém está.
- A tela monta a cena em volta de um ponto do globo (`terra/ancora.ts`), que só muda quando a câmera anda uns 220 m. Pessoas, bichos e casas usam x, y e z comuns, como num mapa plano.

### Como o salvamento funciona

`src/sim/salvar.ts` tira uma "foto" só do que muda: pessoas, grupos, crenças, construções, animais, quem vive longe, diário, estatísticas e o estado do gerador de números aleatórios. Terreno, cenário e caminhos são refeitos pela semente. Ao abrir, um mundo novo é criado com a mesma configuração e a foto é aplicada por cima. Um teste garante que o mundo aberto continua idêntico ao que nunca foi salvo.

**Cuidado ao mudar o jogo:** os mundos salvos dependem de o gerador de terreno dar sempre o mesmo resultado para a mesma semente. Ações, conhecimentos e traços novos devem entrar no **fim** das listas, para não embaralhar os mundos antigos.

## Dados da Terra

Os arquivos de `public/terra` são feitos por `scripts/terra/assar.py` a partir de:

- Litoral, lagos e rios: [Natural Earth](https://www.naturalearthdata.com/) 1:10m (domínio público).
- Relevo: [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) (Mapzen/Tilezen), com dados de SRTM, GMTED2010 e ETOPO1, entre outros.
- Clima: Beck et al. (2018), _Present and future Köppen-Geiger climate classification maps at 1-km resolution_, Scientific Data (CC BY 4.0), reduzido e recortado.
- Cor do chão: Blue Marble, NASA (domínio público), sem a neve de inverno.
- Lua: foto de `examples/textures/planets` do [three.js](https://github.com/mrdoob/three.js) (repositório MIT).
