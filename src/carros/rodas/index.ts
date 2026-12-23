/** Catálogo de rodas. Todas servem em qualquer carro: o pneu acompanha a ficha. */
import type { BufferGeometry } from 'three';
import { Malha, Perfil, faixa } from '../comum/malha';
import type { Mapa, P2, P3 } from '../comum/malha';
import { T, TOTAL_TINTAS } from '../comum/materiais';
import { construirAro, construirMiolo, construirPneu, construirRaio, raioAro } from './pneu';
import type { MedidaRoda, Raio } from './pneu';

export interface DesenhoRoda {
  id: string;
  /** Nome que aparece na garagem. */
  nome: string;
  /** Diâmetro do aro em polegadas, para um pneu desse raio. */
  aro(raioPneu: number): number;
  construir(m: Malha, medida: MedidaRoda): void;
}

/** Roda de aço com calota: prato côncavo, doze janelas em trapézio e copo central. */
const acoCalota: DesenhoRoda = {
  id: 'aco-calota',
  nome: 'Aço com calota',
  aro: (r) => (r < 0.3 ? 13 : r < 0.33 ? 15 : 16),
  construir(m, med) {
    const k = med.aro / 0.169;
    const w = med.largura / 2;
    construirAro(m, med, T.aco, T.acoPreto, med.aro * 0.72);
    m.tinta(T.calotaEscura, 0.25);
    m.torno([[med.aro - 0.006, w * 0.5], [0.08, w * 0.45], [0.02, w * 0.45]], 24, { fora: [1, 0, 0] });
    const altura = new Perfil([
      [0, 0.07, 0], [0.03, 0.0695, 0.004], [0.036, 0.0605, 0.004], [0.066, 0.0565, 0.01], [0.088, 0.0625, 0.008], [0.145, 0.063, 0.01], [0.1665, 0.053, 0],
    ]);
    const x = (r: number) => (altura.em(r) - 0.053) * k + w * 0.62;
    const R0 = 0.115;
    const calota: Mapa = {
      sinal: 1,
      p(u, r): P3 {
        const a = u / R0;
        return [x(r), r * k * Math.sin(a), r * k * Math.cos(a)];
      },
    };
    const setores = 12;
    const meio = (Math.PI / setores) * R0;
    m.tinta(T.calota);
    for (let i = 0; i < setores; i++) {
      const c = 2 * i * meio;
      const janela: P2[] = ([[-0.5, 0.0965], [-0.42, 0.0935], [0.42, 0.0935], [0.5, 0.0965], [0.56, 0.1355], [0.48, 0.139], [-0.48, 0.139], [-0.56, 0.1355]] as P2[]).map(([f, r]) => [c + f * meio, r]);
      m.painel(calota, [[c - meio, 0.066], [c + meio, 0.066], [c + meio, 0.1665], [c - meio, 0.1665]], { us: [c], vs: [0.08, 0.088, 0.096, 0.142, 0.155], furos: [janela], borda: null });
      m.beirada(calota, janela, [[0, 0], [0.0018, 0.0016], [0.0025, 0.014]], { paraDentro: true });
    }
    m.torno([0.0001, 0.026, 0.0285, 0.0315, 0.034, 0.038, 0.05, 0.066].map((r): P2 => [r * k, x(r)]), 24, { limiar: 60, fora: [1, 0, 0] });
    const hex = (r: number, d: number) => faixa(0, 1, 6).slice(0, 6).map((q): P3 => [x(0) + d, r * Math.sin(q * 6.28318), r * Math.cos(q * 6.28318)]);
    m.tinta(T.calotaEscura);
    m.tampa(hex(0.018, 0.0005), [1, 0, 0]);
    m.tinta(T.calota);
    m.tampa(hex(0.0125, 0.0009), [1, 0, 0]);
    m.tinta(T.borracha);
    m.tubo([[w * 0.55, med.aro - 0.024, 0.02], [w * 0.76, med.aro - 0.03, 0.019]], 0.0035, 6, { tampa: true });
  },
};

/** Liga de fábrica do Lumiar 4: sete raios simples, levemente côncavos, prata. */
const ligaSete: DesenhoRoda = {
  id: 'liga-sete',
  nome: 'Liga sete raios',
  aro: (r) => (r < 0.3 ? 14 : r < 0.33 ? 16 : 17),
  construir(m, med) {
    const w = med.largura / 2;
    construirAro(m, med, T.liga, T.ligaSombra, med.aro * 0.68);
    const A = med.aro - 0.007;
    const n = 7;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const s = (f: number, frente: number, x: number, e: number): Raio => ({ r: A * f, frente: frente * med.aro, fundo: frente * med.aro * 1.25, x: w * x, e });
      construirRaio(m, a, [s(0.2, 0.1, 0.56, 0.03), s(0.34, 0.088, 0.55, 0.032), s(0.55, 0.083, 0.57, 0.03), s(0.78, 0.098, 0.63, 0.026), s(0.93, 0.13, 0.69, 0.02), s(1.0, 0.165, 0.71, 0.014)], T.liga, T.liga, 0.004);
    }
    construirMiolo(m, w * 0.57, 0.3 * med.aro, 4, T.liga, T.ligaSombra);
  },
};

/** Aro grande escuro com face diamantada: cinco pares de raios que se abrem perto do aro. */
const diamante: DesenhoRoda = {
  id: 'diamante',
  nome: 'Diamante 19',
  aro: (r) => (r < 0.3 ? 17 : r < 0.33 ? 18 : 19),
  construir(m, med) {
    const w = med.largura / 2;
    construirAro(m, med, T.ligaDiamante, T.ligaPreta, med.aro * 0.74);
    const A = med.aro - 0.007;
    const n = 5;
    for (let i = 0; i < n; i++)
      for (const l of [-1, 1]) {
        const a = (i / n) * Math.PI * 2;
        const s = (f: number, frente: number, x: number, e: number, giro: number): Raio => ({ r: A * f, frente: frente * med.aro, fundo: frente * med.aro * 1.5 + 0.002, x: w * x, e, giro: l * giro });
        construirRaio(
          m,
          a,
          [s(0.2, 0.07, 0.5, 0.034, 0.33), s(0.36, 0.05, 0.52, 0.036, 0.2), s(0.6, 0.042, 0.58, 0.034, 0.165), s(0.82, 0.045, 0.67, 0.028, 0.2), s(1.0, 0.055, 0.75, 0.016, 0.255)],
          T.ligaDiamante,
          T.ligaPreta,
          0.0025,
        );
      }
    construirMiolo(m, w * 0.51, 0.29 * med.aro, 5, T.ligaPreta, T.ligaPreta);
  },
};

export const rodas: readonly DesenhoRoda[] = [acoCalota, ligaSete, diamante];

const prontas = new Map<string, BufferGeometry>();

/** Geometria da roda completa (pneu, aro e disco), repartida entre todos os carros. */
export function geometriaRoda(id: string, raio: number, largura: number, leve = false): BufferGeometry {
  const d = rodas.find((r) => r.id === id);
  if (!d) throw new Error(`Roda desconhecida: ${id}`);
  const chave = `${id}|${raio}|${largura}|${leve}`;
  let g = prontas.get(chave);
  if (!g) {
    const m = new Malha('paleta', TOTAL_TINTAS, false, leve);
    const med: MedidaRoda = { raio, largura, aro: raioAro(d.aro(raio), raio) };
    construirPneu(m, med);
    d.construir(m, med);
    g = m.geometria();
    prontas.set(chave, g);
  }
  return g;
}
