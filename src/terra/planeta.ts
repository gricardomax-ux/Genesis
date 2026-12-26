import * as THREE from 'three';
import { CameraControle } from '../render/camera-controle';
import type { Cena } from '../render/cena';
import type { Ceu } from '../render/ceu';
import { AMBIENTE } from '../render/texturas';
import { astros, horaSolar } from '../shared/astros';
import { calorDoClima, estacaoNoLugar } from '../sim/mundo/terra-lugar';
import type { TipoClima } from '../shared/poderes';
import { dataDoTempo, type DataMundo } from '../shared/calendario';
import { type Aterro, type Faixa, RAMPA } from '../shared/aterros';
import { Ancora } from './ancora';
import { baixarTerra, IMAGEM_LUA } from './baixar';
import { ChaoTerra } from './chao';
import { compactar, LARGURA, paraGlobo, paraMapa, Terra, type DadosTerra, type TerraCompacta } from './dados';
import { DetalhesTerra } from './detalhes';
import { encolhe, noGlobo, RAIO, referencia, Z_MAX } from './esfera';
import { DIST_LUA, Espaco } from './espaco';
import { Escolha } from './escolha';
import { materialTerra } from './material';
import { MatoTerra } from './mato';
import { LuzesDaTerra } from './luzes';
import { Nuvens } from './nuvens';

const ESPACO = new THREE.Color('#010103');
const HORIZONTE_DIA = new THREE.Color(0.43, 0.68, 0.86);
const HORIZONTE_POENTE = new THREE.Color(0.24, 0.17, 0.2);
const HORIZONTE_NOITE = new THREE.Color(0.012, 0.021, 0.052);
const BRANCO_SOL = new THREE.Color('#fff6e8');
const CLARAO = new THREE.Color('#dfe6ff');

/** Distância em que o globo inteiro cabe na tela, com uma folga. */
function distMundo(c: THREE.PerspectiveCamera): number {
  const meia = Math.atan(Math.tan((c.fov * Math.PI) / 360) * Math.min(1, c.aspect));
  return RAIO / Math.sin(meia * 0.84) - RAIO;
}

/** Daqui para cima a gente some, e a cena passa a acompanhar a câmera. */
export const LONGE_DO_CHAO = 1500;
/** Fora deste raio em volta da âncora (m), nada do povo é desenhado. */
const PERTO_DA_ANCORA = 2300;

type Lugar = [x: number, z: number, dist: number];

/** O planeta: a tela em que se escolhe onde o povo nasce, e o chão em que ele vive. */
export class Planeta {
  private readonly grupo = new THREE.Group();
  readonly camera: CameraControle;
  readonly ancora: Ancora;
  /** Há um lugar sendo escolhido na tela. */
  escolha: Escolha | null = null;
  visivel = false;
  private estavaPerto = false;
  /** Avisa que a cena foi montada em volta de outro ponto; a matriz leva o que já estava nela. */
  aoMudarAncora: (movimento: THREE.Matrix4) => void = () => undefined;
  aoTocar: (x: number, y: number) => void = () => undefined;
  /** Viagem suave da câmera: de onde até onde (x, z, distância), e quanto já andou. */
  private voo: { t: number; dura: number; de: Lugar; ate: Lugar; saltos: number } | null = null;

  static async abrir(cena: Cena, ceu: Ceu, aoAndar: (fracao: number) => void): Promise<Planeta> {
    const { dados, cor } = await baixarTerra(aoAndar);
    return new Planeta(cena, ceu, dados, cor);
  }

  /** Lugar no globo do ponto que a câmera mira. */
  private readonly alvo = new THREE.Matrix4();
  private readonly paraCena = new THREE.Matrix4();
  private readonly espaco = new Espaco(IMAGEM_LUA);
  /** Luz da Lua, para a noite vista do chão. */
  readonly nuvens = new Nuvens();
  readonly luzes = new LuzesDaTerra();
  private readonly luar = new THREE.DirectionalLight('#9fb4ff', 0);
  private readonly nuvem = new THREE.Color();
  private readonly globo: ReturnType<typeof materialTerra>['globo'];
  readonly terra: Terra;
  /** O mapa, como a simulação precisa dele. */
  readonly compacta: TerraCompacta;
  readonly detalhes: DetalhesTerra;
  private trilhas: THREE.DataTexture | null = null;
  private readonly chao: ChaoTerra;
  readonly mato: MatoTerra;

  private constructor(
    private readonly cena: Cena,
    private readonly ceu: Ceu,
    dados: DadosTerra,
    cor: Uint8ClampedArray,
  ) {
    const { material, globo } = materialTerra(dados, cor, cena.renderer.capabilities.maxTextureSize);
    this.compacta = compactar(dados);
    const terra = (this.terra = new Terra(this.compacta));
    this.ancora = new Ancora(terra);
    this.detalhes = new DetalhesTerra(terra, this.ancora);
    this.globo = globo;
    this.chao = new ChaoTerra(terra, material);
    this.mato = new MatoTerra(terra, (x, z) => this.detalhes.temCaverna(x, z));
    this.grupo.add(this.luar, this.espaco.grupo, this.chao.grupo, this.mato.grupo, this.detalhes.grupo);
    this.grupo.add(this.nuvens.malha, this.luzes.pontos);
    this.grupo.visible = false;
    cena.cena.add(this.grupo);
    this.camera = new CameraControle(cena.camera, cena.canvas, {
      limite: Z_MAX,
      altura: (x, z) => terra.altura(x, z),
      aoTocar: (x, y) => this.aoTocar(x, y),
      distMax: RAIO * 14,
      olharCeu: true,
      encolhe,
      volta: LARGURA,
      inclMin: (d) => 0.16 + 1.29 * THREE.MathUtils.smoothstep(d, 2500, 15000),
    });
    this.camera.ativa = false;
  }

  /** Entra em cena. */
  mostrar(): void {
    this.visivel = this.grupo.visible = this.camera.ativa = true;
    this.ceu.comEstrelas = false;
    this.ceu.definirMateriais([this.mato.material, this.mato.deperto]);
  }

  /** Sai de cena, sem jogar nada fora: baixar e montar a Terra demora. */
  esconder(): void {
    this.visivel = this.grupo.visible = this.camera.ativa = false;
    this.voo = null;
    this.camera.seguir = null;
    this.ceu.comEstrelas = true;
    this.definirTrilhas(null);
    this.detalhes.receber(new Float32Array(0));
    this.nuvens.receber(new Float32Array(0));
    this.fecharEscolha();
    const c = this.cena.camera;
    c.near = 1;
    c.far = 6000;
    c.updateProjectionMatrix();
  }

  /** Mostra o globo inteiro para escolher onde o povo nasce. */
  escolher(raiz: HTMLElement, aoNascer: (lat: number, lon: number) => void, aoSair: () => void): void {
    this.mostrar();
    this.escolha = new Escolha(this, aoNascer, aoSair);
    this.grupo.add(this.escolha.marca);
    raiz.append(this.escolha.el);
    this.aoTocar = (x, y) => {
      const p = this.pontoEm(x, y);
      if (p) this.escolha?.marcar(p[0], p[1]);
    };
    this.irPara(6, 32, distMundo(this.cena.camera));
    this.camera.inclinar(1.45);
    this.preparar(60);
  }

  fecharEscolha(): void {
    if (!this.escolha) return;
    this.grupo.remove(this.escolha.marca);
    this.escolha.el.remove();
    this.escolha = null;
  }

  /** Monta o chão do que está à vista antes de desenhar o primeiro quadro. */
  preparar(voltas: number): void {
    this.mirar(0);
    for (let k = 0; k < voltas; k++) {
      this.chao.atualizar(this.cena.camera.position, this.ancora.noGlobo, 50);
      if (!this.chao.pendentes) break;
    }
  }

  /** Desce (ou sobe) devagar até um lugar. */
  voar(x: number, z: number, dist: number, segundos: number): void {
    const c = this.camera.centro();
    this.camera.inclinar(0.75);
    this.voo = {
      t: 0,
      dura: segundos,
      de: [x - this.dx(c.x, x), c.z, c.dist],
      ate: [x, z, dist],
      saltos: this.camera.saltos,
    };
  }

  private dx(de: number, ate: number): number {
    const d = ate - de;
    return d - Math.round(d / LARGURA) * LARGURA;
  }

  private voarUmPouco(dt: number): void {
    const v = this.voo;
    if (!v) return;
    // Alguém tocou na tela ou mandou a câmera para outro lugar: o voo acaba.
    if (this.camera.tocada || this.camera.seguir || v.saltos !== this.camera.saltos) {
      this.voo = null;
      return;
    }
    v.t = Math.min(1, v.t + Math.min(dt, 0.05) / v.dura);
    const f = THREE.MathUtils.smootherstep(v.t, 0, 1);
    // Primeiro gira o globo até o lugar, enquanto desce.
    const lado = THREE.MathUtils.smoothstep(v.t, 0, 0.55);
    this.camera.posicionar(
      v.de[0] + (v.ate[0] - v.de[0]) * lado,
      v.de[1] + (v.ate[1] - v.de[1]) * lado,
      Math.exp(Math.log(v.de[2]) * (1 - f) + Math.log(v.ate[2]) * f),
    );
    v.saltos = this.camera.saltos;
    if (v.t >= 1) this.voo = null;
  }

  /** Move a câmera e, se preciso, monta a cena em volta de onde ela está. */
  private mirar(dt: number): void {
    this.voarUmPouco(dt);
    this.camera.atualizar(dt);
    const { x, z, dist } = this.camera.centro();
    const longe = Math.hypot(this.dx(this.ancora.x, x) * encolhe(z), z - this.ancora.z);
    const perto = dist <= LONGE_DO_CHAO;
    const chegou = perto && !this.estavaPerto;
    this.estavaPerto = perto;
    if (this.ancora.x === Infinity || chegou || longe > (perto ? 220 : 0.01)) {
      const m = this.ancora.mudar(x, z);
      if (perto) this.detalhes.remontar();
      this.aoMudarAncora(m);
    }
    // A câmera sai pronta em volta do ponto que ela mira: leva para a cena da âncora.
    referencia(x, z, 0, this.alvo);
    this.paraCena.multiplyMatrices(this.ancora.daqui, this.alvo);
    const c = this.cena.camera;
    c.position.x -= x;
    c.position.z -= z;
    c.position.applyMatrix4(this.paraCena);
    c.quaternion.premultiply(new THREE.Quaternion().setFromRotationMatrix(this.paraCena));
    c.updateMatrixWorld();
    const lat = -this.ancora.z / RAIO;
    this.globo.uNorte.value.set(0, Math.sin(lat), -Math.cos(lat));
  }

  /** Lugar do mapa embaixo de um ponto da tela. */
  pontoEm(xTela: number, yTela: number): [number, number] | null {
    const c = this.cena.camera;
    const { clientWidth: l, clientHeight: a } = this.cena.canvas;
    const dir = new THREE.Vector3((xTela / l) * 2 - 1, 1 - (yTela / a) * 2, 0.5)
      .unproject(c)
      .sub(c.position)
      .normalize();
    const p = c.position.clone();
    const centro = new THREE.Vector3(0, -RAIO, 0);
    // De cima para baixo: chega à casca das montanhas mais altas e anda até encostar no chão.
    const raio = new THREE.Ray(p, dir);
    if (p.distanceTo(centro) > RAIO + 175) {
      const q = raio.intersectSphere(new THREE.Sphere(centro, RAIO + 175), new THREE.Vector3());
      if (!q) return null;
      p.copy(q);
    }
    for (let k = 0; k < 600; k++) {
      const [x, z] = this.ancora.noMapa(p.x, p.y, p.z);
      const sobra = p.distanceTo(centro) - RAIO - this.terra.altura(x, z);
      if (sobra < 0.15) return [x, z];
      if (sobra > 180) return null;
      p.addScaledVector(dir, Math.max(0.1, sobra * 0.5));
    }
    return null;
  }

  /** Árvores em volta de um ponto do mapa: x, z, tamanho, planta. */
  arvoresPerto(x: number, z: number, raio: number): number[] {
    return this.mato.arvoresPerto(x, z, raio);
  }

  /** O povo cortou morros e aterrou baixadas: refaz o chão só onde ele mudou. */
  mexerNaTerra(lista: Aterro[], faixas: Faixa[]): boolean {
    const antes = this.aterros;
    const chave = (a: Aterro) => `${a.g}:${a.tipo}:${Math.round(a.x)}:${Math.round(a.z)}`;
    this.aterros = new Map(lista.map((a) => [chave(a), a]));
    const areas: [number, number, number][] = [];
    for (const [k, a] of new Map([...antes, ...this.aterros])) {
      const [v, n] = [antes.get(k), this.aterros.get(k)];
      if (v && n && v.raio === n.raio && v.h === n.h && v.quadras?.length === n.quadras?.length) continue;
      areas.push([a.x, a.z, Math.max(v?.raio ?? 0, n?.raio ?? 0) + (a.tipo < 0 ? RAMPA : 40)]);
    }
    // Das estradas, só os pedaços que mudaram de lugar ou de altura.
    const antigas = this.pernas;
    this.pernas = new Set();
    for (const { pts, h } of faixas)
      for (let k = 1; k < h.length; k++)
        this.pernas.add(
          [pts[k * 2 - 2], pts[k * 2 - 1], pts[k * 2], pts[k * 2 + 1], h[k - 1] * 4, h[k] * 4]
            .map(Math.round)
            .join(),
        );
    for (const [a, b] of [
      [antigas, this.pernas],
      [this.pernas, antigas],
    ])
      for (const p of a)
        if (!b.has(p)) {
          const [x, z] = p.split(',').map(Number);
          areas.push([x, z, 32]);
        }
    if (!areas.length) return false;
    this.terra.aterros.por(lista);
    this.terra.aterros.porFaixas(faixas);
    this.ancora.esquecer();
    this.chao.refazer(areas);
    this.mato.refazer();
    if (this.noChao) this.detalhes.remontar();
    return true;
  }
  private aterros = new Map<string, Aterro>();
  private pernas = new Set<string>();
  /** Falso até o primeiro piso do mundo aberto chegar. */
  aberto = false;

  /** O povo calçou estes círculos do mapa: a terra embaixo do piso se esconde. */
  calcar(areas: [number, number, number][], coberto: (x: number, z: number) => boolean): void {
    this.chao.coberto = coberto;
    if (areas.length) this.chao.refazer(areas);
    // Um mundo que acabou de abrir traz tudo de uma vez: melhor esperar um pouco do que ver morro na praça.
    this.chao.renovar(this.aberto ? 12 : 1500);
    this.aberto = true;
  }

  /** Está perto o bastante para a gente aparecer? */
  get noChao(): boolean {
    return this.camera.centro().dist < LONGE_DO_CHAO;
  }

  /** Troca, em cada linha de `campos` números, x e z do mapa pelos da cena; o que está longe sai ou vira `vazio`. */
  paraCenaPerto(
    dados: Float32Array,
    campos: number,
    onde: number,
    vazio?: number,
    alcance = PERTO_DA_ANCORA,
  ): Float32Array {
    const s = new Float32Array(dados.length);
    const v = new THREE.Vector3();
    const ex = encolhe(this.ancora.z);
    let n = 0;
    for (let k = 0; k < dados.length; k += campos) {
      const x = dados[k + onde];
      const z = dados[k + onde + 1];
      const perto =
        Math.abs(z - this.ancora.z) < alcance && Math.abs(this.dx(this.ancora.x, x)) * ex < alcance;
      if (!perto && vazio === undefined) continue;
      s.set(dados.subarray(k, k + campos), n);
      if (perto && !(vazio !== undefined && dados[k + 3] < 0)) {
        this.ancora.naCena(x, z, v);
        s[n + onde] = v.x;
        s[n + onde + 1] = v.z;
      } else s[n + 3] = vazio!;
      n += campos;
    }
    return vazio === undefined ? s.slice(0, n) : s;
  }

  /** As cidades iluminadas, em volta da âncora de agora. */
  acenderCidades(d: Float32Array): void {
    this.luzes.receber(d, (x, z, v) => this.ancora.naCena(x, z, v));
  }

  /** Um caminho do mapa nos lugares da cena; os pontos longe demais viram NaN. */
  caminhoNaCena(pts: number[], h: number[] = []): { pts: Float32Array; ys?: Float32Array } {
    const s = new Float32Array(pts.length).fill(NaN);
    const ys = h.length ? new Float32Array(h.length) : undefined;
    const v = new THREE.Vector3();
    const ex = encolhe(this.ancora.z);
    for (let k = 0; k < pts.length; k += 2) {
      const [x, z] = [pts[k], pts[k + 1]];
      if (Math.abs(z - this.ancora.z) > PERTO_DA_ANCORA) continue;
      if (Math.abs(this.dx(this.ancora.x, x)) * ex > PERTO_DA_ANCORA) continue;
      if (ys) {
        noGlobo(x, z, h[k / 2], v).applyMatrix4(this.ancora.daqui);
        ys[k / 2] = v.y;
      } else this.ancora.naCena(x, z, v);
      [s[k], s[k + 1]] = [v.x, v.z];
    }
    return { pts: s, ys };
  }

  /** Até onde, em volta da âncora, uma pessoa ainda aparece nesta altura da câmera. */
  get alcanceDaGente(): number {
    return Math.min(PERTO_DA_ANCORA, 900 + this.camera.centro().dist * 2);
  }

  /** Caminhos batidos em volta da câmera. */
  definirTrilhas(j: { dados: Uint8Array; x: number; z: number; lado: number } | null): void {
    this.trilhas?.dispose();
    this.trilhas = null;
    this.globo.uJanela.value.set(0, 0, 0);
    if (!j) return;
    const n = Math.sqrt(j.dados.length);
    const t = new THREE.DataTexture(j.dados as Uint8Array<ArrayBuffer>, n, n, THREE.RedFormat);
    t.magFilter = t.minFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    this.trilhas = this.globo.uTrilha.value = t;
    // O chão guarda x entre -40 e 40 km.
    this.globo.uJanela.value.set(j.x - Math.round(j.x / LARGURA) * LARGURA, j.z, 1 / j.lado);
  }

  /** Data onde a câmera está: o ano é o mesmo para todos, a hora e a estação são do lugar. */
  dataLocal(tempo: number): DataMundo {
    const { x, z } = this.camera.centro();
    const d = dataDoTempo(tempo);
    const hora = horaSolar(tempo, paraGlobo(x, z).lon);
    const minutos = Math.floor(hora * 60);
    return {
      ...d,
      estacao: estacaoNoLugar(d.estacao, this.terra.clima(x, z), z) as DataMundo['estacao'],
      hora: Math.floor(minutos / 60),
      minuto: minutos % 60,
    };
  }

  /** Fração do ano que dá cor às folhas daqui: nos trópicos elas não mudam. */
  private folhas(fracaoAno: number): number {
    const { x, z } = this.camera.centro();
    const clima = this.terra.clima(x, z);
    if (calorDoClima(clima) > 0 || clima === 0) return 0.18;
    return z > 0 ? (fracaoAno + 0.5) % 1 : fracaoAno;
  }

  irPara(lat: number, lon: number, dist: number): void {
    const { x, z } = paraMapa(lat, lon);
    this.camera.definirGiro(0);
    this.camera.inclinar(0.8);
    this.camera.posicionar(x, z, dist);
  }

  /** Para testes: levanta o olhar para o céu e gira. */
  olhar(cima: number, giro = 0): void {
    this.camera.definirGiro(giro);
    this.camera.levantar(cima);
  }

  /** Para testes: inclinação da câmera. */
  inclinar(v: number): void {
    this.camera.inclinar(v);
  }

  get pendentes(): number {
    return this.chao.pendentes;
  }

  /** Prepara a cena deste quadro. `tempo`: o do mundo, em segundos. */
  quadro(agora: number, dt: number, tempo: number, clima: TipoClima, clarao: number): void {
    const { cena } = this;
    this.mirar(dt);
    const { x, z, dist } = this.camera.centro();
    const c = cena.camera;
    c.near = THREE.MathUtils.clamp(dist * 0.03, 0.8, 400);
    // Longe o bastante para a Lua caber, esteja ela de que lado for.
    c.far = dist * 1.2 + DIST_LUA * 1.4;
    c.updateProjectionMatrix();
    AMBIENTE.uTempo.value = (agora / 1000) % 10000;
    // Do alto, o céu vira espaço.
    const alto = THREE.MathUtils.smoothstep(dist, 1800, 9000);
    this.ceu.definirClima(alto > 0.5 ? 'limpo' : clima, clarao, dt);
    const ceuAgora = astros(tempo);
    this.espaco.mirar(ceuAgora, this.ancora.noGlobo);
    const { sol, lua } = this.espaco;
    // O céu do lugar sai da altura do Sol ali, e não do relógio: no verão do norte o dia é mais longo.
    const h = Math.asin(THREE.MathUtils.clamp(sol.y, -1, 1)) / (2 * Math.PI);
    this.ceu.atualizar(sol.x > 0 ? 0.25 + h : 0.75 - h, this.folhas(dataDoTempo(tempo).fracaoAno));
    const nevoa = cena.cena.fog as THREE.Fog;
    // A névoa tem a cor do horizonte, para o chão sumir dentro do céu.
    nevoa.color.copy(HORIZONTE_NOITE).lerp(HORIZONTE_POENTE, THREE.MathUtils.smoothstep(sol.y, -0.2, 0.02));
    nevoa.color.lerp(HORIZONTE_DIA, THREE.MathUtils.smoothstep(sol.y, 0, 0.25));
    // Nuvens fechadas: céu e horizonte cinza, e se vê menos longe.
    const n = this.ceu.nublado * (1 - alto);
    this.nuvem.set('#5f6a74').multiplyScalar(0.1 + this.ceu.luzDia * 0.9);
    this.nuvem.lerp(CLARAO, clarao * 0.5);
    nevoa.color.lerp(this.nuvem, n * 0.85);
    nevoa.near = (700 + dist * 2) * (1 - n * 0.6);
    nevoa.far = (3600 + dist * 8) * (1 - n * 0.45);
    (cena.cena.background as THREE.Color).lerp(ESPACO, alto);
    this.globo.uAlto.value = alto;
    const claro = this.ceu.luzDia;
    const cheia = 0.5 - 0.5 * Math.cos(ceuAgora.fase * 2 * Math.PI);
    // Perto do chão a luz do Sol acaba quando ele se põe; do espaço, ela só vale para o lado do dia.
    cena.sol.position.copy(sol).multiplyScalar(600);
    if (sol.y < 0) cena.sol.color.set('#ffb37a');
    cena.sol.color.lerp(BRANCO_SOL, alto);
    cena.sol.intensity = 2.2 * (claro + (1 - claro) * alto) * (1 - n * 0.75);
    this.luar.position.copy(lua).multiplyScalar(600);
    this.luar.intensity =
      (1 - claro) *
      (1 - alto) *
      (0.12 + 0.6 * cheia) *
      THREE.MathUtils.smoothstep(lua.y, -0.02, 0.2) *
      (1 - n * 0.8);
    // O reflexo na água é do Sol ou, de noite, da Lua.
    const deLua = claro < 0.02 && alto < 0.05;
    AMBIENTE.uSol.value.copy(deLua ? lua : sol);
    AMBIENTE.uLuzSol.value
      .copy(deLua ? this.luar.color : cena.sol.color)
      .multiplyScalar((deLua ? this.luar.intensity : cena.sol.intensity) * 0.6);
    // No espaço não há céu para clarear o lado da noite.
    cena.ambiente.intensity *= 1 - alto * 0.9;
    cena.sol.intensity *= 1 + alto * 0.7;
    // De noite os olhos se acostumam: dá para ver o povo, e melhor ainda com a Lua no céu.
    const luaNoCeu = cheia * THREE.MathUtils.smoothstep(lua.y, -0.05, 0.2);
    cena.ambiente.intensity *= 1 + (1 - claro) * (1 - alto) * (0.9 + 0.35 * luaNoCeu);
    this.espaco.atualizar(c, alto, cena.pixelRatio, n, this.nuvem);
    this.chao.atualizar(c.position, this.ancora.noGlobo, 4);
    this.mato.atualizar(x, z, dist, this.ancora.daqui, 3);
    this.detalhes.grupo.visible = dist < LONGE_DO_CHAO;
    this.nuvens.atualizar(dist, this.ancora.daqui);
    this.luzes.atualizar(sol, alto, cena.pixelRatio, (agora / 1000) % 10000);
    this.escolha?.atualizar(agora, dist);
  }
}
