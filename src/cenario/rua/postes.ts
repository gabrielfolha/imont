import type { PedacoRua } from '../../mapa/pedacoRua';
import { type Acabamento, acabamento } from '../camadas';
import { FIO, type Sorte, ZINCO, chance, entre } from '../construcao/paleta';
import type { LoteMontado } from '../lotes';
import type { Malha, P3 } from '../malha';
import { sorteio } from '../ruido';
import { escrever } from './escritos';

const ALTO = 9.1;
const POSTE = acabamento('concreto', '#b9b5ab', { sujeira: 0.45, baixo: 'mofo', falha: 0.12 });
const LOUCA = acabamento('liso', '#8a5a44', { aspereza: 0.35 });
const TRAVESSA = acabamento('madeira', '#6f5a48', { sujeira: 0.5 });
const CINZA = acabamento('liso', '#9aa0a1', { aspereza: 0.6, sujeira: 0.5 });
const PRETO: Acabamento = { ...FIO, tinta: [0.09, 0.09, 0.1] };

/** Onde cada fio passa pelo poste, a partir do pé dele: `lado` positivo é para as casas. */
const PASSAM: readonly { lado: number; y: number; raio: number; barriga: number }[] = [
  // rede alta na cruzeta
  { lado: -0.85, y: 8.88, raio: 0.009, barriga: 0.4 }, { lado: 0.35, y: 8.88, raio: 0.009, barriga: 0.4 }, { lado: 0.85, y: 8.88, raio: 0.009, barriga: 0.42 },
  // rede baixa, um fio embaixo do outro
  { lado: 0.17, y: 7.5, raio: 0.011, barriga: 0.5 }, { lado: 0.17, y: 7.28, raio: 0.011, barriga: 0.52 }, { lado: 0.17, y: 7.06, raio: 0.011, barriga: 0.5 },
  // telefone e internet, embolados
  { lado: -0.15, y: 5.72, raio: 0.02, barriga: 0.75 }, { lado: -0.16, y: 5.58, raio: 0.013, barriga: 0.95 }, { lado: -0.14, y: 5.46, raio: 0.016, barriga: 0.82 }, { lado: -0.17, y: 5.36, raio: 0.01, barriga: 1.15 },
];

/** Fio frouxo entre dois pontos. Só o cabo grosso faz sombra: a dos finos viraria uma pauta de música no asfalto. */
function fio(m: Malha, a: P3, b: P3, barriga: number, raio: number, partes: number): void {
  const no = (t: number): P3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - barriga * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t];
  m.com({ classe: raio > 0.012 ? 'grosso' : 'longe' }, () => { for (let i = 0; i < partes; i++) m.tubo(no(i / partes), no((i + 1) / partes), raio, PRETO, 3); });
}

function transformador(m: Malha, s: number): void {
  const x = s * 0.44;
  m.caixa(Math.min(0, x), Math.max(0, x), 6.66, 6.74, -0.06, 0.06, ZINCO);
  m.tubo([x, 6.2, 0], [x, 7.05, 0], 0.27, CINZA, 14, 0.27, true);
  m.tubo([x, 7.05, 0], [x, 7.12, 0], 0.285, CINZA, 14, 0.25, true);
  // aletas de esfriar
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * Math.PI * 2;
    m.em({ x, z: 0, dx: Math.cos(a), dz: Math.sin(a) }, () => m.caixa(0.26, 0.36, 6.32, 6.95, -0.012, 0.012, CINZA, 'ftdcb'));
  }
  for (const z of [-0.12, 0, 0.12]) m.tubo([x, 7.12, z], [x, 7.34, z], 0.032, LOUCA, 7, 0.02);
  for (const [z, l] of [[-0.12, -0.85], [0, 0.35], [0.12, 0.85]] as const) fio(m, [x, 7.34, z], [s * l, 8.55, 0.08], -0.08, 0.007, 4);
}

function poste(m: Malha, x: number, y: number, z: number, i: number, r: Sorte): void {
  const s = Math.sign(x);
  m.em({ x, y, z, dx: 1, dz: 0 }, () => m.com({ solo: 0, semente: r() }, () => {
    m.marcar('poste');
    m.tubo([0, -0.4, 0], [0, 2.4, 0], 0.15, POSTE, 12, 0.137);
    m.calado(() => {
      m.tubo([0, 2.4, 0], [0, ALTO, 0], 0.137, POSTE, 10, 0.095, true);
      m.com({ classe: 'miudo' }, () => {
        // anúncio amarrado com arame e as marcas de concreto do molde
        if (chance(r, 0.6)) {
          const h = entre(r, 2.35, 2.6);
          escrever(m, 'carreto', [[-0.3, h, -0.16], [0.3, h, -0.16], [0.3, h + 0.27, -0.16], [-0.3, h + 0.27, -0.16]].map(([a, b, c]): P3 => [-a!, b!, c!]) as [P3, P3, P3, P3]);
          m.caixa(-0.3, 0.3, h, h + 0.27, -0.155, -0.145, ZINCO, 'f');
        }
        m.tubo([s * 0.1, 2.6, 0.08], [s * 0.1, 7, 0.08], 0.018, ZINCO, 5);
      });
      // cruzeta com mão-francesa e isoladores de louça
      m.caixa(-1.0, 1.0, 8.55, 8.66, 0.07, 0.16, TRAVESSA);
      for (const l of [-0.55, 0.55]) m.tubo([0, 8.05, 0.1], [l, 8.55, 0.115], 0.014, ZINCO, 4);
      for (const p of PASSAM.slice(0, 3)) m.tubo([s * p.lado, 8.66, 0.115], [s * p.lado, 8.87, 0.115], 0.042, LOUCA, 7, 0.03, true);
      // suporte da rede baixa
      m.caixa(Math.min(s * 0.1, s * 0.15), Math.max(s * 0.1, s * 0.15), 6.98, 7.6, -0.025, 0.025, ZINCO);
      for (const p of PASSAM.slice(3, 6)) m.tubo([s * 0.17, p.y - 0.04, 0], [s * 0.17, p.y + 0.04, 0], 0.036, LOUCA, 7);
      if (i % 3 === 1) transformador(m, s);
      // braço de luz virado para a rua
      m.tubo([-s * 0.08, 6.2, 0], [-s * 1.45, 6.62, 0], 0.028, ZINCO, 6);
      m.caixa(Math.min(-s * 1.4, -s * 2), Math.max(-s * 1.4, -s * 2), 6.56, 6.65, -0.11, 0.11, CINZA);
      m.caixa(Math.min(-s * 1.52, -s * 1.96), Math.max(-s * 1.52, -s * 1.96), 6.54, 6.56, -0.08, 0.08, acabamento('liso', '#f3efe2', { aspereza: 0.3 }), 'b');
      // caixa de emenda e as voltas de cabo que sobraram
      const cx = -s * 0.2;
      if (i % 2 === 0) m.tubo([cx, 5.4, 0.35], [cx, 5.4, 0.8], 0.075, PRETO, 9, 0.06, true);
      if (chance(r, 0.65)) {
        for (let v = 0; v < 2; v++) {
          const [raio, n] = [0.24 + v * 0.035, 12];
          for (let k = 0; k < n; k++) {
            const [a, b] = [(k / n) * 6.283, ((k + 1) / n) * 6.283];
            m.tubo([cx - s * v * 0.02, 5.05 + Math.sin(a) * raio, Math.cos(a) * raio], [cx - s * v * 0.02, 5.05 + Math.sin(b) * raio, Math.cos(b) * raio], 0.011, PRETO, 4);
          }
        }
      }
    });
  }));
}

/** Postes de concreto, a fiação de um para o outro e o ramal que desce para o padrão de cada casa. */
export function criarPostes(m: Malha, rua: PedacoRua, lotes: readonly LoteMontado[]): void {
  const { postes, semente } = rua.config;
  const r = sorteio(semente + 5);
  const pes = postes.map((p) => [p.x, rua.altura(p.x, p.z), p.z] as const);
  pes.forEach(([x, y, z], i) => poste(m, x, y, z, i, r));
  const preso = ([x, y, z]: P3, p: (typeof PASSAM)[number]): P3 => [x + Math.sign(x) * p.lado, y + p.y, z + (p.y > 8 ? 0.115 : 0)];
  m.calado(() => {
    for (let i = 0; i + 1 < pes.length; i++) for (const p of PASSAM) fio(m, preso(pes[i]!, p), preso(pes[i + 1]!, p), p.barriga, p.raio, p.y < 6 ? 12 : 9);
    if (!pes.length) return;
    for (const { lote, padrao } of lotes) {
      const s = lote.lado === 'esquerdo' ? 1 : -1;
      const casa: P3 = padrao ?? [s * (rua.perfil.muro + 0.05), rua.altura(s * rua.perfil.muro, (lote.z0 + lote.z1) / 2) + 4.6, (lote.z0 + lote.z1) / 2];
      const perto = pes.reduce((a, b) => (Math.abs(b[2] - casa[2]) < Math.abs(a[2] - casa[2]) ? b : a));
      if (Math.abs(perto[2] - casa[2]) > 22) continue;
      fio(m, preso(perto, PASSAM[4]!), casa, 0.35, 0.011, 7);
      if (chance(r, 0.6)) fio(m, preso(perto, PASSAM[8]!), [casa[0], casa[1] - 0.35, casa[2] + 0.12], 0.45, 0.006, 7);
    }
  });
}
