/** Ícones SVG em linha (traço simples), para não depender de arquivos externos. */
const svg = (corpo: string) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${corpo}</svg>`;

export const ICONES = {
  lupa: svg('<circle cx="11" cy="11" r="7"/><path d="m20 20-4.2-4.2"/>'),
  poder: svg('<path d="M13 2 5 13.5h6L10 22l9-12.5h-6.5z"/>'),
  estrela: svg('<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>'),
  grafico: svg('<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'),
  diario: svg('<path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z"/><path d="M5 17a3 3 0 0 1 3-3h11"/>'),
  camadas: svg('<path d="m12 3 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/>'),
  menu: svg('<path d="M4 6h16M4 12h16M4 18h16"/>'),
};
