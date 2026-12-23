import type { Territorio } from '../../jogo/palco';
import { Mapa } from '../../mapa/mapa';
import { type Lugar3D, contem, levar, trazer } from '../../mapa/pedaco';
import type { Frente } from './frente';
import { LOTE, PORTA, PORTOES } from './medidas';
import { criarRestaurante } from './pedaco';

/** O que o lote pergunta à cidade em volta dele. */
export interface EmVolta {
  altura(x: number, z: number): number;
  ruaPerto(x: number, z: number): { onde: 'pista' | 'calcada' | 'fora' } | null;
}

/** De quanto em quanto se lê a calçada ao longo da fachada, em metros. */
const PASSO = 0.5;
/** Calçada mais larga que isto (m) não há. */
const LARGA = 9;
/** A guia não acompanha a fachada com exatidão: a esta distância dela (m), o pneu ainda pode subir pelo portão. */
const NA_GUIA = 0.4;

/** A calçada e a guia que a cidade pôs diante deste lote. */
export function medirFrente(cidade: EmVolta, lugar: Lugar3D): Frente {
  const em = (x: number, z: number) => {
    const p = levar(lugar, [x, 0, z]);
    return [p[0], p[2]] as const;
  };
  const alturas = Array.from({ length: Math.round((LOTE.x1 - LOTE.x0) / PASSO) + 1 }, (_, i) => cidade.altura(...em(LOTE.x0 + i * PASSO, -0.12)) - lugar.y);
  let guia = 0.5;
  while (guia < LARGA && cidade.ruaPerto(...em(PORTA.x, -guia))?.onde !== 'pista') guia += 0.05;
  if (guia >= LARGA) throw new Error('O restaurante não está de frente para uma rua');
  return {
    guia,
    calcada(x) {
      const k = Math.min(alturas.length - 1.001, Math.max(0, (x - LOTE.x0) / PASSO));
      const i = Math.floor(k);
      return alturas[i]! + (alturas[i + 1]! - alturas[i]!) * (k - i);
    },
  };
}

/** O restaurante assentado na cidade. Dentro do lote quem responde é ele; fora, a cidade. */
export class RestauranteNaCidade implements Pick<Territorio, 'pecas' | 'altura' | 'rodavel' | 'fixos'> {
  /** Só o lote, em coordenadas do mundo: é o que se desenha e em que se bate. */
  readonly mapa: Mapa;
  readonly frente: Frente;

  constructor(private readonly cidade: EmVolta, readonly lugar: Lugar3D) {
    this.frente = medirFrente(cidade, lugar);
    this.mapa = new Mapa('restaurante', 'Panela Torta', [{ pedaco: criarRestaurante(this.frente), lugar }]);
  }

  get pecas(): Mapa['pecas'] {
    return this.mapa.pecas;
  }

  get fixos(): Mapa['fixos'] {
    return this.mapa.fixos;
  }

  /** Este ponto do mundo está dentro do lote, ou a até `folga` metros dele? */
  dentro(x: number, z: number, folga = 0): boolean {
    return contem(LOTE, ...trazer(this.lugar, x, z), folga);
  }

  altura = (x: number, z: number, y?: number): number => (this.dentro(x, z) ? this.mapa.altura(x, z, y) : this.cidade.altura(x, z));

  /** Na calçada o pneu só passa pelos portões. */
  rodavel = (x: number, z: number, y?: number): boolean => {
    if (this.dentro(x, z)) return this.mapa.rodavel(x, z, y);
    const [lx, lz] = trazer(this.lugar, x, z);
    if (lz < 0 && lz > -this.frente.guia - NA_GUIA && Object.values(PORTOES).some((p) => lx > p.x0 && lx < p.x1)) return true;
    return this.cidade.ruaPerto(x, z)?.onde === 'pista';
  };
}
