import { type Acabamento, acabamento } from '../../camadas';
import type { Malha, OpcoesFace, P3 } from '../../malha';
import { type TipoJanela, vidro } from '../aberturas';
import { CIMENTO_VELHO, CONCRETO, GRANITO, type Paleta, type Sorte, ZINCO, chance, entre } from '../paleta';
import type { Vao } from '../paredes';
import { type Rente, ondaDaChapa } from '../telhados';
import type { Ret } from './regiao';

const INOX = acabamento('liso', '#b9bbb9', { aspereza: 0.35, metal: true });
const VERDE = acabamento('liso', '#9db4ad', { aspereza: 0.12 });
const FUME = acabamento('liso', '#4a5557', { aspereza: 0.12 });
/** Caixa em pé, no quadro de quem desenha. O que se vê e o que segura o carro saem da mesma. */
export interface Caixa extends Ret { y0: number; y1: number }
const encaixotar = (m: Malha, c: Caixa, a: Acabamento, faces: string, o?: OpcoesFace): void => m.caixa(c.x0, c.x1, c.y0, c.y1, c.z0, c.z1, a, faces, o);
export const AREIA = acabamento('terra', '#e6d0a8');
export const BRITA = acabamento('concreto', '#a7a5a0');

/**
 * Janela de parede de lado e de fundo: a mesma cara da outra, mas colada na parede em vez de recortada nela.
 * Custa um décimo dos triângulos, e são três em cada quatro janelas da cidade.
 */
export function janelaChapada(m: Malha, x0: number, x1: number, y0: number, y1: number, p: Paleta, tipo: TipoJanela, r: Sorte): void {
  if (m.simples) return vidro(m, x0, x1, y0, y1, 0.02, () => 0.5, 0.5);
  m.abertura('chapada', x0, x1, y0, y1, 0);
  const a = p.esquadria;
  m.placa(x0 - 0.045, x1 + 0.045, y0 - 0.045, y1 + 0.045, 0.012, a);
  const l = x1 - x0;
  const cortina = chance(r, 0.4) ? 1 : entre(r, 0.2, 0.7);
  if (tipo === 'veneziana' || tipo === 'madeira') {
    const f = l / (tipo === 'madeira' ? 2 : 3);
    const qual = chance(r, 0.75) ? Math.floor(r() * 3) : -1;
    for (let i = 0; i * f < l - 0.01; i++) {
      if (i === qual) vidro(m, x0 + i * f + 0.03, x0 + (i + 1) * f - 0.03, y0 + 0.03, y1 - 0.03, 0.018, r, cortina);
      else m.placa(x0 + i * f + 0.03, x0 + (i + 1) * f - 0.03, y0 + 0.03, y1 - 0.03, 0.018, { ...a, camada: 'enrolar' }, { aperto: 1.35 });
    }
  } else {
    vidro(m, x0, x1, y0, y1, 0.018, r, cortina);
    m.com({ classe: 'miudo' }, () => {
      if (tipo === 'basculante') for (const t of [0.33, 0.66]) m.placa(x0, x1, y0 + (y1 - y0) * t - 0.015, y0 + (y1 - y0) * t + 0.015, 0.026, a);
      else for (let i = 1; i < (l > 1.7 ? 4 : 2); i++) m.placa(x0 + (l * i) / (l > 1.7 ? 4 : 2) - 0.025, x0 + (l * i) / (l > 1.7 ? 4 : 2) + 0.025, y0, y1, 0.026, a);
    });
  }
  m.caixa(x0 - 0.05, x1 + 0.05, y0 - 0.06, y0 - 0.02, 0, 0.05, GRANITO, 'fc');
}

/** Vitrô de ferro dos anos 70: muitos quadros pequenos, com dois ou três que basculam. */
export function vitro(p: Paleta, r: Sorte): NonNullable<Vao['desenhar']> {
  const aberto = Math.floor(r() * 4);
  const cortina = chance(r, 0.5) ? 1 : 0.4;
  return (m, { x0, x1, y0, y1, recuo }) => {
    const z = -recuo + 0.04;
    vidro(m, x0, x1, y0, y1, z, r, cortina);
    const [c, l] = [Math.max(2, Math.round((x1 - x0) / 0.45)), Math.max(2, Math.round((y1 - y0) / 0.34))];
    m.com({ classe: 'miudo' }, () => {
      for (let i = 0; i <= c; i++) m.caixa(x0 + ((x1 - x0 - 0.03) * i) / c, x0 + ((x1 - x0 - 0.03) * i) / c + 0.03, y0, y1, z - 0.02, z + 0.02, p.esquadria, 'fed');
      for (let j = 0; j <= l; j++) m.caixa(x0, x1, y0 + ((y1 - y0 - 0.03) * j) / l, y0 + ((y1 - y0 - 0.03) * j) / l + 0.03, z - 0.02, z + 0.02, p.esquadria, 'fcb');
      // a folha que ficou aberta
      const [a, b] = [x0 + ((x1 - x0) * (aberto % c)) / c, x0 + ((x1 - x0) * ((aberto % c) + 1)) / c];
      const h = y0 + (y1 - y0) * ((l - 1) / l);
      m.face([[a, h, z + 0.14], [b, h, z + 0.14], [b, y1, z + 0.02], [a, y1, z + 0.02]], p.esquadria);
    });
    m.caixa(x0 - 0.05, x1 + 0.05, y0 - 0.035, y0, -recuo, 0.045, GRANITO, 'fedcb');
  };
}

/** Água só, de telha de fibrocimento ou zinco, com a borda e o avesso. `alta` é a beira que fica em cima. */
export function umaAgua(m: Malha, r: Ret, baixo: number, sobe: number, aba: number, a: Acabamento, alta: 'frente' | 'fundo' = 'frente', rente: Rente = {}): void {
  const [x0, x1, z0, z1] = [r.x0 - (rente.esquerda ? 0 : aba * 0.5), r.x1 + (rente.direita ? 0 : aba * 0.5), r.z0 - (rente.fundo ? 0 : aba), r.z1 + (rente.frente ? 0 : aba)];
  const [yf, yt] = alta === 'frente' ? [baixo + sobe, baixo] : [baixo, baixo + sobe];
  const agua: P3[] = [[x0, yf, z1], [x1, yf, z1], [x1, yt, z0], [x0, yt, z0]];
  m.face(agua, a, ondaDaChapa(a, agua));
  if (m.simples) return;
  m.com({ luz: m.luz * 0.5 }, () => m.face([[x0, yt - 0.03, z0], [x1, yt - 0.03, z0], [x1, yf - 0.03, z1], [x0, yf - 0.03, z1]], a, { girar: true }));
  m.placa(x0, x1, yf - 0.05, yf, z1, a);
  m.face([[x0, yt - 0.05, z0], [x0, yf - 0.05, z1], [x0, yf, z1], [x0, yt, z0]], a);
  m.face([[x1, yf - 0.05, z1], [x1, yt - 0.05, z0], [x1, yt, z0], [x1, yf, z1]], a);
}

/** Paredes que sobem acompanhando uma água só: a da frente, a do fundo e as duas de lado com a ponta torta. */
export function paredesTortas(m: Malha, r: Ret, y: number, baixo: number, sobe: number, a: Acabamento, alta: 'frente' | 'fundo' = 'frente'): void {
  const [yf, yt] = alta === 'frente' ? [baixo + sobe, baixo] : [baixo, baixo + sobe];
  m.placa(r.x0, r.x1, y, yf, r.z1, a, { topo: yf });
  m.face([[r.x1, y, r.z0], [r.x0, y, r.z0], [r.x0, yt, r.z0], [r.x1, yt, r.z0]], a, { topo: yt });
  m.face([[r.x0, y, r.z0], [r.x0, y, r.z1], [r.x0, yf, r.z1], [r.x0, yt, r.z0]], a, { topo: yf });
  m.face([[r.x1, y, r.z1], [r.x1, y, r.z0], [r.x1, yt, r.z0], [r.x1, yf, r.z1]], a, { topo: yf });
}

/** Renda de madeira na beirada do telhado: dentes recortados, um ao lado do outro, entre dois pontos quaisquer. */
export function lambrequim(m: Malha, p: P3, q: P3, a: Acabamento): void {
  m.com({ classe: 'miudo' }, () => {
    const l = Math.hypot(q[0] - p[0], q[2] - p[2]);
    const n = Math.max(1, Math.round(l / 0.17));
    const em = (t: number, y: number): P3 => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t + y, p[2] + (q[2] - p[2]) * t];
    for (let i = 0; i < n; i++) {
      const [t0, t1] = [i / n, (i + 1) / n];
      const d = t1 - t0;
      m.face([em(t0 + d * 0.5, -0.27), em(t0 + d * 0.78, -0.18), em(t1, -0.12), em(t1, 0), em(t0, 0), em(t0, -0.12), em(t0 + d * 0.22, -0.18)], a);
    }
  });
}

/** Mata-junta: a ripa que tapa a fresta entre as tábuas em pé. Pula os vãos. */
export function mataJunta(m: Malha, l: number, y0: number, y1: number, vaos: readonly Pick<Vao, 'x0' | 'x1' | 'y0' | 'y1'>[], a: Acabamento, deFrente: boolean): void {
  m.com({ classe: 'miudo' }, () => {
    const n = Math.max(1, Math.round(l / 0.31));
    for (let i = 0; i <= n; i++) {
      const x = (l * i) / n;
      let y = y0;
      for (const v of vaos.filter((q) => x > q.x0 - 0.06 && x < q.x1 + 0.06).sort((p, q) => p.y0 - q.y0)) {
        if (v.y0 - y > 0.1) m.caixa(x - 0.025, x + 0.025, y, v.y0, 0, 0.02, a, deFrente ? 'fed' : 'f');
        y = v.y1;
      }
      if (y1 - y > 0.1) m.caixa(x - 0.025, x + 0.025, y, y1, 0, 0.02, a, deFrente ? 'fed' : 'f');
    }
  });
}

export type TipoColuna = 'quadrada' | 'pedra' | 'redonda' | 'esteio';

export function coluna(m: Malha, x: number, z: number, y0: number, y1: number, tipo: TipoColuna, p: Paleta): void {
  if (tipo === 'esteio') return m.caixa(x - 0.06, x + 0.06, y0, y1, z - 0.06, z + 0.06, p.detalhe, 'fted');
  if (tipo === 'redonda') {
    m.tubo([x, y0, z], [x, y1, z], 0.13, p.detalhe, m.simples ? 5 : 10);
    m.caixa(x - 0.18, x + 0.18, y0, y0 + 0.12, z - 0.18, z + 0.18, p.detalhe, 'ftedc');
    return m.caixa(x - 0.18, x + 0.18, y1 - 0.1, y1, z - 0.18, z + 0.18, p.detalhe, 'ftedb');
  }
  m.caixa(x - 0.12, x + 0.12, y0, y1, z - 0.12, z + 0.12, p.parede, 'fted', { topo: y1 });
  if (tipo === 'pedra') m.caixa(x - 0.16, x + 0.16, y0, y0 + 0.95, z - 0.16, z + 0.16, acabamento('pedra', '#fff8ec'), 'ftedc');
}

/** Degraus de `y1` até `y0`, descendo para +z a partir de `z`. */
export function planejarDegraus(x0: number, x1: number, y0: number, y1: number, z: number): Caixa[] {
  const n = Math.max(1, Math.ceil((y1 - y0) / 0.18));
  const h = (y1 - y0) / n;
  return Array.from({ length: n - 1 }, (_, i): Caixa => ({ x0, x1, y0: y0 - 0.25, y1: y1 - (i + 1) * h, z0: z + i * 0.3, z1: z + (i + 1) * 0.3 }));
}
export const degraus = (m: Malha, lances: readonly Caixa[], a: Acabamento = CIMENTO_VELHO): void => { for (const c of lances) encaixotar(m, c, a, 'fedc'); };

/** Piso estendido por cima do terreno, em quadros que acompanham a altura dele. Devolve os cantos, para a física pisar no mesmo lugar. */
export function tapete(r: Ret, altura: (x: number, z: number) => number, passo = 1.6): P3[][] {
  const [n, k] = [Math.max(1, Math.round((r.x1 - r.x0) / 3)), Math.max(1, Math.round((r.z1 - r.z0) / passo))];
  const no = (i: number, j: number): P3 => {
    const [x, z] = [r.x0 + ((r.x1 - r.x0) * i) / n, r.z0 + ((r.z1 - r.z0) * j) / k];
    return [x, altura(x, z), z];
  };
  const quadros: P3[][] = [];
  for (let j = 0; j < k; j++) for (let i = 0; i < n; i++) quadros.push([no(i, j + 1), no(i + 1, j + 1), no(i + 1, j), no(i, j)]);
  return quadros;
}

/** Guarda-corpo de vidro com corrimão de inox, como nos sobrados novos. */
export function guardaCorpoVidro(m: Malha, x0: number, x1: number, y: number, z: number, fume: boolean, noAlto = false): void {
  const a = fume ? FUME : VERDE;
  if (noAlto) {
    m.placa(x0, x1, y + 0.04, y + 0.98, z, a);
    return m.placa(x0, x1, y + 0.98, y + 1.03, z + 0.01, INOX);
  }
  m.caixa(x0, x1, y + 0.04, y + 0.98, z - 0.012, z, a, 'ft');
  m.caixa(x0, x1, y + 0.98, y + 1.03, z - 0.035, z + 0.02, INOX, 'ftcb');
  m.com({ classe: 'miudo' }, () => {
    const n = Math.max(1, Math.round((x1 - x0) / 1.2));
    for (let i = 0; i <= n; i++) m.caixa(x0 + ((x1 - x0 - 0.04) * i) / n, x0 + ((x1 - x0 - 0.04) * i) / n + 0.04, y, y + 0.98, z - 0.03, z + 0.01, INOX, 'f');
  });
}

/** Monte de areia, brita ou terra: oito beiras no chão e o cume. */
export interface Monte { beiras: readonly P3[]; cume: P3 }
export function planejarMonte(x: number, z: number, raio: number, alto: number, chao: (x: number, z: number) => number, r: Sorte): Monte {
  const n = 8;
  const beiras = Array.from({ length: n }, (_, i): P3 => {
    const k = raio * entre(r, 0.85, 1.12);
    const [px, pz] = [x + Math.cos((i / n) * Math.PI * 2) * k, z - Math.sin((i / n) * Math.PI * 2) * k];
    return [px, chao(px, pz) - 0.1, pz];
  });
  return { beiras, cume: [x + raio * 0.1, chao(x, z) + alto, z] };
}
export const monte = (m: Malha, { beiras, cume }: Monte, a: Acabamento): void => beiras.forEach((p, i) => m.face([p, beiras[(i + 1) % beiras.length]!, cume], a));
/** As mesmas faces, de duas em duas, em quadros que a roda sobe. */
export const encosta = ({ beiras, cume }: Monte): P3[][] => beiras.flatMap((p, i) => (i % 2 ? [] : [[cume, p, beiras[i + 1]!, beiras[(i + 2) % beiras.length]!]]));

/** Pilha de tijolo de seis furos ou de telha à espera do pedreiro, com a fiada solta de cima. */
export function planejarPilha(x: number, z: number, y: number, r: Sorte): Caixa[] {
  const [l, h, f] = [entre(r, 0.9, 1.5), entre(r, 0.5, 1.0), entre(r, 0.6, 0.9)];
  return [{ x0: x, x1: x + l, y0: y - 0.1, y1: y + h, z0: z - f, z1: z }, { x0: x + l * 0.1, x1: x + l * 0.6, y0: y + h, y1: y + h + 0.2, z0: z - f * 0.8, z1: z - f * 0.1 }];
}
export const pilha = (m: Malha, caixas: readonly Caixa[], a: Acabamento): void => { for (const c of caixas) encaixotar(m, c, a, 'ftedc', { aperto: 1.4 }); };

/** Cestinho de lixo no poste, na beira da calçada. */
export function lixeira(m: Malha, x: number, y: number, z: number, a: Acabamento): void {
  m.com({ classe: 'miudo' }, () => {
    m.tubo([x, y - 0.1, z], [x, y + 0.95, z], 0.025, a, 5);
    for (const h of [0.95, 1.12, 1.3]) m.caixa(x - 0.36, x + 0.36, y + h, y + h + 0.018, z - 0.2, z + 0.2, a, 'ftedc');
    for (let i = 0; i < 6; i++) for (const dz of [-0.2, 0.19]) m.caixa(x - 0.36 + i * 0.142, x - 0.35 + i * 0.142, y + 0.95, y + 1.3, z + dz, z + dz + 0.01, a, dz > 0 ? 'f' : 't');
  });
}
/** O cano fino embaixo e o cesto em cima. */
export const corpoDaLixeira = (x: number, y: number, z: number): Caixa[] => [
  { x0: x - 0.025, x1: x + 0.025, y0: y - 0.1, y1: y + 0.95, z0: z - 0.025, z1: z + 0.025 }, { x0: x - 0.36, x1: x + 0.36, y0: y + 0.95, y1: y + 1.318, z0: z - 0.2, z1: z + 0.2 },
];

/** Motor do portão eletrônico no chão, atrás do pilar dele. */
export const corpoDoMotor = (x: number, y: number): Caixa => ({ x0: x, x1: x + 0.3, y0: y, y1: y + 0.32, z0: -0.5, z1: -0.28 });
export const motor = (m: Malha, c: Caixa): void => m.com({ classe: 'miudo' }, () => encaixotar(m, c, acabamento('liso', '#d8d6cf', { aspereza: 0.6 }), 'ftedc'));

/** Pilarete solto com o padrão de luz e o correio, onde o lote não tem muro. */
export const pilarete = (m: Malha, c: Caixa, a: Acabamento): void => encaixotar(m, c, a, 'ftedc');

/** Cobertura de garagem no quintal da frente: quatro canos e telha. Devolve os pés, que são sólidos. */
export function abrigo(m: Malha, r: Ret, chao: (x: number, z: number) => number, topo: number, a: Acabamento, ferro: Acabamento): Ret[] {
  const pes: Ret[] = [];
  for (const x of [r.x0 + 0.06, r.x1 - 0.06]) for (const z of [r.z0 + 0.06, r.z1 - 0.06]) {
    pes.push({ x0: x - 0.05, x1: x + 0.05, z0: z - 0.05, z1: z + 0.05 });
    m.caixa(x - 0.045, x + 0.045, chao(x, z) - 0.2, topo, z - 0.045, z + 0.045, ferro, 'fted');
  }
  umaAgua(m, r, topo, 0.28, 0.2, a, 'fundo');
  if (!m.simples) for (const z of [r.z0 + 0.06, r.z1 - 0.06]) m.caixa(r.x0, r.x1, topo - 0.1, topo, z - 0.03, z + 0.03, ferro, 'ftb');
  return pes;
}

/** Caixa-d'água em cima de quatro pilares, que passa por cima do telhado. */
export function torre(m: Malha, x: number, z: number, y0: number, y1: number, a: Acabamento): void {
  for (const dx of [-0.55, 0.45]) for (const dz of [-0.55, 0.45]) m.caixa(x + dx, x + dx + 0.12, y0, y1, z + dz, z + dz + 0.12, a, 'fted');
  m.caixa(x - 0.7, x + 0.7, y1, y1 + 0.1, z - 0.7, z + 0.7, CONCRETO, 'ftedcb');
}

/** Escoras de eucalipto segurando a laje nova. */
export function escoras(m: Malha, r: Ret, y0: number, y1: number, a: Acabamento): void {
  m.com({ classe: 'miudo' }, () => {
    for (let x = r.x0 + 0.5; x < r.x1 - 0.2; x += 1.1) for (let z = r.z1 - 0.4; z > r.z0 + 0.2; z -= 1.3) m.tubo([x, y0, z], [x + 0.04, y1, z], 0.045, a, 5);
  });
}

/** Tapume de madeirite cor-de-rosa. */
export function tapume(m: Malha, l: number, chao: (x: number) => number, porta: number | undefined, r: Sorte): void {
  const n = Math.max(1, Math.round(l / 1.1));
  for (let i = 0; i < n; i++) {
    const [x0, x1] = [(l * i) / n, (l * (i + 1)) / n];
    const y = Math.max(chao(x0), chao(x1));
    const a = acabamento('madeira', ['#b8705f', '#c17f6a', '#a96252'][Math.floor(r() * 3)]!, { sujeira: 0.7 });
    const h = porta !== undefined && Math.abs((x0 + x1) / 2 - porta) < 0.6 ? 1.95 : entre(r, 2.08, 2.2);
    m.caixa(x0 + 0.008, x1 - 0.008, Math.min(chao(x0), chao(x1)) - 0.1, y + h, -0.05, -0.02 + (i % 2) * 0.012, a, 'fted', { topo: y + h });
    m.com({ classe: 'miudo' }, () => m.caixa(x0 - 0.04, x0 + 0.04, y - 0.2, y + h - 0.1, -0.13, -0.05, ZINCO, 'ted'));
  }
}
