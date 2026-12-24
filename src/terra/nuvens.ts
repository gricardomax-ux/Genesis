import * as THREE from 'three';
import { AMBIENTE } from '../render/texturas';
import { noGlobo, RAIO } from './esfera';

const MAX = 90;
/** Altura das nuvens (m), acima das montanhas. */
const ALTO = 300;

/** Chuvas e tempestades vistas do espaço: massas de nuvens sobre as regiões em que chove. */
export class Nuvens {
  readonly malha: THREE.InstancedMesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly dados = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4);
  private readonly alfa = { value: 0 };

  constructor() {
    const geo = new THREE.PlaneGeometry(2, 2, 10, 10);
    geo.setAttribute('dados', this.dados);
    this.malha = new THREE.InstancedMesh(
      geo,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        uniforms: { uSol: AMBIENTE.uSol, uTempo: AMBIENTE.uTempo, uAlfa: this.alfa },
        // dados: raio, força, tempestade, semente. O quadrado se curva junto com o planeta.
        vertexShader: `
          attribute vec4 dados;
          varying vec2 vP;
          varying vec3 vN;
          varying vec4 vD;
          void main() {
            vP = position.xy;
            vD = dados;
            vec3 c = instanceMatrix[2].xyz;
            vec3 dir = normalize(c * ${RAIO.toFixed(1)} + (instanceMatrix[0].xyz * position.x + instanceMatrix[1].xyz * position.y) * dados.x * 1.25);
            vN = normalize((modelMatrix * vec4(dir, 0.0)).xyz);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(dir * ${(RAIO + ALTO).toFixed(1)}, 1.0);
          }`,
        fragmentShader: `
          uniform vec3 uSol;
          uniform float uTempo, uAlfa;
          varying vec2 vP;
          varying vec3 vN;
          varying vec4 vD;
          float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
          float n(vec2 p) {
            vec2 i = floor(p), f = fract(p);
            f = f * f * (3.0 - 2.0 * f);
            return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y);
          }
          float nuvem(vec2 p) {
            float s = 0.0, a = 0.5;
            for (int k = 0; k < 5; k++) { s += a * n(p); p = p * 2.1 + 7.3; a *= 0.5; }
            return s;
          }
          void main() {
            float r = length(vP);
            // As tempestades giram um pouco em volta do meio.
            float g = vD.z * (1.0 - r) * 2.2;
            vec2 q = mat2(cos(g), -sin(g), sin(g), cos(g)) * vP * vD.x / 650.0 + vD.w * 37.0;
            float f = nuvem(q + uTempo * 0.004);
            float a = smoothstep(0.1, 0.42, f + (1.0 - r) * 0.7 - 0.42) * smoothstep(1.0, 0.65, r);
            float relevo = nuvem(q + 0.35) - f;
            float dia = smoothstep(-0.12, 0.35, dot(vN, normalize(uSol)));
            float claro = mix(0.95, 0.62, vD.z * smoothstep(0.75, 0.1, r)) + relevo * 0.7;
            gl_FragColor = vec4(vec3(claro, claro * 1.01, claro * 1.04) * (0.03 + 0.97 * dia), a * vD.y * uAlfa * 0.97);
            #include <colorspace_fragment>
          }`,
      }),
      MAX,
    );
    this.malha.frustumCulled = false;
    this.malha.matrixAutoUpdate = false;
    this.malha.renderOrder = 6;
    this.malha.count = 0;
  }

  /** [x, z, raio, força, tempestade] de cada chuva. */
  receber(d: Float32Array): void {
    const m = new THREE.Matrix4();
    const cima = new THREE.Vector3();
    const lado = new THREE.Vector3();
    const n = Math.min(MAX, d.length / 5);
    for (let k = 0; k < n; k++) {
      const [x, z, raio, forca, brava] = d.subarray(k * 5, k * 5 + 5);
      noGlobo(x, z, 0, cima).normalize();
      lado.set(0, 1, 0).cross(cima).normalize();
      this.malha.setMatrixAt(k, m.makeBasis(lado, new THREE.Vector3().crossVectors(cima, lado), cima));
      this.dados.setXYZW(k, raio, forca, brava, Math.abs(Math.sin(raio * 12.7)));
    }
    this.malha.count = n;
    this.malha.instanceMatrix.needsUpdate = true;
    this.dados.needsUpdate = true;
  }

  atualizar(dist: number, daqui: THREE.Matrix4): void {
    this.alfa.value = THREE.MathUtils.smoothstep(dist, 2200, 7000);
    this.malha.visible = this.alfa.value > 0.01 && this.malha.count > 0;
    this.malha.matrix.copy(daqui);
    this.malha.matrixWorldNeedsUpdate = true;
  }
}
