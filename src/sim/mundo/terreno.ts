import { Rng } from '../../shared/rng';
import { RuidoSimplex } from '../../shared/ruido';
import { Bioma, type ConfigMundo, type DadosCenario, type DadosTerreno } from '../../shared/tipos';
import { acimaDaAgua, alturaEm, molhado } from '../../shared/terreno-util';

/** Vértices por lado da grade (célula de ~6 m). */
export const N_TERRENO = 257;
/** Lado do mapa em metros. */
export const TAMANHO_MAPA = 1600;

const suave = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Converte "elevação abstrata" (~-1 a 1) em metros. Terra acima de 0, mar abaixo. */
function elevParaMetros(e: number): number {
  return e > 0 ? Math.pow(e, 1.35) * 95 : e * 30;
}

/**
 * Gera o terreno da ilha, vale ou litoral a partir da semente.
 * Etapas: forma geral + ruído fractal, lago, rio, biomas.
 */
export function gerarTerreno(config: ConfigMundo): DadosTerreno {
  const rng = new Rng(config.semente + ':terreno');
  const ruido = new RuidoSimplex(rng);
  const n = N_TERRENO;
  const tam = TAMANHO_MAPA;
  const meio = tam / 2;
  const alturas = new Float32Array(n * n);
  const aguaDoce = new Float32Array(n * n).fill(NaN);
  const biomas = new Uint8Array(n * n);

  // Eixo principal (orientação do litoral ou do vale), sorteado pela semente.
  const angulo = rng.entre(0, Math.PI * 2);
  const ax = Math.cos(angulo);
  const az = Math.sin(angulo);

  // 1) Forma geral + ruído.
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const x = (i / (n - 1)) * tam - meio;
      const z = (j / (n - 1)) * tam - meio;
      const u = x / meio;
      const v = z / meio;
      const e = ruido.fbm(x / 520, z / 520, 5);
      const distorcao = ruido.fbm(x / 300 + 40, z / 300 - 17, 3) * 0.18;
      let forma: number;
      if (config.tipoTerreno === 'ilha') {
        const d = Math.hypot(u, v) + distorcao;
        forma = 0.5 - 1.25 * d * d;
      } else if (config.tipoTerreno === 'litoral') {
        const proj = u * ax + v * az + distorcao;
        forma = 0.32 - 0.75 * (proj + 0.15);
      } else {
        // Vale: montanhas dos dois lados do eixo e nas pontas.
        const ao = Math.abs(u * ax + v * az) + distorcao * 0.5;
        const perp = Math.max(0, Math.abs(-u * az + v * ax) + distorcao);
        forma = 0.12 + Math.max(1.3 * Math.pow(perp, 1.7), 0.8 * suave(0.7, 1.05, ao));
      }
      let elev = forma + 0.32 * e;
      // Morros com cristas (ruído "ridged") só em terra mais alta.
      if (elev > 0.25) {
        const crista = 1 - Math.abs(ruido.ruido(x / 210 - 90, z / 210 + 33));
        elev += (elev - 0.25) * crista * crista * 0.6;
      }
      alturas[j * n + i] = elevParaMetros(elev);
    }
  }

  const terreno: DadosTerreno = { n, tamanho: tam, alturas, biomas, aguaDoce };

  // 2) Lago (sempre no vale, às vezes na ilha).
  let lago: Lago | null = null;
  const querLago = config.tipoTerreno === 'vale' || rng.chance(0.6);
  if (querLago) {
    const raio = rng.entre(55, 95);
    let lx = 0;
    let lz = 0;
    if (config.tipoTerreno === 'vale') {
      lx = ax * rng.entre(-80, 80);
      lz = az * rng.entre(-80, 80);
    } else {
      // Procura um ponto de terra razoável para o lago.
      for (let tent = 0; tent < 40; tent++) {
        const cx = rng.entre(-meio * 0.5, meio * 0.5);
        const cz = rng.entre(-meio * 0.5, meio * 0.5);
        const h = alturaEm(terreno, cx, cz);
        if (h > 6 && h < 30) {
          lx = cx;
          lz = cz;
          break;
        }
      }
    }
    lago = assentarLago(terreno, lx, lz, raio);
    escavarLago(terreno, lago);
  }

  // 3) Rio sinuoso, e margens firmes em volta de toda a água.
  const canal = escavarRio(terreno, config, rng, ruido, ax, az, lago);
  nivelarRio(terreno, canal);
  firmarMargens(terreno, canal);

  // 4) Biomas.
  classificarBiomas(terreno, ruido, config);
  return terreno;
}

interface Lago {
  x: number;
  z: number;
  r: number;
  nivel: number;
}

/**
 * Acha perto do ponto sorteado o lugar mais baixo e plano para o lago e diminui o raio se o chão em
 * volta for inclinado. O nível fica abaixo do ponto mais baixo da margem: é o que impede um lago
 * pendurado na encosta.
 */
function assentarLago(t: DadosTerreno, cx: number, cz: number, raio: number): Lago {
  let melhor: Lago = { x: cx, z: cz, r: raio, nivel: 1 };
  let melhorNota = -Infinity;
  for (const r of [raio, raio * 0.8, raio * 0.6, raio * 0.45]) {
    for (let dj = -4; dj <= 4; dj++) {
      for (let di = -4; di <= 4; di++) {
        const x = cx + di * 25;
        const z = cz + dj * 25;
        let min = Infinity;
        let max = -Infinity;
        for (let a = 0; a < 32; a++) {
          for (const f of [1, 1.25]) {
            const ang = (a / 32) * Math.PI * 2;
            const h = alturaEm(t, x + Math.sin(ang) * r * f, z + Math.cos(ang) * r * f);
            if (h < min) min = h;
            if (h > max) max = h;
          }
        }
        // Prefere margem nivelada, lago grande e perto do lugar sorteado; nunca colado no mar.
        const nota =
          r * 0.25 - (max - min) - Math.hypot(di, dj) * 0.3 - (min < 2.5 ? 40 + (2.5 - min) * 5 : 0);
        if (nota > melhorNota) {
          melhorNota = nota;
          melhor = { x, z, r, nivel: Math.max(1, min - 0.8) };
        }
      }
    }
  }
  return melhor;
}

/**
 * A água do rio só muda de nível aos poucos, para qualquer lado que se olhe: na foz ela desce até o
 * mar, e curvas que passam perto uma da outra ficam quase no mesmo nível.
 */
function nivelarRio(t: DadosTerreno, canal: Uint8Array): void {
  const { n, alturas, aguaDoce } = t;
  const passo = t.tamanho / (n - 1);
  const teto = new Float32Array(n * n).fill(Infinity);
  const fila: number[] = [];
  for (let k = 0; k < n * n; k++)
    if (canal[k]) {
      teto[k] = molhado(t, k) ? aguaDoce[k] : 0;
      fila.push(k);
    }
  for (let c = 0; c < fila.length; c++) {
    const k = fila[c];
    const i = k % n;
    const j = (k - i) / n;
    for (let dj = -1; dj <= 1; dj++)
      for (let di = -1; di <= 1; di++) {
        const ii = i + di;
        const jj = j + dj;
        if ((!di && !dj) || ii < 0 || jj < 0 || ii >= n || jj >= n) continue;
        const kk = jj * n + ii;
        const v = teto[k] + 0.16 * passo * Math.hypot(di, dj);
        if (!canal[kk] || !molhado(t, kk) || v >= aguaDoce[kk]) continue;
        alturas[kk] -= aguaDoce[kk] - v;
        aguaDoce[kk] = teto[kk] = v;
        fila.push(kk);
      }
  }
}

/**
 * Garante que a terra em volta da água fique sempre acima dela: a margem nasce um pouco mais alta que
 * a água vizinha e desce suave até encontrar o terreno natural. O leito (`canal`) não é mexido.
 */
function firmarMargens(t: DadosTerreno, canal: Uint8Array): void {
  const { n, alturas } = t;
  const passo = t.tamanho / (n - 1);
  const minimo = new Float32Array(n * n).fill(-Infinity);
  const fila: number[] = [];
  for (let k = 0; k < n * n; k++)
    if (molhado(t, k)) {
      minimo[k] = t.aguaDoce[k] + 0.45;
      fila.push(k);
    }
  for (let c = 0; c < fila.length; c++) {
    const k = fila[c];
    const i = k % n;
    const j = (k - i) / n;
    for (let dj = -1; dj <= 1; dj++)
      for (let di = -1; di <= 1; di++) {
        const ii = i + di;
        const jj = j + dj;
        if ((!di && !dj) || ii < 0 || jj < 0 || ii >= n || jj >= n) continue;
        const kk = jj * n + ii;
        if (canal[kk] || molhado(t, kk)) continue;
        // O primeiro vértice seco fica na altura cheia; dali para fora, desce.
        const v = minimo[k] - (molhado(t, k) ? 0 : 0.25 * passo * Math.hypot(di, dj));
        if (v <= alturas[kk] || v <= minimo[kk]) continue;
        minimo[kk] = v;
        fila.push(kk);
      }
  }
  for (let k = 0; k < n * n; k++)
    if (!canal[k] && !molhado(t, k) && minimo[k] > alturas[k]) alturas[k] = minimo[k];
}

function escavarLago(t: DadosTerreno, lago: Lago): void {
  const { n, tamanho } = t;
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const x = (i / (n - 1)) * tamanho - tamanho / 2;
      const z = (j / (n - 1)) * tamanho - tamanho / 2;
      const d = Math.hypot(x - lago.x, z - lago.z);
      const k = j * n + i;
      // Margem suave subindo a partir do nível do lago (sem corte brusco).
      const margem = lago.nivel + 0.6 + 0.3 * Math.max(0, d - lago.r);
      if (t.alturas[k] > margem) t.alturas[k] = margem;
      if (d < lago.r) {
        const q = d / lago.r;
        t.alturas[k] = Math.min(t.alturas[k], lago.nivel - 4 * (1 - q * q) - 0.3);
        t.aguaDoce[k] = lago.nivel;
      }
    }
  }
}

function escavarRio(
  t: DadosTerreno,
  config: ConfigMundo,
  rng: Rng,
  ruido: RuidoSimplex,
  ax: number,
  az: number,
  lago: Lago | null,
): Uint8Array {
  const meio = t.tamanho / 2;
  let ini: [number, number];
  let fim: [number, number];
  if (config.tipoTerreno === 'ilha') {
    const a = rng.entre(0, Math.PI * 2);
    const b = a + rng.entre(-0.5, 0.5);
    ini = lago ? [lago.x, lago.z] : [Math.cos(a) * meio * 0.12, Math.sin(a) * meio * 0.12];
    fim = [Math.cos(b) * meio * 1.05, Math.sin(b) * meio * 1.05];
  } else if (config.tipoTerreno === 'litoral') {
    const lado = rng.entre(-0.4, 0.4);
    ini = [(-ax * 0.85 - az * lado) * meio, (-az * 0.85 + ax * lado) * meio];
    fim = [(ax * 0.9 - az * lado * 0.5) * meio, (az * 0.9 + ax * lado * 0.5) * meio];
  } else {
    const sinal = rng.chance(0.5) ? 1 : -1;
    ini = [ax * sinal * meio * 0.92, az * sinal * meio * 0.92];
    fim = lago ? [lago.x, lago.z] : [0, 0];
  }

  // Polilinha com meandros perpendiculares (ruído), mais forte no meio do percurso.
  const PONTOS = 200;
  const dx = fim[0] - ini[0];
  const dz = fim[1] - ini[1];
  const comp = Math.hypot(dx, dz);
  const px = -dz / comp;
  const pz = dx / comp;
  const pts: number[] = [];
  for (let p = 0; p <= PONTOS; p++) {
    const s = p / PONTOS;
    const desvio = ruido.fbm(s * 3.2 + 7.7, 3.3, 3) * comp * 0.16 * Math.sin(Math.PI * s);
    pts.push(ini[0] + dx * s + px * desvio, ini[1] + dz * s + pz * desvio);
  }
  // Nível da água ao longo do rio: sempre descendo, nunca abaixo do mar (ou do lago). Olha o chão de
  // margem a margem e fica abaixo do lado mais baixo, para o rio nunca correr por cima da encosta.
  const piso = config.tipoTerreno === 'vale' && lago ? lago.nivel : 0;
  const nivel: number[] = [];
  let atual = Infinity;
  for (let p = 0; p <= PONTOS; p++) {
    const x = pts[p * 2];
    const z = pts[p * 2 + 1];
    if (lago && Math.hypot(x - lago.x, z - lago.z) < lago.r) atual = Math.min(atual, lago.nivel);
    else {
      const larg = 7 + 9 * (p / PONTOS) + 6;
      const q = Math.min(PONTOS, p + 1);
      const o = Math.max(0, p - 1);
      const tx = pts[q * 2] - pts[o * 2];
      const tz = pts[q * 2 + 1] - pts[o * 2 + 1];
      const c = Math.hypot(tx, tz) || 1;
      let h = Infinity;
      for (const f of [-1, -0.5, 0, 0.5, 1])
        h = Math.min(h, alturaEm(t, x - (tz / c) * larg * f, z + (tx / c) * larg * f));
      atual = Math.min(atual, h - 0.8);
    }
    atual = Math.max(piso, atual);
    nivel.push(atual);
  }

  // Sem cachoeiras: rio acima, o nível só pode subir devagar. Se isso baixar a saída do lago, o lago
  // baixa junto.
  for (let p = PONTOS - 1; p >= 0; p--) {
    const d = Math.hypot(pts[p * 2 + 2] - pts[p * 2], pts[p * 2 + 3] - pts[p * 2 + 1]);
    nivel[p] = Math.min(nivel[p], nivel[p + 1] + d * 0.15);
  }
  if (lago) {
    const dentro = (p: number) => Math.hypot(pts[p * 2] - lago.x, pts[p * 2 + 1] - lago.z) < lago.r;
    let menor = lago.nivel;
    for (let p = 0; p <= PONTOS; p++) if (dentro(p)) menor = Math.min(menor, nivel[p]);
    if (menor < lago.nivel) {
      lago.nivel = Math.max(0.3, menor);
      escavarLago(t, lago);
    }
    for (let p = 0; p <= PONTOS; p++) if (dentro(p)) nivel[p] = Math.min(nivel[p], lago.nivel);
  }

  const canal = new Uint8Array(t.n * t.n);
  const { n, tamanho } = t;
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const x = (i / (n - 1)) * tamanho - tamanho / 2;
      const z = (j / (n - 1)) * tamanho - tamanho / 2;
      // Distância ao segmento mais próximo.
      let melhor = Infinity;
      let melhorNivel = 0;
      let melhorS = 0;
      for (let p = 0; p < PONTOS; p++) {
        const x1 = pts[p * 2];
        const z1 = pts[p * 2 + 1];
        const sx = pts[p * 2 + 2] - x1;
        const sz = pts[p * 2 + 3] - z1;
        const l2 = sx * sx + sz * sz;
        let f = ((x - x1) * sx + (z - z1) * sz) / l2;
        f = f < 0 ? 0 : f > 1 ? 1 : f;
        const ex = x1 + sx * f - x;
        const ez = z1 + sz * f - z;
        const d2 = ex * ex + ez * ez;
        if (d2 < melhor) {
          melhor = d2;
          melhorNivel = nivel[p] + (nivel[p + 1] - nivel[p]) * f;
          melhorS = (p + f) / PONTOS;
        }
      }
      const d = Math.sqrt(melhor);
      const largura = 7 + 9 * melhorS;
      const k = j * n + i;
      // Margem com inclinação máxima de 0,35 a partir do rio, sem corte brusco
      // (um corte criaria paredões que as pessoas não conseguem descer).
      const margem = melhorNivel + 0.5 + 0.35 * Math.max(0, d - largura);
      if (t.alturas[k] > margem) t.alturas[k] = margem;
      if (d < largura) {
        canal[k] = 1;
        const q = d / largura;
        t.alturas[k] = Math.min(t.alturas[k], melhorNivel - 2.2 * (1 - q * q) - 0.2);
        if (melhorNivel > 0.05 || !Number.isNaN(t.aguaDoce[k])) {
          t.aguaDoce[k] = Number.isNaN(t.aguaDoce[k]) ? melhorNivel : Math.max(t.aguaDoce[k], melhorNivel);
        }
      }
    }
  }
  return canal;
}

function classificarBiomas(t: DadosTerreno, ruido: RuidoSimplex, config: ConfigMundo): void {
  const { n, tamanho, alturas, biomas, aguaDoce } = t;
  const passo = tamanho / (n - 1);
  const temMar = config.tipoTerreno !== 'vale';
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const k = j * n + i;
      const h = alturas[k];
      const x = i * passo - tamanho / 2;
      const z = j * passo - tamanho / 2;
      // Inclinação aproximada pelos vizinhos.
      const hx = alturas[j * n + Math.min(n - 1, i + 1)] - alturas[j * n + Math.max(0, i - 1)];
      const hz = alturas[Math.min(n - 1, j + 1) * n + i] - alturas[Math.max(0, j - 1) * n + i];
      const inclinacao = Math.hypot(hx, hz) / (2 * passo);
      const umidade = ruido.fbm(x / 330 + 101, z / 330 - 57, 3);
      let b: Bioma;
      if (!Number.isNaN(aguaDoce[k]) && h < aguaDoce[k]) b = Bioma.AguaDoce;
      else if (h < 0) b = Bioma.Mar;
      else if (temMar && h < 2.4) b = Bioma.Praia;
      else if (h > 52 || inclinacao > 0.85) b = Bioma.Rocha;
      else if (h > 30) b = umidade > 0.15 ? Bioma.Floresta : Bioma.Morro;
      else b = umidade > -0.02 ? Bioma.Floresta : Bioma.Campo;
      biomas[k] = b;
    }
  }
}

/**
 * Espalha árvores, pedras e arbustos conforme o bioma.
 * Usa uma semente própria para não alterar o terreno se a regra mudar.
 */
export function gerarCenario(t: DadosTerreno, config: ConfigMundo): DadosCenario {
  const rng = new Rng(config.semente + ':cenario');
  const arvores: number[] = [];
  const pedras: number[] = [];
  const arbustos: number[] = [];
  const abund = 0.5 + config.abundancia;
  const passo = 2; // amostra a cada 2 células (~12,5 m)
  const celula = t.tamanho / (t.n - 1);
  for (let j = 1; j < t.n - 1; j += passo) {
    for (let i = 1; i < t.n - 1; i += passo) {
      const k = j * t.n + i;
      const b = t.biomas[k] as Bioma;
      const x = (i + rng.entre(-0.9, 0.9)) * celula - t.tamanho / 2;
      const z = (j + rng.entre(-0.9, 0.9)) * celula - t.tamanho / 2;
      // Nada nasce dentro da água nem na beirinha dela.
      if (acimaDaAgua(t, x, z) < 0.3) continue;
      if (b === Bioma.Floresta && rng.chance(0.55 * abund)) {
        const tipo = t.alturas[k] > 26 ? 2 : rng.chance(0.14) ? 1 : 0;
        arvores.push(x, z, rng.entre(0.75, 1.35), tipo);
      } else if (b === Bioma.Campo) {
        if (rng.chance(0.03 * abund)) arvores.push(x, z, rng.entre(0.8, 1.3), rng.chance(0.4) ? 1 : 0);
        else if (rng.chance(0.07 * abund)) arbustos.push(x, z, rng.entre(0.7, 1.3), rng.chance(0.5) ? 1 : 0);
      } else if (b === Bioma.Morro) {
        if (rng.chance(0.08)) pedras.push(x, z, rng.entre(0.8, 2.2), rng.entre(0, Math.PI * 2));
        else if (rng.chance(0.06 * abund)) arvores.push(x, z, rng.entre(0.7, 1.1), 2);
      } else if (b === Bioma.Rocha && rng.chance(0.12)) {
        pedras.push(x, z, rng.entre(1, 3), rng.entre(0, Math.PI * 2));
      } else if (b === Bioma.Praia && rng.chance(0.02)) {
        pedras.push(x, z, rng.entre(0.4, 1), rng.entre(0, Math.PI * 2));
      }
      if (b === Bioma.Floresta && rng.chance(0.05 * abund) && acimaDaAgua(t, x + 3, z - 2) > 0.3) {
        arbustos.push(x + 3, z - 2, rng.entre(0.6, 1.1), rng.chance(0.35) ? 1 : 0);
      }
    }
  }
  return {
    arvores: new Float32Array(arvores),
    pedras: new Float32Array(pedras),
    arbustos: new Float32Array(arbustos),
    cavernas: gerarCavernas(t, config),
  };
}

/**
 * Cavernas: entradas na base de encostas íngremes de morros e rochas.
 * A entrada fica no pé da encosta, olhando morro abaixo.
 */
function gerarCavernas(t: DadosTerreno, config: ConfigMundo): Float32Array {
  const rng = new Rng(config.semente + ':cavernas');
  const out: number[] = [];
  const celula = t.tamanho / (t.n - 1);
  const alvo = 4 + rng.inteiro(0, 4);
  for (let tent = 0; tent < 4000 && out.length < alvo * 3; tent++) {
    const i = rng.inteiro(3, t.n - 4);
    const j = rng.inteiro(3, t.n - 4);
    const k = j * t.n + i;
    const b = t.biomas[k] as Bioma;
    if (b !== Bioma.Morro && b !== Bioma.Rocha) continue;
    // Gradiente: direção morro abaixo.
    const gx = t.alturas[k + 1] - t.alturas[k - 1];
    const gz = t.alturas[k + t.n] - t.alturas[k - t.n];
    const inclinacao = Math.hypot(gx, gz) / (2 * celula);
    if (inclinacao < 0.35) continue;
    // Anda morro abaixo até um terreno mais plano (pé da encosta).
    let x = i * celula - t.tamanho / 2;
    let z = j * celula - t.tamanho / 2;
    const dx = -gx / Math.hypot(gx, gz);
    const dz = -gz / Math.hypot(gx, gz);
    let ok = false;
    for (let passo = 0; passo < 12; passo++) {
      x += dx * celula * 0.7;
      z += dz * celula * 0.7;
      const [ci, cj] = [Math.round((x + t.tamanho / 2) / celula), Math.round((z + t.tamanho / 2) / celula)];
      if (ci < 2 || cj < 2 || ci > t.n - 3 || cj > t.n - 3) break;
      const kk = cj * t.n + ci;
      if (t.aguaDoce[kk] || t.alturas[kk] < 1) break;
      const ix = t.alturas[kk + 1] - t.alturas[kk - 1];
      const iz = t.alturas[kk + t.n] - t.alturas[kk - t.n];
      if (Math.hypot(ix, iz) / (2 * celula) < 0.22) {
        ok = true;
        break;
      }
    }
    if (!ok) continue;
    // Não deixa duas cavernas muito perto.
    let perto = false;
    for (let c = 0; c < out.length; c += 3) if (Math.hypot(out[c] - x, out[c + 1] - z) < 150) perto = true;
    if (perto) continue;
    out.push(x, z, Math.atan2(dx, dz));
  }
  return new Float32Array(out);
}
