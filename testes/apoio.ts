import iniciarJolt from 'jolt-physics';
import { type FichaCarro, hatch91 } from '../src/carros';
import { Carro, type Pedais } from '../src/fisica/carro';
import type { Jolt } from '../src/fisica/jolt';
import { type V3, cruz, deEixos, rumoDe, unitario } from '../src/fisica/matematica';
import { Mundo } from '../src/fisica/mundo';
import { Cambio } from '../src/jogo/cambio';
import { MISSOES, type Missao } from '../src/mapa/missoes';
import { type Objeto, assentar } from '../src/mapa/objetos';
import { OBSTACULOS } from '../src/mapa/obstaculos';
import { type MalhaFaixa, gerarTerreno } from '../src/mapa/terreno';
import { Piloto, type baliza } from './piloto';

export const DT = 1 / 240;

let modulo: Jolt | undefined;
export async function jolt(): Promise<Jolt> {
  modulo ??= (await iniciarJolt()) as Jolt;
  return modulo;
}

/** Plano grande com inclinação constante, subindo para +Z. */
export function planoInclinado(inclinacao: number): MalhaFaixa[] {
  const l = 120;
  const posicoes = [-l, -l * inclinacao, -l, l, -l * inclinacao, -l, -l, l * inclinacao, l, l, l * inclinacao, l];
  return [{ nome: 'asfalto', posicoes, uvs: [], indices: [0, 2, 1, 1, 2, 3] }];
}

export class Ensaio {
  readonly mundo: Mundo;
  readonly carro: Carro;
  tempo = 0;
  toques = 0;

  constructor(J: Jolt, terreno: MalhaFaixa[], objetos: Objeto[] = [], pos: V3 = [0, 0, 0], rot = deEixos([1, 0, 0], [0, 1, 0], [0, 0, 1]), ficha: FichaCarro = hatch91) {
    this.mundo = new Mundo(J, terreno, objetos);
    this.carro = new Carro(this.mundo, ficha, pos, rot);
  }

  static naLadeira(J: Jolt, inclinacao: number, ficha?: FichaCarro): Ensaio {
    const frente = unitario([0, inclinacao, 1]);
    return new Ensaio(J, planoInclinado(inclinacao), [], [0, 0, 0], deEixos([1, 0, 0], unitario(cruz(frente, [1, 0, 0])), frente), ficha);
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

/** O jogo inteiro sem tela: rua de verdade, câmbio e piloto automático usando os comandos do jogador. */
export function dirigirMissao(J: Jolt, id: Missao['id'], roteiro: (p: Piloto, raio: number) => ReturnType<typeof baliza>, limite = 120): Ensaio {
  const m = MISSOES.find((x) => x.id === id)!;
  const { pos, rot } = assentar(hatch91, m.inicio.x, m.inicio.z, m.inicio.rumo);
  const e = new Ensaio(J, gerarTerreno(), OBSTACULOS, pos, rot);
  const cambio = new Cambio();
  const piloto = new Piloto((p) => roteiro(p, e.carro.geometria.raioMinimo), DT);
  while (!piloto.pronto && e.tempo < limite) {
    const f = e.carro.foto();
    const velocidade = e.carro.velocidade;
    const c = piloto.comando({ x: f.pos[0], z: f.pos[2], rumo: rumoDe(f.rot), velocidade });
    e.carro.pedais = { ...cambio.passo(c, velocidade, DT), volante: c.volante, freioMao: c.freioMao };
    e.passo();
  }
  return e;
}
