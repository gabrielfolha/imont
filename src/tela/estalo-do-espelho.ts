import type { Camera } from 'three';
import { Vector3 } from 'three';
import type { CarroDaRua, Frota } from '../fisica/frota';
import type { Som } from '../som/som';

/** A esta distância (m) o estalo se ouve pela metade. */
const METADE = 6;

/** O que se ouve quando o retrovisor de um carro dobra ou abre, e o aviso, uma vez só, de como abrir o seu. */
export class EstaloDoEspelho {
  private avisou = false;
  private readonly onde = new Vector3();

  constructor(private readonly som: Som, private readonly avisar: (texto: string) => void) {}

  ligar(frota: Frota, dele: () => CarroDaRua, camera: () => Camera): void {
    frota.aoDobrar = (c, dobrou) => {
      const longe = camera().position.distanceTo(this.onde.fromArray(c.objeto.pos));
      this.som.retrovisor(dobrou !== null, c === dele() ? 1 : 1 / (1 + longe / METADE));
      if (this.avisou || !dobrou || c !== dele() || !c.carro.ocupado) return;
      this.avisou = true;
      this.avisar('Dobrou o retrovisor. G abre');
    };
  }
}
