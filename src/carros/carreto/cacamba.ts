/** Caçamba aberta (assoalho, paredes, caixas de roda), traseira da cabine, barra e trilhos do teto. */
import { cruz, faixa, linhas, misturar, normalDe, normalizar, ponto, retArredondado, soma, sub } from '../comum/malha';
import type { Malha, Mapa, P2, P3 } from '../comum/malha';
import { Curva } from '../comum/curva';
import { macio, vidroCom } from '../comum/lataria';
import { T } from '../comum/materiais';
import { ambos } from '../comum/pecas';
import type { Pecas } from '../comum/pecas';
import { bordaCima, BORDA_VAO, colar, ralo, tt, yBorda } from './carroceria';
import { ARCO, beiraTeto, calha, corpo, EIXO_T, lado, noLado, S_FIM, S_TAMPA, sobreTeto, X_TAMPA, Z_FIM_CALHA, Z_FIM_TETO, zCauda } from './forma';

/** Medidas de dentro da caçamba. */
export const CACAMBA = { frente: -1.085, fundo: -2.185, assoalho: 0.652, parede: 0.64 };
const Y_TOPO = 1.158;

/** Beirada de trás da cabine: z em função da altura, da borda da caçamba até o teto. */
const zVao = new Curva([[1.0, -1.075], [1.1, -1.06], ...[...BORDA_VAO].reverse().map(([z, y]): P2 => [y, z]), [1.464, Z_FIM_CALHA]]);

/** Parede de trás da cabine: a de -1 a 1 na largura, v de 0 (embaixo) a 1 (teto). Um pouco abaulada. */
const Y_TRAS = [1.05, 1.452] as const;
export const trasCabine: Mapa = {
  sinal: -1,
  p(a, v) {
    const y = misturar(Y_TRAS[0], Y_TRAS[1], v);
    const z = zVao.em(y);
    const x = noLado(z, y)[0] - 0.02;
    return [a * x, y, z + 0.03 - 0.036 * (1 - Math.abs(a) ** 2.4)];
  },
};

export function construirCacamba(p: Pecas) {
  ambos(p, () => {
    tampos(p.paleta);
    dentro(p.paleta);
    barra(p.paleta);
    trilho(p.paleta);
  });
  trasDaCabine(p);
  capaDoTeto(p);
  asa(p.paleta);
}

/** Capa de plástico por cima das bordas: acompanha a coluna, a lateral e a tampa. */
function tampos(m: Malha) {
  m.tinta(T.plasticoGasto);
  const capa = (l: P2[], larg: number, aba: number) => {
    const q = l.map(([s, t]) => corpo.p(s, t));
    // fora da chapa, por cima e para dentro da caçamba
    const perfil: P2[] = m.leve ? [[-0.003, -0.012], [-0.002, 0.007], [larg, 0.007], [larg, -aba]] : [[-0.0005, -0.016], [-0.0035, -0.014], [-0.0035, 0.002], [0.003, 0.009], [larg - 0.008, 0.009], [larg, 0.003], [larg, -aba]];
    m.grade(
      l.map(([s, t], i) => {
        const n = normalDe(corpo, s, t);
        const dir = normalizar(sub(q[Math.min(l.length - 1, i + 1)]!, q[Math.max(0, i - 1)]!));
        const d = normalizar(soma([n[0], 0, n[2]], [0, 0, 0]));
        let u = normalizar(cruz(d, dir));
        if (ponto(u, [0, 1, -0.6]) < 0) u = [-u[0], -u[1], -u[2]];
        return perfil.map(([a, b]) => soma(soma(q[i]!, d, -a), u, b));
      }),
      { fora: [0, 1, -0.4], limiar: 32, ao: (_i, j) => (j === perfil.length - 1 ? 0.5 : 1) },
    );
  };
  const coluna = [lado(Z_FIM_CALHA + 0.002, calha.em(Z_FIM_CALHA)), ...BORDA_VAO.map(([z, y]) => lado(z, y)), ...macio([lado(-1.03, 1.19), [...lado(-1.068, 1.132), 0.045], lado(-1.17, yBorda(-1.17))]).slice(1)];
  const linha = m.leve ? [...coluna.filter((_, i) => i % 2 === 0), ...bordaCima(1, 3)] : colar(corpo, [...coluna, ...bordaCima(5, 4)]);
  linha[linha.length - 1] = [S_TAMPA - 0.002, tt(Y_TOPO)];
  capa(linha, 0.058, 0.03);
  capa(faixa(S_TAMPA + 0.002, S_FIM, m.leve ? 1 : 3).map((s): P2 => [s, tt(Y_TOPO)]), 0.05, 0.03);
}

/** Onda de nervuras: devolve pares [posição, altura de 0 a 1]. */
const nervuras = (de: number, ate: number, passo: number): P2[] => {
  const n = Math.round((ate - de) / passo);
  const p = (ate - de) / n;
  return faixa(0, n - 1, n - 1).flatMap((i): P2[] => [[de + p * (i + 0.12), 0], [de + p * (i + 0.24), 1], [de + p * (i + 0.76), 1], [de + p * (i + 0.88), 0]]);
};

function dentro(m: Malha) {
  const { frente, fundo, assoalho, parede } = CACAMBA;
  const leve = m.leve;
  m.tinta(T.plasticoGasto, 0.86);
  // assoalho: nervuras ao comprido e um canal liso no meio
  const onda: P2[] = leve ? [[0, 0], [0.53, 0]] : [[0, 0], ...nervuras(0.022, 0.53, 0.0726), [0.531, 0]];
  const zs = leve ? [frente, fundo] : [frente, frente - 0.05, fundo + 0.045, fundo];
  m.grade(zs.map((z, i) => onda.map(([x, h]): P3 => [x, assoalho + (i > 0 && i < 3 ? 0.011 * h : 0), z])), { fora: [0, 1, 0], limiar: 30, ao: (i, j) => (leve ? 0.7 : (i === 0 ? 0.35 : 0.8) * (onda[j]![1] ? 1.12 : 0.72)) });
  // o que sobra na frente e atrás da caixa de roda
  for (const [a, b] of [[frente, EIXO_T + 0.44], [EIXO_T - 0.42, fundo]] as const) m.grade([a, b].map((z) => [0.53, parede].map((x): P3 => [x, assoalho, z])), { fora: [0, 1, 0], ao: () => 0.6 });
  // parede da frente, com nervuras em pé
  m.tinta(T.plasticoGasto, 0.8);
  const ondaF: P2[] = leve ? [[0, 0], [parede - 0.03, 0], [parede, 0]] : [[0, 0], ...nervuras(0.014, 0.48, 0.0775), [parede - 0.012, 0], [parede, 0]];
  const ys = leve ? [assoalho, 1.1] : [assoalho - 0.004, 0.71, 0.73, 0.98, 1.0, 1.1, 1.1];
  const recuoY = leve ? [0, 0] : [-0.03, 0, 0, 0, 0, 0, 0.05];
  m.grade(ys.map((y, i) => ondaF.map(([x, h], j): P3 => [x, y, frente + 0.004 + recuoY[i]! + (i > 1 && i < 4 ? 0.012 * h : 0) - (j >= ondaF.length - 1 ? 0.04 : j === ondaF.length - 2 && !leve ? 0.012 : 0)])), { fora: [0, 0, -1], limiar: 34, ao: (i, j) => (i === 0 ? 0.4 : 0.85) * (ondaF[j]![1] ? 0.8 : 1) });
  const zt = (y: number) => zCauda(y) + 0.06;
  // parede do lado: afina para cima, com a aba da borda
  const borda = (z: number) => noLado(Math.max(z, -2.08), 1.14)[0] - 0.052;
  const zl = leve ? [frente, fundo] : [frente, frente - 0.02, -1.35, -1.65, -1.95, fundo];
  m.grade(
    zl.map((z, i) => ([[assoalho - 0.004, -0.028], [assoalho + 0.03, -0.004], [0.8, 0], [1.02, 0.004], [1.05, 1], [1.13, 1]] as P2[]).map(([y, d]): P3 => {
      // no fundo a parede acompanha a tampa deitada
      const zf = Math.max(z, zt(y));
      return [Math.min((d === 1 ? borda(z) : parede + d) - (i === 0 ? 0.03 : 0), noLado(zf, y)[0] - 0.02), y, zf];
    })),
    { fora: [-1, 0, 0], limiar: 40, ao: (i, j) => (j === 0 ? 0.4 : j > 3 ? 0.6 : 0.85) * (i === 0 ? 0.6 : 1) },
  );
  // caixa de roda saltada para dentro
  const y0 = ARCO.t.y0;
  const arco = (raio: number, x: number): P3[] => faixa(24, 156, leve ? 5 : 11).map((g) => [x, y0 + raio * 1.02 * Math.sin((g * Math.PI) / 180), EIXO_T + 0.012 + raio * Math.cos((g * Math.PI) / 180)]);
  const secoes: [number, number][] = leve ? [[0.47, parede + 0.01], [0.43, 0.535], [0.1, 0.53]] : [[0.474, parede + 0.012], [0.45, 0.575], [0.436, 0.538], [0.408, 0.53], [0.1, 0.526]];
  m.tinta(T.plasticoGasto, 0.9);
  m.grade(secoes.map(([r, x]) => arco(r, x)), { fora: [-1, 0.6, 0], limiar: 60, ao: (i) => (i === 0 ? 0.45 : 0.95) });
  // lado de dentro da tampa e o batente ao lado dela
  m.tinta(T.plasticoGasto, 0.75);
  const ondaT: P2[] = leve ? [[0, 0], [X_TAMPA, 0]] : [[0, 0], ...nervuras(0.014, 0.55, 0.0766), [X_TAMPA, 0]];
  const yt = leve ? [assoalho, 1.15] : [assoalho - 0.01, 0.725, 1.07, 1.15];
  m.grade(yt.map((y, i) => ondaT.map(([x, h]): P3 => [x, y, zt(Math.min(y, 1.08)) - 0.012 * (x / X_TAMPA) ** 2 + (i > 0 && i < 3 ? 0.01 * h : 0)])), { fora: [0, 0, 1], limiar: 34, ao: (i, j) => (i === 0 ? 0.4 : 0.85) * (ondaT[j]![1] ? 1 : 0.8) });
  m.grade([assoalho - 0.01, 0.9, 1.13].map((y) => [X_TAMPA - 0.03, parede + 0.03].map((x): P3 => [x, y, zt(y) + 0.006])), { fora: [0, 0, 1] });
  if (leve) return;
  // ganchos de amarração
  m.tinta(T.aco, 0.8);
  for (const [z, y] of [[-1.16, 0.72], [-2.08, 0.74]] as const)
    m.tubo(faixa(0, 1, 4).map((k): P3 => [parede - 0.004 - 0.026 * Math.sin(k * Math.PI), y, z + 0.024 * Math.cos(k * Math.PI)]), 0.0042, 4);
}

/** Barra que desce do teto até a borda da caçamba: fica um vão aberto entre ela e a coluna. */
function barra(m: Malha) {
  // pares (z, y) de fora e de dentro na vista de lado
  const E: [P2, P2][] = [
    [[-0.7, 1.553], [-0.7, 1.482]], [[-0.86, 1.552], [-0.85, 1.474]], [[-0.97, 1.543], [-0.935, 1.468]], [[-1.05, 1.52], [-0.995, 1.454]], [[-1.112, 1.477], [-1.045, 1.424]],
    [[-1.165, 1.417], [-1.088, 1.373]], [[-1.256, 1.307], [-1.166, 1.283]], [[-1.33, 1.222], [-1.224, 1.2]], [[-1.388, 1.152], [-1.262, 1.132]],
  ];
  const xc = new Curva([[1.13, 0.68], [1.2, 0.652], [1.3, 0.607], [1.42, 0.553], [1.5, 0.52], [1.56, 0.505]]);
  m.tinta(T.plasticoGasto);
  const forma = m.leve ? retArredondado(1, 1, 0.01, 1).filter((_, i) => i % 2 === 0) : retArredondado(1, 1, 0.24, 2);
  const es = m.leve ? [E[0]!, E[2]!, E[4]!, E[6]!, E[8]!] : E;
  m.loft(
    es.map(([f, d]) =>
      forma.map(([a, b]): P3 => {
        const k = 0.5 + a;
        const y = misturar(d[1], f[1], k);
        return [xc.em(y) + b * 0.052, y, misturar(d[0], f[0], k)];
      }),
    ),
    m.leve ? 30 : 48,
  );
  if (m.leve) return;
  // pé da barra e friso estampado
  m.caixa([0.676, 1.1525, -1.322], [0.058, 0.014, 0.15], 0.004, [0, 0, -0.12]);
  m.tinta(T.vazio, 0.3);
  for (const k of [0.16, 0.84])
    m.grade(
      E.slice(4).map(([f, d], i) => [0, 0.03].map((e): P3 => {
        const q = k + e;
        const y = misturar(d[1], f[1], q) + (i === 0 ? -0.004 : i === 4 ? 0.02 : 0);
        return [xc.em(y) + 0.0264, y, misturar(d[0], f[0], q)];
      })),
      { fora: [1, 0.4, 0], limiar: 60 },
    );
}

/** Trilho do teto: sai da frente, corre levantado e entra na barra. */
function trilho(m: Malha) {
  m.tinta(T.plasticoGasto);
  const topo = new Curva([[-0.78, 1.552], [-0.71, 1.553], [-0.384, 1.561], [-0.098, 1.549], [0.03, 1.532], [0.13, 1.51], [0.24, 1.472], [0.325, 1.434]]);
  const base = new Curva([[-0.78, 1.5], [-0.71, 1.503], [-0.62, 1.523], [-0.384, 1.528], [-0.02, 1.512], [0.06, 1.487], [0.12, 1.462], [0.22, 1.44], [0.325, 1.415]]);
  const forma = m.leve ? [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]] : retArredondado(1, 1, 0.28, 2);
  m.loft((m.leve ? [-0.76, -0.3, 0.05, 0.325] : [-0.76, -0.62, -0.38, -0.1, 0.02, 0.09, 0.15, 0.24, 0.3, 0.325]).map((z) => {
    const x = beiraTeto(z)[0] - 0.012;
    const larg = z > 0.29 ? 0.016 : z > 0.2 ? 0.026 : 0.034;
    return forma.map(([a, b]): P3 => {
      const y = misturar(base.em(z), topo.em(z), b! + 0.5);
      return [x + a! * larg - (y - 1.5) * 0.35, y, z];
    });
  }), 46);
}

/** Vidro de trás, em (a, v) de `trasCabine`. */
export const VIDRO_TRAS = macio([[-0.6, 0.27], [0.6, 0.27], [0.93, 0.29, 0.05], [0.86, 0.84, 0.06], [0.6, 0.86], [-0.6, 0.86], [-0.86, 0.84, 0.06], [-0.93, 0.29, 0.05]], 4);

function trasDaCabine(p: Pecas) {
  const m = p.paleta;
  const vao = ralo(m, trasCabine, VIDRO_TRAS, 0.006);
  const as = linhas(faixa(-1, 1, m.leve ? 4 : 10));
  m.tinta(T.plastico);
  m.painel(trasCabine, [[-1, 0], [1, 0], [1, 1], [-1, 1]], { us: as, vs: [0.27, 0.5, 0.86], furos: [vao] });
  vidroCom(p, trasCabine, vao, as, [0.4, 0.6], { largura: 0.014, prof: 0.004 });
  if (m.leve) return;
  // dois tubos de proteção na frente do vidro
  m.tinta(T.plasticoGasto);
  for (const [v, folga] of [[0.66, 0.045], [0.42, 0.045]] as const)
    m.tubo(faixa(-1, 1, 6).map((a) => soma(trasCabine.p(a * 0.985, v), [0, 0, -folga + 0.03 * Math.abs(a) ** 3])), 0.0115, 6);
}

/** Asa que liga as duas barras por cima do fim do teto, com um vão embaixo. */
function asa(m: Malha) {
  m.tinta(T.plasticoGasto);
  const perfil: P2[] = m.leve ? [[-0.775, -0.012], [-0.86, 0.004], [-0.975, -0.004], [-0.97, -0.02]] : [[-0.77, -0.016], [-0.782, -0.004], [-0.86, 0.004], [-0.94, 0.003], [-0.978, -0.006], [-0.975, -0.018], [-0.92, -0.017], [-0.83, -0.017]];
  m.loft((m.leve ? [-0.525, 0, 0.525] : [-0.525, -0.46, -0.3, 0, 0.3, 0.46, 0.525]).map((x) => {
    const y = 1.553 - 0.014 * (Math.abs(x) / 0.525) ** 2.5;
    return perfil.map(([z, h]): P3 => [x, y + h, z - 0.03 * (1 - (x / 0.525) ** 2)]);
  }), 40);
}

/** Capa preta no fim do teto, com o terceiro freio embaixo da beirada. */
function capaDoTeto(p: Pecas) {
  const m = p.paleta;
  const as = m.leve ? faixa(-1, 1, 4) : [-1, -0.94, -0.8, -0.55, -0.28, 0, 0.28, 0.55, 0.8, 0.94, 1];
  m.tinta(T.plasticoGasto);
  const zFim = (a: number) => -0.985 + 0.03 * a * a;
  const perto = (a: number, k: number, dy: number, dz = 0): P3 => {
    const z = misturar(Z_FIM_TETO, zFim(a), k);
    const q = sobreTeto(a * 1.004, z);
    return [q[0], q[1] + dy, q[2] + dz];
  };
  const y1 = (a: number) => trasCabine.p(a, 0.9);
  m.grade(
    as.map((a) => [perto(a, 0, -0.002, 0.004), perto(a, 0.02, 0.009), perto(a, 0.5, 0.0125), perto(a, 0.9, 0.012), perto(a, 1, 0.006), perto(a, 1, -0.006, 0.004), soma(perto(a, 0.72, -0.024), [0, 0, 0]), soma(y1(a), [0, 0, -0.004])]),
    { fora: [0, 1, -0.6], limiar: 40, ao: (_i, j) => [0.6, 1, 1, 1, 1, 0.8, 0.45, 0.6][j]! },
  );
  // luz de freio alta: vermelha no meio, pontas claras
  const luz = (x0: number, x1: number): P3[][] =>
    faixa(x0, x1, 2).map((x) => {
      const a = x / 0.52;
      const q = trasCabine.p(a, 0.925);
      return [[0.0135, -0.006], [0.011, -0.016], [-0.011, -0.0185], [-0.0135, -0.007]].map(([y, z]): P3 => [x, q[1] + y!, q[2] + z! - 0.004]);
    });
  p.freio.grade(luz(-0.056, 0.056), { fora: [0, 0, -1], limiar: 50, uv: (i, j) => [i * 1.6, j * 0.4] });
  m.tinta(T.cromado, 0.9);
  for (const s of [1, -1]) m.grade(luz(s * 0.056, s * 0.108), { fora: [0, 0, -1], limiar: 50 });
}
