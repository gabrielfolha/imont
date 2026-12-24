import { beforeAll, describe, expect, it } from 'vitest';
import { hatch91 } from '../src/carros';
import type { Jolt } from '../src/fisica/jolt';
import { rumoDe } from '../src/fisica/matematica';
import type { Pose } from '../src/mapa/vaga';
import type { Objeto } from '../src/mapa/objetos';
import { ladosCheios } from '../src/real/parados';
import type { Passeio } from '../src/real/passeio';
import { NADA, jolt } from './apoio';
import { cidadeDaHistoria, consultaDaHistoria } from './apoio-historia';
import { cidadeSolida } from './apoio-rua-fisica';
import { Motorista, type Vivo, vagasPerto } from './motorista';

/*
 * O motorista do dia inteiro na rua de verdade, com os carros parados: sai da vaga, chega, encosta e não bate. O trânsito aqui
 * é de mentira, um carro por vez, para os apertos em que uma pessoa sabe o que fazer.
 * O roteiro do navegador (ferramentas/roteiros-dia.mjs) usa este mesmo motorista.
 */

/** A mão única dá uma volta grande: o recorte precisa ter o caminho inteiro, para os olhos dele também. */
const RECORTE = { i0: -2, j0: -1, i1: 2, j1: 2 };

let J: Jolt;
const cidade = cidadeDaHistoria(RECORTE);
const consulta = consultaDaHistoria();
const [trabalho, casa] = [cidade.marco('restaurante').porta, cidade.casa()];

/** Os carros parados que existem perto dele, já firmes no chão. */
function chegar(p: Passeio, { x, z, rumo }: Pose): void {
  expect(p.colocar(x, z, rumo)).toBe(true);
  for (let i = 0; i < 40; i++) p.estacionados.seguir(x, z);
  for (let i = 0; i < 240; i++) p.passo({ ...NADA, freioMao: 1 });
}

function viajar(p: Passeio, de: Pose, destino: { x: number; z: number }, aoMenos: number, vivos: (m: Motorista) => Vivo[] = () => []) {
  chegar(p, de);
  const m: Motorista = new Motorista({ passeio: p, cidade, consulta, vivos: () => vivos(m), fechados: () => [] }, destino, aoMenos);
  let [batidas, pior, comSeta] = [0, 0, 0];
  for (let i = 0; i < 240 * 600 && !m.pronto && !m.desistiu; i++) {
    p.passo({ ...NADA, ...m.comando() });
    if (p.setas.lado && p.carro.velocidade > 0.5) comSeta += 1 / 240;
    if (i % 4 === 0) p.estacionados.seguir(m.aqui.x, m.aqui.z);
    for (const b of p.mundo.impactos) if (b.quem === p.dele.objeto || b.em === p.dele.objeto) [batidas, pior] = [batidas + 1, Math.max(pior, b.velocidade)];
  }
  const { pos, rot } = p.foto();
  // para fora da guia, medido na rua em que ele encostou
  const r = cidade.naRua({ x: pos[0], z: pos[2] });
  const guia = cidade.ruas.via(r.peca).g - Math.abs(r.fora) - p.ficha.largura / 2;
  const torto = Math.abs(Math.sin(rumoDe(rot) - cidade.ruas.eixo(r.peca, r.s).rumo));
  process.stdout.write(`MOTORISTA ${m.resumo}; ${guia.toFixed(2)} m da guia, torto ${torto.toFixed(2)}, ${batidas} batidas, a pior a ${pior.toFixed(2)} m/s\n`);
  return { m, batidas, comSeta, guia, torto, longe: Math.hypot(pos[0] - destino.x, pos[2] - destino.z) };
}

/** Um hatch do trânsito, visto por ele. */
const deMentira = (x: number, z: number, rumo: number, v: number): Vivo[] =>
  [-1.4, 0, 1.4].map((k) => ({ x: x + Math.sin(rumo) * k, z: z + Math.cos(rumo) * k, vx: Math.sin(rumo) * v, vz: Math.cos(rumo) * v, raio: 0.9, rumo }));

/** Uma rua comum de mão dupla do recorte, comprida e com carro parado, em que ele começa andando na faixa dele. */
function ruaComum(): { peca: number; tamanho: number; de: Pose; em(s: number, fora: number): { x: number; z: number }; rumo(s: number): number } {
  const { ruas } = cidade;
  const { lado } = consulta.indice;
  const dentro = ({ x, z }: { x: number; z: number }) => x > (RECORTE.i0 + 0.5) * lado && x < (RECORTE.i1 + 0.5) * lado && z > (RECORTE.j0 + 0.5) * lado && z < (RECORTE.j1 + 0.5) * lado;
  const peca = ruas.pecas.findIndex(({ via: v, tamanho }, i) => ruas.ligadas.has(i) && v.tipo === 'rua' && !v.maoUnica && !v.rotatoria && v.piso === 'asfalto' && tamanho > 95 && v.g > 3.4 && v.g < 4.6 && ladosCheios(v).length > 0 && v.estacoes.every(dentro));
  expect(peca).toBeGreaterThanOrEqual(0);
  const em = (s: number, fora: number) => ruas.ponto({ peca, s, fora });
  const rumo = (s: number) => ruas.eixo(peca, s).rumo;
  return { peca, tamanho: ruas.pecas[peca]!.tamanho, de: { ...em(14, ruas.faixa(peca, 1)), rumo: rumo(14) }, em, rumo };
}

beforeAll(async () => void (J = await jolt()), 60_000);

describe('quem dirige sozinho pela cidade', () => {
  it('sempre há vaga perto do trabalho e de casa', () => {
    for (const l of [trabalho, casa.porta]) {
      const vagas = vagasPerto(cidade, l);
      expect(vagas.length).toBeGreaterThan(4);
      expect(Math.hypot(vagas[0]!.x - l.x, vagas[0]!.z - l.z)).toBeLessThan(110);
    }
  });

  it('atravessa o centro, estaciona perto do trabalho e sai de lá sem encostar em ninguém', () => {
    const p = cidadeSolida(J, hatch91, undefined, RECORTE);
    const de = vagasPerto(cidade, { x: 0, z: 0 }, 0, 160)[0]!;
    const ida = viajar(p, de, trabalho, 16);
    expect(ida.m.fase, ida.m.porque).toBe('encostado');
    expect(ida.batidas).toBe(0);
    // chega à vaga de seta ligada, e a apaga ao encostar
    expect(ida.comSeta).toBeGreaterThan(2);
    expect(ida.comSeta).toBeLessThan(60);
    expect(p.setas.lado).toBeNull();
    expect(ida.guia).toBeGreaterThan(0);
    expect(ida.guia).toBeLessThan(0.9);
    expect(ida.torto).toBeLessThan(0.12);
    expect(ida.longe).toBeGreaterThan(15);
    const volta = viajar(p, ida.m.aqui, de, 0);
    expect(volta.m.fase, volta.m.porque).toBe('encostado');
    expect(volta.batidas).toBe(0);
    p.destruir();
  }, 240_000);

  it('sai da frente de casa, dá a volta na quadra e encosta de novo', () => {
    const [i, j] = [casa.x, casa.z].map((v) => Math.floor(v / consulta.indice.lado)) as [number, number];
    const p = cidadeSolida(J, hatch91, undefined, { i0: i - 1, j0: j - 1, i1: i + 1, j1: j + 1 });
    const longe = vagasPerto(cidade, casa.porta, 60, 170)[0]!;
    const ida = viajar(p, casa, longe, 0);
    expect(ida.m.fase, ida.m.porque).toBe('encostado');
    const volta = viajar(p, ida.m.aqui, casa.porta, 0);
    expect(volta.m.fase, volta.m.porque).toBe('encostado');
    expect(ida.batidas + volta.batidas).toBe(0);
    p.destruir();
  }, 240_000);

  it('de frente com quem vem pelo meio da rua, encosta à direita, deixa passar e segue', () => {
    const p = cidadeSolida(J, hatch91, undefined, RECORTE);
    const { tamanho, de, em, rumo } = ruaComum();
    let [s, v, sumiu, menor] = [Math.min(tamanho - 6, 70), 0, false, Infinity];
    // vem pelo meio a 5 m/s e só para se ele estiver na frente
    const vem = (m: Motorista): Vivo[] => {
      if (sumiu) return [];
      const [c, r] = [em(s, 0), rumo(s) + Math.PI];
      const [dx, dz] = [m.aqui.x - c.x, m.aqui.z - c.z];
      const [longe, lado] = [dx * Math.sin(r) + dz * Math.cos(r), Math.abs(dx * Math.cos(r) - dz * Math.sin(r))];
      menor = Math.min(menor, Math.hypot(dx, dz));
      v = longe > -3 && longe < 11 && lado < 2 ? 0 : 5;
      // é chamado sessenta vezes por segundo
      s -= v / 60;
      sumiu = s < 1;
      return deMentira(c.x, c.z, r, v);
    };
    let [ultimo, quando]: [Vivo[], number] = [[], -1];
    // o trabalho fica depois do encontro: até lá não há vaga para ele parar
    const r = viajar(p, de, trabalho, 16, (m) => {
      const agora = Math.floor(m.conta.segundos * 60);
      if (agora !== quando) [quando, ultimo] = [agora, vem(m)];
      return ultimo;
    });
    expect(sumiu).toBe(true);
    expect(r.m.fase, r.m.porque).toBe('encostado');
    expect(r.m.conta.cedeu).toBeGreaterThan(0);
    expect(r.m.conta.res).toBeLessThan(2);
    expect(r.batidas).toBe(0);
    expect(menor).toBeGreaterThan(1.9);
    p.destruir();
  }, 240_000);

  it('na fila da esquina espera a vez dele, sem dar a volta em ninguém', () => {
    const p = cidadeSolida(J, hatch91, undefined, RECORTE);
    const { peca, tamanho, de, em, rumo } = ruaComum();
    const s = tamanho - 7;
    const parado = em(s, cidade.ruas.faixa(peca, 1));
    // sair de junto de um carro parado já pede uma manobra: o que não pode é outra depois de chegar na fila
    let [chegou, voltas] = [-1, -1];
    const r = viajar(p, de, trabalho, 16, (m) => {
      if (chegou < 0 && Math.hypot(m.aqui.x - parado.x, m.aqui.z - parado.z) < 20) chegou = m.conta.manobras;
      if (m.conta.segundos > 75) {
        if (voltas < 0) voltas = m.conta.manobras - chegou;
        return [];
      }
      return deMentira(parado.x, parado.z, rumo(s), 0);
    });
    expect(chegou).toBeGreaterThanOrEqual(0);
    expect(voltas).toBe(0);
    expect(r.m.fase, r.m.porque).toBe('encostado');
    expect(r.batidas).toBe(0);
    p.destruir();
  }, 240_000);

  it('atrás de quem anda, para sem encostar quando o da frente freia de uma vez', () => {
    const p = cidadeSolida(J, hatch91, undefined, RECORTE);
    const { peca, de, em, rumo } = ruaComum();
    const fora = cidade.ruas.faixa(peca, 1);
    let [s, v, menor, quando, desde, manobras]: [number, number, number, number, number, number] = [0, 0, Infinity, -1, -1, 0];
    let ultimo: Vivo[] = [];
    const r = viajar(p, de, trabalho, 16, (m) => {
      const agora = Math.floor(m.conta.segundos * 60);
      if (desde < 0) {
        // o da frente só entra na cena quando ele já anda na rua, que sair de junto de um carro parado leva um tempo
        s = cidade.naRua(m.aqui).s + 14;
        if (m.fase !== 'rodando' || s < 38) return [];
        [desde, manobras] = [agora, m.conta.manobras];
      }
      if (agora === quando || agora - desde > 40 * 60) return agora === quando ? ultimo : [];
      quando = agora;
      // acelera até 30 km/h por cinco segundos, crava no meio da rua e fica parado ali
      v = agora - desde < 5 * 60 ? Math.min(8.3, Math.max(v, 5) + 2 / 60) : Math.max(0, v - 6 / 60);
      s += v / 60;
      const c = em(s, fora);
      // depois de esperar bastante ele dá a volta, e aí passa mesmo ao lado
      if (m.conta.manobras === manobras) menor = Math.min(menor, Math.hypot(m.aqui.x - c.x, m.aqui.z - c.z));
      return (ultimo = deMentira(c.x, c.z, rumo(s), v));
    });
    // os dois têm menos de quatro metros e meio
    expect(menor).toBeGreaterThan(4.6);
    expect(menor).toBeLessThan(9);
    expect(r.m.conta.res).toBe(0);
    expect(r.m.fase, r.m.porque).toBe('encostado');
    p.destruir();
  }, 240_000);

  it('se toca em alguma coisa dá ré e espera, em vez de ir empurrando', () => {
    const p = cidadeSolida(J, hatch91, undefined, RECORTE);
    const { peca, tamanho, de, em, rumo } = ruaComum();
    const s = 24;
    const { x, z } = em(s, cidade.ruas.faixa(peca, 1));
    // um muro que ele não vê, e que some no segundo toque
    const muro: Objeto = { nome: 'muro', forma: { tipo: 'caixa', meia: [1.2, 0.6, 0.2] }, pos: [x, consulta.altura(x, z) + 0.6, z], rot: [0, Math.sin(rumo(s) / 2), 0, Math.cos(rumo(s) / 2)] };
    p.mundo.por(muro);
    let [encostado, pior, la, antes] = [0, 0, true, 0];
    const r = viajar(p, de, em(tamanho - 8, 0), 0, (m) => {
      const longe = Math.hypot(m.aqui.x - x, m.aqui.z - z) - hatch91.comprimento / 2;
      encostado = longe < 0.5 ? encostado + m.conta.segundos - antes : 0;
      antes = m.conta.segundos;
      pior = Math.max(pior, encostado);
      if (la && m.conta.res > 1) {
        p.mundo.tirarObjeto(muro);
        la = false;
      }
      return [];
    });
    expect(la).toBe(false);
    expect(r.m.conta.res).toBe(2);
    expect(pior).toBeLessThan(5);
    expect(r.m.fase, r.m.porque).toBe('encostado');
    p.destruir();
  }, 240_000);
});
