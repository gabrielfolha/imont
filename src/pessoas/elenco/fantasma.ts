import { Group, Vector3 } from 'three';
import type { FichaCarro, ModeloCarro } from '../../carros';
import type { Quat, V3 } from '../../fisica/matematica';

/**
 * O lugar de quem se senta num carro que não é o da vez. Só o carro da vez tem portas que abrem e volante que gira; nos
 * outros, a pessoa precisa apenas saber onde ficam o banco e o volante, e isto anda junto com a lataria sem desenhar nada.
 */
export class CarroFantasma {
  readonly modelo: ModeloCarro;
  private readonly grupo = new Group();

  constructor(f: FichaCarro) {
    const volante = new Group();
    volante.rotation.order = 'YXZ';
    volante.position.set(0.36, f.altura * 0.61, 0.42);
    volante.rotation.x = 0.4;
    this.grupo.add(volante);
    this.modelo = { grupo: this.grupo, volante, olhoMotorista: new Vector3(0.36, f.altura * 0.79, -0.02) } as unknown as ModeloCarro;
  }

  por({ pos, rot }: { pos: V3; rot: Quat }): void {
    this.grupo.position.set(...pos);
    this.grupo.quaternion.set(...rot);
  }
}
