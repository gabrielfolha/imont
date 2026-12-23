import iniciarJolt from 'jolt-physics';
import { type FichaCarro, hatch91 } from '../src/carros';
import { Carro, type Pedais } from '../src/fisica/carro';
import type { Jolt } from '../src/fisica/jolt';
import { type V3, cruz, deEixos, unitario } from '../src/fisica/matematica';
import { Mundo } from '../src/fisica/mundo';
import { AJUSTES_PADRAO } from '../src/jogo/ajustes';
import { type ComandoCompleto, Partida } from '../src/jogo/partida';
import type { Objeto } from '../src/mapa/objetos';
import type { MalhaFaixa } from '../src/mapa/terreno';
import { Piloto, ladeira, paralela, reta } from './piloto';

export const DT = 1 / 240;

let modulo: Jolt | undefined;
export async function jolt(): Promise<Jolt> {
  modulo ??= (await iniciarJolt()) as Jolt;
  return modulo;
}

/** Plano grande com inclinação constante, subindo para +Z. */
export function planoInclinado(inclinacao: number, l = 120): MalhaFaixa[] {
  const posicoes = [-l, -l * inclinacao, -l, l, -l * inclinacao, -l, -l, l * inclinacao, l, l, l * inclinacao, l];
  return [{ nome: 'asfalto', posicoes, uvs: [], indices: [0, 2, 1, 1, 2, 3] }];
}

/** Linhas de corte de uma malha: largas no geral e finas em volta de cada detalhe. */
export function cortes(de: number, ate: number, passo: number, finos: readonly (readonly [centro: number, meia: number, passo: number])[] = []): number[] {
  const linhas = new Set<number>([de, ate]);
  const por = (v: number) => void (v > de && v < ate && linhas.add(Math.round(v * 1e4) / 1e4));
  for (let v = de; v <= ate; v += passo) por(v);
  for (const [centro, meia, fino] of finos) for (let v = centro - meia; v <= centro + meia + 1e-6; v += fino) por(v);
  return [...linhas].sort((a, b) => a - b);
}

/** Chão em malha a partir de uma função de altura, com as diagonais alternadas de propósito. */
export function malha(altura: (x: number, z: number) => number, xs: readonly number[], zs: readonly number[]): MalhaFaixa[] {
  const posicoes = zs.flatMap((z) => xs.flatMap((x) => [x, altura(x, z), z]));
  const indices: number[] = [];
  const n = xs.length;
  for (let k = 0; k + 1 < zs.length; k++) {
    for (let i = 0; i + 1 < n; i++) {
      const a = k * n + i;
      const [b, c, d] = [a + 1, a + n, a + n + 1];
      if ((i + k) % 2) indices.push(a, c, b, b, c, d);
      else indices.push(a, d, b, a, c, d);
    }
  }
  return [{ nome: 'asfalto', posicoes, uvs: [], indices }];
}

export class Ensaio {
  readonly mundo: Mundo;
  readonly carro: Carro;
  tempo = 0;
  toques = 0;

  constructor(J: Jolt, terreno: MalhaFaixa[], objetos: Objeto[] = [], pos: V3 = [0, 0, 0], rot = deEixos([1, 0, 0], [0, 1, 0], [0, 0, 1]), ficha: FichaCarro = hatch91) {
    this.mundo = new Mundo(J, terreno, objetos);
    this.carro = new Carro(this.mundo, ficha, pos, rot);
    this.mundo.dirigido = this.carro;
  }

  static naLadeira(J: Jolt, inclinacao: number, ficha?: FichaCarro, meio?: number): Ensaio {
    const frente = unitario([0, inclinacao, 1]);
    return new Ensaio(J, planoInclinado(inclinacao, meio), [], [0, 0, 0], deEixos([1, 0, 0], unitario(cruz(frente, [1, 0, 0])), frente), ficha);
  }

  passo(): void {
    this.carro.aplicarForcas(DT);
    this.mundo.passo(DT);
    this.toques += this.mundo.encostos.length;
    this.tempo += DT;
  }

  rodar(segundos: number, pedais: Partial<Pedais> = {}, aCada?: () => void): void {
    Object.assign(this.carro.pedais, pedais);
    for (let i = 0, n = Math.round(segundos / DT); i < n; i++) {
      this.passo();
      aCada?.();
    }
  }

  fim(): void {
    this.mundo.destruir();
  }
}

export const distancia = (a: V3, b: V3): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

export const NADA: ComandoCompleto = { frente: 0, tras: 0, volante: 0, freioMao: 0, analogico: true, meioPe: false };

export function novaPartida(J: Jolt, ficha: FichaCarro = hatch91): Partida {
  return new Partida(J, ficha, { ...AJUSTES_PADRAO }, 'automatico');
}

/** O piloto automático certo para a missão, com os mesmos comandos do jogador. */
export function pilotoDe(p: Partida): Piloto {
  const { missao: m, manobra: plano } = p;
  return new Piloto((x) => (m.parada ? ladeira(x, plano, m.parada.vaga) : m.entrada === 'reta' ? reta(x, plano) : paralela(x, plano)), DT);
}

/** Dirige a missão inteira, com placar e tudo. `aCada` roda a cada passo da física. */
export function dirigir(p: Partida, indice: number, limite = 120, aCada?: () => void): void {
  p.comecar(indice);
  const piloto = pilotoDe(p);
  while (!p.resultado && p.tempo < limite && !(piloto.pronto && Math.abs(p.carro.velocidade) < 0.01)) {
    p.avancar(DT, () => {
      const c = piloto.comando({ ...p.visao, velocidade: p.carro.velocidade });
      return { ...NADA, ...c, volante: c.volante * p.manobra.via.lado };
    });
    aCada?.();
  }
}
