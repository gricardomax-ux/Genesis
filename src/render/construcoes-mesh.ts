import * as THREE from 'three';
import { geometriaCria, geometriasMortas } from './animais-mesh';
import { bola, juntar, moldar, tubo } from './formas';
import { Tx } from './materiais';
import {
  geoCopaCaida,
  geometriasMontes,
  geoOssada,
  geoTroncoCaido,
  PECAS_MONTE,
  TUFOS_COPA,
} from './montes-geo';
import {
  CALADO_CANOA,
  EIXO_CARRINHO,
  geoArado,
  geoCanoa,
  geoCarrinho,
  geoMoenda,
  geoPoco,
  geoTear,
} from './cadeia-geo';
import { CALADO_JANGADA, geoForno, geoJangada, geometriasEsteira } from './obras-geo';
import { simplificar } from './malha-leve';
import { peneirar } from './peneira';
import { galho, inclinacao, pedra, sorte } from './pecas';
import { Forma, PADRAO, type Plano } from '../shared/plano';
import { type Casa, PecasMesh } from './pecas-mesh';
import { acompanharChao, AMBIENTE, materialNatural, RUIDO } from './texturas';
import { pintar } from './cenario-mesh';
import { CALADO_CARGUEIRO } from './porto-geo';
import { TipoConstrucao as Tc } from '../shared/construcoes-tipos';
import { LUGARES } from '../shared/lugares';
import { aparencia, DESENHOS, Urbano } from './lugares-geo';
import { MESA } from './urbano-geo';
import { CALADO_CARAVELA } from './industria-geo';
import { CALADO_VELEIRO, geoLance, geoTorreao, LANCE } from './cidade-geo';

const CAP = 900;
/** Campos por construção (ver CAMPOS_CONSTRUCAO na simulação): tipo, x, z, valor, rot, grupo, extra, acabamento, lugar na lista, desgaste. */
const CAMPOS = 10;
/** Campos por monte de material: x, z, material, quantos. */
const CAMPOS_MONTE = 4;

// Tipos (mesma ordem de TipoConstrucao na simulação).
const FOGUEIRA = 0;
const CERCA = 3;
const PINTURA = 5;
const PILHA = 6;
const ROCA = 9;
const CURRAL = 10;
const OBRA = 14;
const ARVORE_CAIDA = 15;
const CARCACA = 16;
const JANGADA = 17;
const FORNO = 18;
/** Onde o artesão mostra o que fez (ver geometriasEsteira). */
const ESTEIRA = 19;
const TEAR = 20;
const MOENDA = 21;
const POCO = 22;
const CARRINHO = 23;
const ARADO = 24;
const CANOA = 25;
const N_TIPOS = 26;
const MURALHA = Tc.Muralha;
const VELEIRO = Tc.Veleiro;
const BARCOS = new Set<number>([JANGADA, CANOA, VELEIRO, Tc.Caravela, Tc.Cargueiro]);
const CALADO: Record<number, number> = {
  [JANGADA]: CALADO_JANGADA,
  [CANOA]: CALADO_CANOA,
  [VELEIRO]: CALADO_VELEIRO,
  [Tc.Caravela]: CALADO_CARAVELA,
  [Tc.Cargueiro]: CALADO_CARGUEIRO,
};
/** Quem está usando leva junto (ver PessoasMesh). */
const DE_LEVAR = new Set([CARRINHO, ARADO]);
/** Tipos que sobem aos poucos, peça por peça. */
const ERGUIDAS = new Set<number>([
  ...[JANGADA, FORNO, TEAR, MOENDA, POCO, CARRINHO, ARADO, CANOA],
  ...LUGARES.map((l) => l.tipo),
  ...Array.from({ length: 15 }, (_, k) => Urbano.Coreto + k),
]);
/** Quanto cada uma ocupa em volta, para apoiar no ponto mais baixo (1 = 2,2 m). */
const PE: Record<number, number> = {
  [FORNO]: 0.4,
  [JANGADA]: 0.6,
  [CANOA]: 0.7,
  [TEAR]: 0.35,
  [MOENDA]: 0.15,
  [POCO]: 0.35,
  [CARRINHO]: 0,
  [ARADO]: 0,
  ...Object.fromEntries(LUGARES.map((l) => [l.tipo, l.pe])),
  ...Object.fromEntries(Array.from({ length: 15 }, (_, k) => [Urbano.Coreto + k, 1])),
};
/** Tipos desenhados peça por peça, conforme o plano de quem fez (ver PecasMesh). */
const DE_PECAS = new Set([1, 2, 4, 11, 12]);
/** Quanto o carrinho e o arado largados pendem para a frente (rad). */
const TOMBADO: Record<number, number> = { [CARRINHO]: 0.47, [ARADO]: 0.36 };
/** Segundos que a árvore leva para vir ao chão. */
const QUEDA = 2.4;
/** Construções baixas, que se deitam na inclinação do terreno (pilha, corpo, túmulo, roça, curral). */
const DEITADAS = new Set([6, 7, 8]);
/** Metade da largura e da fundura de uma roça (m). */
/** O clarão do fogo também acompanha o terreno. */
const MEIA_LUZ = { meiaLargura: 5, meiaFundura: 5 };
const MEIA_ROCA = { meiaLargura: 3.1, meiaFundura: 2.35 };

function geoFogueira(): THREE.BufferGeometry {
  const l: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2 + 0.3;
    l.push(
      galho(
        [Math.sin(a) * 0.52, 0.05, Math.cos(a) * 0.52],
        [Math.sin(a + 2.8) * 0.1, 0.42, Math.cos(a + 2.8) * 0.1],
        0.055,
        k % 2 ? '#3a271a' : '#241811',
        k,
      ),
    );
  }
  l.push(pintar(bola([0, 0, 0], [0.55, 0.07, 0.55], 10), '#231c18', Tx.Terra)); // cinza e carvão
  for (let k = 0; k < 11; k++) {
    const a = (k / 11) * Math.PI * 2;
    l.push(pedra(Math.sin(a) * 0.74, 0.06, Math.cos(a) * 0.74, 0.14 + sorte(k) * 0.06, k));
  }
  return juntar(l);
}

/**
 * Cercas não são uma peça só: cada mourão é fincado na altura do chão onde está, e as varas vão
 * inclinadas de um mourão ao outro. Assim acompanham qualquer morro.
 */
interface Cercado {
  raio: number;
  /** Largura (m) da porteira. */
  porteira: number;
  grosso: number;
}
const CERCADOS: Record<number, Cercado> = {
  [CERCA]: { raio: 18, porteira: 3.8, grosso: 1.1 },
  [CURRAL]: { raio: 4, porteira: 0, grosso: 1 },
};
/** Espaço (m) que cada tipo pede na linha de uma cerca: abrigo, cabana, totem, túmulo, roça, curral, casa, celeiro. */
const LARGURA: Record<number, number> = { 1: 2.6, 2: 3.4, 4: 1, 8: 1.5, 9: 4, 10: 4.6, 11: 4.6, 12: 2.4 };
for (const l of LUGARES) if (l.raio) LARGURA[l.tipo] = l.raio * 0.9;
/** Quanto cada mourão entra na terra (m). */
const FUNDO = 0.6;
/** Atributos com a altura do chão debaixo de cada roça (ver materialNatural). */
const FILAS = ['chaoA', 'chaoB', 'chaoC'];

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

/** Comida guardada: carnes, frutas e raízes sobre uma pele. */
function geoPilha(): THREE.BufferGeometry {
  const l = [pintar(bola([0, 0, 0], [1.05, 0.05, 0.95], 12), '#87633f', Tx.Pelo)];
  const cores = ['#7c2f25', '#9c4a2e', '#b07a34', '#5c6b2c', '#7a4a6a', '#8a5a36'];
  for (let k = 0; k < 70; k++) {
    const a = k * 2.4;
    const r = Math.sqrt(k / 70) * 0.82;
    const y = 0.1 + (1 - r / 0.85) * 0.42;
    const t = 0.06 + sorte(k) * 0.045;
    l.push(
      pintar(
        bola([Math.sin(a) * r, y, Math.cos(a) * r], [t * (1 + sorte(k + 5) * 0.6), t, t], 6),
        cores[Math.floor(sorte(k + 40) * 6)],
      ),
    );
  }
  return juntar(l);
}

/** Corpo estendido, coberto por uma pele. */
function geoCorpo(): THREE.BufferGeometry {
  const pele = tubo(
    [
      [0, 0.1, -0.85, 0.1, 0.06],
      [0, 0.13, -0.5, 0.17, 0.1],
      [0, 0.15, 0, 0.21, 0.13],
      [0, 0.16, 0.45, 0.25, 0.13],
      [0, 0.13, 0.62, 0.16, 0.08],
    ],
    10,
  );
  return juntar([
    pintar(pele, '#80623f', Tx.Pelo),
    pintar(bola([0, 0.13, 0.76], [0.09, 0.1, 0.12], 8), '#7d5f4a'),
  ]);
}

function geoTumulo(): THREE.BufferGeometry {
  const monte = bola([0, 0, 0], [0.75, 0.36, 1.25], 12);
  moldar(monte, (v) => void (v.y *= 1 + Math.sin(v.x * 11) * Math.cos(v.z * 9) * 0.12));
  const l = [pintar(monte, '#644a32', Tx.Terra)];
  for (let k = 0; k < 14; k++) {
    const a = (k / 14) * Math.PI * 2;
    l.push(pedra(Math.sin(a) * 0.82, 0.04, Math.cos(a) * 1.32, 0.15 + sorte(k) * 0.07, k));
  }
  const lapide = moldar(bola([0, 0.4, -1.35], [0.3, 0.62, 0.12], 9), (v) => void (v.x *= 1 - v.y * 0.15));
  l.push(pintar(lapide, '#9d968a', Tx.Pedra));
  return juntar(l);
}

function geoRoca(longe = false): THREE.BufferGeometry {
  // Terra revirada em sulcos.
  const solo = new THREE.PlaneGeometry(6.2, 4.7, longe ? 6 : 30, longe ? 13 : 30);
  solo.rotateX(-Math.PI / 2);
  moldar(solo, (v) => {
    const borda = Math.min(1, (3.1 - Math.abs(v.x)) * 2.5, (2.35 - Math.abs(v.z)) * 2.5);
    v.y = -0.12 + borda * (0.27 + Math.cos((v.z + 1.6) * 5.87) * 0.09 + Math.sin(v.x * 9 + v.z * 4) * 0.02);
  });
  solo.computeVertexNormals();
  return pintar(solo, '#5b3f28', Tx.Terra);
}

/** Plantas da roça (crescem em altura conforme o valor): cereal com espigas. */
function geoPlantas(): THREE.BufferGeometry {
  const l: THREE.BufferGeometry[] = [];
  for (let f = 0; f < 4; f++)
    for (let c = 0; c < 13; c++) {
      const n = f * 13 + c;
      const x = -2.7 + c * 0.44 + sorte(n) * 0.16;
      const z = -1.6 + f * 1.07 + (sorte(n + 60) - 0.5) * 0.2;
      for (let h = 0; h < 3; h++) {
        const a = h * 2.1 + n;
        const [dx, dz] = [Math.sin(a) * 0.14, Math.cos(a) * 0.14];
        l.push(
          pintar(
            tubo(
              [
                [x, 0, z, 0.018],
                [x + dx * 0.5, 0.55, z + dz * 0.5, 0.014],
                [x + dx, 0.85, z + dz, 0.01],
              ],
              3,
            ),
            '#8d9a42',
            Tx.Palha,
          ),
          pintar(bola([x + dx * 1.15, 0.95, z + dz * 1.15], [0.035, 0.11, 0.035], 4), '#d3b254', Tx.Palha),
        );
      }
    }
  return juntar(l);
}

/**
 * Chama desenhada na placa de vídeo: três lâminas cruzadas com línguas de fogo que sobem.
 */
function materialChama(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: { uTempo: AMBIENTE.uTempo, uRuido: RUIDO },
    vertexShader: `
      varying vec2 vUv;
      varying float vFase;
      void main() {
        vUv = uv;
        vFase = instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.71;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform float uTempo;
      uniform sampler2D uRuido;
      varying vec2 vUv;
      varying float vFase;
      void main() {
        float h = vUv.y;
        float n = texture2D(uRuido, vec2(vUv.x * 0.09 + vFase, h * 0.07 - uTempo * 0.17)).g;
        float n2 = texture2D(uRuido, vec2(vUv.x * 0.17 - vFase, h * 0.13 - uTempo * 0.29)).g;
        float x = (vUv.x - 0.5) * 2.0 + (n - 0.5) * h * 1.6;
        float largura = mix(0.75, 0.05, pow(h, 0.8));
        float corpo = 1.0 - smoothstep(largura * 0.35, largura, abs(x));
        corpo *= smoothstep(0.0, 0.08, h) * smoothstep(1.0, 0.25, h + (n2 - 0.5) * 1.3);
        if (corpo < 0.01) discard;
        vec3 cor = mix(vec3(0.95, 0.16, 0.02), vec3(1.0, 0.62, 0.16), corpo);
        cor = mix(cor, vec3(1.0, 0.92, 0.6), smoothstep(0.75, 1.0, corpo) * (1.0 - h));
        gl_FragColor = vec4(cor, corpo * 0.85);
      }`,
  });
}

function geoChama(): THREE.BufferGeometry {
  const l: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 3; k++) {
    const g = new THREE.PlaneGeometry(1.15, 1.7);
    g.translate(0, 0.92, 0).rotateY((k * Math.PI) / 3);
    l.push(g);
  }
  return juntar(l);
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

/** As mesmas plantas vistas de longe: cada pé é uma lâmina com a espiga na ponta. */
function geoPlantasLonge(): THREE.BufferGeometry {
  const l: THREE.BufferGeometry[] = [];
  for (let f = 0; f < 4; f++)
    for (let c = 0; c < 13; c++) {
      const n = f * 13 + c;
      const x = -2.7 + c * 0.44 + sorte(n) * 0.16;
      const z = -1.6 + f * 1.07 + (sorte(n + 60) - 0.5) * 0.2;
      for (const [y, alto, largo, cor] of [
        [0.42, 0.85, 0.12, '#8d9a42'],
        [0.95, 0.24, 0.26, '#d3b254'],
      ] as const)
        l.push(
          pintar(
            new THREE.PlaneGeometry(largo, alto).rotateY(sorte(n + 9) * 3).translate(x, y, z),
            cor,
            Tx.Palha,
          ),
        );
    }
  return juntar(l);
}

/** Uma árvore no chão, ou a caminho dele. */
interface Caida {
  x: number;
  y: number;
  z: number;
  rot: number;
  t: number;
  /** Ângulo final, já com a inclinação do terreno. */
  deitada: number;
  inicio: number;
  tronco: number;
  copa: THREE.InstancedMesh | null;
  nCopa: number;
}
const LADO = new THREE.Vector3(1, 0, 0);
const EIXOS = { x: LADO, y: new THREE.Vector3(0, 1, 0), z: new THREE.Vector3(0, 0, 1) };
/** Mesmo raio da simulação (ver mundo/construcoes.ts). */
const RAIO_MURALHA = 60;
export const PORTOES = 4;

function raioDe(g: THREE.BufferGeometry): number {
  g.computeBoundingSphere();
  return g.boundingSphere!.radius;
}
/** De longe, a mesma forma com menos pontos, conforme o tamanho dela. */
function deLonge(g: THREE.BufferGeometry): { longe?: THREE.BufferGeometry; ate?: number } {
  const n = g.getAttribute('position')?.count ?? 0;
  if (n < 180) return {};
  const raio = raioDe(g);
  const longe = simplificar(g, Math.min(raio * 0.09, 0.95), g.getAttribute('fase') ? ['fase'] : []);
  return { longe, ate: 14 + raio * 9 };
}

/** Guarda, por instância, a altura do chão em nove pontos (ver moldarNoChao). */
function comFilas(m: THREE.InstancedMesh): void {
  for (const nome of FILAS)
    m.geometry.setAttribute(nome, new THREE.InstancedBufferAttribute(new Float32Array(CAP * 3), 3));
}

/** Cada instância diz até que peça chegou e de que é a cobertura (ver `obra` em materialNatural). */
function comAndamento(m: THREE.InstancedMesh): THREE.InstancedMesh {
  m.geometry.setAttribute('iObra', new THREE.InstancedBufferAttribute(new Float32Array(CAP * 2), 2));
  return m;
}
const andamento = (m: THREE.InstancedMesh, n: number, ate: number, cobre: number) =>
  (m.geometry.getAttribute('iObra') as THREE.InstancedBufferAttribute).setXY(n, ate, cobre);
function enviarAndamento(m: THREE.InstancedMesh): void {
  m.geometry.getAttribute('iObra').needsUpdate = true;
  m.instanceMatrix.needsUpdate = true;
}

const CANTOS = [
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];
const PONTAS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];
/** Pontos da base usados para apoiar as construções no chão. */
const BASE = [
  [2.2, 0],
  [-2.2, 0],
  [0, 2.2],
  [0, -2.2],
];

/**
 * Construções que as pessoas fazem: fogueiras (com chama e brilho), abrigos, cabanas, cercas,
 * totens, pinturas, pilhas de comida, corpos, túmulos, roças, currais, casas de barro e celeiros.
 */
export class ConstrucoesMesh {
  readonly grupo = new THREE.Group();
  private readonly malhas: THREE.InstancedMesh[] = [];
  private readonly chamas: THREE.InstancedMesh;
  private readonly plantas: THREE.InstancedMesh;
  private readonly bichos: THREE.InstancedMesh;
  private readonly mouroes: THREE.InstancedMesh;
  private readonly varas: THREE.InstancedMesh;
  /** Materiais empilhados no chão, um desenho para cada. */
  private readonly montes: THREE.InstancedMesh[];
  /** Esteiras de trabalho, uma por tipo de coisa feita ali. */
  private readonly esteiras: THREE.InstancedMesh[];
  /** Árvores derrubadas: as toras e, por tipo, a copa. */
  private readonly troncos: THREE.InstancedMesh;
  private readonly copas: THREE.InstancedMesh[];
  /** Bichos abatidos, por espécie, e por último a ossada. */
  private readonly mortos: THREE.InstancedMesh[];
  /** Árvores que estão vindo ao chão agora: quando começaram (por lugar). */
  private readonly caindo = new Map<string, number>();
  private readonly caidas: Caida[] = [];
  /** Clarão da fogueira no chão em volta, à noite. */
  private readonly luzChao: THREE.InstancedMesh;
  private readonly brilho: THREE.Points;
  private readonly posChamas: THREE.Vector3[] = [];
  /** Tamanho de cada chama: a do forno só aparece na boca. */
  private readonly tamChamas: number[] = [];
  /** Quais fogueiras o terreno esconde, conferidas aos poucos. */
  private readonly tapadas: boolean[] = [];
  private vez = 0;
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly q2 = new THREE.Quaternion();
  private readonly p = new THREE.Vector3();
  private readonly s = new THREE.Vector3();
  private readonly eixo = new THREE.Vector3(0, 1, 0);
  private readonly desvio = new THREE.Vector3();
  private readonly tom = new THREE.Color();

  private readonly matObra: THREE.MeshLambertMaterial;
  /** Partes que giram, por tipo de lugar, e onde está cada uma agora. */
  private readonly giram = new Map<number, THREE.InstancedMesh[]>();
  private readonly girando: {
    malha: THREE.InstancedMesh;
    n: number;
    tipo: number;
    qual: number;
    base: THREE.Matrix4;
    vez: number;
    emUso: boolean;
  }[] = [];
  /** Bocas de chaminé que soltam fumaça agora. */
  private readonly chamines: THREE.Vector3[] = [];
  private lances: THREE.InstancedMesh | null = null;
  private torreoes: THREE.InstancedMesh | null = null;

  private readonly pecas = new PecasMesh();
  private readonly dedo = new THREE.Raycaster();
  /** O plano de cada construção, pelo lugar dela na lista. */
  private readonly planos = new Map<number, Plano>();

  /** Procura a rocha de uma caverna a partir de um ponto, numa direção (posto pelo cenário). */
  naRocha?: (
    origem: THREE.Vector3,
    dir: THREE.Vector3,
  ) => { ponto: THREE.Vector3; normal: THREE.Vector3 } | null;

  constructor(
    private readonly altura: (x: number, z: number) => number,
    /** Altura da superfície da água, onde houver. */
    private readonly superficie: (x: number, z: number) => number,
    private readonly molhado: (x: number, z: number) => boolean,
  ) {
    const mat = materialNatural({ side: THREE.DoubleSide }, 'pedra');
    const matRoca = materialNatural({ side: THREE.DoubleSide }, 'pedra', { moldado: MEIA_ROCA });
    const matObra = materialNatural({ side: THREE.DoubleSide }, 'pedra', { obra: true });
    this.matObra = matObra;
    const geos = [
      geoFogueira(),
      new THREE.BufferGeometry(), // Abrigo, cabana, totem, casa e celeiro: ver PecasMesh.
      new THREE.BufferGeometry(),
      new THREE.BufferGeometry(), // Cerca: ver CERCADOS.
      new THREE.BufferGeometry(),
      geoPintura(),
      geoPilha(),
      geoCorpo(),
      geoTumulo(),
      geoRoca(),
      new THREE.BufferGeometry(), // Curral: ver CERCADOS.
      new THREE.BufferGeometry(),
      new THREE.BufferGeometry(),
    ];
    // Os tipos sem desenho próprio aqui (depósito, obra, árvore caída e carcaça) ficam vazios.
    [geos[JANGADA], geos[FORNO]] = [geoJangada(), geoForno()];
    [geos[TEAR], geos[MOENDA], geos[POCO]] = [geoTear(), geoMoenda(), geoPoco()];
    [geos[CARRINHO], geos[ARADO], geos[CANOA]] = [geoCarrinho(), geoArado(), geoCanoa()];
    const matPintura = new THREE.MeshLambertMaterial({
      map: texturaPintura(),
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -4,
    });
    for (let t = 0; t < N_TIPOS; t++) {
      const inst = new THREE.InstancedMesh(
        geos[t] ?? new THREE.BufferGeometry(),
        t === PINTURA ? matPintura : t === ROCA ? matRoca : ERGUIDAS.has(t) ? matObra : mat,
        CAP,
      );
      if (ERGUIDAS.has(t)) comAndamento(inst);
      inst.count = 0;
      inst.frustumCulled = false;
      this.malhas.push(inst);
      if (t !== ROCA) this.grupo.add(peneirar(inst, deLonge(inst.geometry)));
    }
    this.plantas = new THREE.InstancedMesh(geoPlantas(), matRoca, CAP);
    comFilas(this.malhas[ROCA]);
    comFilas(this.plantas);
    this.plantas.count = 0;
    this.grupo.add(
      peneirar(this.malhas[ROCA], { longe: geoRoca(true), ate: 40, folga: 3 }),
      peneirar(this.plantas, { longe: geoPlantasLonge(), ate: 28, folga: 3 }),
    );
    this.montes = geometriasMontes().map((g) => comAndamento(new THREE.InstancedMesh(g, matObra, CAP)));
    this.esteiras = geometriasEsteira().map((g) => comAndamento(new THREE.InstancedMesh(g, matObra, CAP)));
    this.troncos = comAndamento(new THREE.InstancedMesh(geoTroncoCaido(), matObra, CAP));
    this.copas = (['folha', 'pinho', 'palma'] as const).map((t) =>
      comAndamento(new THREE.InstancedMesh(geoCopaCaida(t), matObra, CAP)),
    );
    this.mortos = [...geometriasMortas(), geoOssada()].map((g) => new THREE.InstancedMesh(g, mat, CAP));
    this.bichos = new THREE.InstancedMesh(geometriaCria(), mat, CAP);
    this.mouroes = new THREE.InstancedMesh(galho([0, 0, 0], [0, 1, 0], 0.08, '#75543a', 1), mat, 5000);
    this.varas = new THREE.InstancedMesh(galho([0, 0, 0], [1, 0, 0], 0.04, '#7d5d3d', 2), mat, 9000);
    for (const m of [
      this.bichos,
      this.mouroes,
      this.varas,
      this.troncos,
      ...this.montes,
      ...this.esteiras,
      ...this.copas,
      ...this.mortos,
    ]) {
      m.count = 0;
      m.frustumCulled = false;
      this.grupo.add(peneirar(m, deLonge(m.geometry)));
    }
    this.grupo.add(this.pecas.grupo);
    this.chamas = new THREE.InstancedMesh(geoChama(), materialChama(), CAP);
    this.chamas.renderOrder = 2;
    this.chamas.count = 0;
    this.chamas.frustumCulled = false;
    this.luzChao = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(13, 13, 8, 8).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        map: texturaBrilho(),
        color: '#ff9a4a',
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
        polygonOffset: true,
        polygonOffsetFactor: -8,
        polygonOffsetUnits: -8,
      }),
      CAP,
    );
    comFilas(this.luzChao);
    (this.luzChao.material as THREE.Material).onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec3 chaoA, chaoB, chaoC;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>\n${acompanharChao(MEIA_LUZ)}`);
    };
    this.luzChao.count = 0;
    this.luzChao.frustumCulled = false;
    this.grupo.add(this.chamas, this.luzChao);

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
        blending: THREE.AdditiveBlending,
        fog: false,
      }),
    );
    this.brilho.frustumCulled = false;
    this.grupo.add(this.brilho);
  }

  private deObra(g: THREE.BufferGeometry, cap = CAP, longe?: THREE.BufferGeometry): THREE.InstancedMesh {
    const m = comAndamento(new THREE.InstancedMesh(g, this.matObra, cap));
    m.count = 0;
    m.frustumCulled = false;
    this.grupo.add(peneirar(m, longe ? { longe, ate: 14 + raioDe(g) * 5 } : deLonge(g)));
    return m;
  }

  /** O desenho de um lugar da cidade só é feito quando aparece o primeiro. */
  private malhaDe(tipo: number): THREE.InstancedMesh | undefined {
    const d = DESENHOS[tipo as Tc];
    if (this.malhas[tipo] || !d) return this.malhas[tipo];
    this.giram.set(
      tipo,
      (d.mexe ?? []).map((m) => this.deObra(m.geo(), 120)),
    );
    return (this.malhas[tipo] = this.deObra(d.geo(), CAP, d.longe?.()));
  }

  /** O que gira, solta fumaça ou tem fogo num lugar que acabou de ser posto em this.m. */
  private darVida(tipo: number, feito: number, valor: number, luz: number): void {
    const d = DESENHOS[tipo as Tc];
    if (!d) return;
    const pronto = feito > 50;
    d.mexe?.forEach((p, qual) => {
      const malha = this.giram.get(tipo)![qual];
      if (malha.count >= 120) return;
      andamento(malha, malha.count, feito, luz);
      malha.setMatrixAt(malha.count, this.m);
      this.girando.push({
        malha,
        n: malha.count++,
        tipo,
        qual,
        base: this.m.clone(),
        vez: sorte(Math.round(this.p.x * 3 + this.p.z)) * 6.28,
        emUso: pronto && (!p.soEmUso || valor > 0),
      });
    });
    if (!pronto) return;
    for (const f of d.fumaca ?? [])
      if (f.sempre ? sorte(Math.round(this.p.x * 5 + this.p.z)) < 0.45 : valor > 0)
        this.chamines.push(new THREE.Vector3(...f.em).applyMatrix4(this.m));
  }

  /** Onde ficam os aeroportos prontos e as roças lavradas a trator. */
  readonly aeroportos: THREE.Matrix4[] = [];
  readonly tratores: THREE.Matrix4[] = [];
  /** Foguetes que estão subindo agora. */
  readonly rastros: THREE.Vector3[] = [];

  /** Gira pás, rodas e braços. */
  private girar(tempo: number, camera: THREE.Camera): void {
    this.rastros.length = 0;
    const mexeu = new Set<THREE.InstancedMesh>();
    for (const g of this.girando) {
      const d = DESENHOS[g.tipo as Tc]!.mexe![g.qual];
      this.p.setFromMatrixPosition(g.base);
      const longe = this.p.distanceToSquared(camera.position) > 500 * 500;
      if (longe && (this.vez + g.n) % 10) continue;
      this.q.setFromAxisAngle(EIXOS[d.eixo], g.emUso ? d.giro(tempo, g.vez) : d.giro(0, g.vez));
      this.p.set(...d.em);
      if (d.desliza) this.p.z += g.emUso ? d.desliza(tempo, g.vez) : 0;
      const sobe = d.sobe && g.emUso ? d.sobe(tempo, g.vez) : 0;
      this.p.y += Math.max(0, sobe);
      this.m.compose(this.p, this.q, sobe < 0 ? this.s.set(0, 0, 0) : this.s.set(1, 1, 1));
      if (sobe > 0 && d.rastro) this.rastros.push(this.p.clone().applyMatrix4(g.base));
      if (d.vira) this.m.premultiply(new THREE.Matrix4().makeRotationY(d.vira));
      this.m.premultiply(g.base);
      g.malha.setMatrixAt(g.n, this.m);
      mexeu.add(g.malha);
    }
    for (const m of mexeu) m.instanceMatrix.needsUpdate = true;
  }

  /**
   * A muralha dá a volta na cidade, lance por lance, com torres e quatro portões. Onde há água ou outra
   * construção, ela se interrompe.
   */
  /** A estrada passa por aqui? (ver EstradasMesh) */
  naEstrada: (x: number, z: number) => boolean = () => false;

  private murar(x: number, z: number, rot: number, dados: Float32Array, feito: number): void {
    this.lances ??= this.deObra(geoLance(), 1400);
    this.torreoes ??= this.deObra(geoTorreao(), 240);
    const n = Math.round((Math.PI * 2 * RAIO_MURALHA) / LANCE);
    const porLado = Math.round(n / PORTOES);
    const total = porLado * PORTOES;
    const noCaminho: [number, number, number][] = [];
    const outras: [number, number][] = [];
    for (let k = 0; k < dados.length; k += CAMPOS) {
      const r = LARGURA[dados[k] === OBRA ? dados[k + 6] : dados[k]];
      const d = Math.hypot(dados[k + 1] - x, dados[k + 2] - z);
      if (dados[k] === Tc.Muralha && d > 1 && d < RAIO_MURALHA * 2) outras.push([dados[k + 1], dados[k + 2]]);
      if (r && Math.abs(d - RAIO_MURALHA) < r + 0.8) noCaminho.push([dados[k + 1], dados[k + 2], r]);
    }
    for (let k = 0; k < total; k++) {
      const vao = k % porLado;
      if (vao === 0) continue;
      if (this.lances.count >= 1400 || this.torreoes.count >= 240) return;
      const a = rot + (k / total) * Math.PI * 2;
      const [px, pz] = [x + Math.sin(a) * RAIO_MURALHA, z + Math.cos(a) * RAIO_MURALHA];
      const [tx, tz] = [Math.cos(a) * LANCE * 0.5, -Math.sin(a) * LANCE * 0.5];
      const chao = [this.altura(px - tx, pz - tz), this.altura(px, pz), this.altura(px + tx, pz + tz)];
      // Onde a estrada passa, o muro abre.
      if (this.molhado(px, pz) || this.naEstrada(px, pz)) continue;
      if (noCaminho.some(([ox, oz, r]) => Math.hypot(ox - px, oz - pz) < r + 1.2)) continue;
      // Duas cidades que se encostaram: por dentro não há muro entre elas.
      if (outras.some(([ox, oz]) => Math.hypot(ox - px, oz - pz) < RAIO_MURALHA + 1.5)) continue;
      const parte = k / total;
      if (parte > feito) continue;
      this.q.setFromAxisAngle(this.eixo, a);
      this.p.set(px, Math.min(...chao) + 0.1, pz);
      this.m.compose(this.p, this.q, this.s.set(1, 1, 1));
      // O pé do muro primeiro, depois as pedras, por fim as ameias.
      const ate = feito >= 3 ? 99 : feito < 1 ? 0.32 : 0.32 + ((feito - 1) / 2) * 1;
      const torre = vao === 1 || vao === porLado - 1 || vao % 9 === 0;
      const malha = torre ? this.torreoes : this.lances;
      andamento(malha, malha.count, ate, 0);
      malha.setMatrixAt(malha.count++, this.m);
    }
  }

  /** Montes de material do acampamento e das obras: [x, z, material, quantos]. */
  receberMontes(dados: Float32Array): void {
    for (const m of this.montes) m.count = 0;
    for (let k = 0; k < dados.length; k += CAMPOS_MONTE) {
      const [x, z, material, n] = dados.subarray(k, k + CAMPOS_MONTE);
      const m = this.montes[material];
      if (!m || m.count >= CAP) continue;
      const pecas = PECAS_MONTE[material];
      const e = n > pecas ? Math.min(1.5, (n / pecas) ** 0.33) : 1;
      this.q.setFromAxisAngle(this.eixo, sorte(Math.round(x * 3) + Math.round(z * 7)) * 6.28);
      this.q.premultiply(this.inclinacao(x, z));
      this.p.set(x, this.altura(x, z) - 0.02, z);
      m.setMatrixAt(m.count, this.m.compose(this.p, this.q, this.s.set(e, e, e)));
      andamento(m, m.count++, n - 0.5, 0);
    }
    for (const m of this.montes) enviarAndamento(m);
  }

  /** Esteira de quem vive de um ofício, com tantas coisas quantas ele tem prontas. */
  private porEsteira(dados: Float32Array, k: number, alto: number): void {
    const [, x, z, prontos, rot, , bem] = dados.subarray(k, k + CAMPOS);
    const m = this.esteiras[bem];
    if (!m || m.count >= CAP) return;
    this.q.setFromAxisAngle(this.eixo, rot).premultiply(this.inclinacao(x, z));
    this.p.set(x, this.altura(x, z) + alto, z);
    m.setMatrixAt(m.count, this.m.compose(this.p, this.q, this.s.setScalar(alto > 0.1 ? 0.8 : 1)));
    andamento(m, m.count++, prontos - 0.5, 0);
  }

  private porBanca(dados: Float32Array, k: number, contagem: number[]): void {
    const inst = this.malhaDe(Urbano.Banca);
    const n = contagem[Urbano.Banca];
    if (!inst || n >= CAP) return;
    this.q.setFromAxisAngle(this.eixo, dados[k + 4]);
    this.p.set(dados[k + 1], this.altura(dados[k + 1], dados[k + 2]), dados[k + 2]);
    andamento(inst, n, 99, 0);
    inst.setMatrixAt(n, this.m.compose(this.p, this.q, this.s.set(1, 1, 1)));
    contagem[Urbano.Banca]++;
  }

  /** Árvore no chão: o tronco inteiro, ou o que sobrou dele, deitado conforme o terreno. */
  private deitar(dados: Float32Array, k: number): void {
    const [, x, z, idade, rot, , planta, tam] = dados.subarray(k, k + CAMPOS);
    const troncos = Math.floor(dados[k + 5] / 100);
    const galhos = dados[k + 5] % 100;
    const t = tam / 100;
    if (this.troncos.count >= CAP) return;
    const chave = `${Math.round(dados[k + 4] * 1000)}:${tam}`;
    if (idade < 3 && !this.caindo.has(chave)) this.caindo.set(chave, performance.now());
    const y = this.altura(x, z);
    const longe = 5 * t;
    const sobe = this.altura(x + Math.sin(rot) * longe, z + Math.cos(rot) * longe) - y;
    const copa = this.copas[planta === 1 ? 1 : planta === 2 ? 2 : 0];
    const c: Caida = {
      x,
      y,
      z,
      rot,
      t,
      deitada: Math.PI / 2 - Math.atan2(sobe + 0.25 * t, longe),
      inicio: this.caindo.get(chave) ?? -1e9,
      tronco: this.troncos.count,
      copa: galhos > 0 && copa.count < CAP ? copa : null,
      nCopa: copa.count,
    };
    // Quem pega leva primeiro a ponta: o pé do tronco é o último a sair.
    const cheios = Math.max(1, Math.round(1 + t * 1.8));
    andamento(this.troncos, this.troncos.count++, Math.ceil((troncos / cheios) * 3) - 0.5, 0);
    if (c.copa) {
      const q = Math.min(1, galhos / Math.max(1, Math.round(9 * t)));
      andamento(copa, copa.count++, Math.ceil(q * TUFOS_COPA) - 0.5, 0);
    }
    this.caidas.push(c);
    this.porCaida(c, performance.now());
  }

  /** Posição da árvore neste instante. Devolve se ela ainda está caindo. */
  private porCaida(c: Caida, agora: number): boolean {
    const u = Math.min(1, (agora - c.inicio) / 1000 / QUEDA);
    // Começa devagar, ganha peso, bate no chão e dá um pulinho.
    const cai = u < 0.86 ? (u / 0.86) ** 2.6 : 1 - Math.sin(((u - 0.86) / 0.14) * Math.PI) * 0.035;
    this.q.setFromAxisAngle(LADO, c.deitada * cai);
    this.q.premultiply(this.q2.setFromAxisAngle(this.eixo, c.rot));
    this.p.set(c.x, c.y + 0.25 * c.t * cai, c.z);
    this.m.compose(this.p, this.q, this.s.set(c.t, c.t, c.t));
    this.troncos.setMatrixAt(c.tronco, this.m);
    c.copa?.setMatrixAt(c.nCopa, this.m);
    return u < 1;
  }

  /** Planos que chegaram ou mudaram (`tudo`: é outro mundo). */
  receberPlanos(l: [number, Plano | null][], tudo: boolean): void {
    if (tudo) this.planos.clear();
    for (const [k, p] of l)
      if (p) this.planos.set(k, p);
      else this.planos.delete(k);
  }

  /** Construção debaixo do dedo (toque de -1 a 1 em cada eixo da tela), ou -1. */
  tocada(x: number, y: number, camera: THREE.Camera): number {
    this.dedo.setFromCamera(new THREE.Vector2(x, y), camera);
    return this.pecas.tocada(this.dedo.ray);
  }

  /** Altura em que a pessoa pisa em (x, z), se estiver numa casa sobre estacas. */
  readonly pisoEm = (x: number, z: number): number => this.pecas.pisoEm(x, z);

  /** Põe a construção no ponto mais baixo do chão que ela ocupa: na encosta, entra no barranco. */
  private pousar(p: Plano, x: number, z: number, rot: number): number {
    const [sen, cos] = [Math.sin(rot), Math.cos(rot)];
    const [mx, mz] = [p.larg * 0.45, p.fundo * 0.45];
    let y = this.altura(x, z);
    for (const [u, v] of p.forma === Forma.Reta ? CANTOS : PONTAS)
      y = Math.min(y, this.altura(x + u * mx * cos + v * mz * sen, z - u * mx * sen + v * mz * cos));
    return y;
  }

  /** Recebe a lista de construções (ver CAMPOS). */
  receber(dados: Float32Array): void {
    const contagem = new Array<number>(96).fill(0);
    let nPlantas = 0;
    let nBichos = 0;
    this.mouroes.count = this.varas.count = this.troncos.count = this.caidas.length = 0;
    for (const m of [...this.copas, ...this.mortos, ...this.esteiras]) m.count = 0;
    this.posChamas.length = this.tamChamas.length = this.girando.length = this.chamines.length = 0;
    this.aeroportos.length = this.tratores.length = 0;
    for (const l of this.giram.values()) for (const m of l) m.count = 0;
    if (this.lances) this.lances.count = this.torreoes!.count = 0;
    const posBrilho = this.brilho.geometry.getAttribute('position') as THREE.BufferAttribute;
    const casas: Casa[] = [];
    for (let k = 0; k < dados.length; k += CAMPOS) {
      const emObra = dados[k] === OBRA;
      const urbana = dados[k + 7] >= 128;
      const acabamento = dados[k + 7] & 127;
      const comum = emObra ? dados[k + 6] : dados[k];
      const visto = aparencia(comum, urbana, sorte(Math.round(dados[k + 1] * 3 + dados[k + 2] * 7)));
      const tipo = visto === Tc.Porto && acabamento & 1 ? Urbano.Porto : visto;
      const plano = this.planos.get(dados[k + 8]) ?? PADRAO[tipo];
      if (DE_PECAS.has(tipo)) {
        const [x, z, rot] = [dados[k + 1], dados[k + 2], dados[k + 4]];
        const feito = emObra ? dados[k + 3] : 99;
        casas.push({
          tipo,
          plano,
          x,
          y: this.pousar(plano, x, z, rot),
          z,
          rot,
          feito,
          dano: dados[k + 9],
          lugar: dados[k + 8],
        });
        continue;
      }
      if (tipo === ESTEIRA) this.porEsteira(dados, k, urbana ? MESA : 0.015);
      else if (tipo === ARVORE_CAIDA) this.deitar(dados, k);
      else if (tipo === CARCACA) this.porCarcaca(dados, k);
      if (tipo === MURALHA) {
        this.murar(dados[k + 1], dados[k + 2], dados[k + 4], dados, emObra ? dados[k + 3] : 99);
        continue;
      }
      if (tipo === ESTEIRA) {
        if (urbana) this.porBanca(dados, k, contagem);
        continue;
      }
      const inst = this.malhaDe(tipo);
      if (!inst || contagem[tipo] >= CAP) continue;
      const x = dados[k + 1];
      const z = dados[k + 2];
      const valor = dados[k + 3];
      // Apoia no ponto mais baixo da base: em encosta a construção entra no barranco em vez de flutuar.
      let y = this.altura(x, z);
      const larga = PE[tipo] ?? 1;
      for (const [dx, dz] of BASE) y = Math.min(y, this.altura(x + dx * larga, z + dz * larga));
      // O cais e o trapiche se medem pela água, uns metros à frente.
      if (comum === Tc.Porto || comum === Tc.Trapiche)
        y = this.superficie(x + Math.sin(dados[k + 4]) * 9, z + Math.cos(dados[k + 4]) * 9);
      let e = 1;
      if (tipo === PILHA) {
        if (valor < 2) continue;
        e = 0.4 + Math.min(1.6, Math.sqrt(valor) / 9);
      }
      if (tipo === PINTURA) {
        inst.setMatrixAt(contagem[tipo]++, this.matrizPintura(x, z, dados[k + 4], k / CAMPOS));
        continue;
      }
      if (CERCADOS[tipo]) {
        this.cercar(CERCADOS[tipo], plano, x, z, dados[k + 4], dados, emObra ? valor : 9);
        if (emObra) continue;
      }
      // Quem saiu com a jangada, ou puxando o carrinho, leva junto (ver PessoasMesh).
      const barco = BARCOS.has(tipo) && !emObra;
      if ((barco || (DE_LEVAR.has(tipo) && !emObra)) && valor > 0) continue;
      if (barco) y = this.superficie(x, z) - CALADO[tipo];
      this.q.setFromAxisAngle(this.eixo, dados[k + 4]);
      if (barco) this.q.premultiply(inclinacao(this.superficie, x, z, 1.4));
      if (DE_LEVAR.has(tipo)) {
        // Largado: a ponta dos varais encosta no chão.
        this.q.premultiply(this.inclinacao(x, z));
        if (!emObra) {
          this.q.multiply(this.q2.setFromAxisAngle(LADO, TOMBADO[tipo]));
          if (tipo === CARRINHO) {
            const t = TOMBADO[CARRINHO];
            this.p.set(0, EIXO_CARRINHO * (1 - Math.cos(t)), -EIXO_CARRINHO * Math.sin(t));
            this.p.applyAxisAngle(this.eixo, dados[k + 4]);
            this.desvio.copy(this.p);
          }
        }
      }
      if (DEITADAS.has(tipo)) {
        // Coisas rasas acompanham a inclinação do chão.
        y = this.altura(x, z);
        this.q.premultiply(this.inclinacao(x, z));
      }
      if (tipo === ROCA) {
        y = this.altura(x, z);
        this.moldarNoChao(inst, contagem[tipo], x, y, z, dados[k + 4]);
        if (valor > 3 && nPlantas < CAP) this.moldarNoChao(this.plantas, nPlantas, x, y, z, dados[k + 4]);
      }
      this.p.set(x, y, z);
      if (tipo === CARRINHO && !emObra) this.p.add(this.desvio);
      this.s.set(e, e, e);
      if (tipo === ROCA) {
        // Terra virada pelo arado é mais escura; molhada, mais ainda.
        const [arada, molhada] = [acabamento & 15, (acabamento & 63) >> 4];
        const c = (arada ? 0.82 : 1) * (molhada ? 0.56 : 1);
        inst.setColorAt(
          contagem[tipo],
          this.tom.setRGB(c, c * (molhada ? 0.96 : 1), c * (molhada ? 0.92 : 1)),
        );
      }
      if (ERGUIDAS.has(tipo)) andamento(inst, contagem[tipo], emObra ? valor : 99, acabamento & 1);
      inst.setMatrixAt(contagem[tipo]++, this.m.compose(this.p, this.q, this.s));
      if (tipo >= N_TIPOS) {
        this.darVida(tipo, emObra ? valor : 99, valor, acabamento & 1);
        if (tipo === Tc.Aeroporto && !emObra) this.aeroportos.push(this.m.clone());
        const fogo = DESENHOS[tipo as Tc]?.fogo;
        if (fogo && !emObra && (valor > 0 || !fogo[3]) && this.posChamas.length < CAP)
          this.acender(new THREE.Vector3(fogo[0], fogo[1], fogo[2]).applyMatrix4(this.m), fogo[3], y);
      }
      // Com a terra ainda nua, o trator passa em algumas.
      if (tipo === ROCA && !emObra && valor <= 3 && acabamento >= 64 && sorte(Math.round(x + z * 3)) < 0.4)
        this.tratores.push(this.m.clone());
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
      if (tipo === FORNO && !emObra && valor > 0 && this.posChamas.length < CAP) {
        const [fx, fz] = [x + Math.sin(dados[k + 4]) * 0.6, z + Math.cos(dados[k + 4]) * 0.6];
        this.moldarNoChao(this.luzChao, this.posChamas.length, fx, y, fz, 0, MEIA_LUZ);
        this.luzChao.setMatrixAt(
          this.posChamas.length,
          this.m.compose(this.p.set(fx, y + 0.2, fz), this.q.identity(), this.s.set(0.5, 1, 0.5)),
        );
        posBrilho.setXYZ(this.posChamas.length, fx, y + 0.4, fz);
        this.posChamas.push(new THREE.Vector3(fx, y + 0.04, fz));
        this.tamChamas.push(0.5);
      }
      if (tipo === FOGUEIRA && valor > 0 && this.posChamas.length < CAP) {
        this.tamChamas.push(1);
        posBrilho.setXYZ(this.posChamas.length, x, y + 1, z);
        this.moldarNoChao(this.luzChao, this.posChamas.length, x, y, z, 0, MEIA_LUZ);
        this.luzChao.setMatrixAt(
          this.posChamas.length,
          this.m.compose(this.p.set(x, y + 0.2, z), this.q.identity(), this.s.set(1, 1, 1)),
        );
        this.posChamas.push(new THREE.Vector3(x, y, z));
      }
    }
    this.pecas.receber(casas);
    this.malhas.forEach((inst, t) => {
      if (!inst) return;
      inst.count = contagem[t];
      if (ERGUIDAS.has(t)) enviarAndamento(inst);
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    });
    for (const m of [this.troncos, ...this.copas, ...this.esteiras, ...[...this.giram.values()].flat()])
      enviarAndamento(m);
    if (this.lances) for (const m of [this.lances, this.torreoes!]) enviarAndamento(m);
    for (const m of this.mortos) m.instanceMatrix.needsUpdate = true;
    for (const m of [this.malhas[ROCA], this.plantas, this.luzChao])
      for (const nome of FILAS) m.geometry.getAttribute(nome).needsUpdate = true;
    this.plantas.count = nPlantas;
    this.plantas.instanceMatrix.needsUpdate = true;
    this.bichos.count = nBichos;
    this.bichos.instanceMatrix.needsUpdate = true;
    this.mouroes.instanceMatrix.needsUpdate = this.varas.instanceMatrix.needsUpdate = true;
    this.chamas.count = this.luzChao.count = this.posChamas.length;
    this.luzChao.instanceMatrix.needsUpdate = true;
    this.brilho.geometry.setDrawRange(0, this.posChamas.length);
  }

  /** Fogo dentro de um lugar, com o clarão no chão em volta. */
  private acender(em: THREE.Vector3, tam: number, chao: number): void {
    const n = this.posChamas.length;
    this.moldarNoChao(this.luzChao, n, em.x, chao, em.z, 0, MEIA_LUZ);
    this.luzChao.setMatrixAt(
      n,
      this.m.compose(this.p.set(em.x, chao + 0.2, em.z), this.q.identity(), this.s.set(0.5, 1, 0.5)),
    );
    (this.brilho.geometry.getAttribute('position') as THREE.BufferAttribute).setXYZ(
      n,
      em.x,
      tam ? em.y + 0.4 : -9999,
      em.z,
    );
    this.posChamas.push(em);
    this.tamChamas.push(tam);
  }

  /** Guarda a altura do chão em 9 pontos da roça n, para ela seguir o relevo. */
  private moldarNoChao(
    m: THREE.InstancedMesh,
    n: number,
    x: number,
    y: number,
    z: number,
    rot: number,
    meia = MEIA_ROCA,
  ): void {
    const [sen, cos] = [Math.sin(rot), Math.cos(rot)];
    FILAS.forEach((nome, f) => {
      const v = (f - 1) * meia.meiaFundura;
      const h = [-1, 0, 1].map((c) => {
        const u = c * meia.meiaLargura;
        return this.altura(x + u * cos + v * sen, z - u * sen + v * cos) - y;
      });
      (m.geometry.getAttribute(nome) as THREE.InstancedBufferAttribute).setXYZ(n, h[0], h[1], h[2]);
    });
  }

  /** Bicho abatido: inteiro enquanto tem pele, depois só os ossos. */
  private porCarcaca(dados: Float32Array, k: number): void {
    const [, x, z, , rot, , bicho] = dados.subarray(k, k + CAMPOS);
    const temPele = Math.floor(dados[k + 5] / 100) > 0;
    const m = temPele ? this.mortos[bicho] : this.mortos[this.mortos.length - 1];
    if (!m || m.count >= CAP) return;
    const e = temPele ? 1 : [1, 0.9, 2.6, 0.8][bicho];
    this.q.setFromAxisAngle(this.eixo, rot).premultiply(this.inclinacao(x, z));
    this.p.set(x, this.altura(x, z), z);
    m.setMatrixAt(m.count++, this.m.compose(this.p, this.q, this.s.set(e, e, e)));
  }

  /**
   * Finca os mourões em volta de (x, z) e amarra as varas entre eles. `feito`: até onde a obra foi
   * (0 a 1 = mourões, 1 a 2 = varas).
   */
  private cercar(
    c: Cercado,
    p: Plano,
    x: number,
    z: number,
    rot: number,
    dados: Float32Array,
    feito: number,
  ): void {
    // O que já está na linha da cerca: ela abre um vão em vez de atravessar.
    const noCaminho: [number, number, number][] = [];
    for (let k = 0; k < dados.length; k += CAMPOS) {
      if (Math.abs(dados[k + 1] - x) > 12 + c.raio || Math.abs(dados[k + 2] - z) > 12 + c.raio) continue;
      const r = LARGURA[dados[k] === OBRA ? dados[k + 6] : dados[k]];
      const d = Math.hypot(dados[k + 1] - x, dados[k + 2] - z);
      if (r && d > 0.1 && Math.abs(d - c.raio) < r) noCaminho.push([dados[k + 1], dados[k + 2], r]);
    }
    const [mx, my, mz] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    let ant: { x: number; y: number; z: number; k: number } | null = null;
    const n = p.esteios;
    const varas = Array.from(
      { length: p.camadas },
      (_, k) => 0.35 + ((k + 0.6) / p.camadas) * (p.alto - 0.6),
    );
    const porteira = Math.round((c.porteira / (Math.PI * 2 * c.raio)) * n);
    // Sem porteira, a abertura é o vão entre o último e o primeiro.
    for (let k = porteira; k < n; k++) {
      if (k / n > feito) return;
      if (this.mouroes.count >= 5000 || this.varas.count + varas.length > 9000) return;
      const a = rot + (k / n) * Math.PI * 2;
      const px = x + Math.sin(a) * c.raio;
      const pz = z + Math.cos(a) * c.raio;
      if (noCaminho.some(([ox, oz, r]) => Math.hypot(ox - px, oz - pz) < r)) {
        ant = null;
        continue;
      }
      const y = this.altura(px, pz);
      const alto = p.alto + (sorte(k) - 0.5) * 0.3;
      const g = c.grosso * (0.9 + sorte(k + 5) * 0.25);
      this.q.setFromAxisAngle(this.eixo, k * 2.4);
      this.p.set(px, y - FUNDO, pz);
      this.s.set(g, alto + FUNDO, g);
      this.mouroes.setMatrixAt(this.mouroes.count++, this.m.compose(this.p, this.q, this.s));
      if (ant && k / n < feito - 1)
        for (const v of varas) {
          const y0 = ant.y + v + (sorte(ant.k + v * 7) - 0.5) * 0.12;
          const y1 = y + v + (sorte(k + v * 7) - 0.5) * 0.12;
          mx.set(px - ant.x, y1 - y0, pz - ant.z);
          mz.set(-mx.z, 0, mx.x).normalize();
          my.crossVectors(mz, mx).normalize();
          this.m.makeBasis(mx, my, mz).setPosition(ant.x, y0, ant.z);
          this.varas.setMatrixAt(this.varas.count++, this.m);
        }
      ant = { x: px, y, z: pz, k };
    }
  }

  private inclinacao(x: number, z: number): THREE.Quaternion {
    return inclinacao(this.altura, x, z, 2.5);
  }

  /** Distância até a fogueira acesa mais próxima de um ponto (Infinity se não há). */
  fogoMaisPerto(x: number, z: number): number {
    let d = Infinity;
    for (const c of this.posChamas) d = Math.min(d, Math.hypot(c.x - x, c.z - z));
    return d;
  }

  /** O terreno esconde a fogueira de quem olha? (poucos pontos no caminho bastam) */
  private tapada(c: THREE.Vector3, olho: THREE.Vector3): boolean {
    for (let t = 0.1; t < 0.95; t += 0.1) {
      const x = c.x + (olho.x - c.x) * t;
      const z = c.z + (olho.z - c.z) * t;
      if (this.altura(x, z) > c.y + 1.5 + (olho.y - c.y - 1.5) * t) return true;
    }
    return false;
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

  /**
   * Anima as chamas; `noite` (0 a 1) deixa o brilho mais forte no escuro.
   * As fogueiras perto da câmera soltam fumaça (pontos somados em `fumaca`).
   */
  atualizar(tempo: number, noite: number, camera: THREE.Camera, fumaca: number[]): void {
    this.pecas.atualizar(camera, noite, fumaca);
    if (this.caindo.size) {
      const agora = performance.now();
      let mexeu = false;
      for (const c of this.caidas)
        if (agora - c.inicio < QUEDA * 1000 + 200) mexeu = this.porCaida(c, agora) || mexeu;
      if (mexeu || this.caidas.length)
        for (const m of [this.troncos, ...this.copas]) m.instanceMatrix.needsUpdate = true;
      for (const [k, t] of this.caindo) if (agora - t > 15000) this.caindo.delete(k);
    }
    this.vez++;
    this.girar(tempo, camera);
    for (const c of this.chamines)
      if (fumaca.length < 90 && c.distanceToSquared(camera.position) < 160 * 160) fumaca.push(c.x, c.y, c.z);
    const posBrilho = this.brilho.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let k = 0; k < this.posChamas.length; k++) {
      const c = this.posChamas[k];
      const t = this.tamChamas[k];
      const f = t + t * (Math.sin(tempo * 9 + k * 1.7) * 0.06 + Math.sin(tempo * 23 + k) * 0.04);
      this.q.setFromAxisAngle(this.eixo, k * 1.3);
      this.chamas.setMatrixAt(k, this.m.compose(c, this.q, this.s.set(f, f, f)));
      // O brilho não atravessa morros: some quando o terreno tapa a fogueira.
      // Uma parte das fogueiras por quadro: a vista muda devagar.
      if ((k + this.vez) % 8 === 0) this.tapadas[k] = this.tapada(c, camera.position);
      // Lâmpada (tamanho zero) não tem o halo de fogo.
      posBrilho.setY(k, this.tapadas[k] || !t ? -9999 : c.y + t);
      if (c.distanceToSquared(camera.position) < 90 * 90 && fumaca.length < 90)
        fumaca.push(c.x, c.y + 1.3, c.z); // no forno, sai pela chaminé
    }
    this.chamas.instanceMatrix.needsUpdate = true;
    posBrilho.needsUpdate = true;
    (this.luzChao.material as THREE.MeshBasicMaterial).opacity =
      noite * (0.5 + Math.sin(tempo * 11) * 0.03 + Math.sin(tempo * 5.3) * 0.03);
    this.luzChao.visible = noite > 0.05;
    const mat = this.brilho.material as THREE.PointsMaterial;
    mat.opacity = 0.08 + noite * 0.5;
    mat.size = 4 + noite * 4;
  }
}
