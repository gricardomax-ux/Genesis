import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CAMPOS_APARENCIA, CAMPOS_QUADRO } from '../sim/constantes';

/** Estado visual (igual ao enum Visual da simulação). */
const ANDANDO = 1;
const DORMINDO = 2;
const AGACHADO = 3;
const SENTADO = 6;
/** Animação de acender fogo (Anim.AcenderFogo). */
const ACENDER_FOGO = 3;

/** Objetos na mão (atributo `objeto` das peças; 0 = corpo, sempre visível). */
const VARA = 1;
const LANCA = 2;
const PEDRA = 3;
const GRAVETO = 4;
const TROUXA = 5;

/** Altura do ombro (eixo dos braços). */
const OMBRO = 1.38;

/** Distância (m) a partir da qual a pessoa vira um pontinho colorido. */
const DIST_PONTO = 260;

/**
 * Cria uma peça do boneco com atributos:
 * parte (0 pele, 1 roupa, 2 cabelo), balanco (+1/-1 balança ao andar, 0 fixo), pivo (altura do eixo).
 */
function peca(
  geo: THREE.BufferGeometry,
  parte: number,
  balanco: number,
  pivo: number,
  objeto = 0,
): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const n = g.getAttribute('position').count;
  g.setAttribute('parte', new THREE.BufferAttribute(new Float32Array(n).fill(parte), 1));
  g.setAttribute('balanco', new THREE.BufferAttribute(new Float32Array(n).fill(balanco), 1));
  g.setAttribute('pivo', new THREE.BufferAttribute(new Float32Array(n).fill(pivo), 1));
  g.setAttribute('objeto', new THREE.BufferAttribute(new Float32Array(n).fill(objeto), 1));
  g.deleteAttribute('uv');
  if (g.getAttribute('normal') === undefined) g.computeVertexNormals();
  return g;
}

/**
 * Objeto preso na mão direita. É desenhado na pose final (braço girado `angBraco`)
 * e desfeito para a pose de repouso: o shader gira junto com o braço e ele volta ao lugar.
 * `cor` vai como "roupa" (parte 3 = cor fixa no shader).
 */
function naMao(geo: THREE.BufferGeometry, angBraco: number, objeto: number): THREE.BufferGeometry {
  geo.translate(0, -OMBRO, 0);
  geo.rotateX(-angBraco);
  geo.translate(0, OMBRO, 0);
  return peca(geo, 3, 1, OMBRO, objeto);
}

/** Ponto da mão direita com o braço girado `ang` (para montar os objetos). */
function mao(ang: number): [number, number, number] {
  const dy = -0.53;
  return [0.27, OMBRO + dy * Math.cos(ang), dy * Math.sin(ang)];
}

/** Os objetos que as pessoas carregam, cada um com a cor no atributo `corObj`. */
function objetos(): THREE.BufferGeometry[] {
  const lista: { geo: THREE.BufferGeometry; cor: string }[] = [];
  const add = (geo: THREE.BufferGeometry, cor: string) => lista.push({ geo, cor });
  // Vara de pescar: sai da mão para a frente e para cima.
  {
    const a = -0.9;
    const [x, y, z] = mao(a);
    const vara = new THREE.BoxGeometry(0.035, 0.035, 2.6);
    vara.translate(0, 0, 1.3);
    vara.rotateX(-0.45);
    vara.translate(x, y, z);
    add(naMao(vara, a, VARA), '#7b5b33');
    // Linha caindo da ponta.
    const pontaY = y + Math.sin(0.45) * 2.6;
    const pontaZ = z + Math.cos(0.45) * 2.6;
    const linha = new THREE.BoxGeometry(0.012, pontaY, 0.012);
    linha.translate(x, pontaY / 2, pontaZ);
    add(naMao(linha, a, VARA), '#ddd6c4');
  }
  // Lança: deitada, ponta para a frente.
  {
    const a = -0.35;
    const [x, y, z] = mao(a);
    const cabo = new THREE.BoxGeometry(0.045, 0.045, 2.1);
    cabo.translate(0, 0, 0.35);
    cabo.rotateX(-0.15);
    cabo.translate(x, y, z);
    add(naMao(cabo, a, LANCA), '#7b5b33');
    const ponta = new THREE.ConeGeometry(0.06, 0.25, 4);
    ponta.rotateX(Math.PI / 2);
    ponta.translate(0, 0, 1.5);
    ponta.rotateX(-0.15);
    ponta.translate(x, y, z);
    add(naMao(ponta, a, LANCA), '#8d8a84');
  }
  // Pedra na mão.
  {
    const pedra = new THREE.DodecahedronGeometry(0.09, 0);
    pedra.translate(0.27, OMBRO - 0.6, 0.02);
    add(peca(pedra, 3, 1, OMBRO, PEDRA), '#8d8a84');
  }
  // Graveto de fazer fogo: em pé, girando entre as mãos.
  {
    const a = -1.0;
    const [, y, z] = mao(a);
    const g = new THREE.BoxGeometry(0.035, 0.55, 0.035);
    g.translate(0.13, y - 0.27, z + 0.05);
    add(naMao(g, a, GRAVETO), '#9a7a4c');
  }
  // Trouxa (feixe de galhos, frutas, carne) nos braços.
  {
    const a = -1.2;
    const [, y, z] = mao(a);
    const t = new THREE.BoxGeometry(0.55, 0.3, 0.34);
    t.translate(0, y + 0.05, z + 0.05);
    add(naMao(t, a, TROUXA), '#8a6a3a');
  }
  const cor = new THREE.Color();
  return lista.map(({ geo, cor: c }) => {
    cor.set(c);
    const n = geo.getAttribute('position').count;
    const arr = new Float32Array(n * 3);
    for (let k = 0; k < n; k++) arr.set([cor.r, cor.g, cor.b], k * 3);
    geo.setAttribute('corObj', new THREE.BufferAttribute(arr, 3));
    return geo;
  });
}

/** Boneco low poly de ~1,7 m: pernas, saia de pele, tronco, braços, cabeça e cabelo. */
function geometriaBoneco(): THREE.BufferGeometry {
  const caixa = (w: number, h: number, d: number, x: number, y: number, z = 0) => {
    const g = new THREE.BoxGeometry(w, h, d);
    g.translate(x, y, z);
    return g;
  };
  const partes = [
    peca(caixa(0.15, 0.8, 0.16, -0.1, 0.4), 0, 1, 0.8), // perna esquerda
    peca(caixa(0.15, 0.8, 0.16, 0.1, 0.4), 0, -1, 0.8), // perna direita
    peca(caixa(0.44, 0.3, 0.28, 0, 0.75), 1, 0, 0), // saia de pele
    peca(caixa(0.4, 0.56, 0.24, 0, 1.15), 1, 0, 0), // tronco
    peca(caixa(0.11, 0.55, 0.12, -0.27, 1.12), 0, -1, 1.38), // braço esquerdo
    peca(caixa(0.11, 0.55, 0.12, 0.27, 1.12), 0, 1, 1.38), // braço direito
    peca(new THREE.IcosahedronGeometry(0.15, 0).translate(0, 1.58, 0.01), 0, 0, 0), // cabeça
    peca(caixa(0.3, 0.12, 0.3, 0, 1.71, -0.02), 2, 0, 0), // cabelo
    peca(caixa(0.28, 0.22, 0.08, 0, 1.58, -0.13), 2, 0, 0), // nuca
  ];
  for (const g of partes) {
    const n = g.getAttribute('position').count;
    g.setAttribute('corObj', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  }
  return mergeGeometries([...partes, ...objetos()])!;
}

/** Losango branco com borda escura (a cor do povo vem da cor do vértice). */
function texturaLosango(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  g.beginPath();
  g.moveTo(32, 3);
  g.lineTo(60, 32);
  g.lineTo(32, 61);
  g.lineTo(4, 32);
  g.closePath();
  g.fillStyle = '#1a120c';
  g.fill();
  g.beginPath();
  g.moveTo(32, 12);
  g.lineTo(51, 32);
  g.lineTo(32, 52);
  g.lineTo(13, 32);
  g.closePath();
  g.fillStyle = '#ffffff';
  g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/**
 * Desenha todas as pessoas: de perto, bonecos (um InstancedMesh, uma chamada de desenho);
 * de longe, pontinhos (THREE.Points). Corta quem está fora da câmera.
 * As posições chegam do worker e são interpoladas entre dois quadros para ficarem suaves.
 */
function texturaSombra(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const r = g.createRadialGradient(32, 32, 2, 32, 32, 31);
  r.addColorStop(0, 'rgba(8,10,6,0.55)');
  r.addColorStop(0.45, 'rgba(8,10,6,0.35)');
  r.addColorStop(1, 'rgba(8,10,6,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

/** Máximo de linhas de relação desenhadas. */
const MAX_LINHAS = 40;

export class PessoasMesh {
  readonly grupo = new THREE.Group();
  private mesh: THREE.InstancedMesh;
  private pontos: THREE.Points;
  /** Marcador dos líderes (cor do povo): ponto grande de longe, losango sobre a cabeça de perto. */
  private lideres: THREE.Points;
  private cap: number;
  private corPele: THREE.InstancedBufferAttribute;
  private corRoupa: THREE.InstancedBufferAttribute;
  private corCabelo: THREE.InstancedBufferAttribute;
  private anim: THREE.InstancedBufferAttribute;
  private uTempo = { value: 0 };

  // Quadros recebidos (anterior e atual) para interpolar.
  private anterior: Float32Array = new Float32Array(0);
  private atual: Float32Array = new Float32Array(0);
  private tAnterior = 0;
  private tAtual = 0;
  private aparencia: Float32Array = new Float32Array(0);
  /** uid de cada espaço (para seleção). */
  uids: Uint32Array = new Uint32Array(0);
  /** Posição interpolada de cada espaço neste quadro: x, y, z (NaN = vazio). */
  posicoes: Float32Array = new Float32Array(0);
  /** De onde sai fumaça neste quadro (quem está acendendo fogo): x, y, z. */
  readonly fontesFumaca: number[] = [];
  /** A partir desta distância (m), a pessoa vira um pontinho. */
  distPonto = DIST_PONTO;
  /** Só para testes (?debug): força uma animação e pose em todo mundo (-1 = desligado). */
  debugAnim = -1;
  debugPose = -1;
  /** Espaços desenhados como boneco neste quadro (para seleção por toque). */
  private visiveis: number[] = [];
  /** Cor de cada espaço na camada ativa (RGB + 1; 0 = cor normal), ou null sem camada. */
  private camada: Uint32Array | null = null;
  /** Sombra redonda e macia no chão, embaixo de cada boneco. */
  private sombras: THREE.InstancedMesh;
  /** Linhas de relação da pessoa selecionada. */
  private linhas: THREE.LineSegments;
  private relOrigem = 0;
  private relAlvos: { uid: number; cor: number }[] = [];

  constructor(
    capacidade: number,
    private readonly altura: (x: number, z: number) => number,
  ) {
    this.cap = capacidade;
    const geo = geometriaBoneco();
    this.corPele = new THREE.InstancedBufferAttribute(new Float32Array(capacidade * 3), 3);
    this.corRoupa = new THREE.InstancedBufferAttribute(new Float32Array(capacidade * 3), 3);
    this.corCabelo = new THREE.InstancedBufferAttribute(new Float32Array(capacidade * 3), 3);
    this.anim = new THREE.InstancedBufferAttribute(new Float32Array(capacidade * 4), 4);
    for (const a of [this.corPele, this.corRoupa, this.corCabelo, this.anim])
      a.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('iPele', this.corPele);
    geo.setAttribute('iRoupa', this.corRoupa);
    geo.setAttribute('iCabelo', this.corCabelo);
    geo.setAttribute('iAnim', this.anim);

    const mat = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true });
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTempo = this.uTempo;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          attribute float parte;
          attribute float balanco;
          attribute float pivo;
          attribute float objeto;
          attribute vec3 corObj;
          attribute vec3 iPele;
          attribute vec3 iRoupa;
          attribute vec3 iCabelo;
          // x = fase, y = andando (0/1), z = pose (1 sentado, 2 agachado), w = animação da ação
          attribute vec4 iAnim;
          uniform float uTempo;
          varying vec3 vCorPessoa;

          // Objeto que cada animação põe na mão (1 vara, 2 lança, 3 pedra, 4 graveto, 5 trouxa).
          float objetoDa(float an) {
            if (an == 1.0) return 1.0;
            if (an == 4.0) return 2.0;
            if (an == 2.0 || an == 7.0 || an == 16.0) return 3.0;
            if (an == 3.0) return 4.0;
            if (an == 5.0) return 5.0;
            return 0.0;
          }

          // Ângulo dos braços (direito em x, esquerdo em y) para cada animação; z = 1 se a animação manda.
          vec3 bracos(float an, float t) {
            if (an == 1.0) return vec3(-0.9 + sin(t * 1.3) * 0.05, -0.75, 1.0);
            if (an == 2.0) return vec3(-1.5 + abs(sin(t * 6.0)) * 0.7, -0.9, 1.0);
            if (an == 3.0) return vec3(-1.0 + sin(t * 16.0) * 0.15, -1.0 - sin(t * 16.0) * 0.15, 1.0);
            if (an == 4.0) return vec3(-0.35, 99.0, 1.0);
            if (an == 5.0) return vec3(-1.2, -1.2, 1.0);
            if (an == 6.0) return vec3(-0.7 + sin(t * 3.0) * 0.35, -0.7 - sin(t * 3.0) * 0.35, 1.0);
            if (an == 7.0) return vec3(-2.2 + abs(sin(t * 4.0)) * 0.9, -0.4, 1.0);
            if (an == 8.0) return vec3(-0.6 + sin(t * 2.3) * 0.4 * step(0.0, sin(t * 0.7)), -0.2 + sin(t * 1.7) * 0.15, 1.0);
            if (an == 9.0) return vec3(-2.9 + sin(t * 1.5) * 0.15, -2.9 + sin(t * 1.5 + 1.0) * 0.15, 1.0);
            if (an == 10.0) return vec3(-2.3 + sin(t * 5.0) * 0.25, -0.6, 1.0);
            if (an == 11.0) return vec3(-0.9 + sin(t * 2.0) * 0.25, -0.9 + sin(t * 2.0) * 0.25, 1.0);
            if (an == 12.0) return vec3(-1.6 + sin(t * 3.0) * 0.2, -0.3, 1.0);
            if (an == 13.0) return vec3(-0.7 + sin(t * 5.0) * 0.4, -0.7 + sin(t * 5.0) * 0.4, 1.0);
            if (an == 14.0) return vec3(-1.5 + sin(t * 10.0) * 0.6, -1.5 - sin(t * 10.0) * 0.6, 1.0);
            if (an == 15.0) return vec3(-1.1 + sin(t * 2.0) * 0.08, -1.1 + sin(t * 2.0) * 0.08, 1.0);
            if (an == 16.0) return vec3(-2.4, 99.0, 1.0);
            return vec3(0.0);
          }`,
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          float an = iAnim.w;
          float tt = uTempo + iAnim.x;
          // Objetos só aparecem na animação certa.
          if (objeto > 0.5 && abs(objeto - objetoDa(an)) > 0.5) transformed = vec3(0.0);
          vCorPessoa = parte < 0.5 ? iPele : (parte < 1.5 ? iRoupa : (parte < 2.5 ? iCabelo : corObj));
          bool sentado = iAnim.z > 0.5 && iAnim.z < 1.5;
          bool agachado = iAnim.z > 1.5;
          if (balanco != 0.0) {
            float ang = balanco * sin(uTempo * 9.0 + iAnim.x) * 0.55 * iAnim.y;
            if (pivo < 1.0) {
              // Pernas: esticadas para a frente (sentado) ou para trás, de joelhos (agachado).
              if (sentado) ang = -1.5708;
              else if (agachado) ang = 1.2;
            } else {
              vec3 b = bracos(an, tt);
              float pose = balanco > 0.0 ? b.x : b.y;
              if (b.z > 0.5 && pose < 50.0) ang = pose;
              else if (sentado) ang = -0.75;
              else if (agachado) ang = -0.9;
            }
            float dy = transformed.y - pivo;
            float c = cos(ang);
            float s = sin(ang);
            transformed.y = pivo + dy * c - transformed.z * s;
            transformed.z = dy * s + transformed.z * c;
          }
          // Leve sobe e desce do corpo ao andar.
          transformed.y += abs(sin(uTempo * 9.0 + iAnim.x)) * 0.05 * iAnim.y;
          if (sentado) transformed.y -= 0.62;
          if (agachado) transformed.y -= 0.51;`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vCorPessoa;')
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vCorPessoa;');
    };
    this.mesh = new THREE.InstancedMesh(geo, mat, capacidade);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false; // o corte é feito por pessoa, abaixo

    const geoPontos = new THREE.BufferGeometry();
    geoPontos.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array(capacidade * 3), 3).setUsage(THREE.DynamicDrawUsage),
    );
    geoPontos.setAttribute(
      'color',
      new THREE.BufferAttribute(new Float32Array(capacidade * 3), 3).setUsage(THREE.DynamicDrawUsage),
    );
    this.pontos = new THREE.Points(
      geoPontos,
      new THREE.PointsMaterial({ size: 5, sizeAttenuation: false, vertexColors: true, fog: false }),
    );
    this.pontos.frustumCulled = false;
    const geoLider = new THREE.BufferGeometry();
    geoLider.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array(capacidade * 3), 3).setUsage(THREE.DynamicDrawUsage),
    );
    geoLider.setAttribute(
      'color',
      new THREE.BufferAttribute(new Float32Array(capacidade * 3), 3).setUsage(THREE.DynamicDrawUsage),
    );
    this.lideres = new THREE.Points(
      geoLider,
      new THREE.PointsMaterial({
        size: 15,
        sizeAttenuation: false,
        vertexColors: true,
        map: texturaLosango(),
        transparent: true,
        alphaTest: 0.3,
        depthTest: false,
        fog: false,
      }),
    );
    this.lideres.frustumCulled = false;
    this.lideres.renderOrder = 3;
    this.sombras = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(1.5, 1.5).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        map: texturaSombra(),
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
      }),
      capacidade,
    );
    this.sombras.frustumCulled = false;
    this.sombras.count = 0;
    const geoLinhas = new THREE.BufferGeometry();
    geoLinhas.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX_LINHAS * 6), 3));
    geoLinhas.setAttribute('color', new THREE.BufferAttribute(new Float32Array(MAX_LINHAS * 6), 3));
    this.linhas = new THREE.LineSegments(
      geoLinhas,
      new THREE.LineBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0.85,
        depthTest: false,
        fog: false,
      }),
    );
    this.linhas.frustumCulled = false;
    this.linhas.renderOrder = 2;
    this.grupo.add(this.mesh, this.sombras, this.pontos, this.lideres, this.linhas);
  }

  /** Liga (cores por espaço) ou desliga (null) a camada de cores. */
  definirCamada(cores: Uint32Array | null): void {
    this.camada = cores;
    // Com camada, os pontinhos crescem um pouco para a cor ser lida de longe.
    (this.pontos.material as THREE.PointsMaterial).size = cores ? 7 : 5;
  }

  /** Linhas da pessoa `origem` até cada alvo (cor RGB empacotada). origem 0 = sem linhas. */
  definirRelacoes(origem: number, alvos: { uid: number; cor: number }[]): void {
    this.relOrigem = origem;
    this.relAlvos = alvos.slice(0, MAX_LINHAS);
  }

  private atualizarLinhas(): void {
    const geo = this.linhas.geometry;
    const pos = geo.getAttribute('position') as THREE.BufferAttribute;
    const cor = geo.getAttribute('color') as THREE.BufferAttribute;
    let n = 0;
    const de = this.relOrigem ? this.uids.indexOf(this.relOrigem) : -1;
    if (de >= 0 && !Number.isNaN(this.posicoes[de * 3])) {
      const x0 = this.posicoes[de * 3];
      const y0 = this.posicoes[de * 3 + 1] + 1.2;
      const z0 = this.posicoes[de * 3 + 2];
      for (const a of this.relAlvos) {
        const j = this.uids.indexOf(a.uid);
        if (j < 0 || j * 3 >= this.posicoes.length || Number.isNaN(this.posicoes[j * 3])) continue;
        const r = ((a.cor >> 16) & 255) / 255;
        const g = ((a.cor >> 8) & 255) / 255;
        const b = (a.cor & 255) / 255;
        pos.setXYZ(n * 2, x0, y0, z0);
        pos.setXYZ(n * 2 + 1, this.posicoes[j * 3], this.posicoes[j * 3 + 1] + 1.2, this.posicoes[j * 3 + 2]);
        cor.setXYZ(n * 2, r, g, b);
        cor.setXYZ(n * 2 + 1, r, g, b);
        n++;
      }
    }
    geo.setDrawRange(0, n * 2);
    pos.needsUpdate = cor.needsUpdate = true;
  }

  /** Novo quadro de posições do worker. */
  receberQuadro(posicoes: Float32Array, agora: number): void {
    // Se o número de espaços mudou, recomeça a interpolação.
    this.anterior = this.atual.length === posicoes.length ? this.atual : posicoes;
    this.atual = posicoes;
    this.tAnterior = this.tAtual || agora - 33;
    this.tAtual = agora;
  }

  /** Nova aparência (quando alguém nasce, morre ou cresce). */
  receberAparencias(dados: Float32Array, uids: Uint32Array): void {
    this.aparencia = dados;
    this.uids = uids;
  }

  /** Atualiza as instâncias. Chamar a cada quadro de renderização. */
  atualizar(camera: THREE.PerspectiveCamera, agora: number, tempoSeg: number): void {
    this.uTempo.value = tempoSeg;
    const n = Math.min(this.cap, this.atual.length / CAMPOS_QUADRO, this.uids.length);
    if (this.posicoes.length !== n * 3) this.posicoes = new Float32Array(n * 3);
    const intervalo = Math.max(1, this.tAtual - this.tAnterior);
    // Desenha um quadro "atrasado", indo do anterior ao atual: movimento suave sem adivinhar o futuro.
    const t = Math.min(1, Math.max(0, (agora - this.tAtual) / intervalo));

    const frustum = new THREE.Frustum().setFromProjectionMatrix(
      new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    );
    const esfera = new THREE.Sphere(new THREE.Vector3(), 1.5);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const qDeitado = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
    const eixoY = new THREE.Vector3(0, 1, 0);
    const pos = new THREE.Vector3();
    const esc = new THREE.Vector3();
    const posPontos = this.pontos.geometry.getAttribute('position') as THREE.BufferAttribute;
    const corPontos = this.pontos.geometry.getAttribute('color') as THREE.BufferAttribute;
    let nMesh = 0;
    let nPontos = 0;
    let nLideres = 0;
    const posLider = this.lideres.geometry.getAttribute('position') as THREE.BufferAttribute;
    const corLider = this.lideres.geometry.getAttribute('color') as THREE.BufferAttribute;
    this.visiveis.length = 0;
    this.fontesFumaca.length = 0;
    const cx = camera.position.x;
    const cy = camera.position.y;
    const cz = camera.position.z;

    for (let i = 0; i < n; i++) {
      const o = i * CAMPOS_QUADRO;
      const estado = this.atual[o + 3];
      if (estado < 0) {
        this.posicoes[i * 3] = NaN;
        continue;
      }
      const ax = this.anterior[o] ?? this.atual[o];
      const az = this.anterior[o + 1] ?? this.atual[o + 1];
      // Se pulou muito (ex.: "pular 1 ano"), não interpola.
      const salto = Math.abs(this.atual[o] - ax) + Math.abs(this.atual[o + 1] - az) > 60;
      const x = salto ? this.atual[o] : ax + (this.atual[o] - ax) * t;
      const z = salto ? this.atual[o + 1] : az + (this.atual[o + 1] - az) * t;
      const y = Math.max(this.altura(x, z), -0.6);
      this.posicoes[i * 3] = x;
      this.posicoes[i * 3 + 1] = y;
      this.posicoes[i * 3 + 2] = z;
      esfera.center.set(x, y + 0.8, z);
      if (!frustum.intersectsSphere(esfera)) continue;
      const d2 = (x - cx) ** 2 + (y - cy) ** 2 + (z - cz) ** 2;
      const a = i * CAMPOS_APARENCIA;
      const escala = this.aparencia[a + 9] || 1;
      const lider = this.atual[o + 5] ?? 0;
      if (lider > 0) {
        const c = lider - 1;
        const longe = d2 > this.distPonto * this.distPonto;
        posLider.setXYZ(nLideres, x, y + (longe ? 1 : 2.5 * escala), z);
        corLider.setXYZ(nLideres, ((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255);
        nLideres++;
      }
      const cc = this.camada && i < this.camada.length ? this.camada[i] : 0;
      const cr = cc ? (((cc - 1) >> 16) & 255) / 255 : this.aparencia[a + 3];
      const cg = cc ? (((cc - 1) >> 8) & 255) / 255 : this.aparencia[a + 4];
      const cb = cc ? ((cc - 1) & 255) / 255 : this.aparencia[a + 5];
      if (d2 > this.distPonto * this.distPonto) {
        posPontos.setXYZ(nPontos, x, y + 1, z);
        corPontos.setXYZ(nPontos, cr, cg, cb);
        nPontos++;
        continue;
      }
      // Rumo interpolado pelo caminho mais curto.
      const r0 = this.anterior[o + 2] ?? this.atual[o + 2];
      let dr = this.atual[o + 2] - r0;
      dr = Math.atan2(Math.sin(dr), Math.cos(dr));
      const rumo = r0 + dr * t;
      q.setFromAxisAngle(eixoY, rumo);
      pos.set(x, y, z);
      esc.set(escala, escala, escala);
      if (estado === DORMINDO) {
        q.multiply(qDeitado);
        pos.y += 0.12 * escala;
      }
      const anim = this.debugAnim >= 0 ? this.debugAnim : (this.atual[o + 4] ?? 0);
      if (anim === ACENDER_FOGO && d2 < 120 * 120) {
        // A fumaça sai do chão, na frente das mãos.
        this.fontesFumaca.push(
          x + Math.sin(rumo) * 0.45 * escala,
          y + 0.15,
          z + Math.cos(rumo) * 0.45 * escala,
        );
      }
      m.compose(pos, q, esc);
      this.mesh.setMatrixAt(nMesh, m);
      m.makeScale(escala, 1, escala).setPosition(x, y + 0.06, z);
      this.sombras.setMatrixAt(nMesh, m);
      // Cores e animação acompanham o índice da instância desenhada.
      this.corPele.setXYZ(nMesh, this.aparencia[a], this.aparencia[a + 1], this.aparencia[a + 2]);
      this.corRoupa.setXYZ(nMesh, cr, cg, cb);
      this.corCabelo.setXYZ(nMesh, this.aparencia[a + 6], this.aparencia[a + 7], this.aparencia[a + 8]);
      this.anim.setXYZW(
        nMesh,
        (i * 2.399) % 6.283,
        estado === ANDANDO ? 1 : 0,
        this.debugPose >= 0 ? this.debugPose : estado === SENTADO ? 1 : estado === AGACHADO ? 2 : 0,
        anim,
      );
      this.visiveis.push(i);
      nMesh++;
    }
    this.mesh.count = this.sombras.count = nMesh;
    this.sombras.instanceMatrix.needsUpdate = true;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.corPele.needsUpdate = this.corRoupa.needsUpdate = this.corCabelo.needsUpdate = true;
    this.anim.needsUpdate = true;
    this.pontos.geometry.setDrawRange(0, nPontos);
    this.lideres.geometry.setDrawRange(0, nLideres);
    posLider.needsUpdate = true;
    corLider.needsUpdate = true;
    posPontos.needsUpdate = true;
    corPontos.needsUpdate = true;
    this.atualizarLinhas();
  }

  /**
   * Pessoa mais próxima de um toque na tela (em pixels), ou -1.
   * Considera bonecos e pontinhos; prefere o mais perto da câmera em caso de empate.
   */
  escolher(
    xTela: number,
    yTela: number,
    camera: THREE.PerspectiveCamera,
    largura: number,
    altura: number,
  ): number {
    const v = new THREE.Vector3();
    let melhor = -1;
    let melhorD = 36 * 36;
    const n = this.posicoes.length / 3;
    for (let i = 0; i < n; i++) {
      const x = this.posicoes[i * 3];
      if (Number.isNaN(x)) continue;
      v.set(x, this.posicoes[i * 3 + 1] + 0.9, this.posicoes[i * 3 + 2]).project(camera);
      if (v.z > 1 || v.z < -1) continue;
      const sx = ((v.x + 1) / 2) * largura;
      const sy = ((1 - v.y) / 2) * altura;
      const d = (sx - xTela) ** 2 + (sy - yTela) ** 2;
      if (d < melhorD) {
        melhorD = d;
        melhor = i;
      }
    }
    return melhor;
  }

  /** Posição atual (interpolada) de um espaço, ou null. */
  posicaoDe(i: number): THREE.Vector3 | null {
    if (i < 0 || i * 3 >= this.posicoes.length || Number.isNaN(this.posicoes[i * 3])) return null;
    return new THREE.Vector3(this.posicoes[i * 3], this.posicoes[i * 3 + 1], this.posicoes[i * 3 + 2]);
  }
}
