import type { TurnoEscalado } from './jogo/turno/escala';
import { pertoDoQuadro } from './jogo/turno/lugar';
import type { Sitio } from './jogo/turno/sitio';
import { turnoDoDia } from './jogo/turno/sorteado';
import type { Fechamento } from './jogo/turno/turno';

/** O restaurante assentado na cidade, visto pelo dia do personagem: onde se pega no trabalho, começar o turno e saber como foi. */
export class PanelaTorta {
  aoFechar: (f: Fechamento) => void = () => undefined;

  /** `abrir` começa este turno no mundo que já está andando, com o restaurante neste lugar. */
  constructor(private readonly sitio: Sitio, private readonly abrir: (t: TurnoEscalado, onde: Sitio, atraso: number) => void) {}

  /** Quem está a pé aqui, em coordenadas da cidade, alcança o quadro de chaves. */
  pertoDoQuadro(x: number, z: number): boolean {
    const p = this.sitio.trazer({ x, z, rumo: 0 });
    return pertoDoQuadro(p.x, p.z);
  }

  /** `n` é o dia de trabalho, a partir de 1. `atraso`, em minutos do jogo: quem já estava na porta esperou esse tempo. */
  comecar({ n, semente, atraso }: { n: number; semente: number; atraso: number }): void {
    this.abrir(turnoDoDia(n, semente), this.sitio, atraso);
  }
}
