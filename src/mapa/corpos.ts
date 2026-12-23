import { type V3, emVolta } from '../fisica/matematica';
import { type NomeObjeto, type Objeto, SEM_GIRO } from './objetos';

/** Monta a lista de obstáculos parados de uma peça do mapa, assentados no chão dela. */
export class Corpos {
  readonly lista: Objeto[] = [];
  constructor(private readonly altura: (x: number, z: number) => number) {}

  /** Caixa entre dois cantos, da `base` (ou 40 cm enterrada) até `altura` acima do chão mais alto. */
  caixa(nome: NomeObjeto, x0: number, x1: number, z0: number, z1: number, altura: number, base?: number): void {
    const chaos = [this.altura(x0, z0), this.altura(x1, z1)];
    const y = base ?? Math.min(...chaos) - 0.4;
    this.entre(nome, x0, x1, y, Math.max(...chaos) + altura, z0, z1);
  }

  /** Caixa entre dois cantos, com as alturas já sabidas. */
  entre(nome: NomeObjeto, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): void {
    this.lista.push({
      nome,
      forma: { tipo: 'caixa', meia: [(x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2] },
      pos: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2],
      rot: SEM_GIRO,
    });
  }

  /** Caixa girada, dada pelo centro no chão. */
  girada(nome: NomeObjeto, x: number, z: number, rumo: number, [l, a, c]: V3, base = this.altura(x, z), cor?: string): void {
    this.lista.push({ nome, forma: { tipo: 'caixa', meia: [l / 2, a / 2, c / 2] }, pos: [x, base + a / 2, z], rot: emVolta([0, 1, 0], rumo), ...(cor && { cor }) });
  }

  cilindro(nome: NomeObjeto, x: number, z: number, raio: number, altura: number, base = this.altura(x, z)): void {
    this.lista.push({ nome, forma: { tipo: 'cilindro', raio, altura }, pos: [x, base + altura / 2, z], rot: SEM_GIRO });
  }
}
