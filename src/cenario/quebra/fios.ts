import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Mesh, type Material, Vector3 } from 'three';
import type { V3 } from '../../fisica/matematica';
import { type Vao, pontoDoFio } from '../rua/fiacao';

const PONTOS = 13;
const LADOS = 4;
/** Pontos desenhados: a corda da conta, com as curvas alisadas. */
const TRECHOS = 3;
const DESENHO = (PONTOS - 1) * TRECHOS + 1;
const PASSO = 1 / 120;
const G = 9.81;
/** Quanto o fio estica antes de arrebentar. */
const ESTICA = 1.05;

interface Corda {
  raio: number;
  agora: Float32Array;
  antes: Float32Array;
  /** Comprimento de cada pedaço em repouso. */
  pedaco: Float32Array;
  comprimento: number;
  /** De cada ponto até as duas presilhas, em linha reta, com o fio parado: mais longe que isso ele não vai. */
  alcance: [Float32Array, Float32Array];
  presa: [boolean, boolean];
}

/** Onde está agora uma presilha que nasceu em `p`, no poste desse lado do vão. */
export type Presilha = (lado: 0 | 1, p: V3) => V3;

/** Os fios de um vão balançando: cordas de verdade, presas nos postes, que arrebentam se um deles cai. */
export class FiosSoltos {
  readonly malha: Mesh;
  /** Pararam de balançar. */
  quietos = false;
  private readonly cordas: Corda[];
  private readonly pos: BufferAttribute;
  private readonly normal: BufferAttribute;
  private resto = 0;
  private calma = 0;
  private readonly vel = new Float32Array(PONTOS * 3);
  private readonly liso = new Float32Array(DESENHO * 3);

  constructor(readonly vao: Vao, material: Material, private readonly chao: (x: number, z: number) => number) {
    this.cordas = vao.fios.map((f) => {
      const agora = new Float32Array(Array.from({ length: PONTOS }, (_, j) => pontoDoFio(f, j / (PONTOS - 1))).flat());
      const pedaco = Float32Array.from({ length: PONTOS - 1 }, (_, k) => Math.hypot(...[0, 1, 2].map((e) => agora[k * 3 + 3 + e]! - agora[k * 3 + e]!)));
      const alcance = ([f.de, f.ate] as const).map((p) => Float32Array.from({ length: PONTOS }, (_, i) => Math.hypot(agora[i * 3]! - p[0], agora[i * 3 + 1]! - p[1], agora[i * 3 + 2]! - p[2]))) as [Float32Array, Float32Array];
      return { raio: f.raio, agora, antes: agora.slice(), pedaco, comprimento: pedaco.reduce((s, l) => s + l), alcance, presa: [true, true] };
    });
    const n = vao.fios.length * DESENHO * LADOS;
    this.pos = new BufferAttribute(new Float32Array(n * 3), 3).setUsage(DynamicDrawUsage);
    this.normal = new BufferAttribute(new Float32Array(n * 3), 3).setUsage(DynamicDrawUsage);
    const g = new BufferGeometry();
    g.setAttribute('position', this.pos);
    g.setAttribute('normal', this.normal);
    g.setAttribute('uv', new BufferAttribute(new Float32Array(n * 2), 2));
    const indice: number[] = [];
    vao.fios.forEach((_, c) => {
      for (let i = 0; i + 1 < DESENHO; i++) {
        for (let k = 0; k < LADOS; k++) {
          const a = (c * DESENHO + i) * LADOS;
          const [p, q] = [a + k, a + ((k + 1) % LADOS)];
          indice.push(p, q, p + LADOS, q, q + LADOS, p + LADOS);
        }
      }
    });
    g.setIndex(indice);
    this.malha = new Mesh(g, material);
    this.malha.frustumCulled = false;
    this.malha.castShadow = this.malha.receiveShadow = true;
    this.desenhar();
  }

  /** Avança `dt` com as presilhas onde os postes estão. Devolve onde algum fio arrebentou neste quadro. */
  avancar(dt: number, presilha: Presilha): V3[] {
    const estouros: V3[] = [];
    this.resto = Math.min(this.resto + dt, 0.1);
    let mexeu = 0;
    for (; this.resto >= PASSO; this.resto -= PASSO) mexeu = Math.max(mexeu, this.passo(presilha, estouros));
    this.calma = mexeu > 0.0004 ? 0 : this.calma + dt;
    this.quietos = this.calma > 0.8;
    this.desenhar();
    return estouros;
  }

  acordar(): void {
    this.calma = 0;
    this.quietos = false;
  }

  /** Solta deste lado do vão todos os fios que ainda estão presos ali. */
  arrebentar(lado: 0 | 1): V3[] {
    this.acordar();
    const saida: V3[] = [];
    for (const c of this.cordas) {
      if (!c.presa[lado]) continue;
      c.presa[lado] = false;
      const i = lado === 0 ? 0 : (PONTOS - 1) * 3;
      saida.push([c.agora[i]!, c.agora[i + 1]!, c.agora[i + 2]!]);
    }
    return saida;
  }

  private passo(presilha: Presilha, estouros: V3[]): number {
    let maior = 0;
    this.cordas.forEach((c, n) => {
      const { agora: p, antes: a, pedaco } = c;
      const fio = this.vao.fios[n]!;
      for (let i = 0; i < p.length; i++) this.vel[i] = p[i]! - a[i]!;
      for (let i = 0; i < p.length; i++) {
        // cabo é duro: vizinhos andam quase juntos, e a onda miúda some antes da grande
        const v = (this.vel[i]! * 0.7 + (this.vel[Math.max(i % 3, i - 3)]! + this.vel[Math.min(p.length - 3 + (i % 3), i + 3)]!) * 0.15) * 0.994;
        a[i] = p[i]!;
        p[i]! += v - (i % 3 === 1 ? G * PASSO * PASSO : 0);
        maior = Math.max(maior, Math.abs(v));
      }
      const pontas: [V3 | null, V3 | null] = [c.presa[0] ? presilha(0, fio.de) : null, c.presa[1] ? presilha(1, fio.ate) : null];
      if (pontas[0] && pontas[1]) {
        const vao = Math.hypot(pontas[0][0] - pontas[1][0], pontas[0][1] - pontas[1][1], pontas[0][2] - pontas[1][2]);
        if (vao > c.comprimento * ESTICA) {
          // arrebenta na presilha que mais andou
          const andou = ([0, 1] as const).map((l) => Math.hypot(...([0, 1, 2] as const).map((e) => pontas[l]![e] - (l === 0 ? fio.de : fio.ate)[e])));
          const l = andou[0]! > andou[1]! ? 0 : 1;
          estouros.push(pontas[l]!);
          pontas[l] = null;
          c.presa[l] = false;
        }
      }
      for (let volta = 0; volta < 14; volta++) {
        for (let i = 0; i < PONTOS - 1; i++) {
          const [k, m] = [i * 3, i * 3 + 3];
          const [dx, dy, dz] = [p[m]! - p[k]!, p[m + 1]! - p[k + 1]!, p[m + 2]! - p[k + 2]!];
          const d = Math.hypot(dx, dy, dz) || 1;
          // fio não empurra: só puxa quando estica
          const f = Math.max(0, d - pedaco[i]!) / d / 2;
          p[k]! += dx * f;
          p[k + 1]! += dy * f;
          p[k + 2]! += dz * f;
          p[m]! -= dx * f;
          p[m + 1]! -= dy * f;
          p[m + 2]! -= dz * f;
        }
        if (pontas[0]) p.set(pontas[0], 0);
        if (pontas[1]) p.set(pontas[1], (PONTOS - 1) * 3);
      }
      // de pedaço em pedaço o esticão demora a chegar às pontas, e o fio cederia como elástico
      for (const l of [0, 1, 0, 1, 0, 1, 0, 1] as const) {
        const ponta = pontas[l];
        if (!ponta) continue;
        for (let i = 1; i < PONTOS - 1; i++) {
          const k = i * 3;
          const alcance = c.alcance[l][i]!;
          const [dx, dy, dz] = [p[k]! - ponta[0], p[k + 1]! - ponta[1], p[k + 2]! - ponta[2]];
          const f = alcance / Math.max(alcance, Math.hypot(dx, dy, dz));
          p[k] = ponta[0] + dx * f;
          p[k + 1] = ponta[1] + dy * f;
          p[k + 2] = ponta[2] + dz * f;
        }
      }
      if (c.presa[0] && c.presa[1]) return;
      for (let i = 0; i < p.length; i += 3) {
        const piso = this.chao(p[i]!, p[i + 2]!) + c.raio + 0.004;
        if (p[i + 1]! >= piso) continue;
        p[i + 1] = a[i + 1] = piso;
        // no chão ele arrasta, não desliza
        a[i] = p[i]! - (p[i]! - a[i]!) * 0.4;
        a[i + 2] = p[i + 2]! - (p[i + 2]! - a[i + 2]!) * 0.4;
      }
    });
    return maior;
  }

  /** Curva que passa por todos os pontos da corda, sem quina. */
  private alisar(p: Float32Array): Float32Array {
    const u = PONTOS - 1;
    for (let j = 0; j < DESENHO; j++) {
      const i = Math.min(u - 1, Math.floor(j / TRECHOS));
      const t = j / TRECHOS - i;
      for (let e = 0; e < 3; e++) {
        const [b, c] = [p[i * 3 + e]!, p[i * 3 + 3 + e]!];
        const a = i > 0 ? p[i * 3 - 3 + e]! : 2 * b - c;
        const d = i + 2 <= u ? p[i * 3 + 6 + e]! : 2 * c - b;
        this.liso[j * 3 + e] = b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
      }
    }
    return this.liso;
  }

  private desenhar(): void {
    const [t, l, c] = [new Vector3(), new Vector3(), new Vector3()];
    let v = 0;
    for (const { agora, raio } of this.cordas) {
      const p = this.alisar(agora);
      for (let i = 0; i < DESENHO; i++) {
        const [de, ate] = [Math.max(0, i - 1) * 3, Math.min(DESENHO - 1, i + 1) * 3];
        t.set(p[ate]! - p[de]!, p[ate + 1]! - p[de + 1]!, p[ate + 2]! - p[de + 2]!).normalize();
        // fio pendurado reto para baixo não tem lado: usa outro eixo
        l.set(0, 1, 0);
        if (Math.abs(t.y) > 0.95) l.set(1, 0, 0);
        l.cross(t).normalize();
        c.crossVectors(t, l);
        // alisada, a curva passa um pouco por baixo dos pontos que já deitaram no chão
        const alto = Math.max(p[i * 3 + 1]!, this.chao(p[i * 3]!, p[i * 3 + 2]!) + raio);
        for (let k = 0; k < LADOS; k++, v++) {
          const a = (k / LADOS) * Math.PI * 2;
          const [nx, ny, nz] = [l.x * Math.cos(a) + c.x * Math.sin(a), l.y * Math.cos(a) + c.y * Math.sin(a), l.z * Math.cos(a) + c.z * Math.sin(a)];
          this.normal.setXYZ(v, nx, ny, nz);
          this.pos.setXYZ(v, p[i * 3]! + nx * raio, alto + ny * raio, p[i * 3 + 2]! + nz * raio);
        }
      }
    }
    this.pos.needsUpdate = this.normal.needsUpdate = true;
  }

  destruir(): void {
    this.malha.removeFromParent();
    this.malha.geometry.dispose();
  }
}
