import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { DadosCenario, DadosTerreno } from '../shared/tipos';
import { alturaEm } from '../shared/terreno-util';

/** Pinta uma geometria inteira de uma cor (atributo "color"), para juntar peças num só desenho. */
function pintar(geo: THREE.BufferGeometry, cor: string): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const c = new THREE.Color(cor);
  const n = g.getAttribute('position').count;
  const cores = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) cores.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(cores, 3));
  g.deleteAttribute('uv');
  return g;
}

function tronco(altura: number): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(0.25, 0.4, altura, 5);
  g.translate(0, altura / 2, 0);
  return pintar(g, '#6b4a2f');
}

/** Geometrias low poly: árvore comum, frutífera e pinheiro. */
function geometriasArvores(): THREE.BufferGeometry[] {
  const copa = new THREE.IcosahedronGeometry(2.6, 0);
  copa.scale(1, 0.9, 1);
  copa.translate(0, 5.2, 0);
  const comum = mergeGeometries([tronco(3.5), pintar(copa, '#3f7d34')])!;

  const copaF = new THREE.IcosahedronGeometry(2.3, 0);
  copaF.translate(0, 4.4, 0);
  const frutas: THREE.BufferGeometry[] = [];
  const pontos = [
    [1.6, 4.2, 1.2],
    [-1.4, 4.8, 1.3],
    [0.3, 3.6, -1.9],
    [-1.2, 3.9, -1.2],
    [1.7, 5.3, -0.6],
  ];
  for (const [x, y, z] of pontos) {
    const f = new THREE.OctahedronGeometry(0.42, 0);
    f.translate(x, y, z);
    frutas.push(pintar(f, '#d9472b'));
  }
  const frutifera = mergeGeometries([tronco(3), pintar(copaF, '#5c9b3b'), ...frutas])!;

  const camadas: THREE.BufferGeometry[] = [tronco(2)];
  for (let c = 0; c < 3; c++) {
    const cone = new THREE.ConeGeometry(2.6 - c * 0.7, 3, 6);
    cone.translate(0, 3.2 + c * 1.9, 0);
    camadas.push(pintar(cone, '#2f6537'));
  }
  const pinheiro = mergeGeometries(camadas)!;
  return [comum, frutifera, pinheiro];
}

/** Cria todos os elementos do cenário com InstancedMesh (uma chamada de desenho por tipo). */
export function criarMeshCenario(t: DadosTerreno, c: DadosCenario): THREE.Group {
  const grupo = new THREE.Group();
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const eixoY = new THREE.Vector3(0, 1, 0);
  const s = new THREE.Vector3();
  const p = new THREE.Vector3();

  // Árvores: um InstancedMesh por tipo.
  const geos = geometriasArvores();
  const contagem = [0, 0, 0];
  for (let i = 0; i < c.arvores.length; i += 4) contagem[c.arvores[i + 3]]++;
  geos.forEach((geo, tipo) => {
    if (contagem[tipo] === 0) return;
    const inst = new THREE.InstancedMesh(geo, mat, contagem[tipo]);
    let k = 0;
    for (let i = 0; i < c.arvores.length; i += 4) {
      if (c.arvores[i + 3] !== tipo) continue;
      const x = c.arvores[i];
      const z = c.arvores[i + 1];
      const e = c.arvores[i + 2];
      p.set(x, alturaEm(t, x, z) - 0.3, z);
      q.setFromAxisAngle(eixoY, (x * 13.37 + z * 7.11) % (Math.PI * 2));
      s.set(e, e * (0.9 + ((x * 3.1) % 0.3)), e);
      inst.setMatrixAt(k++, m.compose(p, q, s));
    }
    inst.computeBoundingSphere();
    grupo.add(inst);
  });

  // Pedras.
  const nPedras = c.pedras.length / 4;
  if (nPedras > 0) {
    const geo = pintar(new THREE.DodecahedronGeometry(1, 0), '#9a958d');
    geo.scale(1.2, 0.7, 1);
    const inst = new THREE.InstancedMesh(geo, mat, nPedras);
    for (let i = 0; i < nPedras; i++) {
      const x = c.pedras[i * 4];
      const z = c.pedras[i * 4 + 1];
      const e = c.pedras[i * 4 + 2];
      p.set(x, alturaEm(t, x, z) + e * 0.2, z);
      q.setFromAxisAngle(eixoY, c.pedras[i * 4 + 3]);
      s.set(e, e, e);
      inst.setMatrixAt(i, m.compose(p, q, s));
    }
    inst.computeBoundingSphere();
    grupo.add(inst);
  }

  // Arbustos (os com fruta ganham pontos vermelhos via cor da instância).
  const nArb = c.arbustos.length / 4;
  if (nArb > 0) {
    const folhas = new THREE.IcosahedronGeometry(1.1, 0);
    folhas.scale(1.2, 0.8, 1.2);
    folhas.translate(0, 0.6, 0);
    const geo = pintar(folhas, '#ffffff');
    const inst = new THREE.InstancedMesh(geo, mat, nArb);
    const verde = new THREE.Color('#4d8a37');
    const comFruta = new THREE.Color('#7a8c33');
    for (let i = 0; i < nArb; i++) {
      const x = c.arbustos[i * 4];
      const z = c.arbustos[i * 4 + 1];
      const e = c.arbustos[i * 4 + 2];
      p.set(x, alturaEm(t, x, z) - 0.1, z);
      q.setFromAxisAngle(eixoY, x + z);
      s.set(e, e, e);
      inst.setMatrixAt(i, m.compose(p, q, s));
      inst.setColorAt(i, c.arbustos[i * 4 + 3] ? comFruta : verde);
    }
    inst.computeBoundingSphere();
    grupo.add(inst);
  }
  return grupo;
}
