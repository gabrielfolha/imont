import { describe, expect, it } from 'vitest';
import { hatch91, lumiar4 } from '../src/carros';
import { ficha as fichaOnibus } from '../src/carros/onibus/ficha';
import { ChaoDosPneus } from '../src/fisica/chao-pneu';
import { CAMADA, CORPOS } from '../src/fisica/jolt';
import { rumoDe } from '../src/fisica/matematica';
import { AJUSTES_PADRAO } from '../src/jogo/ajustes';
import { type Objeto, SEM_GIRO } from '../src/mapa/objetos';
import { carroNaRua } from '../src/pessoas/mente/transito-perto';
import { Passeio } from '../src/real/passeio';
import { LINHA, bairroDeTeste } from '../src/transito/bairro-teste';
import { Corpos } from '../src/transito/corpos';
import type { Motorista } from '../src/transito/motorista';
import { emPe } from '../src/transito/postura';
import { type EventoTransito, Transito } from '../src/transito/transito';
import { veiculoDe } from '../src/transito/veiculo';
import { NADA, jolt, planoInclinado } from './apoio';

const QUADRO = 1 / 60;

describe('o mundo cheio', () => {
  it('coisa do cenário que não coube fica sem corpo, e ainda há lugar para carro e chão', async () => {
    const p = new Passeio(await jolt(), lumiar4, { ...AJUSTES_PADRAO }, 'automatico');
    const chao = planoInclinado(0, 200);
    p.mundo.chao = new ChaoDosPneus(chao);
    const cadeira = (i: number): Objeto => ({ nome: 'cadeira', forma: { tipo: 'caixa', meia: [0.2, 0.4, 0.2] }, pos: [100 + (i % 100), 0.4, 100 + Math.floor(i / 100)], rot: SEM_GIRO });
    const coisas = Array.from({ length: CORPOS + 50 }, (_, i) => cadeira(i));
    const couberam = coisas.filter((o) => p.mundo.por(o)).length;
    expect(couberam).toBeGreaterThan(CORPOS / 2);
    expect(couberam).toBeLessThan(CORPOS - 500);
    // quem já tem corpo pode trocar de forma; o que ficou de fora continua fora
    expect(p.mundo.por(coisas[0]!, cadeira(3))).not.toBeNull();
    expect(p.mundo.por(coisas.at(-1)!)).toBeNull();
    expect(() => p.mundo.tirarObjeto(coisas.at(-1)!)).not.toThrow();
    p.mundo.porMalha(new Float32Array(chao[0]!.posicoes), new Uint32Array(chao[0]!.indices), [0, 0, 0], CAMADA.chao, 0.6);
    expect(p.colocar(0, 0, 0)).toBe(true);
    for (let i = 0; i < 60; i++) p.chegar({ nome: 'carro', forma: { tipo: 'carro', ficha: hatch91, cor: '#ffffff' }, pos: [4 + (i % 6) * 3, 0.05, Math.floor(i / 6) * 6], rot: SEM_GIRO });
    for (let i = 0; i < 240; i++) p.passo({ ...NADA, frente: 0.5 });
    expect(p.frota.carros).toHaveLength(61);
    expect(p.carro.velocidade).toBeGreaterThan(0.1);
    p.destruir();
  });
});

/** O carro de quem joga e o trânsito na mesma rua, com chão de verdade. `sobe` é a inclinação dele. */
async function rua(sobe = 0) {
  const p = new Passeio(await jolt(), lumiar4, { ...AJUSTES_PADRAO }, 'automatico');
  const chao = planoInclinado(sobe, 200);
  p.mundo.chao = new ChaoDosPneus(chao);
  p.mundo.porMalha(new Float32Array(chao[0]!.posicoes), new Uint32Array(chao[0]!.indices), [0, 0, 0], CAMADA.chao, 0.6);
  const t = new Transito(bairroDeTeste(), 4);
  const altura = (_: number, z: number) => z * sobe;
  const fichas = new Map<Motorista, typeof hatch91>();
  const corpos = new Corpos(p.mundo, t, (m) => fichas.get(m)!, altura);
  const eventos: EventoTransito[] = [];
  const queixas: string[] = [];
  t.ouvintes.add((e) => eventos.push(e));
  corpos.aoReclamar = (_, por) => queixas.push(por);
  const por = (ficha: typeof hatch91, via: string, s: number, v: number): Motorista => {
    const m = ficha === fichaOnibus ? t.porOnibus(veiculoDe(ficha, true), [LINHA]) : t.por(veiculoDe(ficha));
    fichas.set(m, ficha);
    t.entradas.fora.delete(m);
    m.largar(via, s, v);
    return m;
  };
  /** Um quadro do jogo: a física, a rua e os corpos, na mesma ordem. */
  const quadro = (comando: Partial<typeof NADA> = {}) => {
    p.avancar(QUADRO, () => ({ ...NADA, ...comando }));
    const { pos, rot } = p.foto();
    const eu = carroNaRua(p.ficha, pos, rumoDe(rot), p.carro.velocidade);
    t.estorvos = [{ ...eu, jogador: true }, ...t.motoristas.filter((m) => m.solto).map((m) => {
      const { x, z, rumo, vx, vz } = m.solto!;
      return { forma: { tipo: 'caixa' as const, x, z, rumo, hx: m.veiculo.largura / 2, hz: m.veiculo.comprimento / 2 }, vx, vz, jogador: false, quem: m };
    })];
    t.avancar(QUADRO);
    corpos.seguir(pos[0], pos[2], QUADRO);
  };
  return { p, t, corpos, eventos, queixas, por, quadro, altura };
}

const aqui = (c: Awaited<ReturnType<typeof rua>>, m: Motorista) => (c.corpos.foto(m) ?? c.corpos.emPe(m) ?? emPe(m, m.s, c.altura)).pos;

/** Põe quem joga `atras` metros atrás do para-choque traseiro deste carro, na mesma faixa. */
function atrasDe(c: Awaited<ReturnType<typeof rua>>, m: Motorista, atras: number): void {
  const e = m.em(m.s - m.veiculo.comprimento - atras - 1);
  expect(c.p.colocar(e.x, e.z, e.rumo)).toBe(true);
}

describe('carros do trânsito na física', () => {
  it('sem ninguém bater, o corpo segue o desenho, na subida também, e nada vira batida', async () => {
    const c = await rua(0.08);
    c.p.colocar(30, 30, 0);
    for (let i = 0; i < 10; i++) c.t.por(veiculoDe(hatch91));
    (c.corpos as unknown as { ficha: unknown }).ficha = () => hatch91;
    c.t.espalhar();
    let [erro, com] = [0, 0];
    for (let i = 0; i < 40 / QUADRO; i++) {
      c.quadro({ tras: 1 });
      if (i < 30) continue;
      for (const m of c.t.motoristas) {
        const corpo = c.corpos.de(m);
        if (!corpo) continue;
        com++;
        const [a, b] = [corpo.foto().pos, c.corpos.emPe(m)!.pos];
        erro = Math.max(erro, Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]));
      }
    }
    console.log(`corpos por quadro ${(com / (40 / QUADRO)).toFixed(1)}, maior distância até o desenho ${(erro * 100).toFixed(1)} cm`);
    expect(com).toBeGreaterThan(1000);
    expect(c.eventos.filter((e) => e.tipo === 'batida' || e.tipo === 'esbarrão')).toEqual([]);
    expect(erro).toBeLessThan(0.15);
  });

  it('batida por trás: o carro anda com a pancada, para, reclama e depois segue viagem pela faixa', async () => {
    const c = await rua();
    const m = c.por(hatch91, 'b-d:ida', 16, 0);
    m.espera = 6;
    atrasDe(c, m, 12);
    for (let i = 0; i < 30; i++) c.quadro();
    const antes = aqui(c, m);
    let [pulo, ultimo] = [0, antes];
    const historia: string[] = [];
    let t = 0;
    const andar = (segundos: number, comando: Partial<typeof NADA>, ate = () => false) => {
      for (let i = 0; i < segundos / QUADRO && !ate(); i++) {
        c.quadro(comando);
        t += QUADRO;
        const p = aqui(c, m);
        pulo = Math.max(pulo, Math.hypot(p[0] - ultimo[0], p[1] - ultimo[1], p[2] - ultimo[2]) - Math.max(m.v, 0.3) * QUADRO);
        ultimo = p;
      }
    };
    andar(8, { frente: 1 }, () => !!m.solto);
    expect(m.solto).not.toBeNull();
    const forca = c.eventos.find((e) => e.tipo === 'batida')!.forca!;
    andar(4, { tras: 1 });
    const andou = Math.hypot(ultimo[0] - antes[0], ultimo[2] - antes[2]);
    historia.push(`bateu a ${(forca * 3.6).toFixed(0)} km/h, andou ${andou.toFixed(2)} m`);
    expect(m.alerta).toBe(true);
    expect(c.queixas).toContain('batida');
    expect(andou).toBeGreaterThan(0.4);
    // quem bateu sai da frente dele, que espera o susto passar
    const espera = t;
    andar(25, { tras: 1 }, () => !m.solto);
    expect(m.solto).toBeNull();
    historia.push(`voltou ${(t - espera).toFixed(1)} s depois`);
    const s = m.s;
    andar(8, { tras: 1 });
    expect(m.s - s).toBeGreaterThan(6);
    expect(m.alerta).toBe(false);
    console.log(historia.join(', '), `; maior pulo ${(pulo * 100).toFixed(1)} cm`);
    expect(pulo).toBeLessThan(0.05);
  });

  it('encostar devagar não tira o carro do lugar: ele buzina e reclama', async () => {
    const c = await rua();
    const m = c.por(hatch91, 'b-d:ida', 16, 0);
    m.espera = 60;
    atrasDe(c, m, 1.2);
    for (let i = 0; i < 30; i++) c.quadro();
    const antes = aqui(c, m);
    // a marcha lenta leva o carro até encostar
    for (let i = 0; i < 9 / QUADRO; i++) c.quadro(c.p.carro.velocidade > 0.35 ? { tras: 0.2 } : {});
    console.log(c.eventos.map((e) => `${e.tipo} ${e.forca?.toFixed(2)}`).join(', '), 'folga', c.p.carro.velocidade.toFixed(2));
    expect(c.eventos[0]!.tipo).toBe('esbarrão');
    expect(c.queixas[0]).toBe('esbarrao');
    expect(m.solto).toBeNull();
    const depois = aqui(c, m);
    expect(Math.hypot(depois[0] - antes[0], depois[2] - antes[2])).toBeLessThan(0.05);
  });

  it('o ônibus quase não sente: quem bate é que para', async () => {
    const c = await rua();
    const m = c.por(fichaOnibus, 'b-d:ida', 30, 0);
    m.espera = 60;
    atrasDe(c, m, 14);
    for (let i = 0; i < 30; i++) c.quadro();
    const antes = aqui(c, m);
    let maior = 0;
    for (let i = 0; i < 7 / QUADRO; i++) {
      c.quadro(c.eventos.length ? { tras: 1 } : { frente: 1 });
      maior = Math.max(maior, c.p.carro.velocidade);
    }
    const depois = aqui(c, m);
    console.log(`bateu a ${(maior * 3.6).toFixed(0)} km/h`, c.eventos.map((e) => e.tipo).join(' '));
    expect(maior).toBeGreaterThan(3);
    expect(c.eventos[0]!.tipo).toBe('batida');
    expect(m.solto).toBeNull();
    expect(Math.hypot(depois[0] - antes[0], depois[2] - antes[2])).toBeLessThan(0.05);
    expect(c.p.carro.velocidade).toBeLessThan(0.1);
  });

  it('dois que passam um por dentro do outro não se batem, e quem joga continua a bater neles', async () => {
    const c = await rua();
    const [m, o] = [c.por(hatch91, 'b-d:ida', 16, 0), c.por(hatch91, 'b-d:ida', 17.5, 0)];
    m.espera = o.espera = 60;
    m.atravessa.set(o, 60);
    o.atravessa.set(m, 60);
    atrasDe(c, m, 12);
    for (let i = 0; i < 3 / QUADRO; i++) c.quadro({ tras: 1 });
    expect(c.corpos.de(m)).not.toBeNull();
    expect(c.corpos.de(o)).not.toBeNull();
    expect(c.eventos.filter((e) => e.tipo === 'batida' || e.tipo === 'esbarrão')).toEqual([]);
    for (let i = 0; i < 8 / QUADRO; i++) c.quadro(c.eventos.some((e) => e.tipo === 'batida') ? { tras: 1 } : { frente: 1 });
    expect(c.eventos.some((e) => e.tipo === 'batida' && e.quem === m)).toBe(true);
  });

  it('batida de lado: quem ficou atravessado espera, os outros não batem nele, e ele vai embora quando ninguém vê', async () => {
    const c = await rua();
    const m = c.por(hatch91, 'b-d:ida', 16, 0);
    m.espera = 60;
    const atras = c.por(hatch91, 'b-oeste-b:ida', 40, 8);
    const alvo = m.em(m.s - 1);
    const rumo = alvo.rumo + 1.45;
    expect(c.p.colocar(alvo.x - Math.sin(rumo) * 16, alvo.z - Math.cos(rumo) * 16, rumo)).toBe(true);
    c.corpos.escondido = () => false;
    for (let i = 0; i < 20 / QUADRO; i++) c.quadro(c.eventos.some((e) => e.tipo === 'batida') ? { tras: 1 } : { frente: 1 });
    expect(m.solto).not.toBeNull();
    const torto = Math.abs(Math.sin(m.solto!.rumo - alvo.rumo));
    console.log(`ficou a ${((Math.asin(torto) * 180) / Math.PI).toFixed(0)} graus da faixa; o de trás: ${atras.solto ? 'bateu' : atras.fala ?? 'inteiro'}`);
    expect(atras.solto).toBeNull();
    c.corpos.escondido = () => true;
    for (let i = 0; i < 30 / QUADRO; i++) c.quadro({ tras: 1 });
    expect(m.solto).toBeNull();
    expect(c.eventos.filter((e) => e.tipo === 'batida').length).toBeLessThan(3);
  });
});
