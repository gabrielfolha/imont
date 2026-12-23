import { buraco, lombada, tampaAfundada, valeta } from '../fisica/relevo';
import { cortar } from './malha';

/** O que a rua tem de errado, com altura de verdade: a mesma conta vale para a física e para o desenho. */
export type Relevo =
  /** Atravessam a pista. */
  | { tipo: 'lombada'; z: number; comprimento: number; altura: number }
  | { tipo: 'valeta'; z: number; comprimento: number; fundo: number }
  /** Asfalto novo por cima do velho (altura positiva) ou vala que cedeu (negativa). */
  | { tipo: 'remendo'; x: number; z: number; largura: number; comprimento: number; altura: number }
  | { tipo: 'buraco'; x: number; z: number; raio: number; fundo: number }
  /** Tampa de ferro redonda que ficou abaixo do asfalto recapeado. */
  | { tipo: 'bueiro'; x: number; z: number; raio: number; fundo: number };

const BORDA_REMENDO = 0.08;
/** A beirada do buraco desce em rampa curta. */
const BORDA_BURACO = 0.14;
const entre = (v: number) => Math.min(1, Math.max(0, v));

/** Quanto este defeito soma à altura da pista. `beira` é a distância até a guia. */
export function alturaRelevo(r: Relevo, x: number, z: number, beira: number): number {
  const dz = z - r.z;
  switch (r.tipo) {
    case 'lombada': return lombada(dz, r.comprimento, r.altura) * entre(beira / 0.4);
    case 'valeta': return valeta(dz, r.comprimento, r.fundo);
    case 'remendo': {
      const dentro = Math.min(r.largura / 2 - Math.abs(x - r.x), r.comprimento / 2 - Math.abs(dz));
      return r.altura * entre(dentro / BORDA_REMENDO);
    }
    case 'buraco': {
      const dx = x - r.x;
      // beirada mordida: o raio varia em volta
      const raio = r.raio * (1 + 0.14 * Math.sin(3 * Math.atan2(dz, dx) + r.x * 7));
      return buraco(Math.hypot(dx, dz), raio, r.fundo, BORDA_BURACO);
    }
    case 'bueiro': return tampaAfundada(Math.hypot(x - r.x, dz), r.raio, r.fundo);
  }
}

/** Até onde o defeito vai ao longo da rua. */
export const extensaoRelevo = (r: Relevo): [z0: number, z1: number] => {
  const m = r.tipo === 'buraco' ? r.raio * 1.15 : r.tipo === 'bueiro' ? r.raio : r.comprimento / 2;
  return [r.z - m, r.z + m];
};

/** Onde a malha precisa de linhas para mostrar o defeito inteiro. */
export function cortesRelevo(r: Relevo): { xs: number[]; zs: number[] } {
  const roda = (c: number, m: number, passo: number) => cortar(c - m, c + m, passo);
  switch (r.tipo) {
    case 'lombada': return { xs: [], zs: roda(r.z, r.comprimento / 2, r.comprimento / 14) };
    case 'valeta': return { xs: [], zs: roda(r.z, r.comprimento / 2, r.comprimento / 12) };
    case 'remendo': {
      const [l, c, b] = [r.largura / 2, r.comprimento / 2, BORDA_REMENDO];
      return { xs: [-l, -l + b, l - b, l].map((d) => r.x + d), zs: [-c, -c + b, c - b, c].map((d) => r.z + d) };
    }
    case 'buraco': return { xs: roda(r.x, r.raio * 1.15, r.raio / 5), zs: roda(r.z, r.raio * 1.15, r.raio / 5) };
    case 'bueiro': return { xs: roda(r.x, r.raio, 0.05), zs: roda(r.z, r.raio, 0.05) };
  }
}

/** Subidas e descidas de um morro: passa perto de cada ponto [z, y] e arredonda `curva` metros em cada quebra. */
export function longitudinal(pontos: readonly (readonly [z: number, y: number])[], curva: number): { alturaEm(z: number): number; cortes: number[] } {
  const rampa = pontos.slice(1).map(([z, y], i) => (y - pontos[i]![1]) / (z - pontos[i]![0]));
  const [z0, y0] = pontos[0]!;
  const quebras = pontos.slice(1, -1).map(([z], i) => ({ z, muda: rampa[i + 1]! - rampa[i]! }));
  const meia = curva / 2;
  return {
    alturaEm(z) {
      const fim = pontos.at(-1)![0];
      const q = Math.min(fim, Math.max(z0, z));
      let y = y0 + rampa[0]! * (q - z0);
      for (const k of quebras) {
        const u = q - k.z;
        if (u > meia) y += k.muda * u;
        else if (u > -meia) y += (k.muda * (u + meia) ** 2) / (2 * curva);
      }
      return y;
    },
    cortes: quebras.flatMap((k) => cortar(k.z - meia, k.z + meia, 0.4)),
  };
}
