import { type Acabamento, acabamento } from '../camadas';
import type { Malha } from '../malha';
import { type TipoJanela, janela, porta } from './aberturas';
import { CONCRETO, type Paleta, type Sorte, chance, entre } from './paleta';
import { type Ponto, type Vao, areaDe, arrumar, convexo, volume } from './paredes';
import { FORRO, type Telhado, cobertura, platibanda, quatroAguas } from './telhados';

/** Tudo que uma construção precisa saber do terreno. Base local: x ao longo da frente, z negativo para dentro. */
export interface Canteiro {
  m: Malha;
  r: Sorte;
  p: Paleta;
  /** De 0 (nova) a 1 (caindo aos pedaços). */
  idade: number;
  /** Comprimento da frente. */
  largura: number;
  /** Nível do quintal. */
  quintal: number;
  /** Altura da calçada ao longo da frente. */
  chao(a: number): number;
  carro?: readonly [number, number];
  gente?: readonly [number, number];
}

export const PE_DIREITO = 2.75;

/** Dados de um andar de uma parede: onde ele começa e quanto a parede mede. */
export interface Pano {
  piso: number;
  andar: number;
  comprimento: number;
}

export interface EstiloJanelas {
  tipo: TipoJanela;
  grade: boolean;
  /** Largura e altura do vão. */
  l: number;
  a: number;
}

export function sortearJanelas(r: Sorte): EstiloJanelas {
  const tipo = chance(r, 0.55) ? 'veneziana' : 'correr';
  return { tipo, grade: chance(r, 0.4), l: tipo === 'veneziana' ? entre(r, 1.4, 1.8) : entre(r, 1.3, 2.1), a: entre(r, 1.05, 1.25) };
}

/** Uma janela no meio de `x`, com o peitoril a 1 m do piso. */
export function vaoJanela(c: Pick<Canteiro, 'p' | 'r'>, e: EstiloJanelas, x: number, piso: number, o: { l?: number; a?: number; peitoril?: number } = {}): Vao {
  const [l, a, b] = [o.l ?? e.l, o.a ?? e.a, o.peitoril ?? 1.0];
  return { x0: x - l / 2, x1: x + l / 2, y0: piso + b, y1: piso + b + a, recuo: 0.11, desenhar: janela(c.p, c.r, e.tipo, { grade: e.grade, fechada: chance(c.r, 0.12) }) };
}

export function vaoPorta(c: Pick<Canteiro, 'p' | 'r'>, x: number, piso: number, l = 0.92): Vao {
  return { x0: x - l / 2, x1: x + l / 2, y0: piso + 0.02, y1: piso + 2.14, recuo: 0.1, desenhar: porta(c.p, c.r) };
}

/** Janelas espalhadas numa parede sem nada de especial: quartos com janela grande, um banheiro com basculante. */
export function janelasComuns(c: Pick<Canteiro, 'p' | 'r'>, e: EstiloJanelas, { piso, andar, comprimento: l }: Pano): Vao[] {
  if (l < 1.7) return [];
  const n = Math.max(1, Math.floor(l / 2.9));
  return Array.from({ length: n }, (_, i) => {
    const x = (l * (i + 0.5)) / n;
    if ((i + andar) % 3 === 1 && n > 1) return { ...vaoJanela(c, e, x, piso, { l: 0.7, a: 0.6, peitoril: 1.5 }), desenhar: janela(c.p, c.r, 'basculante') };
    return vaoJanela(c, e, x, piso, { l: Math.min(e.l, l / n - 0.5) });
  });
}

export function telhadoDeTelha(c: Canteiro, beiral = entre(c.r, 0.5, 0.75), caimento = entre(c.r, 0.32, 0.42)): Telhado {
  const branco = chance(c.r, 0.55);
  return {
    telha: c.p.telha, beiral, caimento,
    beirada: branco ? acabamento('madeira', '#d6d1c4', { sujeira: 0.5 }) : acabamento('madeira', '#6f5239', { sujeira: 0.4 }),
    forro: branco ? FORRO : acabamento('madeira', '#7d6248'),
    calha: chance(c.r, 0.45) ? acabamento('liso', '#a3a49f', { aspereza: 0.6, metal: false, sujeira: 0.3 }) : undefined,
  };
}

export interface Corpo {
  contorno: readonly Ponto[];
  piso: number;
  andares: number;
  pe?: number;
  /** Quanto a parede desce abaixo do piso até sumir na terra. */
  base?: number;
  parede?: (lado: number) => Acabamento;
  vaos(lado: number, pano: Pano): readonly Vao[];
}

/** Paredes de todos os andares de uma vez, com o rodapé de outra cor. Devolve a altura do respaldo. */
export function levantar(c: Canteiro, k: Corpo): number {
  const { m, p } = c;
  const pe = k.pe ?? PE_DIREITO;
  const topo = k.piso + pe * k.andares;
  for (let n = 0; n < k.andares; n++) m.andar(k.piso + n * pe, pe, k.contorno);
  volume(m, k.contorno, k.piso - (k.base ?? 0.5), topo, k.parede ?? p.parede, (lado, comprimento) =>
    Array.from({ length: k.andares }, (_, andar) => k.vaos(lado, { andar, comprimento, piso: k.piso + andar * pe })).flat(), topo);
  return topo;
}

/** Faixa saliente em volta: rodapé, cinta entre andares ou moldura. Com `lados`, só neles, e sem dobrar a quina para os outros. */
export function cinta(m: Malha, contorno: readonly Ponto[], y0: number, y1: number, sai: number, a: Acabamento, lados?: readonly number[]): void {
  contorno.forEach((q, i) => {
    if (lados && !lados.includes(i)) return;
    const n = contorno.length;
    const vira = (k: number): number => (!lados || lados.includes((k + n) % n) ? sai : 0);
    m.entre(q, contorno[(i + 1) % n]!, (l) => m.caixa(-vira(i - 1), l + vira(i + 1), y0, y1, 0, sai, a, 'fedcb', { topo: y1 }));
  });
}

/** Fecha uma construção de contorno qualquer por cima: telha onde dá, platibanda com telhado baixo no resto. `rentes` são os lados de divisa. */
export function cobrir(c: Canteiro, contornoSolto: readonly Ponto[], y: number, deTelha: boolean, rentes?: ReadonlySet<number>): number {
  const contorno = arrumar(contornoSolto);
  if (deTelha && convexo(contorno) && areaDe(contorno) < 420) return quatroAguas(c.m, contorno, y, telhadoDeTelha(c));
  const h = entre(c.r, 0.45, 0.95);
  volume(c.m, contorno, y, y + h, c.p.parede, () => [], y + h);
  platibanda(c.m, contorno, y, h, c.p.parede, CONCRETO, rentes);
  cobertura(c.m, contorno, y + 0.08, acabamento('fibrocimento', '#c9c7c0', { baixo: 'mofo', falha: 0.3 }), 0.05);
  return y + h;
}

