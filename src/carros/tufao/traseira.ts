/** Caçamba por dentro, capas de borda, santantônio, lanternas e para-choque de trás. */
import { arredondar, deslocar, faixa, fundo, misturar, normalizar, retArredondado, suave } from '../comum/malha';
import type { Malha, Mapa, P2, P3 } from '../comum/malha';
import { Curva } from '../comum/curva';
import { JANELA, T } from '../comum/materiais';
import { ambos, base } from '../comum/pecas';
import type { Pecas } from '../comum/pecas';
import { contorno, ralo, S_LINHAS, tt } from './carroceria';
import type { Par } from './carroceria';
import { insigniaTufao, uvLisa } from './detalhes';
import { risco } from '../comum/lataria';
import { corpo, deTras, EIXO_T, lado, tampa, topoCacamba } from './forma';

const cx = (m: Malha, c: P3, t: P3, r = 0, rot?: [number, number, number]) => m.caixa(c, t, r, rot);
const Y_FUNDO = 0.82;
const X_CAIXA = 0.7725;
const Z_CAIXA = [-1.185, -2.735] as const;

export function construirTraseira(p: Pecas) {
  const m = p.paleta;
  ambos(p, (l) => {
    caixaDaCacamba(m);
    capaDaBorda(m);
    asa(m);
    lanterna(p, l);
    paraChoque(m);
  });
  pisoDaCacamba(m);
  arcoDeCima(m);
  tampaDeTras(p);
  portinhola(p);
}

// ------------------------------------------------------------ caçamba

/** Parede, caixa de roda e gancho de um lado. */
function caixaDaCacamba(m: Malha) {
  m.tinta(T.plasticoGasto, 0.75);
  const [z0, z1] = Z_CAIXA;
  const zs = m.leve ? [z0, z1] : faixa(z0, z1, 6);
  m.grade(zs.map((z): P3[] => [[X_CAIXA + 0.035, topoCacamba.em(z) - 0.004, z], [X_CAIXA + 0.004, topoCacamba.em(z) - 0.02, z], [X_CAIXA, 1.2, z], [X_CAIXA, 1.17, z], [X_CAIXA - 0.012, 1.16, z], [X_CAIXA - 0.012, Y_FUNDO + 0.03, z], [X_CAIXA - 0.045, Y_FUNDO, z]]), { fora: [-1, 0.3, 0], limiar: 40, ao: (_i, j) => [0.9, 0.9, 0.75, 0.75, 0.7, 0.4, 0.35][j]! });
  // caixa de roda com os cantos em rampa
  const perfil: Par[] = [[-0.44, Y_FUNDO], [-0.4, 0.93], [-0.3, 1.0], [0.3, 1.0], [0.4, 0.93], [0.44, Y_FUNDO]];
  const xi = 0.5675;
  m.grade([[X_CAIXA, 0.0], [xi + 0.03, 0.0], [xi, -0.025]].map(([x, dy]) => perfil.map(([dz, y]): P3 => [x!, y + (y > Y_FUNDO ? dy! : 0), EIXO_T + dz])), { fora: [0, 1, 0], limiar: 40 });
  m.grade([perfil.map(([dz, y]): P3 => [xi, y - (y > Y_FUNDO ? 0.025 : 0), EIXO_T + dz]), perfil.map(([dz]): P3 => [xi - 0.004, Y_FUNDO, EIXO_T + dz])], { fora: [-1, 0, 0], limiar: 40, ao: (i) => [0.8, 0.4][i]! });
  if (m.leve) return;
  m.tinta(T.acoPreto, 0.8);
  for (const z of [-1.3, -2.6]) m.tubo([[X_CAIXA - 0.012, 1.1, z + 0.03], [X_CAIXA - 0.045, 1.1, z + 0.02], [X_CAIXA - 0.045, 1.1, z - 0.02], [X_CAIXA - 0.012, 1.1, z - 0.03]], 0.006, 5);
}

/** Fundo com nervuras, parede da frente e avesso da tampa. */
function pisoDaCacamba(m: Malha) {
  const [z0, z1] = Z_CAIXA;
  m.tinta(T.plasticoGasto, 0.7);
  const n = 11;
  const xs: Par[] = [[-X_CAIXA + 0.04, 0]];
  if (!m.leve)
    for (let i = 0; i < n; i++) {
      const x = -0.7 + (i * 1.4) / (n - 1);
      xs.push([x - 0.036, 0], [x - 0.028, 0.012], [x + 0.028, 0.012], [x + 0.036, 0]);
    }
  xs.push([X_CAIXA - 0.04, 0]);
  m.grade([z0, z1].map((z) => xs.map(([x, h]): P3 => [x, Y_FUNDO + h, z])), { fora: [0, 1, 0], limiar: 25, ao: (_i, j) => (xs[j]![1] > 0 ? 0.85 : 0.5) });
  const parede = (z: number, dir: number, ys: readonly Par[]) =>
    m.grade([-X_CAIXA, X_CAIXA].map((x) => ys.map(([y, d]): P3 => [x, y, z + d * dir])), { fora: [0, 0.2, dir], limiar: 40 });
  parede(z0, -1, [[1.322, -0.03], [1.315, 0], [1.2, 0], [1.19, 0.012], [0.95, 0.012], [0.94, 0], [Y_FUNDO, 0]]);
  parede(z1, 1, [[1.34, -0.02], [1.33, 0], [1.24, 0], [1.23, 0.012], [0.9, 0.012], [0.89, 0], [Y_FUNDO, 0]]);
}

/** Capa preta que cobre a borda de cima, do santantônio até a lanterna. */
function capaDaBorda(m: Malha) {
  const zs = m.leve ? [-1.16, -2.0, -2.66, -2.722] : [-1.16, -1.5, -1.9, -2.3, -2.5, -2.6, -2.665, -2.705, -2.722];
  const xf = (z: number) => {
    const s = lado(Math.max(z, -2.49), 1.315);
    const x = corpo.p(...s)[0];
    if (z >= -2.49) return x;
    // na quina a capa acompanha a curva da caçamba
    return corpo.p(...lado(Math.max(z, -2.722), 1.315))[0];
  };
  m.tinta(T.pretoBrilho);
  m.loft(
    zs.map((z, i): P3[] => {
      const k = z < -2.71 ? 0.62 : z < -2.7 ? 0.9 : 1;
      const x = xf(z);
      const y = 1.387 + 0.006 * suave((-1.2 - z) / 1.4);
      const xi = X_CAIXA - 0.012;
      return [[x + 0.0065, 1.306], [x + 0.004, y - 0.03], [x - 0.012, y - 0.006], [x - 0.03, y], [xi + 0.02, y - 0.002], [xi, y - 0.014], [xi, 1.3]].map(([a, b]) => [a!, 1.3 + (b! - 1.3) * k, z]);
    }),
    32,
  );
}

// ------------------------------------------------------------ santantônio

/** Largura do arco a cada altura: acompanha a coluna da cabine. */
const xAsa = (y: number) => misturar(0.808, 0.668, suave((y - 1.38) / 0.4) * 0.35 + ((y - 1.38) / 0.4) * 0.65);
const ASA: Par[] = [[-1.166, 1.385], [-1.168, 1.55], [-1.158, 1.752], [-1.22, 1.773], [-1.335, 1.766], [-1.405, 1.705], [-1.52, 1.552], [-1.6, 1.44], [-1.632, 1.385]];
const deFora: Mapa = { sinal: 1, p: (z, y) => [xAsa(y), y, -z] };
function asa(m: Malha) {
  const c = arredondar(ASA.map(([z, y], i) => [-z, y, i === 4 ? 0.05 : i === 3 ? 0.02 : 0]), 0, m.leve ? 1 : 3);
  const us = [1.3, 1.45];
  const vs = [1.47, 1.56, 1.65, 1.72];
  m.tinta(T.pretoBrilho);
  // moldura saltada e miolo rebaixado, com o vinco que acompanha a borda de trás
  const miolo = arredondar([[1.2, 1.5, 0.015], [1.2, 1.7, 0.015], [1.3, 1.715, 0.015], [1.375, 1.645, 0.02], [1.468, 1.51, 0.015]], 0, m.leve ? 1 : 2);
  m.painel(deFora, c, { us, vs, furos: [miolo] });
  m.beirada(deFora, c, m.leve ? [[0, 0], [0.004, 0.05]] : [[0, 0], [0.004, 0.003], [0.006, 0.012], [0.004, 0.05]]);
  if (!m.leve) m.beirada(deFora, miolo, [[0, 0], [0.004, 0.003], [0.006, 0.012]], { paraDentro: true });
  m.tinta(T.plastico, 0.85);
  m.painel(deFora, miolo, { us, vs, prof: 0.01 });
  m.tinta(T.pretoBrilho);
  m.painel(deFora, c, { us, vs, prof: 0.05, avesso: true });
  if (m.leve) return;
  // plaqueta de aço no pé
  m.tinta(T.calotaEscura);
  m.painel(deFora, arredondar([[1.235, 1.41, 0.006], [1.235, 1.468, 0.006], [1.515, 1.468, 0.006], [1.558, 1.41, 0.006]], 0, 2), { us: [], vs: [], prof: -0.004, borda: [[0, 0], [0.002, 0.002], [0.002, 0.006]] });
}
/** Travessa que liga as duas asas por trás do teto. */
function arcoDeCima(m: Malha) {
  m.tinta(T.pretoBrilho);
  const xs = m.leve ? [-0.66, 0, 0.66] : [-0.665, -0.5, -0.25, 0, 0.25, 0.5, 0.665];
  m.loft(
    xs.map((x): P3[] => {
      const y = 1.79 - 0.05 * (x / 0.665) ** 2;
      return [[-1.166, y - 0.045], [-1.16, y - 0.012], [-1.2, y + 0.002], [-1.28, y + 0.004], [-1.345, y - 0.008], [-1.352, y - 0.022], [-1.28, y - 0.04]].map(([z, b]) => [x, b!, z!]);
    }),
    40,
  );
}

// ------------------------------------------------------------ tampa

function tampaDeTras(p: Pecas) {
  const m = p.paleta;
  const T0 = (x: number, y: number, d: number): P3 => fundo(tampa, x, y, d);
  // puxador preto com a concha de baixo
  const b = base(T0(0, 1.216, -0.004), [0, 0.02, -1]);
  m.tinta(T.pretoBrilho);
  m.com(b, () => {
    const r = (kx: number, ky: number, z: number, dy = 0): P3[] => retArredondado(0.44 * kx, 0.07 * ky, 0.014, 2).map(([x, y]) => [x, y + dy, z]);
    if (m.leve) return m.caixa([0, 0, 0.008], [0.44, 0.07, 0.03], 0);
    m.grade([r(1, 1, -0.006), r(1, 1, 0.012), r(0.975, 0.82, 0.021, 0.003), r(0.9, 0.45, 0.023, 0.006), r(0.02, 0.05, 0.023, 0.006)], { fechaJ: true, fora: [0, 0, 1], limiar: 45 });
    m.tinta(T.vazio, 0.3);
    m.caixa([0, -0.024, 0.0205], [0.3, 0.013, 0.006], 0.002);
  });
  // terceira luz de freio
  m.tinta(T.pretoBrilho, 0.8);
  m.com(base(T0(0, 1.277, -0.0015), [0, 0.05, -1]), () => m.caixa([0, 0, 0], [0.27, 0.024, 0.006], 0.002));
  p.freio.com(base(T0(0, 1.277, -0.005), [0, 0.05, -1]), () => p.freio.retangulo([0, 0, 0], 0.258, 0.015, [0, 0, 0], [0, 0, 4, 0.3]));
  insigniaTufao(m, T0(0, 1.09, -0.006), [0, 0, -1], 0.05);
  if (m.leve) return;
  letras(m, 'TUFAO', 0.6, 0.985);
  letras(m, '4X4', -0.42, 0.93);
}

/** Traços de cada letra num quadro de 1 x 1: [x0, y0, x1, y1]. */
const TRACOS: Record<string, readonly (readonly [number, number, number, number])[]> = {
  T: [[0, 0.9, 1, 0.9], [0.5, 0.8, 0.5, 0]],
  U: [[0.1, 1, 0.1, 0], [0.2, 0.1, 0.8, 0.1], [0.9, 1, 0.9, 0]],
  F: [[0.1, 1, 0.1, 0], [0.2, 0.9, 1, 0.9], [0.2, 0.5, 0.85, 0.5]],
  A: [[0.08, 0, 0.45, 1], [0.92, 0, 0.55, 1], [0.27, 0.32, 0.73, 0.32], [0.2, 1.3, 0.8, 1.36]],
  O: [[0.1, 1, 0.1, 0], [0.9, 1, 0.9, 0], [0.2, 0.9, 0.8, 0.9], [0.2, 0.1, 0.8, 0.1]],
  4: [[0.75, 1, 0.75, 0], [0.62, 0.98, 0.05, 0.36], [0, 0.28, 1, 0.28]],
  X: [[0.1, 0, 0.9, 1], [0.1, 1, 0.9, 0]],
};
/** Letreiro prata na tampa, lido por quem vem atrás: começa em `x0` e anda para a direita de quem olha. */
function letras(m: Malha, texto: string, x0: number, y0: number) {
  const [l, a, e] = [0.036, 0.026, 0.0062];
  m.tinta(T.liga);
  [...texto].forEach((q, i) => {
    for (const [ax, ay, bx, by] of TRACOS[q]!) {
      const [p0, p1]: P2[] = [[ax * l, ay * a], [bx * l, by * a]];
      const d = Math.hypot(p1![0] - p0![0], p1![1] - p0![1]);
      const n: P2 = [(-(p1![1] - p0![1]) / d) * e * 0.5, ((p1![0] - p0![0]) / d) * e * 0.5];
      const P = (c: P2, k: number) => fundo(tampa, x0 - i * l * 1.32 - c[0] - n[0] * k, y0 + c[1] + n[1] * k, -0.0022);
      m.grade([[P(p0!, 1), P(p0!, -1)], [P(p1!, 1), P(p1!, -1)]], { fora: [0, 0, -1] });
    }
  });
}

/** Bocal do combustível: só do lado esquerdo. */
function portinhola(p: Pecas) {
  const q = (e: number): P2[] => deslocar(arredondar([lado(-1.21, 1.075), lado(-1.21, 1.222), lado(-1.52, 1.23), lado(-1.52, 1.085)].map((k) => [...k, 0.022]), 0, 4), e);
  p.paleta.tinta(T.vazio, 0.1);
  if (!p.paleta.leve) p.paleta.beirada(corpo, q(0), [[0, -0.0003], [0.0035, -0.0003]], {});
  p.pintura.tinta(0);
  p.pintura.painel(corpo, q(-0.003), { us: [lado(-1.29, 1.1)[0]], vs: [1.1, 1.15], prof: -0.0011, borda: p.pintura.leve ? null : [[0, 0], [0.0014, 0.0004], [0.0024, 0.0016]] });
}

// ------------------------------------------------------------ lanternas

function lanterna(p: Pecas, l: 1 | -1) {
  const m = p.paleta;
  const { fora, dentro } = contorno().lanterna;
  const c = [...fora, ...dentro];
  const vs = [0.9, 1.0, 1.1, 1.2].map(tt);
  const cel = (x0: number, x1: number, y0: number, y1: number): P2[] => arredondar([deTras(x0, y0), deTras(x0, y1), deTras(x1, y1), deTras(x1, y0)].map((q) => [...q, 0.008]), 0, 2);
  const re = cel(0.722, 0.808, 0.872, 0.937);
  const seta = cel(0.722, 0.808, 0.953, 1.018);
  const freio = cel(0.718, 0.812, 1.098, 1.2);
  const us = S_LINHAS;
  const borda: P2[] | null = m.leve ? null : [[0, 0], [0.003, 0.014]];
  // carcaça escura no fundo, guias de luz no meio e lente vermelha por cima: a profundidade aparece de lado
  const c1 = m.leve ? ralo(deslocar(c, -0.003), 0.0012) : deslocar(c, -0.003);
  m.tinta(T.vermelhoFosco, 0.35);
  m.painel(corpo, c1, { us, vs, prof: 0.016 });
  const guia = (pts: P2[], larg: number) => {
    const n = pts.length;
    const lados = [1, -1].map((k) => pts.map((q, i): P2 => {
      const [a, b] = [pts[Math.max(0, i - 1)]!, pts[Math.min(n - 1, i + 1)]!];
      const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
      return [q[0] - ((b[1] - a[1]) / d) * larg * k, q[1] + ((b[0] - a[0]) / d) * larg * k];
    }));
    p.freio.painel(corpo, [...lados[0]!, ...lados[1]!.reverse()], { us, vs: [], prof: 0.006, uv: uvLisa, borda: m.leve ? null : [[0, 0], [0.002, 0.009]] });
  };
  const E = (l: readonly Par[]) => l.map(([z, y]) => lado(z, y));
  // haste em pé por fora, travessa no meio e a volta de baixo
  guia([...E([[-2.735, 1.235], [-2.715, 1.15], [-2.712, 1.0], [-2.70, 0.9], [-2.66, 0.862]])], 0.009);
  guia([deTras(0.716, 1.058), deTras(0.77, 1.058), ...E([[-2.735, 1.058], [-2.66, 1.056], [-2.585, 1.052]])], 0.012);
  guia([deTras(0.716, 1.226), deTras(0.77, 1.226), ...E([[-2.735, 1.226], [-2.66, 1.224], [-2.59, 1.218]])], 0.006);
  p.freio.painel(corpo, freio, { us, vs: [], prof: 0.004, uv: (s, t) => [s * 40, t * 40], borda });
  p.re.painel(corpo, re, { us, vs: [], prof: 0.0, uv: (s, t) => [s * 24, t * 24], borda });
  (l === 1 ? p.setaEsquerda : p.setaDireita).painel(corpo, seta, { us, vs: [], prof: 0.0, uv: (s, t) => [s * 24, t * 24], borda });
  p.vidro.corVertice(0.15, 0.002, 0.004, 0.6);
  p.vidro.painel(corpo, c1, { us, vs, prof: -0.005, furos: [deslocar(re, 0.002), deslocar(seta, 0.002)], borda: m.leve ? null : [[0, 0], [0.0014, 0.0008], [0.0026, 0.0035], [0.0026, 0.02]] });
  // riscas pretas por cima da lente: separam o quadro vermelho, a travessa e as duas lentes claras
  m.tinta(T.pretoBrilho);
  const alto = 0.0075;
  risco(m, corpo, [deTras(0.8155, 0.853), deTras(0.8155, 1.036)], 0.005, alto);
  for (const y of [1.036, 1.076]) risco(m, corpo, [...[0.709, 0.74, 0.77, 0.795, 0.8155].map((x) => deTras(x, y)), ...E([[-2.735, y], [-2.71, y], [-2.68, y], [-2.63, y - 0.001]])], 0.0055, alto);
  if (!m.leve) risco(m, corpo, [deTras(0.709, 0.945), deTras(0.8155, 0.945)], 0.005, alto);
  p.vidro.corVertice(0.02, 0.022, 0.024, 0.12);
  if (!m.leve) for (const q of [re, seta]) p.vidro.painel(corpo, q, { us, vs: [], prof: -0.005 });
  p.vidro.corVertice(0.01, 0.014, 0.014, 0.45);
}

// ------------------------------------------------------------ para-choque de trás

/** Planta do para-choque: [x, z] do meio para fora e depois para a frente, pela lateral. */
const PLANTA: Par[] = [[0, -2.848], [0.34, -2.848], [0.4, -2.848], [0.55, -2.847], [0.7, -2.842], [0.79, -2.825], [0.856, -2.785], [0.897, -2.72], [0.914, -2.64]];
/** Onde ele encosta na caçamba, pela altura. */
const frenteChoque = new Curva([[0.48, -2.53], [0.54, -2.505], [0.6, -2.517], [0.7, -2.583], [0.76, -2.622], [0.8, -2.64]]);
function pele(i: number, y: number, d: number): P3 {
  const a = PLANTA[Math.max(0, i - 1)]!;
  const b = PLANTA[Math.min(PLANTA.length - 1, i + 1)]!;
  const q = PLANTA[i]!;
  const n = normalizar([-(b[1] - a[1]), 0, b[0] - a[0]]);
  const s = n[2] > 0 ? -1 : 1;
  return [q[0] + n[0] * d * s, y, q[1] + n[2] * d * s];
}
function paraChoque(m: Malha) {
  const n = PLANTA.length;
  const casca = (is: number[], perfil: readonly Par[]) => {
    const l = is.map((i) => perfil.map(([y, d]) => pele(i, y, d)));
    if (is[is.length - 1] === n - 1) l.push(perfil.map(([y, d]) => { const q = pele(n - 1, y, d); return [q[0] - 0.003, y, frenteChoque.em(y)] as P3; }));
    return l;
  };
  const cantos = m.leve ? [2, 4, 5, 6, 7, 8] : [2, 3, 4, 5, 6, 7, 8];
  // corpo preto dos cantos
  m.tinta(T.pretoBrilho);
  const alto: Par[] = m.leve ? [[0.768, -0.03], [0.79, -0.01], [0.72, 0.006], [0.583, 0.015]] : [[0.768, -0.03], [0.79, -0.018], [0.79, -0.005], [0.776, 0.0], [0.72, 0.006], [0.645, 0.008], [0.6, 0.014], [0.583, 0.015]];
  m.grade(casca(cantos, alto), { fora: [0.5, 0, -1], limiar: 34 });
  // friso cor de titânio por baixo, de ponta a ponta
  m.tinta(T.consolePrata);
  m.grade(casca([0, 1, ...cantos], [[0.583, 0.004], [0.581, 0.0155], [0.555, 0.0165], [0.515, 0.004], [0.5, -0.03], [0.505, -0.09]]), { fora: [0.3, -0.2, -1], limiar: 34, ao: (_i, j) => (j > 4 ? 0.4 : 1) });
  // tampo dos cantos: pisante com ranhuras por dentro e liso embaixo da lanterna
  m.tinta(T.plastico);
  const tampo = casca(cantos, [[0.768, -0.03]]).map(([q]): P3[] => {
    const z = Math.max(q![2], -2.86);
    return [q!, [Math.min(q![0], 0.9), 0.766, misturar(z, -2.7, 0.5)], [Math.min(q![0], 0.88), 0.766, Math.max(z, -2.69)]];
  });
  m.grade(tampo, { fora: [0, 1, 0], limiar: 40 });
  if (!m.leve) {
    m.tinta(T.plasticoGasto, 0.7);
    for (const k of [0, 1, 2, 3]) cx(m, [0.55, 0.768, -2.808 + k * 0.021], [0.27, 0.006, 0.009]);
  }
  // degrau do meio: piso baixo, parede de trás e as laterais inclinadas
  m.tinta(T.plastico, 0.85);
  const [xa, xb] = [0.31, 0.4];
  const parede = -2.752;
  m.grade([[0, 0.583, 0.768], [xa, 0.583, 0.768], [xb, 0.768, 0.77]].map(([x, y, topo]): P3[] => [[x!, y! - 0.002, -2.862], [x!, y!, -2.845], [x!, y!, parede - 0.006], [x!, Math.max(y!, 0.6), parede], [x!, topo!, parede + 0.006]]), { fora: [0, 1, -0.5], limiar: 35 });
  m.grade([[xa, 0.583], [xb, 0.768]].map(([x, y]): P3[] => [[x!, y!, -2.86], [x!, 0.583, -2.858]]), { fora: [0, 0, -1], limiar: 35 });
  if (!m.leve) {
    m.tinta(T.plasticoGasto, 0.7);
    for (const k of [0, 1, 2]) cx(m, [0.145, 0.585, -2.835 + k * 0.024], [0.29, 0.006, 0.01]);
  }
  m.tinta(T.vazio, 0.15);
  cx(m, [0.36, 0.66, -2.68], [0.74, 0.3, 0.05]);
  cx(m, [0.79, 0.66, -2.62], [0.17, 0.32, 0.05], 0, [0, -0.6, 0]);
}

export function placaDeTras(p: Pecas) {
  const b = base([0, 0.682, -2.762], [0, 0.03, -1]);
  p.paleta.tinta(T.plastico);
  p.paleta.com(b, () => p.paleta.caixa([0, 0, -0.004], [0.408, 0.138, 0.007], 0.002));
  p.placas.com(b, () => p.placas.retangulo([0, 0, 0.0008], 0.4, 0.13, [0, 0, 0], JANELA.placa));
}
