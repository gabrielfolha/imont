import type { FichaCarro } from '../carros';
import { geometriaDirecao } from '../fisica/direcao';
import { contorno, pontas } from '../fisica/forma';
import { rumoDe } from '../fisica/matematica';
import type { FotoCarro } from '../fisica/carro';
import type { Objeto } from '../mapa/objetos';
import type { Ponto } from './via';

export type Lado = 'frente' | 'tras' | 'esquerda' | 'direita';
export const LADOS: readonly Lado[] = ['frente', 'tras', 'esquerda', 'direita'];

/** O vão mais apertado de um lado do carro. Pontos nas medidas do carro: X para a esquerda, Z para a frente. */
export interface Vao {
  distancia: number;
  carro: Ponto;
  objeto: Ponto;
}

export interface Arredores {
  vaos: Record<Lado, Vao | null>;
  /** Do pneu mais perto até o degrau da guia, de cada lado. */
  guia: { esquerda: number | null; direita: number | null };
  /** Obstáculos por perto, nas medidas do carro. */
  objetos: { pontos: Ponto[]; objeto: Objeto }[];
}

/** Onde o carro vai estar depois de andar `metros` (negativo é ré) com o volante como está. */
export interface Pose {
  x: number;
  z: number;
  giro: number;
}

const ALCANCE = 3.2;
const ALCANCE_GUIA = 0.9;

/** Leva pontos do espaço do carro para o mapa. */
export const noMapa = (pontos: readonly Ponto[], x: number, z: number, rumo: number): Ponto[] => {
  const [s, c] = [Math.sin(rumo), Math.cos(rumo)];
  return pontos.map(([a, b]) => [x + a * c + b * s, z - a * s + b * c]);
};

const noCarro = (pontos: readonly Ponto[], x: number, z: number, rumo: number): Ponto[] => {
  const [s, c] = [Math.sin(rumo), Math.cos(rumo)];
  return pontos.map(([a, b]) => [(a - x) * c - (b - z) * s, (a - x) * s + (b - z) * c]);
};

/** Contorno do obstáculo no chão do mapa. Todos são convexos. */
export function contornoDe(o: Objeto): Ponto[] {
  const { forma } = o;
  let p: Ponto[];
  if (forma.tipo === 'carro') p = contorno(forma.ficha);
  else if (forma.tipo === 'caixa') {
    const [mx, , mz] = forma.meia;
    p = [[-mx, -mz], [mx, -mz], [mx, mz], [-mx, mz]];
  } else p = Array.from({ length: 10 }, (_, i) => [Math.cos((i * Math.PI) / 5) * forma.raio, Math.sin((i * Math.PI) / 5) * forma.raio]);
  return noMapa(p, o.pos[0], o.pos[2], rumoDe(o.rot));
}

/** De que altura até que altura o obstáculo vai. */
function alturasDe({ forma, pos: [, y] }: Objeto): { base: number; topo: number } {
  if (forma.tipo === 'carro') return { base: y, topo: y + forma.ficha.altura };
  const meia = forma.tipo === 'caixa' ? forma.meia[1] : forma.altura / 2;
  return { base: y - meia, topo: y + meia };
}

/** Um carro deste tamanho, com os pneus na altura `y`, bate nisto? Laje e galho passam por cima, e outro andar não conta. */
export function naAltura(o: Objeto, y: number, { vaoLivre, altura }: FichaCarro): boolean {
  const { base, topo } = alturasDe(o);
  return topo > y + vaoLivre && base < y + altura;
}

interface Visto {
  objeto: Objeto;
  /** Onde ele estava quando foi medido: carro empurrado troca de lugar. */
  pos: Objeto['pos'];
  pontos: Ponto[];
  meio: Ponto;
  raio: number;
  base: number;
  topo: number;
}

function ver(objeto: Objeto): Visto {
  const pontos = contornoDe(objeto);
  const meio: Ponto = [objeto.pos[0], objeto.pos[2]];
  return { objeto, pos: objeto.pos, pontos, meio, raio: Math.max(...pontos.map(([x, z]) => Math.hypot(x - meio[0], z - meio[1]))), ...alturasDe(objeto) };
}

/** Ponto do segmento ab mais perto de p. */
function noSegmento(p: Ponto, a: Ponto, b: Ponto): Ponto {
  const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
  const t = Math.min(1, Math.max(0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz || 1)));
  return [a[0] + dx * t, a[1] + dz * t];
}

/** O ponto está dentro do polígono convexo? */
export function dentroDe(p: Ponto, poligono: readonly Ponto[]): boolean {
  let sinal = 0;
  for (let i = 0; i < poligono.length; i++) {
    const [a, b] = [poligono[i]!, poligono[(i + 1) % poligono.length]!];
    const v = Math.sign((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]));
    if (v === 0) continue;
    if (sinal !== 0 && v !== sinal) return false;
    sinal = v;
  }
  return true;
}

/** Mede o espaço em volta do carro e prevê para onde ele vai. Só geometria: não olha para a física nem para a tela. */
export class Sonda {
  private tudo!: Visto[];
  private readonly carro: Ponto[];
  private readonly frente: number;
  private readonly traseira: number;
  private readonly estercoMaximo: number;

  /** `chao` dá a altura do piso em cada ponto do mapa: é por ela que a sonda acha a guia. */
  constructor(objetos: readonly Objeto[], private readonly ficha: FichaCarro, private readonly chao: (x: number, z: number) => number) {
    this.trocarObjetos(objetos);
    this.carro = contorno(ficha);
    ({ frente: this.frente, traseira: this.traseira } = pontas(ficha));
    this.estercoMaximo = geometriaDirecao(ficha).estercoMaximo;
  }

  /** Chegou ou foi embora alguma coisa. */
  trocarObjetos(objetos: readonly Objeto[]): void {
    this.tudo = objetos.map(ver);
  }

  medir(foto: FotoCarro): Arredores {
    const [x, y, z] = foto.pos;
    const rumo = rumoDe(foto.rot);
    const limite = this.frente + ALCANCE;
    this.tudo.forEach((o, i) => o.pos !== o.objeto.pos && (this.tudo[i] = ver(o.objeto)));
    // só o que está no mesmo andar e na altura do carro
    const [baixo, alto] = [y + this.ficha.vaoLivre, y + this.ficha.altura];
    const objetos = this.tudo.filter((o) => o.topo > baixo && o.base < alto && Math.hypot(o.meio[0] - x, o.meio[1] - z) < limite + o.raio).map(({ objeto, pontos }) => ({ objeto, pontos: noCarro(pontos, x, z, rumo) }));
    const vaos: Arredores['vaos'] = { frente: null, tras: null, esquerda: null, direita: null };
    for (const o of objetos) this.comparar(o.pontos, vaos);
    return { vaos, objetos, guia: { esquerda: this.ateGuia(1, x, z, rumo), direita: this.ateGuia(-1, x, z, rumo) } };
  }

  /** De que lado do carro está um ponto do obstáculo. */
  private lado([x, z]: Ponto): Lado {
    if (z > this.frente - 0.05) return 'frente';
    if (z < this.traseira + 0.05) return 'tras';
    return x > 0 ? 'esquerda' : 'direita';
  }

  private comparar(o: Ponto[], vaos: Arredores['vaos']): void {
    const { carro } = this;
    const anotar = (c: Ponto, p: Ponto) => {
      const distancia = Math.hypot(c[0] - p[0], c[1] - p[1]);
      const l = this.lado(p);
      if (distancia < ALCANCE && distancia < (vaos[l]?.distancia ?? Infinity)) vaos[l] = { distancia, carro: c, objeto: p };
    };
    for (let i = 0; i < carro.length; i++) {
      for (let k = 0; k < o.length; k++) {
        anotar(carro[i]!, noSegmento(carro[i]!, o[k]!, o[(k + 1) % o.length]!));
        anotar(noSegmento(o[k]!, carro[i]!, carro[(i + 1) % carro.length]!), o[k]!);
      }
    }
  }

  /** Procura o degrau da guia para fora dos dois pneus de um lado (1: esquerda). */
  private ateGuia(lado: 1 | -1, x: number, z: number, rumo: number): number | null {
    const { ficha: f, chao } = this;
    const [s, c] = [Math.sin(rumo) * lado, Math.cos(rumo) * lado];
    let menor: number | null = null;
    for (const [bitola, e] of [[f.bitolaDianteira, f.entreEixos / 2], [f.bitolaTraseira, -f.entreEixos / 2]] as const) {
      const [[px, pz]] = noMapa([[(lado * (bitola + f.larguraPneu)) / 2, e]], x, z, rumo) as [Ponto];
      let antes = chao(px, pz);
      for (let d = 0.02; d < (menor ?? ALCANCE_GUIA); d += 0.02) {
        const h = chao(px + c * d, pz - s * d);
        if (Math.abs(h - antes) > 0.035) menor = d;
        antes = h;
      }
    }
    return menor;
  }

  pose(metros: number, volante: number): Pose {
    const k = Math.tan(volante * this.estercoMaximo) / this.ficha.entreEixos;
    const giro = metros * k;
    const eixo = -this.ficha.entreEixos / 2;
    return Math.abs(k) < 1e-5 ? { x: 0, z: eixo + metros, giro: 0 } : { x: (1 - Math.cos(giro)) / k, z: eixo + Math.sin(giro) / k, giro };
  }

  /** O ponto da frente que passa mais longe do centro da curva: é ele que raspa na manobra. */
  quinaDeFora(volante: number): Ponto {
    const centro = this.ficha.entreEixos / Math.tan(volante * this.estercoMaximo);
    const raio = ([x, z]: Ponto) => (z < 0 ? 0 : Math.hypot(x - centro, z + this.ficha.entreEixos / 2));
    return this.carro.reduce((m, p) => (raio(p) > raio(m) ? p : m));
  }

  /** Um ponto do carro levado pela pose (que é do eixo traseiro). */
  levar(p: Pose, [x, z]: Ponto): Ponto {
    const [s, c] = [Math.sin(p.giro), Math.cos(p.giro)];
    const b = z + this.ficha.entreEixos / 2;
    return [p.x + x * c + b * s, p.z - x * s + b * c];
  }

  /** Quantos metros dá para andar nesse sentido, sem mexer no volante, até encostar em algo; nulo se está livre até `ate`. */
  ateBater(a: Arredores, sentido: 1 | -1, volante: number, ate = 2.6): number | null {
    for (let d = 0.06; d <= ate; d += 0.06) {
      const pose = this.pose(d * sentido, volante);
      const carro = this.carro.map((p) => this.levar(pose, p));
      for (const { pontos } of a.objetos) {
        if (carro.some((p) => dentroDe(p, pontos)) || pontos.some((p) => dentroDe(p, carro))) return d;
      }
    }
    return null;
  }
}
