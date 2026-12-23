/** Salão com bancos, balaústres e catraca, e o posto do motorista. */
import { Matrix4 } from 'three';
import { deslocar, faixa, linhas, misturar, retArredondado } from '../comum/malha';
import type { Malha, P2, P3 } from '../comum/malha';
import { base } from '../comum/pecas';
import type { Pecas } from '../comum/pecas';
import type { PainelVivo } from '../comum/montagem';
import { criarPonteiros } from '../comum/ponteiros';
import { EIXO_D, EIXO_T, U_FIM, U_FRENTE, U_TRAS, casca, frente, lado } from './forma';
import { JANELAS_D, JANELAS_E, PORTAS, PORTA_V, adesivo, espelhar, saia, vao, vaoMotorista, vaoParabrisa, vaoVidroTras } from './carroceria';
import { B, J } from './materiais';
import type { Servico } from '../../vida/servicos';

export const EIXO_VOLANTE: P3 = [0.66, 1.07, 5.0];
export const INCLINACAO_VOLANTE = 0.98;
export const OLHO: P3 = [0.66, 1.93, 4.62];

const PISO = 0.42;
const PISO_ALTO = 0.74;
const TETO = 2.74;

export function* construirInterior(p: Pecas, completo: boolean): Servico {
  const m = p.paleta;
  forros(p);
  yield;
  assoalho(m);
  bancos(m, completo);
  yield;
  posto(p, completo);
  yield;
  if (completo) {
    balaustres(m);
    catraca(p);
  } else {
    m.tinta(B.balaustre);
    for (const [x, z] of [[-0.3, 1.0], [-0.3, -0.75], [0.3, -2.2], [-0.3, -4.0], [0.3, 3.9], [-0.42, 2.15]] as const) m.tubo([[x, PISO, z], [x, TETO, z]], 0.018, 6);
  }
}

// ------------------------------------------------------------ paredes, teto e piso

function forros(p: Pecas) {
  const m = p.paleta;
  const leve = m.leve;
  const n = leve ? 8 : 16;
  const furo = (js: typeof JANELAS_E) => js.map((j) => deslocar(vao(j.z, j.v, 0.09, true), 0.004));
  const o = { us: [], vs: [1.2, 2], prof: 0.05, avesso: true };
  m.tinta(B.parede, 0.85);
  const [u0, u1] = [lado(4.0, 1)[0], U_TRAS + 0.05];
  m.painel(casca, saia(u0, u1, 0.68, n, PISO - 0.03, 2.7), { ...o, furos: furo(JANELAS_E) });
  espelhar(p, () => m.painel(casca, saia(U_FRENTE, u1, 0.68, n, PISO - 0.03, 2.7), { ...o, furos: [...furo(JANELAS_D), ...PORTAS.map((z) => deslocar(vao(z, PORTA_V, 0.03, true), 0.01))] }));
  // frente em plástico escuro, para o para-brisa não ofuscar; traseira clara
  m.tinta(B.plastico, 0.8);
  const uf = faixa(0, U_FRENTE, leve ? 6 : 12);
  m.painel(casca, [[-U_FRENTE, 0.45], [u0, 0.45], [u0, 2.86], [-U_FRENTE, 2.86]], { us: linhas(uf, uf.map((u) => -u)), vs: [1.2, 1.8, 2.4], prof: 0.04, avesso: true, furos: [deslocar(vaoParabrisa(leve), 0.002), deslocar(vaoMotorista(leve), 0.002)] });
  m.tinta(B.parede, 0.7);
  const ut = faixa(U_TRAS, U_FIM, leve ? 3 : 8);
  m.painel(casca, [[U_TRAS, 0.9], [2 * U_FIM - U_TRAS, 0.9], [2 * U_FIM - U_TRAS, 2.7], [U_TRAS, 2.7]], { us: linhas(ut, ut.map((u) => 2 * U_FIM - u)), vs: [1.5, 2.1], prof: 0.05, avesso: true, furos: [deslocar(vaoVidroTras(leve), 0.002)] });

  // teto com sancas e duas réguas de luz
  m.tinta(B.tetoClaro, 0.8);
  const arco: readonly P2[] = [[-1.15, 2.64], [-1.02, 2.73], [-0.5, 2.765], [0.5, 2.765], [1.02, 2.73], [1.15, 2.64]];
  m.grade([5.42, -6.6].map((z) => arco.map(([x, y]): P3 => [x, y, z])), { fora: [0, -1, 0], limiar: 40 });
  for (const x of [-0.72, 0.72]) for (const [z0, z1] of [[4.0, 0.2], [-0.2, -5.9]] as const) p.placas.retangulo([x, 2.744, (z0 + z1) / 2], 0.13, z0 - z1, [Math.PI / 2, 0, 0], J.luz);
}

/** Caixa sem fundo e sem a face de fora: degrau, plataforma ou caixa de roda vista do salão. */
function caixote(m: Malha, x0: number, x1: number, z0: number, z1: number, y0: number, y1: number) {
  const face = (a: P3, b: P3, c: P3, d: P3, n: P3) => m.grade([[a, b], [d, c]], { fora: n });
  face([x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1], [0, 1, 0]);
  face([x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [0, 0, -1]);
  face([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1]);
  const [dentro, n] = Math.abs(x0) < Math.abs(x1) ? [x0, x1 > x0 ? -1 : 1] : [x1, x1 > x0 ? 1 : -1];
  if (Math.abs(x0 + x1) > 0.3) face([dentro, y0, z0], [dentro, y0, z1], [dentro, y1, z1], [dentro, y1, z0], [n, 0, 0]);
}

function assoalho(m: Malha) {
  const X = 1.225;
  m.tinta(B.piso, 0.7);
  // o piso para nas caixas de roda, senão aparece atravessado no vão do pneu
  const chapa = (x0: number, x1: number, z0: number, z1: number, y: number) => m.grade([[[x0, y, z0], [x1, y, z0]], [[x0, y, z1], [x1, y, z1]]], { fora: [0, 1, 0] });
  const R = 0.665;
  chapa(-X, X, EIXO_D + R, 5.5, PISO);
  chapa(-0.545, 0.545, EIXO_D - R, EIXO_D + R, PISO);
  chapa(-X, X, -2.1, EIXO_D - R, PISO);
  chapa(-X, X, EIXO_T + R, -2.4, PISO_ALTO);
  chapa(-0.475, 0.475, EIXO_T - R, EIXO_T + R, PISO_ALTO);
  chapa(-X, X, -4.12, EIXO_T - R, PISO_ALTO);
  chapa(-0.52, X, -5.45, -4.12, PISO_ALTO);
  m.grade([[[-X, 0.58, -2.4], [X, 0.58, -2.4]], [[-X, PISO_ALTO, -2.4], [X, PISO_ALTO, -2.4]]], { fora: [0, 0, 1] });
  // vão da porta de trás: piso baixo, um degrau e a parede do piso alto
  chapa(-X, -0.8, -5.4, -4.12, PISO);
  m.grade([[[-X, PISO, -4.12], [-0.52, PISO, -4.12]], [[-X, PISO_ALTO, -4.12], [-0.52, PISO_ALTO, -4.12]]], { fora: [0, 0, -1] });
  caixote(m, -X, X, -2.4, -2.05, PISO - 0.02, (PISO + PISO_ALTO) / 2);
  chapa(-0.8, -0.5, -5.4, -4.12, 0.58);
  m.grade([[[-0.8, PISO, -4.12], [-0.8, 0.58, -4.12]], [[-0.8, PISO, -5.4], [-0.8, 0.58, -5.4]]], { fora: [-1, 0, 0] });
  m.grade([[[-0.52, PISO, -4.12], [-0.52, PISO_ALTO, -4.12]], [[-0.52, PISO, -5.4], [-0.52, PISO_ALTO, -5.4]]], { fora: [-1, 0, 0] });
  // tampa do motor, embaixo da última fileira
  caixote(m, -X, X, -6.62, -5.42, PISO, 0.98);
  m.tinta(B.faixaAmarela);
  for (const [x0, x1, z, y] of [[-X, X, -2.04, 0.58], [-X, X, -2.39, PISO_ALTO]] as const) m.caixa([(x0 + x1) / 2, y, z], [x1 - x0, 0.012, 0.05], 0);
  m.tinta(B.parede, 0.75);
  for (const l of [1, -1]) {
    caixote(m, 0.545 * l, X * l, EIXO_D - 0.665, EIXO_D + 0.665, PISO, 1.165);
    caixote(m, 0.475 * l, X * l, EIXO_T - 0.665, EIXO_T + 0.665, PISO, 1.165);
  }
}

// ------------------------------------------------------------ bancos

/** Banco de um lugar: concha, almofadas, pé e alça no encosto. Origem no piso. */
function banco(m: Malha, x: number, y: number, z: number, pano: number, completo: boolean, pe = true, virado = false) {
  const g = new Matrix4().makeRotationY(virado ? Math.PI : 0).setPosition(x, y, z);
  m.com(g, () => {
    if (!completo) {
      m.tinta(pano);
      m.caixa([0, 0.41, 0.02], [0.43, 0.09, 0.42], 0);
      m.caixa([0, 0.7, -0.2], [0.43, 0.56, 0.06], 0, [-0.13, 0, 0]);
      return;
    }
    m.tinta(B.bancoCasco, 0.9);
    m.caixa([0, 0.375, 0.0], [0.44, 0.05, 0.44], 0.02, [-0.06, 0, 0]);
    m.caixa([0, 0.69, -0.225], [0.44, 0.62, 0.035], 0.016, [-0.13, 0, 0]);
    m.tinta(pano, 0.95);
    m.caixa([0, 0.418, 0.015], [0.4, 0.055, 0.4], 0.024, [-0.06, 0, 0]);
    m.caixa([0, 0.7, -0.192], [0.39, 0.5, 0.045], 0.02, [-0.13, 0, 0]);
    if (pe) {
      m.tinta(B.acoPreto, 0.7);
      m.caixa([0, 0.18, -0.02], [0.05, 0.36, 0.2], 0);
    }
    m.tinta(B.balaustre);
    m.tubo([[-0.17, 0.94, -0.27], [-0.15, 1.035, -0.285], [0.15, 1.035, -0.285], [0.17, 0.94, -0.27]], 0.012, 6);
  });
}

function bancos(m: Malha, completo: boolean) {
  const [FORA, DENTRO] = [0.955, 0.505];
  const par = (l: 1 | -1, y: number, z: number, pano: number, pe = true) => {
    banco(m, FORA * l, y, z, pano, completo, pe);
    banco(m, DENTRO * l, y, z, pano, completo, pe);
  };
  // piso baixo: preferenciais na frente, vão da cadeira de rodas em frente à porta do meio
  par(-1, PISO, 1.75, B.bancoPreferencial);
  par(-1, PISO, 1.02, B.bancoPreferencial);
  for (const z of [-1.05, -1.75]) par(1, PISO, z, B.bancoPano);
  par(-1, PISO, -1.0, B.bancoPreferencial);
  par(-1, PISO, -1.72, B.bancoPano);
  banco(m, 0.955, PISO, 0.62, B.bancoPreferencial, completo);
  // sobre a caixa de roda da frente, um banco só de cada lado
  banco(m, 0.9, 0.78, 3.05, B.bancoPano, completo, false);
  banco(m, -0.9, 0.78, 3.35, B.bancoPano, completo, false);
  banco(m, -0.9, 0.78, 2.78, B.bancoPano, completo, false);
  // piso alto
  for (const z of [-2.92, -3.62, -4.34, -5.05]) par(1, PISO_ALTO, z, B.bancoPano, z < -4);
  for (const z of [-2.92, -3.62]) par(-1, PISO_ALTO, z, B.bancoPano, false);
  for (const x of [-0.92, -0.46, 0, 0.46, 0.92]) banco(m, x, 0.98 - 0.32, -5.98, B.bancoPano, completo, false);
}

// ------------------------------------------------------------ balaústres, alças e catraca

function balaustres(m: Malha) {
  m.tinta(B.balaustre);
  const cano = (l: readonly P3[], r = 0.0165) => m.tubo(l, r, 6);
  const em = (x: number, z: number) => cano([[x, z < -2.4 ? PISO_ALTO : PISO, z], [x, 2.762, z]]);
  for (const [x, z] of [[-0.29, 2.42], [-0.29, 0.86], [-0.29, -0.62], [-0.29, -2.0], [-0.29, -4.08], [0.29, 0.3], [0.29, -0.72], [0.29, -2.0], [0.29, -3.3], [0.29, -4.7], [-0.5, 4.08]] as const) em(x, z);
  // corrimãos de teto, dobrados nas pontas
  for (const [x, z0, z1] of [[0.36, 1.35, -5.55], [-0.36, 2.42, -4.05], [-0.36, 3.95, 2.62]] as const)
    cano([[x, 2.765, z0], [x, 2.03, z0 - 0.1], [x, 1.98, z0 - 0.2], [x, 1.98, z1 + 0.2], [x, 2.03, z1 + 0.1], [x, 2.765, z1]]);
  // anteparos ao lado das portas do meio e de trás
  for (const [z, y] of [[0.8, PISO], [-0.58, PISO], [-4.06, PISO_ALTO], [2.5, PISO]] as const) {
    m.tinta(B.balaustre);
    cano([[-1.17, y + 0.95, z], [-0.32, y + 0.95, z]]);
    m.tinta(B.parede, 0.85);
    m.caixa([-0.74, y + 0.52, z], [0.8, 0.76, 0.016], 0.004);
  }
  // corrimãos presos nas folhas de vidro ficam na própria porta; aqui, os do batente da frente
  m.tinta(B.balaustre);
  cano([[-1.12, 1.0, 5.44], [-1.05, 1.05, 5.42], [-1.05, 1.9, 5.42], [-1.1, 1.95, 5.4]], 0.014);
  // alças penduradas
  for (const x of [0.36, -0.36])
    for (const z of [0.55, 0.05, -0.45, -1.35, -2.6, -3.0, -3.7]) {
      m.tinta(B.plastico, 0.9);
      m.caixa([x, 1.895, z], [0.012, 0.17, 0.03], 0);
      m.tinta(B.balaustre);
      m.tubo([[x, 1.815, z], [x, 1.7, z - 0.062], [x, 1.7, z + 0.062]], 0.0095, 5, { fecha: true });
    }
}

function catraca(p: Pecas) {
  const m = p.paleta;
  const z = 2.12;
  // mesa e banco do cobrador, no lado esquerdo
  m.tinta(B.parede, 0.85);
  m.caixa([0.82, 0.86, z], [0.72, 0.88, 0.05], 0.01);
  m.caixa([0.82, 1.3, z - 0.14], [0.74, 0.035, 0.34], 0.012);
  m.tinta(B.plasticoGasto);
  m.caixa([0.62, 1.36, z - 0.14], [0.26, 0.09, 0.2], 0.01);
  banco(m, 0.82, 0.6, 1.62, B.bancoCasco, true);
  // pedestal, disco inclinado e três braços
  m.tinta(B.aco, 0.95);
  m.caixa([0.27, 0.87, z], [0.26, 0.9, 0.42], 0.03);
  m.tinta(B.balaustre);
  m.caixa([0.27, 1.335, z], [0.2, 0.05, 0.34], 0.02);
  const eixo: P3 = [0.13, 1.12, z];
  const n: P3 = [-0.72, -0.35, 0];
  m.com(base(eixo, n), () => {
    m.tinta(B.acoPreto);
    m.loft([retArredondado(0.16, 0.16, 0.078, 3).map(([x, y]): P3 => [x, y, -0.02]), retArredondado(0.13, 0.13, 0.064, 3).map(([x, y]): P3 => [x, y, 0.05])], 40);
    m.tinta(B.cromado);
    for (const g of [Math.PI / 2, (7 * Math.PI) / 6, (11 * Math.PI) / 6]) m.tubo([[0.04 * Math.cos(g), 0.04 * Math.sin(g), 0.03], [0.36 * Math.cos(g), 0.36 * Math.sin(g), 0.24]], 0.016, 7, { tampa: true });
  });
  // validador do cartão num cano
  m.tinta(B.balaustre);
  m.tubo([[-0.46, PISO, z + 0.12], [-0.46, 2.762, z + 0.12]], 0.0165, 6);
  m.caixa([-0.42, 1.42, z + 0.17], [0.16, 0.28, 0.1], 0.02, [-0.2, 0, 0]);
  m.tinta(B.pretoBrilho);
  m.caixa([-0.42, 1.47, z + 0.225], [0.12, 0.11, 0.01], 0.003, [-0.2, 0, 0]);
}

// ------------------------------------------------------------ posto do motorista

/** Quadro de instrumentos no espaço do carro, virado para o motorista. */
const QUADRO = base([0.66, 1.226, 5.272], [0, 0.69, -0.724]);
const L_QUADRO = 0.5;
const PX = L_QUADRO / 512;

function posto(p: Pecas, completo: boolean) {
  const m = p.paleta;
  m.tinta(B.piso, 0.6);
  caixote(m, 0.2, 1.225, 4.0, 5.6, PISO, 0.63);
  // painel em curva: seções da esquerda para a direita, coladas por dentro da frente
  const xs = completo ? [1.16, 1.0, 0.86, 0.46, 0.32, 0.2, 0.16, -0.3, -0.75, -1.1] : [1.16, 0.4, 0.18, -0.3, -1.1];
  const fundoZ = (x: number, y: number) => casca.p(...frente(x, y))[2] - 0.05;
  m.tinta(B.painelEscuro, 0.85);
  m.grade(
    xs.map((x): P3[] => {
      const perto = x > 0.18;
      const zt = fundoZ(x, 1.17);
      const h = perto ? 1.31 : 1.15;
      const zl = perto ? 5.38 : 5.5;
      const curvo = perto ? 0.16 * Math.max(0, (Math.abs(x - 0.62) - 0.24) / 0.3) ** 1.5 : 0;
      return [[x, 1.17, zt], [x, h - 0.01, Math.min(zt, zl + 0.08)], [x, h, zl - curvo], [x, h - 0.012, zl - 0.02 - curvo], [x, perto ? 1.13 : 1.0, zl - (perto ? 0.18 : 0.09) - curvo], [x, perto ? 1.04 : 0.8, zl - (perto ? 0.15 : 0) - curvo], [x, 0.7, zl + 0.03], [x, PISO, zl + 0.1]];
    }),
    { fora: [0, 0.4, -1], limiar: 38 },
  );
  p.placas.com(QUADRO, () => p.placas.retangulo([0, 0, 0.0], L_QUADRO, 116 * PX, [0, 0, 0], J.painel));
  // banco do motorista, alto, e o anteparo atrás dele
  const [bx, by, bz] = [0.66, 0.63, 4.5];
  m.tinta(B.bancoCasco, 0.9);
  m.caixa([bx, by + 0.2, bz], [0.34, 0.4, 0.34], 0.03);
  m.tinta(B.tecidoEscuroLado, 0.95);
  m.caixa([bx, by + 0.47, bz + 0.04], [0.5, 0.13, 0.48], 0.05, [-0.06, 0, 0]);
  m.caixa([bx, by + 0.83, bz - 0.24], [0.48, 0.68, 0.11], 0.05, [-0.12, 0, 0]);
  m.caixa([bx, by + 1.27, bz - 0.29], [0.3, 0.18, 0.08], 0.035, [-0.12, 0, 0]);
  m.tinta(B.parede, 0.85);
  m.caixa([0.72, 1.12, 4.02], [0.98, 1.0, 0.03], 0.008);
  m.caixa([0.2, 0.98, 4.36], [0.025, 0.7, 0.66], 0.008);
  // caixa do letreiro por dentro
  m.tinta(B.plastico, 0.8);
  m.caixa([0, 2.7, 5.4], [2.04, 0.27, 0.11], 0.01);
  if (!completo) return;

  adesivo(p.placas, [0.44, 1.3, 4.002], [0, 0, -1], 0.42, 0.19, J.roteiro);
  adesivo(p.placas, [0.94, 1.3, 4.002], [0, 0, -1], 0.42, 0.19, J.aviso);
  m.tinta(B.balaustre);
  m.tubo([[0.2, 0.63, 4.02], [0.2, 2.76, 4.02]], 0.0165, 6);
  m.tubo([[0.2, 1.68, 4.02], [1.16, 1.68, 4.02]], 0.0165, 6);
  // teclas nos dois lados do quadro, alavanca do freio de estacionamento e botões de porta
  m.com(QUADRO, () => {
    for (const l of [1, -1])
      for (let i = 0; i < 6; i++) {
        m.tinta(i === 0 && l > 0 ? B.pecaVermelha : B.plasticoGasto);
        m.caixa([l * (0.285 + 0.043 * (i % 2)), 0.04 - 0.043 * (i >> 1), -0.008], [0.034, 0.034, 0.02], 0.004);
      }
  });
  m.tinta(B.pecaVermelha);
  m.caixa([1.06, 1.12, 5.0], [0.05, 0.06, 0.05], 0.015);
  m.tinta(B.plastico);
  m.caixa([1.08, 0.92, 4.95], [0.2, 0.34, 0.5], 0.03);
  // coluna e pedais
  m.tubo([EIXO_VOLANTE, [0.66, 0.8, 5.18], [0.66, 0.64, 5.24]], (i) => 0.035 + 0.02 * i, 10);
  m.tinta(B.acoPreto);
  for (const x of [0.76, 0.54]) m.caixa([x, 0.73, 5.3], [0.09, 0.02, 0.2], 0.006, [-0.75, 0, 0]);
  // cortina de sol recolhida
  m.tinta(B.tecidoEscuro);
  m.tubo([[0.12, 2.47, 5.52], [1.0, 2.46, 5.42]], 0.02, 6);
}

/** Volante de ônibus: grande, fino, quase deitado. Aro no plano XY local. */
export function construirVolante(m: Malha) {
  const n = m.leve ? 12 : 30;
  m.tinta(B.plastico, 1);
  m.tubo(faixa(0, 1, n).slice(0, n).map((k): P3 => [0.232 * Math.cos(k * 6.28318), 0.232 * Math.sin(k * 6.28318), 0]), 0.0145, m.leve ? 6 : 8, { fecha: true });
  m.loft([retArredondado(0.19, 0.13, 0.05, 3).map(([x, y]): P3 => [x, y, 0.045]), retArredondado(0.18, 0.12, 0.05, 3).map(([x, y]): P3 => [x, y, 0.012]), retArredondado(0.14, 0.085, 0.035, 3).map(([x, y]): P3 => [x, y, 0.0])], 40);
  for (const g of [0.25, Math.PI - 0.25, -0.5, Math.PI + 0.5]) {
    const [c, s] = [Math.cos(g), Math.sin(g)];
    m.tubo([[0.06 * c, 0.04 * s, 0.03], [misturar(0.06, 0.23, 0.5) * c, 0.13 * s, 0.02], [0.23 * c, 0.23 * s, 0]], 0.012, 6);
  }
}

/** Velocidade até 120 km/h e giro até 3000 rpm, a escala desenhada no atlas. */
export const painelVivo = (): PainelVivo =>
  criarPonteiros(QUADRO.clone().multiply(new Matrix4().makeTranslation(0, 0, 0.003)), [
    { centro: [(140 - 256) * PX, 0], raio: 50 * PX, ler: (l) => l.velocidade / 120 },
    { centro: [(372 - 256) * PX, 0], raio: 50 * PX, ler: (l) => l.rpm / 3000 },
  ]);

