import type { CarroDaRua } from '../fisica/frota';
import { contornoDe } from '../jogo/arredores';
import type { NoMapa } from '../jogo/turno/plantao';
import type { RestauranteNaCidade } from '../lugares/restaurante/na-cidade';
import { COR, Fundo } from '../tela/fundo';
import { DESTAQUE } from '../tela/minimapa';
import type { Pena } from '../tela/pena';

/** Na calçada e na rua em frente o mapa já é o do lote, em metros. */
const EM_FRENTE = 9;
/** Carro no mapa pequeno só até esta distância de quem joga, em metros. */
const PERTO = 45;

/** O lote no mapa pequeno da cidade: a planta do andar em que se está, os carros e, no turno, o que o cliente quer. */
export class LoteNoMapa {
  private readonly fundo: Fundo;
  /** O turno que corre ali, se corre algum. */
  turno: NoMapa | null = null;

  constructor(private readonly casa: RestauranteNaCidade, private readonly carros: () => readonly CarroDaRua[]) {
    this.fundo = new Fundo(casa.mapa);
  }

  dentro(x: number, z: number): boolean {
    return this.casa.dentro(x, z, EM_FRENTE);
  }

  /** O carro está no andar de quem está na altura `y`? Fora do lote só há um. */
  private noAndar({ objeto }: Pick<CarroDaRua, 'objeto'>, y: number): boolean {
    return !this.casa.dentro(objeto.pos[0], objeto.pos[2]) || this.fundo.noAndar(objeto, y);
  }

  /** Por baixo de quem joga, com o contexto em metros do mapa. `dele` fica para quem chama. */
  porBaixo(g: CanvasRenderingContext2D, pena: Pena, x: number, y: number, z: number, dele: CarroDaRua): void {
    this.fundo.pintar(g, y);
    const { turno } = this;
    if (turno) {
      pena.alvo(turno.area, COR.amarelo, 0.12);
      for (const v of turno.livres) if (Math.abs(v.y - y) < 1.4) pena.alvo(v.cantos, COR.verde, 0.3);
    }
    for (const c of this.carros()) {
      const { pos } = c.objeto;
      if (c !== dele && Math.hypot(pos[0] - x, pos[2] - z) < PERTO && this.noAndar(c, y)) pena.forma(contornoDe(c.objeto), c.objeto.forma.cor);
    }
  }

  /** Por cima dos carros: o pedido, quem o prende e para onde ir, que aparece na beirada mesmo de longe. */
  porCima(g: CanvasRenderingContext2D, pena: Pena, x: number, y: number, z: number, rumo: number, aoVolante: CarroDaRua | null): void {
    const { turno } = this;
    if (!turno) return;
    const metros = g.getTransform();
    const marcas = turno.marcas.filter(({ objeto }) => objeto !== aoVolante?.objeto);
    for (const { objeto, papel } of marcas) if (this.dentro(x, z) && this.noAndar({ objeto } as CarroDaRua, y)) pena.destacar(contornoDe(objeto), DESTAQUE[papel]);
    for (const { objeto: { pos }, papel } of marcas) if (papel === 'prende') pena.placa([pos[0], pos[2]], x, z, rumo, '!', DESTAQUE.prende);
    const { destino } = turno;
    if (destino) pena.placa([destino.onde.x, destino.onde.z], x, z, rumo, destino.que === 'carro' ? '' : 'P');
    g.setTransform(metros);
  }
}
