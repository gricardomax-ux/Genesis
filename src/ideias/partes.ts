/**
 * Partes da gramática das ideias: [ação] + [alvo] + [intensidade] + [modificador opcional].
 * Ex.: "Temer o fogo muito, só à noite".
 *
 * Tudo aqui é dado puro (sem a simulação), usado tanto pela tela (busca, construtor) quanto
 * pela simulação (efeito da ideia). Os nomes de ações, traços, crenças e conhecimentos são
 * mapeados para os enums da simulação em `nomes.ts`.
 */

export interface Intensidade {
  id: number;
  /** Como aparece no fim da frase: "temer o fogo muito". */
  texto: string;
  /** Força da ideia (0 a 1). */
  forca: number;
  sin?: string;
}

export const INTENSIDADES: Intensidade[] = [
  { id: 0, texto: 'levemente', forca: 0.15, sin: 'leve pouquinho' },
  { id: 1, texto: 'um pouco', forca: 0.3, sin: 'pouco' },
  { id: 2, texto: 'bastante', forca: 0.5, sin: 'bem' },
  { id: 3, texto: 'muito', forca: 0.65, sin: 'muito forte' },
  { id: 4, texto: 'profundamente', forca: 0.8, sin: 'fundo intensamente' },
  { id: 5, texto: 'obsessivamente', forca: 0.95, sin: 'obsessao obcecado' },
  { id: 6, texto: 'acima de tudo', forca: 1, sin: 'mais que tudo totalmente' },
];

/** Intensidade usada quando o jogador não escolhe. */
export const INTENSIDADE_PADRAO = 3;

/** Efeito de um modificador (somado ao efeito da ideia). Nomes resolvidos em nomes.ts. */
export interface Modificador {
  id: number;
  texto: string;
  sin?: string;
  /** Multiplica a força da ideia. */
  mult?: number;
  /** Quão fácil a ideia passa de pessoa para pessoa (1 = normal). */
  contagio?: number;
  /** Mini-linguagem de efeitos: "c:Espiritos+0.2 a:Ritual+0.1 t:Coragem+0.05". */
  efeito?: string;
}

const m = (texto: string, extra: Omit<Modificador, 'id' | 'texto'> = {}) => ({ texto, ...extra });

export const MODIFICADORES: Modificador[] = [
  m('e ensinem isso aos outros', {
    contagio: 2,
    efeito: 'a:Ensinar+0.15 a:Conversar+0.1',
    sin: 'espalhar contar ensinar',
  }),
  m('em segredo', { contagio: 0.4, efeito: 't:Desonestidade+0.03', sin: 'escondido' }),
  m('só à noite', { efeito: 'a:Ritual+0.05', sin: 'noite escuro' }),
  m('todo dia', { mult: 1.1, sin: 'sempre diariamente' }),
  m('quando estiverem com fome', { mult: 0.9, sin: 'fome faminto estiver' }),
  m('para agradar os espíritos', { efeito: 'c:Espiritos+0.2 a:Ritual+0.08', sin: 'espirito' }),
  m('custe o que custar', { mult: 1.2, efeito: 't:Coragem+0.04', sin: 'qualquer preco' }),
  m('e castiguem quem discordar', {
    contagio: 1.3,
    efeito: 'c:ViolenciaResolve+0.2 a:Ameacar+0.1',
    sin: 'castigar punir',
  }),
  m('a partir de hoje', { mult: 1.1, sin: 'agora hoje' }),
  m('como os antigos faziam', {
    efeito: 'c:RespeitarVelhos+0.15 t:Tradicao+0.04',
    sin: 'antepassados tradicao',
  }),
  m('junto com a família', { efeito: 'a:CuidarFilho+0.05', sin: 'familia parentes' }),
  m('junto com o grupo', { contagio: 1.3, efeito: 'c:TriboPrimeiro+0.1', sin: 'tribo bando todos' }),
  m('cada um sozinho', { contagio: 0.6, sin: 'solitario sozinho' }),
  m('para ser respeitado', { efeito: 't:Ambicao+0.04', sin: 'respeito status' }),
  m('para proteger as crianças', { efeito: 'a:Proteger+0.1 t:Protecao+0.03', sin: 'filhos criancas' }),
  m('em nome de Deus', { contagio: 1.2, efeito: 'c:Deus+0.2 c:CeuFala+0.1', sin: 'deus divino' }),
  m('até o fim da vida', { mult: 1.15, sin: 'sempre eterno' }),
  m('só no inverno', { mult: 0.9, sin: 'frio inverno' }),
  m('só no verão', { mult: 0.9, sin: 'calor verao' }),
  m('na lua cheia', { efeito: 'a:Ritual+0.06', sin: 'lua' }),
  m('quando o sol nascer', { efeito: 'a:Ritual+0.04', sin: 'manha amanhecer' }),
  m('cantando', { efeito: 'a:Ritual+0.05 a:Conversar+0.05', sin: 'canto musica' }),
  m('dançando', { efeito: 'a:Ritual+0.06', sin: 'danca' }),
  m('com medo', { mult: 0.9, efeito: 't:Neuroticismo+0.03', sin: 'medo' }),
  m('com alegria', { efeito: 't:Extroversao+0.02', sin: 'feliz alegre' }),
  m('sem contar a ninguém', { contagio: 0.3, sin: 'segredo calado' }),
  m('e convençam os amigos', { contagio: 1.7, efeito: 'a:Conversar+0.1', sin: 'amigos convencer' }),
  m('e desconfiem de quem não fizer o mesmo', {
    contagio: 1.2,
    efeito: 't:Desconfianca+0.04',
    sin: 'desconfiar',
  }),
  m('mesmo com dor', { mult: 1.1, efeito: 't:Coragem+0.03', sin: 'dor sofrer' }),
  m('para não morrer', { mult: 1.15, sin: 'sobreviver morte' }),
  m('para ter sorte na caça', { efeito: 'a:Cacar+0.08', sin: 'caca sorte' }),
  m('para chover', { efeito: 'a:Ritual+0.06 c:CeuFala+0.1', sin: 'chuva' }),
  m('pelos mortos', { efeito: 'c:EnterrarMortos+0.15 a:Enterrar+0.05', sin: 'mortos ancestrais' }),
  m('pelos filhos', { efeito: 'a:CuidarFilho+0.08', sin: 'filhos' }),
  m('e se orgulhem disso', { efeito: 't:Narcisismo+0.03', sin: 'orgulho orgulhar' }),
  m('sem pensar duas vezes', { mult: 1.1, efeito: 't:Impulsividade+0.04', sin: 'impulso' }),
  m('com calma', { mult: 0.95, efeito: 't:Paciencia+0.04', sin: 'paciencia devagar' }),
  m('na frente de todos', { contagio: 1.5, sin: 'publico todos' }),
  m('para agradar o líder', { efeito: 'a:SeguirLider+0.08', sin: 'chefe lider' }),
  m('contra a vontade do líder', { contagio: 1.1, efeito: 't:Conformismo-0.04', sin: 'rebelde contra' }),
  m('e dividir o que ganhar', {
    efeito: 'c:DividirComida+0.15 a:DividirComida+0.08',
    sin: 'dividir partilhar',
  }),
  m('quando ninguém estiver olhando', { contagio: 0.4, efeito: 't:Desonestidade+0.03', sin: 'escondido' }),
  m('em memória de quem morreu', { efeito: 'c:EnterrarMortos+0.1', sin: 'memoria saudade' }),
].map((x, id) => ({ id, ...x }));
