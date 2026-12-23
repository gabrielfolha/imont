/** Catálogo de rodas. Todas servem em qualquer carro: o pneu acompanha a ficha. */
import type { BufferGeometry } from 'three';
import { Malha, Perfil, faixa, misturar, suave } from '../comum/malha';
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

/** Liga de fábrica do Lumiar 4: nove raios finos, levemente curvos, prata. */
const ligaNove: DesenhoRoda = {
  id: 'liga-nove',
  nome: 'Liga nove raios',
  aro: (r) => (r < 0.3 ? 14 : r < 0.33 ? 16 : 17),
  construir(m, med) {
    const w = med.largura / 2;
    construirAro(m, med, T.liga, T.ligaSombra, med.aro * 0.68);
    const A = med.aro - 0.007;
    const n = 9;
    for (let i = 0; i < n; i++) {
      const s = (f: number, frente: number, x: number, e: number, giro: number): Raio => ({ r: A * f, frente: frente * med.aro, fundo: frente * med.aro * 1.3, x: w * x, e, giro });
      construirRaio(
        m,
        (i / n) * Math.PI * 2,
        [s(0.2, 0.062, 0.57, 0.03, -0.03), s(0.36, 0.05, 0.6, 0.03, 0.0), s(0.55, 0.049, 0.64, 0.027, 0.05), s(0.75, 0.06, 0.68, 0.022, 0.115), s(0.91, 0.084, 0.71, 0.017, 0.175), s(1.0, 0.115, 0.72, 0.012, 0.21)],
        T.liga,
        T.liga,
        0.0035,
      );
    }
    construirMiolo(m, w * 0.585, 0.29 * med.aro, 4, T.liga, T.ligaSombra);
  },
};

/** Aro grande escuro: cinco pares de raios em V torcidos, borda usinada e lâmina de carbono dentro de cada V. */
const diamante: DesenhoRoda = {
  id: 'diamante',
  nome: 'Diamante 19',
  aro: (r) => (r < 0.3 ? 17 : r < 0.33 ? 18 : 19),
  construir(m, med) {
    const w = med.largura / 2;
    construirAro(m, med, T.ligaDiamante, T.ligaPreta, med.aro * 0.74);
    const A = med.aro - 0.007;
    const n = 5;
    // meia abertura do V e torção, por fração do raio
    const abre = (f: number) => 0.13 + 0.235 * Math.max(0, f - 0.22) ** 0.85;
    const torce = (f: number) => 0.2 * Math.max(0, f - 0.25) ** 1.4;
    const altura = (f: number) => misturar(0.5, 0.74, suave((f - 0.15) / 0.95));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      for (const l of [-1, 1]) {
        const s = (f: number, frente: number, e: number): Raio => ({ r: A * f, frente: frente * med.aro, fundo: frente * med.aro * 1.6 + 0.003, x: w * altura(f), e, giro: l * abre(f) + torce(f) });
        construirRaio(m, a, [s(0.19, 0.04, 0.034), s(0.34, 0.03, 0.036), s(0.55, 0.027, 0.034), s(0.76, 0.029, 0.03), s(0.92, 0.036, 0.022), s(1.0, 0.045, 0.014)], T.ligaDiamante, T.ligaPreta, 0.0028);
      }
      // lâmina: trama de quadrados alternados, um pouco abaixo da face dos raios
      const fs = faixa(0.34, 0.965, m.leve ? 2 : 7);
      const ks = faixa(-1, 1, m.leve ? 1 : 3);
      const em = (f: number, k: number): P3 => {
        const g = a + torce(f) + k * (abre(f) - (0.025 * med.aro) / (A * f));
        return [w * altura(f) - 0.0085 - 0.003 * (1 - k * k), A * f * Math.sin(g), A * f * Math.cos(g)];
      };
      for (let u = 0; u < fs.length - 1; u++)
        for (let v = 0; v < ks.length - 1; v++) {
          m.tinta((u + v) % 2 ? T.carbono : T.carbonoClaro, 0.95);
          m.grade([[em(fs[u]!, ks[v]!), em(fs[u]!, ks[v + 1]!)], [em(fs[u + 1]!, ks[v]!), em(fs[u + 1]!, ks[v + 1]!)]], { fora: [1, 0, 0], limiar: 60 });
        }
    }
    construirMiolo(m, w * 0.51, 0.27 * med.aro, 5, T.ligaPreta, T.ligaPreta);
    // moldura serrilhada em volta da tampinha
    m.tinta(T.ligaDiamante);
    const x = w * 0.51;
    const dentes = m.leve ? 10 : 20;
    m.torno([[0.0275, x + 0.001], [0.0305, x + 0.0035], [0.0335, x + 0.001]], dentes * 2, { fora: [1, 0, 0], limiar: 20, raio: (i, j) => (j && i % 2 ? -0.0016 : 0) });
  },
};

/** As de fábrica de cada carro, em `src/carros/<id>/rodas.ts`. As do ônibus são duplas e só servem nele. */
const deFabrica = Object.values(import.meta.glob<{ rodasNovas?: readonly DesenhoRoda[] }>(['../*/rodas.ts', '!../onibus/rodas.ts'], { eager: true })).flatMap((m) => m.rodasNovas ?? []);

export const rodas: readonly DesenhoRoda[] = [acoCalota, ligaNove, diamante, ...deFabrica];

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
    g.name = id;
    prontas.set(chave, g);
  }
  return g;
}
