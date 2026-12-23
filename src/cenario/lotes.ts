import type { Malha } from './malha';
import { type Implantacao, type Uso, construir } from './construcao';
import { fechar } from './construcao/frentes';
import { escolher, sortearPaleta } from './construcao/paleta';
import { sorteio } from './ruido';

/** Terreno de frente para uma rua reta ao longo de z, como a rua descreve. */
export interface Lote {
  lado: 'esquerdo' | 'direito';
  z0: number;
  z1: number;
  tipo: 'casa' | 'loja' | 'muro';
  /** Meio do portão de garagem, se tiver. */
  portao?: number;
}

export interface LinhaDaRua {
  /** Do eixo da rua até a linha dos muros. */
  muro: number;
  altura(x: number, z: number): number;
  semente: number;
}

export interface LoteMontado extends Implantacao {
  lote: Lote;
  /** De metros ao longo da frente para a coordenada z da rua. */
  zDe(a: number): number;
}

/** O tipo de casa de cada terreno: vizinhos nunca repetem, e prédio só do lado em que a sombra cai para longe da rua. */
function usoDe(l: Lote, antes: Uso | null, r: () => number): Uso {
  if (l.tipo !== 'casa') return l.tipo;
  const pesos: Uso[] = ['casa', 'casa', 'casa', 'casa', 'casa', 'madeira', 'madeira', 'sobrado', 'sobrado', 'sobrado', 'sobrado', 'obra'];
  if (l.lado === 'direito' && l.z1 - l.z0 > 8.5 && l.portao === undefined) pesos.push('predio');
  for (let i = 0; i < 6; i++) {
    const u = escolher(r, pesos);
    if (u !== antes && !(u === 'obra' && l.portao !== undefined)) return u;
  }
  return 'casa';
}

/** Constrói os terrenos de uma rua e devolve onde ficaram portões e quintais, para a calçada e as plantas. */
export function construirLotes(m: Malha, lotes: readonly Lote[], rua: LinhaDaRua): LoteMontado[] {
  const r = sorteio(rua.semente);
  let antes: Uso | null = null;
  return lotes.map((lote, i) => {
    const esquerdo = lote.lado === 'esquerdo';
    const x = esquerdo ? rua.muro : -rua.muro;
    const uso = usoDe(lote, antes, r);
    antes = uso;
    // quem olha da rua vê o lado esquerdo correr para +z e o direito para -z
    const zDe = (a: number) => (esquerdo ? lote.z0 + a : lote.z1 - a);
    const naFrente = (z: number) => (esquerdo ? z - lote.z0 : lote.z1 - z);
    const feito = construir(m, {
      frente: [[x, zDe(0)], [x, zDe(lote.z1 - lote.z0)]],
      chao: (a) => rua.altura(x, Math.min(lote.z1 - 0.02, Math.max(lote.z0 + 0.02, zDe(a)))),
      uso, semente: rua.semente + i * 31 + (esquerdo ? 0 : 7),
      portao: lote.portao === undefined ? undefined : naFrente(lote.portao),
    });
    return { ...feito, lote, zDe };
  });
}

/** Muro que fecha uma rua sem saída, de frente para quem vem por ela. */
export function construirFecho(m: Malha, x0: number, x1: number, z: number, viradoPara: 1 | -1, chao: number, semente: number): void {
  const r = sorteio(semente);
  const [a, b] = viradoPara > 0 ? [x0, x1] : [x1, x0];
  m.entre([a, z], [b, z], (largura) => fechar(m, { tipo: 'tijolo', largura, chao: () => chao, quintal: chao, portao: 'chapa' }, sortearPaleta(r, 0.8), r));
}
