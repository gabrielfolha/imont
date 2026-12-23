import type { V3 } from '../fisica/matematica';
import type { MalhaFaixa } from './malha';
import type { Objeto } from './objetos';
import { type Lugar3D, NO_LUGAR, type Pedaco, type Retangulo, contem, levar, levarArea, levarMalha, levarObjeto, trazer } from './pedaco';
import type { Piso } from './pisos';
import type { Area } from './planta';

export interface Peca<P extends Pedaco = Pedaco> {
  pedaco: P;
  lugar: Lugar3D;
}

interface Encaixada extends Peca {
  /** O que a peça ocupa, em coordenadas da cidade. */
  area: Retangulo;
}

/**
 * Peças encaixadas em coordenadas da cidade: a cidade inteira ou só um pedaço dela.
 * É daqui que a física, o desenho, o minimapa, as câmeras e o planejador tiram o mundo.
 */
export class Mapa {
  readonly pecas: readonly Encaixada[];
  /** Tudo que nunca sai do lugar. */
  readonly fixos: readonly Objeto[];
  readonly planta: readonly Area[];
  readonly lampadas: readonly V3[];
  readonly limites: Retangulo;
  private prontas: MalhaFaixa[] | null = null;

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
    const dentro = this.pecas.find((p) => contem(p.area, x, z, 1e-6));
    if (dentro) return dentro;
    const longe = ({ area: a }: Encaixada) => Math.hypot(Math.max(a.x0 - x, 0, x - a.x1), Math.max(a.z0 - z, 0, z - a.z1));
    return this.pecas.reduce((m, p) => (longe(p) < longe(m) ? p : m));
  }

  /** Altura do chão. Com `y`, vale o andar em que se está nessa altura. */
  altura = (x: number, z: number, y?: number): number => {
    const { pedaco, lugar, area } = this.em(x, z);
    const [lx, lz] = trazer(lugar, Math.min(area.x1, Math.max(area.x0, x)), Math.min(area.z1, Math.max(area.z0, z)));
    return lugar.y + pedaco.altura(lx, lz, y === undefined ? undefined : y - lugar.y);
  };

  rodavel = (x: number, z: number, y?: number): boolean => {
    const { pedaco, lugar, area } = this.em(x, z);
    if (!contem(area, x, z, 1e-6)) return false;
    const [lx, lz] = trazer(lugar, x, z);
    return pedaco.rodavel(lx, lz, y === undefined ? undefined : y - lugar.y);
  };

  piso = (x: number, z: number): Piso => {
    const { pedaco, lugar } = this.em(x, z);
    return pedaco.piso(...trazer(lugar, x, z));
  };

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
