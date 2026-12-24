import * as THREE from 'three';
import { CameraControle } from '../render/camera-controle';
import type { Cena } from '../render/cena';
import type { Ceu } from '../render/ceu';
import { AMBIENTE } from '../render/texturas';
import { astros, horaSolar, nomeDaFase } from '../shared/astros';
import { baixarTerra, IMAGEM_LUA } from './baixar';
import { ChaoTerra } from './chao';
import { LARGURA, paraGlobo, paraMapa, Terra } from './dados';
import { encolhe, RAIO, referencia, Z_MAX } from './esfera';
import { DIST_LUA, Espaco } from './espaco';
import { materialTerra } from './material';
import { MatoTerra } from './mato';
import { TelaPlaneta } from './tela';

const ESPACO = new THREE.Color('#010103');
const HORIZONTE_DIA = new THREE.Color(0.43, 0.68, 0.86);
const HORIZONTE_POENTE = new THREE.Color(0.24, 0.17, 0.2);
const HORIZONTE_NOITE = new THREE.Color(0.012, 0.021, 0.052);
const BRANCO_SOL = new THREE.Color('#fff6e8');

/** Distância em que o globo inteiro cabe na tela, com uma folga. */
function distMundo(c: THREE.PerspectiveCamera): number {
  const meia = Math.atan(Math.tan((c.fov * Math.PI) / 360) * Math.min(1, c.aspect));
  return RAIO / Math.sin(meia * 0.84) - RAIO;
}

/** O planeta de teste: só o mapa, sem gente. */
export class Planeta {
  private readonly grupo = new THREE.Group();
  private readonly camera: CameraControle;
  private readonly tela: TelaPlaneta;
  private ultimaTela = 0;
  /** O que a cena do jogo tinha à vista, para devolver ao sair. */
  private readonly escondidos: THREE.Object3D[] = [];

  static async abrir(
    cena: Cena,
    ceu: Ceu,
    raiz: HTMLElement,
    aoAndar: (fracao: number) => void,
    aoSair: () => void,
  ): Promise<Planeta> {
    const { dados, cor } = await baixarTerra(aoAndar);
    return new Planeta(cena, ceu, raiz, new Terra(dados), cor, aoSair);
  }

  /** Lugar no globo do ponto que a câmera mira (a origem da cena). */
  private readonly alvo = new THREE.Matrix4();
  private readonly espaco = new Espaco(IMAGEM_LUA);
  /** Luz da Lua, para a noite vista do chão. */
  private readonly luar = new THREE.DirectionalLight('#9fb4ff', 0);
  /** Tempo do planeta, em segundos do mundo. Começa com a África de manhã e a Lua cheia nascendo atrás. */
  tempo = 45;
  private velocidade = 1;
  private readonly globo: ReturnType<typeof materialTerra>['globo'];
  private readonly chao: ChaoTerra;
  private readonly mato: MatoTerra;
  private readonly material: THREE.Material;
  private readonly texturas: THREE.Texture[];

  private constructor(
    private readonly cena: Cena,
    private readonly ceu: Ceu,
    raiz: HTMLElement,
    readonly terra: Terra,
    cor: Uint8ClampedArray,
    aoSair: () => void,
  ) {
    const { material, texturas, globo } = materialTerra(
      terra.d,
      cor,
      cena.renderer.capabilities.maxTextureSize,
    );
    this.material = material;
    this.globo = globo;
    this.texturas = texturas;
    this.chao = new ChaoTerra(terra, material);
    this.mato = new MatoTerra(terra);
    this.grupo.add(this.luar, this.espaco.grupo, this.chao.grupo, this.mato.grupo);
    for (const o of cena.cena.children)
      if (o.visible && !(o instanceof THREE.Light)) {
        o.visible = false;
        this.escondidos.push(o);
      }
    cena.cena.add(this.grupo);
    this.camera = new CameraControle(cena.camera, cena.canvas, {
      limite: Z_MAX,
      altura: (x, z) => terra.altura(x, z),
      distMax: RAIO * 14,
      olharCeu: true,
      encolhe,
      volta: LARGURA,
      inclMin: (d) => 0.16 + 1.29 * THREE.MathUtils.smoothstep(d, 2500, 15000),
    });
    this.camera.definirGiro(0);
    this.tela = new TelaPlaneta(aoSair, (v) => (this.velocidade = v));
    raiz.append(this.tela.el);
    this.irPara(8, 25, distMundo(cena.camera));
    // O primeiro quadro já sai com o planeta inteiro.
    this.mirar(0);
    for (let k = 0; k < 60; k++) {
      this.chao.atualizar(cena.camera.position, this.alvo, 50);
      if (!this.chao.pendentes) break;
    }
  }

  /** Move a câmera e põe o ponto que ela mira na origem da cena. */
  private mirar(dt: number): void {
    this.camera.atualizar(dt);
    const { x, z } = this.camera.centro();
    const p = this.cena.camera.position;
    p.x -= x;
    p.z -= z;
    this.cena.camera.updateMatrixWorld();
    referencia(x, z, 0, this.alvo);
    const lat = -z / RAIO;
    this.globo.uNorte.value.set(0, Math.sin(lat), -Math.cos(lat));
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

  quadro(agora: number, dt: number, fps: number): void {
    const { cena } = this;
    this.mirar(dt);
    const { x, z, dist } = this.camera.centro();
    const c = cena.camera;
    c.near = THREE.MathUtils.clamp(dist * 0.03, 0.8, 400);
    // Longe o bastante para a Lua caber, esteja ela de que lado for.
    c.far = dist * 1.2 + DIST_LUA * 1.4;
    c.updateProjectionMatrix();
    AMBIENTE.uTempo.value = (agora / 1000) % 10000;
    this.ceu.definirClima('limpo', 0, dt);
    // Do alto, o céu vira espaço.
    const alto = THREE.MathUtils.smoothstep(dist, 1800, 9000);
    this.tempo += dt * this.velocidade;
    const ceuAgora = astros(this.tempo);
    this.espaco.mirar(ceuAgora, this.alvo);
    const { sol, lua } = this.espaco;
    // O céu do lugar sai da altura do Sol ali, e não do relógio: no verão do norte o dia é mais longo.
    const h = Math.asin(THREE.MathUtils.clamp(sol.y, -1, 1)) / (2 * Math.PI);
    this.ceu.atualizar(sol.x > 0 ? 0.25 + h : 0.75 - h, 0.2);
    const nevoa = cena.cena.fog as THREE.Fog;
    // A névoa tem a cor do horizonte, para o chão sumir dentro do céu.
    nevoa.color.copy(HORIZONTE_NOITE).lerp(HORIZONTE_POENTE, THREE.MathUtils.smoothstep(sol.y, -0.2, 0.02));
    nevoa.color.lerp(HORIZONTE_DIA, THREE.MathUtils.smoothstep(sol.y, 0, 0.25));
    nevoa.near = 700 + dist * 2;
    nevoa.far = 3600 + dist * 8;
    (cena.cena.background as THREE.Color).lerp(ESPACO, alto);
    this.globo.uAlto.value = alto;
    const claro = this.ceu.luzDia;
    const cheia = 0.5 - 0.5 * Math.cos(ceuAgora.fase * 2 * Math.PI);
    // Perto do chão a luz do Sol acaba quando ele se põe; do espaço, ela só vale para o lado do dia.
    cena.sol.position.copy(sol).multiplyScalar(600);
    if (sol.y < 0) cena.sol.color.set('#ffb37a');
    cena.sol.color.lerp(BRANCO_SOL, alto);
    cena.sol.intensity = 2.2 * (claro + (1 - claro) * alto);
    this.luar.position.copy(lua).multiplyScalar(600);
    this.luar.intensity =
      (1 - claro) * (1 - alto) * (0.12 + 0.6 * cheia) * THREE.MathUtils.smoothstep(lua.y, -0.02, 0.2);
    // O reflexo na água é do Sol ou, de noite, da Lua.
    const deLua = claro < 0.02 && alto < 0.05;
    AMBIENTE.uSol.value.copy(deLua ? lua : sol);
    AMBIENTE.uLuzSol.value
      .copy(deLua ? this.luar.color : cena.sol.color)
      .multiplyScalar((deLua ? this.luar.intensity : cena.sol.intensity) * 0.6);
    // No espaço não há céu para clarear o lado da noite.
    cena.ambiente.intensity *= 1 - alto * 0.9;
    cena.sol.intensity *= 1 + alto * 0.7;
    // Sem Lua, a noite é mais escura.
    cena.ambiente.intensity *=
      1 - (1 - claro) * (1 - alto) * 0.35 * (1 - cheia * THREE.MathUtils.smoothstep(lua.y, -0.05, 0.2));
    this.espaco.atualizar(c, alto, cena.pixelRatio);
    this.chao.atualizar(c.position, this.alvo, 4);
    this.mato.atualizar(x, z, dist, this.alvo.clone().invert(), 3);
    cena.renderizar();
    if (agora - this.ultimaTela > 300) {
      this.ultimaTela = agora;
      this.tela.atualizar(this.terra, x, z, fps, cena.pixelRatio, cena.renderer.info.render.triangles);
      const hora = horaSolar(this.tempo, paraGlobo(x, z).lon);
      this.tela.relogio(hora, nomeDaFase(ceuAgora.fase));
    }
  }

  descartar(): void {
    this.cena.cena.remove(this.grupo);
    for (const o of this.escondidos) o.visible = true;
    this.camera.desligar();
    this.tela.el.remove();
    this.chao.descartar();
    this.mato.descartar();
    this.espaco.descartar();
    this.material.dispose();
    this.texturas.forEach((t) => t.dispose());
    const c = this.cena.camera;
    c.near = 1;
    c.far = 6000;
    c.updateProjectionMatrix();
  }
}
