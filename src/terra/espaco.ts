import * as THREE from 'three';
import { Rng } from '../shared/rng';
import { AMBIENTE } from '../render/texturas';
import { RAIO } from './esfera';

/** Espessura do brilho da atmosfera, em metros do jogo. */
const AR = 330;

/** O que há em volta do planeta: estrelas, a faixa da Via Láctea e o brilho azul da atmosfera. */
export class Espaco {
  readonly grupo = new THREE.Group();
  private readonly estrelas: THREE.Points;
  private readonly ar: THREE.Mesh;
  private readonly alto = { value: 0 };

  constructor() {
    const rng = new Rng('espaco');
    const n = 5200;
    const pos = new Float32Array(n * 3);
    const cor = new Float32Array(n * 3);
    const v = new THREE.Vector3();
    const polo = new THREE.Vector3(0.45, 0.7, -0.55).normalize();
    const c = new THREE.Color();
    for (let k = 0; k < n; k++) {
      do v.set(rng.entre(-1, 1), rng.entre(-1, 1), rng.entre(-1, 1));
      while (v.lengthSq() > 1 || v.lengthSq() < 0.01);
      v.normalize();
      const faixa = k > n * 0.45;
      // Metade das estrelas se junta perto de um plano: a Via Láctea.
      if (faixa) v.addScaledVector(polo, -v.dot(polo) * (1 - rng.real() * 0.28)).normalize();
      v.toArray(pos, k * 3);
      // Poucas fortes, muitas fracas, com tons azulados e amarelados.
      const luz = faixa ? 0.12 + rng.real() ** 5 * 0.6 : 0.16 + rng.real() ** 4 * 0.84;
      const tom = rng.real();
      c.setRGB(0.82 + tom * 0.18, 0.88, 1 - tom * 0.2).multiplyScalar(luz);
      c.toArray(cor, k * 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(cor, 3));
    this.estrelas = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        size: 2.2,
        sizeAttenuation: false,
        vertexColors: true,
        transparent: true,
        fog: false,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    this.estrelas.frustumCulled = false;
    this.estrelas.renderOrder = -2;
    this.estrelas.matrixAutoUpdate = false;

    this.ar = new THREE.Mesh(
      new THREE.SphereGeometry(RAIO * 1.2, 64, 40),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { uAlto: this.alto, uSol: AMBIENTE.uSol },
        vertexShader: `varying vec3 vPonto;
          void main() {
            vPonto = (modelMatrix * vec4(position, 1.0)).xyz;
            gl_Position = projectionMatrix * viewMatrix * vec4(vPonto, 1.0);
          }`,
        fragmentShader: `varying vec3 vPonto;
          uniform float uAlto;
          uniform vec3 uSol;
          void main() {
            vec3 centro = vec3(0.0, ${(-RAIO).toFixed(1)}, 0.0);
            vec3 raio = normalize(vPonto - cameraPosition);
            // Ponto em que o olhar passa mais perto do planeta.
            vec3 passa = cameraPosition + raio * max(0.0, dot(centro - cameraPosition, raio)) - centro;
            float h = max(0.0, length(passa) - ${RAIO.toFixed(1)}) / ${AR.toFixed(1)};
            float sol = smoothstep(-0.35, 0.45, dot(normalize(passa), uSol));
            float denso = exp(-h * 1.5) * smoothstep(5.0, 3.0, h);
            vec3 cor = mix(vec3(0.10, 0.30, 0.95), vec3(0.42, 0.72, 1.0), exp(-h * 4.0));
            gl_FragColor = vec4(cor * denso * (0.03 + 0.72 * sol) * uAlto, 1.0);
            #include <colorspace_fragment>
          }`,
      }),
    );
    this.ar.position.y = -RAIO;
    this.ar.frustumCulled = false;
    this.ar.renderOrder = -1;
    this.grupo.add(this.estrelas, this.ar);
  }

  /** `alto`: 0 no chão, 1 no espaço. As estrelas ficam paradas em relação ao globo. */
  atualizar(camera: THREE.PerspectiveCamera, alvo: THREE.Matrix4, alto: number): void {
    this.alto.value = alto;
    this.grupo.visible = alto > 0.01;
    if (!this.grupo.visible) return;
    const m = this.estrelas.matrix.extractRotation(alvo).transpose();
    m.scale(new THREE.Vector3().setScalar(camera.far * 0.96)).setPosition(camera.position);
    this.estrelas.matrixWorldNeedsUpdate = true;
    (this.estrelas.material as THREE.PointsMaterial).opacity = alto ** 2.5;
  }

  descartar(): void {
    for (const o of [this.estrelas, this.ar]) {
      o.geometry.dispose();
      (o.material as THREE.Material).dispose();
    }
  }
}
