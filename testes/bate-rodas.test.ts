import { beforeAll, describe, expect, it } from 'vitest';
import { type FichaCarro, hatch91, lumiar4 } from '../src/carros';
import type { Jolt } from '../src/fisica/jolt';
import { girar } from '../src/fisica/matematica';
import { noDesenho } from '../src/jogo/turno/sitio';
import { BARRA, BATE_RODAS } from '../src/lugares/restaurante/moveis';
import { VAGAS, centrado, vagaDe } from '../src/lugares/restaurante/vagas';
import { assentar } from '../src/mapa/objetos';
import { noMapa, visto } from '../src/mapa/vaga';
import { Ensaio, jolt } from './apoio';

const { mapa } = noDesenho();
const fichas = Object.values(import.meta.glob<Record<string, FichaCarro>>('../src/carros/**/ficha.ts', { eager: true })).flatMap((m) => Object.values(m)).concat(lumiar4, hatch91)
  // o ônibus não cabe em vaga nenhuma
  .filter((f) => f.comprimento < 6);
/** A vaga de cada barra. */
const daBarra = BATE_RODAS.map((b) => VAGAS.find(({ vaga }) => (vaga.y ?? 0) === b.y && Math.hypot(...Object.values(visto(vaga, b.x, b.z))) < vaga.comprimento / 2)!);

describe('bate-rodas', () => {
  it('o pneu sente a mesma barra que o mapa mede', () => {
    for (const { x, z, y } of BATE_RODAS) {
      expect(mapa.altura(x, z, y)).toBeCloseTo(y + BARRA.alto, 6);
      // a rampa passa a 80 cm das barras do fundo, atrás da parede, e é outra malha
      const topo = mapa.malhas().filter((m) => m.nome === 'liso').flatMap((m) => m.posicoes.flatMap((h, i) => (i % 3 === 1 && Math.hypot(m.posicoes[i - 1]! - x, m.posicoes[i + 1]! - z) < 1 && Math.abs(h - y) < 0.5 ? [h] : [])));
      expect(Math.max(...topo)).toBeCloseTo(y + BARRA.alto, 6);
    }
  });

  it('fica a coisa de 60 a 90 cm da parede do fundo da vaga', () => {
    for (const [i, b] of BATE_RODAS.entries()) {
      const { vaga } = daBarra[i]!;
      const s = [0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1].find((d) => {
        const [x, z] = noMapa({ ...vaga, x: b.x, z: b.z }, BARRA.grossura - d, 0);
        return mapa.fixosPerto(x, z, 0.5).some((o) => (o.nome === 'muro' || o.nome === 'parede' || o.nome === 'mureta') && o.forma.tipo === 'caixa' && Math.abs(x - o.pos[0]) <= o.forma.meia[0] && Math.abs(z - o.pos[2]) <= o.forma.meia[2] && Math.abs(b.y + 0.5 - o.pos[1]) <= o.forma.meia[1]);
      });
      expect([daBarra[i]!.id, s]).toEqual([daBarra[i]!.id, expect.any(Number)]);
      expect(s).toBeGreaterThan(0.6);
    }
  });

  it('nenhum carro parado no meio da vaga, de ré, encosta nela', () => {
    for (const f of fichas) {
      for (const { id, vaga } of daBarra) {
        const p = centrado(vaga, f);
        const b = BATE_RODAS[daBarra.findIndex((v) => v.id === id)]!;
        const eixo = -visto(p, b.x, b.z).frente - f.entreEixos / 2 - (BARRA.grossura - BARRA.face);
        expect(eixo - Math.sqrt(f.raioRoda ** 2 - (f.raioRoda - BARRA.alto) ** 2), `${f.id} na ${id}`).toBeGreaterThan(0.05);
        // e o planejador concorda
        const [x, z] = noMapa(p, -f.entreEixos / 2, f.bitolaTraseira / 2);
        expect(mapa.rodavel(x, z, vaga.y), `${f.id} na ${id}`).toBe(true);
      }
    }
  });

  describe('com o carro de verdade', () => {
    let J: Jolt;
    beforeAll(async () => void (J = await jolt()));

    it.each([hatch91, lumiar4].map((f) => [f.id, f] as const))('%s de ré para nela sem acelerar e sobe se insistir', (_n, f) => {
      const { vaga } = vagaDe('19');
      const b = BATE_RODAS[daBarra.findIndex((v) => v.id === '19')]!;
      const [x, z] = noMapa(centrado(vaga, f), 0.4, 0);
      const { pos, rot } = assentar(f, x, z, vaga.rumo, (a, c) => mapa.altura(a, c, 0));
      const e = new Ensaio(J, [...mapa.malhas()], [...mapa.fixos], pos, rot, f);
      /** Folga do pneu de trás até a barra, na altura do topo dela, e quanto ele está fora do chão. */
      const ler = () => {
        const foto = e.carro.foto();
        const c = girar(foto.rot, foto.rodas[2]!.centro);
        const [rx, ry, rz] = [foto.pos[0] + c[0], foto.pos[1] + c[1], foto.pos[2] + c[2]];
        const { frente } = visto({ x: b.x, z: b.z, rumo: vaga.rumo }, rx, rz);
        return { falta: frente - (BARRA.grossura - BARRA.face) - Math.sqrt(f.raioRoda ** 2 - (f.raioRoda - BARRA.alto) ** 2), alta: ry - f.raioRoda };
      };
      e.rodar(1, { marcha: 'P', freioMao: 1 });
      e.rodar(8, { marcha: 'R', freioMao: 0 });
      const parado = ler();
      console.log(`${f.id} em marcha lenta: falta ${(parado.falta * 100).toFixed(1)} cm, roda a ${(parado.alta * 100).toFixed(1)} cm, ${(e.carro.velocidade * 3.6).toFixed(2)} km/h`);
      expect(Math.abs(parado.falta)).toBeLessThan(0.03);
      expect(parado.alta).toBeLessThan(0.03);
      expect(Math.abs(e.carro.velocidade)).toBeLessThan(0.02);
      let alta = 0;
      let pe = 0;
      e.rodar(6, {}, () => {
        const agora = ler().alta;
        alta = Math.max(alta, agora);
        pe = Math.min(0.8, pe + 0.0006);
        Object.assign(e.carro.pedais, alta > 0.06 ? { acelerador: 0, freio: 1 } : { acelerador: pe });
      });
      console.log(`${f.id} insistindo: roda a ${(alta * 100).toFixed(1)} cm com ${(pe * 100).toFixed(0)}% do pedal, toques ${e.toques}`);
      expect(alta).toBeGreaterThan(0.06);
      e.fim();
    });
  });
});
