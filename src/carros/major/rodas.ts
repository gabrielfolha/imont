/** Roda de fábrica da Trilha Major: cinco raios largos que se abrem em Y e fecham uma estrela usinada junto ao aro. */
import type { BufferGeometry } from 'three';
import { Malha, misturar, suave } from '../comum/malha';
import type { P2, P3 } from '../comum/malha';
import { T, TOTAL_TINTAS } from '../comum/materiais';
import { construirAro, construirMiolo, construirRaio, raioAro } from '../rodas/pneu';
import type { Raio } from '../rodas/pneu';
import type { DesenhoRoda } from '../rodas';

const GRAU = Math.PI / 180;
const polar = (r: number, g: number): P2 => [r * Math.cos(g * GRAU), r * Math.sin(g * GRAU)];

/**
 * Meio raio, do eixo dele até o meio do vão vizinho, em fração do aro: [ao longo, para o lado].
 * `V` é a borda da abertura do Y e `S` a borda da janela em seis lados entre dois raios.
 */
const V: P2[] = [[0.1, 0], [0.32, 0], [0.45, 0], [0.55, 0], [0.592, 0], [0.606, 0.018], [0.628, 0.056], polar(0.962, 27), polar(0.95, 36)];
const S: P2[] = [polar(0.262, 36), [0.29, 0.124], [0.4, 0.1], [0.49, 0.1], [0.548, 0.115], [0.59, 0.146], [0.63, 0.196], polar(0.893, 28.2), polar(0.888, 36)];
const PRIMEIRO_V = 4;
const alturaFace = (r: number) => misturar(0.47, 0.735, suave((r - 0.2) / 0.85));

const estrela: DesenhoRoda = {
  id: 'estrela-19',
  nome: 'Estrela 19',
  aro: (r) => (r < 0.3 ? 17 : r < 0.33 ? 18 : 19),
  construir(m: Malha, med) {
    const w = med.largura / 2;
    const A = med.aro;
    construirAro(m, med, T.ligaDiamante, T.ligaSombra, A * 0.7);
    const x = (r: number) => w * alturaFace(r);
    const n = 5;
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.5) / n) * Math.PI * 2;
      const [c, k] = [Math.cos(a), Math.sin(a)];
      for (const l of [-1, 1]) {
        const em = ([u, v]: P2, d = 0, abre = 0, fora: P2 = [0, 0]): P3 => {
          const [p, q] = [(u + fora[0] * abre) * A, (v + fora[1] * abre) * A * l];
          return [x(Math.hypot(u, v)) - d, p * k + q * c, p * c - q * k];
        };
        m.tinta(T.ligaDiamante, 1);
        m.grade(V.map((q, j) => [em(q), em(S[j]!)]), { fora: [1, 0, 0], limiar: 60 });
        // paredes: descem abrindo um pouco para dentro do vão, com a quina de cima quebrada
        const parede = (linha: readonly P2[], lado: number, fundo: number) => {
          const nrm = linha.map((q, j): P2 => {
            const [p0, p1] = [linha[Math.max(0, j - 1)]!, linha[Math.min(linha.length - 1, j + 1)]!];
            const [dx, dy] = [p1[0] - p0[0], p1[1] - p0[1]];
            const t = Math.hypot(dx, dy) || 1;
            return j === 0 && lado < 0 ? [1, 0] : [(-dy / t) * lado, (dx / t) * lado];
          });
          const meio = linha.length >> 1;
          const [mu, mv] = nrm[meio]!;
          m.tinta(T.ligaPreta, 0.95);
          m.grade(linha.map((q, j) => [em(q), em(q, 0.0022, 0.008, nrm[j]), em(q, fundo * (1 - 0.45 * suave((Math.hypot(...q) - 0.5) / 0.5)), 0.03, nrm[j])]), {
            fora: [0.3, mu * k + mv * l * c, mu * c - mv * l * k], limiar: 40, ao: (_i, j) => [1, 0.95, 0.3][j]!,
          });
        };
        parede(V.slice(PRIMEIRO_V), -1, 0.032);
        parede(S, 1, 0.034);
      }
      // Y escuro e rebaixado no meio de cada vão, com as pontas aparecendo dentro da abertura dos raios
      const b = a + Math.PI / n;
      const s = (r: number, frente: number, giro: number, e = 0.018): Raio => ({ r: r * A, frente: frente * A, fundo: frente * A * 1.7, x: x(r) - 0.013, e, giro });
      construirRaio(m, b, [s(0.2, 0.045, 0), s(0.33, 0.034, 0), s(0.44, 0.052, 0)], T.ligaPreta, T.ligaPreta);
      for (const l of [-1, 1])
        construirRaio(m, b, [s(0.42, 0.028, l * 0.03), s(0.56, 0.03, l * 0.205), s(0.74, 0.029, l * 0.325), s(0.985, 0.032, l * 0.42, 0.012)], T.ligaPreta, T.ligaPreta);
    }
    construirMiolo(m, w * 0.47 + 0.0004, 0.262 * A, n, T.ligaDiamante, T.liga);
  },
};

export const rodasNovas: readonly DesenhoRoda[] = [estrela];

let parada: BufferGeometry | null = null;
/** A mesma estrela para carro de cenário: pneu liso, prato escuro e a face usinada chapada. */
export function rodaParada(raio: number, largura: number): BufferGeometry {
  if (parada) return parada;
  const m = new Malha('paleta', TOTAL_TINTAS);
  const w = largura / 2;
  const A = raioAro(19, raio);
  const N = 24;
  m.tinta(T.pneuLateral);
  m.torno([[A - 0.002, w * 0.76], [misturar(A, raio, 0.5), w], [raio - 0.016, w * 0.93]], N, { limiar: 60, fora: [1, 0, 0] });
  m.tinta(T.pneu);
  m.torno([[raio - 0.016, w * 0.93], [raio, w * 0.72], [raio, -w * 0.72], [raio - 0.03, -w * 0.97]], N, { limiar: 50 });
  m.tinta(T.ligaDiamante);
  m.torno([[A + 0.004, w * 0.79], [A - 0.008, w * 0.72]], N, { fora: [1, 0, 0] });
  m.tinta(T.ligaPreta, 0.35);
  m.torno([[A - 0.008, w * 0.72], [A * 0.8, w * 0.3], [0.001, w * 0.3]], 15, { fora: [1, 0, 0], limiar: 70 });
  m.tinta(T.ligaDiamante);
  const fica = [0, 2, 4, 7, 8];
  for (let i = 0; i < 5; i++) {
    const a = ((i + 0.5) / 5) * Math.PI * 2;
    const [c, k] = [Math.cos(a), Math.sin(a)];
    for (const l of [-1, 1]) {
      const em = ([u, v]: P2): P3 => [w * alturaFace(Math.hypot(u, v)), (u * k + v * l * c) * A, (u * c - v * l * k) * A];
      m.grade(fica.map((j) => [em(V[j]!), em(S[j]!)]), { fora: [1, 0, 0], limiar: 60 });
    }
  }
  m.tinta(T.liga);
  m.torno([[0.03, w * 0.48], [0.001, w * 0.52]], 8, { limiar: 40, fora: [1, 0, 0] });
  return (parada = m.geometria());
}
