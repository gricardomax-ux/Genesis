import * as THREE from 'three';
import { CameraControle } from '../render/camera-controle';
import type { Cena } from '../render/cena';
import type { Ceu } from '../render/ceu';
import { AMBIENTE } from '../render/texturas';
import { baixarTerra } from './baixar';
import { ChaoTerra } from './chao';
import { ALTURA, LARGURA, paraMapa, Terra } from './dados';
import { materialTerra } from './material';
import { MatoTerra } from './mato';
import { TelaPlaneta } from './tela';

const DIST_MUNDO = 17500;
const ESPACO = new THREE.Color('#060d18');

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
    const { material, texturas } = materialTerra(terra.d, cor, cena.renderer.capabilities.maxTextureSize);
    this.material = material;
    this.texturas = texturas;
    this.chao = new ChaoTerra(terra, material);
    this.mato = new MatoTerra(terra);
    this.grupo.add(this.chao.grupo, this.mato.grupo);
    for (const o of cena.cena.children)
      if (o.visible && !(o instanceof THREE.Light)) {
        o.visible = false;
        this.escondidos.push(o);
      }
    cena.cena.add(this.grupo);
    this.camera = new CameraControle(cena.camera, cena.canvas, {
      limite: ALTURA / 2 - 100,
      altura: (x, z) => terra.altura(x, z),
      distMax: DIST_MUNDO * 1.25,
      volta: LARGURA,
      inclMin: (d) => 0.16 + 1.24 * THREE.MathUtils.smoothstep(d, 900, 7000),
    });
    this.camera.definirGiro(0);
    this.tela = new TelaPlaneta(aoSair, (lat, lon, dist) => this.irPara(lat, lon, dist));
    raiz.append(this.tela.el);
    this.irPara(8, 20, DIST_MUNDO);
    // O primeiro quadro já sai com o planeta inteiro.
    this.camera.atualizar(0);
    for (let k = 0; k < 60; k++) {
      this.chao.atualizar(cena.camera.position, 50);
      if (!this.chao.pendentes) break;
    }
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
    this.camera.atualizar(dt);
    const { x, z, dist } = this.camera.centro();
    const c = cena.camera;
    c.near = THREE.MathUtils.clamp(dist * 0.03, 0.8, 200);
    c.far = dist * 6 + 9000;
    c.updateProjectionMatrix();
    AMBIENTE.uTempo.value = (agora / 1000) % 10000;
    this.ceu.definirClima('limpo', 0, dt);
    // Meio da manhã, sempre: nesta etapa o planeta ainda não tem dias.
    this.ceu.atualizar(0.4, 0.2);
    const nevoa = cena.cena.fog as THREE.Fog;
    nevoa.near = 700 + dist * 1.5;
    nevoa.far = 3600 + dist * 5;
    // Do alto, o céu vira espaço.
    const alto = THREE.MathUtils.smoothstep(dist, 3000, 9000);
    (cena.cena.background as THREE.Color).lerp(ESPACO, alto);
    this.chao.atualizar(c.position, 4);
    this.mato.atualizar(x, z, dist, 3);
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
    this.material.dispose();
    this.texturas.forEach((t) => t.dispose());
    const c = this.cena.camera;
    c.near = 1;
    c.far = 6000;
    c.updateProjectionMatrix();
  }
}
