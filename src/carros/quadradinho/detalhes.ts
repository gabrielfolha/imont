/** Faróis, fenda da grade, lanternas, para-choques, espelhos, limpadores, caixas de roda e fundo do carro. */
import { Euler, Matrix4 } from 'three';
import { braco, presoEm, risco } from '../comum/lataria';
import { arredondar, deslocar, faixa, fundo, linhas, misturar, misturar3, normalDe, retArredondado, soma, suave } from '../comum/malha';
import type { Malha, Mapa, P2, P3 } from '../comum/malha';
import { JANELA, T } from '../comum/materiais';
import type { PoseEspelho } from '../comum/montagem';
import { ambos, base, circulo } from '../comum/pecas';
import type { Pecas } from '../comum/pecas';
import { caixa } from './arcos';
import { FENDA, MACANETAS, S_LINHAS, X_FAROL, X_LANTERNA, Y_LANTERNA, Z_LANTERNA, Z_PISCA, discoNaChapa, tComY, tintaVidro } from './carroceria';
import {
  EIXO_D, EIXO_T, S_FIM, VINCO, Y_ARCO, capo, corpo, deFrente, deslocaPlanta, lado, naPlanta, noLado, normalCorpo, parabrisa, sDeZ, sFrente, sTras,
  tampa, zTampa,
} from './forma';
import { ADESIVO } from './mostradores';

const uvLente = (s: number, t: number): P2 => [s * 24, t * 24];
const espelhado = new Matrix4().makeScale(-1, 1, 1);

export function construirDetalhes(p: Pecas, completo: boolean) {
  const m = p.paleta;
  ambos(p, (l) => {
    frente(p, l, completo);
    traseira(p, l, completo);
    paraChoques(m);
    canaleta(m);
    macanetas(p, completo);
    const chapa = (z: number, y: number) => noLado(z, y)[0];
    caixa(m, { eixo: EIXO_D, y0: Y_ARCO, raio: 0.352, xFora: 0.757, xDentro: 0.37, de: -5, ate: 194, chapa });
    caixa(m, { eixo: EIXO_T, y0: Y_ARCO, raio: 0.352, xFora: 0.757, xDentro: 0.5, de: -14, ate: 182, chapa });
  });
  placas(p);
  bocal(m, completo);
  fundoDoCarro(m, completo);
  limpadores(m);
  if (completo) {
    emblemas(m);
    respiros(m);
  }
}

// ------------------------------------------------------------ frente

const Y_FAROL = [0.607, 0.7305] as const;

function frente(p: Pecas, l: 1 | -1, completo: boolean) {
  const m = p.paleta;
  const [y0, y1] = Y_FAROL;
  const [s0, s1] = [sFrente(X_FAROL + 0.003), sFrente(0.583)];
  const [s2, s3] = [sFrente(0.59), sDeZ(Z_PISCA + 0.003)];
  const lados = completo ? 4 : 2;
  const quadro = (a: number, b: number, folga: number): P2[] => arredondar(
    [...faixa(a, b, lados).map((s, i): [number, number, number?] => [s, tComY(s, y0 + folga), i % lados ? 0 : 0.006]), ...faixa(b, a, lados).map((s, i): [number, number, number?] => [s, tComY(s, y1 - folga), i % lados ? 0 : 0.006])], 0, completo ? 2 : 1);
  const farol = quadro(s0, s1, 0);
  const pisca = quadro(s2, s3, 0);

  // caixa preta em volta e entre as duas lentes
  m.tinta(T.plastico, 0.5);
  m.beirada(corpo, farol, [[0, 0.001], [0.002, 0.004], [0.003, 0.03]], { paraDentro: true });
  m.beirada(corpo, pisca, [[0, 0.001], [0.002, 0.004], [0.003, 0.022]], { paraDentro: true });
  m.tinta(T.plastico, 0.35);
  m.painel(corpo, [[s1 - 0.001, tComY(s1, y0)], [s2 + 0.001, tComY(s2, y0)], [s2 + 0.001, tComY(s2, y1)], [s1 - 0.001, tComY(s1, y1)]], { us: [], vs: [], prof: 0.004 });

  // refletor em parábola, com a lâmpada na frente
  const parabola = (u: number, v: number): P3 => {
    const s = misturar(s0 + 0.003, s1 - 0.003, (u + 1) / 2);
    const r = Math.max(Math.abs(u) ** 3.4, Math.abs(v) ** 3);
    return fundo(corpo, s, tComY(s, misturar(y0 + 0.004, y1 - 0.004, (v + 1) / 2)), misturar(0.058, 0.02, r) - 0.014 * (1 - Math.min(1, Math.hypot(u * 1.7, v))));
  };
  const us = faixa(-1, 1, completo ? 14 : 4);
  const vs = faixa(-1, 1, completo ? 8 : 3);
  p.farol.grade(us.map((u) => vs.map((v) => parabola(u, v))), { fora: [0, 0, 1], limiar: 50, uv: (i, j) => [us[i]! * 2.4, vs[j]! * 1.2] });
  const sm = (s0 + s1) / 2;
  const ym = (y0 + y1) / 2;
  if (completo) {
    const n = normalCorpo(sm, ym);
    m.tinta(T.cromado);
    m.com(base(soma(parabola(0, 0), n, 0.006), n), () => m.loft([[0.019, -0.012], [0.02, 0.004], [0.016, 0.012], [0.004, 0.015]].map(([r, z]) => circulo(r!, z!, 12)), 50));
  }

  // pisca de canto: refletor claro por dentro, filtro âmbar atrás da lente transparente
  const sm2 = misturar(s2, s3, 0.42);
  const faixaPisca = (malha: Malha, a: number, b: number, prof: number) => {
    const ss = faixa(a, b, completo ? 6 : 3);
    malha.grade([y0 + 0.003, ym, y1 - 0.003].map((y) => ss.map((s) => fundo(corpo, s, tComY(s, y), prof))), { fora: [0.5, 0, 1], limiar: 60, uv: (i, j) => [ss[j]! * 24, i * 1.6] });
  };
  faixaPisca(p.farol, s2 + 0.003, sm2, 0.014);
  faixaPisca(l === 1 ? p.setaEsquerda : p.setaDireita, sm2, s3 - 0.003, 0.0075);

  // lentes de vidro, levemente abauladas
  p.vidro.corVertice(0.035, 0.04, 0.039, 0.13);
  const lente = (c: P2[], a: number, b: number, salto: number) => {
    const abaulada: Mapa = {
      sinal: 1,
      p(s, t) {
        const u = ((s - a) / (b - a)) * 2 - 1;
        return soma(corpo.p(s, t), normalCorpo(s, t), salto * (1 - u * u));
      },
    };
    p.vidro.painel(abaulada, deslocar(c, -0.0015), { us: faixa(a, b, completo ? 7 : 3), vs: [tComY(a, ym)], prof: 0.001 });
  };
  lente(farol, s0, s1, 0.0025);
  lente(pisca, s2, s3, 0.0005);
  tintaVidro(p.vidro);

  // prateleira escura entre o painel e o capô: a fresta fica igual de ponta a ponta
  m.tinta(T.vazio, 0.02);
  const sF = faixa(0, sDeZ(Z_PISCA), completo ? 10 : 4);
  m.grade([[0.7305, 0.004], [0.7335, 0.012], [0.734, 0.06]].map(([y, d]) => sF.map((s) => fundo(corpo, s, tComY(s, y!), d!))), { fora: [0, 0.4, 1] });

  // fenda da grade: fundo preto e réguas finas
  const centro = (a: P2, b: P2) => a[0] < 1e-6 && b[0] < 1e-6;
  m.tinta(T.plastico, 0.35);
  m.beirada(corpo, FENDA, [[-0.0035, 0.009], [0.001, 0.011], [0.003, 0.028]], { paraDentro: true, parado: centro });
  m.tinta(T.vazio, 0.06);
  m.painel(corpo, FENDA, { us: [], vs: [], prof: 0.028 });
  if (completo) {
    m.tinta(T.plastico, 0.85);
    for (let k = 0; k < 5; k++) {
      const y = 0.643 + k * 0.0146;
      const x = misturar(0.262, 0.294, (y - 0.634) / 0.077) - 0.003;
      m.grade(faixa(0, sFrente(x), 4).map((s) => ([[0.026, 0.002], [0.01, 0.0032], [0.0085, 0], [0.01, -0.0028], [0.026, -0.002]] as P2[]).map(([d, dy]) => fundo(corpo, s, tComY(s, y + dy), d))), { fora: [0, 0.2, 1], limiar: 50, ao: (_i, j) => [0.15, 0.9, 1, 0.8, 0.15][j]! });
    }
    for (let k = 0; k < 9; k++) {
      const s = sFrente(0.03 + k * 0.029);
      m.grade([0.637, 0.709].map((y) => [-0.0012, 0.0012].map((d) => fundo(corpo, s + d, tComY(s, y), 0.013))), { fora: [0, 0, 1] });
    }
  }
}

/** Emblema inventado: hexágono vazado com uma faixa em diagonal. */
function emblemas(m: Malha) {
  const hex = (r: number, z: number): P3[] => circulo(r, z, 6).map(([x, y, w]): P3 => [y, x, w]);
  const faz = (r: number) => {
    m.tinta(T.plastico);
    m.loft([hex(r * 1.06, -0.014), hex(r * 1.06, 0.001), hex(r, 0.003)], 20);
    m.tinta(T.cromado);
    m.grade([hex(r, 0.003), hex(r * 0.97, 0.0055), hex(r * 0.8, 0.0055), hex(r * 0.76, 0.003)], { fechaJ: true, fora: [0, 0, 1], limiar: 20 });
    m.caixa([0, 0, 0.0035], [r * 0.2, r * 1.5, 0.004], 0.0012, [0, 0, -0.52]);
  };
  const [s, t] = deFrente(0, 0.672);
  m.com(base(fundo(corpo, s, t, 0.004), normalCorpo(s, t)), () => faz(0.036));
}

// ------------------------------------------------------------ traseira

function traseira(p: Pecas, l: 1 | -1, completo: boolean) {
  const m = p.paleta;
  const [y0, y1] = Y_LANTERNA;
  const [sa, sb] = [sTras(X_LANTERNA + 0.003), sDeZ(Z_LANTERNA - 0.003)];
  const corte = 0.777;
  m.tinta(T.vazio, 0.15);
  m.painel(corpo, [[sa + 0.012, tComY(sa, y0 - 0.012)], [sb - 0.01, tComY(sb, y0 - 0.012)], [sb - 0.01, tComY(sb, y1 + 0.01)], [sa + 0.012, tComY(sa, y1 + 0.01)]], { us: S_LINHAS, vs: [], prof: 0.006 });
  // gomos horizontais largos, como a lente de acrílico moldado
  const gomo = 0.03;
  const canelado: Mapa = {
    sinal: 1,
    p(s, t) {
      const f = (((t - 0.62) / gomo) % 1 + 1) % 1;
      return soma(corpo.p(s, t), normalCorpo(s, t), 0.001 + 0.0016 * Math.sin(Math.PI * f) ** 0.6);
    },
  };
  const ss = S_LINHAS.filter((s) => s > sb && s < sa);
  const lente = (malha: Malha, a: number, b: number, ya: number, yb: number, furo?: P2[]) => {
    const c = arredondar([[a, tComY(a, ya), 0.006], [b, tComY(b, ya), 0.006], [b, tComY(b, yb), 0.006], [a, tComY(a, yb), 0.006]], 0, 2);
    malha.painel(canelado, deslocar(c, -0.0008), { us: ss, vs: completo ? faixa(0.62, 0.92, 30) : [], borda: [[0, 0], [0.0014, 0.0008], [0.002, 0.012]], uv: uvLente, furos: furo ? [furo] : undefined });
  };
  const re = [sTras(X_LANTERNA + 0.012), sTras(0.575)] as const;
  const vaoRe = arredondar([[re[0], tComY(re[0], 0.7), 0.005], [re[1], tComY(re[1], 0.7), 0.005], [re[1], tComY(re[1], corte - 0.006), 0.005], [re[0], tComY(re[0], corte - 0.006), 0.005]], 0, 2);
  lente(p.freio, sa, sb, y0, corte, vaoRe);
  lente(l === 1 ? p.setaEsquerda : p.setaDireita, sa, sb, corte, y1);
  p.re.painel(canelado, deslocar(vaoRe, -0.001), { us: [], vs: completo ? faixa(0.62, 0.92, 30) : [], uv: uvLente, borda: [[0, 0], [0.0012, 0.0008], [0.0016, 0.006]] });
}

function placas(p: Pecas) {
  const m = p.paleta;
  const poe = (c: P3, n: P3) => {
    const b = base(c, n);
    m.tinta(T.plastico);
    m.com(b, () => m.caixa([0, 0, -0.004], [0.406, 0.136, 0.007], 0.002));
    p.placas.com(b, () => p.placas.retangulo([0, 0, 0.0008], 0.4, 0.13, [0, 0, 0], JANELA.placa));
  };
  const tT = tComY(S_FIM, 0.728);
  const nT = normalCorpo(S_FIM, tT);
  poe(soma(corpo.p(S_FIM, tT), nT, 0.012), nT);
  const f = deslocaPlanta(0, SALTO_D, 0.487);
  poe([0, f[1], f[2] + 0.0068], [0, 0.02, 1]);
  // adesivo de frota no canto da tampa
  const s = sTras(0.33);
  const t = tComY(s, 0.905);
  const c = soma(corpo.p(s, t), normalCorpo(s, t), 0.0012);
  const n = normalCorpo(s, t);
  p.placas.com(base([-c[0], c[1], c[2]], [-n[0], n[1], n[2]]), () => p.placas.retangulo([0, 0, 0], 0.19, 0.076, [0, 0, 0], ADESIVO));
  // luzes de placa sobre o para-choque
  m.tinta(T.plastico, 0.9);
  for (const x of [-0.155, 0.155]) {
    const q = deslocaPlanta(sTras(Math.abs(x)), 0.038, 0.646);
    m.caixa([x, q[1], q[2]], [0.052, 0.024, 0.034], 0.005);
  }
}

// ------------------------------------------------------------ para-choques

export const SALTO_D = 0.0655;
export const SALTO_T = 0.0785;
/** Perfis: [salto na ponta, salto na lateral, altura]. */
const PERFIL_D: readonly P3[] = [
  [-0.02, -0.008, 0.572], [0.03, 0.008, 0.57], [0.052, 0.0145, 0.565], [0.0625, 0.018, 0.556], [SALTO_D, 0.019, 0.543], [SALTO_D, 0.0185, 0.428], [0.063, 0.017, 0.42],
  [0.054, 0.011, 0.4145], [0.049, 0.006, 0.35], [0.043, 0, 0.3], [0.03, -0.01, 0.274], [0.01, -0.028, 0.266], [-0.05, -0.08, 0.264],
];
const PERFIL_T: readonly P3[] = [
  [-0.02, -0.008, 0.642], [0.04, 0.008, 0.64], [0.063, 0.0145, 0.635], [0.0745, 0.018, 0.626], [SALTO_T, 0.0195, 0.612], [SALTO_T, 0.0195, 0.52], [0.0745, 0.016, 0.44],
  [0.064, 0.008, 0.36], [0.05, 0, 0.32], [0.032, -0.014, 0.298], [0.01, -0.034, 0.29], [-0.05, -0.08, 0.288],
];

function paraChoques(m: Malha) {
  m.tinta(T.plastico, 1);
  const faz = (perfil: readonly P3[], eixo: number, zReto: number, sPonta: number, sMeio: number, yBase: number) => {
    const dir = Math.sign(eixo);
    const lista = m.leve ? perfil.filter((_, i) => i % 2 === 0) : perfil;
    // a ponta acompanha o arco da roda: cada altura termina num lugar diferente, e daí em diante as colunas ficam retas
    const reto = sDeZ(zReto);
    const colunas = [
      ...[-0.05, -0.004, 0, ...(m.leve ? [] : [0.35, 0.7])].map((u) => (y: number) => {
        const r = misturar(0.341, 0.346, suave((y - yBase + 0.1) / 0.1));
        const fim = sDeZ(eixo + dir * Math.sqrt(r * r - (y - Y_ARCO) ** 2));
        return { s: misturar(fim, reto, Math.max(0, u)), some: Math.min(0, u) };
      }),
      ...linhas(faixa(0, 1, m.leve ? 4 : 10)).map((u) => () => ({ s: misturar(reto, sPonta, u), some: 0 })),
      ...faixa(0, 1, m.leve ? 2 : 6).slice(1).map((u) => () => ({ s: misturar(sPonta, sMeio, u), some: 0 })),
    ];
    m.grade(
      colunas.map((f) => lista.map(([ponta, lateral, y]): P3 => {
        const { s, some } = f(y);
        const o = naPlanta(s);
        return [o.x + o.nx * (lateral + some), y, o.z + o.nz * ponta];
      })),
      { fora: [0.5, 0, dir], limiar: 34, ao: (i, j) => (i === 0 ? 0.15 : 1) * (j === 0 ? 0.35 : misturar(1, 0.4, suave((0.4 - lista[j]![2]) / 0.13))) },
    );
  };
  faz(PERFIL_D, EIXO_D, 1.69, sFrente(0.62), 0, 0.572);
  faz(PERFIL_T, EIXO_T, -1.55, sTras(0.63), S_FIM, 0.642);
}

// ------------------------------------------------------------ lateral

/** Canaleta estampada que corre abaixo dos vidros, da ponta da porta até a tampa. */
function canaleta(m: Malha) {
  m.tinta(T.vazio, 0.3);
  const trecho = (a: number, b: number, n: number) => risco(m, corpo, faixa(a, b, m.leve ? 3 : n).map((z): P2 => [sDeZ(z), VINCO]), 0.0034, m.leve ? 0.0012 : 0.0004);
  trecho(0.695, -0.095, 6);
  trecho(-0.245, -0.94, 5);
  trecho(-1.09, zTampa(VINCO) + 0.012, 3);
}

function macanetas(p: Pecas, completo: boolean) {
  const m = p.paleta;
  MACANETAS.forEach(([z, y]) => {
    if (completo) {
      // concha redonda na cor do carro
      const r = 0.036;
      const aneis = [[1, 0.0105], [0.96, 0.0112], [0.75, 0.0125], [0.4, 0.013], [0.02, 0.0132]].map(([k, d]) => discoNaChapa(z, y, r * k!, 18).map(([a, b]) => fundo(corpo, a, b, d!)));
      p.pintura.grade(aneis, { fechaJ: true, fora: [1, 0, 0], limiar: 60, ao: (i) => [0.1, 0.35, 0.55, 0.75, 0.8][i]! });
    }
    // alavanca preta atravessada, presa atrás
    m.com(presoEm(corpo, ...lado(z, y)), () => {
      m.tinta(T.plastico, 1);
      if (!completo) return m.grade([[0.002, 0.0002], [0.011, 0.012], [-0.007, 0.012], [-0.011, 0.0002]].map(([b, d]) => [-0.06, 0.058].map((x): P3 => [x, b! + 0.004, d!])), { fora: [0, 0, 1], limiar: 30 });
      m.loft([[-0.062, 0.018, 0.01, 0.002], [-0.056, 0.027, 0.015, 0.0035], [-0.03, 0.026, 0.015, 0.005], [0.03, 0.02, 0.011, 0.0065], [0.054, 0.016, 0.009, 0.006], [0.06, 0.009, 0.006, 0.005]].map(([x, h, e, d]) => retArredondado(e!, h!, 0.0045, 2).map(([a, b]): P3 => [x!, b + 0.004, d! + a])), 45);
      if (completo) {
        m.tinta(T.aco, 0.8);
        m.loft([circulo(0.0055, 0, 8), circulo(0.0055, 0.0125, 8), circulo(0.0045, 0.0131, 8)].map((r) => r.map((q) => soma(q, [-0.047, 0.004, 0]))), 40);
      }
    });
  });
}

/** Tampa preta do tanque, só do lado esquerdo. */
function bocal(m: Malha, completo: boolean) {
  m.com(presoEm(corpo, ...lado(-1.172, 0.8)), () => {
    m.tinta(T.plastico, 0.9);
    const n = completo ? 24 : 10;
    m.grade([circulo(0.048, -0.002, n), circulo(0.0475, 0.003, n), circulo(0.043, 0.0042, n), circulo(0.0395, 0.0036, n), circulo(0.0385, -0.004, n)], { fechaJ: true, fora: [0, 0, 1], limiar: 40, ao: (i) => [0.6, 1, 1, 0.9, 0.2][i]! });
    if (!completo) return m.tampa(circulo(0.0385, 0, n), [0, 0, 1]);
    m.loft([circulo(0.034, -0.004, 20), circulo(0.034, 0.007, 20), circulo(0.031, 0.0095, 20)], 40);
    m.caixa([0, 0, 0.0115], [0.056, 0.013, 0.009], 0.004);
    m.tinta(T.aco, 0.8);
    m.tampa(circulo(0.0055, 0.0165, 8), [0, 0, 1]);
  });
}

// ------------------------------------------------------------ limpadores e respiros

function limpadores(m: Malha) {
  // na frente é um só, com o eixo no meio, deitado para o lado do passageiro
  const linha = faixa(0, 1, m.leve ? 2 : 6).map((k): P3 => {
    const [a, v] = [misturar(-0.2, -0.93, k), misturar(0.13, 0.052, k)];
    return soma(parabrisa.p(a, v), normalDe(parabrisa, a, v), 0.004);
  });
  const e = parabrisa.p(-0.015, -0.012);
  braco(m, [e[0], e[1] + 0.004, e[2] + 0.012], linha, normalDe(parabrisa, -0.05, 0.05));
  // o de trás sai logo abaixo do vidro
  const tras = faixa(0, 1, m.leve ? 2 : 4).map((k): P3 => {
    const [a, v] = [misturar(-0.12, -0.68, k), misturar(0.12, 0.075, k)];
    return soma(tampa.p(a, v), normalDe(tampa, a, v), 0.004);
  });
  const s = tComY(S_FIM, 0.99);
  braco(m, soma(corpo.p(S_FIM, s), normalCorpo(S_FIM, s), 0.008), tras, normalDe(tampa, -0.1, 0.05));
}

/** Fendas de ventilação estampadas no fim do capô. */
function respiros(m: Malha) {
  m.tinta(T.vazio, 0.1);
  for (let i = 0; i < 16; i++) {
    const x = -0.21 + i * 0.028;
    const z = 0.772 - 0.1 * x * x;
    const p = capo.p(x, z);
    m.com(base(soma(p, normalDe(capo, x, z), 0.0007), normalDe(capo, x, z)), () => m.painel({ sinal: 1, p: (u, v) => [u, v, 0] }, retArredondado(0.011, 0.034, 0.005, 2), { us: [], vs: [] }));
  }
}

// ------------------------------------------------------------ espelhos

export function espelhoExterno(p: Pecas, l: 1 | -1, pose: PoseEspelho, completo: boolean) {
  const m = p.paleta;
  const c = pose.centro;
  const lad = l === 1 ? new Matrix4() : espelhado;
  // esquadro preto no canto da janela
  const q = (z: number, y: number): P2 => lado(z, y);
  const esquadro = arredondar([[...q(0.628, 0.952), 0.03], [...q(0.42, 0.952), 0.02], [...q(0.415, 0.99), 0.01], [...q(0.452, 1.095), 0.01]], 0, 3);
  m.tinta(T.plastico, 0.95);
  m.com(lad, () => m.painel(corpo, esquadro, { us: [], vs: [], prof: -0.006, borda: [[0, 0], [0.004, 0.0025], [0.005, 0.014]] }));
  if (completo) {
    m.tinta(T.painel, 0.75);
    m.com(lad, () => m.painel(corpo, deslocar(esquadro, 0.001), { us: [], vs: [], prof: -0.0035, avesso: true }));
  }
  // braço curto que engrossa até a concha
  const x = Math.abs(c[0]);
  const pe = noLado(0.535, 0.985);
  m.tinta(T.plastico, 1);
  m.com(lad, () =>
    m.loft(
      [0, 0.35, 0.7, 1].map((k) => {
        const o = misturar3(soma(pe, [-0.012, 0, 0]), [x - pose.largura * 0.3, c[1] - 0.012, c[2] + 0.052], k);
        const [h, d] = [misturar(0.052, 0.078, k), misturar(0.07, 0.042, k)];
        return retArredondado(d, h, 0.016, 2).map(([a, b]): P3 => [o[0], o[1] + b, o[2] + a]);
      }),
      60, false,
    ),
  );
  const [L, A] = [pose.largura + 0.018, pose.altura + 0.018];
  m.com(base(c, pose.normal), () => {
    const anel = (k: number, z: number, r = 0.03): P3[] => retArredondado(L * k, A * k, r * k, m.leve ? 2 : 4).map(([a, b]) => [a, b, z]);
    const camadas: P3[][] = [anel(0.93, -0.001), anel(0.93, 0.008), anel(0.965, 0.011), anel(1, 0.007), anel(1.01, -0.014), anel(0.98, -0.036), anel(0.86, -0.056), anel(0.62, -0.069), anel(0.02, -0.074)];
    m.grade(m.leve ? camadas.filter((_, i) => [1, 3, 5, 8].includes(i)) : camadas, { fechaJ: true, fora: [0, 0, -1], limiar: 55 });
    m.tampa(anel(0.02, -0.074), [0, 0, -1]);
  });
}

/** Retrovisor de dentro: concha fina e pé colado no para-brisa. */
export function conchaInterna(m: Malha, pose: PoseEspelho) {
  m.tinta(T.plastico, 0.7);
  const [L, A] = [pose.largura + 0.012, pose.altura + 0.012];
  m.com(base(pose.centro, pose.normal), () => {
    const anel = (k: number, z: number): P3[] => retArredondado(L * misturar(1, k, 0.25), A * k, 0.022 * k, m.leve ? 2 : 4).map(([a, b]) => [a, b, z]);
    const camadas = [anel(0.86, -0.0008), anel(0.9, 0.003), anel(1, 0.001), anel(1, -0.01), anel(0.85, -0.021), anel(0.4, -0.027), anel(0.03, -0.028)];
    m.grade(m.leve ? camadas.filter((_, i) => [0, 2, 4, 6].includes(i)) : camadas, { fechaJ: true, fora: [0, 0, -1], limiar: 55 });
  });
  const c = pose.centro;
  const v = parabrisa.p(0, 0.93);
  m.tubo([[c[0], c[1] + 0.005, c[2] + 0.024], [0, v[1] - 0.022, v[2] - 0.014], [0, v[1] - 0.006, v[2] - 0.012]], 0.007, 7);
}

// ------------------------------------------------------------ fundo

function fundoDoCarro(m: Malha, completo: boolean) {
  const cx = (c: P3, t: P3, r = 0.01, rot?: [number, number, number]) => m.caixa(c, t, r, rot);
  m.tinta(T.vazio, 0.25);
  cx([0, 0.225, -0.02], [1.28, 0.03, 1.64]);
  cx([0, 0.255, -1.2], [0.98, 0.03, 0.62]);
  cx([0, 0.24, 1.2], [0.7, 0.03, 0.78]);
  // fecho escuro atrás dos para-choques
  m.tinta(T.vazio, 0.1);
  cx([0, 0.45, 1.75], [1.24, 0.3, 0.05]);
  cx([0, 0.46, -1.63], [1.24, 0.3, 0.05]);
  if (!completo) return;
  m.tinta(T.vazio, 0.25);
  for (const x of [-0.44, 0.44]) cx([x, 0.205, 0], [0.07, 0.045, 1.5]);
  m.tinta(T.acoPreto, 0.4);
  cx([0, 0.215, 1.2], [0.6, 0.06, 0.12]);
  cx([0, 0.225, 1.02], [0.34, 0.12, 0.42], 0.04);
  for (const x of [-1, 1]) {
    cx([x * 0.44, 0.23, 1.17], [0.34, 0.026, 0.07], 0.01, [0, 0, x * -0.08]);
    m.tubo([[x * 0.2, 0.275, 1.17], [x * 0.57, 0.281, 1.18]], 0.012, 6);
    cx([x * 0.53, 0.25, -1.03], [0.05, 0.045, 0.34], 0.012);
    m.tubo([[x * 0.49, 0.26, -1.2], [x * 0.49, 0.46, -1.2]], 0.026, 7);
  }
  // feixe de molas atravessado, marca do carro por baixo
  m.tubo([[-0.55, 0.245, -1.2], [-0.25, 0.262, -1.2], [0.25, 0.262, -1.2], [0.55, 0.245, -1.2]], 0.018, 6);
  cx([0.02, 0.225, -0.82], [0.76, 0.1, 0.26], 0.03);
  m.tinta(T.metalEscapamento, 0.5);
  m.tubo([[-0.1, 0.2, 0.95], [-0.14, 0.18, 0.6], [-0.14, 0.18, -0.6], [-0.3, 0.21, -0.86], [-0.34, 0.3, -1.1], [-0.3, 0.25, -1.3]], 0.018, 7);
  m.com(new Matrix4().makeRotationFromEuler(new Euler(0, 0, Math.PI / 2)).setPosition(-0.05, 0.25, -1.46), () => {
    m.loft([[0.05, -0.24], [0.075, -0.23], [0.08, -0.2], [0.08, 0.2], [0.075, 0.23], [0.05, 0.24]].map(([r, y]) => circulo(1, 0, 12).map(([a, b]): P3 => [r! * 0.75 * a, y!, r! * b])), 40);
  });
  m.tubo([[0.2, 0.25, -1.5], [0.27, 0.243, -1.6], [0.275, 0.238, -1.715]], 0.0185, 10);
  m.tinta(T.vazio, 0.05);
  m.tubo([[0.275, 0.238, -1.715], [0.275, 0.24, -1.63]], 0.015, 10, { tampa: true });
}
