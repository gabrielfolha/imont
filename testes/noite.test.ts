import { type Light, Quaternion, Scene, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { hatch91 } from '../src/carros';
import { LuzesAoLonge } from '../src/noite/ao-longe';
import { LuzDosCarros, lampadas } from '../src/noite/carros';
import { SEMPRE, apagaEm, luzDaLoja } from '../src/noite/horarios';
import { JANELAS, janelaAcesa, numeroDaJanela } from '../src/noite/janelas';
import { LuzesDasLojas, luzesDasPecas } from '../src/noite/lojas';
import { CABEM, Noite } from '../src/noite/noite';
import { acendeEm, luzDaVia, quantoAceso } from '../src/noite/poste-aceso';
import { relogio } from '../src/noite/relogio';
import { detalharBloco } from '../src/real/gerar';
import { erguerMarcos } from '../src/marcos/bloco';
import { gerar, lerCidade } from './apoio-real';

const lugares = Array.from({ length: 4000 }, (_, k) => [((k * 37.7) % 900) - 450, ((k * 91.3) % 700) - 350] as const);
const parte = <T>(l: readonly T[], sim: (v: T) => boolean) => l.filter(sim).length / l.length;

describe('os postes', () => {
  it('de dia nenhum está aceso; às 19h20 todos já acenderam, menos os queimados', () => {
    const acesos = (minuto: number) => parte(lugares, ([x, z]) => quantoAceso(acendeEm(x, z, 'led'), 'led', minuto) > 0);
    expect(acesos(900)).toBe(0);
    expect(acesos(1130)).toBe(0);
    expect(acesos(1144)).toBeGreaterThan(0.3);
    expect(acesos(1144)).toBeLessThan(0.7);
    expect(acesos(1160)).toBeGreaterThan(0.96);
    expect(acesos(1160)).toBeLessThan(1);
    expect(acesos(1620)).toBe(acesos(1160));
  });

  it('na avenida nenhum está queimado, e o mesmo poste dá sempre o mesmo', () => {
    expect(parte(lugares, ([x, z]) => acendeEm(x, z, 'led', true).forca === 0)).toBe(0);
    for (const [x, z] of lugares.slice(0, 50)) expect(acendeEm(x, z, 'sodio')).toEqual(acendeEm(x, z, 'sodio'));
  });

  it('a de sódio esquenta aos poucos, e a de LED acende na hora', () => {
    const [sodio, led] = [acendeEm(12, 34, 'sodio'), acendeEm(12, 34, 'led')];
    expect(quantoAceso(sodio, 'sodio', sodio.as + 1)).toBeLessThan(sodio.forca * 0.5);
    expect(quantoAceso(led, 'led', led.as + 1)).toBe(led.forca);
  });

  it('avenida e centro são de LED; no bairro ainda há rua inteira de sódio', () => {
    expect(luzDaVia({ tipo: 'avenida' }, 40, false)).toBe('led');
    expect(luzDaVia({ tipo: 'rua' }, 40, true)).toBe('led');
    const ruas = Array.from({ length: 1000 }, (_, k) => luzDaVia({ tipo: 'rua' }, k, false));
    expect(parte(ruas, (l) => l === 'sodio')).toBeGreaterThan(0.25);
    expect(parte(ruas, (l) => l === 'sodio')).toBeLessThan(0.55);
  });
});

describe('as janelas', () => {
  const numeros = Array.from({ length: JANELAS }, (_, k) => (k + 0.5) / JANELAS);
  const acesas = (minuto: number) => parte(numeros, (n) => janelaAcesa(n, minuto));

  it('muitas às oito, menos às onze, poucas depois da meia-noite e nenhuma de dia', () => {
    expect(acesas(900)).toBe(0);
    expect(acesas(1200)).toBeGreaterThan(0.45);
    expect(acesas(1200)).toBeLessThan(0.65);
    expect(acesas(1380)).toBeLessThan(acesas(1260));
    expect(acesas(1470)).toBeGreaterThan(0.02);
    expect(acesas(1470)).toBeLessThan(0.16);
  });

  it('cada uma acende uma vez e apaga uma vez na noite', () => {
    for (const n of numeros) {
      let trocas = 0;
      for (let m = 1000; m < 1620; m++) if (janelaAcesa(n, m) !== janelaAcesa(n, m + 1)) trocas++;
      expect(trocas).toBeLessThanOrEqual(2);
    }
  });

  it('o número sai do lugar: o mesmo de qualquer base em que se desenhe, e a folha do lado acende junto', () => {
    const daRua = (x: number, z: number) => [100 + x, 50 + z] as const;
    const deOutraPonta = (x: number, z: number) => [94 + x, 50 + z] as const;
    expect(numeroDaJanela(daRua, 2, 4.2)).toBe(numeroDaJanela(deOutraPonta, 8, 4.2));
    const varios = new Set(Array.from({ length: 200 }, (_, k) => numeroDaJanela(daRua, k * 3.3, 4.2)));
    expect(varios.size).toBeGreaterThan(110);
    for (const n of varios) expect(n >= 1 && n <= JANELAS).toBe(true);
  });
});

describe('os comércios', () => {
  const sortes = Array.from({ length: 500 }, (_, k) => (k * 0.61803) % 1);
  const abertos = (tipo: Parameters<typeof apagaEm>[0], minuto: number) => parte(sortes, (s) => luzDaLoja(apagaEm(tipo, s), minuto) === 1);

  it('às 19h30 quase tudo está aceso, e à meia-noite e meia só quem vira a noite', () => {
    for (const tipo of ['farmacia', 'posto', 'mercado', 'restaurante', 'hospital'] as const) expect(abertos(tipo, 1170)).toBe(1);
    expect(abertos('roupa', 1170)).toBeGreaterThan(0.6);
    expect(abertos('roupa', 1470)).toBe(0);
    expect(abertos('mercado', 1470)).toBe(0);
    expect(abertos('farmacia', 1470)).toBeGreaterThan(0.2);
    expect(abertos('farmacia', 1470)).toBeLessThan(0.45);
    expect(abertos('posto', 1470)).toBe(1);
    expect(apagaEm('hospital', 0.5)).toBe(SEMPRE);
  });

  it('fechado, um terço deixa uma luz fraca acesa', () => {
    const fracas = parte(sortes, (s) => luzDaLoja(apagaEm('roupa', s), 1470) > 0.1);
    expect(fracas).toBeGreaterThan(0.2);
    expect(fracas).toBeLessThan(0.5);
  });

  it('os lampiões da praça clareiam o chão dela, com a lâmpada na altura da lanterna', () => {
    const { lado } = lerCidade().indice;
    const [i, j] = [Math.floor(131 / lado), Math.floor(81 / lado)];
    const praca = [-1, 0, 1].flatMap((a) => [-1, 0, 1].flatMap((b) => luzesDasPecas(erguerMarcos(i + a, j + b, lado, () => 0, false).pecas, (i + a) * lado, (j + b) * lado)));
    const deles = praca.filter((l) => l.alto && Math.abs(l.y) < 0.5 && Math.hypot(l.x - 131.6, l.z - 81.1) < 90);
    expect(deles.length).toBeGreaterThan(18);
    expect(deles.some((l) => Math.hypot(l.x - 131.6, l.z - 81.1) < 0.5)).toBe(true);
    for (const l of deles) expect(l.alto! + l.y).toBeCloseTo(3.7, 0);
  }, 60_000);

  it('vitrine e lâmpada de um bloco do centro viram luz na calçada, sempre finita e dentro da conta', () => {
    const cidade = lerCidade();
    const { lado } = cidade.indice;
    const lojas = new LuzesDasLojas();
    for (const k of cidade.indice.blocos.slice(0, 4)) {
      const [i, j] = k.split('_').map(Number) as [number, number];
      const vizinhos = [...cidade.blocos.values()].filter((b) => Math.abs(b.i - i) <= 1 && Math.abs(b.j - j) <= 1);
      const [longe, perto] = [gerar(cidade, i, j), detalharBloco(i, j, lado, vizinhos, cidade.relevo.altura)];
      const antes = performance.now();
      const [a, b] = [luzesDasPecas(longe.comercio, longe.x0, longe.z0), luzesDasPecas(perto.comercio, i * lado, j * lado)];
      const ms = performance.now() - antes;
      const maior = Math.max(0, ...b.map((l) => b.filter((q) => Math.abs(q.x - l.x) < 112 && Math.abs(q.z - l.z) < 112).length));
      console.log(k, `${a.length} luzes de longe, ${b.length} de perto, ${maior} na mesma janela, ${ms.toFixed(1)} ms`);
      expect(a.length).toBeGreaterThan(0);
      expect(b.length).toBeGreaterThanOrEqual(a.length * 0.8);
      for (const l of b) {
        for (const v of [l.x, l.y, l.z, l.dx, l.dz, l.comprido, l.largo, ...l.cor, l.apaga]) expect(Number.isFinite(v)).toBe(true);
        expect(l.x).toBeGreaterThan(i * lado - 60);
        expect(l.x).toBeLessThan((i + 1) * lado + 60);
      }
      lojas.por(k, perto.comercio, i * lado, j * lado);
    }
    expect([...lojas.todas()].length).toBeGreaterThan(20);
    const { versao } = lojas;
    lojas.tirar(cidade.indice.blocos[0]!);
    expect(lojas.versao).toBe(versao + 1);
  }, 60_000);
});

describe('a conta não cresce com a cidade', () => {
  it('a noite inteira não põe nenhuma luz do Three na cena', () => {
    const cena = new Scene();
    const noite = new Noite(cena, { versao: 0, emPe: () => [], lojas: new LuzesDasLojas() }, { versao: 0, mexidos: new Map() });
    let luzes = 0;
    cena.traverse((o) => void (luzes += Number(!!(o as Light).isLight)));
    expect(luzes).toBe(0);
    // o clarão dos postes, o dos lampiões, o dos carros e as ruas de longe
    expect(cena.children.length).toBe(4);
    expect(noite.quantos).toEqual({ postes: 0, lojas: 0, longe: 0 });
    expect(CABEM.postes).toBeGreaterThan(1000);
  });

  it('os postes de longe são pontos numa malha só, e cabem', () => {
    const longe = new LuzesAoLonge();
    const vias = [...lerCidade().blocos.values()].flatMap((b) => b.vias);
    for (const _ of longe.espalhar(vias));
    const metros = vias.filter((v) => v.tipo !== 'rodovia' && v.tipo !== 'servico').reduce((s, v) => s + v.estacoes.at(-1)!.s - v.estacoes[0]!.s, 0);
    expect(longe.quantos).toBeGreaterThan(metros / 70);
    expect(longe.quantos).toBeLessThan(metros / 28);
  });

  it('carro demais não estoura a lista, e cada quadro começa do zero', () => {
    relogio.noite.value = 1;
    const luz = new LuzDosCarros();
    const luzes = lampadas({ freio: 0.4, re: 0 });
    for (let k = 0; k < 200; k++) luz.por(new Vector3(k, 0, 0), new Quaternion(), hatch91, luzes);
    luz.enviar();
    const cheio = luz.noChao.instanceCount;
    expect(cheio).toBe(72 * 2);
    luz.por(new Vector3(), new Quaternion(), hatch91, luzes);
    luz.enviar();
    expect(luz.noChao.instanceCount).toBe(2);
    luz.enviar();
    expect(luz.clarao.visible).toBe(false);
    relogio.noite.value = 0;
  });
});
