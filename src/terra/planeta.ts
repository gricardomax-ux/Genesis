import * as THREE from 'three';
import { CameraControle } from '../render/camera-controle';
import type { Cena } from '../render/cena';
import type { Ceu } from '../render/ceu';
import { AMBIENTE } from '../render/texturas';
import { baixarTerra } from './baixar';
import { ChaoTerra } from './chao';
import { LARGURA, paraMapa, Terra } from './dados';
import { encolhe, RAIO, referencia, Z_MAX } from './esfera';
import { Espaco } from './espaco';
import { materialTerra } from './material';
import { MatoTerra } from './mato';
import { TelaPlaneta } from './tela';

const ESPACO = new THREE.Color('#010208');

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
  private readonly espaco = new Espaco();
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
    this.grupo.add(this.espaco.grupo, this.chao.grupo, this.mato.grupo);
    for (const o of cena.cena.children)
      if (o.visible && !(o instanceof THREE.Light)) {
        o.visible = false;
        this.escondidos.push(o);
      }
    cena.cena.add(this.grupo);
    this.camera = new CameraControle(cena.camera, cena.canvas, {
      limite: Z_MAX,
      altura: (x, z) => terra.altura(x, z),
      distMax: RAIO * 5,
      encolhe,
      volta: LARGURA,
      inclMin: (d) => 0.16 + 1.29 * THREE.MathUtils.smoothstep(d, 2500, 15000),
    });
    this.camera.definirGiro(0);
    this.tela = new TelaPlaneta(aoSair);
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
    c.far = dist * 1.3 + 32000;
    c.updateProjectionMatrix();
    AMBIENTE.uTempo.value = (agora / 1000) % 10000;
    this.ceu.definirClima('limpo', 0, dt);
    // Do alto, o céu vira espaço.
    const alto = THREE.MathUtils.smoothstep(dist, 1800, 9000);
    // Meio da manhã, sempre: nesta etapa o planeta ainda não tem dias. Do espaço o sol fica mais de
    // lado, para aparecer a parte em que é noite.
    this.ceu.atualizar(0.4 - 0.05 * alto, 0.2);
    const nevoa = cena.cena.fog as THREE.Fog;
    nevoa.near = 700 + dist * 2;
    nevoa.far = 3600 + dist * 8;
    (cena.cena.background as THREE.Color).lerp(ESPACO, alto);
    this.globo.uAlto.value = alto;
    // No espaço não há céu para clarear o lado da noite.
    cena.ambiente.intensity *= 1 - alto * 0.9;
    cena.sol.intensity *= 1 + alto * 0.7;
    this.espaco.atualizar(c, this.alvo, alto);
    this.chao.atualizar(c.position, this.alvo, 4);
    this.mato.atualizar(x, z, dist, this.alvo.clone().invert(), 3);
    cena.renderizar();
    if (agora - this.ultimaTela > 300) {
      this.ultimaTela = agora;
      this.tela.atualizar(this.terra, x, z, fps, cena.pixelRatio, cena.renderer.info.render.triangles);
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
