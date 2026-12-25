import * as THREE from 'three';
import { AMBIENTE, RUIDO } from '../render/texturas';
import { GLSL_MATERIAIS, PILHA, Tx } from '../render/materiais';
import { RAIO } from './esfera';
import { SOL_REAL } from './espaco';
import { AFINA_RIO, ALTURA, LARGURA, NC, NR, PASSO_BEIRA, subir, type DadosTerra } from './dados';

function textura(
  dados: Uint8Array,
  l: number,
  a: number,
  formato: THREE.PixelFormat,
  anisotropia: number,
): THREE.DataTexture {
  const t = new THREE.DataTexture(dados as Uint8Array<ArrayBuffer>, l, a, formato);
  t.wrapS = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = anisotropia;
  t.needsUpdate = true;
  return t;
}

/** Beira de toda água (mar, lagos e rios) numa imagem só. Reduz à metade se a placa não aguentar. */
function texturaAgua(d: DadosTerra, maximo: number): THREE.DataTexture {
  const p = maximo >= NC.l ? 1 : 2;
  const l = NC.l / p;
  const a = NC.a / p;
  const s = new Uint8Array(l * a);
  for (let j = 0; j < a; j++)
    for (let i = 0; i < l; i++) {
      const k = j * p * NC.l + i * p;
      s[j * l + i] = Math.min(d.costa[k], 255 - d.rios[k] + AFINA_RIO);
    }
  return textura(s, l, a, THREE.RedFormat, 4);
}

/** Cor do planeta; a transparência guarda a profundidade do mar (0 = terra ou água doce). */
function texturaCor(d: DadosTerra, cor: Uint8ClampedArray): THREE.DataTexture {
  const s = new Uint8Array(cor.buffer, cor.byteOffset, cor.length);
  for (let j = 0; j < NR.a; j++)
    for (let i = 0; i < NR.l; i++) {
      const k = j * NR.l + i;
      const c = j * 2 * NC.l + i * 2;
      const fundo = (2400 - d.relevo[k]) * 5;
      const mar = d.costa[c] < 128 && d.lagos[k] === 0;
      // De longe o rio é fino demais para a beira aparecer: fica um traço na própria cor,
      // verde-escuro, que de perto vira o mato da margem.
      const rio = Math.max(d.rios[c], d.rios[c + 1], d.rios[c + NC.l], d.rios[c + NC.l + 1]);
      if (rio > 124 && !mar) {
        const f = Math.min(0.6, (rio - 124) / 16);
        s[k * 4] += (30 - s[k * 4]) * f;
        s[k * 4 + 1] += (52 - s[k * 4 + 1]) * f;
        s[k * 4 + 2] += (34 - s[k * 4 + 2]) * f;
      }
      s[k * 4 + 3] = mar ? 40 + Math.min(215, Math.sqrt(Math.max(0, fundo) / 6000) * 215) : 0;
    }
  const t = textura(s, NR.l, NR.a, THREE.RGBAFormat, 4);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Inclinação do relevo, para as montanhas terem luz e sombra mesmo vistas do alto. */
function texturaRelevo(d: DadosTerra): THREE.DataTexture {
  const s = new Uint8Array(NR.l * NR.a * 2);
  const passo = LARGURA / NR.l;
  const r = d.relevo;
  // Altura no jogo de cada passo do relevo, calculada uma vez só.
  const alturas = Float32Array.from({ length: 4400 }, (_, v) => subir((v - 2400) * 5));
  const h = (k: number) => alturas[r[k]];
  const cod = (v: number) => 128 + Math.max(-127, Math.min(127, v * 60));
  for (let j = 0; j < NR.a; j++) {
    const cima = Math.max(0, j - 1) * NR.l;
    const baixo = Math.min(NR.a - 1, j + 1) * NR.l;
    for (let i = 0; i < NR.l; i++) {
      const e = j * NR.l + ((i - 1) & (NR.l - 1));
      const o = j * NR.l + ((i + 1) & (NR.l - 1));
      const k = (j * NR.l + i) * 2;
      const f = 1 / (2 * passo);
      s[k] = cod((h(o) - h(e)) * f);
      s[k + 1] = cod((h(baixo + i) - h(cima + i)) * f);
    }
  }
  return textura(s, NR.l, NR.a, THREE.RGFormat, 2);
}

/** Tamanho de uma textura que cabe `n` vezes na volta da Terra: não aparece emenda. */
const volta = (n: number) => (LARGURA / n).toFixed(4);

/** Coordenada de textura de `metros` por repetição, girada, que também fecha a volta da Terra. */
function girada(metros: number, angulo: number): string {
  const inteiro = (v: number) => ((Math.round((v * LARGURA) / metros / 8) * 8) / LARGURA).toFixed(9);
  const [c, s] = [inteiro(Math.cos(angulo)), inteiro(Math.sin(angulo))];
  return `vec2(dot(pm, vec2(${c}, ${s})), dot(pm, vec2(-${s}, ${c})))`;
}

/** Chão e água do planeta num material só: a beira é recortada ponto a ponto, nítida em qualquer zoom. */
export function materialTerra(
  d: DadosTerra,
  cor: Uint8ClampedArray,
  maximo: number,
): {
  material: THREE.MeshLambertMaterial;
  globo: {
    uNorte: { value: THREE.Vector3 };
    uAlto: { value: number };
    /** Trilhas em volta da câmera: a imagem, e o canto e 1/lado dela no mapa. */
    uTrilha: { value: THREE.Texture | null };
    uJanela: { value: THREE.Vector3 };
  };
} {
  const agua = texturaAgua(d, maximo);
  const tons = texturaCor(d, cor);
  const relevo = texturaRelevo(d);
  const globo = {
    uNorte: { value: new THREE.Vector3(0, 1, 0) },
    uAlto: { value: 0 },
    uSolReal: SOL_REAL,
    uTrilha: { value: null },
    uJanela: { value: new THREE.Vector3() },
  };
  const mat = new THREE.MeshLambertMaterial();
  mat.customProgramCacheKey = () => 'terra';
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, AMBIENTE, globo, {
      uRuido: RUIDO,
      uPilha: PILHA,
      uAgua: { value: agua },
      uCor: { value: tons },
      uRelevo: { value: relevo },
    });
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute vec2 mapa;\nvarying vec3 vMundo;\nvarying vec3 vChao;\nvarying vec2 vMapa;',
      )
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n  vMundo = (modelMatrix * vec4(position, 1.0)).xyz;\n  vChao = normal;\n  vMapa = mapa;',
      );
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vMundo;
        varying vec3 vChao;
        varying vec2 vMapa;
        uniform vec3 uNorte;
        uniform float uAlto;
        uniform vec3 uSolReal;
        uniform sampler2D uRuido;
        uniform sampler2D uAgua;
        uniform sampler2D uCor;
        uniform sampler2D uRelevo;
        uniform sampler2D uTrilha;
        uniform vec3 uJanela;
        uniform float uTempo;
        uniform vec3 uSol;
        uniform vec3 uLuzSol;
        ${GLSL_MATERIAIS}`,
      )
      .replace(
        '#include <color_fragment>',
        `// Eixos do lugar no globo: leste, cima e sul.
        vec3 cima = normalize(vMundo + vec3(0.0, ${RAIO.toFixed(1)}, 0.0));
        vec3 leste = cross(uNorte, cima);
        float estreito = max(length(leste), 0.02);
        leste = normalize(leste);
        vec3 sul = cross(leste, cima);
        vec2 uvm = vec2(vMapa.x / ${LARGURA.toFixed(1)}, vMapa.y / ${ALTURA.toFixed(1)}) + 0.5;
        // Perto dos polos o mapa é espremido de leste a oeste: estica as texturas em etapas, com a
        // troca numa linha irregular para não se notar.
        float etapa = floor(-log2(estreito) + 0.5 + (texture2D(uRuido, vMapa / 1250.0).r - 0.5) * 0.3);
        vec2 pm = vec2(vMapa.x * exp2(-min(etapa, 5.0)), vMapa.y);
        // Dentro de um desvio a placa não sabe o tamanho do pixel: as medidas saem antes.
        vec2 pmx = dFdx(pm), pmy = dFdy(pm);
        float longe = length(vViewPosition);
        float perto = 1.0 - smoothstep(60.0, 420.0, longe);
        float medio = 1.0 - smoothstep(400.0, 2600.0, longe);
        float larga = texture2D(uRuido, pm / ${volta(256)}).r;
        float media = texture2D(uRuido, pm / ${volta(1312)} + 0.37).r;
        float grao = texture2D(uRuido, pm / ${volta(8888)}).g;
        // Beira da água, em metros (positivo = terra), com um recorte miúdo que os dados não têm.
        float beira = (texture2D(uAgua, uvm).r * 255.0 - 128.0) * ${PASSO_BEIRA.toFixed(3)} + ((media - 0.5) * 3.4 + (grao - 0.5) * 0.7) * medio;
        float borda = max(fwidth(beira), 0.12);
        float agua = 1.0 - smoothstep(-borda, borda, beira);
        vec4 foto = texture2D(uCor, uvm);

        vec3 chao = vec3(0.0);
        vec3 nChao = vec3(0.0, 1.0, 0.0);
        vec4 tMat = vec4(0.5);
        float maritimo = smoothstep(0.02, 0.12, foto.a);
        vec2 relevoAqui = texture2D(uRelevo, uvm).rg;
        // Cada ponto só paga pelo que é: a conta da terra não roda na água, nem a da água na terra.
        if (agua < 1.0) {
        // A inclinação vem do relevo real; de perto, também dos morrinhos da malha.
        vec2 inc = (relevoAqui * 255.0 - 128.0) / 60.0;
        inc.x /= max(estreito, 0.15);
        vec3 nLonge = normalize(vec3(-inc.x * 1.5, 1.0, -inc.y * 1.5));
        nChao = normalize(mix(nLonge, normalize(vChao), 1.0 - smoothstep(250.0, 900.0, longe)));

        chao = pow(foto.rgb, vec3(0.86)) * 1.55;
        float verde = smoothstep(0.0, 0.10, chao.g - max(chao.r, chao.b));
        vec3 tom = mix(vec3(0.74, 0.86, 0.72), vec3(1.2, 1.1, 0.88), smoothstep(0.3, 0.7, larga * 0.5 + media * 0.5));
        chao *= mix(vec3(1.0), mix(vec3(0.88 + 0.24 * media), tom, verde), medio);
        chao *= 1.0 + (grao - 0.5) * mix(0.45, 0.75, verde) * mix(0.0, 1.0, max(perto, medio * 0.35));
        // No zoom médio, manchas de terreno que a foto não alcança.
        // Duas escalas grandes, giradas entre si, para a repetição não aparecer.
        float m1 = textureGrad(uRuido, mat2(0.81, 0.59, -0.59, 0.81) * pm / 2300.0, pmx / 2300.0, pmy / 2300.0).r;
        float m2 = textureGrad(uRuido, mat2(0.36, -0.93, 0.93, 0.36) * pm / 870.0 + 0.21, pmx / 870.0, pmy / 870.0).r;
        chao *= 1.0 + ((m1 - 0.5) * 0.55 + (m2 - 0.5) * 0.45) * (1.0 - smoothstep(2500.0, 9000.0, longe));
        // De que é feito este ponto do chão: a troca é irregular, sem linha de emenda.
        float troca = (grao - 0.5) * 0.7;
        // Capim seco também é capim, só que dourado.
        float camada = max(verde, smoothstep(0.80, 0.90, chao.g / max(chao.r, 0.01))) + troca > 0.4 ? ${Tx.Capim}.0 : chao.r + troca * 0.4 > 0.52 ? ${Tx.Areia}.0 : ${Tx.Terra}.0;
        float gelo = smoothstep(0.55, 0.8, min(chao.r, min(chao.g, chao.b)));
        // Gelo com ondulações, sem estourar no branco.
        chao = mix(chao, vec3(0.70, 0.76, 0.82) * (0.84 + 0.22 * larga + 0.12 * media), gelo * 0.85);
        float rocha = smoothstep(0.74, 0.54, nChao.y + (grao - 0.5) * 0.2) * (1.0 - gelo) * medio;
        chao = mix(chao, vec3(0.25, 0.225, 0.20) * (0.6 + media * 0.5 + grao * 0.5), rocha * 0.8);
        if (gelo > 0.5) camada = ${Tx.Liso}.0;
        if (rocha + troca > 0.5) camada = ${Tx.Pedra}.0;
        // Onde muita gente pisa, o capim dá lugar a terra batida.
        vec2 tj = (vMapa - uJanela.xy) * uJanela.z;
        if (uJanela.z > 0.0 && min(tj.x, tj.y) > 0.0 && max(tj.x, tj.y) < 1.0) {
          float gasto = textureLod(uTrilha, tj, 0.0).r;
          gasto = smoothstep(0.12, 0.75, gasto + (media - 0.5) * 0.35 + (grao - 0.5) * 0.25) * step(0.03, gasto);
          chao = mix(chao, vec3(0.36, 0.25, 0.155) * (0.92 + media * 0.2), gasto * 0.85 * (1.0 - gelo * 0.5));
          if (gasto + troca > 0.45) camada = ${Tx.Terra}.0;
        }
        // Praia só no mar; na água doce, margem de terra úmida.
        float areia = smoothstep(5.5, 2.0, beira + (media - 0.5) * 2.0) * medio;
        chao = mix(chao, mix(chao * 0.62, vec3(0.70, 0.58, 0.36), maritimo * (1.0 - gelo)), areia * 0.85);
        if (areia + troca > 0.5) camada = maritimo > 0.5 ? ${Tx.Areia}.0 : ${Tx.Terra}.0;
        if (perto > 0.0) {
          tMat = lerMaterialEm(pm / ${volta(40000)}, camada, pmx / ${volta(40000)}, pmy / ${volta(40000)});
          chao = mix(chao, tingir(chao, tMat), perto * 0.9);
        }
        chao *= mix(0.66, 1.0, smoothstep(0.0, 1.4, beira));
        }

        // Água: rasa e clara na beira, funda e escura longe; espuma onde encosta na praia.
        vec3 mar = vec3(0.0);
        float espuma = 0.0;
        if (agua > 0.0) {
        float prof = max(smoothstep(0.0, -26.0, beira) * 0.35, (foto.a - 0.157) / 0.843);
        mar = mix(vec3(0.075, 0.33, 0.36), vec3(0.012, 0.085, 0.18), smoothstep(0.0, 0.45, prof));
        mar = mix(mar, vec3(0.005, 0.032, 0.09), smoothstep(0.45, 1.0, prof));
        mar = mix(vec3(0.022, 0.095, 0.115), mar, maritimo);
        float faixa = -beira + media * 1.4 + sin(uTempo * 0.7 + media * 9.0) * 0.35;
        espuma = smoothstep(2.0, 0.8, faixa) * (0.4 + 0.6 * textureGrad(uRuido, pm / ${volta(16000)} + uTempo * 0.02, pmx / ${volta(16000)}, pmy / ${volta(16000)}).g) * maritimo * medio;
        mar = mix(mar, vec3(0.9), espuma);
        }
        diffuseColor.rgb = mix(chao, mar, agua);`,
      )
      .replace(
        '#include <normal_fragment_begin>',
        `        vec2 mi = (tMat.ba * 2.0 - 1.0) * 0.75 * perto;
        nChao = normalize(nChao + vec3(mi.x, 0.0, mi.y));
        vec2 on = vec2(0.0);
        if (agua > 0.0 && longe < 1600.0) {
          float o1 = textureGrad(uRuido, ${girada(34, 0.5)} + uTempo * vec2(0.011, 0.007), pmx / 34.0, pmy / 34.0).r;
          float o2 = textureGrad(uRuido, ${girada(13, 1.9)} - uTempo * vec2(0.013, 0.019), pmx / 13.0, pmy / 13.0).r;
          float o3 = textureGrad(uRuido, ${girada(190, 1.1)} + uTempo * 0.002, pmx / 190.0, pmy / 190.0).r;
          on = vec2(o1 - o2, o2 - o3) * mix(0.32, 0.0, smoothstep(80.0, 1600.0, longe));
        }
        vec3 nAgua = normalize(vec3(on.x, 1.0, on.y));
        vec3 nLugar = mix(nChao, nAgua, agua);
        vec3 normal = normalize((viewMatrix * vec4(leste * nLugar.x + cima * nLugar.y + sul * nLugar.z, 0.0)).xyz);
        vec3 nonPerturbedNormal = normal;`,
      )
      .replace(
        '#include <opaque_fragment>',
        `vec3 olhar = normalize(cameraPosition - vMundo);
        if (agua > 0.0) {
          vec3 paraCamera = vec3(dot(olhar, leste), dot(olhar, cima), dot(olhar, sul));
          vec3 sol = vec3(dot(uSol, leste), dot(uSol, cima), dot(uSol, sul));
          vec3 solReal = vec3(dot(uSolReal, leste), dot(uSolReal, cima), dot(uSolReal, sul));
          float fres = pow(1.0 - max(dot(nAgua, paraCamera), 0.0), 4.0) * (1.0 - espuma) * agua;
          #ifdef USE_FOG
            outgoingLight = mix(outgoingLight, fogColor * vec3(0.72, 0.86, 0.98), clamp(0.015 + fres * mix(0.75, 0.35, smoothstep(600.0, 4000.0, longe)), 0.0, 0.6) * agua * (1.0 - uAlto));
          #endif
          outgoingLight *= 1.0 + (on.x + on.y) * 0.8 * agua;
          float brilho = pow(max(dot(reflect(-sol, nAgua), paraCamera), 0.0), 180.0);
          outgoingLight += uLuzSol * brilho * 0.8 * (1.0 - espuma) * agua * medio;
          // Do espaço, o sol aparece no mar como uma mancha larga.
          float largo = pow(max(dot(reflect(-solReal, vec3(0.0, 1.0, 0.0)), paraCamera), 0.0), 70.0);
          outgoingLight += uLuzSol * largo * 0.10 * agua * uAlto;
        }
        // A atmosfera azula a beira do globo, do lado em que é dia.
        float beirada = pow(1.0 - max(dot(cima, olhar), 0.0), 4.2);
        float alturaSol = dot(cima, uSolReal);
        float dia = smoothstep(-0.12, 0.35, alturaSol);
        // Do espaço, a luz some e avermelha na linha entre o dia e a noite.
        vec3 poente = mix(vec3(1.25, 0.62, 0.34), vec3(1.0), smoothstep(0.02, 0.3, alturaSol)) * smoothstep(-0.06, 0.1, alturaSol);
        outgoingLight *= mix(vec3(1.0), poente, uAlto);
        // O lado da noite não é preto: sobra um azul de luar que deixa ver os continentes.
        outgoingLight += (diffuseColor.rgb * 0.8 + 0.012) * vec3(0.045, 0.065, 0.125) * (1.0 - dia) * uAlto;
        outgoingLight = mix(outgoingLight, vec3(0.30, 0.52, 0.88) * dia, clamp(0.02 + beirada * 0.7, 0.0, 0.75) * uAlto);
        #include <opaque_fragment>`,
      );
  };
  return { material: mat, globo };
}
