import * as THREE from 'three';
import { ALTURA, LARGURA } from './dados';

/**
 * O mapa enrolado no globo. Por dentro tudo continua em x e z (metros ao longo do equador e do
 * meridiano); aqui eles viram pontos na esfera. A cena é montada em volta do ponto que a câmera mira:
 * ele fica na origem, com leste em +x, o céu em +y e o sul em +z. Assim os números ficam pequenos
 * perto da câmera, e nada treme.
 */
export const RAIO = LARGURA / (2 * Math.PI);
/** Até onde a câmera chega perto dos polos (em z). */
export const Z_MAX = (ALTURA / 2) * 0.945;

/** Quanto um metro do mapa, no sentido leste-oeste, mede de verdade nesta latitude. */
export const encolhe = (z: number) => Math.max(0.02, Math.cos(z / RAIO));

/** Eixos (leste, cima, sul) e posição de um ponto do mapa no globo, com o centro da Terra em 0. */
export function referencia(x: number, z: number, h: number, saida: THREE.Matrix4): THREE.Matrix4 {
  const lon = x / RAIO;
  const lat = -z / RAIO;
  const [sl, cl, sp, cp] = [Math.sin(lon), Math.cos(lon), Math.sin(lat), Math.cos(lat)];
  const r = RAIO + h;
  // prettier-ignore
  return saida.set(
    cl,  cp * sl, sp * sl,  cp * sl * r,
    0,   sp,      -cp,      sp * r,
    -sl, cp * cl, sp * cl,  cp * cl * r,
    0,   0,       0,        1,
  );
}

/** Ponto do mapa no globo, com o centro da Terra em 0. */
export function noGlobo(x: number, z: number, h: number, saida: THREE.Vector3): THREE.Vector3 {
  const lat = -z / RAIO;
  const r = (RAIO + h) * Math.cos(lat);
  return saida.set(Math.sin(x / RAIO) * r, Math.sin(lat) * (RAIO + h), Math.cos(x / RAIO) * r);
}
