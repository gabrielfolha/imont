/** Catálogo de rodas. Todas servem em qualquer carro: o pneu acompanha a ficha. */
import type { BufferGeometry } from 'three';
import { arredondar, Malha, Perfil, faixa, misturar, suave } from '../comum/malha';
import type { Mapa, P2, P3 } from '../comum/malha';
import { T, TOTAL_TINTAS } from '../comum/materiais';
import { simplificar } from '../comum/simplificar';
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

const GRAU = Math.PI / 180;

/** Face da roda aberta num plano: u anda no ângulo, r é o raio, e `x` dá a altura da face. */
const face = (A: number, x: (f: number) => number): Mapa => ({
  sinal: 1,
  p(u, r): P3 {
    const a = u / (0.6 * A);
    return [x(r / A), r * Math.sin(a), r * Math.cos(a)];
  },
});
/** Ponto [graus, fração do raio, raio do canto] para o plano da face, no setor que começa em `g0`. */
const naFace = (A: number, g0: number) => ([g, f, r]: readonly number[]) => [(g0 + g!) * GRAU * 0.6 * A, f! * A, r] as const;

/**
 * Cata-vento: cinco pás dobradas em bumerangue, largas na borda e finas junto do cubo,
 * usinadas por cima de um prato preto com duas janelas por pá.
 */
const cataVento: DesenhoRoda = {
  id: 'cata-vento',
  nome: 'Cata-vento 18',
  aro: (r) => (r < 0.3 ? 16 : r < 0.33 ? 17 : 18),
  construir(m, med) {
    const w = med.largura / 2;
    construirAro(m, med, T.ligaDiamante, T.ligaPreta, med.aro * 0.74);
    const A = med.aro - 0.006;
    const alta = (f: number) => w * misturar(0.55, 0.74, suave((f - 0.2) / 0.95));
    const pas = face(A, alta);
    const prato = face(A, (f) => alta(f) - misturar(0.003, 0.017, suave((f - 0.28) / 0.4)));
    const setor = 72;
    for (let i = 0; i < 5; i++) {
      const P = naFace(A, i * setor);
      const us = [24, 48].map((g) => P([g, 1])[0]);
      const canto = m.leve ? 0 : 2;
      const janelas = [
        [[16, 0.53, 0.02], [10.5, 0.9, 0.012], [25.5, 0.925, 0.012], [33, 0.66, 0.03], [34.5, 0.42, 0.02]],
        [[53.5, 0.52, 0.012], [50, 0.93, 0.01], [61.5, 0.93, 0.01], [64.5, 0.58, 0.02]],
      ].map((j) => arredondar(j.map(P), 0, canto));
      m.tinta(T.ligaPreta, 0.9);
      m.painel(prato, [[0, 0.2], [0, 1.02], [72, 1.02], [72, 0.2]].map(P).map(([u, r]): P2 => [u, r]), { us, vs: m.leve ? [] : [0.5 * A], furos: janelas });
      if (!m.leve) for (const j of janelas) m.beirada(prato, j, [[0, 0], [0.004, 0.022]], { paraDentro: true });
      // da ponta larga da primeira pá, pela dobra junto do cubo, até a ponta da segunda
      const pa = arredondar(
        [[6.4, 1], [2.4, 0.7, 0.06], [9.5, 0.45, 0.04], [25, 0.345], [47, 0.315, 0.005], [42.5, 0.5, 0.04], [37.6, 0.765, 0.06], [33, 1], [46.4, 1], [49, 0.71, 0.05], [54.5, 0.46, 0.04], [68, 0.245, 0.004], [30, 0.262], [6, 0.385, 0.04], [-5.4, 0.7, 0.06], [-7.6, 1]].map(P),
        0, canto,
      );
      m.tinta(T.ligaDiamante);
      m.painel(pas, pa, { us: [], vs: m.leve ? [] : [0.45 * A, 0.7 * A] });
      m.tinta(T.ligaPreta, 0.9);
      if (!m.leve) m.beirada(pas, pa, [[0, 0], [0.0022, 0.019]], { escurecer: false, parado: (a, b) => a[1] > A * 0.999 && b[1] > A * 0.999 });
    }
    construirMiolo(m, w * 0.555, 0.235 * med.aro, 5, T.ligaPreta, T.ligaPreta);
    if (m.leve) return;
    m.tinta(T.ligaDiamante);
    m.torno([[0.0275, w * 0.555 + 0.001], [0.0305, w * 0.555 + 0.003], [0.0335, w * 0.555 + 0.001]], 18, { fora: [1, 0, 0], limiar: 20 });
  },
};

/**
 * Aro grande escuro: cinco raios usinados com um gancho junto do cubo, que desenham os cinco V.
 * Entre um e outro, janela, lâmina de carbono nervurada e uma segunda janela em folha.
 */
const diamante: DesenhoRoda = {
  id: 'diamante',
  nome: 'Diamante 19',
  aro: (r) => (r < 0.3 ? 17 : r < 0.33 ? 18 : 19),
  construir(m, med) {
    const w = med.largura / 2;
    construirAro(m, med, T.ligaDiamante, T.ligaPreta, med.aro * 0.74);
    const A = med.aro - 0.006;
    const alta = (f: number) => w * misturar(0.52, 0.75, suave((f - 0.15) / 0.95));
    const raios = face(A, alta);
    const prato = face(A, (f) => alta(f) - misturar(0.002, 0.007, suave((f - 0.25) / 0.3)));
    for (let i = 0; i < 5; i++) {
      const P = naFace(A, i * 72);
      const us = [24, 48].map((g) => P([g, 1])[0]);
      const canto = m.leve ? 0 : 2;
      const janelas = [
        [[13, 0.47, 0.012], [5.6, 0.92, 0.008], [24, 0.955, 0.012], [21, 0.53, 0.015]],
        [[41, 0.47, 0.02], [44, 0.74], [46.5, 0.93, 0.01], [53.5, 0.89, 0.012], [60, 0.6, 0.03], [53, 0.39, 0.02]],
      ].map((j) => arredondar(j.map(P), 0, canto));
      m.tinta(T.ligaPreta, 0.9);
      m.painel(prato, [[0, 0.2], [0, 1.02], [72, 1.02], [72, 0.2]].map(P).map(([u, r]): P2 => [u, r]), { us, vs: m.leve ? [] : [0.5 * A], furos: janelas });
      if (!m.leve) for (const j of janelas) m.beirada(prato, j, [[0, 0], [0.004, 0.022]], { paraDentro: true });
      // raio usinado com o gancho do V
      const raio = arredondar([[-3.4, 1], [3.6, 1], [2.6, 0.62], [11, 0.335, 0.004], [27, 0.43, 0.003], [31, 0.405, 0.003], [12, 0.265, 0.008], [-8, 0.29, 0.004], [-3.6, 0.62]].map(P), 0, canto);
      m.tinta(T.ligaDiamante);
      m.painel(raios, raio, { us: [], vs: m.leve ? [] : [0.62 * A] });
      m.tinta(T.ligaPreta, 0.9);
      if (!m.leve) m.beirada(raios, raio, [[0, 0], [0.0024, 0.011]], { escurecer: false, parado: (a, b) => a[1] > A * 0.999 && b[1] > A * 0.999 });
      // lâmina de carbono: nervuras atravessadas, em dois tons
      const n = m.leve ? 1 : 11;
      const em = (f: number, k: number): P3 => {
        const g = misturar(misturar(22.5, 25.5, (f - 0.5) / 0.47), misturar(31, 45.5, (f - 0.5) / 0.47), k);
        const [u, r] = P([g, f]);
        const q = raios.p(u, r);
        return [q[0] - 0.0015 - 0.004 * (1 - 4 * (k - 0.5) ** 2 * 0.5), q[1], q[2]];
      };
      for (let j = 0; j < n; j++) {
        const [f0, f1] = [misturar(0.5, 0.97, j / n), misturar(0.5, 0.97, (j + 1) / n)];
        m.tinta(j % 2 ? T.carbono : T.carbonoClaro, 0.95);
        m.grade([f0, f1].map((f) => [0, 0.5, 1].map((k): P3 => { const q = em(f, k); return [q[0] + (j % 2 ? -0.0012 : 0.0012), q[1], q[2]]; })), { fora: [1, 0, 0], limiar: 60 });
      }
    }
    construirMiolo(m, w * 0.53, 0.235 * med.aro, 5, T.ligaPreta, T.ligaPreta);
    if (m.leve) return;
    // moldura serrilhada em volta da tampinha
    m.tinta(T.ligaDiamante);
    const x = w * 0.53;
    m.torno([[0.0275, x + 0.001], [0.0305, x + 0.0035], [0.0335, x + 0.001]], 20, { fora: [1, 0, 0], limiar: 20, raio: (i, j) => (j && i % 2 ? -0.0016 : 0) });
  },
};

/** As de fábrica de cada carro, em `src/carros/<id>/rodas.ts`. As do ônibus são duplas e só servem nele. */
const deFabrica = Object.values(import.meta.glob<{ rodasNovas?: readonly DesenhoRoda[] }>(['../*/rodas.ts', '!../onibus/rodas.ts'], { eager: true })).flatMap((m) => m.rodasNovas ?? []);

export const rodas: readonly DesenhoRoda[] = [acoCalota, ligaNove, diamante, cataVento, ...deFabrica];

/** Triângulos de uma roda de carro parado. */
const ALVO_PARADA = 670;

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
    if (leve) simplificar([{ malha: m, peso: () => 1, brilho: 0.006 }], ALVO_PARADA, { miudeza: 0 });
    g = m.geometria();
    g.name = id;
    prontas.set(chave, g);
  }
  return g;
}
