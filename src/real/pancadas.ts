import type { Vector3 } from 'three';
import type { Impacto } from '../fisica/impacto';
import type { Mundo, NoPasso } from '../fisica/mundo';
import type { Som } from '../som/som';

/** Segundos entre dois sons de batida: a lataria que quica não vira metralhadora. */
const DESCANSO = 0.18;

/** O som das batidas entre carros na cidade, que o das coisas da rua é de cada matéria: a do carro de quem joga vem cheia, as outras conforme a distância. */
export class Pancadas implements NoPasso {
  private forte: Impacto | null = null;
  private calado = 0;

  constructor(private readonly mundo: Mundo, private readonly som: Som) {
    mundo.noPasso.add(this);
  }

  antes(): void {}

  depois(): void {
    for (const i of this.mundo.impactos) if (i.em.forma.tipo === 'carro' && i.velocidade > (this.forte?.velocidade ?? 0.2)) this.forte = i;
  }

  /** Uma vez por quadro desenhado. */
  tocar(dt: number, ouvido: Vector3): void {
    this.calado -= dt;
    const i = this.forte;
    this.forte = null;
    if (!i || this.calado > 0) return;
    this.calado = DESCANSO;
    const dele = this.mundo.dirigido?.objeto;
    const longe = i.quem === dele || i.em === dele ? 0 : Math.hypot(ouvido.x - i.onde[0], ouvido.y - i.onde[1], ouvido.z - i.onde[2]);
    if (longe < 60) this.som.batida(i.velocidade / (1 + longe / 8));
  }

  destruir(): void {
    this.mundo.noPasso.delete(this);
  }
}
