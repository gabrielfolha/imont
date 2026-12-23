/** Faróis, lanternas, grades, espelhos, limpadores, adesivos, caixas de roda e o que aparece por baixo. */
import { Matrix4 } from 'three';
import { arredondar, deslocar, faixa, fundo, misturar, normalDe, normalizar, retArredondado, soma, suave } from '../comum/malha';
import type { Malha, P2, P3 } from '../comum/malha';
import { braco, presoEm } from '../comum/lataria';
import { ambos, base, circulo } from '../comum/pecas';
import type { Pecas } from '../comum/pecas';
import type { PoseEspelho } from '../comum/montagem';
import { CAUDA, EIXO_D, EIXO_T, U_FIM, Y_EIXO, casca, frente, lado, tras } from './forma';
import { PORTAS, RAIO_ARCO, adesivo, espelhar, vaoFarol, vaoLanterna } from './carroceria';
import { B, J } from './materiais';
import type { Servico } from '../../vida/servicos';

/** Quanto o para-choque salta da casca. */
const SALTO = 0.012;
const uvLente = (u: number, v: number): P2 => [u * 22, v * 22];
const na = (q: P2, prof = 0) => fundo(casca, q[0], q[1], prof);
const normal = (q: P2) => normalDe(casca, q[0], q[1]);

export function* construirDetalhes(p: Pecas): Servico {
  const leve = p.paleta.leve;
  ambos(p, (l) => {
    farol(p, l);
    lanterna(p, l);
    lateral(p, l);
    caixaDeRoda(p.paleta, EIXO_D, 0.57);
    caixaDeRoda(p.paleta, EIXO_T, 0.5);
  });
  yield;
  paraChoques(p.pintura);
  grades(p);
  textos(p);
  yield;
  porBaixo(p.paleta);
  if (!leve) limpadores(p.paleta);
}

// ------------------------------------------------------------ farol e lanterna

function modulo(p: Pecas, q: P2, r: number, prof: number) {
  const n = normalizar(soma([0, 0, 1], normal(q), 0.35));
  const m = base(na(q, prof), n);
  const s = p.farol.leve ? 8 : 18;
  p.farol.com(m, () => {
    const aneis = [[1, 0], [0.9, -0.018], [0.6, -0.044], [0.2, -0.054]].map(([k, z]) => circulo(r * k!, z!, s));
    p.farol.grade(aneis, { fechaJ: true, fora: 'dentro', limiar: 60, uv: (i, j) => [j / 4, i * 0.5] });
    p.farol.tampa(circulo(r * 0.42, -0.012, s), [0, 0, 1], (c) => [c[0] * 12, c[1] * 12]);
  });
  if (p.paleta.leve) return;
  p.paleta.com(m, () => {
    p.paleta.tinta(B.cromado, 0.95);
    p.paleta.grade([circulo(r * 1.14, -0.02, 20), circulo(r * 1.12, 0.002, 20), circulo(r * 1.03, 0.004, 20), circulo(r * 0.985, -0.004, 20)], { fechaJ: true, fora: [0, 0, 1], limiar: 40 });
    p.paleta.tinta(B.pretoBrilho, 0.8);
    p.paleta.grade([circulo(r * 0.43, -0.05, 14), circulo(r * 0.45, -0.01, 14), circulo(r * 0.41, -0.009, 14)], { fechaJ: true, fora: [0, 0, 1], limiar: 40 });
  });
}

function farol(p: Pecas, l: 1 | -1) {
  const m = p.paleta;
  const leve = m.leve;
  const c = vaoFarol(1, leve);
  m.tinta(B.pretoBrilho, 0.7);
  m.beirada(casca, c, [[0.001, 0.004], [0.006, 0.02], [0.02, 0.085]], { paraDentro: true, escurecer: false });
  m.painel(casca, deslocar(c, -0.014), { us: faixa(1, 2.1, 6), vs: [0.8, 0.95], prof: 0.082 });
  modulo(p, frente(0.86, 0.812), 0.062, 0.04);
  modulo(p, frente(1.02, 0.85), 0.062, 0.045);
  // luz do dia: filete que contorna a sobrancelha do farol
  const cima = [frente(0.72, 0.905), frente(0.92, 0.928), frente(1.1, 1.012), lado(5.7, 1.028), lado(5.63, 1.03)];
  p.farol.grade(cima.map(([u, v]) => [0.012, -0.012].map((d) => na([u, v + d - 0.012], 0.022))), { fora: normal(cima[2]!), limiar: 60, uv: (i, j) => [i, j * 0.4] });
  const seta = l === 1 ? p.setaEsquerda : p.setaDireita;
  const ponta = arredondar([[...frente(1.165, 0.775), 0.01], [...lado(5.735, 0.83), 0.01], [...lado(5.645, 0.985), 0.01], [...frente(1.165, 0.975), 0.01]], 0.01, 2);
  seta.painel(casca, ponta, { us: faixa(1.2, 2.1, 6), vs: [], prof: 0.026, uv: uvLente, borda: [[0, 0], [0.003, 0.03]] });
  p.vidro.corVertice(0.016, 0.018, 0.02, 0.12);
  p.vidro.painel(casca, deslocar(c, -0.003), { us: faixa(1, 2.1, 9), vs: [0.8, 0.9, 1], prof: 0.001 });
}

function lanterna(p: Pecas, l: 1 | -1) {
  const m = p.paleta;
  const c = vaoLanterna(1, m.leve);
  m.tinta(B.pretoBrilho, 0.8);
  m.painel(casca, deslocar(c, -0.002), { us: [], vs: [1.2, 1.5], prof: 0.02 });
  // três blocos empilhados, da largura do vão naquela altura
  const xi = (v: number) => misturar(0.985, 1.062, (v - 1.02) / 0.68);
  const bloco = (v0: number, v1: number) => arredondar([[...tras(xi(v0), v0), 0.018], [...tras(1.222, v0 + 0.02), 0.018], [...tras(1.222, v1), 0.018], [...tras(xi(v1), v1), 0.018]], 0.018, m.leve ? 1 : 3);
  const o = { us: [], vs: [], prof: -0.004, uv: uvLente, borda: [[0, 0], [0.006, 0.006], [0.008, 0.026]] as P2[] };
  p.freio.painel(casca, bloco(1.37, 1.62), o);
  (l === 1 ? p.setaEsquerda : p.setaDireita).painel(casca, bloco(1.205, 1.355), o);
  p.re.painel(casca, bloco(1.06, 1.19), o);
}

// ------------------------------------------------------------ para-choques, grades da frente e de trás

/** Um palmo de chapa que salta da casca nas duas pontas, com a quina de cima arredondada. */
function paraChoques(m: Malha) {
  const perfil = (alto: number): P2[] => (m.leve ? [[0.385, 0], [0.4, SALTO], [alto - 0.012, SALTO], [alto, 0]] : [[0.385, 0], [0.392, SALTO], [0.55, SALTO], [alto - 0.02, SALTO], [alto - 0.007, SALTO * 0.75], [alto, 0]]);
  const peca = (us: number[], alto: number, fora: P3) => {
    // o salto some nas duas pontas, para casar com a lateral lisa
    const [a, b] = [us[0]!, us[us.length - 1]!];
    m.grade(us.map((u) => perfil(alto).map(([v, s]) => na([u, v], -s * suave(Math.min(u - a, b - u) / 0.62) - 0.0005))), { fora, limiar: 50 });
  };
  const n = m.leve ? 10 : 24;
  const f = lado(5.3, 0.5)[0];
  peca(faixa(-f + 0.03, f - 0.03, n), 0.675, [0, 0, 1]);
  const t = lado(-6.2, 0.5)[0];
  peca(faixa(t, 2 * U_FIM - t, n), 0.73, [0, 0, -1]);
}

function grades(p: Pecas) {
  const m = p.paleta;
  const leve = m.leve;
  // tomada de ar baixa na frente
  const faixaCasca = (q: P2[], h: number, prof: number) => m.grade(q.map(([u, v]) => [v + h, v - h].map((y) => na([u, y], prof))), { fora: normal(q[q.length >> 1]!), limiar: 60 });
  const xs = faixa(-0.6, 0.6, leve ? 6 : 12);
  m.tinta(B.vazio, 0.4);
  faixaCasca(xs.map((x) => frente(x, 0.525)), 0.052, -SALTO - 0.002);
  m.tinta(B.plasticoGasto);
  if (!leve) for (const v of [0.5, 0.525, 0.55]) m.grade(xs.map((x) => [[0, 0.006], [-0.01, 0.004], [-0.01, -0.004], [0, -0.006]].map(([d, h]) => na(frente(x, v + h!), d! - SALTO - 0.002))), { fora: [0, 0, 1], limiar: 40 });
  // friso cromado fino que separa o preto do para-brisa da máscara colorida
  m.tinta(B.cromado, 0.9);
  const f = faixa(-0.655, 0.655, leve ? 8 : 18);
  m.grade(f.map((x) => [0.011, -0.005].map((h) => na(frente(x, 1.07 - 0.15 * Math.abs(x / 0.66) ** 5 + h * (1 - 0.6 * Math.abs(x / 0.66) ** 3)), -0.004))), { fora: [0, 0, 1], limiar: 60 });

  if (!leve) insignia(m, frente(0, 0.9), 0.075);

  // grade do motor sob o vidro de trás
  const q = faixa(-0.86, 0.86, leve ? 4 : 10);
  for (const [i, v] of (leve ? [1.79, 1.9] : [1.752, 1.8, 1.848, 1.896, 1.944, 1.992]).entries()) {
    m.tinta(i % 2 && !leve ? B.plasticoGasto : B.plastico, 0.9);
    m.grade(q.map((x) => [[0, 0.02], [-0.016, 0.004], [-0.016, -0.004], [0, -0.012]].map(([d, h]) => na(tras(x * (1 - 0.05 * (v - 1.7)), v + h!), d!))), { fora: [0, 0, -1], limiar: 40 });
  }
  // grade do radiador, na lateral esquerda
  const [z0, z1, v0, v1] = [-5.92, -4.62, 0.62, 1.62];
  const x = casca.p(...lado(-5, 0.9))[0];
  m.tinta(B.vazio, 0.35);
  m.caixa([x - 0.005, (v0 + v1) / 2, (z0 + z1) / 2], [0.016, v1 - v0, z1 - z0], 0.003);
  m.tinta(B.plastico, 0.95);
  for (const z of [z0, (z0 + z1) / 2, z1]) m.caixa([x - 0.002, (v0 + v1) / 2, z], [0.022, v1 - v0 + 0.03, 0.035], 0.004);
  for (const v of [v0, v1]) m.caixa([x - 0.002, v, (z0 + z1) / 2], [0.022, 0.035, z1 - z0], 0.004);
  if (!leve) for (const v of faixa(v0 + 0.06, v1 - 0.06, 15)) m.grade([z0, z1].map((z): P3[] => [[x - 0.001, v + 0.022, z], [x + 0.008, v - 0.008, z], [x + 0.007, v - 0.012, z], [x - 0.001, v - 0.012, z]]), { fora: [1, 0.3, 0], limiar: 40 });
}

// ------------------------------------------------------------ laterais

function lateral(p: Pecas, l: 1 | -1) {
  const m = p.paleta;
  const x = (z: number, v: number) => casca.p(...lado(z, v))[0];
  // refletivos vermelhos e brancos na altura da saia
  const zs = l === 1 ? [4.55, 1.2, -0.6, -2.0, -4.25] : [1.45, -1.1, -2.1, -5.75];
  for (const z of zs) {
    m.tinta(B.pecaVermelha);
    m.caixa([x(z, 0.76), 0.76, z + 0.075], [0.004, 0.05, 0.15], 0);
    m.tinta(B.brancoFosco);
    m.caixa([x(z, 0.76), 0.76, z - 0.075], [0.004, 0.05, 0.15], 0);
  }
  // repetidor da seta e delimitadoras
  const seta = l === 1 ? p.setaEsquerda : p.setaDireita;
  for (const z of [2.2, -1.75]) seta.com(presoEm(casca, ...lado(z, 0.62)), () => seta.caixa([0, 0, 0.006], [0.12, 0.04, 0.016], 0.006));
  // canto de cima: olho branco na frente e vermelho atrás
  p.freio.com(presoEm(casca, ...tras(0.93, 2.8)), () => p.freio.caixa([0, 0, 0.004], [0.14, 0.035, 0.014], 0.005));
  if (m.leve) return;
  m.com(presoEm(casca, ...frente(1.06, 2.84)), () => {
    m.tinta(B.brancoFosco);
    m.caixa([0, 0, 0.004], [0.09, 0.03, 0.014], 0.005);
  });
  // fechos das tampas da saia
  m.tinta(B.acoPreto);
  for (const z of l === 1 ? [4.3, 1.75, 0.1, -1.4, -4.35] : [1.8, -1.95, -5.7]) m.caixa([x(z, 0.55), 0.55, z], [0.012, 0.09, 0.05], 0.004);
}

function textos(p: Pecas) {
  const m = p.placas;
  // letreiro da frente, atrás do vidro de cima, e o da lateral na primeira janela
  adesivo(m, [0, 2.705, 5.475], [0, 0.08, 1], 1.78, 0.2, J.frente);
  adesivo(m, soma(casca.p(-lado(3.24, 2.5)[0], 2.5), [1, 0, 0], 0.07), [-1, 0, 0], 0.92, 0.23, J.lado);
  adesivo(m, [0.0, 2.6, -6.6], [0, 0.06, -1], 0.52, 0.2, J.tras);
  // placa, prefixo e recados
  const gruda = (q: P2, l: number, a: number, uv: readonly [number, number, number, number], n = normal(q)) => adesivo(m, na(q, -0.002), n, l, a, uv);
  const noChoque = (q: P2, l: number, a: number, uv: readonly [number, number, number, number], z: number) => adesivo(m, na(q, -SALTO - 0.006), [0, 0, z], l, a, uv);
  noChoque(frente(0, 0.6), 0.4, 0.13, J.placa, 1);
  gruda([U_FIM, 0.86], 0.4, 0.13, J.placa, [0, 0, -1]);
  noChoque([U_FIM, 0.585], 1.12, 0.13, J.frase, -1);
  gruda(tras(0.6, 1.5), 0.5, 0.13, J.prefixo, [0, 0, -1]);
  gruda(tras(-0.7, 1.02), 0.15, 0.15, J.acesso, [0, 0, -1]);
  gruda(tras(-0.5, 1.02), 0.15, 0.15, J.limite, [0, 0, -1]);
  gruda(tras(0.7, 1.02), 0.16, 0.16, J.curva, [0, 0, -1]);
  gruda(lado(-3.5, 1.53), 0.72, 0.18, J.prefixo);
  gruda([-lado(-3.1, 1.53)[0], 1.53], 0.72, 0.18, J.prefixo);
  gruda([-lado(4.05, 1.18)[0], 1.18], 0.17, 0.17, J.acesso);
  gruda([-lado(-0.62, 1.18)[0], 1.18], 0.17, 0.17, J.acesso);
  gruda(frente(-0.95, 1.33), 0.12, 0.12, J.acesso);
}

// ------------------------------------------------------------ espelhos e limpadores

/** Concha com o braço que nasce no canto do teto e volta embaixo, como orelha. */
export function espelhoExterno(p: Pecas, l: 1 | -1, e: PoseEspelho) {
  const m = p.paleta;
  const [cx, cy, cz] = e.centro;
  m.com(base(e.centro, e.normal), () => {
    const anel = (k: number, r: number, z: number) => retArredondado(e.largura * k + 0.028, e.altura * k + 0.03, r, m.leve ? 1 : 4).map(([x, y]): P3 => [x, y, z]);
    m.tinta(B.pretoBrilho, 0.95);
    m.grade([anel(0.94, 0.04, -0.002), anel(1, 0.05, 0.006), anel(1.02, 0.055, -0.02), anel(0.94, 0.05, -0.075), anel(0.7, 0.05, -0.1)], { fechaJ: true, fora: 'eixo', limiar: 50 });
    m.tampa(anel(0.7, 0.05, -0.1), [0, 0, -1]);
    m.tinta(B.plastico, 0.5);
    m.tampa(anel(0.94, 0.04, -0.002), [0, 0, 1]);
  });
  m.tinta(B.plastico);
  const raiz: P3 = [1.13 * l, 2.8, 5.44];
  const alto = cy + e.altura / 2;
  const bx = cx + 0.02 * l;
  const curva: P3[] = [raiz, [misturar(raiz[0], bx, 0.35), 2.83, misturar(5.44, cz, 0.6)], [misturar(raiz[0], bx, 0.8), 2.72, cz + 0.06], [bx, alto + 0.12, cz + 0.07], [bx, cy, cz + 0.085]];
  const n = m.leve ? 5 : 12;
  const liso = faixa(0, 1, n).map((t): P3 => [0, 1, 2].map((k) => bezier(curva.map((q) => q[k]!), t)) as unknown as P3);
  m.tubo(liso, (i) => misturar(0.032, 0.017, i / n), 7, { tampa: true });
}
const bezier = (q: number[], t: number): number => (q.length === 1 ? q[0]! : bezier(q.slice(1).map((b, i) => misturar(q[i]!, b, t)), t));

export function conchaInterna(m: Malha, e: PoseEspelho) {
  m.com(base(e.centro, e.normal), () => {
    m.tinta(B.plastico);
    m.caixa([0, 0, -0.014], [e.largura + 0.02, e.altura + 0.02, 0.024], 0.008);
  });
  m.tubo([[e.centro[0], e.centro[1] + 0.03, e.centro[2] + 0.02], [e.centro[0], 2.56, e.centro[2] + 0.03]], 0.009, 6);
}

function limpadores(m: Malha) {
  for (const l of [1, -1]) {
    const eixo = na(frente(0.62 * l, 1.15), -0.004);
    const n = normal(frente(0.3 * l, 1.3));
    const linha = faixa(0, 1, 6).map((t) => na(frente(misturar(0.86, 0.06, t) * l, misturar(1.262, 1.232, t)), 0.002));
    braco(m, eixo, linha, n);
  }
}

// ------------------------------------------------------------ rodas e chassi

/** Caixa de roda quadrada, como a de um ônibus: paredes retas que aparecem também por dentro do salão. */
function caixaDeRoda(m: Malha, eixo: number, xDentro: number) {
  const arco = (r: number, x: number) => faixa(-14, 194, m.leve ? 8 : 16).map((g): P3 => [x, Y_EIXO + r * Math.sin((g * Math.PI) / 180), eixo + r * Math.cos((g * Math.PI) / 180)]);
  const r = RAIO_ARCO + 0.02;
  m.tinta(B.vazio, 0.18);
  m.grade([arco(r, 1.262), arco(r, xDentro), arco(0.02, xDentro - 0.001)], { fora: [0.2, -1, 0], limiar: 40 });
}

function porBaixo(m: Malha) {
  m.tinta(B.acoPreto, 0.35);
  // assoalho em três trechos, entre as caixas de roda
  const placa = (z0: number, z1: number, x: number) => m.caixa([0, 0.37, (z0 + z1) / 2], [x * 2, 0.03, z1 - z0], 0);
  placa(EIXO_D + 0.64, 5.5, 1.22);
  placa(EIXO_D - 0.64, EIXO_D + 0.64, 0.56);
  placa(EIXO_T + 0.64, EIXO_D - 0.64, 1.235);
  placa(EIXO_T - 0.64, EIXO_T + 0.64, 0.5);
  placa(CAUDA + 0.3, EIXO_T - 0.64, 1.235);
  if (m.leve) return;
  // eixos, diferencial, cárter e escapamento
  m.tinta(B.acoPreto, 0.6);
  m.tubo([[-0.72, Y_EIXO - 0.06, EIXO_D], [-0.5, 0.36, EIXO_D], [0.5, 0.36, EIXO_D], [0.72, Y_EIXO - 0.06, EIXO_D]], 0.055, 8);
  m.tubo([[-0.7, Y_EIXO, EIXO_T], [0.7, Y_EIXO, EIXO_T]], 0.1, 10);
  m.com(new Matrix4().makeTranslation(-0.12, Y_EIXO - 0.03, EIXO_T), () => m.torno([[0.02, -0.17], [0.19, -0.1], [0.24, 0], [0.19, 0.1], [0.02, 0.17]], 14));
  m.caixa([0, 0.35, -5.5], [0.9, 0.13, 1.3], 0.03);
  m.tinta(B.metalEscapamento, 0.8);
  m.tubo([[0.7, 0.36, -5.9], [0.78, 0.35, -6.4], [0.8, 0.335, -6.62]], 0.045, 10);
  m.tinta(B.vazio, 0.2);
  m.com(base([0.8, 0.335, -6.619], [0.09, -0.07, -1]), () => m.tampa(circulo(0.043, 0, 10), [0, 0, 1]));
}

/** Soleira amarela e borracha do vão, uma por porta. */
export function soleiras(p: Pecas) {
  espelhar(p, () => {
    for (const [z0, z1] of PORTAS) {
      const x = casca.p(...lado(z0, 0.5))[0];
      p.paleta.tinta(B.faixaAmarela);
      p.paleta.caixa([x - 0.025, 0.432, (z0 + z1) / 2], [0.07, 0.022, z1 - z0 - 0.02], 0.005);
    }
  });
}

/** Insígnia inventada: disco preto com aro e três ondas cromadas. */
function insignia(m: Malha, q: P2, r: number) {
  m.com(base(na(q, -0.002), [0, 0, 1]), () => {
    m.tinta(B.pretoBrilho);
    m.loft([circulo(r, -0.02, 20), circulo(r, 0.004, 20)], 40);
    m.tinta(B.cromado);
    m.grade([circulo(r * 1.06, -0.02, 20), circulo(r * 1.06, 0.004, 20), circulo(r * 0.98, 0.009, 20), circulo(r * 0.88, 0.004, 20)], { fechaJ: true, fora: [0, 0, 1], limiar: 40 });
    for (const y of [-0.36, 0, 0.36]) {
      const l = 0.74 * Math.sqrt(1 - y * y * 1.2);
      m.grade(faixa(-l, l, 8).map((x) => [0.09, -0.09].map((h): P3 => [x * r, (y + h + 0.1 * Math.sin(x * 5)) * r, 0.006])), { fora: [0, 0, 1] });
    }
  });
}
