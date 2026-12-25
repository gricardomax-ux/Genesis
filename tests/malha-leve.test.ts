import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { indexar, simplificar } from '../src/render/malha-leve';
import { DETALHE, passarPeneiras, peneirar, verGuardadas } from '../src/render/peneira';

const bola = () => {
  const g = new THREE.SphereGeometry(1, 16, 12).toNonIndexed();
  g.deleteAttribute('uv');
  return g;
};

describe('malhas leves', () => {
  it('juntar pontos iguais não muda nenhum triângulo', () => {
    const g = bola();
    const antes = Array.from(g.getAttribute('position').array);
    const leve = indexar(g);
    expect(leve.getAttribute('position').count).toBeLessThan(antes.length / 3 / 3);
    const depois = Array.from(leve.toNonIndexed().getAttribute('position').array);
    expect(depois.length).toBe(antes.length);
    depois.forEach((v, k) => expect(v).toBeCloseTo(antes[k], 6));
  });

  it('a forma de longe tem bem menos triângulos e o mesmo tamanho', () => {
    const g = bola();
    const s = simplificar(g, 0.55);
    expect(s.getAttribute('position').count).toBeLessThan(g.getAttribute('position').count / 2);
    s.computeBoundingSphere();
    expect(s.boundingSphere!.radius).toBeGreaterThan(0.85);
  });
});

describe('peneira', () => {
  const montar = () => {
    const cena = new THREE.Scene();
    const malha = new THREE.InstancedMesh(bola(), new THREE.MeshBasicMaterial(), 4);
    // Na frente, na frente e longe, atrás da câmera e de tamanho zero.
    const m = new THREE.Matrix4();
    malha.setMatrixAt(0, m.makeTranslation(0, 0, -10));
    malha.setMatrixAt(1, m.makeTranslation(0, 0, -100));
    malha.setMatrixAt(2, m.makeTranslation(0, 0, 50));
    malha.setMatrixAt(3, m.makeScale(0, 0, 0));
    cena.add(peneirar(malha, { longe: simplificar(bola(), 0.4), ate: 40 }));
    const camera = new THREE.PerspectiveCamera(55, 2, 1, 1000);
    camera.updateMatrixWorld();
    cena.updateMatrixWorld();
    const [perto, longe] = malha.children as THREE.InstancedMesh[];
    const passar = () => {
      camera.updateMatrixWorld();
      passarPeneiras(cena, camera);
      return [perto.count, longe.count];
    };
    return { cena, malha, camera, passar };
  };

  it('só passa o que aparece, e o que está longe vai na forma simples', () => {
    const { malha, camera, passar } = montar();
    expect(passar()).toEqual([1, 1]);
    camera.rotation.y = Math.PI;
    expect(passar()).toEqual([0, 1]);
    malha.count = 0;
    expect(passar()).toEqual([0, 0]);
  });

  it('com menos detalhe, a troca acontece mais perto', () => {
    const { passar } = montar();
    DETALHE.valor = 0.1;
    expect(passar()).toEqual([0, 2]);
    DETALHE.valor = 1;
    expect(passar()).toEqual([1, 1]);
  });

  it('quem procura com raio ainda acha a malha inteira', () => {
    const { malha } = montar();
    const r = new THREE.Raycaster(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -1));
    verGuardadas(r);
    expect(r.intersectObject(malha, false)[0].instanceId).toBe(0);
  });
});
