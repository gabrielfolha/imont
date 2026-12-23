import { beforeAll, describe, expect, it } from 'vitest';
import { hatch91, lumiar4 } from '../src/carros';
import type { CarroDaRua } from '../src/fisica/frota';
import type { Jolt } from '../src/fisica/jolt';
import { type Queixa, PACIENCIA } from '../src/jogo/incomodo';
import type { Partida } from '../src/jogo/partida';
import type { Ponto } from '../src/jogo/via';
import { contornoDe, naAltura, noMapa } from '../src/jogo/arredores';
import { type Parado, consegueSair, tocam } from '../src/jogo/sair';
import { contorno } from '../src/fisica/forma';
import { rumoDe } from '../src/fisica/matematica';
import { casaEm } from '../src/mapa/identidade';
import { assentar } from '../src/mapa/objetos';
import { GARAGEM, RUA } from '../src/mapa/rua';
import { jolt, novaPartida } from './apoio';

let J: Jolt;
beforeAll(async () => {
  J = await jolt();
});

/** Põe o carro ali como se alguém o tivesse levado, e deixa assentar. */
function levar(p: Partida, c: CarroDaRua, x: number, z: number, rumo: number): void {
  const { pos, rot } = assentar(c.carro.ficha, x, z, rumo, p.palco.mapa.altura);
  c.carro.colocar(pos, rot);
  c.carro.pedais = { ...c.carro.pedais, freioMao: 1 };
  c.carro.acordar();
  for (let i = 0; i < 240; i++) p.frota.passo(1 / 240);
}
/** Meio da faixa em que se estaciona, do lado esquerdo e do direito. */
const GUIA = RUA.meiaLargura - 0.2 - (hatch91.bitolaTraseira + hatch91.larguraPneu) / 2;

describe('o que incomoda na rua', () => {
  let p: Partida;
  let c: CarroDaRua;
  const motivos = () => p.incomodo!.olhar(c).map((a) => a.motivo);
  beforeAll(() => {
    p = novaPartida(J, lumiar4);
    c = p.frota.carros[3]!;
    p.largar();
    // o carro da missão começa no meio da rua: vai para um lugar livre da guia, sem ninguém embaixo
    levar(p, p.daMissao, -3.4, 91, 0);
  });

  it('do jeito que o mapa vem, ninguém tapa garagem, tranca a rua ou prende outro', () => {
    for (const x of p.frota.carros) expect(p.incomodo!.olhar(x).map((a) => a.motivo).filter((m) => m !== 'vaga'), x.identidade.placa).toEqual([]);
  });

  it('ninguém nasce em cima de outro carro, de caçamba ou de cone, e todos conseguem sair de onde estão', () => {
    for (const { objeto, carro: { ficha }, identidade } of p.frota.carros) {
      const [x, y, z] = objeto.pos;
      const emVolta = [...p.palco.mapa.fixosPerto(x, z, 22), ...p.frota.carros.map((o) => o.objeto).filter((o) => o !== objeto)].filter((o) => naAltura(o, y, ficha));
      expect(emVolta.filter((o) => tocam(contornoDe(objeto), contornoDe(o))).map((o) => o.nome), identidade.placa).toEqual([]);
      expect(consegueSair({ ficha, x, z, rumo: rumoDe(objeto.rot) }, emVolta.map(contornoDe), p.incomodo!.lugar.pisos), identidade.placa).toBe(true);
    }
  });

  it('na frente da garagem: quem reclama é quem mora ali', () => {
    levar(p, c, GUIA, 21, Math.PI);
    const [a] = p.incomodo!.olhar(c);
    expect([a!.motivo, a!.quem]).toEqual(['garagem', casaEm(RUA.linhaMuro + 1, 21)]);
    expect(a!.onde).toEqual([RUA.linhaMuro, 21]);
    // no portão do prédio também, e em cima da calçada também
    levar(p, c, -6, GARAGEM.z, 0);
    expect(p.incomodo!.olhar(c)[0]!.quem.id).toBe('predio');
  });

  it('um pouco depois da garagem, encostado na guia, ninguém se importa', () => {
    levar(p, c, GUIA, 26, Math.PI);
    expect(motivos()).toEqual([]);
  });

  it('duas rodas na calçada em rua parada passa; quatro, não', () => {
    levar(p, c, 4.75, 26, Math.PI);
    expect(motivos()).toEqual([]);
    levar(p, c, 6.1, 26, Math.PI);
    expect(motivos()).toContain('calcada');
  });

  it('atravessado trava a rua; parado no meio, só reparam', () => {
    // do outro lado da rua tem um carro parado: atravessado ali, não passa mais ninguém
    levar(p, c, -1.4, 47, Math.PI / 2);
    expect(motivos()).toContain('rua');
    levar(p, c, 1.2, 80, 0);
    expect(motivos()).toEqual(['vaga']);
  });

  it('fechando o vizinho na garagem do prédio: reclama o dono do carro preso', () => {
    const vizinho = p.frota.carros[7]!;
    // a mais de um metro dele ainda dá para manobrar pela vaga do lado
    levar(p, c, -11.2, GARAGEM.z - 3.9, 0);
    expect(motivos()).not.toContain('prende');
    levar(p, c, -12.05, GARAGEM.z - 3.9, 0);
    const a = p.incomodo!.olhar(c).find((x) => x.motivo === 'prende');
    // só ids: mostrar um carro inteiro numa falha arrasta a memória da física junto
    expect([a?.preso?.identidade.placa, a?.quem.id]).toEqual([vizinho.identidade.placa, vizinho.identidade.dono.id]);
  });

  it('a conta de um carro cabe num quadro', () => {
    levar(p, c, GUIA, 26, Math.PI);
    p.incomodo!.olhar(c);
    const antes = performance.now();
    for (let i = 0; i < 20; i++) p.incomodo!.olhar(c);
    const ms = (performance.now() - antes) / 20;
    console.log(`olhar um carro: ${ms.toFixed(1)} ms`);
    expect(ms).toBeLessThan(40);
  });
});

describe('a paciência', () => {
  it('sobe em quatro degraus, passa quando o carro sai e volta de onde parou se ele voltar', () => {
    const p = novaPartida(J, lumiar4);
    const c = p.frota.carros[3]!;
    p.largar();
    const [queixas, fim]: [Queixa[], Queixa[]] = [[], []];
    p.incomodo!.aoReclamar = (q) => queixas.push(q);
    p.incomodo!.aoSossegar = (q) => fim.push(q);
    const esperar = (s: number) => { for (let t = 0; t < s; t += 0.25) p.incomodo!.passo(0.25); };
    esperar(200);
    expect(queixas).toHaveLength(0);
    levar(p, c, GUIA, 21, Math.PI);
    esperar(100);
    expect(queixas.map((q) => [q.motivo, q.gravidade, q.reacao])).toEqual([['garagem', 1, 'olha'], ['garagem', 2, 'buzina'], ['garagem', 3, 'aparece'], ['garagem', 4, 'reclama']]);
    queixas.forEach((q, i) => expect(q.ha).toBeCloseTo(PACIENCIA.garagem[i]!, 0));
    expect(p.incomodo!.abertos).toHaveLength(1);
    // saiu: acabou na hora, e quem reclamava sabe
    levar(p, c, GUIA, 26, Math.PI);
    p.incomodo!.zerar();
    expect(p.incomodo!.abertos.length).toBe(0);
    levar(p, c, GUIA, 21, Math.PI);
    esperar(12);
    expect(queixas).toHaveLength(5);
    levar(p, c, GUIA, 26, Math.PI);
    esperar(1);
    // só repara de novo quando o carro anda ou o caso é conferido
    esperar(4);
    expect(fim.map((q) => q.motivo)).toEqual(['garagem']);
    levar(p, c, GUIA, 21, Math.PI);
    esperar(3);
    expect(queixas).toHaveLength(5);
  });
});

describe('consegue sair?', () => {
  const pista = { pista: (x: number) => Math.abs(x) < 4.5, calcada: (x: number) => Math.abs(x) >= 4.5 };
  const eu: Parado = { ficha: hatch91, x: 3.4, z: 0, rumo: 0 };
  const carro = (x: number, z: number, rumo = 0): Ponto[] => noMapa(contorno(hatch91), x, z, rumo);
  const L = hatch91.comprimento;

  it('na guia com meio metro na frente e atrás, sai; com um palmo, não', () => {
    expect(consegueSair(eu, [], pista)).toBe(true);
    expect(consegueSair(eu, [carro(3.4, L + 0.5), carro(3.4, -L - 0.5)], pista)).toBe(true);
    expect(consegueSair(eu, [carro(3.4, L + 0.08), carro(3.4, -L - 0.08)], pista)).toBe(false);
  });
  it('com alguém em fila dupla do lado, não sai', () => {
    expect(consegueSair(eu, [carro(3.4, L + 0.5), carro(3.4, -L - 0.5), carro(1.4, 0)], pista)).toBe(false);
    // mas se a frente está livre, sai pela frente
    expect(consegueSair(eu, [carro(3.4, -L - 0.5), carro(1.4, 0)], pista)).toBe(true);
  });
  it('vaga dupla: o de dentro só sai quando tiram o de fora', () => {
    const parede = (x0: number, x1: number, z0: number, z1: number): Ponto[] => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
    const livre = { pista: () => true, calcada: () => false };
    const paredes = [parede(-1.4, 1.4, 2.4, 2.6), parede(-1.6, -1.4, -7, 2.4), parede(1.4, 1.6, -7, 2.4)];
    const dentro = { ...eu, x: 0 };
    expect(consegueSair(dentro, paredes, livre)).toBe(true);
    expect(consegueSair(dentro, [...paredes, carro(0, -L - 0.3)], livre)).toBe(false);
  });
});
