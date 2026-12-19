import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { pintar } from './cenario-mesh';

const CAP = 400;
/** Campos por construção (igual a CAMPOS_CONSTRUCAO na simulação): tipo, x, z, valor, rot, grupo. */
const CAMPOS = 6;

// Tipos (mesma ordem de TipoConstrucao na simulação).
const FOGUEIRA = 0;
const PINTURA = 5;
const PILHA = 6;
const ROCA = 9;
const CURRAL = 10;
const N_TIPOS = 11;

function geoFogueira(): THREE.BufferGeometry {
  const partes: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 3; k++) {
    const lenha = new THREE.BoxGeometry(0.18, 0.18, 1.3);
    lenha.rotateY((k * Math.PI) / 3);
    lenha.translate(0, 0.1, 0);
    partes.push(pintar(lenha, '#4a3020'));
  }
  for (let k = 0; k < 7; k++) {
    const pedra = new THREE.DodecahedronGeometry(0.17, 0);
    const a = (k / 7) * Math.PI * 2;
    pedra.translate(Math.sin(a) * 0.75, 0.08, Math.cos(a) * 0.75);
    partes.push(pintar(pedra, '#77726a'));
  }
  return mergeGeometries(partes)!;
}

function geoAbrigo(): THREE.BufferGeometry {
  const cone = new THREE.ConeGeometry(2, 2.6, 5, 1, true);
  cone.translate(0, 1.3, 0);
  return pintar(cone, '#7a5a36');
}

function geoCabana(): THREE.BufferGeometry {
  const parede = new THREE.CylinderGeometry(2.2, 2.3, 1.7, 8);
  parede.translate(0, 0.85, 0);
  const teto = new THREE.ConeGeometry(2.8, 1.8, 8);
  teto.translate(0, 2.6, 0);
  const porta = new THREE.BoxGeometry(0.9, 1.2, 0.1);
  porta.translate(0, 0.6, 2.25);
  return mergeGeometries([pintar(parede, '#8b6b45'), pintar(teto, '#b59a5a'), pintar(porta, '#2a1d12')])!;
}

function geoCerca(): THREE.BufferGeometry {
  const partes: THREE.BufferGeometry[] = [];
  const n = 36;
  const raio = 18;
  for (let k = 0; k < n; k++) {
    if (k === 0 || k === 1) continue; // abertura
    const a = (k / n) * Math.PI * 2;
    const poste = new THREE.BoxGeometry(0.2, 1.3, 0.2);
    poste.translate(Math.sin(a) * raio, 0.65, Math.cos(a) * raio);
    partes.push(pintar(poste, '#6b4a2f'));
  }
  return mergeGeometries(partes)!;
}

function geoTotem(): THREE.BufferGeometry {
  const partes: THREE.BufferGeometry[] = [];
  const cores = ['#8b5a2b', '#c0392b', '#8b5a2b', '#e0b040', '#8b5a2b'];
  cores.forEach((cor, k) => {
    const seg = new THREE.CylinderGeometry(0.4, 0.45, 1, 6);
    seg.translate(0, 0.5 + k, 0);
    partes.push(pintar(seg, cor));
  });
  const asas = new THREE.BoxGeometry(1.8, 0.25, 0.3);
  asas.translate(0, 4.3, 0);
  partes.push(pintar(asas, '#5a3a1a'));
  return mergeGeometries(partes)!;
}

/**
 * Pintura rupestre desenhada num canvas: bichos, mãos em negativo e pontinhos,
 * em vermelho, ocre e carvão, com fundo transparente (fica grudada na rocha).
 */
function texturaPintura(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const g = c.getContext('2d')!;
  // Sorteio fixo (só enfeite): a mesma pintura em toda caverna, variada por espelho e tamanho.
  let semente = 7;
  const r = () => {
    semente = (semente * 16807) % 2147483647;
    return semente / 2147483647;
  };
  const cores = ['rgba(150,45,25,0.85)', 'rgba(185,115,40,0.85)', 'rgba(40,28,22,0.8)'];
  const bicho = (x: number, y: number, e: number, cor: string, chifre: boolean, tromba = false) => {
    g.fillStyle = cor;
    g.strokeStyle = cor;
    g.lineWidth = 5 * e;
    g.lineCap = 'round';
    g.beginPath();
    g.ellipse(x, y, 42 * e, 20 * e, 0, 0, Math.PI * 2);
    g.fill();
    // Cabeça e pescoço.
    g.beginPath();
    g.moveTo(x + 30 * e, y - 8 * e);
    g.lineTo(x + 55 * e, y - 26 * e);
    g.stroke();
    g.beginPath();
    g.ellipse(x + 60 * e, y - 28 * e, 11 * e, 7 * e, -0.3, 0, Math.PI * 2);
    g.fill();
    if (tromba) {
      g.beginPath();
      g.moveTo(x + 68 * e, y - 26 * e);
      g.quadraticCurveTo(x + 80 * e, y, x + 72 * e, y + 18 * e);
      g.stroke();
    }
    if (chifre) {
      g.lineWidth = 3 * e;
      for (const d of [-1, 1]) {
        g.beginPath();
        g.moveTo(x + 58 * e, y - 34 * e);
        g.lineTo(x + (58 + d * 10) * e, y - 55 * e);
        g.lineTo(x + (58 + d * 18) * e, y - 60 * e);
        g.stroke();
      }
      g.lineWidth = 5 * e;
    }
    // Pernas.
    for (const dx of [-28, -14, 16, 30]) {
      g.beginPath();
      g.moveTo(x + dx * e, y + 12 * e);
      g.lineTo(x + (dx + 3) * e, y + 42 * e);
      g.stroke();
    }
  };
  const mao = (x: number, y: number, e: number, cor: string) => {
    g.fillStyle = cor;
    g.beginPath();
    g.ellipse(x, y, 13 * e, 16 * e, 0, 0, Math.PI * 2);
    g.fill();
    const dedos = [-0.9, -0.35, 0, 0.35, 0.9];
    dedos.forEach((a, k) => {
      g.save();
      g.translate(x, y);
      g.rotate(a * 0.5);
      g.fillRect(-3.5 * e, -16 * e - (k === 0 ? 10 : 22) * e, 7 * e, (k === 0 ? 14 : 24) * e);
      g.restore();
    });
  };
  bicho(140, 120, 1.2, cores[0], true);
  bicho(330, 150, 1.5, cores[2], false, true);
  bicho(250, 70, 0.7, cores[1], true);
  mao(440, 70, 1.1, cores[0]);
  mao(60, 200, 0.9, cores[1]);
  for (let k = 0; k < 26; k++) {
    g.fillStyle = cores[k % 3];
    g.beginPath();
    g.arc(30 + r() * 460, 20 + r() * 220, 3 + r() * 4, 0, Math.PI * 2);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function geoPintura(): THREE.BufferGeometry {
  // Só o desenho: um plano fino, virado para +z, que a tela gruda na parede da caverna.
  return new THREE.PlaneGeometry(2.2, 1.1);
}

function geoPilha(): THREE.BufferGeometry {
  const monte = new THREE.SphereGeometry(0.9, 6, 4, 0, Math.PI * 2, 0, Math.PI / 2);
  return pintar(monte, '#c0903a');
}

function geoCorpo(): THREE.BufferGeometry {
  const corpo = new THREE.BoxGeometry(0.5, 0.28, 1.5);
  corpo.translate(0, 0.14, 0);
  const cabeca = new THREE.BoxGeometry(0.3, 0.26, 0.3);
  cabeca.translate(0, 0.14, 0.9);
  return mergeGeometries([pintar(corpo, '#6b5a4a'), pintar(cabeca, '#8a7060')])!;
}

function geoTumulo(): THREE.BufferGeometry {
  const monte = new THREE.SphereGeometry(1, 6, 3, 0, Math.PI * 2, 0, Math.PI / 2);
  monte.scale(0.8, 0.45, 1.3);
  const pedra = new THREE.BoxGeometry(0.5, 0.8, 0.18);
  pedra.translate(0, 0.4, -1.2);
  return mergeGeometries([pintar(monte, '#5d4a35'), pintar(pedra, '#9a958d')])!;
}

function geoRoca(): THREE.BufferGeometry {
  // Terra revirada em sulcos.
  const partes: THREE.BufferGeometry[] = [];
  const solo = new THREE.BoxGeometry(6, 0.12, 4.5);
  solo.translate(0, 0.04, 0);
  partes.push(pintar(solo, '#5a3f26'));
  for (let k = 0; k < 4; k++) {
    const sulco = new THREE.BoxGeometry(5.6, 0.1, 0.35);
    sulco.translate(0, 0.12, -1.6 + k * 1.07);
    partes.push(pintar(sulco, '#6e4e30'));
  }
  return mergeGeometries(partes)!;
}

/** Plantas da roça (crescem em altura conforme o valor). */
function geoPlantas(): THREE.BufferGeometry {
  const partes: THREE.BufferGeometry[] = [];
  for (let l = 0; l < 4; l++)
    for (let c = 0; c < 6; c++) {
      const p = new THREE.ConeGeometry(0.22, 1, 4);
      p.translate(-2.3 + c * 0.92 + (l % 2) * 0.2, 0.5, -1.6 + l * 1.07);
      partes.push(pintar(p, c % 3 === 0 ? '#b8a040' : '#6f9a35'));
    }
  return mergeGeometries(partes)!;
}

function geoCurral(): THREE.BufferGeometry {
  const partes: THREE.BufferGeometry[] = [];
  const n = 16;
  const raio = 4;
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2;
    const poste = new THREE.BoxGeometry(0.16, 1.1, 0.16);
    poste.translate(Math.sin(a) * raio, 0.55, Math.cos(a) * raio);
    partes.push(pintar(poste, '#6b4a2f'));
    if (k === 0) continue; // porteira
    const a2 = ((k + 0.5) / n) * Math.PI * 2;
    const trave = new THREE.BoxGeometry(1.6, 0.1, 0.1);
    trave.rotateY(a2);
    trave.translate(Math.sin(a2) * raio, 0.8, Math.cos(a2) * raio);
    partes.push(pintar(trave, '#7a5a3a'));
  }
  return mergeGeometries(partes)!;
}

/** Bicho do curral (simples, para mostrar quantos há). */
function geoBicho(): THREE.BufferGeometry {
  const corpo = new THREE.BoxGeometry(0.6, 0.55, 1.1);
  corpo.translate(0, 0.7, 0);
  const cabeca = new THREE.BoxGeometry(0.35, 0.35, 0.4);
  cabeca.translate(0, 0.95, 0.65);
  const pernas: THREE.BufferGeometry[] = [];
  for (const [x, z] of [
    [-0.2, -0.4],
    [0.2, -0.4],
    [-0.2, 0.4],
    [0.2, 0.4],
  ]) {
    const perna = new THREE.BoxGeometry(0.12, 0.45, 0.12);
    perna.translate(x, 0.22, z);
    pernas.push(pintar(perna, '#4a3a2a'));
  }
  return mergeGeometries([pintar(corpo, '#8a6a4a'), pintar(cabeca, '#7a5a3a'), ...pernas])!;
}

/** Textura radial para o brilho do fogo. */
function texturaBrilho(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,200,120,1)');
  grad.addColorStop(0.35, 'rgba(255,140,50,0.5)');
  grad.addColorStop(1, 'rgba(255,100,30,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

/**
 * Construções que as pessoas fazem: fogueiras (com chama e brilho), abrigos, cabanas, cercas,
 * totens, pinturas, pilhas de comida, corpos e túmulos.
 */
/** Pontos da base usados para apoiar as construções no chão. */
const BASE = [
  [2.2, 0],
  [-2.2, 0],
  [0, 2.2],
  [0, -2.2],
];

export class ConstrucoesMesh {
  readonly grupo = new THREE.Group();
  private readonly malhas: THREE.InstancedMesh[] = [];
  private readonly chamas: THREE.InstancedMesh;
  private readonly plantas: THREE.InstancedMesh;
  private readonly bichos: THREE.InstancedMesh;
  private readonly brilho: THREE.Points;
  private readonly posChamas: THREE.Vector3[] = [];
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly p = new THREE.Vector3();
  private readonly s = new THREE.Vector3();
  private readonly eixo = new THREE.Vector3(0, 1, 0);

  /** Procura a rocha de uma caverna a partir de um ponto, numa direção (posto pelo cenário). */
  naRocha?: (
    origem: THREE.Vector3,
    dir: THREE.Vector3,
  ) => { ponto: THREE.Vector3; normal: THREE.Vector3 } | null;

  constructor(private readonly altura: (x: number, z: number) => number) {
    const mat = new THREE.MeshLambertMaterial({
      vertexColors: true,
      flatShading: true,
      side: THREE.DoubleSide,
    });
    const geos = [
      geoFogueira(),
      geoAbrigo(),
      geoCabana(),
      geoCerca(),
      geoTotem(),
      geoPintura(),
      geoPilha(),
      geoCorpo(),
      geoTumulo(),
      geoRoca(),
      geoCurral(),
    ];
    const matPintura = new THREE.MeshLambertMaterial({
      map: texturaPintura(),
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -4,
    });
    for (let t = 0; t < N_TIPOS; t++) {
      const inst = new THREE.InstancedMesh(geos[t], t === PINTURA ? matPintura : mat, CAP);
      inst.count = 0;
      inst.frustumCulled = false;
      this.malhas.push(inst);
      this.grupo.add(inst);
    }
    this.plantas = new THREE.InstancedMesh(geoPlantas(), mat, CAP);
    this.bichos = new THREE.InstancedMesh(geoBicho(), mat, CAP);
    for (const m of [this.plantas, this.bichos]) {
      m.count = 0;
      m.frustumCulled = false;
      this.grupo.add(m);
    }
    const chama = new THREE.ConeGeometry(0.45, 1.2, 5);
    chama.translate(0, 0.6, 0);
    this.chamas = new THREE.InstancedMesh(
      chama,
      new THREE.MeshBasicMaterial({ color: '#ffae3d', fog: false }),
      CAP,
    );
    this.chamas.count = 0;
    this.chamas.frustumCulled = false;
    this.grupo.add(this.chamas);

    const geoBrilho = new THREE.BufferGeometry();
    geoBrilho.setAttribute('position', new THREE.BufferAttribute(new Float32Array(CAP * 3), 3));
    geoBrilho.setDrawRange(0, 0);
    this.brilho = new THREE.Points(
      geoBrilho,
      new THREE.PointsMaterial({
        map: texturaBrilho(),
        size: 6,
        transparent: true,
        depthWrite: false,
        depthTest: false,
        blending: THREE.AdditiveBlending,
        fog: false,
      }),
    );
    this.brilho.frustumCulled = false;
    this.grupo.add(this.brilho);
  }

  /** Recebe a lista [tipo, x, z, valor, rot, grupo] por construção. */
  receber(dados: Float32Array): void {
    const contagem = new Array<number>(N_TIPOS).fill(0);
    let nPlantas = 0;
    let nBichos = 0;
    this.posChamas.length = 0;
    const posBrilho = this.brilho.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let k = 0; k < dados.length; k += CAMPOS) {
      const tipo = dados[k];
      const inst = this.malhas[tipo];
      if (!inst || contagem[tipo] >= CAP) continue;
      const x = dados[k + 1];
      const z = dados[k + 2];
      const valor = dados[k + 3];
      // Apoia no ponto mais baixo da base: em encosta a construção entra no barranco em vez de flutuar.
      let y = this.altura(x, z);
      for (const [dx, dz] of BASE) y = Math.min(y, this.altura(x + dx, z + dz));
      let e = 1;
      if (tipo === PILHA) {
        if (valor < 2) continue;
        e = 0.4 + Math.min(1.6, Math.sqrt(valor) / 9);
      }
      if (tipo === PINTURA) {
        inst.setMatrixAt(contagem[tipo]++, this.matrizPintura(x, z, dados[k + 4], k / CAMPOS));
        continue;
      }
      this.p.set(x, y, z);
      this.q.setFromAxisAngle(this.eixo, dados[k + 4]);
      this.s.set(e, e, e);
      inst.setMatrixAt(contagem[tipo]++, this.m.compose(this.p, this.q, this.s));
      if (tipo === ROCA && valor > 3 && nPlantas < CAP) {
        this.s.set(1, 0.1 + Math.min(1, valor / 120) * 0.9, 1);
        this.plantas.setMatrixAt(nPlantas++, this.m.compose(this.p, this.q, this.s));
      } else if (tipo === CURRAL) {
        // Mostra até 8 bichos em volta do centro do curral.
        const n = Math.min(8, Math.floor(valor));
        for (let b = 0; b < n && nBichos < CAP; b++) {
          const a = dados[k + 4] + b * 2.4;
          const r = 1 + (b % 3) * 0.9;
          const bx = x + Math.sin(a) * r;
          const bz = z + Math.cos(a) * r;
          this.p.set(bx, this.altura(bx, bz), bz);
          this.q.setFromAxisAngle(this.eixo, a * 1.7);
          this.s.set(1, 1, 1);
          this.bichos.setMatrixAt(nBichos++, this.m.compose(this.p, this.q, this.s));
        }
      }
      if (tipo === FOGUEIRA && valor > 0 && this.posChamas.length < CAP) {
        posBrilho.setXYZ(this.posChamas.length, x, y + 1, z);
        this.posChamas.push(new THREE.Vector3(x, y, z));
      }
    }
    this.malhas.forEach((inst, t) => {
      inst.count = contagem[t];
      inst.instanceMatrix.needsUpdate = true;
    });
    this.plantas.count = nPlantas;
    this.plantas.instanceMatrix.needsUpdate = true;
    this.bichos.count = nBichos;
    this.bichos.instanceMatrix.needsUpdate = true;
    this.chamas.count = this.posChamas.length;
    posBrilho.needsUpdate = true;
    this.brilho.geometry.setDrawRange(0, this.posChamas.length);
  }

  /**
   * Gruda a pintura na rocha: a partir de onde a pessoa pintou, procura a parede à frente
   * (para dentro da caverna) e deita o desenho na face de pedra, com altura e tamanho variados.
   */
  private matrizPintura(x: number, z: number, rot: number, n: number): THREE.Matrix4 {
    const h = Math.sin(n * 12.9898) * 43758.5453;
    const sorte = h - Math.floor(h);
    const y = this.altura(x, z) + 1.25 + sorte * 0.6;
    const dir = new THREE.Vector3(-Math.sin(rot), 0, -Math.cos(rot));
    const acerto = this.naRocha?.(new THREE.Vector3(x, y, z), dir) ?? null;
    const e = 0.75 + sorte * 0.5;
    // Espelha metade das pinturas para não ficarem todas iguais.
    this.s.set(sorte > 0.5 ? -e : e, e, e);
    if (acerto) {
      this.p.copy(acerto.ponto).addScaledVector(acerto.normal, 0.06);
      this.q.setFromUnitVectors(new THREE.Vector3(0, 0, 1), acerto.normal);
    } else {
      this.p.set(x, y, z).addScaledVector(dir, 1.2);
      this.q.setFromAxisAngle(this.eixo, rot);
    }
    return this.m.compose(this.p, this.q, this.s);
  }

  /** Anima as chamas; `noite` (0 a 1) deixa o brilho mais forte no escuro. */
  atualizar(tempo: number, noite: number): void {
    for (let k = 0; k < this.posChamas.length; k++) {
      const c = this.posChamas[k];
      const f = 0.8 + Math.sin(tempo * 9 + k * 1.7) * 0.12 + Math.sin(tempo * 23 + k) * 0.08;
      this.p.copy(c);
      this.q.setFromAxisAngle(this.eixo, tempo * 2 + k);
      this.s.set(f, f * (1 + Math.sin(tempo * 13 + k * 3) * 0.15), f);
      this.chamas.setMatrixAt(k, this.m.compose(this.p, this.q, this.s));
    }
    this.chamas.instanceMatrix.needsUpdate = true;
    const mat = this.brilho.material as THREE.PointsMaterial;
    mat.opacity = 0.15 + noite * 0.6;
    mat.size = 5 + noite * 4;
  }
}
