import { contornoDe } from '../src/jogo/arredores';
import type { CarroDaRua, Frota } from '../src/fisica/frota';
import { pontas } from '../src/fisica/forma';
import { rumoDe } from '../src/fisica/matematica';
import { visto } from '../src/mapa/vaga';

/** Mais que isto (m), o carro não está mais onde estava quando ele pensou o caminho. */
const SAIU = 0.3;
/** De lado, a esta distância (m) da lataria já é na frente dele. */
const DE_LADO = 0.12;

const lugar = ({ objeto: { pos } }: CarroDaRua): readonly [number, number] => [pos[0], pos[2]];

/** Quem dirige no teste segue um caminho pensado antes; com isto ele vê o cliente que apareceu no meio dele depois. */
export class Olhos {
  private readonly antes: ReadonlyMap<CarroDaRua, readonly [number, number]>;

  constructor(private readonly eu: CarroDaRua, private readonly frota: Pick<Frota, 'carros'>) {
    this.antes = new Map(frota.carros.map((c) => [c, lugar(c)]));
  }

  /** Quem está a menos de `perto` metros do para-choque, indo para a frente (1) ou de ré (-1), e não estava ali. */
  barrado(sentido: 1 | -1, perto = 1): CarroDaRua | null {
    const { eu } = this;
    const { pos, rot } = eu.objeto;
    const { ficha } = eu.carro;
    const aqui = { x: pos[0], z: pos[2], rumo: rumoDe(rot) };
    const ponta = sentido > 0 ? pontas(ficha).frente : pontas(ficha).traseira;
    return this.frota.carros.find((c) => {
      if (c === eu || Math.abs(c.objeto.pos[1] - pos[1]) > 1.5) return false;
      const de = this.antes.get(c);
      const [x, z] = lugar(c);
      if (de && Math.hypot(x - de[0], z - de[1]) < SAIU) return false;
      const cantos = contornoDe(c.objeto);
      return cantos.some((a, i) => {
        const b = cantos[(i + 1) % cantos.length]!;
        return [0, 0.25, 0.5, 0.75].some((k) => {
          const { frente, esquerda } = visto(aqui, a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k);
          const falta = (frente - ponta) * sentido;
          return falta > -0.6 && falta < perto && Math.abs(esquerda) < ficha.largura / 2 + DE_LADO;
        });
      });
    }) ?? null;
  }
}
