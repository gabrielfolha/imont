import type { PedacoRua } from '../../mapa/pedacoRua';
import { type Acabamento, acabamento } from '../camadas';
import { FIO, type Sorte, ZINCO, chance, entre } from '../construcao/paleta';
import type { LoteMontado } from '../lotes';
import type { Malha, P3 } from '../malha';
import { sorteio } from '../ruido';
import { escrever } from './escritos';
import { type Fio, pontoDoFio } from './fiacao';

const ALTO = 9.1;
const POSTE = acabamento('concreto', '#b9b5ab', { sujeira: 0.45, baixo: 'mofo', falha: 0.12 });
const LOUCA = acabamento('liso', '#8a5a44', { aspereza: 0.35 });
const TRAVESSA = acabamento('madeira', '#6f5a48', { sujeira: 0.5 });
const CINZA = acabamento('liso', '#9aa0a1', { aspereza: 0.6, sujeira: 0.5 });
const PRETO: Acabamento = { ...FIO, tinta: [0.09, 0.09, 0.1] };

/** O pé de um poste no mapa. (dx, dz) aponta para as casas, com tamanho 1. */
export interface Pe {
  x: number;
  y: number;
  z: number;
  dx: number;
  dz: number;
}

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
function fio(m: Malha, f: Fio, partes: number): void {
  const { raio } = f;
  const no = (t: number): P3 => pontoDoFio(f, t);
  m.com({ classe: raio > 0.012 ? 'grosso' : 'longe' }, () => { for (let i = 0; i < partes; i++) m.tubo(no(i / partes), no((i + 1) / partes), raio, PRETO, 3); });
}

function transformador(m: Malha): void {
  const x = 0.44;
  m.caixa(0, x, 6.66, 6.74, -0.06, 0.06, ZINCO);
  m.tubo([x, 6.2, 0], [x, 7.05, 0], 0.27, CINZA, 14, 0.27, true);
  m.tubo([x, 7.05, 0], [x, 7.12, 0], 0.285, CINZA, 14, 0.25, true);
  // aletas de esfriar
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * Math.PI * 2;
    m.em({ x, z: 0, dx: Math.cos(a), dz: Math.sin(a) }, () => m.caixa(0.26, 0.36, 6.32, 6.95, -0.012, 0.012, CINZA, 'ftdcb'));
  }
  for (const z of [-0.12, 0, 0.12]) m.tubo([x, 7.12, z], [x, 7.34, z], 0.032, LOUCA, 7, 0.02);
  for (const [z, l] of [[-0.12, -0.85], [0, 0.35], [0.12, 0.85]] as const) fio(m, { de: [x, 7.34, z], ate: [l, 8.55, 0.08], barriga: -0.08, raio: 0.007 }, 4);
}

/** Um poste de concreto com cruzeta, rede baixa, braço de luz e, um a cada três, transformador. */
export function desenharPoste(m: Malha, pe: Pe, i: number, r: Sorte): void {
  m.em(pe, () => m.peca('poste', 0, 0, () => m.com({ solo: 0, semente: r() }, () => {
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
        m.tubo([0.1, 2.6, 0.08], [0.1, 7, 0.08], 0.018, ZINCO, 5);
      });
      // cruzeta com mão-francesa e isoladores de louça
      m.caixa(-1.0, 1.0, 8.55, 8.66, 0.07, 0.16, TRAVESSA);
      for (const l of [-0.55, 0.55]) m.tubo([0, 8.05, 0.1], [l, 8.55, 0.115], 0.014, ZINCO, 4);
      for (const p of PASSAM.slice(0, 3)) m.tubo([p.lado, 8.66, 0.115], [p.lado, 8.87, 0.115], 0.042, LOUCA, 7, 0.03, true);
      // suporte da rede baixa
      m.caixa(0.1, 0.15, 6.98, 7.6, -0.025, 0.025, ZINCO);
      for (const p of PASSAM.slice(3, 6)) m.tubo([0.17, p.y - 0.04, 0], [0.17, p.y + 0.04, 0], 0.036, LOUCA, 7);
      if (i % 3 === 1) transformador(m);
      // braço de luz virado para a rua
      m.tubo([-0.08, 6.2, 0], [-1.45, 6.62, 0], 0.028, ZINCO, 6);
      m.caixa(-2, -1.4, 6.56, 6.65, -0.11, 0.11, CINZA);
      m.caixa(-1.96, -1.52, 6.54, 6.56, -0.08, 0.08, acabamento('liso', '#f3efe2', { aspereza: 0.3 }), 'b');
      // caixa de emenda e as voltas de cabo que sobraram
      const cx = -0.2;
      if (i % 2 === 0) m.tubo([cx, 5.4, 0.35], [cx, 5.4, 0.8], 0.075, PRETO, 9, 0.06, true);
      if (chance(r, 0.65)) {
        for (let v = 0; v < 2; v++) {
          const [raio, n] = [0.24 + v * 0.035, 12];
          for (let k = 0; k < n; k++) {
            const [a, b] = [(k / n) * 6.283, ((k + 1) / n) * 6.283];
            m.tubo([cx - v * 0.02, 5.05 + Math.sin(a) * raio, Math.cos(a) * raio], [cx - v * 0.02, 5.05 + Math.sin(b) * raio, Math.cos(b) * raio], 0.011, PRETO, 4);
          }
        }
      }
    });
  })));
}

/** O poste visto de longe: só a haste, a cruzeta e o braço de luz. */
export function posteDeLonge(m: Malha, pe: Pe): void {
  m.em(pe, () => {
    m.tubo([0, -0.3, 0], [0, 9.1, 0], 0.15, POSTE, 4, 0.1);
    m.caixa(-1.0, 1.0, 8.55, 8.66, 0.07, 0.16, TRAVESSA, 'ftc');
    m.caixa(-2, 0, 6.5, 6.62, -0.05, 0.05, CINZA, 'ftcb');
  });
}

/** Onde o fio `p` está preso no poste, no mapa. */
const preso = ({ x, y, z, dx, dz }: Pe, p: (typeof PASSAM)[number]): P3 => {
  const f = p.y > 8 ? 0.115 : 0;
  return [x + dx * p.lado - dz * f, y + p.y, z + dz * p.lado + dx * f];
};

/** Os fios de um poste ao outro. */
export function fiosEntre(a: Pe, b: Pe): Fio[] {
  // na esquina os dois lados da rua podem estar trocados: o fio vai para a ponta mais perto, sem cruzar
  const troca = a.dx * b.dx + a.dz * b.dz < 0 ? -1 : 1;
  return PASSAM.map((p) => ({ de: preso(a, p), ate: preso(b, { ...p, lado: p.lado * troca }), barriga: p.barriga, raio: p.raio }));
}

/** A rede inteira de um poste ao outro. */
export function ligarPostes(m: Malha, a: Pe, b: Pe): void {
  const fios = fiosEntre(a, b);
  m.vao(a, b, fios, () => m.calado(() => fios.forEach((f, i) => fio(m, f, PASSAM[i]!.y < 6 ? 12 : 9))));
}

/** O ramal que desce do poste até a casa e, em algumas, o da internet. */
export function fiosDoRamal(pe: Pe, casa: P3, r: Sorte): Fio[] {
  const fios: Fio[] = [{ de: preso(pe, PASSAM[4]!), ate: casa, barriga: 0.35, raio: 0.011 }];
  if (chance(r, 0.6)) fios.push({ de: preso(pe, PASSAM[8]!), ate: [casa[0], casa[1] - 0.35, casa[2] + 0.12], barriga: 0.45, raio: 0.006 });
  return fios;
}

export function puxarRamal(m: Malha, pe: Pe, casa: P3, r: Sorte): void {
  const fios = fiosDoRamal(pe, casa, r);
  m.vao(pe, null, fios, () => m.calado(() => fios.forEach((f) => fio(m, f, 7))));
}

/** Os postes de uma rua, a fiação de um para o outro e o ramal que desce para o padrão de cada casa. */
export function criarPostes(m: Malha, rua: PedacoRua, lotes: readonly LoteMontado[]): void {
  const { postes, semente } = rua.config;
  const r = sorteio(semente + 5);
  const pes = postes.map(({ x, z }): Pe => ({ x, y: rua.altura(x, z), z, dx: Math.sign(x), dz: 0 }));
  pes.forEach((p, i) => desenharPoste(m, p, i, r));
  for (let i = 0; i + 1 < pes.length; i++) ligarPostes(m, pes[i]!, pes[i + 1]!);
  if (!pes.length) return;
  for (const { lote, padrao } of lotes) {
    const x = (lote.lado === 'esquerdo' ? 1 : -1) * rua.perfil.muro;
    const meio = (lote.z0 + lote.z1) / 2;
    const casa: P3 = padrao ?? [x + Math.sign(x) * 0.05, rua.altura(x, meio) + 4.6, meio];
    const perto = pes.reduce((a, b) => (Math.abs(b.z - casa[2]) < Math.abs(a.z - casa[2]) ? b : a));
    if (Math.abs(perto.z - casa[2]) <= 22) puxarRamal(m, perto, casa, r);
  }
}
