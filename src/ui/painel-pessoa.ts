import type { DetalhesPessoa } from '../shared/protocolo';

import { NOMES_NECESSIDADES } from '../shared/protocolo';
import { TRACOS } from '../sim/pessoas/tracos';

const ABAS = [
  ['resumo', 'Resumo'],
  ['mente', 'Mente'],
  ['relacoes', 'Relações'],
  ['memorias', 'Memórias'],
  ['historico', 'Histórico'],
] as const;
type Aba = (typeof ABAS)[number][0];

/** Cor de cada necessidade (mesma ordem de NOMES_NECESSIDADES). */
const CORES_NECESSIDADE = [
  '#e0a24a',
  '#5aa9d6',
  '#b9a6e6',
  '#7cc46a',
  '#e8774a',
  '#9fb3c8',
  '#e6a0c4',
  '#e86a8a',
  '#e8d06a',
  '#a68ae0',
  '#6ad0c8',
];

const EMOCOES: [keyof DetalhesPessoa['emocoes'], string, string][] = [
  ['felicidade', 'Felicidade', '#f2c94c'],
  ['medo', 'Medo', '#9b8ec4'],
  ['raiva', 'Raiva', '#e05a4a'],
  ['tristeza', 'Tristeza', '#5a8fd6'],
];

function barra(rotulo: string, v: number, cor: string, alerta = false): string {
  const n = Math.round(v);
  return `<div class="barra${alerta ? ' alerta' : ''}"><span class="rotulo">${rotulo}</span>
    <span class="trilho"><span class="valor" style="width:${Math.max(0, Math.min(100, n))}%;background:${cor}"></span></span>
    <span class="num">${n}</span></div>`;
}

/** Barra de -1 a 1 com o zero no meio (afeto, crenças). */
function barraDupla(v: number): string {
  const n = Math.max(-1, Math.min(1, v));
  const largura = Math.abs(n) * 50;
  const inicio = n >= 0 ? 50 : 50 - largura;
  const cor = n >= 0 ? '#7cc46a' : '#e05a4a';
  return `<span class="trilho duplo"><span class="valor" style="left:${inicio}%;width:${largura}%;background:${cor}"></span></span>`;
}

const escapar = (s: string) =>
  s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export interface AcoesPainel {
  seguir: (ligado: boolean) => void;
  fechar: () => void;
  /** Toque numa relação: seleciona essa pessoa. */
  selecionar: (uid: number) => void;
  /** Marca/desmarca a pessoa com estrela; devolve se ficou marcada. */
  marcar: (uid: number, nome: string) => boolean;
  estaMarcado: (uid: number) => boolean;
  /** Abre a lupa para plantar uma ideia nesta pessoa. */
  plantarIdeia: () => void;
}

/**
 * Folha deslizante de baixo para cima com o que se passa na cabeça da pessoa selecionada.
 * Toque na alça recolhe/expande.
 */
export class PainelPessoa {
  readonly el = document.createElement('div');
  private aba: Aba = 'resumo';
  private seguindo = false;
  private ultimo: DetalhesPessoa | null = null;
  uid = 0;

  constructor(private readonly acoes: AcoesPainel) {
    this.el.className = 'folha';
    this.el.innerHTML = `
      <button class="folha-alca" aria-label="Recolher ou expandir"><span></span></button>
      <div class="folha-topo">
        <div class="folha-titulo"><div class="nome" data-nome></div><div class="sub" data-sub></div></div>
        <button data-ideia aria-label="Plantar ideia" title="Plantar ideia">💡</button>
        <button data-marcar aria-label="Marcar com estrela">☆</button>
        <button data-seguir>Seguir</button>
        <button data-fechar aria-label="Fechar">✕</button>
      </div>
      <div class="abas">${ABAS.map(([id, nome]) => `<button data-aba="${id}">${nome}</button>`).join('')}</div>
      <div class="folha-conteudo" data-conteudo></div>`;
    this.el.querySelector<HTMLButtonElement>('.folha-alca')!.onclick = () =>
      this.el.classList.toggle('recolhida');
    this.el.querySelector<HTMLButtonElement>('[data-fechar]')!.onclick = () => this.acoes.fechar();
    this.el.querySelector<HTMLButtonElement>('[data-marcar]')!.onclick = () => {
      if (!this.uid) return;
      const nome = this.ultimo?.nome ?? '';
      this.acoes.marcar(this.uid, nome);
      this.mostrarMarca();
    };
    this.el.querySelector<HTMLButtonElement>('[data-ideia]')!.onclick = () => this.acoes.plantarIdeia();
    const botaoSeguir = this.el.querySelector<HTMLButtonElement>('[data-seguir]')!;
    botaoSeguir.onclick = () => {
      this.definirSeguindo(!this.seguindo);
      this.acoes.seguir(this.seguindo);
    };
    this.el.querySelectorAll<HTMLButtonElement>('[data-aba]').forEach((b) => {
      b.onclick = () => {
        this.aba = b.dataset.aba as Aba;
        this.render();
      };
    });
  }

  definirSeguindo(ligado: boolean): void {
    this.seguindo = ligado;
    const b = this.el.querySelector<HTMLButtonElement>('[data-seguir]')!;
    b.classList.toggle('ativo', ligado);
    b.textContent = ligado ? 'Seguindo' : 'Seguir';
  }

  abrir(uid: number): void {
    if (uid !== this.uid) {
      this.ultimo = null;
      this.definirSeguindo(false);
    }
    this.uid = uid;
    this.mostrarMarca();
    this.el.classList.add('aberta');
    this.el.classList.remove('recolhida');
    this.render();
  }

  private mostrarMarca(): void {
    const b = this.el.querySelector<HTMLButtonElement>('[data-marcar]')!;
    const marcado = this.uid !== 0 && this.acoes.estaMarcado(this.uid);
    b.textContent = marcado ? '★' : '☆';
    b.classList.toggle('marcado', marcado);
  }

  fechar(): void {
    this.el.classList.remove('aberta');
    this.uid = 0;
    this.definirSeguindo(false);
  }

  get aberto(): boolean {
    return this.el.classList.contains('aberta');
  }

  atualizar(d: DetalhesPessoa | null): void {
    this.ultimo = d;
    this.render();
  }

  private render(): void {
    const d = this.ultimo;
    this.el
      .querySelectorAll<HTMLButtonElement>('[data-aba]')
      .forEach((b) => b.classList.toggle('ativo', b.dataset.aba === this.aba));
    const nome = this.el.querySelector<HTMLElement>('[data-nome]')!;
    const sub = this.el.querySelector<HTMLElement>('[data-sub]')!;
    const conteudo = this.el.querySelector<HTMLElement>('[data-conteudo]')!;
    if (!d) {
      nome.textContent = this.uid ? '…' : '';
      sub.textContent = '';
      conteudo.innerHTML = '';
      return;
    }
    nome.textContent = d.nome;
    const filhos = d.filhos ? ` · ${d.filhos} ${d.filhos === 1 ? 'filho' : 'filhos'}` : '';
    sub.textContent = `${d.sexo}, ${d.idade} ${d.idade === 1 ? 'ano' : 'anos'} · ${d.bando}${d.lider ? ' (líder)' : ''}${filhos}`;
    const rolagem = conteudo.scrollTop;
    conteudo.innerHTML = this.conteudo(d);
    conteudo.scrollTop = rolagem;
    conteudo.querySelectorAll<HTMLElement>('[data-uid]').forEach((el) => {
      el.onclick = () => this.acoes.selecionar(Number(el.dataset.uid));
    });
  }

  private conteudo(d: DetalhesPessoa): string {
    switch (this.aba) {
      case 'resumo': {
        const nec = d.necessidades
          .slice(0, 5)
          .map((v, k) => barra(NOMES_NECESSIDADES[k], v, CORES_NECESSIDADE[k], v < 25))
          .join('');
        const info: string[] = [];
        if (d.parceiro) info.push(`${d.sexo === 'Mulher' ? 'Parceiro' : 'Parceira'}: ${escapar(d.parceiro)}`);
        if (d.gravida) info.push('Grávida');
        if (d.carregando > 0) info.push(`Carregando comida (${d.carregando})`);
        if (d.ferramenta !== 'Nenhuma') info.push(d.ferramenta);
        if (!d.lider && d.liderNome) info.push(`Líder: ${escapar(d.liderNome)}`);
        if (d.lider) info.push('Líder do bando');
        if (d.objetivoBando) info.push(`Bando unido para ${escapar(d.objetivoBando)}`);
        else if (!d.liderNome && !d.lider) info.push('Família sem líder');
        return `
          <div class="acao-atual">${escapar(d.acao)}</div>
          <div class="pensamento">“${escapar(d.pensamento)}”</div>
          <div class="barras">${nec}</div>
          ${info.length ? `<div class="etiquetas">${info.map((x) => `<span>${x}</span>`).join('')}</div>` : ''}`;
      }
      case 'mente': {
        const emo = EMOCOES.map(([k, r, c]) => barra(r, d.emocoes[k] * 100, c)).join('');
        const nec = d.necessidades
          .slice(5)
          .map((v, k) => barra(NOMES_NECESSIDADES[k + 5], v, CORES_NECESSIDADE[k + 5], v < 20))
          .join('');
        const grupos: Record<string, string[]> = {};
        d.tracos.forEach((v, t) => {
          const def = TRACOS[t];
          (grupos[def.grupo] ??= []).push(
            barra(def.nome, v * 100, def.grupo === 'Sombrios' ? '#c0504a' : '#8fb0d8'),
          );
        });
        const crencas = d.crencas.length
          ? d.crencas
              .map(
                (c) =>
                  `<div class="crenca"><span class="texto">${escapar(c.texto)}</span>${barraDupla(c.forca)}<span class="num">${c.forca > 0 ? 'acredita' : 'rejeita'}</span></div>`,
              )
              .join('')
          : '<p class="vazio">Sem crenças fortes.</p>';
        const saberes = d.conhecimentos.length
          ? `<div class="etiquetas">${d.conhecimentos.map((c) => `<span>${escapar(c)}</span>`).join('')}</div>`
          : '<p class="vazio">Ainda não sabe fazer nada especial.</p>';
        return `
          <h3>Emoções</h3><div class="barras">${emo}</div>
          <h3>Outras necessidades</h3><div class="barras">${nec}</div>
          <h3>Crenças</h3>${crencas}
          <h3>Sabe fazer</h3>${saberes}
          ${Object.entries(grupos)
            .map(
              ([g, linhas]) =>
                `<h3>Personalidade: ${g === 'Sombrios' ? 'lado sombrio' : g === 'Outros' ? 'outros traços' : g}</h3><div class="barras">${linhas.join('')}</div>`,
            )
            .join('')}`;
      }
      case 'relacoes': {
        if (!d.relacoes.length) return '<p class="vazio">Não conhece ninguém de verdade.</p>';
        return d.relacoes
          .map((r) => {
            const sentimento =
              r.medo > 0.5
                ? 'tem medo'
                : r.afeto > 0.6
                  ? 'ama'
                  : r.afeto > 0.25
                    ? 'gosta'
                    : r.afeto < -0.5
                      ? 'odeia'
                      : r.afeto < -0.15
                        ? 'não gosta'
                        : 'indiferente';
            return `<div class="relacao${r.vivo ? '' : ' morto'}"${r.vivo ? ` data-uid="${r.uid}"` : ''}>
              <div class="quem"><span class="nome">${escapar(r.nome)}${r.vivo ? '' : ' †'}</span>${r.papel ? `<span class="papel">${r.papel}</span>` : ''}</div>
              ${barraDupla(r.afeto)}<span class="sentimento">${sentimento}</span></div>`;
          })
          .join('');
      }
      case 'memorias':
        if (!d.memorias.length) return '<p class="vazio">Nenhuma lembrança marcante.</p>';
        return d.memorias
          .map(
            (m) =>
              `<div class="memoria" style="opacity:${0.45 + m.forca * 0.55}"><span class="quando">${m.quando}</span>${escapar(m.texto)}</div>`,
          )
          .join('');
      case 'historico':
        if (!d.historico.length) return '<p class="vazio">Nada registrado ainda.</p>';
        return d.historico.map((h) => `<div class="memoria">${escapar(h)}</div>`).join('');
    }
  }
}
