/**
 * Os sons do mundo, feitos na hora por código (Web Audio), sem arquivos: vento, água, chuva, fogo,
 * bichos, grilos, passarinhos, vozes e trovões. O que se ouve depende de onde a câmera está: de
 * longe, só vento e mar; de perto, a vida do acampamento.
 */

/** O que a câmera tem em volta (0 a 1, menos onde diz outra coisa). */
export interface Arredores {
  /** Distância da câmera até o ponto que ela olha (m). */
  dist: number;
  /** Quanto é dia. */
  dia: number;
  agua: number;
  /** O fogo aceso mais perto (0 = nenhum por perto). */
  fogo: number;
  /** Pessoas acordadas perto do centro. */
  pessoas: number;
  /** Bichos perto do centro, por espécie. */
  bichos: [cervo: number, javali: number, mamute: number, cabra: number];
  chuva: number;
  /** O tempo do mundo está correndo? */
  correndo: boolean;
}

const limitar = (v: number) => Math.min(1, Math.max(0, v));
/** Sorteio só de enfeite (a simulação nunca usa este). */
let semente = 20011;
const sorte = () => {
  semente = (semente * 16807) % 2147483647;
  return semente / 2147483647;
};
const entre = (a: number, b: number) => a + sorte() * (b - a);

/** Formantes das vogais (Hz): o que faz um zumbido parecer voz. */
const VOGAIS = [
  [730, 1090],
  [530, 1840],
  [390, 1990],
  [570, 840],
  [440, 1020],
];

export class Sons {
  private readonly saida: GainNode;
  private readonly ruido: AudioBuffer;
  private readonly vento: GainNode;
  private readonly filtroVento: BiquadFilterNode;
  private readonly agua: GainNode;
  private readonly chuva: GainNode;
  private readonly fogo: GainNode;
  private readonly grilos: GainNode;
  private proximo = { voz: 0, bicho: 0, passaro: 0, estalo: 0 };

  constructor(private readonly ctx: BaseAudioContext) {
    this.saida = ctx.createGain();
    this.saida.gain.value = 0;
    // Segura os picos (trovão em cima de chuva) para nunca estourar.
    const teto = ctx.createDynamicsCompressor();
    teto.threshold.value = -14;
    teto.ratio.value = 8;
    this.saida.connect(teto).connect(ctx.destination);
    this.ruido = this.criarRuido();

    this.filtroVento = this.filtro('lowpass', 380);
    this.vento = this.fundo(this.filtroVento, 0.35);
    this.ondular(this.filtroVento.frequency, 0.07, 160);
    const marulho = this.filtro('lowpass', 620);
    this.agua = this.fundo(marulho, 0.8);
    this.ondular(marulho.frequency, 0.13, 330);
    this.chuva = this.fundo(this.filtro('highpass', 1400), 1);
    this.fogo = this.fundo(this.filtro('bandpass', 480), 0.6);
    this.grilos = this.criarGrilos();
  }

  /** Volume geral (0 a 1), mudando sem estalo. */
  volume(v: number): void {
    this.saida.gain.setTargetAtTime(v, this.ctx.currentTime, 0.15);
  }

  // ---------- Fundo contínuo ----------

  private criarRuido(): AudioBuffer {
    const n = this.ctx.sampleRate * 4;
    const b = this.ctx.createBuffer(1, n, this.ctx.sampleRate);
    const d = b.getChannelData(0);
    for (let k = 0; k < n; k++) d[k] = sorte() * 2 - 1;
    return b;
  }

  private filtro(tipo: BiquadFilterType, freq: number, q = 0.7): BiquadFilterNode {
    const f = this.ctx.createBiquadFilter();
    f.type = tipo;
    f.frequency.value = freq;
    f.Q.value = q;
    return f;
  }

  /** Chiado sem fim passando por um filtro; o volume começa em zero. */
  private fundo(f: BiquadFilterNode, ritmo: number): GainNode {
    const s = this.ctx.createBufferSource();
    s.buffer = this.ruido;
    s.loop = true;
    s.playbackRate.value = ritmo;
    const g = this.ctx.createGain();
    g.gain.value = 0;
    s.connect(f).connect(g).connect(this.saida);
    s.start(0, entre(0, 3));
    return g;
  }

  /** Faz um parâmetro subir e descer devagar. */
  private ondular(p: AudioParam, hz: number, quanto: number): void {
    const o = this.ctx.createOscillator();
    o.frequency.value = hz;
    const g = this.ctx.createGain();
    g.gain.value = quanto;
    o.connect(g).connect(p);
    o.start();
  }

  private criarGrilos(): GainNode {
    const g = this.ctx.createGain();
    g.gain.value = 0;
    g.connect(this.saida);
    for (const [tom, ritmo, lado] of [
      [4300, 19, -0.6],
      [4750, 23, 0.5],
      [3900, 15, 0.1],
    ]) {
      const o = this.ctx.createOscillator();
      o.frequency.value = tom;
      const tremor = this.ctx.createGain();
      tremor.gain.value = 0.5;
      this.ondular(tremor.gain, ritmo, 0.5);
      const pausa = this.ctx.createGain();
      pausa.gain.value = 0.5;
      this.ondular(pausa.gain, 0.4 + sorte() * 0.5, 0.5);
      o.connect(tremor).connect(pausa).connect(this.lado(lado)).connect(g);
      o.start();
    }
    return g;
  }

  private lado(v: number): StereoPannerNode {
    const p = this.ctx.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, v));
    return p;
  }

  /** Ajusta o fundo e solta sons soltos (vozes, bichos). Chamar algumas vezes por segundo. */
  atualizar(a: Arredores): void {
    const t = this.ctx.currentTime;
    const perto = limitar(1 - (a.dist - 8) / 130);
    const alto = limitar(a.dist / 600);
    const ir = (g: GainNode, v: number) => g.gain.setTargetAtTime(v, t, 0.6);
    ir(this.vento, 0.1 + alto * 0.28 + a.chuva * 0.16);
    ir(this.agua, a.agua * (0.1 + perto * 0.22));
    ir(this.chuva, a.chuva * (0.05 + perto * 0.07));
    ir(this.fogo, a.fogo * perto * 0.2);
    ir(this.grilos, limitar(0.5 - a.dia) * 2 * perto * 0.012 * (1 - a.chuva));
    if (!a.correndo) return;
    if (a.fogo * perto > 0.15 && t > this.proximo.estalo) {
      this.estalo(a.fogo * perto);
      this.proximo.estalo = t + entre(0.05, 0.5);
    }
    if (a.pessoas > 0 && perto > 0.2 && t > this.proximo.voz) {
      this.voz(perto * 0.09 * entre(0.5, 1));
      // Quanto mais gente, mais conversa; de noite, quase silêncio.
      this.proximo.voz = t + entre(1.5, 7) / Math.min(4, 0.4 + a.pessoas * 0.25) / (0.3 + a.dia * 0.7);
    }
    if (a.dia > 0.5 && a.chuva < 0.2 && perto > 0.05 && t > this.proximo.passaro) {
      this.passaro(perto * 0.035);
      this.proximo.passaro = t + entre(1.5, 8);
    }
    if (perto > 0.1 && t > this.proximo.bicho) {
      const quais = a.bichos.map((n, k) => (n > 0 ? k : -1)).filter((k) => k >= 0);
      if (quais.length) this.bicho(quais[Math.floor(sorte() * quais.length)], perto);
      this.proximo.bicho = t + entre(5, 16);
    }
  }

  // ---------- Sons soltos ----------

  /** Volume que sobe e desce: ataque, sustentação e queda (s). */
  private envelope(t: number, pico: number, ataque: number, dura: number, queda: number): GainNode {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, pico), t + ataque);
    g.gain.setValueAtTime(Math.max(0.0002, pico), t + ataque + dura);
    g.gain.exponentialRampToValueAtTime(0.0001, t + ataque + dura + queda);
    return g;
  }

  private sopro(t: number, dura: number, ritmo = 1): AudioBufferSourceNode {
    const s = this.ctx.createBufferSource();
    s.buffer = this.ruido;
    s.loop = true;
    s.playbackRate.value = ritmo;
    s.start(t, entre(0, 3));
    s.stop(t + dura);
    return s;
  }

  private tom(tipo: OscillatorType, t: number, dura: number, freqs: number[]): OscillatorNode {
    const o = this.ctx.createOscillator();
    o.type = tipo;
    o.frequency.setValueAtTime(freqs[0], t);
    freqs
      .slice(1)
      .forEach((f, k) =>
        o.frequency.exponentialRampToValueAtTime(f, t + (dura * (k + 1)) / (freqs.length - 1)),
      );
    o.start(t);
    o.stop(t + dura + 0.05);
    return o;
  }

  private estalo(forca: number): void {
    const t = this.ctx.currentTime;
    this.sopro(t, 0.06, entre(1, 2))
      .connect(this.filtro('bandpass', entre(1500, 4200), 2))
      .connect(this.envelope(t, forca * entre(0.1, 0.45), 0.002, 0.002, entre(0.01, 0.04)))
      .connect(this.saida);
  }

  /** Uma frase numa língua que ninguém conhece: sílabas com vogais trocando. */
  voz(volume: number): void {
    const tipo = sorte();
    const grave = tipo < 0.45 ? entre(95, 135) : tipo < 0.85 ? entre(175, 230) : entre(260, 330);
    const silabas = Math.floor(entre(2, 7));
    const passo = entre(0.13, 0.2);
    const t0 = this.ctx.currentTime + 0.02;
    const dura = silabas * passo + 0.1;
    const o = this.tom('sawtooth', t0, dura, [grave * 1.08, grave * entre(1, 1.2), grave * 0.86]);
    const saida = this.ctx.createGain();
    saida.gain.value = 1;
    saida
      .connect(this.filtro('lowpass', 2600))
      .connect(this.lado(entre(-0.7, 0.7)))
      .connect(this.saida);
    const f1 = this.filtro('bandpass', 500, 6);
    const f2 = this.filtro('bandpass', 1500, 9);
    const boca = this.ctx.createGain();
    boca.gain.setValueAtTime(0.0001, t0);
    for (let k = 0; k < silabas; k++) {
      const t = t0 + k * passo;
      const v = VOGAIS[Math.floor(sorte() * VOGAIS.length)];
      f1.frequency.setTargetAtTime(v[0], t, 0.025);
      f2.frequency.setTargetAtTime(v[1], t, 0.025);
      boca.gain.setTargetAtTime(volume * 3 * entre(0.7, 1), t, 0.018);
      boca.gain.setTargetAtTime(0.0001, t + passo * 0.68, 0.02);
    }
    o.connect(f1).connect(boca);
    o.connect(f2).connect(boca);
    boca.connect(saida);
  }

  private passaro(volume: number): void {
    const t0 = this.ctx.currentTime + 0.02;
    const base = entre(2300, 3900);
    const lado = this.lado(entre(-0.9, 0.9));
    lado.connect(this.saida);
    const n = Math.floor(entre(2, 6));
    const sobe = entre(0.75, 1.35);
    for (let k = 0; k < n; k++) {
      const t = t0 + k * entre(0.11, 0.16);
      this.tom('sine', t, 0.08, [base, base * sobe, base * entre(0.9, 1.1)])
        .connect(this.envelope(t, volume, 0.012, 0.02, 0.05))
        .connect(lado);
    }
  }

  /** 0 cervo (bramido), 1 javali (ronco), 2 mamute (trombeta), 3 cabra (balido). */
  bicho(especie: number, perto: number): void {
    const t = this.ctx.currentTime + 0.02;
    const lado = this.lado(entre(-0.7, 0.7));
    lado.connect(this.saida);
    if (especie === 1) {
      for (let k = 0; k < Math.floor(entre(2, 5)); k++) {
        const tk = t + k * entre(0.16, 0.26);
        this.tom('sawtooth', tk, 0.13, [entre(75, 95), 60])
          .connect(this.filtro('lowpass', 520, 3))
          .connect(this.envelope(tk, 0.22 * perto, 0.015, 0.05, 0.07))
          .connect(lado);
      }
      return;
    }
    if (especie === 3) {
      // Balido: um tom só, tremido.
      const dura = entre(0.5, 0.8);
      const voz = this.tom('sawtooth', t, dura, [entre(330, 390), 350, 300]);
      const treme = this.ctx.createGain();
      treme.gain.value = 0.6;
      const onda = this.ctx.createOscillator();
      const forca = this.ctx.createGain();
      onda.frequency.value = entre(9, 12);
      forca.gain.value = 0.4;
      onda.connect(forca).connect(treme.gain);
      onda.start(t);
      onda.stop(t + dura + 0.1);
      voz
        .connect(this.filtro('bandpass', 1100, 1.2))
        .connect(treme)
        .connect(this.envelope(t, 0.13 * perto, 0.04, dura - 0.2, 0.16))
        .connect(lado);
      return;
    }
    const mamute = especie === 2;
    const dura = mamute ? 1.2 : 0.9;
    const freqs = mamute ? [180, 420, 470, 250] : [210, 330, 300, 170];
    this.tom('sawtooth', t, dura, freqs)
      .connect(this.filtro('bandpass', mamute ? 850 : 620, 1.6))
      .connect(this.envelope(t, (mamute ? 0.3 : 0.14) * perto, 0.09, dura - 0.45, 0.35))
      .connect(lado);
  }

  /** Trovão: o estalo chega depois da luz, conforme a distância (m), e o ronco rola por segundos. */
  trovao(dist: number): void {
    const t = this.ctx.currentTime + Math.min(2.5, dist / 340);
    const forca = limitar(1.15 - dist / 1500);
    if (dist < 500)
      this.sopro(t, 0.4)
        .connect(this.filtro('highpass', 700))
        .connect(this.envelope(t, 0.7 * (1 - dist / 500), 0.004, 0.03, 0.3))
        .connect(this.saida);
    for (let k = 0; k < 4; k++) {
      const tk = t + k * entre(0.25, 0.6);
      this.sopro(tk, 3.2, 0.5)
        .connect(this.filtro('lowpass', entre(90, 190), 1))
        .connect(this.envelope(tk, forca * (1.5 - k * 0.3), 0.03, 0.25, entre(1.4, 2.6)))
        .connect(this.lado(entre(-0.5, 0.5)))
        .connect(this.saida);
    }
  }

  /** Som de um milagre (acorde que se abre) ou da praga (o mesmo, torto e grave). */
  milagre(tipo: 'cura' | 'fartura' | 'praga' | 'sinal'): void {
    const t0 = this.ctx.currentTime + 0.02;
    const notas = {
      cura: [392, 494, 587, 784],
      fartura: [294, 370, 440, 587],
      sinal: [147, 220, 294, 440, 659],
      praga: [73, 78, 110, 117],
    }[tipo];
    const longo = tipo === 'sinal' ? 6 : 2.2;
    notas.forEach((f, k) => {
      const t = t0 + k * (tipo === 'praga' ? 0.05 : 0.14);
      for (const desvio of [0.997, 1.004])
        this.tom(tipo === 'praga' ? 'sawtooth' : 'sine', t, longo + 1.2, [f * desvio, f * desvio])
          .connect(this.filtro('lowpass', tipo === 'praga' ? 420 : 3000))
          .connect(this.envelope(t, tipo === 'praga' ? 0.09 : 0.07, 0.25, longo * 0.3, longo * 0.7 + 0.6))
          .connect(this.saida);
    });
  }
}

/** Liga os sons ao navegador: só pode começar depois de um toque do jogador. */
export class Som {
  private ctx: AudioContext | null = null;
  private sons: Sons | null = null;
  private vol = 1;
  private ativo = false;

  /** Chamar dentro de um toque (ao entrar no mundo). */
  iniciar(): void {
    this.ativo = true;
    if (this.vol === 0) return;
    if (!this.ctx) {
      try {
        this.ctx = new AudioContext();
      } catch {
        return; // sem áudio neste aparelho: o jogo segue mudo
      }
      this.sons = new Sons(this.ctx);
    }
    void this.ctx.resume().catch(() => undefined);
    this.sons?.volume(this.vol);
  }

  /** Silêncio (menu inicial ou jogo minimizado). */
  parar(): void {
    this.ativo = false;
    this.sons?.volume(0);
    void this.ctx?.suspend().catch(() => undefined);
  }

  definirVolume(v: number): void {
    this.vol = v;
    if (!this.ativo) return;
    if (v === 0) {
      this.parar();
      this.ativo = true; // continua no mundo: volta a tocar se o volume subir
    } else this.iniciar();
  }

  /** Só devolve os sons se der para ouvir agora. */
  get tocando(): Sons | null {
    return this.ativo && this.vol > 0 && this.ctx?.state === 'running' ? this.sons : null;
  }
}
