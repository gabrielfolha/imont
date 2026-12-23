/** Roda de fábrica do Trilha Norte, no formato do catálogo. */
import type { BufferGeometry } from 'three';
import { Malha, arredondar, faixa, misturar, suave } from '../comum/malha';
import type { Mapa, P2, P3 } from '../comum/malha';
import { T, TOTAL_TINTAS } from '../comum/materiais';
import type { DesenhoRoda } from '../rodas';
import { construirAro, raioAro } from '../rodas/pneu';

const GOMO = (2 * Math.PI) / 5;

/**
 * Liga de 19 com face usinada: cinco pares de raios paralelos, um de cada lado do parafuso,
 * e entre eles um grampo fechado que nasce na borda e para antes do miolo.
 * A face é uma chapa só, recortada; as paredes dos vãos são pretas.
 */
const paresUsinados: DesenhoRoda = {
  id: 'pares-usinados',
  nome: 'Pares usinados 19',
  aro: (r) => (r < 0.3 ? 17 : r < 0.33 ? 18 : 19),
  construir(m: Malha, med) {
    const w = med.largura / 2;
    const A = med.aro - 0.004;
    const k = A / 0.2413;
    construirAro(m, med, T.ligaDiamante, T.ligaPreta, med.aro * 0.72);
    const altura = (r: number) => w * misturar(0.57, 0.745, suave((r / A - 0.1) / 1.0));
    const face: Mapa = { sinal: 1, p: (a, b) => [altura(Math.hypot(a, b)), a, b] };
    /** Ponto a `u` do eixo que sai do centro no ângulo `g`, à distância `v`. */
    const P = (g: number, u: number, v: number): P2 => {
      const [c, s] = [Math.cos(g), Math.sin(g)];
      return [(u * c + v * s) * k, (-u * s + v * c) * k];
    };
    const ate = (r: number, u: number) => Math.sqrt(r * r - u * u);
    const R = 0.2413;
    const seg = m.leve ? 1 : 2;
    const canto = (q: P2, r: number) => [...q, r * k];
    const furos: P2[][] = [];
    const [rVao, rFolga] = [R * 0.9, R * 0.955];
    for (let i = 0; i < 5; i++) {
      const g = i * GOMO;
      const h = g + GOMO / 2;
      // vão do par: bolso do parafuso embaixo, reto até a borda
      furos.push(arredondar([
        canto(P(g, -0.0175, 0.09), 0.02), canto(P(g, -0.0165, 0.0385), 0.016), canto(P(g, 0.0165, 0.0385), 0.016), canto(P(g, 0.0175, 0.09), 0.02),
        canto(P(g, 0.0185, ate(rVao, 0.0185)), 0.009), canto(P(g, 0, rVao), 0), canto(P(g, -0.0185, ate(rVao, 0.0185)), 0.009),
      ], 0, seg));
      // miolo do grampo
      furos.push(arredondar([
        canto(P(h, -0.0075, 0.1145), 0.005), canto(P(h, 0.0075, 0.1145), 0.005), canto(P(h, 0.0145, 0.125), 0.008),
        canto(P(h, 0.0165, ate(rVao, 0.0165)), 0.008), canto(P(h, 0, rVao), 0), canto(P(h, -0.0165, ate(rVao, 0.0165)), 0.008), canto(P(h, -0.0145, 0.125), 0.008),
      ], 0, seg));
      // folga em volta do grampo, em U
      const beira = (a0: number, a1: number) => faixa(a0, a1, m.leve ? 1 : 3).slice(1, -1).map((a) => [rFolga * k * Math.sin(a), rFolga * k * Math.cos(a), 0]);
      const angRaio = Math.asin(0.0355 / rFolga);
      const angGrampo = Math.asin(0.0305 / rFolga);
      furos.push(arredondar([
        canto(P(h, 0, 0.0885), 0.012), canto(P(g, 0.0405, 0.0985), 0.014), canto(P(g, 0.0355, 0.13), 0.03), canto(P(g, 0.0355, ate(rFolga, 0.0355)), 0.008), ...beira(g + angRaio, h - angGrampo),
        canto(P(h, -0.0305, ate(rFolga, 0.0305)), 0.008), canto(P(h, -0.0285, 0.1235), 0.01), canto(P(h, -0.0135, 0.1005), 0.006),
        canto(P(h, 0.0135, 0.1005), 0.006), canto(P(h, 0.0285, 0.1235), 0.01), canto(P(h, 0.0305, ate(rFolga, 0.0305)), 0.008), ...beira(h + angGrampo, g + GOMO - angRaio),
        canto(P(g + GOMO, -0.0355, ate(rFolga, 0.0355)), 0.008), canto(P(g + GOMO, -0.0355, 0.13), 0.03), canto(P(g + GOMO, -0.0405, 0.0985), 0.014),
      ], 0, seg));
    }
    const volta = m.leve ? 20 : 36;
    const fora = faixa(0, 1, volta).slice(0, volta).map((q): P2 => [A * Math.sin(q * 2 * Math.PI), A * Math.cos(q * 2 * Math.PI)]);
    const grade = m.leve ? [0] : [-0.1 * k, 0.1 * k];
    m.tinta(T.ligaDiamante);
    m.painel(face, fora, { us: grade, vs: grade, furos });
    m.tinta(T.ligaPreta, 0.95);
    for (const f of furos) m.beirada(face, f, [[0.0002, 0.0003], [0.003, m.leve ? 0.026 : 0.03]], { paraDentro: true, escurecer: false });
    // cubo recuado com os cinco parafusos, e a tampinha
    const x = altura(0) - 0.016;
    m.torno([[0.001, x], [0.074 * k, x], [0.082 * k, x - 0.022]], m.leve ? 12 : 20, { limiar: 45, fora: [1, 0, 0] });
    for (let i = 0; i < 5; i++) {
      const c: P2 = P(i * GOMO, 0, 0.0555);
      const anel = (r: number, dx: number, n = 6) => Array.from({ length: n }, (_, j): P3 => [x + dx, c[0] + r * Math.sin((j / n) * 6.28318), c[1] + r * Math.cos((j / n) * 6.28318)]);
      m.tinta(T.vazio, 0.2);
      if (!m.leve) m.tampa(anel(0.0145, 0.0006, 8), [1, 0, 0]);
      m.tinta(T.aco, 0.8);
      m.grade([anel(0.0098, 0.0004), anel(0.0092, 0.011)], { fechaJ: true, limiar: 30, fora: 'eixo' });
      m.tampa(anel(0.0092, 0.011), [1, 0, 0]);
    }
    const y = altura(0);
    m.tinta(T.ligaPreta);
    m.torno([[0.0285, y - 0.002], [0.028, y + 0.003], [0.0255, y + 0.0045], [0.0001, y + 0.0055]], m.leve ? 10 : 18, { limiar: 45, fora: [1, 0, 0] });
    if (m.leve) return;
    m.tinta(T.ligaDiamante);
    m.torno([[0.0215, y + 0.0048], [0.0205, y + 0.0062], [0.019, y + 0.0052]], 18, { limiar: 30, fora: [1, 0, 0] });
  },
};

export const rodasNovas: readonly DesenhoRoda[] = [paresUsinados];

let parada: BufferGeometry | undefined;
/** Roda da versão parada: o mesmo desenho de cinco pares com grampos, em chapa única sobre um fundo preto. */
export function geometriaRodaParada(raio: number, largura: number): BufferGeometry {
  if (parada) return parada;
  const m = new Malha('paleta', TOTAL_TINTAS, false, true);
  const w = largura / 2;
  const aro = raioAro(19, raio);
  const h = raio - aro;
  const VOLTAS = 45; // a malha leve usa 60% disto
  m.tinta(T.pneuLateral);
  m.torno([[aro - 0.002, w * 0.76], [aro + h * 0.45, w * 0.99], [raio - h * 0.13, w * 0.92]], VOLTAS, { limiar: 45, fora: [1, 0, 0] });
  m.tinta(T.pneu);
  m.torno([[raio - h * 0.13, w * 0.92], [raio, w * 0.7], [raio, -w * 0.7], [raio - h * 0.3, -w * 0.97], [aro, -w * 0.7]], VOLTAS, { limiar: 40 });
  m.tinta(T.ligaDiamante, 0.95);
  m.torno([[aro + 0.005, w * 0.76], [aro - 0.004, w * 0.72], [aro - 0.0085, w * 0.45]], VOLTAS, { limiar: 50, fora: [1, 0, 0] });
  m.tinta(T.vazio, 0.3);
  const disco = (r: number, x: number, n: number) => Array.from({ length: n }, (_, i): P3 => [x, r * Math.sin((i / n) * 2 * Math.PI), r * Math.cos((i / n) * 2 * Math.PI)]);
  m.tampa(disco(aro, w * 0.42, 20), [1, 0, 0]);
  m.tampa(disco(aro, -w * 0.6, 10), [-1, 0, 0]);
  const A = aro - 0.004;
  const k = A / 0.2413;
  const face: Mapa = { sinal: 1, p: (a, b) => [w * misturar(0.57, 0.745, suave((Math.hypot(a, b) / A - 0.1) / 1.0)), a, b] };
  const P = (g: number, u: number, v: number): P2 => [(u * Math.cos(g) + v * Math.sin(g)) * k, (-u * Math.sin(g) + v * Math.cos(g)) * k];
  const furos: P2[][] = [];
  for (let i = 0; i < 5; i++) {
    const g = i * GOMO;
    const meio = g + GOMO / 2;
    furos.push([P(g, -0.017, 0.042), P(g, 0.017, 0.042), P(g, 0.0185, 0.212), P(g, -0.0185, 0.212)]);
    furos.push([P(meio, -0.01, 0.117), P(meio, 0.01, 0.117), P(meio, 0.0165, 0.212), P(meio, -0.0165, 0.212)]);
    furos.push([
      P(meio, 0, 0.0885), P(g, 0.0385, 0.105), P(g, 0.0355, 0.225), P(meio, -0.0305, 0.227), P(meio, -0.0285, 0.1235), P(meio, -0.0135, 0.1005),
      P(meio, 0.0135, 0.1005), P(meio, 0.0285, 0.1235), P(meio, 0.0305, 0.227), P(g + GOMO, -0.0355, 0.225), P(g + GOMO, -0.0385, 0.105),
    ]);
  }
  m.tinta(T.ligaDiamante);
  m.painel(face, Array.from({ length: 27 }, (_, i): P2 => [A * Math.sin((i / 27) * 2 * Math.PI), A * Math.cos((i / 27) * 2 * Math.PI)]), { us: [], vs: [], furos });
  // parede dos vãos só do lado que se vê e a tampinha
  m.tinta(T.ligaPreta, 0.9);
  for (const f of furos) m.beirada(face, f, [[0.0002, 0.0003], [0.002, 0.022]], { paraDentro: true, escurecer: false });
  m.tampa(disco(0.0285, w * 0.6, 10), [1, 0, 0]);
  return (parada = m.geometria());
}
