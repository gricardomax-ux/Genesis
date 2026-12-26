import * as THREE from 'three';
import { RAIO } from './esfera';

const MAX = 600;

/** As cidades com luz elétrica vistas do espaço: pontos que só aparecem do lado da noite. */
export class LuzesDaTerra {
  readonly pontos: THREE.Points;
  private readonly u = {
    uSol: { value: new THREE.Vector3(0, 1, 0) },
    uAlto: { value: 0 },
    uPx: { value: 1 },
    uTempo: { value: 0 },
  };
  private readonly pos = new THREE.BufferAttribute(new Float32Array(MAX * 3), 3);
  private readonly forca = new THREE.BufferAttribute(new Float32Array(MAX), 1);

  constructor() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', this.pos);
    g.setAttribute('forca', this.forca);
    g.setDrawRange(0, 0);
    this.pontos = new THREE.Points(
      g,
      new THREE.ShaderMaterial({
        uniforms: this.u,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: `
          #include <common>
          #include <logdepthbuf_pars_vertex>
          attribute float forca;
          uniform vec3 uSol;
          uniform float uAlto;
          uniform float uPx;
          uniform float uTempo;
          varying float vLuz;
          void main() {
            if (forca < 0.0) {
              // Satélite: dá a volta no planeta sem parar, cada um na sua órbita.
              float a = uTempo * (0.05 + 0.02 * fract(forca * 0.37)) - forca * 2.4;
              vec3 eixo = normalize(vec3(sin(forca * 1.7), 0.6, cos(forca * 2.9)));
              vec3 u = normalize(cross(eixo, vec3(0.3, 0.2, 1.0)));
              vec3 lugar = (u * cos(a) + cross(eixo, u) * sin(a)) * ${(RAIO * 1.16).toFixed(1)};
              vLuz = -uAlto;
              gl_Position = projectionMatrix * modelViewMatrix * vec4(lugar - vec3(0.0, ${RAIO.toFixed(1)}, 0.0), 1.0);
              gl_PointSize = 4.0 * uPx;
              #include <logdepthbuf_vertex>
              return;
            }
            vec3 cima = normalize(position + vec3(0.0, ${RAIO.toFixed(1)}, 0.0));
            float noite = smoothstep(0.08, -0.14, dot(cima, normalize(uSol)));
            vLuz = noite * uAlto * (0.45 + 0.55 * forca);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position + cima * ${(RAIO * 0.004).toFixed(1)}, 1.0);
            gl_PointSize = (3.0 + 9.0 * forca) * uPx;
            #include <logdepthbuf_vertex>
          }`,
        fragmentShader: `
          #include <logdepthbuf_pars_fragment>
          varying float vLuz;
          void main() {
            #include <logdepthbuf_fragment>
            float d = length(gl_PointCoord - 0.5) * 2.0;
            float brilho = exp(-d * d * 5.0) + 0.9 * smoothstep(0.35, 0.0, d);
            gl_FragColor = vec4((vLuz < 0.0 ? vec3(0.9, 0.95, 1.0) : vec3(1.0, 0.78, 0.42)) * brilho * abs(vLuz), 1.0);
          }`,
      }),
    );
    this.pontos.frustumCulled = false;
    this.pontos.renderOrder = 2;
  }

  /** `d`: [x, z do mapa, quanta gente], uma cidade depois da outra; gente negativa é um satélite. */
  receber(d: Float32Array, naCena: (x: number, z: number, v: THREE.Vector3) => unknown): void {
    const v = new THREE.Vector3();
    const n = Math.min(MAX, Math.floor(d.length / 3));
    for (let k = 0; k < n; k++) {
      naCena(d[k * 3], d[k * 3 + 1], v);
      this.pos.setXYZ(k, v.x, v.y, v.z);
      const gente = d[k * 3 + 2];
      this.forca.setX(k, gente < 0 ? gente : Math.min(1, Math.log10(Math.max(1, gente / 30)) / 4));
    }
    this.pontos.geometry.setDrawRange(0, n);
    this.pos.needsUpdate = this.forca.needsUpdate = true;
  }

  atualizar(sol: THREE.Vector3, alto: number, px: number, tempo: number): void {
    this.u.uSol.value.copy(sol);
    this.u.uAlto.value = alto;
    this.u.uPx.value = px;
    this.u.uTempo.value = tempo;
    this.pontos.visible = alto > 0.02;
  }
}
