import {
  BufferAttribute, BufferGeometry, Color, DoubleSide, DynamicDrawUsage, Euler, Group, IcosahedronGeometry, InstancedMesh, Matrix4, MeshStandardMaterial, NormalBlending, Points, Quaternion, ShaderMaterial, UniformsLib, UniformsUtils, Vector3,
} from 'three';
import type { V3 } from '../../fisica/matematica';

const G = 9.81;
const ENTRE = (a: number, b: number) => a + Math.random() * (b - a);

export interface Sopro {
  onde: V3;
  quantos: number;
  /** Para onde vai, em m/s, e quanto se espalha em volta disso. */
  vai: V3;
  espalha: number;
  cor: string;
}

/** Poeira, fumaça e faísca: bolas macias viradas para a câmera, numa malha só. */
class Nevoa {
  readonly pontos: Points;
  private readonly maximo = 260;
  private readonly pos = new Float32Array(this.maximo * 3);
  private readonly cor = new Float32Array(this.maximo * 4);
  private readonly lado = new Float32Array(this.maximo);
  private readonly vel = new Float32Array(this.maximo * 3);
  /** Idade, duração, tamanho no começo, quanto cresce por segundo, opacidade, peso. */
  private readonly vida = new Float32Array(this.maximo * 6);
  private vivos = 0;

  constructor() {
    const g = new BufferGeometry();
    for (const [nome, dados, n] of [['position', this.pos, 3], ['cor', this.cor, 4], ['lado', this.lado, 1]] as const) {
      const a = new BufferAttribute(dados, n);
      a.setUsage(DynamicDrawUsage);
      g.setAttribute(nome, a);
    }
    g.setDrawRange(0, 0);
    this.pontos = new Points(g, new ShaderMaterial({
      uniforms: UniformsUtils.clone(UniformsLib.fog),
      fog: true,
      transparent: true,
      depthWrite: false,
      blending: NormalBlending,
      vertexShader: /* glsl */ `
        attribute vec4 cor;
        attribute float lado;
        varying vec4 vCor;
        #include <fog_pars_vertex>
        void main() {
          vCor = cor;
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mvPosition;
          // meia altura da tela em pontos, tirada do próprio alvo: o espelho é menor que a tela
          gl_PointSize = min(512.0, lado * projectionMatrix[1][1] * ALTURA / max(0.1, -mvPosition.z));
          #include <fog_vertex>
        }`.replace('ALTURA', '450.0'),
      fragmentShader: /* glsl */ `
        varying vec4 vCor;
        #include <common>
        #include <fog_pars_fragment>
        void main() {
          vec2 p = gl_PointCoord * 2.0 - 1.0;
          float d = dot(p, p);
          if (d > 1.0) discard;
          float macio = (1.0 - d) * (1.0 - d);
          gl_FragColor = vec4(vCor.rgb, vCor.a * macio);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          #include <fog_fragment>
        }`,
    }));
    this.pontos.frustumCulled = false;
    this.pontos.visible = false;
    this.pontos.renderOrder = 5;
  }

  soltar({ onde, quantos, vai, espalha, cor }: Sopro, { dura, tamanho, cresce, alfa, peso, solto = 0.15, brilho = 1 }: { dura: number; tamanho: number; cresce: number; alfa: number; peso: number; solto?: number; brilho?: number }): void {
    const c = new Color(cor);
    for (let k = 0; k < quantos && this.vivos < this.maximo; k++) {
      const i = this.vivos++;
      const tom = ENTRE(0.85, 1.15) * brilho;
      this.pos.set(onde.map((v) => v + ENTRE(-solto, solto)), i * 3);
      this.vel.set(vai.map((v, e) => v * ENTRE(0.4, 1.2) + ENTRE(-espalha, espalha) * (e === 1 ? 0.6 : 1)), i * 3);
      this.cor.set([c.r * tom, c.g * tom, c.b * tom, 0], i * 4);
      this.vida.set([0, dura * ENTRE(0.6, 1.2), tamanho * ENTRE(0.6, 1.3), cresce, alfa, peso], i * 6);
    }
  }

  avancar(dt: number): void {
    const { pos, vel, cor, lado, vida } = this;
    for (let i = 0; i < this.vivos; i++) {
      const v = i * 6;
      const idade = (vida[v]! += dt);
      const t = idade / vida[v + 1]!;
      if (t >= 1) {
        const u = --this.vivos;
        pos.copyWithin(i * 3, u * 3, u * 3 + 3);
        vel.copyWithin(i * 3, u * 3, u * 3 + 3);
        cor.copyWithin(i * 4, u * 4, u * 4 + 4);
        vida.copyWithin(v, u * 6, u * 6 + 6);
        i--;
        continue;
      }
      const leve = vida[v + 5]! === 0;
      const freia = Math.exp(-dt * (leve ? 2.6 : 0.4));
      for (let e = 0; e < 3; e++) {
        vel[i * 3 + e]! *= freia;
        pos[i * 3 + e]! += vel[i * 3 + e]! * dt;
      }
      vel[i * 3 + 1]! += (leve ? 0.12 : -G * vida[v + 5]!) * dt;
      lado[i] = vida[v + 2]! + vida[v + 3]! * idade;
      cor[i * 4 + 3] = vida[v + 4]! * Math.min(1, t * 9) * (1 - t) ** 1.3;
    }
    this.mostrar(this.vivos);
  }

  mostrar(n: number): void {
    const g = this.pontos.geometry;
    this.pontos.visible = n > 0;
    g.setDrawRange(0, n);
    if (n > 0) for (const a of Object.values(g.attributes)) (a as BufferAttribute).needsUpdate = true;
  }

  limpar(): void {
    this.vivos = 0;
    this.mostrar(0);
  }
}

interface Jeito {
  /** Queda no ar: pena (folha) ou pedra (lasca). */
  arrasto: number;
  quica: number;
  dura: number;
}

/** Folhas ou lascas: muitas iguais que caem, param no chão e somem. */
class Caidas {
  readonly malha: InstancedMesh;
  private readonly pos: Float32Array;
  private readonly vel: Float32Array;
  private readonly giro: Float32Array;
  private readonly roda: Float32Array;
  /** Idade, duração, e os três tamanhos. */
  private readonly vida: Float32Array;
  private vivos = 0;
  private readonly m = new Matrix4();
  private readonly q = new Quaternion();
  private readonly e = new Euler();
  private readonly p = new Vector3();
  private readonly s = new Vector3();

  constructor(geometria: BufferGeometry, material: MeshStandardMaterial, private readonly maximo: number, private readonly jeito: Jeito, private readonly chao: (x: number, z: number) => number) {
    this.malha = new InstancedMesh(geometria, material, maximo);
    this.malha.setColorAt(0, new Color());
    this.malha.frustumCulled = false;
    this.malha.visible = false;
    this.malha.count = 0;
    this.malha.castShadow = false;
    this.malha.receiveShadow = true;
    [this.pos, this.vel, this.giro, this.roda] = [3, 3, 3, 3].map((n) => new Float32Array(maximo * n)) as [Float32Array, Float32Array, Float32Array, Float32Array];
    this.vida = new Float32Array(maximo * 5);
  }

  soltar({ onde, quantos, vai, espalha, cor }: Sopro, tamanho: V3, solto: number, cores = [cor]): void {
    for (let k = 0; k < quantos; k++) {
      // cheio: a mais velha dá lugar
      const i = this.vivos < this.maximo ? this.vivos++ : Math.floor(Math.random() * this.maximo);
      const escala = ENTRE(0.5, 1.35);
      this.pos.set(onde.map((v) => v + ENTRE(-solto, solto)), i * 3);
      this.vel.set(vai.map((v, e) => v * ENTRE(0.3, 1.3) + ENTRE(-espalha, espalha) + (e === 1 ? espalha * 0.4 : 0)), i * 3);
      this.giro.set([ENTRE(0, 6), ENTRE(0, 6), ENTRE(0, 6)], i * 3);
      this.roda.set([ENTRE(-9, 9), ENTRE(-5, 5), ENTRE(-9, 9)], i * 3);
      this.vida.set([0, this.jeito.dura * ENTRE(0.7, 1.3), ...tamanho.map((t) => t * escala)], i * 5);
      this.malha.setColorAt(i, new Color(cores[Math.floor(Math.random() * cores.length)]).multiplyScalar(ENTRE(0.8, 1.15)));
    }
    this.malha.instanceColor!.needsUpdate = true;
  }

  avancar(dt: number): void {
    const { pos, vel, giro, roda, vida, jeito, malha } = this;
    const cor = malha.instanceColor!;
    for (let i = 0; i < this.vivos; i++) {
      const [a, v] = [i * 3, i * 5];
      const idade = (vida[v]! += dt);
      if (idade >= vida[v + 1]!) {
        const u = --this.vivos;
        for (const x of [pos, vel, giro, roda]) x.copyWithin(a, u * 3, u * 3 + 3);
        vida.copyWithin(v, u * 5, u * 5 + 5);
        cor.array.copyWithin(a, u * 3, u * 3 + 3);
        cor.needsUpdate = true;
        i--;
        continue;
      }
      const piso = this.chao(pos[a]!, pos[a + 2]!) + 0.012;
      const noChao = pos[a + 1]! <= piso && Math.abs(vel[a + 1]!) < 0.5;
      if (!noChao) {
        const freia = Math.exp(-dt * jeito.arrasto);
        vel[a]! *= freia;
        vel[a + 2]! *= freia;
        vel[a + 1] = vel[a + 1]! * freia - G * dt;
        // folha não cai reta: escorrega no ar de um lado para o outro
        if (jeito.arrasto > 2) {
          vel[a]! += Math.sin(idade * 5 + i) * 2.4 * dt;
          vel[a + 2]! += Math.cos(idade * 4 + i * 2) * 2.4 * dt;
        }
        for (let e = 0; e < 3; e++) {
          pos[a + e]! += vel[a + e]! * dt;
          giro[a + e]! += roda[a + e]! * dt;
        }
        if (pos[a + 1]! < piso) {
          pos[a + 1] = piso;
          vel[a + 1] = Math.abs(vel[a + 1]!) * jeito.quica;
          vel[a]! *= 0.55;
          vel[a + 2]! *= 0.55;
          for (let e = 0; e < 3; e++) roda[a + e]! *= 0.5;
          if (jeito.arrasto > 2) giro[a] = -Math.PI / 2 + Math.sin(i) * 0.25;
          if (jeito.arrasto > 2) giro[a + 1] = giro[a + 2]! * 0.1;
        }
      } else pos[a + 1] = piso;
      // some encolhendo, no fim da vida
      const some = Math.min(1, (vida[v + 1]! - idade) / 1.2);
      this.p.set(pos[a]!, pos[a + 1]!, pos[a + 2]!);
      this.q.setFromEuler(this.e.set(giro[a]!, giro[a + 1]!, giro[a + 2]!));
      this.s.set(vida[v + 2]!, vida[v + 3]!, vida[v + 4]!).multiplyScalar(some);
      malha.setMatrixAt(i, this.m.compose(this.p, this.q, this.s));
    }
    this.mostrar(this.vivos);
  }

  mostrar(n: number): void {
    this.malha.count = n;
    this.malha.visible = n > 0;
    if (n > 0) this.malha.instanceMatrix.needsUpdate = true;
  }

  limpar(): void {
    this.vivos = 0;
    this.mostrar(0);
  }
}

/** Folha solta: losango dobrado no meio, com 1 de comprido. */
function folhinha(): BufferGeometry {
  const g = new BufferGeometry();
  const [a, b, c, d, m] = [[0, -0.5, 0], [0.28, 0, 0.09], [0, 0.5, 0], [-0.28, 0, 0.09], [0, 0, 0]] as const;
  g.setAttribute('position', new BufferAttribute(new Float32Array([a, b, m, b, c, m, c, d, m, d, a, m].flat()), 3));
  g.computeVertexNormals();
  return g;
}

/** Caco: bola de poucos lados, torta, com 1 de tamanho. */
function caco(): BufferGeometry {
  const g = new IcosahedronGeometry(0.5, 0);
  const p = g.attributes.position as BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const k = 0.75 + 0.35 * Math.sin(p.getX(i) * 13 + p.getY(i) * 29 + p.getZ(i) * 7);
    p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k);
  }
  g.computeVertexNormals();
  return g;
}

/** Tudo que voa numa batida e some depois. Parado não custa nada: cada grupo só é desenhado quando tem alguém vivo. */
export class Particulas {
  readonly grupo = new Group();
  private readonly nevoa = new Nevoa();
  private readonly folhas: Caidas;
  private readonly cacos: Caidas;

  constructor(chao: (x: number, z: number) => number) {
    this.folhas = new Caidas(folhinha(), new MeshStandardMaterial({ side: DoubleSide, roughness: 0.75 }), 260, { arrasto: 3.6, quica: 0, dura: 14 }, chao);
    this.cacos = new Caidas(caco(), new MeshStandardMaterial({ roughness: 0.95 }), 220, { arrasto: 0.25, quica: 0.32, dura: 9 }, chao);
    this.grupo.add(this.nevoa.pontos, this.folhas.malha, this.cacos.malha);
  }

  poeira(s: Sopro, tamanho = 0.5): void {
    // sem luz própria: um tom abaixo da cor, senão na sombra ela parece acesa
    this.nevoa.soltar(s, { dura: 1.7, tamanho, cresce: tamanho * 1.5, alfa: 0.26, peso: 0, brilho: 0.6, solto: 0.28 });
  }

  faisca(onde: V3, quantos: number): void {
    this.nevoa.soltar({ onde, quantos, vai: [0, 0.6, 0], espalha: 2.6, cor: '#ffc46b' }, { dura: 0.55, tamanho: 0.05, cresce: 0, alfa: 1, peso: 0.8, solto: 0.05, brilho: 9 });
  }

  folha(s: Sopro, cores: string[], solto: number): void {
    this.folhas.soltar(s, [0.075, 0.1, 0.075], solto, cores);
  }

  lasca(s: Sopro, tamanho: V3, solto = 0.08, cores?: string[]): void {
    this.cacos.soltar(s, tamanho, solto, cores);
  }

  avancar(dt: number): void {
    this.nevoa.avancar(dt);
    this.folhas.avancar(dt);
    this.cacos.avancar(dt);
  }

  /** Deixa um de cada à vista, minúsculo, para a placa montar os shaders antes do jogo. */
  ensaiar(): void {
    const longe: Sopro = { onde: [0, 0.5, 0], quantos: 1, vai: [0, 0, 0], espalha: 0, cor: '#888888' };
    this.nevoa.soltar(longe, { dura: 1, tamanho: 0.001, cresce: 0, alfa: 0.01, peso: 0 });
    this.folhas.soltar(longe, [0.001, 0.001, 0.001], 0);
    this.cacos.soltar(longe, [0.001, 0.001, 0.001], 0);
    this.avancar(0);
  }

  limpar(): void {
    for (const p of [this.nevoa, this.folhas, this.cacos]) p.limpar();
  }
}
