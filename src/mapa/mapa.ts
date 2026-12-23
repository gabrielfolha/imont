import { type V3, limitar } from '../fisica/matematica';
import type { Territorio } from '../jogo/palco';
import type { MalhaFaixa } from './malha';
import type { Objeto } from './objetos';
import { contornoDe } from '../jogo/arredores';
import { Grade, caixaDe } from './grade';
import { NO_LUGAR, type Peca, type Retangulo, contem, levar, levarArea, levarMalha, levarObjeto, trazer } from './pedaco';
import type { Piso } from './pisos';
import type { Area } from './planta';

interface Encaixada extends Peca {
  /** A caixa que envolve a peça, em coordenadas da cidade. */
  area: Retangulo;
}

/**
 * Peças encaixadas em coordenadas da cidade: a cidade inteira ou só um pedaço dela.
 * É daqui que a física, o desenho, o minimapa, as câmeras e o planejador tiram o mundo.
 */
export class Mapa implements Territorio {
  readonly pecas: readonly Encaixada[];
  /** Tudo que nunca sai do lugar. */
  readonly fixos: readonly Objeto[];
  readonly planta: readonly Area[];
  readonly lampadas: readonly V3[];
  readonly limites: Retangulo;
  private prontas: MalhaFaixa[] | null = null;
  private grades: { fixos: Grade<Objeto>; planta: Grade<Area> } | null = null;

  /** `fechos` tapa as ruas que, neste recorte, não levam a lugar nenhum. */
  constructor(readonly id: string, readonly nome: string, pecas: readonly Peca[], readonly fechos: readonly Objeto[] = []) {
    this.pecas = pecas.map((p) => ({ ...p, area: levarArea(p.lugar, p.pedaco.area) }));
    this.fixos = [...this.pecas.flatMap(({ pedaco, lugar }) => pedaco.fixos.map((o) => levarObjeto(lugar, o))), ...fechos];
    this.planta = this.pecas.flatMap(({ pedaco, lugar }) => pedaco.planta.map((a): Area => ({
      tipo: a.tipo,
      pontos: a.pontos.map(([x, z]) => {
        const p = levar(lugar, [x, 0, z]);
        return [p[0], p[2]];
      }),
      ...(a.y !== undefined && { y: a.y + lugar.y }),
    })));
    this.lampadas = this.pecas.flatMap(({ pedaco, lugar }) => pedaco.lampadas.map((l) => levar(lugar, l)));
    const a = this.pecas.map((p) => p.area);
    this.limites = {
      x0: Math.min(...a.map((v) => v.x0)), x1: Math.max(...a.map((v) => v.x1)),
      z0: Math.min(...a.map((v) => v.z0)), z1: Math.max(...a.map((v) => v.z1)),
    };
  }

  /** A peça que está neste ponto ou, fora do mapa, a mais perto. */
  em(x: number, z: number): Encaixada {
    // a caixa descarta depressa; a área de verdade está no rumo da peça
    const dentro = this.pecas.find((p) => contem(p.area, x, z, 1e-6) && contem(p.pedaco.area, ...trazer(p.lugar, x, z), 1e-6));
    if (dentro) return dentro;
    const longe = ({ pedaco: { area: a }, lugar }: Encaixada) => {
      const [lx, lz] = trazer(lugar, x, z);
      return Math.hypot(Math.max(a.x0 - lx, 0, lx - a.x1), Math.max(a.z0 - lz, 0, lz - a.z1));
    };
    return this.pecas.reduce((m, p) => (longe(p) < longe(m) ? p : m));
  }

  /** Altura do chão. Com `y`, vale o andar em que se está nessa altura. */
  altura = (x: number, z: number, y?: number): number => {
    const { pedaco, lugar } = this.em(x, z);
    const { area: a } = pedaco;
    const [lx, lz] = trazer(lugar, x, z);
    return lugar.y + pedaco.altura(limitar(lx, a.x0, a.x1), limitar(lz, a.z0, a.z1), y === undefined ? undefined : y - lugar.y);
  };

  rodavel = (x: number, z: number, y?: number): boolean => {
    const { pedaco, lugar } = this.em(x, z);
    const [lx, lz] = trazer(lugar, x, z);
    return contem(pedaco.area, lx, lz, 1e-6) && pedaco.rodavel(lx, lz, y === undefined ? undefined : y - lugar.y);
  };

  piso = (x: number, z: number): Piso => {
    const { pedaco, lugar } = this.em(x, z);
    return pedaco.piso(...trazer(lugar, x, z));
  };

  fixosPerto(x: number, z: number, raio: number): readonly Objeto[] {
    return this.porPerto().fixos.perto(x, z, raio);
  }

  plantaPerto(x: number, z: number, raio: number): readonly Area[] {
    return this.porPerto().planta.perto(x, z, raio);
  }

  private porPerto(): { fixos: Grade<Objeto>; planta: Grade<Area> } {
    if (!this.grades) {
      this.grades = { fixos: new Grade(), planta: new Grade() };
      for (const o of this.fixos) this.grades.fixos.por(o, caixaDe(contornoDe(o)));
      for (const a of this.planta) this.grades.planta.por(a, caixaDe(a.pontos));
    }
    return this.grades;
  }

  /** Altura do teto logo acima de `y` neste ponto; infinito a céu aberto. */
  teto(x: number, z: number, y: number): number {
    let menor = Infinity;
    for (const o of this.fixos) {
      if (o.nome !== 'laje' || o.forma.tipo !== 'caixa') continue;
      const [a, h, c] = o.forma.meia;
      const baixo = o.pos[1] - h;
      if (baixo > y + 1 && baixo < menor && Math.abs(x - o.pos[0]) < a && Math.abs(z - o.pos[2]) < c) menor = baixo;
    }
    return menor;
  }

  /** O chão inteiro, uma malha por material. */
  malhas(): readonly MalhaFaixa[] {
    return (this.prontas ??= this.juntarMalhas());
  }

  private juntarMalhas(): MalhaFaixa[] {
    const saida = new Map<string, MalhaFaixa>();
    for (const { pedaco, lugar } of this.pecas) {
      for (const bruta of pedaco.malhas()) {
        const m = lugar === NO_LUGAR ? bruta : levarMalha(lugar, bruta);
        const l = saida.get(m.nome);
        if (!l) saida.set(m.nome, { ...m, posicoes: [...m.posicoes], uvs: [...m.uvs], indices: [...m.indices] });
        else {
          const base = l.posicoes.length / 3;
          for (const v of m.posicoes) l.posicoes.push(v);
          for (const v of m.uvs) l.uvs.push(v);
          for (const v of m.indices) l.indices.push(v + base);
        }
      }
    }
    return [...saida.values()];
  }
}
