import {
  BufferAttribute, BufferGeometry, Color, type DataTexture, type DirectionalLight, DynamicDrawUsage, type FogExp2, Group, InstancedBufferAttribute, InstancedBufferGeometry, LinearFilter, LinearMipmapLinearFilter, Mesh,
  MirroredRepeatWrapping, SRGBColorSpace, type Scene, ShaderMaterial, Texture, Vector4,
} from 'three';
import { deLonge } from '../cenario/construcao/bairro/modelo';
import type { TelhadoVisto } from '../cenario/construcao/telhados';
import { COR_NEBLINA, DIRECAO_SOL } from '../cenario/ceu';
import { JANELA_ACESA } from '../noite/janelas';
import { relogio } from '../noite/relogio';
import { cobertura, onda, sorte } from './cobertura';
import type { Indice } from './formato';
import { Relevo } from './relevo';
import { telhadoDoCodigo } from './telhado-de-longe';

/*
 * A cidade e os morros até o horizonte. Os blocos (cidade.ts) vão a 400 m do carro; daí para fora é aqui: o relevo de verdade em
 * quadrados cada vez maiores, pintado com o mapa visto de cima, e em cópias as casas até 2 km, os prédios até 5 km e as árvores.
 * Só desenho: nada disto tem física, nem sombra. Ao todo são oito desenhos por quadro, sempre os mesmos.
 *
 *   const paisagem = await Paisagem.abrir(base, indice, respirar);   paisagem.ligar(cena, sol, base);
 *   paisagem.seguir(x, z, (i, j) => cidade.temVista(i, j));   // a cada quadro
 *
 * A câmera precisa enxergar longe (far de 14 km) e a neblina dos blocos combinar com a daqui: NEBLINA_DOS_BLOCOS.
 */

/** Quantos blocos para cada lado do carro são da cidade de perto (o VER de cidade.ts). */
const DE_PERTO = 2;
/** Densidade da FogExp2 da cena que casa com o ar daqui na emenda, a uns 450 m. */
export const NEBLINA_DOS_BLOCOS = 0.00095;
/** Os espelhos veem 220 m: ali a neblina esconde o corte. */
const NEBLINA_NO_ESPELHO = 0.0068;
export const ALCANCE_DA_CAMERA = 14000;

/** Anéis do relevo: o lado do quadrado e até onde vai, em metros. Cada um tem o dobro do de dentro. */
const ANEIS = [[50, 1200], [100, 2400], [200, 4800], [400, 12000]] as const;
/** O centro dos anéis anda nesta medida, para os quadrados grandes não mudarem de lugar. */
const TRAVA = 400;
/** Quanto o relevo daqui se esconde por baixo dos blocos, para nunca furar a rua. */
const FUNDO = 6;

const CASAS_ATE = 2000;
const PREDIOS_ATE = 5000;
/** Árvores: até que distância, e quantas por lado do bloco. As de longe valem por um capão. */
const MATA = [[900, 13], [1900, 7], [4400, 3]] as const;
/** Quanto trabalho cabe num quadro, em milissegundos; antes de o horizonte aparecer pela primeira vez, mais. */
const FOLGA = { sempre: 1.5, abrindo: 4 };
/** Em quanto tempo a neblina abre quando o horizonte chega, em milissegundos. */
const ABRE_EM = 1400;

/** A luz com que a cena nasce, antes de a hora do dia mexer nela. */
export interface LuzDeBase { sol: number; cor: Color; ambiente: number }

const suave = (t: number) => {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
};
const byte = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 255);

/* ---- formas ---- */

/** O que cada ponto é na cópia: parede de caixa, beiral, cumeeira ou copa. O vértice põe no lugar conforme as medidas da cópia. */
const [PAREDE, BEIRAL, CUMEEIRA, COPA, TRONCO] = [0, 1, 2, 3, 4];

class Forma {
  readonly pos: number[] = [];
  readonly nor: number[] = [];
  readonly parte: number[] = [];
  readonly idx: number[] = [];

  ponto(x: number, y: number, z: number, parte: number, n: readonly [number, number, number] = [0, 1, 0]): number {
    this.pos.push(x, y, z);
    this.nor.push(...n);
    this.parte.push(parte);
    return this.parte.length - 1;
  }

  leque(...pontos: number[]): void {
    for (let k = 1; k + 1 < pontos.length; k++) this.idx.push(pontos[0]!, pontos[k]!, pontos[k + 1]!);
  }

  /** Os quatro lados de uma caixa e, com `tampa`, o de cima. */
  caixa(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, tampa: boolean): void {
    const c = [[x0, z1], [x1, z1], [x1, z0], [x0, z0]] as const;
    for (let k = 0; k < 4; k++) {
      const [a, b] = [c[k]!, c[(k + 1) % 4]!];
      this.leque(...([[a, y0], [b, y0], [b, y1], [a, y1]] as const).map(([p, y]) => this.ponto(p[0], y, p[1], PAREDE)));
    }
    if (tampa) this.leque(...c.map((p) => this.ponto(p[0], y1, p[1], BEIRAL)));
  }
}

/** Quatro paredes e telhado de quatro águas; com telhado raso vira laje. */
function formaDaCasa(): Forma {
  const f = new Forma();
  f.caixa(-0.5, 0.5, 0, 1, -0.5, 0.5, false);
  const q = (x: number, z: number) => f.ponto(x, 1, z, BEIRAL);
  const c = (x: number) => f.ponto(x, 1, 0, CUMEEIRA);
  f.leque(q(-0.5, 0.5), q(0.5, 0.5), c(0.5), c(-0.5));
  f.leque(q(0.5, -0.5), q(-0.5, -0.5), c(-0.5), c(0.5));
  f.leque(q(0.5, 0.5), q(0.5, -0.5), c(0.5));
  f.leque(q(-0.5, -0.5), q(-0.5, 0.5), c(-0.5));
  return f;
}

/** Caixa com a casa de máquinas em cima. */
function formaDoPredio(): Forma {
  const f = new Forma();
  f.caixa(-0.5, 0.5, 0, 1, -0.5, 0.5, true);
  f.caixa(-0.18, 0.16, 1, 1.08, -0.22, 0.2, true);
  return f;
}

/** Copa redonda, meio torta, em dezoito triângulos. */
function formaDaCopa(): Forma {
  const f = new Forma();
  const N = 6;
  const no = (k: number, y: number, raio: number) => {
    const a = ((k + (y > 0.4 ? 0.5 : 0)) / N) * Math.PI * 2;
    const r = raio * (0.86 + 0.28 * sorte(k, Math.round(y * 10)));
    return f.ponto(Math.cos(a) * r, y, Math.sin(a) * r, COPA, [Math.cos(a) * 0.8, y * 1.5 - 0.35, Math.sin(a) * 0.8]);
  };
  const baixo = Array.from({ length: N }, (_, k) => no(k, 0.12, 0.8));
  const meio = Array.from({ length: N }, (_, k) => no(k, 0.62, 0.88));
  const topo = f.ponto(0.08, 1, -0.05, COPA, [0, 1, 0]);
  for (let k = 0; k < N; k++) {
    const n = (k + 1) % N;
    f.leque(baixo[n]!, baixo[k]!, meio[k]!);
    f.leque(baixo[n]!, meio[k]!, meio[n]!);
    f.leque(meio[n]!, meio[k]!, topo);
  }
  return f;
}

/** Araucária: tronco reto e a taça aberta lá em cima, com um andar menor por baixo. */
function formaDaAraucaria(): Forma {
  const f = new Forma();
  const no = (k: number, n: number, y: number, r: number, parte: number, ny = 0.3) => f.ponto(Math.cos((k / n) * Math.PI * 2) * r, y, Math.sin((k / n) * Math.PI * 2) * r, parte, [Math.cos((k / n) * Math.PI * 2), ny, Math.sin((k / n) * Math.PI * 2)]);
  for (let k = 0; k < 3; k++) f.leque(no(k + 1, 3, 0, 0.075, TRONCO), no(k, 3, 0, 0.075, TRONCO), no(k, 3, 0.86, 0.04, TRONCO), no(k + 1, 3, 0.86, 0.04, TRONCO));
  for (const [fundo, beira, topo, raio, n] of [[0.8, 0.95, 0.97, 1, 7], [0.68, 0.79, 0.84, 0.62, 5]] as const) {
    const [b, t] = [f.ponto(0, fundo, 0, COPA, [0, -0.6, 0]), f.ponto(0, topo, 0, COPA, [0, 1, 0])];
    const volta = Array.from({ length: n }, (_, k) => no(k, n, beira + 0.03 * sorte(k, n), raio * (0.8 + 0.35 * sorte(k, n, 2)), COPA));
    for (let k = 0; k < n; k++) {
      const [p, q] = [volta[k]!, volta[(k + 1) % n]!];
      f.leque(q, p, t);
      f.leque(p, q, b);
    }
  }
  return f;
}

/* ---- cópias ---- */

/** Uma forma repetida: lugar (x, y, z, rumo), medidas (frente, altura, fundura, telhado) e duas cores por cópia. */
class Copias {
  readonly geo = new InstancedBufferGeometry();
  private readonly lugar: InstancedBufferAttribute;
  private readonly medida: InstancedBufferAttribute;
  private readonly cor: InstancedBufferAttribute;
  private readonly corAlta: InstancedBufferAttribute;
  n = 0;

  constructor(f: Forma, readonly teto: number) {
    this.geo.setAttribute('position', new BufferAttribute(new Float32Array(f.pos), 3));
    this.geo.setAttribute('normal', new BufferAttribute(new Float32Array(f.nor), 3));
    this.geo.setAttribute('parte', new BufferAttribute(new Uint8Array(f.parte), 1));
    this.geo.setIndex(f.idx);
    const por = (nome: string, v: Float32Array | Uint8Array, normalizado = false) => {
      const a = new InstancedBufferAttribute(v, 4, normalizado).setUsage(DynamicDrawUsage) as InstancedBufferAttribute;
      this.geo.setAttribute(nome, a);
      return a;
    };
    this.lugar = por('lugar', new Float32Array(teto * 4));
    this.medida = por('medida', new Float32Array(teto * 4));
    this.cor = por('cor', new Uint8Array(teto * 4), true);
    this.corAlta = por('corAlta', new Uint8Array(teto * 4), true);
    this.geo.instanceCount = 0;
  }

  /** Acrescenta cópias inteiras de uma lista já pronta. */
  por(l: Lista, de = 0, ate = l.n): void {
    const n = Math.min(ate - de, this.teto - this.n);
    if (n <= 0) return;
    (this.lugar.array as Float32Array).set(l.lugar.subarray(de * 4, (de + n) * 4), this.n * 4);
    (this.medida.array as Float32Array).set(l.medida.subarray(de * 4, (de + n) * 4), this.n * 4);
    (this.cor.array as Uint8Array).set(l.cor.subarray(de * 4, (de + n) * 4), this.n * 4);
    (this.corAlta.array as Uint8Array).set(l.corAlta.subarray(de * 4, (de + n) * 4), this.n * 4);
    this.n += n;
  }

  enviar(): void {
    for (const a of [this.lugar, this.medida, this.cor, this.corAlta]) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, this.n * 4);
      a.needsUpdate = true;
    }
    this.geo.instanceCount = this.n;
  }
}

/** Cópias guardadas em vetores, na mesma ordem dos atributos. */
class Lista {
  readonly lugar: Float32Array;
  readonly medida: Float32Array;
  readonly cor: Uint8Array;
  readonly corAlta: Uint8Array;
  n = 0;

  constructor(teto: number) {
    this.lugar = new Float32Array(teto * 4);
    this.medida = new Float32Array(teto * 4);
    this.cor = new Uint8Array(teto * 4);
    this.corAlta = new Uint8Array(teto * 4);
  }

  mais(x: number, y: number, z: number, rumo: number, medida: readonly [number, number, number, number], c: readonly number[], alta: readonly number[]): void {
    const k = this.n++ * 4;
    this.lugar.set([x, y, z, rumo], k);
    this.medida.set(medida, k);
    this.cor.set([byte(c[0]!), byte(c[1]!), byte(c[2]!), 255], k);
    this.corAlta.set([byte(alta[0]!), byte(alta[1]!), byte(alta[2]!), 255], k);
  }
}

const PAREDES_DE_PREDIO = [[0.93, 0.9, 0.84], [0.91, 0.9, 0.88], [0.86, 0.79, 0.64], [0.8, 0.82, 0.81], [0.88, 0.72, 0.6], [0.94, 0.93, 0.9], [0.77, 0.7, 0.6], [0.72, 0.76, 0.77], [0.62, 0.5, 0.42]] as const;
const CHAPAS = [[0.62, 0.64, 0.64], [0.72, 0.72, 0.7], [0.5, 0.52, 0.52], [0.58, 0.44, 0.36]] as const;
const COPAS = [[0.23, 0.33, 0.15], [0.29, 0.38, 0.17], [0.2, 0.29, 0.14], [0.33, 0.4, 0.19], [0.25, 0.34, 0.18]] as const;
const DE_ARAUCARIA = [[0.15, 0.22, 0.13], [0.18, 0.25, 0.15]] as const;
const CASCA = [0.36, 0.32, 0.28] as const;

/** Os prédios de um bloco dentro da lista geral: casas de `casa0` a `casa1`, prédios de `alto0` a `alto1`. */
interface Quadra { i: number; j: number; casa0: number; casa1: number; alto0: number; alto1: number }

/** A paisagem em números, sem placa de vídeo: dá para testar e desenhar fora do navegador. */
export class PlanoDaPaisagem {
  private readonly quadras: Quadra[] = [];
  private readonly casas: Lista;
  private readonly altos: Lista;
  private readonly ocupado: Uint8Array;
  private readonly largo: number;
  private readonly limites: { x0: number; z0: number; x1: number; z1: number };
  private readonly matas = new Map<string, { copas: Lista; araucarias: Lista }>();
  readonly copias = { casas: new Copias(formaDaCasa(), 9000), altos: new Copias(formaDoPredio(), 1600), copas: new Copias(formaDaCopa(), 9000), araucarias: new Copias(formaDaAraucaria(), 2600) };
  readonly aneis = ANEIS.map(([celula, meia], k) => criarAnel(celula, meia, k > 0 ? ANEIS[k - 1]![1] : 0));
  private readonly lado: number;

  constructor(private readonly relevo: Pick<Relevo, 'altura'>, indice: Indice, private readonly dados: ArrayBuffer) {
    const { x0, z0, passo, nx, nz } = indice.relevo;
    this.limites = { x0, z0, x1: x0 + (nx - 1) * passo, z1: z0 + (nz - 1) * passo };
    this.largo = Math.ceil(((nx - 1) * passo) / QUADRO);
    this.lado = indice.lado;
    const n = new DataView(dados).getUint32(0, true);
    this.ocupado = new Uint8Array(dados, 4 + n * 8);
    this.casas = new Lista(n);
    this.altos = new Lista(n);
  }

  /** Lê os prédios, de três em três mil: ler tudo de uma vez trava um quadro. É a primeira coisa a fazer com o plano. */
  *ler(): Generator<void> {
    const n = new DataView(this.dados).getUint32(0, true);
    const v = new DataView(this.dados, 4, n * 8);
    let q: Quadra | null = null;
    for (let k = 0; k < n * 8; k += 8) {
      if (k % 24000 === 0) yield;
      const [x, z] = [v.getInt16(k, true) / 5, v.getInt16(k + 2, true) / 5];
      const [w, d, rumo, jeito] = [v.getUint8(k + 4) / 2, v.getUint8(k + 5) / 2, (v.getUint8(k + 6) / 256) * Math.PI, v.getUint8(k + 7)];
      const [i, j] = [Math.floor(x / this.lado), Math.floor(z / this.lado)];
      if (!q || q.i !== i || q.j !== j) this.quadras.push((q = { i, j, casa0: this.casas.n, casa1: 0, alto0: this.altos.n, alto1: 0 }));
      const tipo = jeito >> 6;
      this.assentar(x, z, w, d, rumo, jeito & (tipo === 1 ? 63 : 7), tipo, tipo === 1 ? undefined : telhadoDoCodigo((jeito >> 3) & 7));
      q.casa1 = this.casas.n;
      q.alto1 = this.altos.n;
    }
  }

  private assentar(x: number, z: number, w: number, d: number, rumo: number, andares: number, jeito: number, visto?: TelhadoVisto): void {
    const y = this.relevo.altura(x, z) - 1.2;
    const s = (c: number) => sorte(Math.round(x), Math.round(z), c);
    if (jeito === 1) {
      const parede = PAREDES_DE_PREDIO[Math.floor(s(1) * PAREDES_DE_PREDIO.length)]!;
      // contorno de quadra inteira é base de garagem com torre em cima: a torre não passa de 24 m
      this.altos.mais(x, y, z, rumo, [Math.min(w, 26), 1.2 + andares * 3, Math.min(d, 20), 0], parede, [0.55, 0.55, 0.53]);
      return;
    }
    const cores = deLonge(x, z, andares, visto);
    if (jeito === 0) return this.casas.mais(x, y, z, rumo, [w, 1.2 + andares * 2.9, d, cores.plana ? 0.15 : Math.min(2.6, d * 0.2)], cores.parede, cores.plana && !visto ? [0.66, 0.65, 0.62] : cores.telha);
    const chapa = visto ? cores.telha : CHAPAS[Math.floor(s(2) * CHAPAS.length)]!;
    this.casas.mais(x, y, z, rumo, [w, 1.2 + Math.max(1.4, andares) * 3.4, d, d > 14 ? 1.8 : 0.2], [cores.parede[0] * 0.96, cores.parede[1] * 0.96, cores.parede[2] * 0.96], chapa);
  }

  /** Altura do morro em qualquer lugar: a medida onde há medida e, para fora dela, serras inventadas que começam na beira. */
  private morro(x: number, z: number): number {
    const { x0, z0, x1, z1 } = this.limites;
    const fora = Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1));
    const y = this.relevo.altura(x, z);
    if (fora <= 0) return y;
    const t = suave(fora / 2200);
    return y * (1 - t) + (y * 0.35 + 70 + 190 * onda(x / 2700 + 90, z / 2700 + 90) + 70 * onda(x / 900 + 40, z / 900 + 40)) * t;
  }

  /** Sobe ou desce quanto por metro, medido em `passo` metros. */
  private inclinacao(x: number, z: number, passo: number): number {
    return Math.hypot(this.morro(x + passo, z) - this.morro(x - passo, z), this.morro(x, z + passo) - this.morro(x, z - passo)) / (2 * passo);
  }

  /** Refaz as alturas de um anel, algumas linhas por vez. O primeiro se esconde por baixo dos blocos em volta de (ci, cj). */
  *erguer(k: number, cx: number, cz: number, ci: number, cj: number): Generator<void> {
    const { geo, n, celula, meia } = this.aneis[k]!;
    const pos = geo.attributes.position!.array as Float32Array;
    const nor = geo.attributes.normal!.array as Float32Array;
    const [bx0, bx1, bz0, bz1] = [(ci - DE_PERTO) * this.lado, (ci + DE_PERTO + 1) * this.lado, (cj - DE_PERTO) * this.lado, (cj + DE_PERTO + 1) * this.lado];
    const altura = (x: number, z: number) => {
      const dentro = Math.min(x - bx0, bx1 - x, z - bz0, bz1 - z);
      return this.morro(x, z) - 0.3 - (dentro > 0 ? Math.min(1, dentro / 50) * FUNDO : 0);
    };
    const ultimo = k === ANEIS.length - 1;
    for (let b = 0; b <= n; b++) {
      for (let a = 0; a <= n; a++) {
        const [x, z] = [cx - meia + a * celula, cz - meia + b * celula];
        const q = (b * (n + 1) + a) * 3;
        // na emenda com o anel de fora, o ponto do meio fica na linha reta do vizinho maior: nenhuma fresta
        let y = altura(x, z);
        if (!ultimo && (a === 0 || a === n) && b % 2 === 1) y = (altura(x, z - celula) + altura(x, z + celula)) / 2;
        else if (!ultimo && (b === 0 || b === n) && a % 2 === 1) y = (altura(x - celula, z) + altura(x + celula, z)) / 2;
        pos.set([x, y, z], q);
        const [sx, sz] = [(this.morro(x + celula / 2, z) - this.morro(x - celula / 2, z)) / celula, (this.morro(x, z + celula / 2) - this.morro(x, z - celula / 2)) / celula];
        const l = Math.hypot(sx, 1, sz);
        nor.set([-sx / l, 1 / l, -sz / l], q);
      }
      if (b % 6 === 5) yield;
    }
    // a placa só recebe o anel inteiro
    geo.attributes.position!.needsUpdate = true;
    geo.attributes.normal!.needsUpdate = true;
  }

  private ocupadoEm(x: number, z: number): boolean {
    const [a, b] = [Math.floor((x - this.limites.x0) / QUADRO), Math.floor((z - this.limites.z0) / QUADRO)];
    if (a < 0 || b < 0 || a >= this.largo) return false;
    const k = b * this.largo + a;
    return ((this.ocupado[k >> 3] ?? 0) >> (k & 7)) % 2 === 1;
  }

  /** As árvores de um bloco, sempre as mesmas para a mesma quantidade por lado. */
  private mataDe(i: number, j: number, porLado: number): { copas: Lista; araucarias: Lista } {
    const chave = `${i}_${j}_${porLado}`;
    let m = this.matas.get(chave);
    if (m) return m;
    m = { copas: new Lista(porLado * porLado), araucarias: new Lista(porLado * porLado) };
    const passo = this.lado / porLado;
    const longe = porLado < 6;
    for (let b = 0; b < porLado; b++) for (let a = 0; a < porLado; a++) {
      const s = (c: number) => sorte(i * 64 + a, j * 64 + b, c + porLado * 16);
      const [x, z] = [(i + (a + 0.1 + 0.8 * s(1)) / porLado) * this.lado, (j + (b + 0.1 + 0.8 * s(2)) / porLado) * this.lado];
      if (this.ocupadoEm(x, z)) continue;
      const beira = [[QUADRO, 0], [-QUADRO, 0], [0, QUADRO], [0, -QUADRO]].some(([dx, dz]) => this.ocupadoEm(x + dx!, z + dz!));
      const y = this.morro(x, z) - 0.8;
      const copa = COPAS[Math.floor(s(3) * COPAS.length)]!;
      if (beira) {
        // árvore de quintal, por cima dos telhados
        if (!longe && s(4) < 0.45) m.copas.mais(x, y + 0.8, z, s(5) * 6.28, [3 + s(6) * 2.2, 5 + s(7) * 4.5, 3 + s(8) * 2.2, 0], copa, CASCA);
        else if (s(4) > 0.95) m.araucarias.mais(x, y, z, s(5) * 6.28, [3.8 + s(6), 13 + s(7) * 6, 3.8 + s(6), 0], DE_ARAUCARIA[0], CASCA);
        continue;
      }
      const tipo = cobertura(x, z, this.inclinacao(x, z, 25));
      if (tipo === 'mata') {
        const raio = passo * (0.56 + s(6) * 0.3);
        const alto = 9 + s(7) * 7 + (longe ? 3 : 0);
        m.copas.mais(x, y, z, s(5) * 6.28, [raio, alto, raio * (0.85 + s(8) * 0.3), 0], copa, CASCA);
        // a araucária passa por cima da mata
        if (s(9) < 0.2) m.araucarias.mais(x + passo * 0.3, y, z, s(5) * 6.28, [4.6 + s(10) * 1.8 + (longe ? 2 : 0), 18 + s(11) * 7, 4.6 + s(10) * 1.8 + (longe ? 2 : 0), 0], DE_ARAUCARIA[s(12) < 0.5 ? 0 : 1]!, CASCA);
      } else if (!longe && s(4) < (tipo === 'pasto' ? 0.035 : 0.006)) {
        if (s(9) < 0.55) m.araucarias.mais(x, y, z, s(5) * 6.28, [4.4 + s(10) * 1.6, 15 + s(11) * 7, 4.4 + s(10) * 1.6, 0], DE_ARAUCARIA[1], CASCA);
        else m.copas.mais(x, y + 0.6, z, s(5) * 6.28, [4 + s(6) * 3, 6 + s(7) * 5, 4 + s(8) * 3, 0], copa, CASCA);
      }
    }
    this.matas.set(chave, m);
    return m;
  }

  /** Escolhe as cópias em volta de (x, z), pulando os blocos que a cidade já mostra. Para de tempos em tempos, para caber no quadro. */
  *povoar(x: number, z: number, temVista: (i: number, j: number) => boolean): Generator<void> {
    const { casas, altos, copas, araucarias } = this.copias;
    const L = this.lado;
    const dist = (i: number, j: number) => Math.hypot((i + 0.5) * L - x, (j + 0.5) * L - z);
    casas.n = altos.n = 0;
    for (const q of this.quadras) {
      const d = dist(q.i, q.j);
      if (d > PREDIOS_ATE || temVista(q.i, q.j)) continue;
      if (d < CASAS_ATE) casas.por(this.casas, q.casa0, q.casa1);
      altos.por(this.altos, q.alto0, q.alto1);
    }
    yield;
    copas.n = araucarias.n = 0;
    const [ci, cj] = [Math.floor(x / L), Math.floor(z / L)];
    const R = Math.ceil(MATA.at(-1)![0] / L);
    for (let j = cj - R; j <= cj + R; j++) {
      for (let i = ci - R; i <= ci + R; i++) {
        const nivel = MATA.find(([ate]) => dist(i, j) < ate);
        if (!nivel || temVista(i, j)) continue;
        const prontas = this.matas.size;
        const m = this.mataDe(i, j, nivel[1]);
        copas.por(m.copas);
        araucarias.por(m.araucarias);
        if (this.matas.size > prontas) yield;
      }
      yield;
    }
    // só troca o que está na tela quando a conta acabou
    for (const c of Object.values(this.copias)) c.enviar();
    if (this.matas.size > 6000) this.matas.clear();
  }

  /** Onde a imagem do chão cai no mapa: canto e tamanho, em metros. */
  get area(): Vector4 {
    const { x0, z0, x1, z1 } = this.limites;
    return new Vector4(x0, z0, x1 - x0, z1 - z0);
  }
}

/** Lado do quadrado do mapa de ruas e prédios em horizonte.bin. */
const QUADRO = 20;

interface Anel { geo: BufferGeometry; n: number; celula: number; meia: number }

/** Grade quadrada com o buraco do anel de dentro. */
function criarAnel(celula: number, meia: number, dentro: number): Anel {
  const n = (2 * meia) / celula;
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(new Float32Array((n + 1) ** 2 * 3), 3).setUsage(DynamicDrawUsage));
  geo.setAttribute('normal', new BufferAttribute(new Float32Array((n + 1) ** 2 * 3), 3).setUsage(DynamicDrawUsage));
  const idx: number[] = [];
  const [f0, f1] = [(meia - dentro) / celula, (meia + dentro) / celula];
  for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) {
    if (dentro > 0 && a >= f0 && a < f1 && b >= f0 && b < f1) continue;
    const k = b * (n + 1) + a;
    idx.push(k, k + n + 1, k + 1, k + 1, k + n + 1, k + n + 2);
  }
  geo.setIndex(idx);
  return { geo, n, celula, meia };
}

/* ---- desenho ---- */

const AR = /* glsl */ `
  uniform vec3 sol, luzSol, luzCeu, luzChao, ar;
  uniform float veu;
  vec3 iluminar(vec3 cor, vec3 n) { return cor * (luzSol * max(dot(n, sol), 0.0) + mix(luzChao, luzCeu, n.y * 0.5 + 0.5)); }
  // o ar da serra: azula devagar, e o último morro ainda se separa do céu. O véu é a neblina da abertura, que se desfaz
  vec3 comAr(vec3 c, float d) { return mix(c, ar, 1.0 - exp(-d / 3400.0 - veu * veu * d * d)); }
  float grao(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    vec4 h = fract(sin(vec4(dot(i, vec2(127.1, 311.7)), dot(i + vec2(1, 0), vec2(127.1, 311.7)), dot(i + vec2(0, 1), vec2(127.1, 311.7)), dot(i + 1.0, vec2(127.1, 311.7)))) * 43758.5453);
    return mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y);
  }`;

const FIM = /* glsl */ `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>`;

/** A luz do meio da tarde. As outras horas multiplicam estas. */
const DO_SOL = new Color(1.4, 1.22, 0.98);
const DO_CEU = new Color(0.45, 0.56, 0.74);
const DO_CHAO = new Color(0.2, 0.2, 0.18);
/** A luz é a mesma nos dois materiais: muda uma vez por quadro, aqui. */
const LUZ = {
  sol: { value: DIRECAO_SOL }, luzSol: { value: DO_SOL.clone() }, luzCeu: { value: DO_CEU.clone() }, luzChao: { value: DO_CHAO.clone() },
  ar: { value: COR_NEBLINA.clone() }, veu: { value: 0 }, noite: { value: 0 },
};

function materialDoChao(mapa: Texture | null, area: Vector4): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { ...LUZ, mapa: { value: mapa }, area: { value: area } },
    // as casas nascem deste chão: ele perde o empate
    polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 4,
    vertexShader: /* glsl */ `
      uniform vec4 area;
      varying vec3 vNormal, vPonto;
      varying vec2 vMapa;
      varying float vLonge;
      void main() {
        vNormal = normal;
        vPonto = position;
        vMapa = (position.xz - area.xy) / area.zw;
        vMapa.y = 1.0 - vMapa.y;
        vec4 p = modelViewMatrix * vec4(position, 1.0);
        vLonge = length(p.xyz);
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: /* glsl */ `
      ${AR}
      uniform sampler2D mapa;
      varying vec3 vNormal, vPonto;
      varying vec2 vMapa;
      varying float vLonge;
      void main() {
        vec3 c = texture2D(mapa, vMapa).rgb;
        // tão pouco viva quanto o chão de perto (material-terreno.ts)
        c = mix(vec3(dot(c, vec3(0.3, 0.59, 0.11))), c, 0.78);
        c *= mix(0.72 + 0.56 * (grao(vPonto.xz * 0.11) * 0.6 + grao(vPonto.xz * 0.4) * 0.4), 1.0, smoothstep(600.0, 2200.0, vLonge));
        gl_FragColor = vec4(comAr(iluminar(c, normalize(vNormal)), vLonge), 1.0);
        ${FIM}
      }`,
  });
}

/** Casas e prédios (paredes com janela) ou árvores, conforme a parte de cada ponto. */
function materialDasCopias(): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { ...LUZ, minuto: relogio.minuto },
    vertexShader: /* glsl */ `
      attribute float parte;
      attribute vec4 lugar, medida, cor, corAlta;
      varying vec3 vNormal, vVista, vCor, vLocal;
      varying float vParte, vLonge;
      void main() {
        vec3 p = position * medida.xyz;
        if (parte > 0.5 && parte < 1.5) p.xz += sign(position.xz) * (medida.w > 0.5 ? 0.45 : 0.0);
        if (parte > 1.5 && parte < 2.5) p = vec3(sign(position.x) * 0.5 * max(medida.x - medida.z, 0.0), medida.y + medida.w, 0.0);
        vec3 tinta = parte > 0.5 && parte < 2.5 || parte > 3.5 ? corAlta.rgb : cor.rgb;
        vCor = pow(tinta, vec3(2.2));
        vLocal = p;
        vParte = parte;
        float c = cos(lugar.w), s = sin(lugar.w);
        vNormal = vec3(normal.x * c - normal.z * s, normal.y, normal.x * s + normal.z * c);
        vec4 m = modelViewMatrix * vec4(lugar.xyz + vec3(p.x * c - p.z * s, p.y, p.x * s + p.z * c), 1.0);
        vVista = m.xyz;
        vLonge = length(m.xyz);
        gl_Position = projectionMatrix * m;
      }`,
    fragmentShader: /* glsl */ `
      ${AR}
      ${JANELA_ACESA}
      uniform float noite, minuto;
      varying vec3 vNormal, vVista, vCor, vLocal;
      varying float vParte, vLonge;
      void main() {
        vec3 c = vCor, n, luzes = vec3(0.0);
        if (vParte < 2.5) {
          n = normalize((vec4(cross(dFdx(vVista), dFdy(vVista)), 0.0) * viewMatrix).xyz);
          if (vParte < 0.5) {
            // janelas de três em três metros, que viram um cinza por igual quando ficam menores que um ponto da tela
            vec2 q = vec2(abs(dFdx(vLocal.x)) + abs(dFdy(vLocal.x)) > abs(dFdx(vLocal.z)) + abs(dFdy(vLocal.z)) ? vLocal.x : vLocal.z, vLocal.y - 1.2);
            vec2 w = fwidth(q);
            vec2 f = abs(fract(q / vec2(3.1, 2.95) + vec2(0.5, 0.0)) - vec2(0.5, 0.52));
            float janela = (1.0 - smoothstep(0.24, 0.24 + w.x / 3.1, f.x)) * (1.0 - smoothstep(0.2, 0.2 + w.y / 2.95, f.y));
            float longe = smoothstep(0.5, 1.6, max(w.x, w.y));
            c = mix(c, vec3(0.05, 0.06, 0.075), 0.85 * mix(janela, 0.2, longe));
            if (noite > 0.0) {
              // a mesma conta das janelas de perto: muitas às oito, poucas depois da meia-noite
              vec2 casa = floor(q / vec2(3.1, 2.95) + vec2(0.5, 0.0));
              float numero = fract(sin(dot(casa, vec2(41.3, 289.1)) + dot(floor(vCor * 200.0 + 0.5), vec3(3.11, 5.7, 9.1)) + floor(n.x * 2.0 + 0.5) * 7.1) * 43758.5453);
              float media = 0.52 * clamp((minuto - 1075.0) / 110.0, 0.0, 1.0) * (1.0 - 0.95 * clamp((minuto - 1285.0) / 215.0, 0.0, 1.0));
              luzes = noite * mix(corDaLampada(numero) * janela * janelaAcesa(numero, minuto) * (0.45 + 0.6 * fract(numero * 71.0)), vec3(1.0, 0.72, 0.42) * 0.13 * media, longe);
            }
          }
        } else {
          n = normalize(vNormal);
          c *= 0.62 + 0.76 * mix(grao(vec2(vLocal.x + vLocal.z, vLocal.y * 1.3) * 0.9), 0.5, smoothstep(700.0, 1800.0, vLonge));
          c *= 0.7 + 0.3 * smoothstep(-0.4, 0.6, n.y);
        }
        gl_FragColor = vec4(comAr(iluminar(c, n), vLonge) + luzes, 1.0);
        ${FIM}
      }`,
  });
}

/** Uma imagem já aberta fora do caminho do jogo e de cabeça para baixo, como a placa quer: abri-la na hora de mandar trava um quadro. */
async function abrirImagem(url: string): Promise<Texture> {
  const foto = await (await fetch(url)).blob();
  const t = new Texture(await createImageBitmap(foto, { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }));
  t.flipY = false;
  t.needsUpdate = true;
  return t;
}

export class Paisagem {
  readonly grupo = new Group();
  private chaveChao = '';
  private chaveTrava = '';
  private chaveCopias = '';
  private readonly fila: Generator<void>[] = [];
  /** O horizonte já apareceu. */
  private aberta = false;

  /** Monta aos pedaços e chama `respiro` entre um e outro, para o jogo poder desenhar. */
  static async abrir(base: string, indice: Indice, respiro: () => Promise<void>): Promise<Paisagem> {
    const ler = async (nome: string) => (await fetch(`${base}${nome}`)).arrayBuffer();
    const [relevo, dados, mapa] = await Promise.all([ler('relevo.bin'), ler('horizonte.bin'), abrirImagem(`${base}chao.webp`)]);
    mapa.colorSpace = SRGBColorSpace;
    // para fora do mapa a imagem segue espelhada: ali já é tudo morro azulado
    mapa.wrapS = mapa.wrapT = MirroredRepeatWrapping;
    mapa.minFilter = LinearMipmapLinearFilter;
    mapa.magFilter = LinearFilter;
    mapa.anisotropy = 8;
    await respiro();
    const plano = new PlanoDaPaisagem(new Relevo(indice.relevo, relevo), indice, dados);
    for (const _ of plano.ler()) await respiro();
    return new Paisagem(plano, mapa, indice.lado);
  }

  /** `mapa` é a imagem do chão: quem abre a manda para a placa num quadro só dela. */
  constructor(readonly plano: PlanoDaPaisagem, readonly mapa: Texture | DataTexture, private readonly lado: number) {
    const chao = materialDoChao(mapa, plano.area);
    const copias = materialDasCopias();
    const pendurar = (g: BufferGeometry, m: ShaderMaterial, nome: string) => {
      const malha = new Mesh(g, m);
      malha.name = nome;
      // dá a volta em tudo: não adianta perguntar se está na vista
      malha.frustumCulled = false;
      malha.matrixAutoUpdate = false;
      this.grupo.add(malha);
    };
    // os prédios primeiro: o que eles tapam a placa não pinta duas vezes
    for (const [nome, c] of Object.entries(plano.copias)) pendurar(c.geo, copias, nome);
    plano.aneis.forEach((a, k) => pendurar(a.geo, chao, `relevo${k}`));
    this.grupo.matrixAutoUpdate = false;
  }

  /**
   * Entra na cena e passa a seguir a luz da hora, que é a que `sol` e `cena` tiverem; `base` é a de quando a cena foi
   * montada, e é com ela que as cores daqui combinam. Nos espelhos e na câmera de ré, que enxergam pouco, ela sai e a
   * neblina volta a ser curta. Na tela a neblina abre aos poucos: o horizonte clareia em vez de aparecer de estalo.
   */
  ligar(cena: Scene, sol: DirectionalLight, base: LuzDeBase): void {
    const neblina = cena.fog as FogExp2;
    const fechada = neblina.density;
    const antes = cena.onBeforeRender;
    let desde = 0;
    const porMostrar = [...this.grupo.children];
    for (const malha of porMostrar) malha.visible = false;
    cena.add(this.grupo);
    cena.onBeforeRender = (...quadro) => {
      antes.apply(cena, quadro);
      const espelho = quadro[0].getRenderTarget() !== null;
      // enquanto os prédios de longe não estão todos no lugar, a neblina continua fechada
      const pronta = this.chaveCopias !== '' && (desde > 0 || this.fila.length === 0);
      this.grupo.visible = !espelho && pronta;
      if (espelho || !pronta) return void (neblina.density = espelho ? NEBLINA_NO_ESPELHO : fechada);
      // a placa recebe uma malha por quadro, todas ainda atrás da neblina fechada; só depois ela abre
      const malha = porMostrar.shift();
      if (malha) malha.visible = true;
      else desde ||= performance.now();
      const aberta = desde && Math.min(1, (performance.now() - desde) / ABRE_EM);
      this.aberta = aberta > 0;
      neblina.density = fechada * (NEBLINA_DOS_BLOCOS / fechada) ** aberta;
      LUZ.veu.value = fechada * (1 - aberta) ** 2;
      const ceu = cena.environmentIntensity / base.ambiente;
      LUZ.luzSol.value.copy(DO_SOL).multiply(sol.color).multiplyScalar(sol.intensity / base.sol);
      LUZ.luzSol.value.setRGB(LUZ.luzSol.value.r / base.cor.r, LUZ.luzSol.value.g / base.cor.g, LUZ.luzSol.value.b / base.cor.b);
      LUZ.luzCeu.value.copy(DO_CEU).multiplyScalar(ceu);
      LUZ.luzChao.value.copy(DO_CHAO).multiplyScalar(ceu);
      LUZ.ar.value.copy(neblina.color);
      LUZ.noite.value = Math.min(1, Math.max(0, (0.72 - ceu) / 0.3));
    };
  }

  /** Chamado a cada quadro. `temVista` diz quais blocos a cidade já desenha: ali as cópias saem. */
  seguir(x: number, z: number, temVista: (i: number, j: number) => boolean = () => false, folga = this.aberta ? FOLGA.sempre : FOLGA.abrindo): void {
    const L = this.lado;
    const [ci, cj] = [Math.floor(x / L), Math.floor(z / L)];
    const [cx, cz] = [Math.round(x / TRAVA) * TRAVA, Math.round(z / TRAVA) * TRAVA];
    const plano = this.plano;
    function* erguer(aneis: readonly number[]): Generator<void> {
      for (const k of aneis) {
        yield* plano.erguer(k, cx, cz, ci, cj);
        yield;
      }
    }
    const [trava, chao] = [`${cx} ${cz}`, `${ci} ${cj}`];
    if (trava !== this.chaveTrava) this.fila.push(erguer([0, 1, 2, 3]));
    else if (chao !== this.chaveChao) this.fila.push(erguer([0]));
    [this.chaveTrava, this.chaveChao] = [trava, chao];
    let vistos = chao;
    for (let j = cj - DE_PERTO - 1; j <= cj + DE_PERTO + 1; j++) for (let i = ci - DE_PERTO - 1; i <= ci + DE_PERTO + 1; i++) vistos += temVista(i, j) ? '1' : '0';
    // uma conta por vez: se a cidade mudou no meio, a próxima começa quando esta acabar
    if (vistos !== this.chaveCopias && this.fila.length === 0) {
      this.chaveCopias = vistos;
      this.fila.push(plano.povoar((ci + 0.5) * L, (cj + 0.5) * L, temVista));
    }
    const comeco = performance.now();
    while (this.fila.length > 0 && performance.now() - comeco < folga) if (this.fila[0]!.next().done) this.fila.shift();
  }
}
