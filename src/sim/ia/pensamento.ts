import { Acao, Fase } from '../pessoas/pessoas';

/** Frases do "pensamento" atual, em primeira pessoa. Escolhidas de forma estável pelo uid. */
const FRASES: Record<number, { indo: string[]; fazendo: string[] }> = {
  [Acao.Descansar]: {
    indo: ['Vou ficar um pouco por aqui.'],
    fazendo: [
      'Que dia tranquilo.',
      'Só quero descansar um pouco.',
      'O vento está bom hoje.',
      'Fico olhando o céu.',
    ],
  },
  [Acao.Vagar]: {
    indo: [
      'Vou dar uma volta por aí.',
      'O que será que tem pra lá?',
      'Vou ver o que encontro.',
      'Preciso andar um pouco.',
    ],
    fazendo: ['Vou dar uma volta por aí.'],
  },
  [Acao.Comer]: {
    indo: [
      'Estou com fome. Aquela árvore deve ter frutas.',
      'Minha barriga ronca... vou buscar frutas.',
      'Vi frutas maduras por ali.',
    ],
    fazendo: ['Hmm, frutas doces.', 'Que bom comer.', 'Essas frutas estão maduras.'],
  },
  [Acao.Forragear]: {
    indo: ['Não acho frutas por perto... vou procurar raízes.', 'Vou cavar raízes e catar folhas.'],
    fazendo: ['Cavando raízes... não é muito, mas enche a barriga.', 'Achei umas folhas e raízes.'],
  },
  [Acao.Beber]: {
    indo: ['Estou com sede, vou até a água.', 'Minha boca está seca. Preciso beber.', 'Vou beber água.'],
    fazendo: ['Água fresca...', 'Ah, que alívio.'],
  },
  [Acao.Dormir]: {
    indo: [
      'Estou cansado, vou dormir perto do meu bando.',
      'Já está escuro, hora de voltar para junto dos outros.',
    ],
    fazendo: ['Zzz...', 'Zzz... (sonhando)', 'Zzz...'],
  },
};

export interface ContextoPensamento {
  acao: number;
  fase: number;
  uid: number;
  comida: number;
  agua: number;
  energia: number;
  saude: number;
  feminino: boolean;
}

export function gerarPensamento(c: ContextoPensamento): string {
  const grupo = FRASES[c.acao];
  if (!grupo) return '...';
  const lista = c.fase === Fase.Fazendo ? grupo.fazendo : grupo.indo;
  let frase = lista[c.uid % lista.length];
  if (c.feminino) frase = frase.replace('cansado', 'cansada');
  // Comentários extras quando algo está muito ruim.
  if (c.saude < 30) frase += ' Não estou me sentindo bem...';
  else if (c.acao !== Acao.Beber && c.agua < 20) frase += ' E que sede...';
  else if (c.acao !== Acao.Comer && c.acao !== Acao.Forragear && c.comida < 20) frase += ' E que fome...';
  return frase;
}

/** Nome da ação para a interface. */
export const NOME_ACAO: Record<number, [string, string]> = {
  [Acao.Descansar]: ['Descansando', 'Descansando'],
  [Acao.Vagar]: ['Explorando', 'Explorando'],
  [Acao.Comer]: ['Indo buscar frutas', 'Comendo frutas'],
  [Acao.Forragear]: ['Indo procurar raízes', 'Coletando raízes'],
  [Acao.Beber]: ['Indo beber água', 'Bebendo água'],
  [Acao.Dormir]: ['Voltando para dormir', 'Dormindo'],
};
