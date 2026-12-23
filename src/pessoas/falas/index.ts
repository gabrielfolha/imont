import { AO_VOLANTE } from './ao-volante';
import { CLIENTE } from './cliente';
import { RUA } from './rua';
import { TRANSITO } from './transito';
import { VIZINHO } from './vizinho';

/** Frases curtas e bem-humoradas de quem está na rua, por ocasião. */
export const FALAS = { ...RUA, ...CLIENTE, ...AO_VOLANTE, ...VIZINHO, ...TRANSITO };

export type Ocasiao = keyof typeof FALAS;

/** Onde lembrar o que já foi dito, para outra partida não começar pelas mesmas piadas. */
export interface Memoria {
  ler(): unknown;
  gravar(ditas: Partial<Record<Ocasiao, number[]>>): void;
}

/** Um baralho por ocasião: só repete uma frase depois de dizer todas, e nunca a mesma duas vezes seguidas. */
export class Baralho {
  /** As que já saíram, na ordem. */
  private ditas: Partial<Record<Ocasiao, number[]>> = {};
  private memoria: Memoria | null = null;

  lembrar(m: Memoria): void {
    this.memoria = m;
    this.ditas = {};
    const guardado = m.ler();
    if (typeof guardado !== 'object' || !guardado) return;
    for (const o of Object.keys(FALAS) as Ocasiao[]) {
      const l = (guardado as Record<string, unknown>)[o];
      if (Array.isArray(l)) this.ditas[o] = l.filter((i) => Number.isInteger(i) && i >= 0 && i < FALAS[o].length);
    }
  }

  tirar(o: Ocasiao, sorte: () => number): string {
    const frases = FALAS[o];
    let ditas = (this.ditas[o] ??= []);
    if (ditas.length >= frases.length) ditas = this.ditas[o] = ditas.slice(-1);
    const restam = frases.map((_, i) => i).filter((i) => !ditas.includes(i));
    const i = restam[Math.floor(sorte() * restam.length) % restam.length]!;
    ditas.push(i);
    this.memoria?.gravar(this.ditas);
    return frases[i]!;
  }
}

/** O baralho da partida: dois clientes seguidos não contam a mesma piada. */
export const baralho = new Baralho();

/** Que horas são para quem fala, em minutos. Sem ninguém dizer, é noite. */
let minutos = 20 * 60;
export const acertarRelogio = (m: number): void => void (minutos = m);

/** "Boa noite" às duas da tarde, não. */
export function naHora(f: string, m = minutos): string {
  const h = (m / 60) % 24;
  return h >= 18 || h < 5 ? f : f.replace(/oa noite/g, h < 12 ? 'om dia' : 'oa tarde');
}

export const frase = (o: Ocasiao, sorte: () => number): string => naHora(baralho.tirar(o, sorte));
