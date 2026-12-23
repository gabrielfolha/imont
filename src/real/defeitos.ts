import type { Defeito } from './formato';
import { SARJETA } from './perfil';

const entre = (v: number) => Math.min(1, Math.max(0, v));
const BORDA_REMENDO = 0.08;
const BORDA_TAMPA = 0.035;

/** Quanto o defeito soma à altura do asfalto em (s, u): `s` ao longo da rua, `u` do eixo para a esquerda. Zera na beira do asfalto. */
export function alturaDefeito(d: Defeito, s: number, u: number, g: number): number {
  const ds = s - d.s;
  const beira = g - SARJETA - Math.abs(u);
  switch (d.tipo) {
    case 'lombada':
      if (Math.abs(ds) >= d.a / 2) return 0;
      return d.h * Math.cos((Math.PI * ds) / d.a) ** 2 * entre(beira / 0.35);
    case 'valeta':
      return -d.h * entre(1 - Math.abs(ds) / (d.a / 2)) * entre(beira / 0.25);
    case 'remendo':
      return d.h * entre(Math.min(d.a / 2 - Math.abs(u - d.lado), d.b / 2 - Math.abs(ds)) / BORDA_REMENDO);
    case 'buraco': {
      const du = u - d.lado;
      // beirada mordida: o raio varia em volta
      const raio = d.a * (1 + 0.14 * Math.sin(3 * Math.atan2(ds, du) + d.s * 7));
      const t = entre((1 - Math.hypot(du, ds) / raio) / 0.55);
      return -d.h * t * t * (3 - 2 * t);
    }
    case 'tampa':
      return -d.h * entre((d.a + BORDA_TAMPA - Math.hypot(u - d.lado, ds)) / BORDA_TAMPA);
  }
}

const serie = (centro: number, meia: number, passo: number): number[] => {
  const n = Math.max(1, Math.ceil((2 * meia) / passo));
  return Array.from({ length: n + 1 }, (_, i) => centro - meia + (2 * meia * i) / n);
};

/** Onde a malha precisa de linhas para o defeito aparecer inteiro: cortes ao longo (s) e de través (u). */
export function cortesDefeito(d: Defeito, g: number): { s: number[]; u: number[] } {
  const e = g - SARJETA;
  switch (d.tipo) {
    case 'lombada': return { s: serie(d.s, d.a / 2, d.a / 14), u: [-e + 0.35, e - 0.35] };
    case 'valeta': return { s: [d.s - d.a / 2, d.s, d.s + d.a / 2], u: [-e + 0.25, e - 0.25] };
    case 'remendo': {
      const [l, c] = [d.a / 2, d.b / 2];
      return { s: [-c, -c + BORDA_REMENDO, c - BORDA_REMENDO, c].map((v) => d.s + v), u: [-l, -l + BORDA_REMENDO, l - BORDA_REMENDO, l].map((v) => d.lado + v) };
    }
    case 'buraco': return { s: serie(d.s, d.a * 1.15, d.a / 4), u: serie(d.lado, d.a * 1.15, d.a / 4) };
    case 'tampa': {
      const cortes = [-d.a - BORDA_TAMPA, -d.a, -d.a * 0.7, 0, d.a * 0.7, d.a, d.a + BORDA_TAMPA];
      return { s: cortes.map((v) => d.s + v), u: cortes.map((v) => d.lado + v) };
    }
  }
}
