/** Peças de lataria que se repetem em todo carro: chapa com fresta, vidro com borracha, arco de roda, limpador. */
import type { Matrix4 } from 'three';
import { arredondar, deslocar, faixa, fundo, misturar, misturar3, normalDe, soma, suave } from './malha';
import type { AoLongo, Malha, Mapa, P2, P3 } from './malha';
import { T } from './materiais';
import { base, circulo } from './pecas';
import type { Pecas } from './pecas';

/** Meia fresta entre chapas mais a dobra da beirada. */
export const FRESTA = 0.0019;
export const DOBRA: P2[] = [[0, 0], [0.0013, 0.0005], [0.0022, 0.002], [0.0024, 0.013]];
export const RECUO = FRESTA + 0.0024;

export function chapa(m: Malha, mapa: Mapa, contorno: readonly P2[], us: number[], vs: number[], parado?: AoLongo, furos?: P2[][]) {
  m.painel(mapa, deslocar(contorno, -RECUO, parado), { us, vs, parado, borda: DOBRA, furos: furos?.map((f) => deslocar(f, 0.0024)) });
}

/** Trecho de contorno. `fixo`: a beirada não ganha fresta nem dobra (simetria, emenda com outra malha). */
export type Trecho = P2[] | { fixo: P2[] };

/** Emenda trechos num contorno fechado e lembra quais arestas ficam paradas. */
export function contornar(...trechos: Trecho[]): { c: P2[]; fixo: AoLongo } {
  const c: P2[] = [];
  const f: boolean[] = [];
  const igual = (a: P2, b: P2) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-5;
  for (const t of trechos) {
    const fixo = !Array.isArray(t);
    (fixo ? t.fixo : t).forEach((p, i) => {
      if (c.length && igual(c[c.length - 1]!, p)) return;
      if (c.length) f[c.length - 1] = fixo && i > 0;
      c.push(p);
    });
  }
  while (c.length > 1 && igual(c[0]!, c[c.length - 1]!)) c.pop();
  f.length = c.length;
  return { c, fixo: (_a, _b, i) => f[i] ?? false };
}

/** Linha aberta com os cantos de raio dado (3º valor) arredondados. */
export const macio = (p: readonly (readonly (number | undefined)[])[], seg = 4) => arredondar(p, 0, seg);

/** Vidro colado: borracha em volta e o vidro um pouco para dentro. */
export function vidroCom(p: Pecas, mapa: Mapa, vao: readonly P2[], us: number[], vs: number[], o: { largura: number; prof?: number }) {
  const prof = o.prof ?? 0.011;
  // a borracha sobe um pouco sobre a chapa e desce até o vidro
  p.paleta.tinta(T.borracha);
  p.paleta.beirada(
    mapa,
    vao,
    [[-0.004, 0.0005], [-0.0022, -0.0019], [o.largura * 0.42, -0.0012], [o.largura, prof - 0.001], [o.largura + 0.001, prof + 0.004]],
    { paraDentro: true, escurecer: false },
  );
  p.vidro.painel(mapa, deslocar(vao, -(o.largura - 0.002)), { us, vs, prof });
}

export interface Arco {
  mapa: Mapa;
  /** (z, y) da vista de lado para (s, t). */
  achar(z: number, y: number): P2;
  eixo: number;
  y0: number;
  raio: number;
  anel: number;
  /** Quanto o para-lama salta na beirada. */
  salto: number;
  /** Ângulos das pontas, com 0 para a frente e 90 para cima. */
  de: number;
  ate: number;
  n?: number;
}

/** Trecho do arco de roda em (s, t). */
export const linhaArco = (a: Pick<Arco, 'achar' | 'eixo' | 'y0'>, raio: number, de: number, ate: number, n: number): P2[] =>
  faixa(de, ate, n).map((g) => a.achar(a.eixo + raio * Math.cos((g * Math.PI) / 180), a.y0 + raio * Math.sin((g * Math.PI) / 180)));

/** Anel do arco de roda: alarga o para-lama e dobra a chapa para dentro da caixa. */
export function anelArco(m: Malha, a: Arco) {
  const fora = a.raio + a.anel;
  // a primeira fileira entra um pouco por baixo da chapa: as duas malhas não têm os mesmos vértices
  const raios = [1.045, 0.8, 0.6, 0.42, 0.24, 0.06, 0].map((k) => a.raio + a.anel * k);
  const n = a.n ?? (m.leve ? 16 : 28);
  const linha = raios.map((r, i) =>
    linhaArco(a, r, a.de, a.ate, n).map(([s, t]) => fundo(a.mapa, s, t, i ? -a.salto * suave((fora - r) / (a.anel * 0.8)) : 0.0004)),
  );
  const borda = linha[linha.length - 1]!;
  const vira = (dx: number, dr: number) =>
    borda.map((p): P3 => {
      const d = Math.hypot(p[2] - a.eixo, p[1] - a.y0);
      return [p[0] - dx, p[1] + ((p[1] - a.y0) / d) * dr, p[2] + ((p[2] - a.eixo) / d) * dr];
    });
  linha.push(vira(0.003, -0.002), vira(0.012, -0.002), vira(0.028, 0.004));
  const inicio = linhaArco(a, fora, a.de, a.ate, n);
  m.grade(linha, {
    fora: [1, 0, 0],
    limiar: 60,
    normal: (i, j) => (i === 0 ? normalDe(a.mapa, ...inicio[j]!) : undefined),
    ao: (i) => (i >= 9 ? 0.15 : i === 8 ? 0.5 : 1),
  });
}

/** Tira fina colada na superfície, seguindo uma linha em (s, t): emenda pintada, friso ou filete. */
export function risco(m: Malha, mapa: Mapa, linha: readonly P2[], largura: number, altura = 0.0006) {
  const n = linha.length;
  m.grade(
    linha.map((q, i) => {
      const a = linha[Math.max(0, i - 1)]!;
      const b = linha[Math.min(n - 1, i + 1)]!;
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const d: P2 = [(-(b[1] - a[1]) / l) * largura * 0.5, ((b[0] - a[0]) / l) * largura * 0.5];
      return [1, -1].map((k) => fundo(mapa, q[0] + d[0] * k, q[1] + d[1] * k, -altura));
    }),
    { fora: normalDe(mapa, ...linha[n >> 1]!), limiar: 80 },
  );
}

/** Braço e palheta do limpador. `linha` é a palheta sobre o vidro. */
export function braco(m: Malha, eixo: P3, linha: P3[], n: P3) {
  m.tinta(T.acoPreto);
  m.com(base(eixo, n), () => m.loft([circulo(0.012, -0.012, 10), circulo(0.012, 0.006, 10), circulo(0.007, 0.01, 10)], 40));
  const meio = linha[Math.floor(linha.length / 2)]!;
  m.tubo([soma(eixo, n, 0.004), soma(misturar3(eixo, meio, 0.5), n, 0.012), soma(meio, n, 0.012)], 0.0038, 5);
  m.tinta(T.borracha);
  m.tubo(linha.map((q) => soma(q, n, 0.003)), 0.0036, 4);
  m.tinta(T.acoPreto);
  m.tubo(linha.map((q) => soma(q, n, 0.0085)), 0.0026, 4);
}

/** Caixa de roda por dentro do para-lama. `chapa` dá o X da lataria em (z, y), para a caixa nunca passar dela. */
export function caixaDeRoda(m: Malha, o: { eixo: number; y0: number; raio: number; xFora: number; xDentro: number; chapa?: (z: number, y: number) => number }) {
  const secao = (x: number, raio: number) =>
    faixa(-20, 200, m.leve ? 10 : 16).map((g): P3 => {
      const [y, z] = [o.y0 + raio * Math.sin((g * Math.PI) / 180), o.eixo + raio * Math.cos((g * Math.PI) / 180)];
      return [o.chapa ? Math.min(x, o.chapa(z, y) - 0.014) : x, y, z];
    });
  m.tinta(T.vazio, 0.16);
  m.grade(
    [secao(o.xFora, o.raio), secao(misturar(o.xFora, o.xDentro, 0.3), o.raio), secao(o.xDentro + 0.02, o.raio), secao(o.xDentro, o.raio - 0.02), secao(o.xDentro - 0.001, 0.02)],
    { fora: [0.2, -1, 0], limiar: 40 },
  );
}

/** Base presa na superfície: X para a frente do carro, Y para cima, Z para fora. */
export const presoEm = (mapa: Mapa, s: number, t: number, prof = 0): Matrix4 => base(fundo(mapa, s, t, prof), normalDe(mapa, s, t));
