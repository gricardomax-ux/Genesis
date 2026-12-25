import type { BuscaPessoas } from '../shared/protocolo';

/** Atalhos: [texto do botão, o que entra na busca]. */
const ATALHOS: [string, string][] = [
  ['Líderes', 'líder'],
  ['★ Marcados', 'marcado'],
  ['Mulheres', 'mulher'],
  ['Homens', 'homem'],
  ['Crianças', 'criança'],
  ['Mais velhos', 'mais velho'],
  ['Grávidas', 'grávida'],
  ['Doentes', 'doente'],
  ['Com fome', 'com fome'],
  ['Tristes', 'triste'],
  ['Corajosos', 'corajoso'],
  ['Agressivos', 'agressivo'],
  ['Inteligentes', 'inteligente'],
  ['Creem em Deus', 'acredita em deus'],
  ['Sabem plantar', 'sabe plantar'],
];

const escapar = (t: string) =>
  t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c);

/** A aba "Pessoas" da Sociedade: campo de busca, atalhos e a lista de quem foi achado. */
export class PaginaPessoas {
  readonly el = document.createElement('div');
  private readonly campo: HTMLInputElement;
  private readonly atalhos: HTMLElement;
  private readonly lista: HTMLElement;
  private html = '';

  constructor(private readonly buscar: (texto: string) => void) {
    this.el.className = 'pagina-pessoas';
    this.el.innerHTML = `<input type="search" class="busca-diario" placeholder="Nome, povo ou jeito (ex.: mulher corajosa)" aria-label="Procurar pessoas" enterkeyhint="search" autocomplete="off" autocapitalize="off" spellcheck="false" />
      <div class="chips">${ATALHOS.map(([n, t]) => `<button data-atalho="${t}">${n}</button>`).join('')}</div>
      <div data-lista><p class="nota">Carregando…</p></div>`;
    this.campo = this.el.querySelector('input')!;
    this.atalhos = this.el.querySelector('.chips')!;
    this.lista = this.el.querySelector('[data-lista]')!;
    this.campo.oninput = () => this.mudou();
    // O "buscar" do teclado do celular só fecha o teclado: a lista já está pronta.
    this.campo.onkeydown = (ev) => {
      if (ev.key === 'Enter') this.campo.blur();
    };
    this.atalhos.onclick = (ev) => {
      const t = (ev.target as HTMLElement).closest<HTMLElement>('[data-atalho]')?.dataset.atalho;
      if (!t) return;
      const partes = this.partes();
      this.campo.value = (partes.includes(t) ? partes.filter((x) => x !== t) : [...partes, t]).join(', ');
      this.mudou();
    };
  }

  private partes(): string[] {
    return this.campo.value
      .split(',')
      .map((x) => x.trim())
      .filter(Boolean);
  }

  private mudou(): void {
    const partes = this.partes();
    this.atalhos.querySelectorAll<HTMLElement>('[data-atalho]').forEach((b) => {
      const ligado = partes.includes(b.dataset.atalho!);
      b.classList.toggle('ativo', ligado);
      b.setAttribute('aria-pressed', String(ligado));
    });
    this.pedir();
  }

  pedir(): void {
    this.buscar(this.campo.value);
  }

  receber(r: BuscaPessoas): void {
    // Resposta de uma busca que já mudou.
    if (r.texto !== this.campo.value) return;
    const n = r.total;
    const contagem = `${n === 0 ? 'Ninguém' : n === 1 ? '1 pessoa' : `${n} pessoas`}${r.filtros.length ? ` · ${escapar(r.filtros.join(' + '))}` : ''}`;
    const itens = r.lista
      .map(
        (
          p,
        ) => `<button class="item achado" data-uid="${p.uid}"><span class="info"><span class="nome">${p.marcado ? '<span class="estrela">★</span> ' : ''}${escapar(p.nome)}${p.lider ? ' <span class="papel">Líder</span>' : ''}</span>
          <span class="quem">${p.sexo}, ${p.idade} ${p.idade === 1 ? 'ano' : 'anos'}${p.povo ? ` · ${escapar(p.povo)}` : ''}</span></span>${p.detalhes.length ? `<span class="porque">${escapar(p.detalhes.join(' · '))}</span>` : ''}</button>`,
      )
      .join('');
    const html = `<p class="nota contagem" role="status">${contagem}</p>${
      n
        ? `<div class="lista">${itens}</div>${n > r.lista.length ? `<p class="nota">Mostrando ${r.lista.length} de ${n}. Escreva mais para achar quem você quer.</p>` : ''}`
        : '<p class="nota">Tente o começo do nome, o povo, a idade (“mais de 40 anos”), o jeito (“teimoso”), o que sabe (“sabe pescar”) ou no que acredita.</p>'
    }${r.semNome ? `<p class="nota">Mais ${r.semNome.toLocaleString('pt-BR')} ${r.semNome === 1 ? 'pessoa vive' : 'pessoas vivem'} longe e você ainda não viu. Chegue perto para conhecer.</p>` : ''}`;
    // Atualiza ao vivo, mas só se mudou: refazer a lista à toa engoliria um toque.
    if (html === this.html) return;
    this.html = html;
    this.lista.innerHTML = html;
  }
}
