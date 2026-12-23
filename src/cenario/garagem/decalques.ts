import { BufferAttribute, BufferGeometry, Color } from 'three';
import type { P3 } from '../malha';
import type { Montador } from '../montador';
import { claridade } from './claridade';
import { PROPORCAO_GLIFO, type Recorte, type Sinal, materialDosSinais, naImagem, proporcao, recorteDaLetra } from './sinais';

type P2 = readonly [x: number, z: number];
type Quatro = readonly [P3, P3, P3, P3];

export interface ComoColar {
  tinta?: string;
  alfa?: number;
  recorte?: Recorte;
  /** Troca a esquerda pela direita. */
  espelhar?: boolean;
  /** Luz que chega ali, quando não é a do lugar. */
  luz?: number;
}

/** Folga entre o decalque e o que está atrás dele, em metros. */
const [NO_PISO, NA_PAREDE] = [0.005, 0.009];
const soma = (a: P3, b: P3, k: number): P3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
/** A direita de quem lê o que está numa face que olha para (nx, nz). */
export const direitaDe = ([nx, nz]: P2): P3 => [nz, 0, -nx];
const CIMA: P3 = [0, 1, 0];

/** Junta letras, setas, manchas e sombras numa peça só, na ordem em que foram coladas. */
export class Decalques {
  private readonly pos: number[] = [];
  private readonly nor: number[] = [];
  private readonly uv: number[] = [];
  private readonly cor: number[] = [];
  private readonly luz: number[] = [];

  /** Cantos de quem lê: embaixo à esquerda, embaixo à direita, em cima à direita, em cima à esquerda. `alfas` apaga por canto. */
  colar(s: Sinal, cantos: Quatro, o: ComoColar = {}, alfas?: readonly [number, number, number, number]): void {
    const [a, b, , d] = cantos;
    const [p, q] = [soma(b, a, -1), soma(d, a, -1)];
    const n: P3 = [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
    const t = Math.hypot(...n) || 1;
    let [u0, u1, v0, v1] = naImagem(s, o.recorte);
    if (o.espelhar) [u0, u1] = [u1, u0];
    const uvs = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]] as const;
    const tinta = new Color(o.tinta ?? '#ffffff');
    const luzes = cantos.map((c) => o.luz ?? claridade(c[0] + (n[0] / t) * 0.3, c[1], c[2] + (n[2] / t) * 0.3));
    for (const i of [0, 1, 2, 0, 2, 3] as const) {
      this.pos.push(...cantos[i]);
      this.nor.push(n[0] / t, n[1] / t, n[2] / t);
      this.uv.push(...uvs[i]);
      this.cor.push(tinta.r, tinta.g, tinta.b, (o.alfa ?? 1) * (alfas?.[i] ?? 1));
      this.luz.push(luzes[i]!);
    }
  }

  /** Num plano qualquer, pelo meio e pelas direções da direita e de cima de quem lê. */
  noPlano(s: Sinal, meio: P3, direita: P3, cima: P3, largura: number, altura: number, o?: ComoColar): void {
    const canto = (i: number, j: number) => soma(soma(meio, direita, (i * largura) / 2), cima, (j * altura) / 2);
    this.colar(s, [canto(-1, -1), canto(1, -1), canto(1, 1), canto(-1, 1)], o);
  }

  /** Deitado no piso, em pé para quem anda no `rumo`. */
  noChao(s: Sinal, x: number, z: number, rumo: number, largura: number, comprimento: number, y = 0, o?: ComoColar): void {
    const [sn, cs] = [Math.sin(rumo), Math.cos(rumo)];
    this.noPlano(s, [x, y + NO_PISO, z], [-cs, 0, sn], [sn, 0, cs], largura, comprimento, o);
  }

  /** Numa face que olha para `n`. Sem altura, a proporção do desenho manda. */
  naParede(s: Sinal, x: number, y: number, z: number, n: P2, largura: number, altura = largura / proporcao(s), o?: ComoColar): void {
    this.noPlano(s, [x + n[0] * NA_PAREDE, y, z + n[1] * NA_PAREDE], direitaDe(n), CIMA, largura, altura, o);
  }

  /** Escreve com o molde de estêncil. `altura` é a da letra. */
  escrever(t: string, meio: P3, direita: P3, cima: P3, altura: number, o: ComoColar = {}, largura = altura * PROPORCAO_GLIFO): void {
    const passo = (c: string) => (c === ' ' ? 0.45 : 1) * largura;
    let x = -[...t].reduce((s, c) => s + passo(c), 0) / 2;
    for (const c of t) {
      const l = passo(c);
      if (c !== ' ') this.noPlano('glifos', soma(meio, direita, x + l / 2), direita, cima, largura, altura, { ...o, recorte: recorteDaLetra(c) });
      x += l;
    }
  }

  escreverNoChao(t: string, x: number, z: number, rumo: number, altura: number, largura: number, y = 0, o?: ComoColar): void {
    const [sn, cs] = [Math.sin(rumo), Math.cos(rumo)];
    this.escrever(t, [x, y + NO_PISO, z], [-cs, 0, sn], [sn, 0, cs], altura, o, largura);
  }

  escreverNaParede(t: string, x: number, y: number, z: number, n: P2, altura: number, o?: ComoColar): void {
    this.escrever(t, [x + n[0] * NA_PAREDE, y, z + n[1] * NA_PAREDE], direitaDe(n), CIMA, altura, o);
  }

  /** Tira reta no piso, de um ponto a outro. */
  risco(s: Sinal, [ax, az]: P2, [bx, bz]: P2, largura: number, y = 0, o?: ComoColar): void {
    this.noChao(s, (ax + bx) / 2, (az + bz) / 2, Math.atan2(bx - ax, bz - az), largura, Math.hypot(bx - ax, bz - az), y, o);
  }

  /** Tira que segue um caminho pelo piso. `forca` diz quanto aparece em cada parte dele, de 0 a 1. */
  fita(s: Sinal, pontos: readonly P2[], largura: number, y: number, o: ComoColar, forca: (t: number) => number): void {
    const lado = (i: number, s2: number): P3 => {
      const [a, b] = [pontos[Math.max(0, i - 1)]!, pontos[Math.min(pontos.length - 1, i + 1)]!];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const p = pontos[i]!;
      // a direita de quem segue o caminho
      return [p[0] - ((b[1] - a[1]) / l) * s2 * (largura / 2), y + NO_PISO, p[1] + ((b[0] - a[0]) / l) * s2 * (largura / 2)];
    };
    for (let i = 0; i + 1 < pontos.length; i++) {
      const [f0, f1] = [forca(i / (pontos.length - 1)), forca((i + 1) / (pontos.length - 1))];
      // vai e volta na imagem, para o desenho não pular na emenda
      const v: Recorte = i % 2 ? [0, 1, 1, 0] : [0, 1, 0, 1];
      this.colar(s, [lado(i, -1), lado(i, 1), lado(i + 1, 1), lado(i + 1, -1)], { ...o, recorte: v }, [f0, f0, f1, f1]);
    }
  }

  /** Penumbra no piso ao pé de uma parede. Quem olha para ela tem `a` à esquerda. */
  aoPeDe([ax, az]: P2, [bx, bz]: P2, y: number, fora: number, alfa: number): void {
    const l = Math.hypot(bx - ax, bz - az);
    const [nx, nz] = [(-(bz - az) / l) * fora, ((bx - ax) / l) * fora];
    const h = y + NO_PISO;
    this.colar('sombra', [[ax, h, az], [ax + nx, h, az + nz], [bx + nx, h, bz + nz], [bx, h, bz]], { alfa });
  }

  montar(b: Montador): void {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.pos), 3));
    g.setAttribute('normal', new BufferAttribute(new Float32Array(this.nor), 3));
    g.setAttribute('uv', new BufferAttribute(new Float32Array(this.uv), 2));
    g.setAttribute('color', new BufferAttribute(new Float32Array(this.cor), 4));
    g.setAttribute('luz', new BufferAttribute(new Float32Array(this.luz), 1));
    // antes dos vidros e da sombra dos carros
    b.por(materialDosSinais(), g, 0, 0, 0, { solido: false, sombra: false, ordem: -1 });
  }
}
