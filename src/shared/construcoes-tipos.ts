/** Construções que surgem conforme o que as pessoas fazem. */
export const enum TipoConstrucao {
  Fogueira = 0,
  Abrigo = 1,
  Cabana = 2,
  Cerca = 3,
  Totem = 4,
  Pintura = 5,
  Pilha = 6,
  Corpo = 7,
  Tumulo = 8,
  Roca = 9,
  Curral = 10,
  Casa = 11,
  Celeiro = 12,
  /** Onde o povo junta madeira, pedra, peles... */
  Deposito = 13,
  /** Algo sendo construído (`aux` diz o quê). */
  Obra = 14,
  /** Árvore derrubada, esperando ser levada aos pedaços. */
  ArvoreCaida = 15,
  /** O que sobrou de um bicho abatido: pele e ossos. */
  Carcaca = 16,
  /** Amarrada na margem; `valor` = uid de quem saiu com ela, `aux` = metros de água à frente. */
  Jangada = 17,
  /** `valor` = segundos que ainda fica aceso. */
  Forno = 18,
  /** Onde quem vive de um ofício trabalha e mostra o que fez: `aux` = que bem, `valor` = quantos. */
  Esteira = 19,
  Tear = 20,
  /** `aux` = quando moeram pela última vez. */
  Moenda = 21,
  Poco = 22,
  /** `valor` = uid de quem está puxando (também no arado). */
  Carrinho = 23,
  Arado = 24,
  /** Como a jangada. */
  Canoa = 25,
  // Daqui em diante, tudo sobre cada lugar está em shared/lugares.ts.
  Ferraria = 26,
  Escola = 27,
  Templo = 28,
  Moinho = 29,
  Mercado = 30,
  /** Em volta da cidade inteira, como a cerca. */
  Muralha = 31,
  Veleiro = 32,
  Sobrado = 33,
  Fonte = 34,
  CasaDeCura = 35,
  Vidraria = 36,
  Papelaria = 37,
  Tipografia = 38,
  Universidade = 39,
  Observatorio = 40,
  TorreDoRelogio = 41,
  Mina = 42,
  Siderurgica = 43,
  Fabrica = 44,
  Estacao = 45,
  Hospital = 46,
  Canhao = 47,
  Caravela = 48,
  Usina = 49,
  Poste = 50,
  TorreDePetroleo = 51,
  Posto = 52,
  Predio = 53,
  Antena = 54,
  Aeroporto = 55,
  UsinaNuclear = 56,
  CentroDeComputacao = 57,
  Plataforma = 58,
  ParqueSolar = 59,
  Loja = 60,
  Cimenteira = 61,
  Refinaria = 62,
}
