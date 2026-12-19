import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CAMPOS_APARENCIA, CAMPOS_QUADRO } from '../sim/constantes';

/** Estado visual (igual ao enum Visual da simulação). */
const ANDANDO = 1;
const DORMINDO = 2;
const AGACHADO = 3;
const SENTADO = 6;

/** Distância (m) a partir da qual a pessoa vira um pontinho colorido. */
const DIST_PONTO = 260;

/**
 * Cria uma peça do boneco com atributos:
 * parte (0 pele, 1 roupa, 2 cabelo), balanco (+1/-1 balança ao andar, 0 fixo), pivo (altura do eixo).
 */
function peca(geo: THREE.BufferGeometry, parte: number, balanco: number, pivo: number): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const n = g.getAttribute('position').count;
  g.setAttribute('parte', new THREE.BufferAttribute(new Float32Array(n).fill(parte), 1));
  g.setAttribute('balanco', new THREE.BufferAttribute(new Float32Array(n).fill(balanco), 1));
  g.setAttribute('pivo', new THREE.BufferAttribute(new Float32Array(n).fill(pivo), 1));
  g.deleteAttribute('uv');
  return g;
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
  return mergeGeometries(partes)!;
}

/**
 * Desenha todas as pessoas: de perto, bonecos (um InstancedMesh, uma chamada de desenho);
 * de longe, pontinhos (THREE.Points). Corta quem está fora da câmera.
 * As posições chegam do worker e são interpoladas entre dois quadros para ficarem suaves.
 */
export class PessoasMesh {
  readonly grupo = new THREE.Group();
  private mesh: THREE.InstancedMesh;
  private pontos: THREE.Points;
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
  /** Espaços desenhados como boneco neste quadro (para seleção por toque). */
  private visiveis: number[] = [];

  constructor(
    capacidade: number,
    private readonly altura: (x: number, z: number) => number,
  ) {
    this.cap = capacidade;
    const geo = geometriaBoneco();
    this.corPele = new THREE.InstancedBufferAttribute(new Float32Array(capacidade * 3), 3);
    this.corRoupa = new THREE.InstancedBufferAttribute(new Float32Array(capacidade * 3), 3);
    this.corCabelo = new THREE.InstancedBufferAttribute(new Float32Array(capacidade * 3), 3);
    this.anim = new THREE.InstancedBufferAttribute(new Float32Array(capacidade * 3), 3);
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
          attribute vec3 iPele;
          attribute vec3 iRoupa;
          attribute vec3 iCabelo;
          attribute vec3 iAnim; // x = fase, y = andando (0 ou 1), z = pose (1 sentado)
          uniform float uTempo;
          varying vec3 vCorPessoa;`,
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          vCorPessoa = parte < 0.5 ? iPele : (parte < 1.5 ? iRoupa : iCabelo);
          // Balanço de pernas e braços ao andar: gira a peça em volta do eixo (quadril/ombro).
          // Sentado no chão: pernas esticadas para a frente, braços apoiados nos joelhos.
          bool sentado = iAnim.z > 0.5 && iAnim.z < 1.5;
          if (balanco != 0.0) {
            float ang = balanco * sin(uTempo * 9.0 + iAnim.x) * 0.55 * iAnim.y;
            if (sentado) ang = pivo < 1.0 ? -1.5708 : -0.75;
            float dy = transformed.y - pivo;
            float c = cos(ang);
            float s = sin(ang);
            transformed.y = pivo + dy * c - transformed.z * s;
            transformed.z = dy * s + transformed.z * c;
          }
          // Leve sobe e desce do corpo ao andar.
          transformed.y += abs(sin(uTempo * 9.0 + iAnim.x)) * 0.05 * iAnim.y;
          if (sentado) transformed.y -= 0.62;`,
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
    this.grupo.add(this.mesh, this.pontos);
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
    this.visiveis.length = 0;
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
      if (d2 > DIST_PONTO * DIST_PONTO) {
        posPontos.setXYZ(nPontos, x, y + 1, z);
        corPontos.setXYZ(nPontos, this.aparencia[a + 3], this.aparencia[a + 4], this.aparencia[a + 5]);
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
      } else if (estado === AGACHADO) {
        esc.y *= 0.78;
      }
      m.compose(pos, q, esc);
      this.mesh.setMatrixAt(nMesh, m);
      // Cores e animação acompanham o índice da instância desenhada.
      this.corPele.setXYZ(nMesh, this.aparencia[a], this.aparencia[a + 1], this.aparencia[a + 2]);
      this.corRoupa.setXYZ(nMesh, this.aparencia[a + 3], this.aparencia[a + 4], this.aparencia[a + 5]);
      this.corCabelo.setXYZ(nMesh, this.aparencia[a + 6], this.aparencia[a + 7], this.aparencia[a + 8]);
      this.anim.setXYZ(nMesh, (i * 2.399) % 6.283, estado === ANDANDO ? 1 : 0, estado === SENTADO ? 1 : 0);
      this.visiveis.push(i);
      nMesh++;
    }
    this.mesh.count = nMesh;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.corPele.needsUpdate = this.corRoupa.needsUpdate = this.corCabelo.needsUpdate = true;
    this.anim.needsUpdate = true;
    this.pontos.geometry.setDrawRange(0, nPontos);
    posPontos.needsUpdate = true;
    corPontos.needsUpdate = true;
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
