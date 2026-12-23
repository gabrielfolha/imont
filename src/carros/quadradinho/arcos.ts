/** Arcos de roda: versão da peça comum que aceita ângulos escolhidos, para acompanhar o vinco da porta e a dobra da soleira. */
import { linhaArco } from '../comum/lataria';
import type { Arco } from '../comum/lataria';
import { faixa, fundo, linhas, misturar, normalDe, suave } from '../comum/malha';
import type { Malha, P2, P3 } from '../comum/malha';
import { T } from '../comum/materiais';

/** Mais pontos onde a chapa dobra: perto da soleira e no vinco, dos dois lados do arco. */
export function angulos(de: number, ate: number, leve: boolean): number[] {
  const [a, b, c] = leve ? [2, 2, 1] : [4, 5, 3];
  const trechos: number[] = [...faixa(-8, 9, a), ...faixa(9, 37, c), ...faixa(37, 52, b), ...faixa(52, 128, leve ? 4 : 13), ...faixa(128, 143, b), ...faixa(143, 171, c), ...faixa(171, 188, a)];
  return linhas(trechos.filter((g) => g > de + 0.6 && g < ate - 0.6), [de, ate]).sort((x, y) => x - y);
}

export const arcoEm = (a: Pick<Arco, 'achar' | 'eixo' | 'y0'>, raio: number, gs: readonly number[]): P2[] => gs.map((g) => linhaArco(a, raio, g, g, 1)[0]!);

/** Anel do arco: ressalto na beirada do para-lama e chapa dobrada para dentro da caixa. */
export function anel(m: Malha, a: Arco) {
  const fora = a.raio + a.anel;
  const gs = angulos(a.de, a.ate, m.leve);
  const raios = (m.leve ? [1.045, 0.3, 0] : [1.045, 0.8, 0.6, 0.42, 0.24, 0.06, 0]).map((k) => a.raio + a.anel * k);
  const linha = raios.map((r, i) => arcoEm(a, r, gs).map(([s, t]) => fundo(a.mapa, s, t, i ? -a.salto * suave((fora - r) / (a.anel * 0.8)) : 0.0004)));
  const borda = linha[linha.length - 1]!;
  const vira = (dx: number, dr: number) =>
    borda.map((p): P3 => {
      const d = Math.hypot(p[2] - a.eixo, p[1] - a.y0);
      return [p[0] - dx, p[1] + ((p[1] - a.y0) / d) * dr, p[2] + ((p[2] - a.eixo) / d) * dr];
    });
  linha.push(...(m.leve ? [vira(0.026, 0.002)] : [vira(0.003, -0.002), vira(0.012, -0.002), vira(0.028, 0.004)]));
  const inicio = arcoEm(a, fora, gs);
  const n = linha.length;
  m.grade(linha, {
    fora: [1, 0, 0],
    limiar: 60,
    normal: (i, j) => (i === 0 ? normalDe(a.mapa, ...inicio[j]!) : undefined),
    ao: (i) => (i === n - 1 ? 0.15 : i === n - 2 && !m.leve ? 0.5 : 1),
  });
}

/** Caixa de roda, com as pontas subindo mais que na peça comum: não aparece bico por baixo do para-choque. */
export function caixa(m: Malha, o: { eixo: number; y0: number; raio: number; xFora: number; xDentro: number; de: number; ate: number; chapa: (z: number, y: number) => number }) {
  const secao = (x: number, raio: number) =>
    faixa(o.de, o.ate, m.leve ? 7 : 15).map((g): P3 => {
      const [y, z] = [o.y0 + raio * Math.sin((g * Math.PI) / 180), o.eixo + raio * Math.cos((g * Math.PI) / 180)];
      return [Math.min(x, o.chapa(z, y) - 0.014), y, z];
    });
  m.tinta(T.vazio, 0.16);
  m.grade([secao(o.xFora, o.raio), secao(misturar(o.xFora, o.xDentro, 0.3), o.raio), secao(o.xDentro + 0.02, o.raio), secao(o.xDentro, o.raio - 0.02), secao(o.xDentro - 0.001, 0.02)], { fora: [0.2, -1, 0], limiar: 40 });
}
