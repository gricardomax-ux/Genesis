import * as THREE from 'three';
import { Rng } from '../shared/rng';
import type { Astros, Direcao } from '../shared/astros';
import { RUIDO } from '../render/texturas';
import { LON_CENTRO } from './dados';
import { RAIO } from './esfera';

/** Espessura do brilho da atmosfera, em metros do jogo. */
const AR = 230;
/** A Lua tem o tamanho certo perto da Terra, mas fica 6 vezes mais perto que a real, para dar para ver. */
const RAIO_LUA = RAIO * 0.273;
export const DIST_LUA = RAIO * 10;

/** Direção do Sol de verdade na cena (a luz perto do chão pode ser a da Lua). */
export const SOL_REAL = { value: new THREE.Vector3(0, 1, 0) };

/** Polo da Via Láctea nos eixos do céu. */
const POLO_GALAXIA = new THREE.Vector3(0.45, 0.6, -0.66).normalize();
const paraVetor = (d: Direcao, v: THREE.Vector3) => v.set(d[0], d[1], d[2]);

/** Disco do Sol com o clarão em volta. */
function texturaSol(): THREE.CanvasTexture {
  const n = 512;
  const c = document.createElement('canvas');
  c.width = c.height = n;
  const g = c.getContext('2d')!;
  const claro = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
  claro.addColorStop(0, 'rgba(255,255,255,1)');
  claro.addColorStop(0.042, 'rgba(255,253,244,1)');
  claro.addColorStop(0.052, 'rgba(255,240,205,0.72)');
  claro.addColorStop(0.09, 'rgba(255,222,165,0.36)');
  claro.addColorStop(0.2, 'rgba(255,205,140,0.13)');
  claro.addColorStop(0.45, 'rgba(255,190,130,0.035)');
  claro.addColorStop(1, 'rgba(255,180,120,0)');
  g.fillStyle = claro;
  g.fillRect(0, 0, n, n);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** O céu do planeta: Sol, Lua, estrelas, Via Láctea e o brilho azul da atmosfera. */
export class Espaco {
  readonly grupo = new THREE.Group();
  /** Direções na cena, com o ponto que a câmera mira na origem. */
  readonly sol = new THREE.Vector3();
  readonly lua = new THREE.Vector3();
  private readonly firmamento = new THREE.Group();
  private readonly discoSol: THREE.Sprite;
  private readonly esferaLua: THREE.Mesh;
  private readonly ar: THREE.Mesh;
  private readonly alto = { value: 0 };
  /** Quanto as estrelas aparecem. */
  private readonly brilho = { value: 0 };
  /** Quanto a Lua tapa o que está atrás: no espaço sim; no céu azul, a parte escura some. */
  private readonly tapa = { value: 1 };
  private readonly escala = { value: 1 };
  private readonly ceu: THREE.Mesh;

  private readonly nublado = { value: 0 };
  private readonly nuvem = { value: new THREE.Color() };

  constructor(imagemLua: string) {
    this.firmamento.matrixAutoUpdate = false;
    this.firmamento.add(this.viaLactea(), this.estrelas());

    this.ceu = this.ceuDoChao();
    this.discoSol = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: texturaSol(),
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
        transparent: true,
      }),
    );
    this.discoSol.renderOrder = -2;

    const mapa = new THREE.TextureLoader().load(imagemLua);
    mapa.colorSpace = THREE.SRGBColorSpace;
    mapa.anisotropy = 4;
    this.esferaLua = new THREE.Mesh(
      new THREE.SphereGeometry(RAIO_LUA, 48, 32),
      new THREE.ShaderMaterial({
        transparent: true,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
        uniforms: { uMapa: { value: mapa }, uSolReal: SOL_REAL, uTapa: this.tapa },
        vertexShader: `varying vec2 vUv;
          varying vec3 vN;
          void main() {
            vUv = uv;
            vN = mat3(modelMatrix) * normal;
            gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
          }`,
        fragmentShader: `varying vec2 vUv;
          varying vec3 vN;
          uniform sampler2D uMapa;
          uniform vec3 uSolReal;
          uniform float uTapa;
          void main() {
            // Sem ar, a passagem do claro para o escuro é seca; o lado escuro recebe um resto de luz da Terra.
            float luz = smoothstep(-0.02, 0.28, dot(normalize(vN), uSolReal));
            vec3 chao = pow(texture2D(uMapa, vUv).rgb, vec3(1.25)) * 1.5;
            gl_FragColor = vec4(chao * (luz + 0.012 * uTapa), uTapa);
            #include <colorspace_fragment>
          }`,
      }),
    );
    this.esferaLua.matrixAutoUpdate = false;

    this.ar = new THREE.Mesh(
      new THREE.SphereGeometry(RAIO * 1.2, 64, 40),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { uAlto: this.alto, uSolReal: SOL_REAL },
        vertexShader: `varying vec3 vPonto;
          void main() {
            vPonto = (modelMatrix * vec4(position, 1.0)).xyz;
            gl_Position = projectionMatrix * viewMatrix * vec4(vPonto, 1.0);
          }`,
        fragmentShader: `varying vec3 vPonto;
          uniform float uAlto;
          uniform vec3 uSolReal;
          void main() {
            vec3 centro = vec3(0.0, ${(-RAIO).toFixed(1)}, 0.0);
            vec3 raio = normalize(vPonto - cameraPosition);
            // Ponto em que o olhar passa mais perto do planeta.
            vec3 passa = cameraPosition + raio * max(0.0, dot(centro - cameraPosition, raio)) - centro;
            float h = max(0.0, length(passa) - ${RAIO.toFixed(1)}) / ${AR.toFixed(1)};
            float altura = dot(normalize(passa), uSolReal);
            float sol = smoothstep(-0.22, 0.35, altura);
            float denso = exp(-h * 1.7) * smoothstep(5.0, 2.5, h);
            vec3 cor = mix(vec3(0.16, 0.36, 0.85), vec3(0.55, 0.78, 1.0), exp(-h * 3.5));
            // Na linha entre o dia e a noite a luz atravessa mais ar e avermelha.
            cor = mix(vec3(1.0, 0.42, 0.16), cor, smoothstep(-0.05, 0.3, altura));
            // Contra o sol, a borda acende.
            float contra = pow(max(dot(raio, uSolReal), 0.0), 12.0);
            gl_FragColor = vec4(cor * denso * sol * (0.55 + contra * 1.2) * uAlto, 1.0);
            #include <colorspace_fragment>
          }`,
      }),
    );
    this.ar.position.y = -RAIO;
    this.ar.frustumCulled = false;
    this.ar.renderOrder = -1;
    this.grupo.add(this.ceu, this.firmamento, this.discoSol, this.ar, this.esferaLua);
  }

  /** O céu visto de dentro da atmosfera: azul de dia, laranja só do lado em que o Sol se põe. */
  private ceuDoChao(): THREE.Mesh {
    const m = new THREE.Mesh(
      new THREE.SphereGeometry(1, 40, 28),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        transparent: true,
        depthWrite: false,
        uniforms: {
          uSolReal: SOL_REAL,
          uAlto: this.alto,
          uNublado: this.nublado,
          uNuvem: this.nuvem,
        },
        vertexShader: `varying vec3 vDir;
          void main() {
            vDir = position;
            gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
          }`,
        fragmentShader: `varying vec3 vDir;
          uniform vec3 uSolReal;
          uniform float uAlto;
          uniform float uNublado;
          uniform vec3 uNuvem;
          void main() {
            vec3 d = normalize(vDir);
            float h = max(d.y + 0.03, 0.0);
            float sol = uSolReal.y;
            float dia = smoothstep(-0.12, 0.22, sol);
            float junto = 0.5 + 0.5 * dot(d, uSolReal);
            float horizonte = exp(-h * 4.5);
            vec3 noite = mix(vec3(0.0035, 0.006, 0.019), vec3(0.012, 0.021, 0.052), horizonte);
            vec3 azul = mix(vec3(0.075, 0.235, 0.56), vec3(0.43, 0.68, 0.86), horizonte);
            vec3 cor = mix(noite, azul, dia);
            // Crepúsculo: uma faixa baixa, forte perto do Sol e fraca do lado oposto.
            float poente = smoothstep(-0.24, -0.02, sol) * (1.0 - smoothstep(0.06, 0.32, sol));
            vec3 fogo = mix(vec3(0.62, 0.17, 0.16), vec3(1.0, 0.44, 0.13), exp(-h * 7.0));
            cor = mix(cor, fogo, poente * exp(-h * 5.0) * (0.1 + 0.85 * pow(junto, 3.0)));
            cor += vec3(1.0, 0.85, 0.65) * pow(junto, 40.0) * 0.16 * dia;
            cor = mix(cor, uNuvem * (1.0 - 0.2 * h), uNublado);
            gl_FragColor = vec4(cor, 1.0 - uAlto);
            #include <colorspace_fragment>
          }`,
      }),
    );
    m.frustumCulled = false;
    m.renderOrder = -5;
    return m;
  }

  /** Pontos redondos, poucos fortes e muitos fracos, com as cores que as estrelas têm. */
  private estrelas(): THREE.Points {
    const rng = new Rng('espaco');
    const n = 4200;
    const pos = new Float32Array(n * 3);
    const cor = new Float32Array(n * 3);
    const tam = new Float32Array(n);
    const v = new THREE.Vector3();
    const c = new THREE.Color();
    for (let k = 0; k < n; k++) {
      do v.set(rng.entre(-1, 1), rng.entre(-1, 1), rng.entre(-1, 1));
      while (v.lengthSq() > 1 || v.lengthSq() < 0.01);
      v.normalize();
      if (k % 3 === 0) v.addScaledVector(POLO_GALAXIA, -v.dot(POLO_GALAXIA) * rng.entre(0.6, 1)).normalize();
      v.toArray(pos, k * 3);
      const f = rng.real() ** 7;
      tam[k] = 1.1 + f * 2.6;
      const quente = rng.real();
      c.setRGB(0.75 + quente * 0.25, 0.86, 1.05 - quente * 0.35).multiplyScalar(0.22 + rng.real() * 0.25 + f);
      c.toArray(cor, k * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(cor, 3));
    g.setAttribute('tamanho', new THREE.BufferAttribute(tam, 1));
    const p = new THREE.Points(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { uBrilho: this.brilho, uEscala: this.escala },
        vertexShader: `attribute vec3 color;
          attribute float tamanho;
          varying vec3 vCor;
          uniform float uEscala;
          void main() {
            vCor = color;
            gl_PointSize = max(1.5, tamanho * uEscala * 1.5);
            gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
          }`,
        fragmentShader: `varying vec3 vCor;
          uniform float uBrilho;
          void main() {
            float d = length(gl_PointCoord - 0.5) * 2.0;
            gl_FragColor = vec4(vCor * smoothstep(1.0, 0.15, d) * uBrilho, 1.0);
            #include <colorspace_fragment>
          }`,
      }),
    );
    p.frustumCulled = false;
    p.renderOrder = -3;
    return p;
  }

  /** Faixa de luz suave, com nuvens escuras de poeira no meio. */
  private viaLactea(): THREE.Mesh {
    const m = new THREE.Mesh(
      new THREE.SphereGeometry(1, 48, 32),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { uRuido: RUIDO, uBrilho: this.brilho },
        vertexShader: `varying vec3 vDir;
          void main() {
            vDir = position;
            gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
          }`,
        fragmentShader: `varying vec3 vDir;
          uniform sampler2D uRuido;
          uniform float uBrilho;
          void main() {
            vec3 polo = vec3(${POLO_GALAXIA.toArray()
              .map((x) => x.toFixed(5))
              .join(', ')});
            vec3 d = normalize(vDir);
            float h = dot(d, polo);
            vec3 a = normalize(cross(polo, vec3(0.0, 1.0, 0.0)));
            vec3 p = d - polo * h;
            // Duas projeções misturadas: o ruído não tem emenda nem estica.
            vec2 q = vec2(dot(p, a), dot(p, cross(polo, a)));
            float n1 = texture2D(uRuido, q * 0.7 + h * 0.4).r;
            float n2 = texture2D(uRuido, q * 1.9 - h * 1.7 + 0.3).r;
            float n3 = texture2D(uRuido, q * 1.3 + h * 2.3).g;
            float faixa = exp(-pow(h / 0.17, 2.0)) * (0.35 + n1 * 0.9);
            float poeira = smoothstep(0.42, 0.68, n2) * exp(-pow((h + (n1 - 0.5) * 0.12) / 0.07, 2.0));
            float centro = 0.5 + 0.5 * dot(normalize(p), a);
            vec3 cor = mix(vec3(0.42, 0.52, 0.85), vec3(0.95, 0.78, 0.62), centro * exp(-pow(h / 0.1, 2.0)));
            float luz = faixa * (0.4 + 0.75 * centro) * (1.0 - poeira * 0.8) * (0.7 + n3 * 0.5);
            gl_FragColor = vec4(cor * luz * 0.045 * uBrilho, 1.0);
            #include <colorspace_fragment>
          }`,
      }),
    );
    m.frustumCulled = false;
    m.renderOrder = -4;
    return m;
  }

  /** Acha onde o Sol e a Lua estão na cena. `alvo`: referência do ponto que está na origem dela. */
  mirar(a: Astros, alvo: THREE.Matrix4): void {
    // Do céu parado para o globo que gira, e dele para a cena.
    const m = this.firmamento.matrix.extractRotation(alvo).transpose();
    m.multiply(new THREE.Matrix4().makeRotationY(-a.giro - LON_CENTRO));
    paraVetor(a.sol, this.sol).transformDirection(m);
    paraVetor(a.lua, this.lua).transformDirection(m);
    SOL_REAL.value.copy(this.sol);
    // A Lua mostra sempre a mesma face: o meio da imagem fica virado para a Terra.
    const x = this.lua.clone().negate();
    const y = new THREE.Vector3(0, 1, 0).transformDirection(m);
    const z = x.clone().cross(y).normalize();
    y.crossVectors(z, x);
    const centro = this.lua.clone().multiplyScalar(DIST_LUA);
    centro.y -= RAIO;
    this.esferaLua.matrix.makeBasis(x, y, z).setPosition(centro);
    this.esferaLua.matrixWorldNeedsUpdate = true;
  }

  /** `alto`: 0 no chão, 1 no espaço. */
  atualizar(
    camera: THREE.PerspectiveCamera,
    alto: number,
    nitidez: number,
    nublado: number,
    nuvem: THREE.Color,
  ): void {
    this.alto.value = alto;
    this.nublado.value = nublado * 0.92;
    this.nuvem.value.copy(nuvem);
    this.discoSol.visible = nublado < 0.9;
    this.discoSol.material.opacity = 1 - nublado;
    this.ar.visible = alto > 0.01;
    // As estrelas só saem com o Sol bem abaixo do horizonte.
    const escuro = Math.max(alto ** 2.5, THREE.MathUtils.smoothstep(-this.sol.y, 0.06, 0.3)) * (1 - nublado);
    this.ceu.visible = alto < 0.99;
    this.brilho.value = escuro;
    this.tapa.value = escuro;
    this.escala.value = nitidez;
    this.firmamento.visible = escuro > 0.01;
    const longe = camera.far * 0.95;
    this.ceu.position.copy(camera.position);
    this.ceu.scale.setScalar(longe * 0.99);
    this.firmamento.matrix.scale(new THREE.Vector3().setScalar(longe)).setPosition(camera.position);
    this.firmamento.matrixWorldNeedsUpdate = true;
    this.discoSol.position.copy(camera.position).addScaledVector(this.sol, longe * 0.98);
    this.discoSol.scale.setScalar(longe * 1.15);
    // Baixo no horizonte e visto do chão, o Sol fica alaranjado.
    const baixo = (1 - alto) * (1 - THREE.MathUtils.smoothstep(this.sol.y, 0.02, 0.35));
    this.discoSol.material.color.setRGB(1, 1 - baixo * 0.38, 1 - baixo * 0.68);
  }
}
