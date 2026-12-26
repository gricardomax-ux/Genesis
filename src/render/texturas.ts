/**
 * Texturas feitas por código (sem arquivos de imagem) e os trechos de shader que dão ao chão, à
 * água, às plantas e às pedras uma aparência natural. Tudo é barato: poucas leituras de textura
 * por ponto da tela, sem sombras em tempo real.
 */
import * as THREE from 'three';
import { Rng } from '../shared/rng';
import { GLSL_MATERIAIS, PILHA, Tx } from './materiais';
import type { DadosCenario, DadosTerreno } from '../shared/tipos';

/** Valores que mudam a cada quadro, divididos por todos os materiais. */
export const AMBIENTE = {
  uTempo: { value: 0 },
  /** 0 de dia, 1 no escuro. */
  uNoite: { value: 0 },
  uSol: { value: new THREE.Vector3(0, 1, 0) },
  uLuzSol: { value: new THREE.Color() },
};

const N = 256;

/** Ruído suave que se repete sem emenda, com `celulas` por lado. */
function camada(rng: Rng, celulas: number): Float32Array {
  const g = new Float32Array(celulas * celulas);
  for (let k = 0; k < g.length; k++) g[k] = rng.real();
  const out = new Float32Array(N * N);
  const suave = (t: number) => t * t * (3 - 2 * t);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const fx = (x / N) * celulas;
      const fy = (y / N) * celulas;
      const x0 = Math.floor(fx);
      const y0 = Math.floor(fy);
      const x1 = (x0 + 1) % celulas;
      const y1 = (y0 + 1) % celulas;
      const tx = suave(fx - x0);
      const ty = suave(fy - y0);
      const a = g[y0 * celulas + x0] * (1 - tx) + g[y0 * celulas + x1] * tx;
      const b = g[y1 * celulas + x0] * (1 - tx) + g[y1 * celulas + x1] * tx;
      out[y * N + x] = a * (1 - ty) + b * ty;
    }
  return out;
}

/** Vermelho: manchas largas. Verde: grão fino. */
function criarRuido(): THREE.DataTexture {
  const rng = new Rng('texturas');
  const largas = [4, 8, 16, 32].map((c) => camada(rng, c));
  const finas = [32, 64, 128].map((c) => camada(rng, c));
  const d = new Uint8Array(N * N * 4);
  for (let k = 0; k < N * N; k++) {
    d[k * 4] = 255 * (largas[0][k] * 0.4 + largas[1][k] * 0.3 + largas[2][k] * 0.2 + largas[3][k] * 0.1);
    d[k * 4 + 1] = 255 * (finas[0][k] * 0.4 + finas[1][k] * 0.35 + finas[2][k] * 0.25);
    d[k * 4 + 3] = 255;
  }
  const t = new THREE.DataTexture(d, N, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}
export const RUIDO = { value: criarRuido() };

/** Sombra das árvores, arbustos e pedras no chão, pintada uma vez numa imagem do mapa inteiro. */
function criarSombras(t: DadosTerreno, c: DadosCenario): THREE.DataTexture {
  const n = 1024;
  const d = new Uint8Array(n * n);
  const porMetro = n / t.tamanho;
  const manchar = (x: number, z: number, raio: number, forca: number) => {
    const cx = (x + t.tamanho / 2) * porMetro;
    const cz = (z + t.tamanho / 2) * porMetro;
    const r = raio * porMetro;
    for (let j = Math.max(0, Math.floor(cz - r)); j <= Math.min(n - 1, cz + r); j++)
      for (let i = Math.max(0, Math.floor(cx - r)); i <= Math.min(n - 1, cx + r); i++) {
        const q = 1 - Math.hypot(i - cx, j - cz) / r;
        if (q > 0) d[j * n + i] = Math.max(d[j * n + i], 255 * forca * Math.min(1, q * 1.8));
      }
  };
  for (let k = 0; k < c.arvores.length; k += 4)
    manchar(c.arvores[k], c.arvores[k + 1], 4.6 * c.arvores[k + 2], 1);
  for (let k = 0; k < c.arbustos.length; k += 4)
    manchar(c.arbustos[k], c.arbustos[k + 1], 2.4 * c.arbustos[k + 2], 0.8);
  for (let k = 0; k < c.pedras.length; k += 4)
    manchar(c.pedras[k], c.pedras[k + 1], 2.2 * c.pedras[k + 2], 0.8);
  const tex = new THREE.DataTexture(d, n, n, THREE.RedFormat);
  tex.magFilter = tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/** Altura do chão perto do nível do mar (-4 a 4 m), para a espuma da praia. */
function criarAlturas(t: DadosTerreno): THREE.DataTexture {
  // Largura par de 4 em 4 evita linhas desalinhadas na placa de vídeo.
  const d = new Uint8Array(t.n * t.n * 4);
  for (let k = 0; k < t.n * t.n; k++) d[k * 4] = Math.max(0, Math.min(255, ((t.alturas[k] + 4) / 8) * 255));
  const tex = new THREE.DataTexture(d, t.n, t.n);
  tex.magFilter = tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

const VERTICE_MUNDO = `#include <begin_vertex>
  vMundo = (modelMatrix * vec4(position, 1.0)).xyz;`;

/** Trilhas batidas pelo povo: 0 = mato, 255 = terra pura. Começa vazia e a simulação vai mandando. */
const vazia = new THREE.DataTexture(new Uint8Array(4), 2, 2, THREE.RedFormat);
vazia.needsUpdate = true;
const TRILHA = { value: vazia as THREE.Texture };

export function definirTrilhas(dados: Uint8Array | null): void {
  if (TRILHA.value !== vazia) TRILHA.value.dispose();
  if (!dados) {
    TRILHA.value = vazia;
    return;
  }
  const n = Math.sqrt(dados.length);
  const tex = new THREE.DataTexture(dados as Uint8Array<ArrayBuffer>, n, n, THREE.RedFormat);
  tex.magFilter = tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  TRILHA.value = tex;
}

/** Chão: manchas, grão, pedra nas encostas, areia molhada, trilhas e sombra das árvores. */
export function materialChao(t: DadosTerreno, c: DadosCenario): THREE.MeshLambertMaterial {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const sombra = { value: criarSombras(t, c) };
  mat.addEventListener('dispose', () => sombra.value.dispose());
  mat.onBeforeCompile = (s) => {
    s.uniforms.uRuido = RUIDO;
    s.uniforms.uPilha = PILHA;
    s.uniforms.uSombra = sombra;
    s.uniforms.uTrilha = TRILHA;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vMundo;\nvarying float vPlano;')
      .replace('#include <begin_vertex>', `${VERTICE_MUNDO}\n  vPlano = normal.y;`);
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vMundo;
        varying float vPlano;
        uniform sampler2D uRuido;
        uniform sampler2D uSombra;
        uniform sampler2D uTrilha;
        ${GLSL_MATERIAIS}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec2 pm = vMundo.xz;
        float perto = 1.0 - smoothstep(60.0, 420.0, length(vViewPosition));
        float larga = texture2D(uRuido, pm / 310.0).r;
        float media = texture2D(uRuido, pm / 61.0 + 0.37).r;
        float grao = texture2D(uRuido, pm / 9.0).g;
        float verde = smoothstep(0.02, 0.12, diffuseColor.g - max(diffuseColor.r, diffuseColor.b));
        // Capim: tons quentes e frios em manchas, com tufos de perto.
        vec3 tom = mix(vec3(0.72, 0.86, 0.70), vec3(1.22, 1.10, 0.86), smoothstep(0.3, 0.7, larga * 0.5 + media * 0.5));
        diffuseColor.rgb *= mix(vec3(0.88 + 0.24 * media), tom, verde);
        diffuseColor.rgb *= 1.0 + (grao - 0.5) * mix(0.5, 0.75, verde) * mix(0.35, 1.0, perto);
        // De que é feito este ponto do chão: a troca é irregular, sem linha de emenda.
        float troca = (grao - 0.5) * 0.7;
        float camada = verde + troca > 0.4 ? ${Tx.Capim}.0 : diffuseColor.r + troca * 0.3 > 0.4 ? ${Tx.Areia}.0 : ${Tx.Terra}.0;
        // Trilha: o capim falha aos poucos, com a borda irregular, até sobrar terra batida.
        float pisado = texture2D(uTrilha, pm / ${t.tamanho.toFixed(1)} + 0.5).r;
        float terra = smoothstep(0.10, 0.62, pisado + (grao - 0.5) * 0.45) * step(0.004, pisado);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.245, 0.165, 0.095) * (0.92 + media * 0.3), terra * 0.88);
        if (terra + troca > 0.45) camada = ${Tx.Terra}.0;
        // Encostas: a terra some e aparece a pedra, em camadas.
        float rocha = smoothstep(0.80, 0.62, vPlano + (grao - 0.5) * 0.22);
        float veio = texture2D(uRuido, vec2(vMundo.y / 14.0, (pm.x + pm.y) / 160.0)).r;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.25, 0.225, 0.20) * (0.55 + veio * 0.6 + grao * 0.5), rocha * 0.85);
        if (rocha + troca > 0.5) camada = ${Tx.Pedra}.0;
        vec4 tMat = lerMaterial(pm / 2.0, camada);
        diffuseColor.rgb = mix(diffuseColor.rgb, tingir(diffuseColor.rgb, tMat), perto * 0.9);
        // Areia molhada na beira.
        diffuseColor.rgb *= mix(0.62, 1.0, smoothstep(-0.1, 1.1, vMundo.y + (media - 0.5) * 0.8));
        diffuseColor.rgb *= 1.0 - 0.55 * texture2D(uSombra, pm / ${t.tamanho.toFixed(1)} + 0.5).r;`,
      )
      .replace(
        '#include <normal_fragment_begin>',
        `#include <normal_fragment_begin>
        {
          // Relevo miúdo: inclina a luz conforme o grão, sem criar mais triângulos.
          vec2 mi = (tMat.ba * 2.0 - 1.0) * 0.75 * perto;
          normal = normalize(normal + (viewMatrix * vec4(mi.x, 0.0, mi.y, 0.0)).xyz);
        }`,
      );
  };
  return mat;
}

/** Água: ondas, reflexo do céu e brilho do sol. No mar, espuma onde encosta na praia. */
export function materialAgua(
  parametros: THREE.MeshLambertMaterialParameters,
  mar: DadosTerreno | null,
): THREE.MeshLambertMaterial {
  const mat = new THREE.MeshLambertMaterial({ transparent: true, depthWrite: false, ...parametros });
  const alturas = mar ? { value: criarAlturas(mar) } : null;
  if (alturas) mat.addEventListener('dispose', () => alturas.value.dispose());
  mat.customProgramCacheKey = () => (mar ? 'mar' : 'agua-doce');
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, AMBIENTE, { uRuido: RUIDO });
    if (alturas) s.uniforms.uAlturas = alturas;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vMundo;')
      .replace('#include <begin_vertex>', VERTICE_MUNDO);
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vMundo;
        uniform sampler2D uRuido;
        uniform sampler2D uAlturas;
        uniform float uTempo;
        uniform vec3 uSol;
        uniform vec3 uLuzSol;
        vec2 onda(vec2 p) {
          float a = texture2D(uRuido, p / 34.0 + uTempo * vec2(0.011, 0.007)).r;
          float b = texture2D(uRuido, p.yx / 13.0 - uTempo * vec2(0.013, 0.019)).r;
          float c = texture2D(uRuido, p / 190.0 + uTempo * 0.002).r;
          return vec2(a - b, b - c);
        }`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float espuma = 0.0;
        ${
          mar
            ? `vec2 uvm = vMundo.xz / ${mar.tamanho.toFixed(1)} + 0.5;
        if (uvm.x > 0.0 && uvm.x < 1.0 && uvm.y > 0.0 && uvm.y < 1.0) {
          float fundo = -(texture2D(uAlturas, uvm).r * 8.0 - 4.0);
          float quebra = texture2D(uRuido, vMundo.xz / 17.0).r;
          float faixa = fundo + quebra * 1.1 + sin(uTempo * 0.7 + quebra * 9.0) * 0.22;
          espuma = smoothstep(1.15, 0.55, faixa) * (0.45 + 0.55 * texture2D(uRuido, vMundo.xz / 5.0 + uTempo * 0.02).g);
          // Água rasa: mais clara e transparente.
          float raso = smoothstep(3.6, 0.3, fundo);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.52, 0.52), raso * 0.6);
          diffuseColor.a *= 1.0 - raso * 0.35;
        }
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.92), espuma);
        diffuseColor.a = max(diffuseColor.a, espuma * 0.9);`
            : ''
        }`,
      )
      .replace(
        '#include <opaque_fragment>',
        `vec3 paraCamera = normalize(cameraPosition - vMundo);
        float longe = length(cameraPosition - vMundo);
        vec2 on = onda(vMundo.xz) * mix(0.32, 0.12, smoothstep(80.0, 900.0, longe));
        vec3 nAgua = normalize(vec3(on.x, 1.0, on.y));
        float fres = pow(1.0 - max(dot(nAgua, paraCamera), 0.0), 4.0) * (1.0 - espuma);
        #ifdef USE_FOG
          outgoingLight = mix(outgoingLight, fogColor * vec3(0.72, 0.86, 0.98), clamp(0.03 + fres * 0.75, 0.0, 0.6));
        #endif
        outgoingLight *= 1.0 + (on.x + on.y) * 0.8;
        float brilho = pow(max(dot(reflect(-uSol, nAgua), paraCamera), 0.0), 180.0);
        outgoingLight += uLuzSol * brilho * 0.8 * (1.0 - espuma);
        diffuseColor.a = clamp(diffuseColor.a + fres * 0.3 + brilho, 0.0, 1.0);
        #include <opaque_fragment>`,
      );
  };
  return mat;
}

/** GLSL que levanta cada ponto até o chão, medido em nove lugares embaixo da peça. */
export const acompanharChao = (m: { meiaLargura: number; meiaFundura: number }) =>
  `vec2 lugar = clamp(position.xz / vec2(${m.meiaLargura.toFixed(2)}, ${m.meiaFundura.toFixed(2)}), -1.0, 1.0);
          vec3 fila = lugar.y < 0.0 ? mix(chaoB, chaoA, -lugar.y) : mix(chaoB, chaoC, lugar.y);
          float chao = lugar.x < 0.0 ? mix(fila.y, fila.x, -lugar.x) : mix(fila.y, fila.z, lugar.x);
          transformed.y += chao / length(instanceMatrix[1].xyz);`;

/** Como a peça se comporta além de mostrar o seu material. */
interface Jeito {
  /** Segue o relevo do chão. */
  moldado?: { meiaLargura: number; meiaFundura: number };
  /** Vê-se através dos vãos entre as folhas (só vale a pena de perto). */
  vazado?: boolean;
  /**
   * Mostra só o que já foi feito: cada peça tem uma `fase` e cada instância diz até onde chegou
   * (`iObra`: andamento e material da cobertura + 1).
   */
  obra?: boolean;
  /** A cor forte aparece só em veios e manchas, no meio da pedra comum. */
  veios?: boolean;
  /**
   * Peça de tamanho 1 que cada cópia estica do seu jeito: `placa` (parede, que também se curva e cai de
   * um lado) ou `volta` (redonda). Ver pecas-geo.ts.
   */
  molde?: 'placa' | 'volta';
  /** Cobertura gasta: abre buracos conforme o desgaste de cada cópia. */
  furos?: boolean;
}

/** iTam: largura, altura, grossura e curva. iMais: afinamento no alto, queda, textura e desgaste. */
const glslMolde = (molde: 'placa' | 'volta', furos: boolean) => `
attribute vec4 iTam;
attribute vec4 iMais;
${furos ? 'varying float vFuro;' : ''}
vec3 noMolde(vec3 u) {
  float e = mix(1.0, iMais.x, clamp(u.y, 0.0, 1.0));
  vec3 v = u * iTam.xyz;
  v.x *= e;
  ${
    molde === 'volta'
      ? 'v.z *= e;'
      : `v.y *= 1.0 + u.x * iMais.y;
  if (abs(iTam.w) > 0.001) {
    float r = iTam.x / iTam.w;
    float a = u.x * iTam.w;
    v.x = sin(a) * (r + v.z);
    v.z = cos(a) * (r + v.z) - r;
  }`
  }
  return v;
}
vec3 normalNoMolde(vec3 u, vec3 n) {
  vec3 m = n / iTam.xyz;
  ${
    molde === 'volta'
      ? 'm.y += length(n.xz) * (1.0 - iMais.x) / iTam.y;'
      : `if (abs(iTam.w) > 0.001) {
    float a = u.x * iTam.w;
    m.xz = vec2(m.x * cos(a) + m.z * sin(a), m.z * cos(a) - m.x * sin(a));
  }`
  }
  return normalize(m);
}`;

const GLSL_OBRA = `
attribute float fase;
attribute vec2 iObra;
/** Cor e camada de cada cobertura possível (material + 1). */
vec4 cobertura(float m) {
  if (m < 2.5) return vec4(0.23, 0.14, 0.07, ${Tx.Tranca}.0);
  if (m < 3.5) return vec4(0.25, 0.14, 0.075, ${Tx.Casca}.0);
  if (m < 4.5) return vec4(0.27, 0.30, 0.09, ${Tx.Folhas}.0);
  if (m < 5.5) return vec4(0.55, 0.36, 0.13, ${Tx.Palha}.0);
  return vec4(0.38, 0.20, 0.09, ${Tx.Couro}.0);
}`;

/**
 * Plantas e pedras: cada peça mostra o material de que é feita (atributo `tex`) e, nas plantas,
 * um balanço leve de vento que cresce com a altura. Com `moldado`, a peça segue o relevo: cada
 * instância traz a altura do chão em 9 pontos dela (atributos chaoA, chaoB e chaoC, uma fila cada).
 */
export function materialNatural(
  parametros: THREE.MeshLambertMaterialParameters,
  tipo: 'planta' | 'pedra',
  { moldado, vazado = false, obra = false, veios = false, molde, furos = false }: Jeito = {},
): THREE.MeshLambertMaterial {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, ...parametros });
  const planta = tipo === 'planta';
  mat.customProgramCacheKey = () =>
    `${tipo}${vazado}${obra}${veios}${molde ?? ''}${furos}` + (moldado ? JSON.stringify(moldado) : '');
  mat.onBeforeCompile = (s) => {
    s.uniforms.uPilha = PILHA;
    s.uniforms.uTempo = AMBIENTE.uTempo;
    s.uniforms.uNoite = AMBIENTE.uNoite;
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute vec3 tex;
varying vec3 vTex;
varying vec3 vOlho;
uniform float uTempo;
${obra ? 'varying float vLuz;' : ''}
${moldado ? 'attribute vec3 chaoA, chaoB, chaoC;' : ''}
${obra ? GLSL_OBRA : ''}
${molde ? glslMolde(molde, furos) : ''}`,
      )
      .replace(
        '#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>${molde ? '\nobjectNormal = normalNoMolde(position, objectNormal);' : ''}`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vTex = tex;
        ${
          molde
            ? `transformed = noMolde(position);
        vTex.xy *= iTam.xy;
        if (iMais.z >= 0.0) vTex.z = iMais.z;
        ${furos ? 'vFuro = iMais.w;' : ''}`
            : ''
        }
        ${
          obra
            ? `vLuz = fract(dot(floor(instanceMatrix[3].xz), vec2(0.137, 0.271)) + fase * 7.31);
        if (iObra.y > 0.5) vLuz += 2.0;
        float etapa = fase - step(50.0, fase) * 100.0;
        if (etapa > iObra.x) transformed = vec3(0.0);
        if (fase > 50.0 && iObra.y > 0.5) {
          vec4 c = cobertura(iObra.y);
          vColor.rgb = c.rgb * (0.85 + 0.3 * fract(position.y * 3.7));
          vTex.z = c.w;
        }`
            : ''
        }
        #ifdef USE_INSTANCING
          vTex.xy += fract(instanceMatrix[3].xz * 0.37);
          ${
            planta
              ? `float fase = instanceMatrix[3].x * 0.05 + instanceMatrix[3].z * 0.07;
          float vento = position.y * position.y * 0.0035;
          transformed.x += sin(uTempo * 1.1 + fase) * vento;
          transformed.z += cos(uTempo * 0.8 + fase * 1.3) * vento * 0.7;`
              : ''
          }
          ${moldado ? acompanharChao(moldado) : ''}
        #endif`,
      );
    s.vertexShader = s.vertexShader.replace(
      '#include <project_vertex>',
      '#include <project_vertex>\nvOlho = mvPosition.xyz;',
    );
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\nvarying vec3 vTex;\nvarying vec3 vOlho;\n${furos ? 'varying float vFuro;' : ''}\nuniform float uNoite;\n${obra ? 'varying float vLuz;' : ''}\n${GLSL_MATERIAIS}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec4 tMat = lerMaterial(vTex.xy, vTex.z);
        ${furos ? `if (vFuro > 0.0 && lerMaterial(vTex.xy * 0.37 + 0.2, ${Tx.Couro}.0).g < 0.25 + vFuro) discard;` : ''}
        ${vazado ? `if (tMat.r < 0.13 && abs(vTex.z - ${Tx.Folhas}.0) < 0.5) discard;` : ''}
        ${
          veios
            ? `float claro = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b));
        float forte = 1.0 - min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b)) / claro;
        float mancha = lerMaterial(vTex.xy * 0.4 + 0.31, ${Tx.Couro}.0).g + (tMat.r - 0.5) * 0.5
          + (lerMaterial(vTex.xy * 1.3, ${Tx.Malaquita}.0).g - 0.32) * 0.12;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.39, 0.35), smoothstep(0.3, 0.6, forte) * smoothstep(0.53, 0.44, mancha));`
            : ''
        }
        diffuseColor.rgb = tingir(diffuseColor.rgb, tMat);`,
      )
      .replace(
        '#include <normal_fragment_begin>',
        `#include <normal_fragment_begin>
        normal = relevo(normal, vOlho, vTex.xy, tMat, 0.9);`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        // Janela com gente acordada: vela ou lampião; com luz elétrica (vLuz > 2), mais forte e mais branca.
        obra
          ? `#include <emissivemap_fragment>
        if (abs(vTex.z - ${Tx.Vidraca}.0) < 0.4) {
          // Lâmpada (clara mesmo de dia): só depende de estar escuro.
          float lampada = step(0.9, min(vColor.r, vColor.g));
          float acesa = step(fract(vLuz * 3.7 + 0.13), vLuz > 1.5 ? 0.62 : 0.42) * smoothstep(0.35, 0.8, uNoite);
          totalEmissiveRadiance += (vLuz > 1.5 ? vec3(1.0, 0.86, 0.6) * 0.95 : vec3(1.0, 0.6, 0.24) * 0.6) * acesa * (1.0 - lampada)
            + vec3(1.0, 0.9, 0.68) * 1.5 * lampada * smoothstep(0.15, 0.6, uNoite);
        }`
          : `#include <emissivemap_fragment>
        #ifdef USE_COLOR
        if (abs(vTex.z - ${Tx.Vidraca}.0) < 0.4 && min(vColor.r, vColor.g) > 0.9)
          totalEmissiveRadiance += vec3(1.0, 0.9, 0.68) * 1.5 * smoothstep(0.15, 0.6, uNoite);
        #endif`,
      );
  };
  return mat;
}
