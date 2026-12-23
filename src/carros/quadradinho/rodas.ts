/** Rodas de fábrica do Quadradinho, no formato do catálogo: a calota de raios duplos e a roda de ferro com copinho. */
import type { BufferGeometry } from 'three';
import { Malha, Perfil, arredondar, faixa } from '../comum/malha';
import type { Mapa, P2, P3 } from '../comum/malha';
import { T, TOTAL_TINTAS } from '../comum/materiais';
import type { DesenhoRoda } from '../rodas';
import { construirAro, raioAro } from '../rodas/pneu';
import type { MedidaRoda } from '../rodas/pneu';

/** Prato de revolução visto de fora: `u` anda em arco no raio R0, `r` é o raio. Desenhado para aro de 0,169 m. */
const R0 = 0.115;
function prato(altura: Perfil, med: MedidaRoda) {
  const k = med.aro / 0.169;
  const w = med.largura / 2;
  const x = (r: number) => altura.em(r) * k + w * 0.62;
  const mapa: Mapa = { sinal: 1, p: (u, r): P3 => [x(r), r * k * Math.sin(u / R0), r * k * Math.cos(u / R0)] };
  return { mapa, x, k, w };
}
const roda = (x: number, r: number, n: number, c: P2 = [0, 0]): P3[] => faixa(0, 1, n).slice(0, n).map((q) => [x, c[0] + r * Math.sin(q * 6.28318), c[1] + r * Math.cos(q * 6.28318)]);

function valvula(m: Malha, { aro, largura }: MedidaRoda) {
  m.tinta(T.borracha);
  m.tubo([[largura * 0.27, aro - 0.024, 0.02], [largura * 0.38, aro - 0.03, 0.019]], 0.0035, 6, { tampa: true });
}

/** Oito janelas em U, oito raios largos rasgados no meio, quatro parafusos aparentes. */
const calotaRaiada: DesenhoRoda = {
  id: 'calota-raiada',
  nome: 'Calota raiada',
  aro: (r) => (r < 0.3 ? 13 : r < 0.33 ? 15 : 16),
  construir(m, med) {
    const { mapa, x, k, w } = prato(new Perfil([[0, 0.006, 0], [0.056, 0.0055, 0.006], [0.064, 0.009, 0.006], [0.098, 0.011, 0.014], [0.146, 0.0085, 0.008], [0.158, 0.0095, 0.004], [0.1675, -0.002, 0]]), med);
    construirAro(m, med, T.aco, T.acoPreto, med.aro * 0.72);
    m.tinta(T.calotaEscura, 0.22);
    m.torno([[med.aro - 0.006, w * 0.42], [0.08, w * 0.4], [0.02, w * 0.4]], 20, { fora: [1, 0, 0] });
    m.tinta(T.calota);
    const n = 8;
    const meio = (Math.PI / n) * R0;
    for (let i = 0; i < n; i++) {
      const c = 2 * i * meio;
      const janela = arredondar(([[-0.2, 0.088, 0.012], [0.2, 0.088, 0.012], [0.5, 0.112, 0.012], [0.7, 0.1455, 0.004], [0, 0.148], [-0.7, 0.1455, 0.004], [-0.5, 0.112, 0.012]] as P3[]).map(([f, r, q]): [number, number, number] => [c + f * meio, r, q ?? 0]), 0, 1);
      // rasgo do raio: fino perto do centro e mais aberto na borda
      const rasgo: P2[] = ([[0, 0.092], [0.045, 0.1], [0.07, 0.147], [-0.07, 0.147], [-0.045, 0.1]] as P2[]).map(([f, r]) => [c + (1 + f) * meio, r]);
      m.painel(mapa, [[c - 0.8 * meio, 0.056], [c + 1.2 * meio, 0.056], [c + 1.2 * meio, 0.1675], [c - 0.8 * meio, 0.1675]], { us: [c, c + meio], vs: [0.064, 0.112, 0.152], furos: [janela, rasgo], borda: null });
      m.beirada(mapa, janela, [[0, 0], [0.0022, 0.002], [0.003, 0.013]], { paraDentro: true });
      m.beirada(mapa, rasgo, [[0, 0], [0.001, 0.002], [0.0012, 0.009]], { paraDentro: true });
    }
    m.torno([0.0001, 0.02, 0.0225, 0.025, 0.04, 0.056].map((r): P2 => [r * k, x(r) + (r < 0.022 ? 0.003 : 0)]), 24, { limiar: 40, fora: [1, 0, 0] });
    for (let i = 0; i < 4; i++) {
      const a = ((i + 0.5) / 4) * Math.PI * 2;
      const c: P2 = [0.041 * k * Math.sin(a), 0.041 * k * Math.cos(a)];
      m.tinta(T.vazio, 0.25);
      m.tampa(roda(x(0.041) + 0.0006, 0.0105, 12, c), [1, 0, 0]);
      m.tinta(T.aco, 0.75);
      m.loft([roda(x(0.041), 0.0072, 6, c), roda(x(0.041) + 0.0035, 0.0068, 6, c)], 30);
    }
    m.tinta(T.calotaEscura);
    m.tampa(roda(x(0) + 0.0035, 0.0145, 6), [1, 0, 0]);
    m.tinta(T.calota);
    m.tampa(roda(x(0) + 0.0039, 0.0105, 6), [1, 0, 0]);
    valvula(m, med);
  },
};

/** Ferro pintado de prata, oito furos redondos na aba do disco e copinho preto no centro. */
const ferroCopinho: DesenhoRoda = {
  id: 'ferro-copinho',
  nome: 'Ferro com copinho',
  aro: (r) => (r < 0.3 ? 13 : r < 0.33 ? 14 : 15),
  construir(m, med) {
    const { mapa, x, k, w } = prato(new Perfil([[0, 0.0, 0], [0.058, 0.0, 0.008], [0.07, -0.011, 0.01], [0.088, 0.002, 0.012], [0.12, -0.005, 0.012], [0.142, -0.026, 0.01], [0.1555, -0.036, 0]]), med);
    construirAro(m, med, T.aco, T.aco, med.aro * 0.62);
    m.tinta(T.aco, 0.95);
    const n = 8;
    const meio = (Math.PI / n) * R0;
    for (let i = 0; i < n; i++) {
      const c = 2 * i * meio;
      const furo = faixa(0, 1, m.leve ? 6 : 14).slice(1).map((q): P2 => [c + 0.0128 * Math.cos(q * 6.28318), 0.113 + 0.0115 * Math.sin(q * 6.28318)]);
      m.painel(mapa, [[c - meio, 0.062], [c + meio, 0.062], [c + meio, 0.1555], [c - meio, 0.1555]], { us: [c], vs: [0.07, 0.078, 0.088, 0.1, 0.12, 0.133, 0.145], furos: [furo], borda: null });
      m.beirada(mapa, furo, [[0, 0], [0.0014, 0.0022], [0.0018, 0.008]], { paraDentro: true });
    }
    m.torno([0.03, 0.045, 0.062].map((r): P2 => [r * k, x(r)]), 24, { fora: [1, 0, 0] });
    for (let i = 0; i < 4; i++) {
      const a = ((i + 0.5) / 4) * Math.PI * 2;
      const c: P2 = [0.047 * k * Math.sin(a), 0.047 * k * Math.cos(a)];
      m.tinta(T.acoPreto, 0.8);
      m.loft([roda(x(0.047) - 0.001, 0.0092, 6, c), roda(x(0.047) + 0.009, 0.0088, 6, c), roda(x(0.047) + 0.0115, 0.005, 6, c)], 30);
    }
    m.tinta(T.plastico, 1);
    m.torno([[0.031 * k, x(0) - 0.002], [0.0305 * k, x(0) + 0.016], [0.0275 * k, x(0) + 0.0205], [0.0001, x(0) + 0.0215]], 24, { limiar: 45, fora: [1, 0, 0] });
    m.tinta(T.calota);
    m.tampa(roda(x(0) + 0.0221, 0.0115, 6), [1, 0, 0]);
    m.tinta(T.plastico);
    m.tampa(roda(x(0) + 0.0225, 0.0082, 6), [1, 0, 0]);
    m.tinta(T.vazio, 0.15);
    m.torno([[0.146 * k, w * 0.3], [0.02, w * 0.3]], 20, { fora: [1, 0, 0] });
    valvula(m, med);
  },
};

/** Roda da versão parada: a silhueta e o desenho da calota de fábrica em poucos triângulos. */
export function geometriaRodaParada(raio: number, largura: number): BufferGeometry {
  const m = new Malha('paleta', TOTAL_TINTAS, false, true);
  const A = raioAro(13, raio);
  const w = largura / 2;
  const h = raio - A;
  const k = A / 0.169;
  m.tinta(T.pneuLateral);
  m.torno([[A, w * 0.76], [A + h * 0.5, w], [raio - h * 0.12, w * 0.92], [raio, w * 0.7], [raio, -w * 0.7], [raio - h * 0.12, -w * 0.92], [A, -w * 0.8]], 20, { limiar: 40 });
  m.tinta(T.calota);
  const x = (r: number) => w * (r > 0.15 ? 0.66 : 0.76);
  m.torno([[A + 0.004, w * 0.76], [0.1665 * k, x(0.1665)], [0.145 * k, x(0.1)], [0.03 * k, x(0.1)], [0.0001, x(0.1) + 0.006]], 20, { limiar: 50, fora: [1, 0, 0] });
  m.tinta(T.calotaEscura, 0.3);
  for (let i = 0; i < 12; i++) {
    const c = (i / 12) * Math.PI * 2;
    m.tampa(([[-0.13, 0.0945], [0.13, 0.0945], [0.145, 0.137], [-0.145, 0.137]] as P2[]).map(([a, r]): P3 => [x(0.1) + 0.0012, r * k * Math.sin(c + a), r * k * Math.cos(c + a)]), [1, 0, 0]);
  }
  m.tampa(roda(x(0.1) + 0.0068, 0.016, 6), [1, 0, 0]);
  m.tinta(T.vazio, 0.3);
  m.torno([[A, -w * 0.78], [0.0001, -w * 0.6]], 8, { fora: [-1, 0, 0] });
  return m.geometria();
}

export const rodasNovas: readonly DesenhoRoda[] = [calotaRaiada, ferroCopinho];
