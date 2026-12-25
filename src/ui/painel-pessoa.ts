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
  /** Entra no corpo da pessoa. */
  encarnar: (uid: number) => void;
  /** Nascer como o bebê desta grávida. */
  nascer: (mae: number) => void;
  /** Abre a lupa para plantar uma ideia nesta pessoa. */
  plantarIdeia: () => void;
  /** Deus muda a mente: traços (0 a 1) e crenças (-1 a 1). */
  editarMente: (uid: number, tracos: [number, number][], crencas: [number, number][]) => void;
}

function rotuloCrenca(v: number): string {
  if (v > 0.6) return 'acredita muito';
  if (v > 0.15) return 'acredita';
  if (v >= -0.15) return 'tanto faz';
  if (v >= -0.6) return 'rejeita';
  return 'rejeita muito';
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
  /** Modo de edição da mente (controles deslizantes na aba Mente). */
  private editando = false;
  /** O conteúdo de edição já está na tela (não redesenha enquanto o jogador mexe). */
  private edicaoNaTela = 0;
  uid = 0;

  constructor(private readonly acoes: AcoesPainel) {
    this.el.className = 'folha';
    this.el.innerHTML = `
      <button class="folha-alca" aria-label="Recolher ou expandir"><span></span></button>
      <div class="folha-topo">
        <div class="folha-titulo"><div class="nome" data-nome></div><div class="sub" data-sub></div></div>
        <button data-ideia aria-label="Plantar ideia" title="Plantar ideia">💡</button>
        <button data-marcar aria-label="Marcar com estrela">☆</button>
        <button data-fechar aria-label="Fechar">✕</button>
      </div>
      <div class="folha-acoes"><button data-seguir>Seguir</button><button data-encarnar>Encarnar</button><button data-nascer hidden>Nascer dela</button></div>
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
    this.el.querySelector<HTMLButtonElement>('[data-encarnar]')!.onclick = () =>
      this.uid && this.acoes.encarnar(this.uid);
    this.el.querySelector<HTMLButtonElement>('[data-nascer]')!.onclick = () =>
      this.uid && this.acoes.nascer(this.uid);
    const botaoSeguir = this.el.querySelector<HTMLButtonElement>('[data-seguir]')!;
    botaoSeguir.onclick = () => {
      this.definirSeguindo(!this.seguindo);
      this.acoes.seguir(this.seguindo);
    };
    this.el.querySelectorAll<HTMLButtonElement>('[data-aba]').forEach((b) => {
      b.onclick = () => {
        this.aba = b.dataset.aba as Aba;
        this.edicaoNaTela = 0;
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
      this.editando = false;
      this.edicaoNaTela = 0;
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
    this.el.querySelector<HTMLButtonElement>('[data-nascer]')!.hidden = !d?.gravida;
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
    sub.textContent = `${d.sexo}, ${d.idade} ${d.idade === 1 ? 'ano' : 'anos'}${d.oficio ? ` · ${d.oficio}` : ''} · ${d.bando}${d.lider ? ' (líder)' : ''}${filhos}`;
    // Editando a mente: mantém os controles parados enquanto o jogador mexe.
    if (this.aba === 'mente' && this.editando) {
      if (this.edicaoNaTela !== d.uid) this.montarEdicao(conteudo, d);
      return;
    }
    this.edicaoNaTela = 0;
    const rolagem = conteudo.scrollTop;
    conteudo.innerHTML = this.conteudo(d);
    conteudo.scrollTop = rolagem;
    conteudo.querySelector<HTMLButtonElement>('[data-editar]')?.addEventListener('click', () => {
      this.editando = true;
      this.render();
    });
    conteudo.querySelectorAll<HTMLElement>('[data-uid]').forEach((el) => {
      el.onclick = () => this.acoes.selecionar(Number(el.dataset.uid));
    });
  }

  /** Aba Mente em modo de edição: um controle para cada crença e cada traço. */
  private montarEdicao(conteudo: HTMLElement, d: DetalhesPessoa): void {
    this.edicaoNaTela = d.uid;
    const crencas = d.crencas.length
      ? d.crencas
          .map(
            (c) => `<div class="editar-linha crenca">
              <span class="texto">${escapar(c.texto)}</span>
              <input type="range" min="-100" max="100" step="1" value="${Math.round(c.forca * 100)}" data-crenca="${c.id}" aria-label="${escapar(c.texto)}" />
              <span class="num" data-rotulo>${rotuloCrenca(c.forca)}</span></div>`,
          )
          .join('')
      : '<p class="vazio">Sem crenças. Use a 💡 para plantar uma ideia.</p>';
    const grupos: Record<string, string[]> = {};
    d.tracos.forEach((v, t) => {
      const def = TRACOS[t];
      (grupos[def.grupo] ??= []).push(`<div class="editar-linha">
        <span class="texto">${def.nome}</span>
        <input type="range" min="0" max="100" step="1" value="${Math.round(v * 100)}" data-traco="${t}" aria-label="${def.nome}" />
        <span class="num" data-rotulo>${Math.round(v * 100)}</span></div>`);
    });
    conteudo.innerHTML = `
      <div class="aviso-divino">Você está mexendo na mente de ${escapar(d.nome)}. Ela não sabe por que, mas vai sentir e agir diferente.</div>
      <button class="botao-divino" data-pronto>Pronto</button>
      <h3>Crenças</h3>${crencas}
      ${Object.entries(grupos)
        .map(
          ([g, linhas]) =>
            `<h3>Personalidade: ${g === 'Sombrios' ? 'lado sombrio' : g === 'Outros' ? 'outros traços' : g}</h3>${linhas.join('')}`,
        )
        .join('')}`;
    conteudo.scrollTop = 0;
    conteudo.querySelector<HTMLButtonElement>('[data-pronto]')!.onclick = () => {
      this.editando = false;
      this.edicaoNaTela = 0;
      this.render();
    };
    conteudo.querySelectorAll<HTMLInputElement>('input[type=range]').forEach((inp) => {
      const rotulo = inp.parentElement!.querySelector<HTMLElement>('[data-rotulo]')!;
      const valor = () => Number(inp.value) / 100;
      inp.oninput = () => {
        rotulo.textContent = inp.dataset.crenca !== undefined ? rotuloCrenca(valor()) : inp.value;
      };
      inp.onchange = () => {
        if (inp.dataset.crenca !== undefined)
          this.acoes.editarMente(this.uid, [], [[Number(inp.dataset.crenca), valor()]]);
        else this.acoes.editarMente(this.uid, [[Number(inp.dataset.traco), valor()]], []);
      };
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
        if (d.mestre) info.push(`Aprendiz de ${escapar(d.mestre)}`);
        if (d.ferramenta !== 'Nenhuma') info.push(d.ferramenta);
        if (d.tem.length) info.push(`Para trocar: ${escapar(d.tem.join(', '))}`);
        if (d.divida) info.push(`Deve a ${escapar(d.divida)}`);
        if (!d.lider && d.liderNome) info.push(`Líder: ${escapar(d.liderNome)}`);
        if (d.lider) info.push('Líder do bando');
        if (d.devoto) info.push('Jurou obedecer a você');
        if (d.objetivoBando) info.push(`Bando unido para ${escapar(d.objetivoBando)}`);
        else if (!d.liderNome && !d.lider) info.push('Família sem líder');
        return `
          <div class="acao-atual">${escapar(d.acao)}</div>
          <div class="pensamento">“${escapar(d.pensamento)}”</div>
          ${d.ordem ? `<div class="ordem"><b>Sua ordem:</b> “${escapar(d.ordem.texto)}”<span>${escapar(d.ordem.situacao)}</span>${d.ordem.licao ? `<span class="licao">${escapar(d.ordem.licao)}</span>` : ''}</div>` : ''}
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
          <button class="botao-divino" data-editar>✋ Mexer na mente de ${escapar(d.nome)}</button>
          <h3>Emoções</h3><div class="barras">${emo}</div>
          <h3>Outras necessidades</h3><div class="barras">${nec}</div>
          <h3>Crenças</h3>${crencas}
          <h3>Sabe fazer</h3>${saberes}
          ${d.costumes.segue.length ? `<h3>Costumes que segue</h3><div class="etiquetas">${d.costumes.segue.map((c) => `<span>${escapar(c)}</span>`).join('')}</div>` : ''}
          ${d.costumes.recusa.length ? `<h3>Costumes que recusa</h3><ul class="provas">${d.costumes.recusa.map((c) => `<li><b>${escapar(c.nome)}.</b> “${escapar(c.motivo)}”</li>`).join('')}</ul>` : ''}
          ${d.provas.length ? `<h3>O povo testou e viu</h3><ul class="provas">${d.provas.map((t) => `<li>${escapar(t)}</li>`).join('')}</ul>` : ''}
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
