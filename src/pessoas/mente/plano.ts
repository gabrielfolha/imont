import type { FichaCarro } from '../../carros';
import { pontas } from '../../fisica/forma';
import { type V3, girar, rumoDe } from '../../fisica/matematica';
import type { Objeto } from '../../mapa/objetos';

/** Coisa vista de cima: círculo ou caixa girada. `hx` é a meia largura (lado) e `hz` a meia profundidade (frente). */
export type Forma2 = (
  | { tipo: 'circulo'; x: number; z: number; r: number }
  | { tipo: 'caixa'; x: number; z: number; rumo: number; hx: number; hz: number }
) & {
  /** De que altura a que altura ela vai, no mundo, onde há um andar em cima do outro. Sem isto, vale para todos. */
  alturas?: readonly [de: number, ate: number];
};

/** Quem está de pé neste chão esbarra nela? O que passa por cima da cabeça e o que ficou no andar de baixo, não. */
export const naAltura = ({ alturas: a }: Forma2, chao: number): boolean => !a || (a[0] < chao + 1.75 && a[1] > chao - 0.2);

export interface Perto {
  /** Distância até a beira; negativa por dentro. */
  d: number;
  /** Para onde sair dela, no mapa. */
  nx: number;
  nz: number;
}

export function distancia(f: Forma2, x: number, z: number): Perto {
  const [dx, dz] = [x - f.x, z - f.z];
  if (f.tipo === 'circulo') {
    const t = Math.hypot(dx, dz) || 1e-6;
    return { d: t - f.r, nx: dx / t, nz: dz / t };
  }
  const [s, c] = [Math.sin(f.rumo), Math.cos(f.rumo)];
  // lado e frente da caixa
  const [l, q] = [dx * c - dz * s, dx * s + dz * c];
  const [fl, fq] = [Math.abs(l) - f.hx, Math.abs(q) - f.hz];
  const [sl, sq] = [l < 0 ? -1 : 1, q < 0 ? -1 : 1];
  let [d, nl, nq] = [0, 0, 0];
  if (fl > 0 && fq > 0) {
    d = Math.hypot(fl, fq);
    [nl, nq] = [(sl * fl) / d, (sq * fq) / d];
  } else if (fl > fq) [d, nl] = [fl, sl];
  else [d, nq] = [fq, sq];
  return { d, nx: nl * c + nq * s, nz: -nl * s + nq * c };
}

/** Um carro visto de cima, com os retrovisores. `x, z` é o meio do entre-eixos. */
export function formaDoCarro(f: FichaCarro, x: number, z: number, rumo: number): Forma2 & { tipo: 'caixa' } {
  const { frente, traseira } = pontas(f);
  const meio = (frente + traseira) / 2;
  return { tipo: 'caixa', x: x + Math.sin(rumo) * meio, z: z + Math.cos(rumo) * meio, rumo, hx: f.largura / 2 + 0.06, hz: (frente - traseira) / 2 };
}

/** Duas caixas no mesmo lugar são o mesmo carro: dois de verdade não cabem um dentro do outro. */
export const mesmoCarro = (a: Forma2, b: Forma2): boolean => a.tipo === 'caixa' && b.tipo === 'caixa' && a.hz > 1 && b.hz > 1 && Math.hypot(a.x - b.x, a.z - b.z) < 0.6;

/** O mesmo, com as alturas: para os lugares de dois andares. */
export function noAndar(o: Objeto): Forma2 {
  const y = o.pos[1];
  if (o.forma.tipo === 'carro') return { ...vistoDeCima(o), alturas: [y, y + o.forma.ficha.altura] };
  const meia: V3 = o.forma.tipo === 'caixa' ? o.forma.meia : [o.forma.raio, o.forma.altura / 2, o.forma.raio];
  const h = ([[meia[0], 0, 0], [0, meia[1], 0], [0, 0, meia[2]]] as const).reduce((s, v) => s + Math.abs(girar(o.rot, [...v])[1]), 0);
  return { ...vistoDeCima(o), alturas: [y - h, y + h] };
}

export function vistoDeCima(o: Objeto): Forma2 {
  const [x, , z] = o.pos;
  if (o.forma.tipo === 'cilindro') return { tipo: 'circulo', x, z, r: o.forma.raio };
  const rumo = rumoDe(o.rot);
  if (o.forma.tipo === 'caixa') return { tipo: 'caixa', x, z, rumo, hx: o.forma.meia[0], hz: o.forma.meia[2] };
  return formaDoCarro(o.forma.ficha, x, z, rumo);
}

const CELA = 4;
const chave = (i: number, j: number) => i * 8192 + j;

/** Tudo o que está parado no caminho, guardado por quadrado do mapa para achar depressa o que está perto. */
export class Estorvos {
  private readonly celas = new Map<number, Forma2[]>();

  constructor(formas: readonly Forma2[]) {
    for (const f of formas) this.por(f);
  }

  private por(f: Forma2): void {
    const alcance = f.tipo === 'circulo' ? [f.r, f.r] : [Math.abs(Math.cos(f.rumo)) * f.hx + Math.abs(Math.sin(f.rumo)) * f.hz, Math.abs(Math.sin(f.rumo)) * f.hx + Math.abs(Math.cos(f.rumo)) * f.hz];
    for (let i = Math.floor((f.x - alcance[0]!) / CELA); i <= Math.floor((f.x + alcance[0]!) / CELA); i++) {
      for (let j = Math.floor((f.z - alcance[1]!) / CELA); j <= Math.floor((f.z + alcance[1]!) / CELA); j++) {
        const l = this.celas.get(chave(i, j));
        if (l) l.push(f);
        else this.celas.set(chave(i, j), [f]);
      }
    }
  }

  /** O que pode estar a até `raio` metros do ponto. */
  perto(x: number, z: number, raio: number, saida: Forma2[] = []): Forma2[] {
    saida.length = 0;
    for (let i = Math.floor((x - raio) / CELA); i <= Math.floor((x + raio) / CELA); i++) {
      for (let j = Math.floor((z - raio) / CELA); j <= Math.floor((z + raio) / CELA); j++) {
        for (const f of this.celas.get(chave(i, j)) ?? []) if (!saida.includes(f)) saida.push(f);
      }
    }
    return saida;
  }
}
