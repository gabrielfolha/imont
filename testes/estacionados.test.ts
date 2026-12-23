import { beforeAll, describe, expect, it } from 'vitest';
import { hatch91, lumiar4 } from '../src/carros';
import { ENTRA, type Estacionado, Estacionados, SAI } from '../src/fisica/estacionados';
import { type CarroDaRua, Frota } from '../src/fisica/frota';
import type { Jolt } from '../src/fisica/jolt';
import { type V3, cruz, deEixos, unitario } from '../src/fisica/matematica';
import { Mundo } from '../src/fisica/mundo';
import { DT, distancia, jolt, planoInclinado } from './apoio';

let J: Jolt;
beforeAll(async () => void (J = await jolt()));

/** Passos de física por quadro, a 60 quadros por segundo. */
const PASSOS = 4;
/** Uma quadra tem 100 m, com carro dos dois lados a cada 6 m. */
const QUADRA = 100;
const INCLINACAO = 0.1;

/** Rua comprida em ladeira, cheia de carro parado, com alguém passando por ela. */
class Avenida {
  readonly mundo: Mundo;
  readonly frota: Frota;
  readonly lista: Estacionados;
  dele: CarroDaRua | null = null;
  /** O que o desenho de longe mostra. */
  readonly deLonge = new Map<number, V3>();

  constructor(quadras: number) {
    this.mundo = new Mundo(J, planoInclinado(INCLINACAO, 1500), []);
    this.frota = new Frota(this.mundo, [], 2);
    this.lista = new Estacionados(this);
    this.lista.aoVirar = (id, onde) => void (onde ? this.deLonge.set(id, onde.pos) : this.deLonge.delete(id));
    for (let q = 0; q < quadras; q++) this.por(q);
  }

  chegar: Frota['por'] = (o, novo) => this.frota.por(o, novo);
  tirar = (c: CarroDaRua): void => this.frota.tirar(c);
  andou = (c: CarroDaRua): number => this.frota.andou(c);

  carros(q: number): Estacionado[] {
    const cima = unitario([0, 1, -INCLINACAO]);
    const frente = unitario([0, INCLINACAO, 1]);
    const rot = deEixos(cruz(cima, frente), cima, frente);
    return Array.from({ length: 32 }, (_, k) => {
      const [x, z] = [k % 2 ? 3.5 : -3.5, q * QUADRA + 3 + Math.floor(k / 2) * 6];
      return { id: 70_000_000 + q * 100 + k, pos: [x, z * INCLINACAO, z], rot, ficha: k % 3 ? hatch91 : lumiar4, cor: '#b9bcc0' };
    });
  }

  por(q: number): void {
    for (const e of this.carros(q)) this.deLonge.set(e.id, e.pos);
    this.lista.por(`${q}`, this.carros(q));
  }

  /** Anda de um ponto a outro nesta velocidade (m/s), um quadro por vez. */
  passar(de: number, ate: number, v: number, aCada?: () => void): void {
    const n = Math.max(1, Math.round((Math.abs(ate - de) / v) * 60));
    for (let i = 0; i <= n; i++) {
      this.lista.seguir(0, de + ((ate - de) * i) / n);
      this.andar();
      aCada?.();
    }
  }

  andar(): void {
    for (let k = 0; k < PASSOS; k++) this.frota.passo(DT);
  }

  ficar(z: number, segundos: number): void {
    for (let t = 0; t < segundos; t += DT * PASSOS) {
      this.lista.seguir(0, z);
      this.andar();
    }
  }

  fim(): void {
    this.mundo.destruir();
  }
}

/** Quanto custa neste computador um quadro da mesma ladeira com um carro só, andando: a régua dos outros tempos. */
function quadroDeUmCarro(): number {
  const a = new Avenida(0);
  const [de] = a.carros(1);
  const { carro } = a.frota.por({ nome: 'carro', forma: { tipo: 'carro', ficha: de!.ficha, cor: de!.cor }, pos: de!.pos, rot: de!.rot });
  carro.ocupado = true;
  Object.assign(carro.pedais, { freioMao: 0, marcha: 'D' });
  a.ficar(0, 2);
  expect(a.frota.acordados).toHaveLength(1);
  // o melhor de vários trechos: o resto é o computador fazendo outra coisa
  let melhor = Infinity;
  for (let k = 0; k < 12; k++) {
    const antes = performance.now();
    for (let q = 0; q < 15; q++) a.andar();
    melhor = Math.min(melhor, (performance.now() - antes) / 15);
  }
  a.fim();
  return melhor;
}

describe('carros parados da cidade', () => {
  it('só os de perto estão na física, o desenho de longe mostra os outros, e passar a 50 km/h não pesa', () => {
    const a = new Avenida(8);
    a.ficar(0, 2);
    let mais = 0;
    let certos = true;
    a.passar(0, 700, 14, () => {
      mais = Math.max(mais, a.lista.fisicos);
      certos &&= a.lista.fisicos + a.deLonge.size === 256;
    });
    expect(certos).toBe(true);
    const [quadros, trocas]: [number[], number[]] = [[], []];
    for (let z = 700; z > 300; z -= 14 / 60) {
      const antes = performance.now();
      a.lista.seguir(0, z);
      trocas.push(performance.now() - antes);
      a.andar();
      quadros.push(performance.now() - antes);
    }
    const media = (l: number[]) => l.reduce((s, x) => s + x, 0) / l.length;
    const p99 = (l: number[]) => [...l].sort((x, y) => x - y)[Math.floor(l.length * 0.99)]!;
    const um = quadroDeUmCarro();
    console.log(`um carro só: ${um.toFixed(3)} ms por quadro, a rua cheia ${(media(quadros) / um).toFixed(1)} vezes isso`);
    console.log(`até ${mais} na física; por quadro: média ${media(quadros).toFixed(3)} ms, 99% até ${p99(quadros).toFixed(2)}; pôr e tirar: média ${media(trocas).toFixed(3)}, 99% até ${p99(trocas).toFixed(2)}, pior ${Math.max(...trocas).toFixed(2)} ms`);
    a.ficar(300, 2);
    const longe = a.frota.carros.map((c) => Math.abs(c.objeto.pos[2] - 300));
    expect(Math.max(...longe)).toBeLessThan(SAI + 0.5);
    const perto = Array.from({ length: 8 }, (_, q) => a.carros(q)).flat().filter((e) => Math.hypot(e.pos[0], e.pos[2] - 300) < ENTRA);
    expect(perto.length).toBeGreaterThan(20);
    expect(perto.every((e) => a.lista.de(e.id) !== null)).toBe(true);
    expect(mais).toBeLessThan(50);
    // medido entre 5,7 e 7,1 vezes em três computadores, com o quadro indo de 0,67 a 1,14 ms
    expect(media(quadros)).toBeLessThan(um * 10);
    a.fim();
  });

  it('chega assentado: não pula nem escorrega ao virar de verdade, e dorme logo', () => {
    const a = new Avenida(1);
    a.ficar(50, 3);
    expect(a.frota.acordados.length).toBe(0);
    const saiu = a.frota.carros.map((c) => a.frota.andou(c));
    console.log(`do lugar do mapa ao de repouso: até ${(Math.max(...saiu) * 1000).toFixed(1)} mm`);
    expect(Math.max(...saiu)).toBeLessThan(0.02);
    a.fim();
  });

  it('longe e de volta: a mesma placa; o que foi batido fica onde ficou, amassado e com o freio solto', () => {
    const a = new Avenida(4);
    a.ficar(50, 3);
    // o da ponta de baixo, com a rua livre atrás dele
    const [quieto, batido] = [a.carros(0)[4]!, a.carros(0)[0]!];
    a.ficar(30, 2);
    const placas = [quieto, batido].map((e) => a.lista.de(e.id)!.identidade.placa);
    const c = a.lista.de(batido.id)!;
    c.carro.pedais = { ...c.carro.pedais, marcha: 'N', freioMao: 0, volante: 0.3 };
    c.carro.acordar();
    a.ficar(30, 1.2);
    c.carro.pedais = { ...c.carro.pedais, freioMao: 1 };
    a.frota.amassar(c, { onde: c.objeto.pos, direcao: [0, 0, 1], velocidade: 3, impulso: 3000, energia: 4500 });
    a.ficar(30, 3);
    const parou = c.objeto.pos;
    expect(distancia(parou, batido.pos)).toBeGreaterThan(0.3);
    a.passar(30, 300, 20);
    expect(a.lista.de(batido.id) === null).toBe(true);
    expect(distancia(a.deLonge.get(batido.id)!, parou)).toBeLessThan(1e-4);
    // o bloco também vai e volta
    a.lista.tirar('0');
    a.por(0);
    expect(distancia(a.deLonge.get(batido.id)!, parou)).toBeLessThan(1e-4);
    a.passar(300, 30, 20);
    a.ficar(30, 2);
    const volta = a.lista.de(batido.id)!;
    expect(volta === c).toBe(false);
    expect([quieto, batido].map((e) => a.lista.de(e.id)!.identidade.placa)).toEqual(placas);
    expect(distancia(volta.objeto.pos, parou)).toBeLessThan(0.001);
    expect([volta.carro.pedais.marcha, volta.carro.pedais.freioMao, volta.batidas.length]).toEqual(['N', 1, 1]);
    a.fim();
  });

  it('não nasce em cima de quem já está na vaga, e só essa vaga fica sem ele', () => {
    const a = new Avenida(3);
    const [vaga, vizinha] = [a.carros(0)[16]!, a.carros(0)[18]!];
    // o carro salvo voltou para onde estava, um pouco torto em relação à vaga sorteada
    const meu = a.chegar({ nome: 'carro', forma: { tipo: 'carro', ficha: hatch91, cor: '#ffffff' }, pos: [vaga.pos[0], vaga.pos[1] + 0.15, vaga.pos[2] + 1.5], rot: vaga.rot });
    a.dele = meu;
    a.ficar(50, 3);
    expect(a.lista.de(vaga.id) === null).toBe(true);
    expect(a.deLonge.has(vaga.id)).toBe(false);
    expect(a.lista.de(vizinha.id) === null).toBe(false);
    expect(Math.abs(meu.objeto.pos[2] - vaga.pos[2] - 1.5)).toBeLessThan(0.3);
    // nem depois de ir longe e voltar
    a.passar(50, 250, 20);
    a.lista.tirar('0');
    a.por(0);
    a.passar(250, 50, 20);
    a.ficar(50, 2);
    expect(a.lista.de(vaga.id) === null).toBe(true);
    expect(a.deLonge.has(vaga.id)).toBe(false);
    a.fim();
  });

  it('o carro em que o jogador está nunca some, nem quando o bloco dele vai embora', () => {
    const a = new Avenida(5);
    a.ficar(50, 3);
    const { id } = a.carros(0)[16]!;
    a.dele = a.lista.de(id);
    a.passar(50, 400, 20);
    a.lista.tirar('0');
    expect(a.lista.de(id) === a.dele && a.dele !== null).toBe(true);
    // largou lá longe e foi embora: agora ele é como os outros
    a.dele = null;
    a.ficar(400, 0.1);
    expect(a.lista.de(id) === null).toBe(true);
    a.fim();
  });
});
