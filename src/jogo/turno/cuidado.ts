import type { Pose } from '../../mapa/vaga';
import { noAlto } from './lugar';

/** O que um cliente pede com o carro dele, além de guardar e trazer. */
export type Cuidado = 'macio' | 'coberto';

/** `como` é o que fazer, `bom` e `ruim` são o que aparece na conta, e `ai` é o que se ouve na hora em que deu errado. */
export const CUIDADOS: Record<Cuidado, { como: string; bom: string; ruim: string; ai: string }> = {
  macio: { como: 'Vá macio: sem freada brusca', bom: 'Chegou inteiro', ruim: 'Chegou amassado', ai: 'Alguma coisa virou no banco de trás' },
  coberto: { como: 'Guarde no térreo, na sombra', bom: 'Ficou na sombra', ruim: 'Ficou no sol', ai: 'Ele pediu sombra, e aqui em cima é só sol' },
};

/** Até onde aguenta o que vai no banco de trás, em m/s²: uma freada de quem viu a parede tarde passa disto. */
const AGUENTA = 4.2;
/** Em quantos segundos um tranco se faz sentir: a tremida do motor não derruba nada. */
const DEMORA = 0.16;
/** Mais que isto num passo não é dirigir: é o carro levado para outro lugar. */
const SALTO = 3;

/** O que o banco de trás sente enquanto o manobrista dirige. */
export class BancoDeTras {
  private antes: { v: number; rumo: number } | null = null;
  private freada = 0;
  private curva = 0;

  /** Um passo da física. Verdadeiro se este derrubou o que ia ali. */
  passo(dt: number, v: number, rumo: number): boolean {
    const a = this.antes;
    this.antes = { v, rumo };
    if (!a || dt <= 0 || Math.abs(v - a.v) > SALTO) return false;
    const f = 1 - Math.exp(-dt / DEMORA);
    const giro = Math.atan2(Math.sin(rumo - a.rumo), Math.cos(rumo - a.rumo)) / dt;
    this.freada += ((v - a.v) / dt - this.freada) * f;
    this.curva += (giro * v - this.curva) * f;
    return Math.max(Math.abs(this.freada), Math.abs(this.curva)) > AGUENTA;
  }

  zerar(): void {
    this.antes = null;
    this.freada = this.curva = 0;
  }
}

/** Guardou onde o sol bate? Só o térreo tem laje em cima. */
export const noSol = (p: Pose): boolean => noAlto(p.y);
