import * as THREE from 'three';
import { Bioma, type DadosTerreno } from '../shared/tipos';

/** Cores chapadas de cada bioma (estilo low poly). */
const CORES: Record<number, THREE.Color> = {
  [Bioma.Mar]: new THREE.Color('#d9c48a'),
  [Bioma.AguaDoce]: new THREE.Color('#7c6a48'),
  [Bioma.Praia]: new THREE.Color('#e6d29a'),
  [Bioma.Campo]: new THREE.Color('#93b85a'),
  [Bioma.Floresta]: new THREE.Color('#5a9443'),
  [Bioma.Morro]: new THREE.Color('#a39467'),
  [Bioma.Rocha]: new THREE.Color('#8d8780'),
};
const FUNDO = new THREE.Color('#2f5a66');

/** Hash simples por índice para variar a cor sem depender de aleatoriedade. */
function variacao(i: number): number {
  let h = Math.imul(i ^ 0x5bd1e995, 0x27d4eb2d);
  h ^= h >>> 15;
  return ((h >>> 0) % 1000) / 1000 - 0.5;
}

/** Cria a malha do terreno (sombreamento chapado) e a da água doce. O material do chão fica em `userData.material`. */
export function criarMeshTerreno(t: DadosTerreno): THREE.Group {
  const grupo = new THREE.Group();
  const { n, tamanho, alturas, biomas } = t;
  const pos = new Float32Array(n * n * 3);
  const cor = new Float32Array(n * n * 3);
  const c = new THREE.Color();
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const k = j * n + i;
      const h = alturas[k];
      pos[k * 3] = (i / (n - 1)) * tamanho - tamanho / 2;
      pos[k * 3 + 1] = h;
      pos[k * 3 + 2] = (j / (n - 1)) * tamanho - tamanho / 2;
      c.copy(CORES[biomas[k]]);
      if (biomas[k] === Bioma.Mar) c.lerp(FUNDO, Math.min(1, -h / 18));
      const v = variacao(k) * 0.07;
      c.offsetHSL(0, 0, v);
      cor[k * 3] = c.r;
      cor[k * 3 + 1] = c.g;
      cor[k * 3 + 2] = c.b;
    }
  }
  const indices = new Uint32Array((n - 1) * (n - 1) * 6);
  let p = 0;
  for (let j = 0; j < n - 1; j++) {
    for (let i = 0; i < n - 1; i++) {
      const a = j * n + i;
      const b = a + 1;
      const d = a + n;
      const e = d + 1;
      // Alterna a diagonal para quebrar o padrão regular.
      if ((i + j) % 2 === 0) {
        indices.set([a, d, b, b, d, e], p);
      } else {
        indices.set([a, d, e, a, e, b], p);
      }
      p += 6;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(cor, 3));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'terreno';
  grupo.add(mesh);
  grupo.userData.material = mat;

  const agua = criarMeshAguaDoce(t);
  if (agua) grupo.add(agua);
  grupo.add(criarMar(tamanho));
  return grupo;
}

/**
 * Superfície da água doce: uma malha contínua na mesma grade do terreno. Cada vértice fica no
 * nível da água (que desce suave ao longo do rio, sem degraus). Fora da água, o vértice afunda para
 * baixo do chão, então a borda some dentro da margem e nunca fica "flutuando" sobre um barranco.
 * A cor escurece com a profundidade e clareia na beira.
 */
function criarMeshAguaDoce(t: DadosTerreno): THREE.Mesh | null {
  const { n, tamanho, aguaDoce, alturas } = t;
  const nivel = new Float32Array(n * n).fill(NaN);
  const molhado = (k: number) => !Number.isNaN(aguaDoce[k]) && aguaDoce[k] >= 0.05;
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const k = j * n + i;
      if (molhado(k)) {
        nivel[k] = aguaDoce[k];
        continue;
      }
      // Vértice seco: usa o nível dos vizinhos molhados, mas nunca acima do próprio chão.
      let soma = 0;
      let cont = 0;
      for (let dj = -1; dj <= 1; dj++)
        for (let di = -1; di <= 1; di++) {
          const ii = i + di;
          const jj = j + dj;
          if (ii < 0 || jj < 0 || ii >= n || jj >= n) continue;
          const kk = jj * n + ii;
          if (molhado(kk)) {
            soma += aguaDoce[kk];
            cont++;
          }
        }
      if (cont) nivel[k] = Math.min(soma / cont, alturas[k] - 0.15);
    }
  }
  const pos = new Float32Array(n * n * 3);
  const cor = new Float32Array(n * n * 3);
  const raso = new THREE.Color('#7cc7d6');
  const fundo = new THREE.Color('#1f5f86');
  const c = new THREE.Color();
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const k = j * n + i;
      const y = Number.isNaN(nivel[k]) ? alturas[k] - 1 : nivel[k] + 0.08;
      pos[k * 3] = (i / (n - 1)) * tamanho - tamanho / 2;
      pos[k * 3 + 1] = y;
      pos[k * 3 + 2] = (j / (n - 1)) * tamanho - tamanho / 2;
      const prof = Math.max(0, y - alturas[k]);
      c.copy(raso).lerp(fundo, Math.min(1, prof / 3));
      cor[k * 3] = c.r;
      cor[k * 3 + 1] = c.g;
      cor[k * 3 + 2] = c.b;
    }
  }
  const indices: number[] = [];
  for (let j = 0; j < n - 1; j++) {
    for (let i = 0; i < n - 1; i++) {
      const a = j * n + i;
      const b = a + 1;
      const d = a + n;
      const e = d + 1;
      if (!(molhado(a) || molhado(b) || molhado(d) || molhado(e))) continue;
      if ([a, b, d, e].some((k) => Number.isNaN(nivel[k]))) continue;
      if ((i + j) % 2 === 0) indices.push(a, d, b, b, d, e);
      else indices.push(a, d, e, a, e, b);
    }
  }
  if (indices.length === 0) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(cor, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const mat = new THREE.MeshLambertMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'aguaDoce';
  mesh.renderOrder = 1;
  return mesh;
}

/** Plano de mar no nível 0, bem maior que o mapa para esconder a borda. */
function criarMar(tamanho: number): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(tamanho * 6, tamanho * 6);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshLambertMaterial({
    color: '#3f8fb8',
    transparent: true,
    opacity: 0.8,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'mar';
  mesh.renderOrder = 1;
  return mesh;
}
