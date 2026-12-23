/** Faróis, grade, lanternas, para-choques, frisos, espelhos, caixas de roda e fundo do carro. */
import { Euler, Matrix4 } from 'three';
import {
  EIXO_D,
  EIXO_T,
  S_FIM,
  Y_ARCO,
  choque,
  corpo,
  deslocaPlanta,
  naLateral,
  normalCorpo,
  parabrisa,
  plantaDe,
  sDeZ,
  sFrente,
  sTras,
  tOmbro,
  tampa,
  yDeT,
  zColunaC,
  zDeS,
} from './forma';
import { presoNoCorpo, S_LINHAS, X_LANTERNA, Z_LANTERNA, Z_PISCA, zFundoCapo } from './carroceria';
import { ambos, base, circulo } from '../comum/pecas';
import type { Pecas } from '../comum/pecas';
import type { PoseEspelho } from '../comum/montagem';
import { arredondar, deslocar, faixa, fundo, limitar, linhas, misturar, normalDe, retArredondado, soma } from '../comum/malha';
import type { Malha, Mapa, P2, P3 } from '../comum/malha';
import { JANELA, T } from '../comum/materiais';

const X_GRADE = 0.292;
const X_FAROL_D = 0.302;
const X_FAROL_F = 0.6;
const T_FAROL_B = 0.598;
const T_FAROL_C = 0.727;

const uvLente = (s: number, t: number): P2 => [s * 22, t * 22];

/** Lente com canaletas horizontais, para fora da chapa. */
const canelado = (passo: number, altura: number, t0: number): Mapa => ({
  sinal: 1,
  p(s, t) {
    const n = normalCorpo(s, t);
    const f = (((t - t0) / passo) % 1 + 1) % 1;
    return soma(corpo.p(s, t), n, altura * Math.sin(Math.PI * f) ** 0.7);
  },
});

const BORDA_LENTE: P2[] = [[0, 0], [0.0016, 0.0008], [0.003, 0.0035], [0.003, 0.014]];

export function construirDetalhes(p: Pecas) {
  ambos(p, (lado) => {
    frente(p, lado);
    traseira(p, lado);
    paraChoques(p.paleta);
    frisos(p.paleta);
    macaneta(p.paleta);
    respiroColuna(p.paleta);
    caixaDeRoda(p.paleta, EIXO_D, 0.375);
    caixaDeRoda(p.paleta, EIXO_T, 0.5);
    limpador(p.paleta, lado);
  });
  emblema(p.paleta);
  placas(p);
  tampaCombustivel(p);
  fundoDoCarro(p.paleta);
  antena(p.paleta);
  limpadorTraseiro(p.paleta);
}

// ------------------------------------------------------------ frente

function frente(p: Pecas, lado: 1 | -1) {
  const m = p.paleta;
  const farol: P2[] = [
    [sFrente(X_FAROL_D), T_FAROL_B],
    [sFrente(X_FAROL_F), T_FAROL_B],
    [sFrente(X_FAROL_F), T_FAROL_C],
    [sFrente(X_FAROL_D), T_FAROL_C],
  ];
  const vaoFarol = arredondar(farol, 0.012, 4);
  // o topo do pisca acompanha o ombro do para-lama, que sobe para trás
  const s2 = sFrente(X_FAROL_F + 0.009);
  const s3 = sDeZ(Z_PISCA + 0.004);
  const topo = (s: number, folga: number) => Math.max(T_FAROL_C, tOmbro(zDeS(s)) - 0.014 - folga);
  const pisca = arredondar([
    [s2, T_FAROL_B, 0.006],
    [s3, T_FAROL_B, 0.006],
    [s3, topo(s3, 0.0035), 0.006],
    ...faixa(s3, s2, 6).slice(1, -1).map((s) => [s, topo(s, 0.0035)]),
    [s2, T_FAROL_C, 0.006],
  ], 0, 3);
  const grade = arredondar([[0, T_FAROL_B], [sFrente(X_GRADE), T_FAROL_B, 0.012], [sFrente(X_GRADE), T_FAROL_C, 0.012], [0, T_FAROL_C]], 0, 4);

  // máscara preta em volta de tudo
  m.tinta(T.plastico);
  const mascara: P2[] = [
    [0, 0.727], [0, 0.738], ...faixa(s2, sDeZ(Z_PISCA - 0.02), 6).map((s): P2 => [s, topo(s, -0.007)]), [sDeZ(Z_PISCA - 0.02), 0.53], [0, 0.53], [0, T_FAROL_B],
    ...grade.filter(([s]) => s > 1e-6),
  ];
  m.painel(corpo, mascara, { us: S_LINHAS, vs: [], prof: 0.0045, furos: [deslocar(vaoFarol, 0.001), deslocar(pisca, -0.004)] });

  // farol: carcaça, refletor canelado e lente
  m.tinta(T.plastico, 0.6);
  m.beirada(corpo, vaoFarol, [[0, 0.0045], [0.003, 0.006], [0.004, 0.02]], { paraDentro: true });
  const s0 = sFrente(X_FAROL_D) + 0.004;
  const s1 = sFrente(X_FAROL_F) - 0.004;
  const t0 = T_FAROL_B + 0.004;
  const t1 = T_FAROL_C - 0.004;
  const parabola: Mapa = {
    sinal: 1,
    p(u, v) {
      const s = misturar(s0, s1, (u + 1) / 2);
      const t = misturar(t0, t1, (v + 1) / 2);
      const r = Math.max(Math.abs(u) ** 3, Math.abs(v) ** 3);
      const prof = misturar(0.062, 0.014, r) - 0.012 * (1 - Math.min(1, Math.hypot(u * 1.6, v)));
      return fundo(corpo, s, t, prof);
    },
  };
  const us = linhas(faixa(-1, 1, 16));
  const vs = faixa(-1, 1, 8);
  p.farol.grade(us.map((u) => vs.map((v) => parabola.p(u, v))), { fora: [0, 0, 1], limiar: 50, uv: (i, j) => [us[i]! * 2.6, vs[j]! * 1.2] });
  // lâmpada com capuz cromado
  const c = parabola.p(-0.05, 0);
  const n = normalCorpo(misturar(s0, s1, 0.47), (t0 + t1) / 2);
  m.tinta(T.cromado);
  m.com(base(soma(c, n, 0.012), n), () => {
    m.loft([[0.017, -0.012], [0.018, 0.006], [0.014, 0.013], [0.004, 0.016]].map(([r, z]) => circulo(r!, z!, 14)), 50);
  });
  // lente de vidro abaulada
  p.vidro.corVertice(0.03, 0.032, 0.034, 0.1);
  const abaulada: Mapa = {
    sinal: 1,
    p(s, t) {
      const u = (s - s0) / (s1 - s0) * 2 - 1;
      const v = (t - t0) / (t1 - t0) * 2 - 1;
      return soma(corpo.p(s, t), normalCorpo(s, t), 0.005 * (1 - Math.max(u * u, v * v)) - 0.003);
    },
  };
  p.vidro.painel(abaulada, deslocar(vaoFarol, -0.003), { us: faixa(s0, s1, 8), vs: faixa(t0, t1, 5) });
  p.vidro.corVertice(0.012, 0.02, 0.017, 0.3);

  // pisca que abraça o canto
  const seta = lado === 1 ? p.setaEsquerda : p.setaDireita;
  const mapaPisca = canelado(0.0155, 0.0022, T_FAROL_B);
  seta.painel(mapaPisca, deslocar(pisca, -0.003), { us: S_LINHAS, vs: faixa(T_FAROL_B, T_FAROL_C + 0.02, 20), borda: BORDA_LENTE, uv: uvLente });

  // grade: moldura funda, lâminas com perfil de asa e colmeia escura atrás
  m.tinta(T.plastico, 0.55);
  m.beirada(corpo, grade, [[0, 0.0045], [0.002, 0.005], [0.003, 0.04]], { paraDentro: true, parado: (a, b) => a[0] < 1e-6 && b[0] < 1e-6 });
  m.tinta(T.vazio, 0.08);
  const sg = faixa(0, sFrente(X_GRADE), 5);
  m.grade([T_FAROL_B, T_FAROL_C].map((t) => sg.map((s) => fundo(corpo, s, t, 0.042))), { fora: [0, 0, 1] });
  m.tinta(T.plastico, 0.95);
  const laminas = 4;
  for (let k = 0; k < laminas; k++) {
    const t = misturar(T_FAROL_B, T_FAROL_C, (k + 0.5) / laminas);
    const sl = faixa(0, sFrente(X_GRADE) - 0.004, 6);
    const perfil: P2[] = [[0.03, 0.004], [0.008, 0.0068], [0.0045, 0.0045], [0.004, -0.001], [0.008, -0.0045], [0.03, -0.004]];
    m.grade(sl.map((s) => perfil.map(([d, dt]) => fundo(corpo, s, t + dt, d))), { fora: [0, 0.2, 1], limiar: 45, ao: (_i, j) => [0.2, 0.8, 1, 1, 0.8, 0.2][j]! });
  }

  // tomada de ar da saia
  m.tinta(T.vazio, 0.1);
  m.grade([0.24, 0.37].map((t) => faixa(0, sFrente(0.4), 4).map((s) => fundo(corpo, s, t, 0.035))), { fora: [0, 0, 1] });
  m.tinta(T.plastico, 0.6);
  for (const t of [0.276, 0.303, 0.33])
    m.grade(faixa(0, sFrente(0.355), 5).map((s) => ([[0.03, 0.004], [0.006, 0.005], [0.006, -0.004], [0.03, -0.004]] as P2[]).map(([d, dt]) => fundo(corpo, s, t + dt, d))), { fora: [0, 0, 1], limiar: 45 });
  // lábio inferior
  m.tinta(T.plastico, 0.6);
  const sl = linhas(faixa(0, sFrente(0.6), 6), faixa(sFrente(0.6), sDeZ(1.56), 12));
  m.grade(sl.map((s) => ([[0.004, 0.24], [-0.008, 0.236], [-0.01, 0.222], [0.004, 0.186], [0.03, 0.184]] as P2[]).map(([d, t]) => fundo(corpo, s, t, d))), { fora: [0.5, 0, 1], limiar: 40 });
}

/** Emblema inventado: hexágono vazado com uma faixa em diagonal. */
function emblema(m: Malha) {
  const hex = (r: number, z: number): P3[] => faixa(0, 1, 6).slice(0, 6).map((k) => [r * Math.sin(k * 2 * Math.PI), r * Math.cos(k * 2 * Math.PI), z]);
  const faz = (r: number) => {
    m.tinta(T.plastico);
    m.loft([hex(r * 1.04, -0.012), hex(r * 1.04, 0.001), hex(r * 0.98, 0.003)], 20);
    m.tinta(T.cromado);
    m.grade([hex(r, 0.003), hex(r * 0.97, 0.0055), hex(r * 0.8, 0.0055), hex(r * 0.76, 0.003)], { fechaJ: true, fora: [0, 0, 1], limiar: 20 });
    m.caixa([0, 0, 0.0035], [r * 0.2, r * 1.5, 0.004], 0.0012, [0, 0, -0.52]);
  };
  const t = (T_FAROL_B + T_FAROL_C) / 2;
  m.com(base(soma(corpo.p(0, t), normalCorpo(0, t), -0.002), normalCorpo(0, t)), () => faz(0.041));
  // pequeno na tampa
  const q = tampa.p(0, 0.08);
  m.com(base(q, normalDe(tampa, 0, 0.08)), () => faz(0.019));
}

// ------------------------------------------------------------ traseira

function traseira(p: Pecas, lado: 1 | -1) {
  const m = p.paleta;
  const sa = sTras(X_LANTERNA + 0.004);
  const sb = sDeZ(Z_LANTERNA - 0.004);
  const T0 = 0.592;
  const T1 = 0.773;
  const TM = 0.659;
  m.tinta(T.plastico, 0.8);
  m.painel(corpo, [[sa + 0.012, T0 - 0.012], [sb - 0.012, T0 - 0.012], [sb - 0.012, T1 + 0.012], [sa + 0.012, T1 + 0.012]], { us: S_LINHAS, vs: [], prof: 0.0045 });
  const lente = (malha: Malha, s0: number, s1: number, a: number, b: number, r = 0.005) => {
    const mapa = canelado(0.0226, 0.0034, T0);
    malha.painel(mapa, deslocar(arredondar([[s0, a], [s1, a], [s1, b], [s0, b]], r, 3), -0.004), {
      us: S_LINHAS,
      vs: faixa(T0, T1, 24),
      borda: BORDA_LENTE,
      uv: uvLente,
    });
  };
  const meio = sTras(0.565);
  lente(p.freio, sa, sb, TM, T1);
  lente(p.re, sa, meio, T0, TM);
  lente(lado === 1 ? p.setaEsquerda : p.setaDireita, meio, sb, T0, TM);

  // nicho da placa
  m.tinta(T.plastico, 0.55);
  const nicho: P2[] = arredondar([[S_FIM, 0.6], [sTras(0.262), 0.6, 0.012], [sTras(0.25), 0.752, 0.012], [S_FIM, 0.752]], 0, 4);
  const centro = (a: P2, b: P2) => a[0] > S_FIM - 1e-6 && b[0] > S_FIM - 1e-6;
  m.beirada(corpo, nicho, [[0, 0.003], [0.004, 0.022]], { paraDentro: true, parado: centro });
  m.painel(corpo, deslocar(nicho, -0.004, centro), { us: [], vs: [0.65, 0.7], prof: 0.022 });
  // luz de placa e puxador da tampa
  m.tinta(T.plastico);
  m.caixa([0.115, yDeT(0.744, -1.77), -1.765], [0.075, 0.016, 0.03], 0.004);
  m.tinta(T.brancoFosco);
  m.caixa([0.115, yDeT(0.735, -1.77), -1.768], [0.05, 0.004, 0.018], 0.001);
}

function placas(p: Pecas) {
  const m = p.paleta;
  const poe = (c: P3, n: P3) => {
    const b = base(c, n);
    m.tinta(T.plastico);
    m.com(b, () => m.caixa([0, 0, -0.004], [0.406, 0.136, 0.007], 0.002));
    p.placas.com(b, () => p.placas.retangulo([0, 0, 0.0008], 0.4, 0.13, [0, 0, 0], JANELA.placa));
  };
  const tT = 0.668;
  poe(fundo(corpo, S_FIM, tT, 0.012), normalCorpo(S_FIM, tT));
  // dianteira, presa no para-choque
  const f = choque(0.088).p(0, 0.476);
  poe([f[0], f[1], f[2] + 0.0055], [0, 0.03, 1]);
}

// ------------------------------------------------------------ para-choques e frisos

/** Perfil do para-choque: [salto relativo, altura nominal]. O sulco pega a linha do friso lateral. */
const PERFIL_CHOQUE: P2[] = [
  [-0.45, 0.571], [0.3, 0.574], [0.7, 0.57], [0.92, 0.558], [1.0, 0.538],
  [1.0, 0.5195], [0.95, 0.5165], [0.95, 0.5055], [1.0, 0.5025],
  [0.985, 0.45], [0.95, 0.42], [0.88, 0.398], [0.74, 0.386], [-0.45, 0.38],
];
export const SALTO_D = 0.086;
export const SALTO_T = 0.072;

function paraChoques(m: Malha) {
  m.tinta(T.plasticoGasto, 1);
  const faz = (ss: number[], salto: number, sPonta: number, fora: P3) => {
    m.grade(
      ss.map((s) => {
        const e = Math.sqrt(limitar(Math.abs(s - sPonta) / 0.02));
        return PERFIL_CHOQUE.map(([o, t]): P3 => {
          const w = plantaDe(s).ponta;
          const d = misturar(0.024, salto, w) * o * misturar(0.25, 1, e) - (1 - e) * 0.004;
          const tt = misturar(0.478, t, misturar(0.94, 1, e));
          const q = deslocaPlanta(s, d);
          return [q[0], yDeT(tt, zDeS(s)), q[2]];
        });
      }),
      { fora, limiar: 38, ao: (_i, j) => (j === 0 ? 0.3 : j > 11 ? 0.35 : 1) },
    );
  };
  const pontaD = sDeZ(1.532);
  const pontaT = sDeZ(-1.536);
  faz(linhas(faixa(0, sFrente(0.58), 8), faixa(sFrente(0.58), sDeZ(1.74), 14), faixa(sDeZ(1.74), pontaD - 0.02, 4), faixa(pontaD - 0.02, pontaD, 4)), SALTO_D, pontaD, [0.5, 0, 1]);
  faz(linhas(faixa(pontaT, pontaT + 0.02, 4), faixa(pontaT + 0.02, sDeZ(-1.66), 4), faixa(sDeZ(-1.66), sTras(0.6), 14), faixa(sTras(0.6), S_FIM, 8)), SALTO_T, pontaT, [0.5, 0, -1]);
}

function frisos(m: Malha) {
  m.tinta(T.plastico);
  const friso = (z0: number, z1: number) => {
    const n = Math.max(3, Math.round(Math.abs(z1 - z0) / 0.14));
    const zs = [z0, z0 - 0.004, z0 - 0.016, ...faixa(z0 - 0.05, z1 + 0.05, n), z1 + 0.016, z1 + 0.004, z1];
    m.grade(
      zs.map((z, i) => {
        const k = [0.1, 0.6, 1][Math.min(i, zs.length - 1 - i)] ?? 1;
        const perfil: P2[] = [[-0.002, 0.496], [0.007, 0.4985], [0.0102, 0.504], [0.0102, 0.5145], [0.0085, 0.517], [0.0085, 0.521], [0.0102, 0.5235], [0.0102, 0.534], [0.007, 0.5395], [-0.002, 0.542]];
        return perfil.map(([d, t]) => fundo(corpo, sDeZ(z), misturar(0.519, t, misturar(0.8, 1, k)), -d * k));
      }),
      { fora: [1, 0, 0], limiar: 40 },
    );
  };
  friso(0.785, 0.614);
  friso(0.6, -0.578);
  friso(-0.592, -0.785);
  // pestana de borracha na base do vidro da porta
  m.tinta(T.borracha);
  m.grade(
    faixa(0.45, -0.545, 8).map((z) => ([[0.0, 0.877], [0.0035, 0.8785], [0.0035, 0.8885], [-0.004, 0.891]] as P2[]).map(([d, t]) => fundo(corpo, sDeZ(z), t, -d))),
    { fora: [1, 0, 0], limiar: 60 },
  );
}

function macaneta(m: Malha) {
  m.com(presoNoCorpo(sDeZ(-0.465), 0.778), () => {
    // caixa funda e puxador de alavanca
    m.tinta(T.plastico);
    const f = arredondar([[-0.082, -0.021], [0.082, -0.021], [0.082, 0.021], [-0.082, 0.021]], 0.008, 3);
    const nivel = (k: number, z: number): P3[] => f.map(([x, y]) => [x * k, y * (k > 0.97 ? k : k - 0.12), z]);
    m.grade([nivel(1, -0.002), nivel(1, 0.0035), nivel(0.985, 0.005), nivel(0.955, 0.005), nivel(0.93, -0.012)], { fechaJ: true, fora: [0, 0, 1], limiar: 40 });
    m.tinta(T.vazio, 0.2);
    m.tampa(nivel(0.93, -0.012), [0, 0, 1]);
    m.tinta(T.plastico);
    m.caixa([0.008, 0.005, 0.004], [0.118, 0.018, 0.008], 0.003);
    m.tinta(T.cromado);
    m.loft([circulo(0.0065, 0, 10), circulo(0.0065, 0.0065, 10), circulo(0.0045, 0.0072, 10)].map((r) => r.map((q) => soma(q, [-0.066, 0.002, 0]))), 40);
  });
}

/** Saída de ar da coluna traseira: três fendas inclinadas como a tampa. */
function respiroColuna(m: Malha) {
  const centro = 0.985;
  const z = (t: number, k: number) => misturar(-1.345, zColunaC(t) + 0.085, k) + (t - centro) * 0.35;
  const c = arredondar(
    [[0.925, 0], [0.925, 1], [1.04, 1], [1.04, 0]].map(([t, k]) => [sDeZ(z(t!, k!)), t!]),
    0.012,
    3,
  );
  m.tinta(T.plastico);
  m.painel(corpo, c, { us: S_LINHAS, vs: [], prof: -0.004, borda: [[0, 0], [0.002, 0.001], [0.003, 0.004], [0.003, 0.008]] });
  for (const t of [0.95, 0.982, 1.014]) {
    m.tinta(T.vazio, 0.1);
    const a = [sDeZ(z(t, 0.12)), sDeZ(z(t, 0.88))] as const;
    m.painel(corpo, arredondar([[a[0], t - 0.0075], [a[1], t - 0.0075], [a[1], t + 0.0075], [a[0], t + 0.0075]], 0.004, 2), { us: [], vs: [], prof: -0.0045 });
    m.tinta(T.plastico);
    m.grade([a[0], a[1]].map((s) => ([[0.004, t + 0.0085], [0.0085, t + 0.0075], [0.0085, t + 0.0055], [0.0045, t + 0.001]] as P2[]).map(([d, y]) => fundo(corpo, s, y, -d))), { fora: [1, 0, 0], limiar: 40 });
  }
}

/** Bocal do combustível: só no lado direito. */
function tampaCombustivel(p: Pecas) {
  const s = sDeZ(-1.36);
  const t = 0.781;
  const disco = (r: number): P2[] => faixa(0, 1, 28).slice(0, 28).map((k) => [s + r * Math.cos(k * 2 * Math.PI), t + r * Math.sin(k * 2 * Math.PI)]);
  const espelho = new Matrix4().makeScale(-1, 1, 1);
  p.paleta.com(espelho, () => {
    p.paleta.tinta(T.vazio, 0.1);
    p.paleta.beirada(corpo, disco(0.0565), [[0, -0.0003], [0.0035, -0.0003]], {});
  });
  p.pintura.tinta(0);
  p.pintura.com(espelho, () => p.pintura.painel(corpo, disco(0.0535), { us: [s - 0.03, s, s + 0.03], vs: [t - 0.03, t, t + 0.03], prof: -0.0012, borda: [[0, 0], [0.0014, 0.0004], [0.0024, 0.0016]] }));
}

// ------------------------------------------------------------ limpadores e antena

function braco(m: Malha, eixo: P3, linha: P3[], n: P3) {
  m.tinta(T.acoPreto);
  m.com(base(eixo, n), () => m.loft([circulo(0.012, -0.012, 10), circulo(0.012, 0.006, 10), circulo(0.007, 0.01, 10)], 40));
  const meio = linha[Math.floor(linha.length / 2)]!;
  m.tubo([soma(eixo, n, 0.004), soma(misturarP(eixo, meio, 0.5), n, 0.012), soma(meio, n, 0.012)], 0.0038, 5);
  m.tinta(T.borracha);
  m.tubo(linha.map((q) => soma(q, n, 0.003)), 0.0036, 4);
  m.tinta(T.acoPreto);
  m.tubo(linha.map((q) => soma(q, n, 0.0085)), 0.0026, 4);
}
const misturarP = (a: P3, b: P3, t: number): P3 => [misturar(a[0], b[0], t), misturar(a[1], b[1], t), misturar(a[2], b[2], t)];

/** Limpadores lado a lado, os dois varrendo para o mesmo lado: não são espelhados. */
function limpador(m: Malha, lado: 1 | -1) {
  // dentro de `ambos` o lado direito vem espelhado; desfaz para os dois ficarem paralelos
  const espelho = lado === -1 ? new Matrix4().makeScale(-1, 1, 1) : new Matrix4();
  m.com(espelho, () => {
    const a0 = lado === 1 ? 0.86 : -0.02;
    const larg = 0.74;
    const linha = faixa(0, 1, 6).map((k): P3 => {
      const a = a0 - larg * k * 0.9;
      const v = 0.055 + 0.03 * k;
      return soma(parabrisa.p(a, v), normalDe(parabrisa, a, v), 0.003);
    });
    const ae = a0 - larg * 0.98;
    const xe = parabrisa.p(ae, 0);
    const n = normalDe(parabrisa, ae, 0.05);
    braco(m, [xe[0], xe[1] - 0.006, misturar(xe[2], zFundoCapo(Math.abs(xe[0])), 0.35)], linha, n);
  });
}

function limpadorTraseiro(m: Malha) {
  const linha = faixa(0, 1, 5).map((k): P3 => {
    const a = misturar(0.02, 0.62, k);
    return soma(tampa.p(a, 0.232), normalDe(tampa, a, 0.232), 0.003);
  });
  const e = tampa.p(0, 0.13);
  braco(m, e, linha, normalDe(tampa, 0, 0.13));
}

function antena(m: Malha) {
  const b: P3 = [-0.665, 0.876, 0.74];
  m.tinta(T.plastico);
  m.com(base(b, [0, 1, 0.08]), () => m.loft([circulo(0.013, -0.01, 10), circulo(0.011, 0.006, 10), circulo(0.005, 0.016, 10)], 40));
  m.tinta(T.aco);
  m.tubo([b, soma(b, [-0.02, 0.25, -0.12]), soma(b, [-0.04, 0.47, -0.226])], (i) => [0.0024, 0.0018, 0.0012][i]!, 5, { tampa: true });
}

// ------------------------------------------------------------ espelhos externos

export function espelhoExterno(m: Malha, lado: 1 | -1, pose: PoseEspelho) {
  // triângulo que fecha o canto do vidro da porta
  m.tinta(T.plastico);
  const c = pose.centro;
  const l = (z: number, t: number): P2 => [sDeZ(z), t];
  const triangulo = arredondar([l(0.505, 0.876), l(0.335, 0.876), l(0.335, 0.925), l(0.42, 0.935)], 0.01, 2);
  const lad = new Matrix4().makeScale(lado, 1, 1);
  m.com(lad, () => m.painel(corpo, triangulo, { us: [], vs: [], prof: -0.004, borda: [[0, 0], [0.003, 0.002], [0.004, 0.012]] }));
  m.tinta(T.painel, 0.8);
  m.com(lad, () => m.painel(corpo, deslocar(triangulo, 0.012), { us: [], vs: [], prof: 0.02, avesso: true }));
  m.tinta(T.plastico);
  // haste
  const pe = naLateral(0.385, 0.902);
  const x = Math.abs(c[0]);
  m.com(lad, () =>
    m.loft(
      [0, 0.5, 1].map((k) => {
        const q = misturarP(soma(pe, [-0.004, 0, 0]), [x - pose.largura * 0.42, c[1] - 0.012, c[2] + 0.03], k);
        const [h, d] = [misturar(0.036, 0.03, k), misturar(0.05, 0.036, k)];
        return retArredondado(d, h, 0.011, 2).map(([a, b]): P3 => [q[0], q[1] + b, q[2] + a]);
      }),
      60,
      false,
    ),
  );
  // concha: abre para trás, no plano do espelho
  const L = pose.largura + 0.022;
  const A = pose.altura + 0.022;
  const n = pose.normal;
  m.com(base(c, n), () => {
    const anel = (k: number, z: number, r = 0.022): P3[] => retArredondado(L * k, A * k, r * k, 4).map(([a, b]) => [a, b, z]);
    m.grade(
      [anel(0.93, -0.001), anel(0.93, 0.007), anel(0.965, 0.0095), anel(1, 0.006), anel(1.01, -0.012), anel(0.97, -0.034), anel(0.84, -0.054), anel(0.6, -0.066), anel(0.25, -0.071), anel(0.02, -0.072)],
      { fechaJ: true, fora: [0, 0, -1], limiar: 55 },
    );
  });
}

/** Retrovisor de dentro: concha fina e pé colado no para-brisa. */
export function conchaInterna(m: Malha, pose: PoseEspelho) {
  m.tinta(T.plastico, 0.7);
  const L = pose.largura + 0.012;
  const A = pose.altura + 0.012;
  m.com(base(pose.centro, pose.normal), () => {
    const anel = (k: number, z: number): P3[] => retArredondado(L * misturar(1, k, 0.25), A * k, 0.024 * k, 4).map(([a, b]) => [a, b, z]);
    m.grade([anel(0.86, -0.0008), anel(0.9, 0.003), anel(1, 0.001), anel(1, -0.01), anel(0.85, -0.021), anel(0.4, -0.027), anel(0.03, -0.028)], { fechaJ: true, fora: [0, 0, -1], limiar: 55 });
  });
  const c = pose.centro;
  const v = parabrisa.p(0, 0.9);
  m.tubo([[c[0], c[1] + 0.005, c[2] + 0.024], [0, v[1] - 0.02, v[2] - 0.012], [0, v[1] - 0.004, v[2] - 0.012]], 0.007, 7);
}

// ------------------------------------------------------------ caixas de roda e fundo

function caixaDeRoda(m: Malha, eixo: number, xDentro: number) {
  const r = 0.352;
  const n = 20;
  const xs = [0.768, 0.7, xDentro + 0.02, xDentro];
  m.tinta(T.vazio, 0.16);
  const secao = (x: number, raio: number) =>
    faixa(-20, 200, n).map((g): P3 => {
      const a = (g * Math.PI) / 180;
      return [x, Y_ARCO + raio * Math.sin(a), eixo + raio * Math.cos(a)];
    });
  m.grade([...xs.map((x, i) => secao(x, i === 3 ? r - 0.02 : r)), secao(xDentro - 0.001, 0.02)], { fora: [0.2, -1, 0], limiar: 40 });
}

function fundoDoCarro(m: Malha) {
  const cx = (c: P3, t: P3, r = 0.01, rot?: [number, number, number]) => m.caixa(c, t, r, rot);
  m.tinta(T.vazio, 0.25);
  // assoalho com túnel e longarinas
  cx([0, 0.205, -0.02], [1.42, 0.03, 1.66]);
  cx([0, 0.235, -1.36], [0.96, 0.03, 0.86]);
  cx([0, 0.225, 1.3], [0.72, 0.03, 0.98]);
  for (const x of [-0.46, 0.46]) cx([x, 0.185, 0], [0.07, 0.05, 1.5]);
  // soleiras por baixo da chapa
  for (const x of [-0.7, 0.7]) cx([x, 0.2, 0], [0.09, 0.03, 1.62], 0.008);
  m.tinta(T.acoPreto, 0.4);
  // berço do motor, câmbio, bandejas e eixo traseiro
  cx([0, 0.2, 1.2], [0.62, 0.06, 0.12]);
  cx([0, 0.215, 1.02], [0.34, 0.12, 0.42], 0.04);
  for (const x of [-1, 1]) {
    cx([x * 0.45, 0.225, 1.17], [0.36, 0.028, 0.07], 0.01, [0, 0, x * -0.08]);
    m.tubo([[x * 0.2, 0.28, 1.17], [x * 0.58, 0.288, 1.18]], 0.013, 7);
    cx([x * 0.55, 0.255, -1.02], [0.05, 0.05, 0.36], 0.012);
    m.tubo([[x * 0.5, 0.26, -1.2], [x * 0.5, 0.46, -1.2]], 0.026, 8);
  }
  m.tubo([[-0.58, 0.262, -1.06], [0.58, 0.262, -1.06]], 0.028, 8);
  // tanque e estepe
  cx([0.02, 0.215, -0.86], [0.78, 0.1, 0.26], 0.03);
  // escapamento: cano, silencioso e ponteira
  m.tinta(T.metalEscapamento, 0.5);
  m.tubo([[-0.1, 0.19, 0.95], [-0.14, 0.166, 0.6], [-0.14, 0.166, -0.6], [-0.3, 0.2, -0.86], [-0.34, 0.3, -1.1], [-0.36, 0.25, -1.3]], 0.02, 8);
  m.com(new Matrix4().makeRotationFromEuler(new Euler(0, 0, Math.PI / 2)).setPosition(-0.26, 0.255, -1.5), () => {
    m.loft([[0.05, -0.2], [0.08, -0.19], [0.085, -0.17], [0.085, 0.17], [0.08, 0.19], [0.05, 0.2]].map(([r, y]) => faixa(0, 1, 14).slice(0, 14).map((k): P3 => [r! * 0.75 * Math.cos(k * 6.2832), y!, r! * Math.sin(k * 6.2832)])), 40);
  });
  const pont: P3[] = [[-0.42, 0.25, -1.54], [-0.47, 0.243, -1.66], [-0.475, 0.236, -1.815]];
  m.tubo(pont, 0.0205, 12);
  m.tinta(T.vazio, 0.05);
  m.tubo([[-0.475, 0.236, -1.815], [-0.475, 0.238, -1.72]], 0.0165, 12, { tampa: true });
  // fecho escuro atrás dos para-choques
  m.tinta(T.vazio, 0.1);
  cx([0, 0.42, 1.78], [1.2, 0.3, 0.05]);
  cx([0, 0.42, -1.7], [1.2, 0.3, 0.05]);
}
