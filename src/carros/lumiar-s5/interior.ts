/** Cabine de cockpit: quadro de três janelas, coluna central voltada para baixo, console alto e comandos no teto. */
import { Euler, Matrix4 } from 'three';
import { almofada, difusor } from '../comum/cabine';
import type { SecaoAlmofada } from '../comum/cabine';
import { ambos, circulo } from '../comum/pecas';
import type { Pecas } from '../comum/pecas';
import { arredondar, deslocar, faixa, fundo, limitar, linhas, misturar, misturar3, normalDe, normalizar, retArredondado, soma, suave } from '../comum/malha';
import type { Malha, Mapa, P2, P3 } from '../comum/malha';
import { presoEm } from '../comum/lataria';
import { T } from '../comum/materiais';
import type { PainelVivo } from '../comum/montagem';
import { contorno, vaoAlto, vaoTras } from './carroceria';
import { arcoVidro, baseVidro, beiraParabrisa, calha, corpo, deTras, EIXO_T, lado, noLado, parabrisa, S_FIM, S_TAMPA, teto, wTeto, Y_ARCO, Z_FIM_CALHA } from './forma';
import { criarQuadro, JANELAS, VISORES } from './mostradores';

export const X_MOTORISTA = 0.385;
export const EIXO_VOLANTE: P3 = [X_MOTORISTA, 0.915, 0.4];
export const INCLINACAO_VOLANTE = 0.4;

const sZ = (zs: number[]) => zs.map((z) => lado(z, 0.7)[0]);
const giro = (rx: number, c: P3, ry = 0) => new Matrix4().makeRotationFromEuler(new Euler(rx, ry, 0, 'XYZ')).setPosition(c[0], c[1], c[2]);
const DE_COSTAS = new Matrix4().makeRotationY(Math.PI);

/** Plano das telas: X local para a direita do motorista, Z local para ele. */
const plano = (t: { centro: P3; giro: number }) => giro(t.giro, t.centro).multiply(DE_COSTAS);
const QUADRO = { centro: [X_MOTORISTA, 0.93, 0.668] as P3, giro: 0.36, l: 0.303, a: 0.101 };
const LAMINA = { centro: [X_MOTORISTA, 1.078, 0.787] as P3, giro: 0.24, l: 0.13, a: 0.0423 };
const sobre = (m: Matrix4, d: number) => m.clone().multiply(new Matrix4().makeTranslation(0, 0, d));
export const painelVivo = (): PainelVivo =>
  criarQuadro({ onde: sobre(plano(QUADRO), 0.0012), l: QUADRO.l, a: QUADRO.a }, { onde: sobre(plano(LAMINA), 0.0012), l: LAMINA.l, a: LAMINA.a });

export function construirInterior(p: Pecas, completo: boolean) {
  const m = p.paleta;
  ambos(p, () => {
    forros(m, completo);
    portas(p, completo);
    bancoDianteiro(p, completo);
    paredeDosPes(m);
    if (completo) cinto(m);
  });
  tetoInterno(m, completo);
  painel(m, completo);
  assoalho(m);
  bancoTraseiro(p, completo);
  consoleAlto(p, completo);
  colunaCentral(p, completo);
  if (completo) {
    quadro(p);
    consoleTeto(m);
    coluna(m);
    pedais(m);
  }
}

// ------------------------------------------------------------ forros

const FORRO = 0.03;
function forros(m: Malha, completo: boolean) {
  const S = linhas(sZ([1.15, 1.0, 0.85, 0.7, 0.5, 0.3, 0.1, -0.1, -0.3, -0.5, -0.7, -0.9, -1.1, -1.3, -1.5, -1.65]), [S_TAMPA - 0.12, S_TAMPA]);
  const v = contorno().vidros;
  const vaos = [v.quebra, v.frente, v.tras, v.vigia].map((c) => deslocar(c, 0.006));
  const abaixo = (z: number) => baseVidro.em(z) - 0.006;
  m.tinta(T.forro, 0.8);
  const alto: P2[] = [
    ...faixa(1.15, -1.7, 16).map((z) => lado(z, abaixo(z))), lado(-1.76, 1.0), [S_TAMPA, 1.0], [S_TAMPA, 1.09], [S_TAMPA, 1.19], [S_TAMPA, 1.29], deTras(0.533, 1.306),
    ...faixa(Z_FIM_CALHA, 1.15, 20).map((z) => lado(z, calha.em(z) - 0.006)),
  ];
  m.painel(corpo, alto, { us: S, vs: [1.05, 1.13, 1.22, 1.32, 1.42], prof: FORRO, avesso: true, furos: vaos });
  for (const c of vaos) m.beirada(corpo, c, [[0.0165, 0.0088], [0.0085, 0.0135], [0, FORRO]], { paraDentro: true, escurecer: false });
  // caixa de roda traseira forrada
  m.tinta(T.carpete, 0.5);
  const arco = (x: number, r = 0.4) =>
    faixa(24, 162, 9).map((g): P3 => {
      const [y, z] = [Y_ARCO + r * Math.sin((g * Math.PI) / 180), EIXO_T + r * Math.cos((g * Math.PI) / 180)];
      return [Math.min(x, noLado(z, y)[0] - 0.05), y, z];
    });
  m.grade([arco(0.8), arco(0.59), arco(0.57, 0.385), arco(0.568, 0.1)], { fora: [-0.3, 1, 0], limiar: 40 });
  // lateral do porta-malas
  m.painel(corpo, [lado(-1.15, 0.3), lado(-1.65, 0.3), [S_TAMPA, 0.5], [S_TAMPA, 1.06], ...[-1.74, -1.6, -1.45, -1.3, -1.15].map((z) => lado(z, baseVidro.em(z) - 0.002))], { us: S, vs: [0.5, 0.7, 0.9], prof: 0.045, avesso: true });
  if (!completo) return;
  // alça no teto
  m.tinta(T.forro, 0.55);
  const q = (z: number, d: number) => fundo(corpo, ...lado(z, calha.em(z) - 0.045), FORRO + d);
  for (const z of [0.04, -0.7]) m.tubo([q(z, 0), q(z - 0.012, 0.026), q(z - 0.15, 0.026), q(z - 0.162, 0)], 0.0075, 5);
}

const P_PORTA = 0.056;
function portas(p: Pecas, completo: boolean) {
  const m = p.paleta;
  const S = sZ([1.1, 0.95, 0.8, 0.65, 0.5, 0.35, 0.2, 0.05, -0.1, -0.3, -0.5, -0.7, -0.9, -1.05]);
  const VS = [0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1.0];
  const P = P_PORTA;
  const alto = (z: number) => baseVidro.em(z) - 0.022;
  const cima = (de: number, ate: number) => faixa(de, ate, 4).map((z) => lado(z, alto(z)));
  // folha de cima escura que ondula, miolo de couro e a folha de baixo
  const folha = (pts: P2[], prof: number) =>
    m.painel(corpo, arredondar(pts.map((q) => [...q, 0.01]), 0, 2), { us: S, vs: VS, prof, avesso: true, borda: completo ? [[0, 0], [0.004, -0.002], [0.007, -0.012]] : undefined });
  const porta = (de: number, ate: number) => {
    const onda = (y0: number, y1: number) => faixa(ate, de, 4).map((z, i) => lado(z, misturar(y0, y1, suave(i / 4))));
    m.tinta(T.painelEscuro, 0.8);
    folha([...onda(0.8, 0.875), ...cima(de, ate)], P + 0.01);
    m.tinta(T.couro, 0.7);
    folha([...onda(0.665, 0.69), ...onda(0.808, 0.883).reverse()], P + 0.002);
    m.tinta(T.painelMedio, 0.62);
    folha([lado(ate, 0.25), lado(de, 0.25), ...onda(0.675, 0.7).reverse()], P);
  };
  porta(0.84, -0.14);
  porta(-0.165, -1.04);
  // pilares e soleira entre as folhas, que senão mostram a chapa
  const resto = (pts: P2[], prof = P - 0.012) => m.painel(corpo, pts, { us: S, vs: VS, prof, avesso: true });
  resto([lado(-0.115, 0.18), lado(-0.19, 0.18), lado(-0.19, 1.05), lado(-0.115, 1.05)]);
  resto([lado(-1.0, 0.18), lado(-1.3, 0.18), lado(-1.3, 1.1), lado(-1.15, 1.085), lado(-1.0, 1.065)]);
  resto([lado(0.9, 0.17), lado(-1.1, 0.17), lado(-1.1, 0.3), lado(0.9, 0.3)]);
  resto([lado(0.91, 0.24), lado(0.83, 0.24), lado(0.83, 1.015), lado(1.15, 1.0), lado(1.12, 0.8), lado(0.98, 0.68), lado(0.92, 0.55)], P - 0.004);
  // peitoril arredondado entre o forro e o vidro
  m.tinta(T.painelEscuro, 0.85);
  m.grade(
    faixa(1.06, -1.68, 18).map((z) => {
      const y = baseVidro.em(z);
      return ([[P + 0.01, y - 0.026], [P + 0.007, y - 0.003], [P - 0.006, y + 0.011], [FORRO - 0.004, y + 0.0145], [0.011, y + 0.0135]] as P2[]).map(([d, t]) => fundo(corpo, ...lado(z, t), d));
    }),
    { fora: [-0.3, 1, 0], limiar: 60 },
  );
  if (!completo) return;
  const naPorta = (z: number, y: number, d = P + 0.006) => presoEm(corpo, ...lado(z, y), d).multiply(new Matrix4().makeScale(1, 1, -1));
  const preso = (z: number, y: number, fazer: () => void) => m.com(naPorta(z, y), fazer);
  // apoio de braço com puxador, faixa metálica, bolsa e maçaneta; Z local aponta para a cabine
  for (const [z, l] of [[0.3, 1], [-0.6, 0.84]] as const) {
    preso(z - 0.16, 0.66, () => {
      m.tinta(T.painelEscuro, 0.75);
      m.caixa([-0.02, 0, 0.03], [0.52 * l, 0.045, 0.068], 0.016);
      m.tinta(T.vazio, 0.25);
      m.caixa([0.1 * l, 0.021, 0.034], [0.15, 0.004, 0.03], 0);
    });
    p.placas.com(naPorta(z - 0.16, 0.712), () => faixaTecida(p.placas, faixa(0.25, -0.27, 3).map((x, i): P3 => [x * l, 0.004 * i, 0.004]), [0, 0.02, 0], [0, 0, 1], JANELAS.escama, 0.13));
    preso(z + 0.14 * l, 0.845, () => {
      m.tinta(T.vazio, 0.3);
      m.caixa([0, 0, 0.003], [0.125, 0.05, 0.006], 0.003);
      m.tinta(T.aco, 0.9);
      m.caixa([-0.004, 0.002, 0.012], [0.09, 0.02, 0.008], 0.004);
    });
    preso(z - 0.08, 0.37, () => {
      m.tinta(T.painelMedio, 0.6);
      m.caixa([0, 0, 0.018], [0.5 * l, 0.12, 0.042], 0.014);
      m.tinta(T.vazio, 0.15);
      m.caixa([0, 0.055, 0.02], [0.47 * l, 0.012, 0.026], 0);
    });
  }
  // alto-falante e teclas dos vidros
  p.placas.com(naPorta(0.66, 0.5), () => p.placas.painel(PLANO_XY, arredondar([[-0.1, -0.09], [0.06, -0.1], [0.075, 0.02], [-0.06, 0.1], [-0.115, 0.05]].map((q) => [...q, 0.03]), 0, 3), { us: [], vs: [], prof: -0.002, uv: (u, v) => dentroDe(JANELAS.som, u * 4 + 0.5, v * 4 + 0.5) }));
  preso(0.24, 0.66, () => {
    m.tinta(T.plastico, 0.8);
    for (const k of [-0.022, 0.022]) m.caixa([k, 0.026, 0.042], [0.03, 0.006, 0.02], 0.002, [0, 0, 0.1]);
  });
}

const PLANO_XY: Mapa = { sinal: 1, p: (u, v) => [u, v, 0] };
const dentroDe = (j: readonly [number, number, number, number], u: number, v: number): P2 => [misturar(j[0], j[2], limitar(u)), misturar(j[1], j[3], limitar(v))];

/** Tira com estampa do atlas, repetida a cada `passo` metros. Vai e volta na estampa para não emendar errado. */
function faixaTecida(m: Malha, linha: readonly P3[], meia: P3, fora: P3, j: readonly [number, number, number, number], passo: number) {
  let s = 0;
  const comp = linha.map((q, i) => (s += i ? Math.hypot(q[0] - linha[i - 1]![0], q[1] - linha[i - 1]![1], q[2] - linha[i - 1]![2]) : 0));
  const n = Math.max(1, Math.round(s / passo));
  const em = (d: number): P3 => {
    const i = Math.max(1, comp.findIndex((c) => c >= d - 1e-9));
    return misturar3(linha[i - 1]!, linha[i]!, (d - comp[i - 1]!) / (comp[i]! - comp[i - 1]!));
  };
  const largo = 2 * Math.hypot(...(meia as [number, number, number]));
  for (let k = 0; k < n; k++) {
    const [a, b] = [em((s * k) / n), em((s * (k + 1)) / n)];
    m.grade([a, b].map((q) => [soma(q, meia, -1), soma(q, meia)]), { fora, limiar: 80, uv: (i, v) => dentroDe(j, (k + i) % 2, (v * largo) / passo) });
  }
}

function cinto(m: Malha) {
  m.tinta(T.plastico, 0.6);
  const topo = fundo(corpo, ...lado(-0.232, 1.2), FORRO + 0.008);
  m.caixa(topo, [0.018, 0.055, 0.036], 0.006);
  m.tinta(T.carpete, 0.9);
  const pe = fundo(corpo, ...lado(-0.25, 0.36), 0.075);
  const meio = fundo(corpo, ...lado(-0.23, 1.0), 0.08);
  m.grade([soma(topo, [-0.012, 0, 0]), meio, misturar3(meio, pe, 0.5), pe].map((q) => [soma(q, [-0.003, 0, 0.023]), soma(q, [-0.003, 0, -0.023])]), { fora: [-1, 0, 0] });
}

const FUNDO_TETO = 0.028;
function tetoInterno(m: Malha, completo: boolean) {
  const as = [-1, -0.93, -0.78, -0.55, -0.28, 0, 0.28, 0.55, 0.78, 0.93, 1];
  const wf = 0.985;
  const ws = [0.015, 0.05, 0.1, 0.2, 0.32, 0.45, 0.58, 0.7, 0.8, 0.9, wf];
  // duas cortinas na frente e uma larga atrás: por trás delas fica o teto de vidro
  const cortinas: P2[][] = [
    [[0.2, wTeto(0.12)], [0.8, wTeto(0.09)], [0.8, wTeto(-0.36)], [0.2, wTeto(-0.36)]],
    [[-0.8, wTeto(0.09)], [-0.2, wTeto(0.12)], [-0.2, wTeto(-0.36)], [-0.8, wTeto(-0.36)]],
    [[-0.8, wTeto(-0.5)], [0.8, wTeto(-0.5)], [0.76, wTeto(-1.12)], [-0.76, wTeto(-1.12)]],
  ];
  m.tinta(T.forro, 0.8);
  // lado comprido ganha pontos no meio, para a beirada acompanhar a curva do teto
  const repartir = (c: P2[]) => c.flatMap((q, i) => { const d = c[(i + 1) % c.length]!; const n = Math.max(1, Math.round(Math.abs(d[0] - q[0]) / 0.2)); return faixa(0, 1, n).slice(0, -1).map((k): P2 => [misturar(q[0], d[0], k), misturar(q[1], d[1], k)]); });
  const vaos = completo ? cortinas.map((c) => repartir(arredondar(c, 0.03, 2))) : [];
  const alto = (folga: number, prof: number) => vaoAlto(folga).map(([a, w]) => fundo(teto, a, w, prof));
  m.painel(teto, [...as.map((a): P2 => [a, ws[0]!]), ...ws.slice(1, -1).map((w): P2 => [1, w]), ...[...as].reverse().map((a): P2 => [a, wf]), ...ws.slice(1, -1).reverse().map((w): P2 => [-1, w])], { us: as, vs: ws, prof: FUNDO_TETO, avesso: true, furos: [...vaos, vaoAlto(0.02)] });
  // da beirada do teto até o forro das colunas
  const atrasDaMoldura = (z: number, l: number, zFinal: number) =>
    ([[calha.em(z) - 0.03, 0.003], [arcoVidro.em(z) - 0.006, 0.012]] as P2[]).map(([y, d]): P3 => {
      const b = fundo(corpo, ...lado(z, y), FORRO - d);
      return [l * b[0], b[1], zFinal];
    });
  const beira = (w: number, l: number, a = 1): P3[] => {
    const q = teto.p(l * a, w);
    const z = limitar(q[2], Z_FIM_CALHA + 0.02, 1);
    return [soma(q, normalDe(teto, l * 0.999 * a, w), -FUNDO_TETO), ...atrasDaMoldura(z, l, q[2])];
  };
  // e, na frente, do para-brisa até o forro da coluna, pela coluna inteira
  const pilar = (v: number, l: number): P3[] => {
    const z = beiraParabrisa(v)[2];
    return [fundo(parabrisa, l * misturar(1.035, 0.96, suave((v - 0.65) / 0.31)), v, 0.031), ...atrasDaMoldura(z, l, z)];
  };
  for (const l of [1, -1]) m.grade([...[0.05, 0.3, 0.55, 0.8, 0.96].map((v) => pilar(v, l)), beira(0.022, l, 0.9), ...ws.map((w) => beira(w, l))], { fora: [-l, -1, 0], limiar: 60 });
  for (const c of vaos) {
    m.tinta(T.forro, 0.5);
    m.beirada(teto, c, [[0, FUNDO_TETO], [0, FUNDO_TETO - 0.02]], { paraDentro: true, avesso: true, escurecer: false });
    m.tinta(T.brancoFosco, 0.62);
    m.painel(teto, c, { us: [-0.5, 0, 0.5], vs: ws, prof: FUNDO_TETO - 0.013, avesso: true });
  }
  // moldura do para-brisa: aba estreita para a coluna não roubar vista
  m.tinta(T.forro, 0.8);
  const inteiro = (metade: P2[]) => [...metade, ...[...metade].reverse().map(([a, v]): P2 => [-a, v])];
  const pb = arredondar([[0.001, -0.02], [0.5, -0.02], [0.8, 0.0], [0.972, 0.02, 0.04], [0.972, 0.5], [0.972, 0.965, 0.05], [0.5, 0.968], [0.001, 0.968]], 0, 3);
  m.beirada(parabrisa, inteiro(pb), [[-0.005, 0.0078], [0, 0.0088], [0.006, 0.015], [0.03, 0.028], [0.075, 0.03]], { avesso: true, escurecer: false });
  // vidro de trás partido: moldura de cima, travessa atrás do aerofólio e moldura de baixo
  m.grade([alto(0, 0.0015), alto(0.004, 0.015), alto(0.02, FUNDO_TETO)], { fechaJ: true, fora: [0, -1, 0], limiar: 60 });
  const largos = [-1, -0.5, 0, 0.5, 1];
  m.grade(
    [
      largos.map((a) => fundo(teto, a, wf, FUNDO_TETO)),
      largos.map((a) => { const s = deTras(Math.abs(a) * 0.525, 1.287)[0]; return fundo(corpo, a < 0 ? 2 * S_FIM - s : s, 1.287, 0.022); }),
    ],
    { fora: [0, -1, 0.6], limiar: 60 },
  );
  m.beirada(corpo, deslocar(vaoTras(), 0.004), [[0, 0.0065], [0.003, 0.014], [0.014, 0.03], [0.04, 0.032], [0.085, 0.02]], { avesso: true, escurecer: false });
  // forro da tampa, abaixo do vidro
  m.tinta(T.painelMedio, 0.5);
  m.painel(corpo, [[S_TAMPA, 0.6], [2 * S_FIM - S_TAMPA, 0.6], [2 * S_FIM - S_TAMPA, 1.06], [S_TAMPA, 1.06]], { us: faixa(S_TAMPA, 2 * S_FIM - S_TAMPA, 6), vs: [0.75, 0.9], prof: 0.034, avesso: true });
  if (!completo) return;
  // para-sóis dobrados contra o teto
  m.tinta(T.forro, 0.6);
  for (const l of [1, -1]) {
    const f = teto.p(l * 0.58, 0.05);
    m.caixa([l * 0.325, f[1] - 0.045, f[2] - 0.05], [0.37, 0.014, 0.13], 0.006, [-0.2, 0, l * -0.04]);
  }
}

/** Régua de comandos no teto, entre as cortinas: teclas de avião, luz de leitura e o botão vermelho. */
function consoleTeto(m: Malha) {
  const eixo = (z: number, d: number, x: number): P3 => {
    const w = wTeto(z);
    return soma(teto.p(x / 0.56, w), normalDe(teto, x / 0.56, w), -FUNDO_TETO - d);
  };
  const L: P2[] = [[-1, 0], [-0.86, 1], [0.86, 1], [1, 0]];
  const casco = [[0.36, 0.05, 0.002], [0.34, 0.075, 0.02], [0.22, 0.084, 0.026], [0.05, 0.075, 0.024], [-0.2, 0.058, 0.02], [-0.33, 0.05, 0.016], [-0.35, 0.04, 0.001]];
  m.tinta(T.painelEscuro, 0.75);
  m.grade(casco.map(([z, x, d]) => L.map(([k, h]) => eixo(z!, d! * h, x! * k))), { fora: [0, -1, 0], limiar: 40 });
  m.tinta(T.vazio, 0.3);
  m.grade([[0.19, 0.056], [-0.06, 0.05]].map(([z, x]) => [-1, 1].map((k) => eixo(z!, 0.0262, x! * k))), { fora: [0, -1, 0] });
  for (const [i, z] of [0.16, 0.11, 0.06, 0.01].entries())
    for (const x of [-0.026, 0.026]) {
      m.tinta(i === 0 && x > 0 ? T.pecaVermelha : T.aco, 0.9);
      m.caixa(eixo(z, 0.029, x), [0.03, 0.008, 0.026], 0.003, [-0.35, 0, 0]);
    }
  m.tinta(T.brancoFosco, 0.8);
  for (const x of [-0.04, 0.04]) m.caixa(eixo(0.27, 0.026, x), [0.045, 0.006, 0.05], 0.002, [-0.12, 0, 0]);
}

// ------------------------------------------------------------ painel

const MEIO_PAINEL = 0.8;
/** Até onde a malha vai: a ponta entra no forro da porta. */
const PONTA_PAINEL = 0.86;
/** Perfil do painel a uma distância do centro: tampo, lábio de couro, canaleta e rolo de baixo. */
function perfilPainel(x: number): P3[] {
  const f = limitar(Math.abs(x) / MEIO_PAINEL);
  const w = parabrisa.p(f * 0.985, misturar(-0.008, 0.012, suave((f - 0.45) / 0.5)));
  const canto = 0.06 * f ** 3;
  const y0 = w[1] - 0.014;
  // recuo atrás do volante, para o lábio não tapar o quadro
  const vao = 0.055 * suave((0.179 - Math.abs(x - X_MOTORISTA)) / 0.02);
  const zb = w[2] - 0.012;
  return (
    [
      [zb, y0], [misturar(zb, 0.98, 0.5), misturar(y0, 1.026, 0.6)], [0.98, 1.026], [0.86, 1.026], [0.77, 1.019], [0.712, 1.003], [0.682, 0.982], [0.674, 0.962],
      [0.69, 0.95], [0.686, 0.918], [0.664, 0.908], [0.628, 0.888], [0.604, 0.855], [0.597, 0.815], [0.603, 0.78], [0.625, 0.768], [0.67, 0.76], [0.675, 0.6], [0.78, 0.5],
    ] as P2[]
  ).map(([z, y], j): P3 => {
    const q: P3 = [x, y - (z < 0.72 ? canto * 0.25 : 0), z + (z < 0.72 ? canto : 0) + (j > 5 && j < 13 ? vao : 0)];
    const parede = noLado(Math.min(q[2], 1.2), q[1])[0] - 0.024;
    return [limitar(x, -parede, parede), q[1], q[2]];
  });
}

function painel(m: Malha, completo: boolean) {
  const xs = [...faixa(0, 0.77, 6), PONTA_PAINEL];
  const todos = linhas(xs, xs.map((x) => -x), [0.205, 0.226, 0.544, 0.565]);
  m.tinta(T.painelEscuro, 0.7);
  m.grade(todos.map(perfilPainel), { fora: [0, 0.5, -1], limiar: 34, ao: (_i, j) => [0.62, 0.7, 0.75, 0.78, 0.8, 0.82, 0.8, 0.5, 0.2, 0.3, 0.6, 0.78, 0.76, 0.7, 0.5, 0.25, 0.15, 0.15, 0.08][j]! });
  if (!completo) return;
  // filete de metal dentro da canaleta, só do lado do passageiro
  m.tinta(T.aco, 0.8);
  m.grade(faixa(-0.79, -0.17, 5).map((x) => { const q = perfilPainel(x); return [soma(q[9]!, [0, 0.004, -0.002]), soma(q[9]!, [0, 0.0005, -0.009]), soma(q[10]!, [0, 0.001, -0.001])]; }), { fora: [0, 0.4, -1], limiar: 30 });
  // tampa do porta-luvas
  m.tinta(T.painelMedio, 0.45);
  m.caixa([-0.46, 0.7, 0.68], [0.5, 0.15, 0.014], 0.006, [-0.06, 0, 0]);
  m.tinta(T.aco, 0.7);
  m.caixa([-0.46, 0.758, 0.668], [0.09, 0.014, 0.01], 0.004, [-0.06, 0, 0]);
  // capa dos joelhos do motorista
  m.tinta(T.plastico, 0.5);
  m.caixa([X_MOTORISTA + 0.02, 0.7, 0.66], [0.48, 0.16, 0.03], 0.01, [-0.05, 0, 0]);
  // saídas de ar dos cantos
  for (const l of [1, -1])
    m.com(giro(0.5, [l * 0.706, 0.945, 0.704], l * -0.22), () => {
      m.tinta(T.aco, 0.8);
      m.caixa([0, 0, 0.006], [0.118, 0.066, 0.02], 0.009);
      difusor(m, [0, 0, -0.0065], 0.104, 0.052);
    });
}

/** Capelinha de couro sobre o quadro, molduras das três janelas e a lâmina de projeção. */
function quadro(p: Pecas) {
  const m = p.paleta;
  const n = 11;
  const capa = (l: number, y0: number, y1: number, z: number): P3[] =>
    faixa(-1, 1, n).map((k): P3 => [X_MOTORISTA + (k * l) / 2, y0 + (y1 - y0) * Math.max(0, 1 - Math.abs(k) ** 3.4) ** 0.7, z + 0.03 * Math.abs(k) ** 3]);
  m.tinta(T.painelEscuro, 0.85);
  m.grade([capa(0.32, 1.015, 1.027, 0.86), capa(0.37, 1.0, 1.046, 0.76), capa(0.392, 0.945, 1.044, 0.68), capa(0.396, 0.9, 1.034, 0.636), capa(0.388, 0.9, 1.026, 0.6255), capa(0.374, 0.9, 1.017, 0.632)], { fora: [0, 1, 0], limiar: 60 });
  m.tinta(T.plastico, 0.4);
  m.grade([capa(0.374, 0.9, 1.017, 0.632), capa(0.332, 0.89, 0.985, 0.692)], { fora: [0, -1, -0.3], limiar: 60 });
  m.com(plano(QUADRO), () => {
    m.tinta(T.pretoBrilho, 0.6);
    m.caixa([0, -0.004, -0.007], [QUADRO.l + 0.04, QUADRO.a + 0.03, 0.0125], 0);
    // aros metálicos nas duas janelas de fora; a do meio fica solta entre elas
    const local = (l: readonly (readonly number[])[]) => arredondar(l.map(([x, y]) => [(x! / 768 - 0.5) * QUADRO.l, (0.5 - y! / 256) * QUADRO.a, 0.012]), 0, 3);
    for (const j of [VISORES.esquerdo, VISORES.direito]) {
      const c = local(j);
      const anel = (d: number, z: number) => deslocar(c, d).map(([x, y]): P3 => [x, y, z]);
      m.tinta(T.aco, 0.95);
      m.grade([anel(0.0045, 0.0005), anel(0.0042, 0.0052), anel(0.0018, 0.0068), anel(-0.0006, 0.004), anel(-0.001, 0.0008)], { fechaJ: true, fora: [0, 0, 1], limiar: 45 });
    }
  });
  // lâmina de projeção: vidro fino que sobe atrás da capelinha
  p.vidro.corVertice(0.02, 0.026, 0.03, 0.1);
  const lam = arredondar([[-0.085, -0.045, 0], [0.085, -0.045, 0], [0.078, 0.034, 0.012], [-0.078, 0.034, 0.012]], 0, 3).map(([x, y]): P3 => [x, y, 0]);
  p.vidro.com(plano(LAMINA), () => p.vidro.tampa(lam, [0, 0, 1]));
  p.vidro.corVertice(0.01, 0.014, 0.014, 0.4);
}

/** Coluna do meio: relógio, saídas de ar, tela funda, teclas e quatro botões redondos. */
const COLUNA = giro(0.5, [0, 0.842, 0.592]);
function colunaCentral(p: Pecas, completo: boolean) {
  const m = p.paleta;
  const afunila = ([x, y, z]: P3): P3 => [x * (1 - 0.2 * (0.5 - y / 0.37)), y, z];
  m.com(COLUNA, () => {
    m.tinta(T.painelEscuro, 0.8);
    m.caixa([0, 0, 0.04], [0.36, 0.37, 0.09], 0.022, undefined, afunila);
    if (!completo) return;
    m.tinta(T.plastico, 0.7);
    m.caixa([0, 0, -0.0045], [0.318, 0.33, 0.008], 0.004, undefined, afunila);
    // saídas de ar partidas por uma régua metálica, e o relógio do lado do motorista
    for (const x of [-0.092, 0.022]) difusor(m, [x, 0.124, -0.0095], 0.102, 0.05);
    m.tinta(T.aco, 0.9);
    m.caixa([-0.035, 0.124, -0.012], [0.01, 0.058, 0.01], 0.003);
    m.caixa([0.112, 0.124, -0.01], [0.059, 0.059, 0.01], 0.006);
    // tela funda com moldura
    const c = arredondar([[-0.099, -0.028], [0.075, -0.028], [0.075, 0.072], [-0.099, 0.072]], 0.012, 3);
    const anel = (d: number, z: number) => deslocar(c, d).map(([x, y]): P3 => [x, y, z]);
    m.tinta(T.pretoBrilho, 0.8);
    m.grade([anel(0.006, -0.008), anel(0.005, -0.0125), anel(0.001, -0.0135), anel(-0.003, -0.0092)], { fechaJ: true, fora: [0, 0, -1], limiar: 40 });
    m.tinta(T.pecaVermelha, 0.8);
    m.caixa([-0.127, 0.02, -0.01], [0.024, 0.07, 0.01], 0.003);
    // botões redondos: dois ao lado da tela e das teclas, dois do ar embaixo
    const botao = (x: number, y: number, r: number, alto: number) =>
      m.com(new Matrix4().makeRotationY(Math.PI).setPosition(x, y, -0.0085), () => {
        m.tinta(T.plastico, 0.7);
        m.grade([circulo(r * 1.14, 0, 16), circulo(r * 1.1, 0.004, 16), circulo(r, 0.004, 16), circulo(r * 0.98, alto, 16)], { fechaJ: true, fora: [0, 0, 1], limiar: 40 });
        m.tinta(T.aco, 0.95);
        m.grade([circulo(r * 0.98, alto, 16), circulo(r * 0.9, alto + 0.0025, 16), circulo(r * 0.8, alto + 0.0008, 16)], { fechaJ: true, fora: [0, 0, 1], limiar: 40 });
      });
    botao(0.114, 0.046, 0.023, 0.016);
    botao(0.108, -0.02, 0.025, 0.016);
    botao(-0.062, -0.135, 0.027, 0.012);
    botao(0.04, -0.135, 0.027, 0.012);
    m.tinta(T.vazio, 0.4);
    for (const [x, y, r, z] of [[0.114, 0.046, 0.0184, -0.0252], [0.108, -0.02, 0.02, -0.0252]] as const) m.tampa(circulo(r, 0, 14).map(([a, b]): P3 => [x + a, y + b, z]), [0, 0, -1]);
    // teclas do ar entre os botões
    m.tinta(T.calotaEscura, 0.9);
    for (const x of [-0.011, 0.084, -0.106]) for (const y of [-0.121, -0.149]) m.caixa([x, y, -0.0105], [0.026, 0.02, 0.007], 0.002);
  });
  if (!completo) return;
  p.placas.com(COLUNA, () => {
    const q = (x: number, y: number, l: number, a: number, z: number, j: readonly [number, number, number, number]) => p.placas.retangulo([x, y, z], l, a, [0, Math.PI, 0], j);
    q(-0.012, 0.022, 0.17, 0.096, -0.0094, JANELAS.tela);
    q(-0.03, -0.068, 0.178, 0.0445, -0.0094, JANELAS.teclas);
    q(0.112, 0.124, 0.049, 0.049, -0.0154, JANELAS.relogio);
    q(-0.062, -0.135, 0.031, 0.031, -0.0218, JANELAS.tempE);
    q(0.04, -0.135, 0.031, 0.031, -0.0218, JANELAS.tempD);
  });
}

/** Console alto: ponte que sai da coluna, abas de metal estampado, alavanca, seletor e o apoio de braço de couro. */
function consoleAlto(p: Pecas, completo: boolean) {
  const m = p.paleta;
  // perfil do lado: [z, altura do tampo, meia largura do tampo]
  const tampo = [[0.56, 0.69, 0.1], [0.46, 0.668, 0.098], [0.3, 0.646, 0.092], [0.08, 0.628, 0.088], [-0.02, 0.622, 0.088]] as const;
  const secao = ([z, y, l]: readonly [number, number, number]): P3[] => {
    const meio: P2[] = [[l, y], [l + 0.034, y - 0.052], [l + 0.034, 0.3]];
    return [...meio.map(([x, h]): P3 => [-x, h, z]).reverse(), ...meio.map(([x, h]): P3 => [x, h, z])];
  };
  m.tinta(T.painelEscuro, 0.6);
  m.grade([...tampo.map(secao), secao([-0.42, 0.6, 0.075])], { fora: [0, 1, 0], limiar: 30, ao: (_i, j) => [0.15, 0.6, 0.75, 0.75, 0.6, 0.15][j]! });
  // apoio de braço
  m.tinta(T.couroLado, 0.8);
  m.loft([[-0.02, 0.652, 0.07, 0.03], [-0.04, 0.662, 0.082, 0.055], [-0.2, 0.668, 0.084, 0.062], [-0.36, 0.666, 0.08, 0.06], [-0.4, 0.655, 0.066, 0.035]].map(([z, y, l, a]) => retArredondado(l! * 2, a!, a! * 0.42, completo ? 3 : 1).map(([x, h]): P3 => [x, y! + h, z!])), 60);
  if (!completo) return;
  // abas estampadas e o filete que separa do tampo
  for (const l of [1, -1]) {
    faixaTecida(p.placas, tampo.map(([z, y, x]): P3 => [l * (x + 0.0185), y - 0.0265, z]), [l * 0.0135, -0.0205, 0], [l, 0.6, 0], JANELAS.escama, 0.12);
    m.tinta(T.aco, 0.8);
    m.grade(tampo.map(([z, y, x]) => [[0.002, -0.002], [0.0015, 0.0022], [-0.0035, 0.0022], [-0.004, -0.001]].map(([a, b]): P3 => [l * (x + a!), y + b!, z])), { fora: [0, 1, 0], limiar: 30 });
  }
  const topo = (z: number) => { const i = z > 0.3 ? 1 : 2; const [a, b] = [tampo[i]!, tampo[i + 1]!]; return misturar(b[1], a[1], (z - b[0]) / (a[0] - b[0])); };
  const inc = 0.1;
  // base da alavanca com régua das marchas
  m.tinta(T.pretoBrilho, 0.8);
  m.caixa([0, topo(0.36) + 0.001, 0.365], [0.118, 0.007, 0.15], 0.003, [-inc, 0, 0]);
  p.placas.retangulo([-0.041, topo(0.36) + 0.0052, 0.365], 0.026, 0.104, [-Math.PI / 2 - inc, 0, Math.PI], JANELAS.cambio);
  m.tinta(T.borracha, 0.6);
  const LX = 0.01;
  m.loft([[0.654, 0.034, 0.05], [0.672, 0.026, 0.036], [0.69, 0.016, 0.02]].map(([y, a, b]) => circulo(1, 0, 10).map(([u, v]): P3 => [LX + u * a!, y!, 0.368 + v * b!])), 70);
  m.tinta(T.aco, 0.9);
  const pega = [[0.688, 0.013, 0.015], [0.71, 0.0145, 0.018], [0.742, 0.02, 0.026], [0.757, 0.0235, 0.031]];
  const secaoPega = ([y, a, b]: number[], n = 12) => circulo(1, 0, n).map(([u, v]): P3 => [LX + u * a!, y!, 0.366 - (y! - 0.688) * 0.25 + v * b!]);
  m.loft(pega.map((q) => secaoPega(q)), 70);
  m.tinta(T.couroLado, 0.9);
  m.loft([[0.757, 0.0238, 0.0315], [0.772, 0.0235, 0.031], [0.784, 0.017, 0.023], [0.788, 0.006, 0.009]].map((q) => secaoPega(q)), 70);
  // seletor giratório no meio de quatro teclas
  const zs = 0.2;
  p.placas.retangulo([0, topo(zs) + 0.0035, zs], 0.112, 0.112, [-Math.PI / 2 - inc, 0, Math.PI], JANELAS.seletor);
  m.com(giro(-Math.PI / 2 - inc, [0, topo(zs) + 0.004, zs]), () => {
    m.tinta(T.plastico, 0.9);
    m.grade([circulo(0.024, 0, 16), circulo(0.0225, 0.015, 16), circulo(0.019, 0.0175, 16), circulo(0.001, 0.0165, 16)], { fechaJ: true, fora: [0, 0, 1], limiar: 40 });
    m.tinta(T.aco, 0.9);
    m.grade([circulo(0.029, 0, 16), circulo(0.0285, 0.003, 16), circulo(0.0245, 0.003, 16)], { fechaJ: true, fora: [0, 0, 1], limiar: 40 });
  });
  // teclas dos vidros, como barbatanas de metal, e o freio de estacionamento
  m.tinta(T.aco, 0.9);
  for (const l of [1, -1]) for (const z of [0.235, 0.195, 0.155]) m.caixa([l * 0.073, topo(z) + 0.0065, z], [0.024, 0.009, 0.026], 0.003, [-0.35, 0, l * -0.1]);
  m.tinta(T.plastico, 0.8);
  m.caixa([0, topo(0.115) + 0.004, 0.118], [0.05, 0.009, 0.026], 0.003, [-inc, 0, 0]);
  m.tinta(T.pecaVermelha, 0.8);
  m.caixa([0, topo(0.115) + 0.009, 0.118], [0.014, 0.002, 0.01], 0, [-inc, 0, 0]);
}

function pedais(m: Malha) {
  // automático: freio largo e acelerador comprido, mais o apoio do pé esquerdo
  ([[0.42, 0.38, 0.115, 0.055], [0.28, 0.37, 0.052, 0.15], [0.62, 0.35, 0.07, 0.16]] as const).forEach(([x, y, l, a], i) => {
    m.tinta(i === 2 ? T.borracha : T.aco, 0.5);
    m.caixa([x, y, 0.8], [l, a, 0.014], 0.004, [0.62, 0, 0]);
    if (i === 2) return;
    m.tinta(T.acoPreto, 0.25);
    m.tubo([[x, y, 0.81], [x, 0.52, 0.86], [x, 0.64, 0.84]], 0.007, 5);
  });
}

function assoalho(m: Malha) {
  m.tinta(T.carpete, 0.28);
  const perfil: P2[] = [[1.02, 0.74], [1.0, 0.54], [0.93, 0.4], [0.75, 0.262], [0.5, 0.252], [0, 0.252], [-0.62, 0.256], [-0.7, 0.34], [-1.18, 0.37], [-1.23, 0.41], [-1.92, 0.43]];
  const xs = [-0.86, -0.45, -0.17, 0, 0.17, 0.45, 0.86];
  m.grade(
    perfil.map(([z, y]) =>
      xs.map((x): P3 => {
        // o assoalho para nas caixas de roda
        const meia = z > 0.92 ? 0.62 : z < -1.14 ? 0.58 : 0.86;
        return [limitar(x, -meia, meia), y, z];
      }),
    ),
    { fora: [0, 1, -0.2], limiar: 60 },
  );
}

/** Fecho entre o assoalho e a porta, na frente da caixa de roda. */
function paredeDosPes(m: Malha) {
  m.tinta(T.carpete, 0.25);
  m.grade(([[0.87, 0.74], [0.63, 0.93], [0.6, 1.03]] as P2[]).map(([x, z]) => [0.2, 0.5, 0.85].map((y): P3 => [x, y, z])), { fora: [-1, 0, -1], limiar: 60 });
}

// ------------------------------------------------------------ bancos

const PANO = { lado: T.couro, miolo: T.couro, listra: T.couro };

/** Miolo do banco em gomos de pulseira, desenhado no atlas e colado sobre a almofada. */
function pulseira(p: Pecas, secoes: SecaoAlmofada[], x0: number, meia: number, v0 = 0, v1 = 1) {
  let s = 0;
  const alt = secoes.map((q, i) => (s += i ? Math.hypot(q.c[1] - secoes[i - 1]!.c[1], q.c[2] - secoes[i - 1]!.c[2]) : 0));
  const us = [-1, -0.5, 0, 0.5, 1];
  p.placas.grade(
    secoes.map((q) => us.map((u) => soma([x0 + u * meia, q.c[1], q.c[2]], q.frente, q.e / 2 + 0.0045 + 0.004 * (1 - u * u)))),
    { fora: secoes[1]!.frente, limiar: 80, uv: (i, j) => dentroDe(JANELAS.couro, (us[j]! + 1) / 2, misturar(v0, v1, alt[i]! / s)) },
  );
}

function bancoDianteiro(p: Pecas, completo: boolean) {
  const m = p.paleta;
  const x = X_MOTORISTA;
  const cima: P3 = [0, Math.cos(0.15), -Math.sin(0.15)];
  const a = (z: number, y: number, l: number, e: number, aba: number): SecaoAlmofada => ({ c: [x, y, z], frente: cima, l, e, aba });
  const assento = [a(-0.3, 0.44, 0.42, 0.05, 0), a(-0.27, 0.445, 0.48, 0.12, 0.014), a(-0.1, 0.456, 0.52, 0.145, 0.034), a(0.1, 0.474, 0.52, 0.15, 0.032), a(0.2, 0.486, 0.5, 0.135, 0.014), a(0.245, 0.478, 0.46, 0.08, 0)];
  almofada(m, assento, 0.6, 0, 0.6, PANO, 16);
  if (completo) pulseira(p, assento.slice(1, 5), x, 0.15);
  const inc = 0.36;
  const f: P3 = [0, Math.sin(inc), Math.cos(inc)];
  const sobe: P3 = [0, Math.cos(inc), -Math.sin(inc)];
  const pe: P3 = [x, 0.45, -0.28];
  const e = (h: number, l: number, g: number, aba: number): SecaoAlmofada => ({ c: soma(pe, sobe, h), frente: f, l, e: g, aba });
  const encosto = [e(0, 0.42, 0.06, 0), e(0.04, 0.47, 0.13, 0.014), e(0.2, 0.51, 0.14, 0.048), e(0.4, 0.5, 0.125, 0.04), e(0.52, 0.46, 0.108, 0.016), e(0.585, 0.4, 0.085, 0), e(0.612, 0.33, 0.04, 0)];
  almofada(m, encosto, 0.56, 0, 0.65, PANO, 16);
  if (completo) pulseira(p, encosto.slice(1, 4), x, 0.135);
  // apoio de cabeça sobre a barra cromada
  const c0 = soma(soma(pe, sobe, 0.725), f, 0.02);
  const ap = (h: number, l: number, g: number): SecaoAlmofada => ({ c: soma(c0, sobe, h), frente: f, l, e: g, aba: 0 });
  almofada(m, [ap(-0.08, 0.18, 0.03), ap(-0.062, 0.235, 0.08), ap(0.0, 0.255, 0.1), ap(0.055, 0.24, 0.09), ap(0.08, 0.2, 0.055), ap(0.087, 0.14, 0.025)], 0.5, 0, 0.7, PANO, 14);
  if (!completo) return;
  m.tinta(T.aco, 0.7);
  m.tubo([[-0.085, 0.575], [-0.075, 0.625], [0.075, 0.625], [0.085, 0.575]].map(([l, h]) => soma(soma(pe, sobe, h!), [l!, 0, 0.012])), 0.0075, 6);
  m.tinta(T.plastico, 0.35);
  for (const l of [-0.25, 0.25]) m.caixa([x + l, 0.4, -0.08], [0.03, 0.09, 0.4], 0.012);
  m.tinta(T.acoPreto, 0.25);
  for (const l of [-0.19, 0.19]) m.caixa([x + l, 0.32, -0.02], [0.03, 0.13, 0.46], 0);
}

function bancoTraseiro(p: Pecas, completo: boolean) {
  const m = p.paleta;
  const cima: P3 = normalizar([0, 1, -0.16]);
  const s = (z: number, y: number, l: number, e: number, aba = 0): SecaoAlmofada => ({ c: [0, y, z], frente: cima, l, e, aba });
  const assento = [s(-1.1, 0.46, 1.1, 0.06), s(-0.99, 0.463, 1.14, 0.155), s(-0.91, 0.468, 1.3, 0.165), s(-0.8, 0.475, 1.34, 0.17, 0.008), s(-0.67, 0.482, 1.32, 0.15), s(-0.63, 0.47, 1.26, 0.08)];
  almofada(m, assento, 0.88, 0, 0.5, PANO);
  const inc = 0.42;
  const f: P3 = [0, Math.sin(inc), Math.cos(inc)];
  const sobe: P3 = [0, Math.cos(inc), -Math.sin(inc)];
  const pe: P3 = [0, 0.48, -1.06];
  const e = (h: number, l: number, g: number): SecaoAlmofada => ({ c: soma(pe, sobe, h), frente: f, l, e: g, aba: 0 });
  // estreito embaixo para não entrar na caixa de roda
  const encosto = [e(0, 1.08, 0.06), e(0.04, 1.12, 0.13), e(0.25, 1.15, 0.14), e(0.42, 1.24, 0.12), e(0.5, 1.18, 0.09), e(0.52, 1.1, 0.04)];
  almofada(m, encosto, 0.88, 0, 0.6, PANO);
  if (completo)
    for (const x of [-0.35, 0.35]) {
      pulseira(p, assento.slice(1, 5), x, 0.15);
      pulseira(p, encosto.slice(1, 5), x, 0.14);
    }
  // apoios de cabeça baixos, para o vidro de trás ficar livre
  for (const x of [-0.36, 0.36]) {
    const c0 = soma(soma(pe, sobe, 0.545), f, 0.01);
    const ap = (h: number, l: number, g: number): SecaoAlmofada => ({ c: [x, soma(c0, sobe, h)[1], soma(c0, sobe, h)[2]], frente: f, l, e: g, aba: 0 });
    almofada(m, [ap(-0.055, 0.2, 0.03), ap(-0.035, 0.24, 0.07), ap(0.02, 0.24, 0.075), ap(0.042, 0.19, 0.03)], 0.5, 0, 0.65, PANO, 14);
  }
  // tampão do porta-malas e fundo atrás do encosto
  m.tinta(T.carpete, 0.75);
  m.grade([[-1.26, 0.7], [-1.5, 0.68], [-1.75, 0.62], [-1.85, 0.6]].map(([z, x]) => [-1, 0, 1].map((k): P3 => [k * x!, 0.985, z!])), { fora: [0, 1, 0] });
  m.tinta(T.carpete, 0.35);
  m.caixa([0, 0.64, -1.32], [1.6, 0.69, 0.02], 0);
}

// ------------------------------------------------------------ volante

const EIXO = giro(INCLINACAO_VOLANTE, EIXO_VOLANTE);

/** Capa da coluna de direção e alavancas de seta e limpador: não giram. */
function coluna(m: Malha) {
  m.com(EIXO, () => {
    m.tinta(T.plastico, 0.5);
    const capa = (z: number, l: number, a: number): P3[] => retArredondado(l, a, 0.024, 3).map(([x, y]) => [x, y - 0.012, z]);
    m.loft([capa(0.052, 0.09, 0.09), capa(0.058, 0.115, 0.11), capa(0.16, 0.125, 0.12), capa(0.26, 0.13, 0.13)], 50);
    for (const l of [1, -1]) {
      m.tubo([[l * 0.05, 0.012, 0.075], [l * 0.12, 0.024, 0.07], [l * 0.17, 0.03, 0.062]], (i) => [0.007, 0.0075, 0.0085][i]!, 7, { tampa: true });
      m.tinta(T.aco, 0.8);
      m.tubo([[l * 0.17, 0.03, 0.062], [l * 0.178, 0.0312, 0.0605]], 0.0092, 8);
      m.tinta(T.plastico, 0.5);
      m.tubo([[l * 0.178, 0.0312, 0.0605], [l * 0.198, 0.034, 0.057]], 0.0105, 8, { tampa: true });
    }
  });
}

/** O que gira: aro de couro de base reta, miolo almofadado, raios e a base em alumínio. */
export function construirVolante(m: Malha) {
  const R = 0.184;
  const eixo = (a: number, r = R): P2 => {
    const [x, y] = [r * Math.cos(a), r * Math.sin(a)];
    return [x, y < -0.148 ? -0.148 + (y + 0.148) * 0.22 : y];
  };
  const aro = (de: number, ate: number, n: number, e: number, lados: number, extra = 0) =>
    faixa(de, ate, n).map((g) => {
      const a = (g * Math.PI) / 180;
      const [x, y] = eixo(a);
      const [x1, y1] = eixo(a + 0.01);
      const [tx, ty] = [x1 - x, y1 - y];
      const l = Math.hypot(tx, ty);
      // pega mais gorda às dez para as duas
      const gordo = 1 + 0.12 * Math.exp(-(((Math.abs(Math.sin(a) - 0.42) * 3) ** 2)));
      return faixa(0, 1, lados).slice(0, lados).map((k): P3 => {
        const b = k * 2 * Math.PI;
        const d = (e * gordo + extra) * Math.cos(b);
        return [x + (ty / l) * d, y - (tx / l) * d, (e * 1.18 * gordo + extra) * Math.sin(b)];
      });
    });
  m.tinta(T.couroLado, 0.9);
  m.grade(aro(-90, 270, m.leve ? 18 : 38, 0.0145, m.leve ? 5 : 8), { fechaJ: true, fora: 'eixo', limiar: 80 });
  if (!m.leve) {
    m.tinta(T.aco, 0.9);
    m.grade(aro(-112, -68, 6, 0.0145, 8, 0.0007), { fechaJ: true, fora: 'eixo', limiar: 80 });
  }
  // miolo: escudo almofadado com borda em degrau
  const escudo = arredondar([[-0.078, 0.05], [0.078, 0.05], [0.068, -0.03], [0.036, -0.076], [-0.036, -0.076], [-0.068, -0.03]], 0.022, m.leve ? 1 : 3);
  const anel = (k: number, z: number): P3[] => escudo.map(([x, y]) => [x * k, y * k, z]);
  m.tinta(T.couroLado, 0.85);
  m.grade([anel(0.9, 0.04), anel(1, 0.03), anel(1, 0.0), anel(0.95, -0.012), anel(0.8, -0.0185), anel(0.45, -0.0225), anel(0.02, -0.0235)], { fechaJ: true, fora: [0, 0, -1], limiar: 50 });
  // raios de lado, com o filete de alumínio embaixo, e os dois da base
  const raio = (l: number, de: P2, ate: P2, h0: number, h1: number, z0: number, e: number) => {
    const n = normalizar([-(ate[1] - de[1]), ate[0] - de[0], 0]);
    m.loft(faixa(0, 1, 3).map((k) => {
      const c: P3 = [misturar(de[0], ate[0], k), misturar(de[1], ate[1], k), misturar(z0, 0, k)];
      const h = misturar(h0, h1, suave(k));
      return retArredondado(2 * h, 2 * e, e * 0.8, m.leve ? 1 : 2).map(([u, v]): P3 => [l * (c[0] + n[0] * u), c[1] + n[1] * u, c[2] + v]);
    }), 60, false);
  };
  for (const l of [1, -1]) {
    m.tinta(T.plastico, 0.8);
    raio(l, [0.062, 0.014], [0.182, 0.018], 0.027, 0.021, 0.004, 0.011);
    m.tinta(T.aco, 0.9);
    raio(l, [0.064, -0.02], [0.18, -0.012], 0.006, 0.005, 0.0, 0.012);
    raio(l, [0.03, -0.062], [0.058, -0.152], 0.0105, 0.0125, 0.006, 0.009);
    if (m.leve) continue;
    m.tinta(T.calotaEscura, 0.9);
    for (const [x, y] of [[0.098, 0.026], [0.124, 0.027], [0.098, 0.004], [0.124, 0.005]] as const) m.caixa([l * x, y, -0.0075], [0.021, 0.0165, 0.006], 0.002);
  }
  // insígnia da família
  const hex = (k: number, z: number): P3[] => faixa(0, 1, 6).slice(0, 6).map((q) => [k * Math.sin(q * 2 * Math.PI), k * Math.cos(q * 2 * Math.PI) - 0.006, z]);
  m.tinta(T.cromado, 0.9);
  m.grade([hex(0.021, -0.02), hex(0.021, -0.0258), hex(0.0165, -0.0268), hex(0.0155, -0.022)], { fechaJ: true, fora: [0, 0, -1], limiar: 20 });
  m.caixa([0, -0.006, -0.0252], [0.0045, 0.03, 0.003], 0, [0, 0, 0.52]);
}
