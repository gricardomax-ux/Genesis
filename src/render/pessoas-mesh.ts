import * as THREE from 'three';
import { indexar, simplificar } from './malha-leve';
import { DETALHE } from './peneira';
import { geometriaPessoa, materialPessoa } from './corpo';
import { Anim, LEVANDO, NA_CANOA, NA_JANGADA, NO_VELEIRO, PUXANDO } from '../shared/anim';
import {
  CAIXOTE,
  CALADO_CANOA,
  EIXO_CARRINHO,
  geoArado,
  geoCanoa,
  geoCarrinho,
  geoRodas,
  VARAL,
} from './cadeia-geo';
import { geometriasMontes } from './montes-geo';
import { CALADO_VELEIRO, CONVES_VELEIRO, geoVeleiro } from './cidade-geo';
import { CALADO_JANGADA, geoJangada } from './obras-geo';
import { inclinacao } from './pecas';
import { materialNatural } from './texturas';
import { CAMPOS_APARENCIA, CAMPOS_QUADRO } from '../sim/constantes';

/** Estado visual (igual ao enum Visual da simulação). */
const ANDANDO = 1;
const DORMINDO = 2;
const AGACHADO = 3;
const CORRENDO = 5;
const SENTADO = 6;
/** Animação de acender fogo (Anim.AcenderFogo). */
const ACENDER_FOGO = 3;

/** Distância (m) a partir da qual a pessoa vira um pontinho colorido. */
const DIST_PONTO = 260;

/** Até esta distância (m) a pessoa é desenhada com o corpo detalhado. */
const DIST_DETALHE = 32;
/** Até esta, com corpo leve; dali em diante, só o vulto. */
const DIST_LEVE = 58;

/** Um nível de detalhe: a malha instanciada e o que muda de pessoa para pessoa. */
class Lote {
  readonly mesh: THREE.InstancedMesh;
  readonly attrs: Record<
    'iPele' | 'iRoupa' | 'iCabelo' | 'iAnim' | 'iCorpo' | 'iPovo',
    THREE.InstancedBufferAttribute
  >;
  n = 0;

  constructor(geo: THREE.BufferGeometry, mat: THREE.Material, cap: number) {
    const a = (t: number) =>
      new THREE.InstancedBufferAttribute(new Float32Array(cap * t), t).setUsage(
        THREE.DynamicDrawUsage,
      ) as THREE.InstancedBufferAttribute;
    this.attrs = { iPele: a(3), iRoupa: a(3), iCabelo: a(3), iAnim: a(4), iCorpo: a(4), iPovo: a(3) };
    geo = indexar(geo);
    for (const [k, v] of Object.entries(this.attrs)) geo.setAttribute(k, v);
    this.mesh = new THREE.InstancedMesh(geo, mat, cap);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false; // o corte é feito por pessoa
  }

  enviar(): void {
    this.mesh.count = this.n;
    this.mesh.instanceMatrix.needsUpdate = true;
    for (const v of Object.values(this.attrs)) v.needsUpdate = true;
  }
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

/** Jangadas desenhadas ao mesmo tempo, com alguém em cima. */
const MAX_JANGADAS = 60;
/** Altura dos troncos em que se pisa, a partir da água (m); na canoa, o fundo dela. */
const CONVES = 0.19;
const FUNDO_CANOA = 0.05;
/** O fundo do caixote é menor que um monte no chão. */
const CARGA_NO_CARRINHO = 0.55;

/** Máximo de linhas de relação desenhadas. */
const MAX_LINHAS = 40;

/**
 * Desenha todas as pessoas: de perto, o corpo detalhado; a meia distância, uma versão leve;
 * de longe, pontinhos (THREE.Points). Corta quem está fora da câmera.
 * As posições chegam do worker e são interpoladas entre dois quadros para ficarem suaves.
 */
/** Daqui para lá (m²) não se vê se alguém está em cima do piso de uma casa. */
const LONGE_DO_PISO = 200 ** 2;

export class PessoasMesh {
  readonly grupo = new THREE.Group();
  private perto: Lote;
  private longe: Lote;
  private readonly vulto: Lote;
  private pontos: THREE.Points;
  /** Marcador dos líderes (cor do povo): ponto grande de longe, losango sobre a cabeça de perto. */
  private lideres: THREE.Points;
  private cap: number;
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
  debugCarga = -1;
  /** Espaços desenhados como boneco neste quadro (para seleção por toque). */
  private visiveis: number[] = [];
  /** Cor de cada espaço na camada ativa (RGB + 1; 0 = cor normal), ou null sem camada. */
  private camada: Uint32Array | null = null;
  /** Sombra redonda e macia no chão, embaixo de cada boneco. */
  private sombras: THREE.InstancedMesh;
  /** Jangadas no meio da água, debaixo de quem rema ou pesca. */
  private jangadas: THREE.InstancedMesh;
  private canoas: THREE.InstancedMesh;
  private veleiros: THREE.InstancedMesh;
  /** Carrinhos e arados sendo puxados, e o que vai em cada carrinho. */
  private carrinhos: THREE.InstancedMesh;
  private rodas: THREE.InstancedMesh;
  private arados: THREE.InstancedMesh;
  private readonly cargas = new Map<number, THREE.InstancedMesh>();
  private geosCarga: THREE.BufferGeometry[] | null = null;
  /** Quanto as rodas de cada um já giraram, e onde ele estava. */
  private readonly giros = new Map<number, [number, number, number]>();
  /** Linhas de relação da pessoa selecionada. */
  private linhas: THREE.LineSegments;
  private relOrigem = 0;
  private relAlvos: { uid: number; cor: number }[] = [];

  /** Altura do piso de uma casa sobre estacas em (x, z), ou -Infinity (posto por quem desenha as casas). */
  pisoEm: (x: number, z: number) => number = () => -Infinity;

  constructor(
    capacidade: number,
    private readonly altura: (x: number, z: number) => number,
    /** Altura da superfície da água, onde houver. */
    private readonly superficie: (x: number, z: number) => number,
  ) {
    this.cap = capacidade;
    const mat = materialPessoa(this.uTempo);
    this.perto = new Lote(geometriaPessoa(true), mat, capacidade);
    const leve = geometriaPessoa(false);
    this.longe = new Lote(leve, mat, capacidade);
    this.vulto = new Lote(simplificar(leve, 0.075, ['peca']), mat, capacidade);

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
    this.jangadas = new THREE.InstancedMesh(
      geoJangada(),
      materialNatural({ side: THREE.DoubleSide }, 'pedra'),
      MAX_JANGADAS,
    );
    this.canoas = this.deLevar(geoCanoa());
    this.veleiros = this.deLevar(geoVeleiro());
    this.carrinhos = this.deLevar(geoCarrinho(false));
    this.rodas = this.deLevar(geoRodas());
    this.arados = this.deLevar(geoArado());
    this.jangadas.frustumCulled = false;
    this.jangadas.count = 0;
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
    this.grupo.add(
      this.perto.mesh,
      this.longe.mesh,
      this.vulto.mesh,
      this.jangadas,
      this.sombras,
      this.pontos,
      this.lideres,
      this.linhas,
    );
  }

  /** Malha de uma coisa que as pessoas levam consigo. */
  private deLevar(geo: THREE.BufferGeometry): THREE.InstancedMesh {
    const m = new THREE.InstancedMesh(geo, this.jangadas.material, MAX_JANGADAS);
    m.frustumCulled = false;
    m.count = 0;
    this.grupo.add(m);
    return m;
  }

  /** Põe atrás da pessoa o carrinho (com a carga e as rodas girando) ou o arado que ela puxa. */
  private rebocar(i: number, qual: number, carga: number, x: number, z: number, rumo: number): void {
    const [sen, cos] = [Math.sin(rumo), Math.cos(rumo)];
    const longe = qual === 1 ? VARAL : 1.45;
    const [ex, ez] = [x - sen * longe, z - cos * longe];
    const [y, na] = [this.altura(ex, ez), this.altura(x, z)];
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rumo);
    const sobe = new THREE.Quaternion().setFromAxisAngle(
      new THREE.Vector3(1, 0, 0),
      -Math.atan2(na - y, longe),
    );
    const um = new THREE.Vector3(1, 1, 1);
    const malha = qual === 1 ? this.carrinhos : this.arados;
    if (malha.count >= MAX_JANGADAS) return;
    q.multiply(sobe);
    const p = new THREE.Vector3(ex, y, ez);
    malha.setMatrixAt(malha.count++, m.compose(p, q, um));
    if (qual !== 1) return;
    const [giro, ax, az] = this.giros.get(this.uids[i]) ?? [0, x, z];
    const andou = Math.hypot(x - ax, z - az);
    const novo = (giro + (andou < 5 ? andou : 0) / EIXO_CARRINHO) % (Math.PI * 2);
    if (this.giros.size > 300) this.giros.clear();
    this.giros.set(this.uids[i], [novo, x, z]);
    const eixo = new THREE.Vector3(0, EIXO_CARRINHO, 0).applyQuaternion(q).add(p);
    const roda = q
      .clone()
      .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), novo));
    this.rodas.setMatrixAt(this.rodas.count++, m.compose(eixo, roda, um));
    if (!carga) return;
    let c = this.cargas.get(carga);
    if (!c) {
      this.geosCarga ??= geometriasMontes();
      if (!this.geosCarga[carga - 1]) return;
      this.cargas.set(carga, (c = this.deLevar(this.geosCarga[carga - 1])));
    }
    if (c.count >= MAX_JANGADAS) return;
    const dentro = new THREE.Vector3(0, CAIXOTE + 0.03, -0.07).applyQuaternion(q).add(p);
    // Tronco e galho são compridos: passam do caixote.
    const e = CARGA_NO_CARRINHO * (carga <= 2 ? 1.25 : 1);
    c.setMatrixAt(c.count++, m.compose(dentro, q, um.set(e, e, e)));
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

  /** As mesmas pessoas, medidas a partir de outro ponto (a cena mudou de âncora). */
  remedir(anterior: Float32Array, atual: Float32Array): void {
    this.anterior = anterior;
    this.atual = atual;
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
    const eixoZ = new THREE.Vector3(0, 0, 1);
    const um = new THREE.Vector3(1, 1, 1);
    const base = new THREE.Vector3();
    const balanco = new THREE.Quaternion();
    const levadas = [
      this.jangadas,
      this.canoas,
      this.veleiros,
      this.carrinhos,
      this.rodas,
      this.arados,
      ...this.cargas.values(),
    ];
    for (const l of levadas) l.count = 0;
    const pos = new THREE.Vector3();
    const esc = new THREE.Vector3();
    const posPontos = this.pontos.geometry.getAttribute('position') as THREE.BufferAttribute;
    const corPontos = this.pontos.geometry.getAttribute('color') as THREE.BufferAttribute;
    let nMesh = 0;
    this.perto.n = this.longe.n = this.vulto.n = 0;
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
      const gesto = this.atual[o + 4] ?? 0;
      const anim = this.debugAnim >= 0 ? this.debugAnim : gesto % LEVANDO;
      const carga = this.debugCarga >= 0 ? this.debugCarga : Math.floor((gesto % PUXANDO) / LEVANDO);
      const reboque = Math.floor(gesto / PUXANDO);
      const naCanoa = carga === NA_CANOA;
      const naVela = carga === NO_VELEIRO;
      const [conves, calado] = naVela
        ? [CONVES_VELEIRO - CALADO_VELEIRO, CALADO_VELEIRO]
        : naCanoa
          ? [FUNDO_CANOA, CALADO_CANOA]
          : [CONVES, CALADO_JANGADA];
      const boia = anim === Anim.Remar || carga === NA_JANGADA || naCanoa || naVela;
      // Em cima da jangada, sobe e desce devagar com a água.
      const y = boia
        ? this.superficie(x, z) + conves + Math.sin(tempoSeg * 1.3 + i) * 0.03
        : (x - cx) ** 2 + (z - cz) ** 2 < LONGE_DO_PISO
          ? Math.max(this.altura(x, z), this.pisoEm(x, z))
          : this.altura(x, z);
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
      const barco = naVela ? this.veleiros : naCanoa ? this.canoas : this.jangadas;
      if (reboque && d2 < LONGE_DO_PISO)
        this.rebocar(i, reboque, anim === Anim.Puxar ? carga : 0, x, z, rumo);
      if (boia && barco.count < MAX_JANGADAS) {
        balanco.setFromAxisAngle(eixoZ, Math.sin(tempoSeg * 0.9 + i * 2) * 0.025);
        m.compose(
          base.set(x, y - conves - calado, z),
          balanco.premultiply(q).premultiply(inclinacao(this.superficie, x, z, 1.4)),
          um,
        );
        barco.setMatrixAt(barco.count++, m);
      }
      if (anim === ACENDER_FOGO && d2 < 120 * 120) {
        // A fumaça sai do chão, na frente das mãos.
        this.fontesFumaca.push(
          x + Math.sin(rumo) * 0.45 * escala,
          y + 0.15,
          z + Math.cos(rumo) * 0.45 * escala,
        );
      }
      m.compose(pos, q, esc);
      const lote =
        d2 < (DIST_DETALHE * DETALHE.valor) ** 2
          ? this.perto
          : d2 < (DIST_LEVE * DETALHE.valor) ** 2
            ? this.longe
            : this.vulto;
      const k = lote.n++;
      const at = lote.attrs;
      const ap = this.aparencia;
      lote.mesh.setMatrixAt(k, m);
      at.iPele.setXYZ(k, ap[a], ap[a + 1], ap[a + 2]);
      at.iRoupa.setXYZ(k, cr, cg, cb);
      at.iCabelo.setXYZ(k, ap[a + 6], ap[a + 7], ap[a + 8]);
      at.iAnim.setXYZW(
        k,
        (i * 2.399) % 6.283,
        estado === CORRENDO ? 2 : estado === ANDANDO ? 1 : 0,
        (this.debugPose >= 0
          ? this.debugPose
          : estado === SENTADO || naCanoa
            ? 1
            : estado === AGACHADO
              ? 2
              : 0) +
          4 * carga,
        anim,
      );
      const idade = ap[a + 11];
      at.iCorpo.setXYZW(
        k,
        ap[a + 10] + 2 * (ap[a + 12] || 0),
        Math.max(0, 1 - idade / 15),
        Math.min(1, Math.max(0, (idade - 45) / 25)),
        (this.uids[i] * 0.6180339) % 1,
      );
      if (lider > 0)
        at.iPovo.setXYZ(
          k,
          (((lider - 1) >> 16) & 255) / 255,
          (((lider - 1) >> 8) & 255) / 255,
          ((lider - 1) & 255) / 255,
        );
      else at.iPovo.setXYZ(k, -1, -1, -1);
      m.makeScale(escala, 1, escala).setPosition(x, y + 0.06, z);
      this.sombras.setMatrixAt(nMesh, m);
      this.visiveis.push(i);
      nMesh++;
    }
    this.perto.enviar();
    this.longe.enviar();
    this.vulto.enviar();
    for (const l of levadas) l.instanceMatrix.needsUpdate = true;
    for (const l of this.cargas.values()) l.instanceMatrix.needsUpdate = true;
    this.sombras.count = nMesh;
    this.sombras.instanceMatrix.needsUpdate = true;
    this.pontos.geometry.setDrawRange(0, nPontos);
    // Vistos de uma cidade vizinha, do tamanho e da cor de gente; do alto, pontos que se acham no mapa.
    const alto = THREE.MathUtils.smoothstep(camera.position.y, 350, 1500);
    const mat = this.pontos.material as THREE.PointsMaterial;
    if (!this.camada) {
      mat.size = 2 + 3 * alto;
      mat.color.setScalar(0.5 + 0.5 * alto);
    } else mat.color.setScalar(1);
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

  /** Tamanho em relação a um adulto. */
  tamanhoDe(i: number): number {
    return this.aparencia[i * CAMPOS_APARENCIA + 9] || 1;
  }

  /** Posição atual (interpolada) de um espaço, ou null. */
  posicaoDe(i: number): THREE.Vector3 | null {
    if (i < 0 || i * 3 >= this.posicoes.length || Number.isNaN(this.posicoes[i * 3])) return null;
    return new THREE.Vector3(this.posicoes[i * 3], this.posicoes[i * 3 + 1], this.posicoes[i * 3 + 2]);
  }
}
