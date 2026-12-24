import * as THREE from 'three';

const MAX = 900;
const VIDA = 2.6;

/**
 * Fumacinha de quem está tentando acender o fogo: baforadas que sobem, crescem e somem.
 * Um único THREE.Points com tamanho e transparência por partícula.
 */
export class Fumaca {
  readonly pontos: THREE.Points;
  private pos = new Float32Array(MAX * 3);
  private vel = new Float32Array(MAX * 3);
  private idade = new Float32Array(MAX).fill(VIDA);
  private alfa = new Float32Array(MAX);
  private tam = new Float32Array(MAX);
  private prox = 0;
  private acumulado = 0;

  constructor() {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('alfa', new THREE.BufferAttribute(this.alfa, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('tam', new THREE.BufferAttribute(this.tam, 1).setUsage(THREE.DynamicDrawUsage));
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uEscala: { value: 300 }, uLuz: { value: 1 } },
      vertexShader: `
        attribute float alfa;
        attribute float tam;
        uniform float uEscala;
        varying float vAlfa;
        void main() {
          vAlfa = alfa;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = tam * uEscala / max(1.0, -mv.z);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        varying float vAlfa;
        uniform float uLuz;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          if (d > 0.5) discard;
          gl_FragColor = vec4(vec3(0.82, 0.8, 0.76) * uLuz, vAlfa * (1.0 - d * 2.0));
        }`,
    });
    this.pontos = new THREE.Points(geo, mat);
    this.pontos.frustumCulled = false;
    this.pontos.renderOrder = 3;
  }

  /** Leva a fumaça que já está no ar para a cena montada em volta de outro ponto. */
  mover(m: THREE.Matrix4): void {
    this.pontos.geometry.getAttribute('position').applyMatrix4(m);
  }

  /** `fontes`: [x, y, z, ...] de onde sai fumaça neste quadro. */
  atualizar(dt: number, fontes: number[], alturaTela: number, luz: number): void {
    (this.pontos.material as THREE.ShaderMaterial).uniforms.uEscala.value = alturaTela * 0.9;
    (this.pontos.material as THREE.ShaderMaterial).uniforms.uLuz.value = 0.2 + luz * 0.8;
    // Cada fonte solta ~5 baforadas por segundo.
    this.acumulado += dt * 5;
    const novas = Math.floor(this.acumulado);
    this.acumulado -= novas;
    for (let n = 0; n < novas; n++) {
      for (let f = 0; f < fontes.length; f += 3) {
        const k = this.prox;
        this.prox = (this.prox + 1) % MAX;
        // Sorteio visual (só enfeite): crypto não é preciso aqui, um seno do índice basta.
        const r = Math.sin(k * 12.9898 + f) * 43758.5453;
        const j = r - Math.floor(r) - 0.5;
        this.pos[k * 3] = fontes[f] + j * 0.2;
        this.pos[k * 3 + 1] = fontes[f + 1];
        this.pos[k * 3 + 2] = fontes[f + 2] - j * 0.2;
        this.vel[k * 3] = j * 0.25 + 0.12;
        this.vel[k * 3 + 1] = 0.7 + Math.abs(j) * 0.4;
        this.vel[k * 3 + 2] = -j * 0.2;
        this.idade[k] = 0;
      }
    }
    for (let k = 0; k < MAX; k++) {
      if (this.idade[k] >= VIDA) {
        this.alfa[k] = 0;
        continue;
      }
      this.idade[k] += dt;
      const t = this.idade[k] / VIDA;
      this.pos[k * 3] += this.vel[k * 3] * dt;
      this.pos[k * 3 + 1] += this.vel[k * 3 + 1] * dt;
      this.pos[k * 3 + 2] += this.vel[k * 3 + 2] * dt;
      this.alfa[k] = 0.55 * (1 - t) * Math.min(1, t * 6);
      this.tam[k] = 0.25 + t * 0.9;
    }
    const g = this.pontos.geometry;
    g.getAttribute('position').needsUpdate = true;
    g.getAttribute('alfa').needsUpdate = true;
    g.getAttribute('tam').needsUpdate = true;
  }
}
