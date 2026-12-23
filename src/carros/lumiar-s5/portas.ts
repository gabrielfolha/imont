/** Forro das portas do carro dirigido: ombro escuro, almofada caramelo, apoio de braço costurado e o puxador em laço de metal. */
import { arredondar, deslocar, faixa, fundo, limitar, misturar, soma, suave } from '../comum/malha';
import type { Malha, Mapa, P2, P3 } from '../comum/malha';
import { Matrix4 } from 'three';
import { presoEm } from '../comum/lataria';
import { T } from '../comum/materiais';
import type { Pecas } from '../comum/pecas';
import { baseVidro, corpo, lado } from './forma';
import { JANELAS } from './mostradores';
import { costura, estampa } from './teclas';

export const P_PORTA = 0.056;
const P = P_PORTA;
/** Base na face da porta: X para a frente do carro, Y para cima e Z para dentro da cabine. */
const naPorta = (z: number, y: number, d = P + 0.004) => presoEm(corpo, ...lado(z, y), d).multiply(new Matrix4().makeScale(-1, 1, -1));

export function portasDirigidas(p: Pecas, S: number[], VS: number[]) {
  const m = p.paleta;
  const folha = (pts: P2[], prof: number, raio = 0.01) => m.painel(corpo, arredondar(pts.map((q) => [...q, raio]), 0, 2), { us: S, vs: VS, prof, avesso: true, borda: [[0, 0], [0.004, -0.002], [0.007, -0.012]] });
  const alto = (z: number) => baseVidro.em(z) - 0.022;
  for (const [de, ate, k] of [[0.84, -0.14, 1], [-0.165, -1.04, 0.86]] as const) {
    const onda = (y0: number, y1: number, a = ate, b = de) => faixa(a, b, 4).map((z, i) => lado(z, misturar(y0, y1, suave(i / 4))));
    m.tinta(T.painelGrafite, 0.9);
    folha([...onda(0.842, 0.905), ...faixa(de, ate, 4).map((z) => lado(z, alto(z)))], P + 0.013);
    m.tinta(T.plasticoFosco, 0.6);
    folha([...onda(0.64, 0.66), ...onda(0.85, 0.915).reverse()], P - 0.003);
    folha([lado(ate, 0.25), lado(de, 0.25), ...onda(0.645, 0.665).reverse()], P);
    // almofada de couro, cortada em diagonal na frente
    const fim = de - 0.61 * k;
    m.tinta(T.caramelo, 0.95);
    folha([lado(ate + 0.006, 0.69), lado(fim - 0.07, 0.7), lado(fim, 0.83), lado(misturar(ate, fim, 0.5), 0.832), lado(ate + 0.006, 0.833)], P + 0.008, 0.014);
    apoio(p, de - 0.52 * k, ate + 0.004);
    puxador(p, naPorta(de - 0.42 * k, 0.79), k);
    // emenda costurada do ombro
    costura(p, faixa(ate + 0.03, de - 0.03, 9).map((z) => fundo(corpo, ...lado(z, misturar(0.856, 0.919, suave(limitar((z - ate) / (de - ate))))), P + 0.0165)), () => [-1, 0, 0]);
    // bolsa de baixo, com o friso de metal
    const c = misturar(ate, de, 0.4);
    m.com(naPorta(c, 0.37, P), () => {
      m.tinta(T.plasticoFosco, 0.7);
      m.caixa([0, 0, 0.018], [0.52 * k, 0.12, 0.042], 0.014);
      m.tinta(T.vazio, 0.15);
      m.caixa([0, 0.055, 0.02], [0.49 * k, 0.012, 0.026], 0);
    });
    m.com(naPorta(de - 0.4 * k, 0.55, P), () => {
      m.tinta(T.metalEscovado, 0.85);
      m.caixa([0, 0, 0.006], [0.15 * k, 0.014, 0.014], 0.005, [0, 0, 0.2]);
    });
  }
  // alto-falante atrás da tela furada, com a plaqueta de metal
  const som: Mapa = { sinal: 1, p: (u, v) => [u, v, 0] };
  p.placas.com(naPorta(0.65, 0.47), () => estampa(p.placas, som, arredondar([[-0.1, -0.1], [0.06, -0.11], [0.082, 0.02], [-0.05, 0.1], [-0.115, 0.05]].map((q) => [...q, 0.03]), 0, 3), JANELAS.som, -0.001));
  m.com(naPorta(0.63, 0.368), () => {
    m.tinta(T.metalEscovado, 0.85);
    m.caixa([0, 0, 0.002], [0.13, 0.013, 0.006], 0.002, [0, 0, -0.06]);
  });
}

/** Apoio de braço em cunha: sobe para a frente e termina no puxador. */
function apoio(p: Pecas, de: number, ate: number) {
  const m = p.paleta;
  const secao = ([k, sai]: readonly [number, number]) => {
    const z = misturar(ate, de, k);
    const y = misturar(0.7, 0.728, k);
    return ([[y + 0.004, 0.004], [y + 0.006, 0.6 * sai], [y + 0.0015, 0.88 * sai], [y - 0.01, 0.99 * sai], [y - 0.026, sai], [y - 0.05, 0.84 * sai], [y - 0.074, 0.5 * sai], [y - 0.092, 0.002]] as P2[]).map(([h, d]) => fundo(corpo, ...lado(z, h), P + d));
  };
  const cortes = ([[0, 0.052], [0.02, 0.064], [0.4, 0.067], [0.75, 0.064], [0.94, 0.056], [1, 0.034]] as const).map(secao);
  m.tinta(T.caramelo, 0.88);
  m.grade(cortes, { fora: [-1, 0.5, 0], limiar: 62, ao: (_i, j) => [0.6, 1, 1, 1, 0.9, 0.75, 0.55, 0.3][j]! });
  for (const [c, l] of [[cortes[0]!, -1], [cortes[5]!, 1]] as const) m.tampa(c, [0, 0, l]);
  costura(p, cortes.map((c) => soma(c[3]!, [-0.0004, 0.0004, 0])), () => [-0.8, 0.6, 0], true);
}

/** Laço de metal escovado, torcido para a frente, com a lingueta de abrir na ponta de cima. */
function puxador(p: Pecas, onde: Matrix4, k: number) {
  const m = p.paleta;
  const contorno = arredondar([[-0.105, -0.142, 0.004], [-0.015, -0.108, 0.02], [0.05, -0.07, 0.03], [0.09, -0.035, 0.03], [0.108, 0.03, 0.03], [0.114, 0.082, 0.01], [0.094, 0.108, 0.006], [0.06, 0.152, 0.004], [0.012, 0.098, 0.01], [-0.026, 0.066, 0.02], [-0.072, -0.03, 0.04], [-0.092, -0.085, 0.02]], 0, 3);
  const vao = arredondar([[-0.028, -0.07, 0.008], [0.016, -0.05, 0.02], [0.054, -0.022, 0.02], [0.07, 0.022, 0.02], [0.072, 0.056, 0.012], [0.04, 0.052, 0.012], [0.016, 0.034, 0.02], [-0.012, -0.012, 0.02]], 0, 3);
  const bico = arredondar([[0.024, 0.0925, 0.004], [0.09, 0.0915, 0.004], [0.062, 0.137, 0.004]], 0, 2);
  // sai mais da porta no meio do laço do que nas pontas
  const curvo: Mapa = { sinal: 1, p: (u, v) => [u, v, 0.016 + 0.024 * suave(1 - Math.abs(v) / 0.16) + 0.008 * suave((v + 0.05) / 0.15) - 0.12 * Math.max(0, u - 0.05)] };
  const local = new Matrix4().makeScale(k, k, 1);
  const fazer = (q: Malha, f: () => void) => q.com(onde.clone().multiply(local), f);
  fazer(m, () => {
    m.tinta(T.metalEscovado, 0.95);
    m.painel(curvo, contorno, { us: faixa(-0.07, 0.09, 4), vs: faixa(-0.11, 0.12, 6), furos: [vao, bico], prof: -0.001 });
    m.beirada(curvo, contorno, [[0, -0.001], [0.0035, 0.0006], [0.0068, 0.0046], [0.008, 0.012], [0.008, 0.05]], { escurecer: false });
    m.beirada(curvo, vao, [[0, -0.001], [0.0035, 0.0008], [0.0062, 0.0048], [0.007, 0.028]], { paraDentro: true });
    m.beirada(curvo, bico, [[0, -0.001], [0.0008, 0.0004], [0.0014, 0.018]], { paraDentro: true });
    // couro no fundo do laço
    m.tinta(T.caramelo, 0.55);
    m.painel(curvo, deslocar(vao, 0.004), { us: [], vs: [], prof: 0.026 });
    // lingueta afundada
    m.tinta(T.plasticoFosco, 0.5);
    m.painel(curvo, bico, { us: [], vs: [], prof: 0.017 });
    m.tinta(T.metalFosco, 0.95);
    const dedo = ([[0.029, 0.0945, 0.002], [0.084, 0.0935, 0.002], [0.0715, 0.115, 0.011], [0.0465, 0.1165, 0.011]] as P3[]).map(([u, v, d]) => fundo(curvo, u, v, d));
    m.grade([[dedo[0]!, dedo[1]!], [dedo[3]!, dedo[2]!]], { fora: [0, 0, 1] });
  });
}
