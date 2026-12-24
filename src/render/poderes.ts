import * as THREE from 'three';
import type { EfeitoVisto, TipoClima } from '../shared/poderes';
import { AMBIENTE } from './texturas';

/** Cor e jeito de cada luz de Deus no chão. */
const AURAS: Record<
  Exclude<EfeitoVisto['tipo'], 'raio' | 'incendio'>,
  { cor: string; raio: number; dura: number; sobe: number }
> = {
  cura: { cor: '#ffe2a0', raio: 25, dura: 5, sobe: 9 },
  fartura: { cor: '#a5e060', raio: 70, dura: 7, sobe: 7 },
  praga: { cor: '#7d9a4a', raio: 17, dura: 7, sobe: 3 },
  sinal: { cor: '#fff4cf', raio: 60, dura: 16, sobe: 40 },
};

/** Enfeite aleatório barato, fora da simulação. */
let semente = 1;
const sorte = () => {
  semente = (semente * 16807) % 2147483647;
  return semente / 2147483647;
};

function texturaHalo(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 63);
  r.addColorStop(0, 'rgba(255,255,255,1)');
  r.addColorStop(0.2, 'rgba(255,255,255,0.55)');
  r.addColorStop(0.55, 'rgba(255,255,255,0.16)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

interface Vivo {
  obj: THREE.Object3D;
  nasceu: number;
  dura: number;
  passo: (t: number, seg: number) => void;
}

/** Raios, auras e chuva: tudo o que aparece quando Deus (ou o tempo) age. */
export class EfeitosPoderes {
  readonly grupo = new THREE.Group();
  /** Clarão do raio agora (0 a 1), para acender o céu. */
  clarao = 0;
  private vivos: Vivo[] = [];
  private readonly halo = texturaHalo();
  private readonly chuva: THREE.LineSegments;
  private forcaChuva = 0;
  /** Pontos soltando fumaça agora (x, y, z), onde caiu raio. */
  readonly fumaca: number[] = [];
  /** Árvores do mundo atual (x, z, escala, tipo), para saber se o raio acertou uma. */
  arvores: Float32Array = new Float32Array(0);

  constructor(
    private readonly altura: (x: number, z: number) => number,
    private readonly seco: (x: number, z: number) => boolean,
  ) {
    this.chuva = this.criarChuva();
    this.grupo.add(this.chuva);
  }

  limpar(): void {
    for (const v of this.vivos) this.descartar(v.obj);
    this.vivos = [];
    this.clarao = this.forcaChuva = 0;
  }

  /** Leva os efeitos em curso para a cena montada em volta de outro ponto. */
  mover(m: THREE.Matrix4): void {
    for (const v of this.vivos) v.obj.applyMatrix4(m);
  }

  mostrar(e: EfeitoVisto, agora: number, camera: THREE.Camera): void {
    if (e.tipo === 'raio') this.raio(e.x, e.z, agora, camera);
    else if (e.tipo === 'incendio') this.queimado(e.x, e.z, agora, true);
    else this.aura(e.tipo, e.x, e.z, agora);
  }

  atualizar(
    agora: number,
    dt: number,
    camera: THREE.Camera,
    clima: TipoClima,
    luz: number,
    neve = false,
  ): void {
    this.clarao = Math.max(0, this.clarao - dt * 3.2);
    this.fumaca.length = 0;
    this.vivos = this.vivos.filter((v) => {
      const seg = (agora - v.nasceu) / 1000;
      if (seg >= v.dura) {
        this.descartar(v.obj);
        return false;
      }
      v.passo(seg / v.dura, seg);
      return true;
    });
    const alvo = clima === 'tempestade' ? 1 : clima === 'chuva' ? 0.55 : 0;
    this.forcaChuva += (alvo - this.forcaChuva) * Math.min(1, dt * 0.8);
    this.chuva.visible = this.forcaChuva > 0.02;
    if (this.chuva.visible) {
      const u = (this.chuva.material as THREE.ShaderMaterial).uniforms;
      (u.uCam.value as THREE.Vector3).copy(camera.position);
      const quer = neve ? 1 : 0;
      // Troca sem emendar: a chuva some, e volta como neve.
      if (u.uNeve.value !== quer) u.uNeve.value = quer;
      u.uForca.value = this.forcaChuva * (0.35 + luz * 0.65);
      this.chuva.geometry.setDrawRange(0, Math.round(1600 * this.forcaChuva) * 2);
    }
  }

  private descartar(o: THREE.Object3D): void {
    this.grupo.remove(o);
    o.traverse((m) => {
      if (m instanceof THREE.Mesh || m instanceof THREE.Points || m instanceof THREE.Sprite) {
        if (!(m instanceof THREE.Sprite)) m.geometry.dispose();
        (m.material as THREE.Material).dispose();
      }
    });
  }

  private viver(obj: THREE.Object3D, agora: number, dura: number, passo: Vivo['passo']): void {
    // Depois da água, que senão é desenhada por cima das luzes.
    obj.traverse((o) => (o.renderOrder = 5));
    this.grupo.add(obj);
    this.vivos.push({ obj, nasceu: agora, dura, passo });
    passo(0, 0);
  }

  /** Risco de luz torto, das nuvens até o chão, com galhos. */
  private raio(x: number, z: number, agora: number, camera: THREE.Camera): void {
    const y0 = Math.max(0, this.altura(x, z));
    if (this.seco(x, z)) this.queimado(x, z, agora);
    const olho = camera.position;
    // Lado da fita: perpendicular à direção de quem olha.
    const lado = new THREE.Vector3(olho.z - z, 0, -(olho.x - x)).normalize();
    const dist = Math.hypot(olho.x - x, olho.z - z);
    const fino = 0.3 + dist * 0.003;
    const pos: number[] = [];
    const risco = (a: THREE.Vector3, b: THREE.Vector3, larg: number, galhos: boolean) => {
      const n = 14;
      let ant = a.clone();
      for (let k = 1; k <= n; k++) {
        const t = k / n;
        const p = a.clone().lerp(b, t);
        const solto = k === n ? 0 : a.distanceTo(b) * 0.05;
        p.x += (sorte() - 0.5) * solto * 2;
        p.z += (sorte() - 0.5) * solto * 2;
        const l = lado.clone().multiplyScalar(larg * (1 - t * 0.35));
        const [p1, p2, p3, p4] = [ant.clone().add(l), ant.clone().sub(l), p.clone().add(l), p.clone().sub(l)];
        for (const v of [p1, p2, p3, p2, p4, p3]) pos.push(v.x, v.y, v.z);
        if (galhos && sorte() < 0.35) {
          const fim = p.clone();
          fim.x += (sorte() - 0.5) * 70;
          fim.z += (sorte() - 0.5) * 70;
          fim.y -= 20 + sorte() * 45;
          risco(p, fim, larg * 0.4, false);
        }
        ant = p;
      }
    };
    const topo = new THREE.Vector3(x + (sorte() - 0.5) * 60, y0 + 280, z + (sorte() - 0.5) * 60);
    risco(topo, new THREE.Vector3(x, y0, z), fino, true);
    // Brilho largo em volta do risco: as mesmas tiras, abertas para os lados.
    const largo: number[] = [];
    for (let k = 0; k < pos.length; k += 18) {
      const v = (n: number) => new THREE.Vector3(pos[k + n * 3], pos[k + n * 3 + 1], pos[k + n * 3 + 2]);
      const abre = (a: THREE.Vector3, b: THREE.Vector3) => a.clone().addScaledVector(a.clone().sub(b), 2.5);
      const [p1, p2, p3, p4] = [v(0), v(1), v(2), v(4)];
      for (const q of [abre(p1, p2), abre(p2, p1), abre(p3, p4), abre(p2, p1), abre(p4, p3), abre(p3, p4)])
        largo.push(q.x, q.y, q.z);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    const mat = new THREE.MeshBasicMaterial({
      color: '#eaf0ff',
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
    });
    const g = new THREE.Group();
    const malha = new THREE.Mesh(geo, mat);
    malha.frustumCulled = false;
    const geoLargo = new THREE.BufferGeometry();
    geoLargo.setAttribute('position', new THREE.Float32BufferAttribute(largo, 3));
    const matLargo = mat.clone();
    matLargo.color.set('#7f9dff');
    const brilho = new THREE.Mesh(geoLargo, matLargo);
    brilho.frustumCulled = false;
    const bola = this.sprite('#cfdcff', 26);
    bola.position.set(x, y0 + 1.5, z);
    g.add(brilho, malha, bola);
    this.clarao = Math.max(this.clarao, Math.min(1, 400 / (dist + 120)));
    this.viver(g, agora, 0.55, (t) => {
      const pisca = t < 0.12 || (t > 0.2 && t < 0.4) ? 1 : Math.max(0, 0.5 - t * 0.5);
      mat.opacity = pisca;
      matLargo.opacity = pisca * 0.13;
      bola.material.opacity = pisca * 0.9;
    });
  }

  /** Chão queimado soltando fumaça; se era uma árvore ou uma casa, também as chamas. */
  private queimado(x: number, z: number, agora: number, casa = false): void {
    const g = new THREE.Group();
    const mancha = new THREE.Mesh(
      this.disco(x, z, casa ? 5 : 2.6),
      new THREE.MeshBasicMaterial({
        map: this.halo,
        color: '#0d0a08',
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
      }),
    );
    g.add(mancha);
    let arvore = -1;
    for (let k = 0; k < this.arvores.length && !casa; k += 4)
      if (Math.hypot(this.arvores[k] - x, this.arvores[k + 1] - z) < 5) {
        arvore = k;
        break;
      }
    const chamas: THREE.Sprite[] = [];
    const [ax, az] = arvore < 0 ? [x, z] : [this.arvores[arvore], this.arvores[arvore + 1]];
    // Copa redonda ou pinheiro em cone: as chamas ficam do lado de fora dela.
    const pinheiro = arvore >= 0 && this.arvores[arvore + 3] === 2;
    const alto = casa ? 3.6 : arvore < 0 ? 0 : (pinheiro ? 9 : 7) * this.arvores[arvore + 2];
    const y = this.altura(ax, az);
    if (arvore >= 0 || casa)
      for (let k = 0; k < 44; k++) {
        const c = this.sprite(k % 3 ? '#ff5a0a' : '#ffb03a', 1);
        // Somar luz sobre o verde daria amarelo: o corpo da chama cobre a folha.
        if (k % 3) c.material.blending = THREE.NormalBlending;
        const a = sorte() * Math.PI * 2;
        const h = 0.3 + sorte() * 0.7;
        const r = casa
          ? 3 * Math.sqrt(sorte()) * (1.1 - h * 0.7)
          : alto * (pinheiro ? 0.34 * (1.1 - h) : 0.4 * Math.sqrt(Math.max(0.1, 1 - (h * 2 - 1.2) ** 2)));
        c.position.set(ax + Math.sin(a) * r, y + h * alto, az + Math.cos(a) * r);
        chamas.push(c);
        g.add(c);
      }
    const dura = 45;
    this.viver(g, agora, dura, (t, seg) => {
      mancha.material.opacity = 0.85 * Math.min(1, (1 - t) * 4);
      const fogo = Math.min(1, seg / 1.5) * Math.min(1, Math.max(0, (30 - seg) / 8));
      chamas.forEach((c, k) => {
        const f = 0.7 + 0.3 * Math.sin(seg * (9 + (k % 5)) + k * 2);
        c.scale.set(1.3 * f, 2.2 * f, 1).multiplyScalar(alto * 0.27);
        c.material.opacity = fogo * f;
      });
      if (seg < (arvore < 0 && !casa ? 9 : 38)) {
        const f = new THREE.Vector3(ax, y + alto * 0.9 + 0.2, az).applyMatrix4(g.matrix);
        this.fumaca.push(f.x, f.y, f.z);
      }
    });
  }

  private sprite(cor: string, tamanho: number): THREE.Sprite {
    const s = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.halo,
        color: cor,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      }),
    );
    s.scale.setScalar(tamanho);
    return s;
  }

  /** Luz no chão que se abre, com faíscas subindo; o sinal também tem um sol no céu e um facho. */
  private aura(tipo: keyof typeof AURAS, x: number, z: number, agora: number): void {
    const { cor, raio, dura, sobe } = AURAS[tipo];
    const g = new THREE.Group();
    const aditivo = tipo !== 'praga';
    const n = tipo === 'fartura' ? 260 : 170;
    const base = new Float32Array(n * 3);
    const fase = new Float32Array(n);
    for (let k = 0; k < n; k++) {
      const a = sorte() * Math.PI * 2;
      const r = Math.sqrt(sorte()) * raio;
      const px = x + Math.sin(a) * r;
      const pz = z + Math.cos(a) * r;
      base.set([px, Math.max(0, this.altura(px, pz)) + 0.2, pz], k * 3);
      fase[k] = sorte();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(base, 3));
    geo.setAttribute('fase', new THREE.BufferAttribute(fase, 1));
    const u = {
      uT: { value: 0 },
      uSobe: { value: sobe },
      uCor: { value: new THREE.Color(cor) },
      uAlfa: { value: 0 },
      uTam: { value: (tipo === 'praga' ? 3.2 : 0.55) * window.innerHeight },
    };
    const pontos = new THREE.Points(
      geo,
      new THREE.ShaderMaterial({
        uniforms: u,
        transparent: true,
        depthWrite: false,
        blending: aditivo ? THREE.AdditiveBlending : THREE.NormalBlending,
        vertexShader: `
          attribute float fase;
          uniform float uT, uSobe, uTam;
          varying float vA;
          void main() {
            float t = fract(uT * 0.45 + fase);
            vec3 p = position;
            p.y += t * uSobe;
            p.x += sin(uT * 2.0 + fase * 40.0) * 0.4;
            p.z += cos(uT * 1.7 + fase * 50.0) * 0.4;
            vA = sin(t * 3.1416);
            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            gl_PointSize = clamp(uTam / max(1.0, -mv.z), 1.5, 90.0);
            gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: `
          uniform vec3 uCor;
          uniform float uAlfa;
          varying float vA;
          void main() {
            float d = length(gl_PointCoord - 0.5) * 2.0;
            if (d > 1.0) discard;
            gl_FragColor = vec4(uCor, (1.0 - d) * vA * uAlfa);
          }`,
      }),
    );
    pontos.frustumCulled = false;
    const chao = new THREE.Mesh(
      this.disco(x, z, raio),
      new THREE.MeshBasicMaterial({
        map: this.halo,
        color: cor,
        transparent: true,
        depthWrite: false,
        blending: aditivo ? THREE.AdditiveBlending : THREE.NormalBlending,
        polygonOffset: true,
        polygonOffsetFactor: -6,
        polygonOffsetUnits: -6,
        fog: false,
      }),
    );
    g.add(pontos, chao);
    const y = Math.max(0, this.altura(x, z));
    let luz: THREE.Sprite | null = null;
    let nucleo: THREE.Sprite | null = null;
    let facho: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> | null = null;
    if (tipo === 'sinal') {
      luz = this.sprite('#ffe9b0', 260);
      nucleo = this.sprite('#ffffff', 70);
      luz.position.set(x, y + 190, z);
      nucleo.position.copy(luz.position);
      facho = new THREE.Mesh(
        new THREE.CylinderGeometry(5, 34, 190, 24, 1, true).translate(0, 95, 0),
        // Borda macia: some onde a parede do cone fica de lado para quem olha, e também no alto.
        new THREE.ShaderMaterial({
          uniforms: { uAlfa: { value: 0 } },
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          vertexShader: `
            varying vec3 vN, vV;
            varying float vY;
            void main() {
              vec4 mv = modelViewMatrix * vec4(position, 1.0);
              vN = normalMatrix * normal;
              vV = -mv.xyz;
              vY = position.y / 190.0;
              gl_Position = projectionMatrix * mv;
            }`,
          fragmentShader: `
            uniform float uAlfa;
            varying vec3 vN, vV;
            varying float vY;
            void main() {
              float meio = pow(abs(dot(normalize(vN), normalize(vV))), 2.5);
              float a = meio * smoothstep(0.0, 0.12, vY) * (0.45 + 0.55 * vY);
              gl_FragColor = vec4(1.0, 0.91, 0.68, a * uAlfa);
            }`,
        }),
      );
      facho.position.set(x, y, z);
      g.add(luz, nucleo, facho);
    }
    this.viver(g, agora, dura, (t, seg) => {
      const alfa = Math.min(1, t * 6) * Math.min(1, (1 - t) * 3);
      u.uT.value = seg;
      u.uAlfa.value = alfa * (aditivo ? 0.9 : 0.35);
      chao.material.opacity = alfa * (aditivo ? 0.55 : 0.6);
      if (luz && nucleo && facho) {
        const pulsa = 1 + Math.sin(seg * 2.4) * 0.12;
        luz.scale.setScalar(260 * pulsa);
        nucleo.scale.setScalar(70 / pulsa);
        luz.material.opacity = alfa * 0.8;
        nucleo.material.opacity = alfa;
        facho.material.uniforms.uAlfa.value = alfa * 0.2 * pulsa;
      }
    });
  }

  /** Disco que acompanha o relevo. */
  private disco(x: number, z: number, raio: number): THREE.BufferGeometry {
    const g = new THREE.PlaneGeometry(raio * 2.2, raio * 2.2, 20, 20).rotateX(-Math.PI / 2);
    const p = g.getAttribute('position') as THREE.BufferAttribute;
    for (let k = 0; k < p.count; k++) {
      const px = p.getX(k) + x;
      const pz = p.getZ(k) + z;
      p.setXYZ(k, px, Math.max(0, this.altura(px, pz)) + 0.25, pz);
    }
    return g;
  }

  /** Gotas numa caixa que acompanha a câmera; a placa de vídeo faz elas caírem. */
  private criarChuva(): THREE.LineSegments {
    const n = 1600;
    const pos = new Float32Array(n * 6);
    const ponta = new Float32Array(n * 2);
    for (let k = 0; k < n; k++) {
      const p = [sorte() * 50, sorte() * 36, sorte() * 50];
      pos.set([...p, ...p], k * 6);
      ponta[k * 2 + 1] = 1;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('ponta', new THREE.BufferAttribute(ponta, 1));
    const l = new THREE.LineSegments(
      geo,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: {
          uTempo: AMBIENTE.uTempo,
          uCam: { value: new THREE.Vector3() },
          uForca: { value: 0 },
          uNeve: { value: 0 },
        },
        vertexShader: `
          attribute float ponta;
          uniform float uTempo, uForca, uNeve;
          uniform vec3 uCam;
          varying float vA;
          void main() {
            vec3 caixa = vec3(50.0, 36.0, 50.0);
            vec3 p = position;
            float cai = mod(uTempo, 360.0) * mix(30.0, 2.4, uNeve);
            p.y -= cai;
            p.x += cai * 0.12 + uNeve * sin(uTempo * 0.9 + position.z * 3.0) * 0.7;
            p.z += uNeve * cos(uTempo * 0.7 + position.x * 3.0) * 0.7;
            p = mod(p - uCam, caixa) - caixa * 0.5;
            vA = smoothstep(2.0, 7.0, length(p)) * smoothstep(25.0, 14.0, length(p.xz)) * uForca;
            p += uCam + mix(vec3(-0.12, 1.0, 0.0) * 1.1, vec3(0.05, 0.07, 0.0), uNeve) * ponta;
            gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
          }`,
        fragmentShader: `
          varying float vA;
          uniform float uNeve;
          void main() { gl_FragColor = vec4(mix(vec3(0.8, 0.87, 0.95), vec3(1.0), uNeve), vA * mix(0.5, 1.0, uNeve)); }`,
      }),
    );
    l.frustumCulled = false;
    l.renderOrder = 4;
    l.visible = false;
    return l;
  }
}
