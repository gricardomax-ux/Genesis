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

/** Quadrados de água no nível do rio/lago, só onde existe água doce. */
function criarMeshAguaDoce(t: DadosTerreno): THREE.Mesh | null {
  const { n, tamanho, aguaDoce } = t;
  const pos: number[] = [];
  const passo = tamanho / (n - 1);
  for (let j = 0; j < n - 1; j++) {
    for (let i = 0; i < n - 1; i++) {
      const ks = [j * n + i, j * n + i + 1, (j + 1) * n + i, (j + 1) * n + i + 1];
      let nivel = -Infinity;
      for (const k of ks) if (!Number.isNaN(aguaDoce[k])) nivel = Math.max(nivel, aguaDoce[k]);
      if (nivel === -Infinity || nivel < 0.05) continue;
      const x0 = i * passo - tamanho / 2;
      const z0 = j * passo - tamanho / 2;
      const y = nivel + 0.1;
      // Expande um pouco cada quadrado para não deixar frestas na margem.
      const m = passo * 0.6;
      pos.push(x0 - m, y, z0 - m, x0 - m, y, z0 + passo + m, x0 + passo + m, y, z0 - m);
      pos.push(x0 + passo + m, y, z0 - m, x0 - m, y, z0 + passo + m, x0 + passo + m, y, z0 + passo + m);
    }
  }
  if (pos.length === 0) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  const mat = new THREE.MeshLambertMaterial({
    color: '#4f9fc4',
    transparent: true,
    opacity: 0.82,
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
