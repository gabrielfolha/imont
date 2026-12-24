import { Scene, Vector3 } from 'three';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Bordo } from '../src/bordo';
import { type ModeloCarro, carros, hatch91 } from '../src/carros';
import type { Jolt } from '../src/fisica/jolt';
import type { V3 } from '../src/fisica/matematica';
import type { Partida } from '../src/jogo/partida';
import { mapaDe } from '../src/lugares/mapas';
import { assentar } from '../src/mapa/objetos';
import { alturaChao, usarMapa } from '../src/mapa/terreno';
import { PARADO } from '../src/pessoas/andante';
import { sortearAparencia } from '../src/pessoas/aparencia';
import { Cliente, Elenco, type Estado, type Fachada } from '../src/pessoas/elenco';
import { CLIENTE } from '../src/pessoas/falas/cliente';
import { Gente } from '../src/pessoas/gente3d';
import { Manobrista } from '../src/pessoas/manobrista';
import { Multidao } from '../src/pessoas/mente/multidao';
import { formaDoCarro } from '../src/pessoas/mente/plano';
import type { CarroComPortas } from '../src/pessoas/pela-porta';
import { REDE_DA_RUA, estorvosDe } from '../src/pessoas/rua';
import { posicionar } from '../src/tela/carro';
import { NADA, jolt, novaPartida } from './apoio';

usarMapa(mapaDe('jabuticabas'));

const DT = 1 / 60;
/** Um trecho da guia sem carro parado. */
const Z = 24;
const FACHADA: Fachada = { dentro: [-7.7, Z + 1], fora: [-6.95, Z + 1], espera: [-6.1, Z - 0.8], rumo: Math.PI / 2 };

let J: Jolt;
let p: Partida;
let modelo: ModeloCarro;
beforeAll(async () => {
  J = await jolt();
  const item = carros.find((c) => c.ficha.id === hatch91.id)!;
  p = novaPartida(J, item.ficha);
  modelo = item.criar(item.ficha);
});
afterAll(() => p.destruir());

/** Um carro na guia, o manobrista a pé na calçada e um cliente. */
class Cena {
  readonly gente: Gente;
  readonly manobrista = new Manobrista(new Scene(), () => undefined);
  readonly carro: CarroComPortas = { ficha: p.ficha, modelo, foto: () => p.foto() };
  readonly cliente: Cliente;
  readonly falas: string[] = [];
  readonly estados: Estado[] = [];
  /** O maior pulo de um quadro para o outro, enquanto dava para ver. */
  salto = 0;
  /** A menor distância entre as duas mãos direitas, de punho a punho. */
  maos = 9;
  tempo = 0;
  readonly fala = 'Cuidado com a lataria.';

  constructor(semente = 3) {
    p.comecar(0);
    const { pos, rot } = assentar(p.ficha, -3.45, Z, 0, p.palco.mapa.altura);
    p.carro.colocar(pos, rot);
    for (let t = 0; t < 0.4; t += DT) p.avancar(DT, () => ({ ...NADA, freioMao: 1 }));
    posicionar(modelo, p.foto(), 0);
    const multidao = new Multidao(REDE_DA_RUA, estorvosDe(p.obstaculos), 5);
    this.gente = new Gente(multidao, alturaChao);
    this.gente.quedas.trocarMundo(p.mundo);
    this.manobrista.assumir({ partida: p, ficha: p.ficha, modelo } as Bordo, (x, z, r) => multidao.parados(x, z, r, []));
    this.manobrista.porEm(-6.2, Z + 5, Math.PI);
    const quem = new Elenco(this.gente).criar('Dona Marlene', sortearAparencia(semente));
    this.cliente = new Cliente(quem, FACHADA, this.manobrista);
    this.cliente.aoMudar = (e) => this.estados.push(e);
  }

  /** Passa o tempo até `ate` ou até `segundos`. Devolve quanto levou. */
  passar(segundos: number, ate: () => boolean = () => false): number {
    const { cliente: c, manobrista: m, gente: g } = this;
    const { p: q } = c.quem;
    const osso = (): V3 => (q.guia === 'carro' ? g.portaDe(q).cabeca : g.animadorDe(q)!.armacao.onde('cabeca'));
    let antes: V3 | null = null;
    let t = 0;
    for (; t < segundos && !ate(); t += DT) {
      m.passo(DT, PARADO, 0, g.multidao.pessoas);
      c.passo(DT);
      const { pos } = p.foto();
      g.multidao.outros = m.aPe ? [m.andante] : [];
      g.multidao.avancar(DT, [{ forma: formaDoCarro(p.ficha, pos[0], pos[2], 0), vx: 0, vz: 0 }]);
      m.posar(DT);
      g.atualizar(DT, new Vector3(0, 2, Z));
      if (q.fala && this.falas.at(-1) !== q.fala.texto) this.falas.push(q.fala.texto);
      const agora = c.quem.visivel && !q.caida ? osso() : null;
      if (antes && agora) this.salto = Math.max(this.salto, Math.hypot(agora[0] - antes[0], agora[1] - antes[1], agora[2] - antes[2]));
      antes = agora;
      if (m.animador.mao) {
        const [a, b] = [m.animador, g.animadorDe(q)!].map((x) => x.armacao.onde('maoD'));
        this.maos = Math.min(this.maos, Math.hypot(a![0] - b![0], a![1] - b![1], a![2] - b![2]));
      }
    }
    this.tempo += t;
    return t;
  }

  destruir(): void {
    this.gente.destruir();
    this.manobrista.destruir();
  }
}

describe('cliente do restaurante', () => {
  let c: Cena;
  beforeEach(() => {
    c?.destruir();
    c = new Cena();
  });

  it('desce do carro, espera na calçada, entrega a chave na mão e entra', () => {
    c.cliente.chegar(c.carro, c.fala);
    expect(c.passar(25, () => c.cliente.estado === 'comAChave')).toBeLessThan(16);
    expect(c.cliente.quem.p.x).toBeLessThan(-5);
    c.passar(3);
    expect(c.cliente.estado).toBe('comAChave');
    c.manobrista.porEm(-6.2, Z + 2, Math.PI);
    expect(c.passar(40, () => c.cliente.estado === 'jantando')).toBeLessThan(25);
    expect(c.estados).toEqual(['chegando', 'comAChave', 'entregando', 'jantando']);
    expect(c.falas).toContain(c.fala);
    expect(c.maos).toBeLessThan(0.3);
    expect(c.salto).toBeLessThan(0.13);
    expect(c.manobrista.ocupado).toBe(false);
    expect(c.cliente.quem.visivel).toBe(false);
  });

  it('com o manobrista longe, chama; se ele já está no carro, entra assim mesmo', () => {
    c.manobrista.porEm(-6.2, Z + 20, 0);
    c.cliente.chegar(c.carro, c.fala);
    c.passar(40);
    expect(c.cliente.estado).toBe('comAChave');
    expect(new Set(c.falas).size).toBeGreaterThan(1);
    c.manobrista.sentarJa();
    expect(c.passar(30, () => c.cliente.estado === 'jantando')).toBeLessThan(20);
    expect(c.falas).not.toContain(c.fala);
  });

  it('sai, espera com a paciência acabando, paga e vai embora ao volante', () => {
    c.cliente.pedir('Meu carro, por favor.');
    expect(c.passar(15, () => c.cliente.estado === 'esperando')).toBeLessThan(10);
    expect(c.falas).toContain('Meu carro, por favor.');
    const humores: number[] = [];
    for (const v of [1, 0.5, 0.1]) {
      c.cliente.paciencia = v;
      c.passar(22);
      humores.push(c.cliente.quem.p.humor);
      expect(c.cliente.quem.p.paciencia).toBe(v);
    }
    expect(humores[2]).toBeLessThan(humores[0]!);
    expect(new Set(c.falas).size).toBeGreaterThan(3);
    c.cliente.receber(c.carro, { valor: 8, toques: 0, paciencia: 0.1 });
    expect(c.passar(45, () => c.cliente.estado === 'aoVolante')).toBeLessThan(32);
    expect(c.maos).toBeLessThan(0.3);
    expect(c.salto).toBeLessThan(0.13);
    expect(c.cliente.quem.carro).toBe(c.carro);
    expect(c.manobrista.ocupado).toBe(false);
  });

  it('vai até o carro que parou na outra ponta da frente, com o manobrista ao lado dele', () => {
    c.cliente.pedir('Meu carro, por favor.');
    c.passar(15, () => c.cliente.estado === 'esperando');
    c.cliente.quem.p.largar(-6.1, Z + 9.6, 0);
    c.manobrista.porEm(-2.1, Z, 0);
    c.cliente.receber(c.carro, { valor: 8, toques: 0, paciencia: 0.9 });
    expect(c.passar(60, () => c.cliente.estado === 'aoVolante')).toBeLessThan(35);
    expect(c.maos).toBeLessThan(0.3);
    expect(CLIENTE.contente).toContain(c.falas.at(-1));
  });

  it('se o manobrista já foi atrás de outro carro, deixa a gorjeta com a casa e não fica plantado na porta', () => {
    c.cliente.pedir('Meu carro, por favor.');
    c.passar(15, () => c.cliente.estado === 'esperando');
    c.manobrista.porEm(-6.2, Z + 30, 0);
    c.cliente.receber(c.carro, { valor: 8, toques: 0, paciencia: 0.9 });
    expect(c.passar(60, () => c.cliente.estado === 'aoVolante')).toBeLessThan(28);
    expect(c.estados.slice(-3)).toEqual(['acertando', 'indo', 'aoVolante']);
    expect(CLIENTE.comACasa).toContain(c.falas.at(-1));
    expect(c.salto).toBeLessThan(0.13);
    expect(c.manobrista.ocupado).toBe(false);
  });

  it('se não consegue chegar ao manobrista, que não para de andar, também não espera a noite toda', () => {
    c.cliente.pedir('Meu carro, por favor.');
    c.passar(15, () => c.cliente.estado === 'esperando');
    const { andante } = c.manobrista;
    c.cliente.receber(c.carro, { valor: 8, toques: 0, paciencia: 0.9 });
    // vai de um lado para o outro do carro, sempre do lado em que o dono não está
    const foge = () => {
      const { x } = c.cliente.quem.p;
      if (Math.abs(andante.x - x) < 2.4) c.manobrista.porEm(x < -3.45 ? -1.4 : -6.2, Z, 0);
      return c.cliente.estado === 'aoVolante';
    };
    expect(c.passar(60, foge)).toBeLessThan(45);
    expect(c.manobrista.ocupado).toBe(false);
  });

  it('atropelado no meio da cena, levanta e termina o que estava fazendo', () => {
    c.cliente.pedir('Meu carro, por favor.');
    c.passar(15, () => c.cliente.estado === 'esperando');
    c.cliente.receber(c.carro, { valor: 5, toques: 2, paciencia: 0.6 });
    c.passar(3);
    const { p: q } = c.cliente.quem;
    q.derrubar({ vx: 0, vz: 6, nx: 0, nz: 1, forca: 6 }, c.gente.multidao);
    c.passar(0.5);
    expect(q.caida).not.toBeNull();
    expect(c.manobrista.ocupado).toBe(false);
    expect(c.passar(60, () => c.cliente.estado === 'aoVolante')).toBeLessThan(50);
  });
});
