import { rumoDe } from '../fisica/matematica';
import type { Mapa } from '../mapa/mapa';
import type { Lugar3D } from '../mapa/pedaco';
import type { PedacoRua } from '../mapa/pedacoRua';
import { construir } from './construcao';
import { type LoteMontado, construirFecho, construirLotes } from './lotes';
import type { Malha } from './malha';
import type { Montador } from './montador';
import { sorteio } from './ruido';

/** Os terrenos da rua, nas coordenadas dela: muro na frente e casa recuada atrás. */
export const criarCasas = (m: Malha, { config, perfil }: PedacoRua): LoteMontado[] =>
  construirLotes(m, config.lotes, { muro: perfil.muro, altura: (x, z) => perfil.altura(x, z), semente: config.semente });

/** Muros que fecham as ruas que não levam a lugar nenhum, de frente para quem vem por elas. Já vêm em coordenadas do mapa. */
export function criarFechos(m: Malha, mapa: Mapa): void {
  const { x0, x1, z0, z1 } = mapa.limites;
  mapa.fechos.forEach(({ forma, rot, pos: [x, , z] }, i) => {
    if (forma.tipo !== 'caixa') return;
    const [a, c] = Math.abs(Math.sin(rumoDe(rot))) > 0.5 ? [forma.meia[2], forma.meia[0]] : [forma.meia[0], forma.meia[2]];
    if (a > c) {
      const s = Math.sign((z0 + z1) / 2 - z);
      construirFecho(m, [x - s * a, z + s * c], [x + s * a, z + s * c], mapa.altura(x + a * 0.9, z), 1235 + i);
    } else {
      const s = Math.sign((x0 + x1) / 2 - x);
      construirFecho(m, [x + s * a, z + s * c], [x + s * a, z - s * c], mapa.altura(x, z + c * 0.9), 1235 + i);
    }
  });
}

/** Casas dos vizinhos em volta de um terreno que vai até o miolo da quadra: só se veem de longe, por cima do muro. */
export function criarFundos(b: Montador, l: { x0: number; x1: number; z0: number; z1: number }): void {
  const r = sorteio(171);
  const { malha: m } = b;
  const fila = (lugar: Lugar3D, ate: number) => b.em(lugar, () => m.com({ simples: true }, () => {
    const n = Math.round(ate / 9);
    for (let k = 0; k < n; k++) {
      const [z0, z1] = [((k + 0.06) * ate) / n, ((k + 0.94) * ate) / n];
      const [x0, x1] = [1.6 + r() * 1.5, 8.5 + r() * 2];
      construir(m, {
        frente: [[x0, z0], [x0, z1]], contorno: [[x0, z0], [x0, z1], [x1, z1], [x1, z0]], chao: () => 0,
        uso: 'casa', andares: r() < 0.55 ? 1 : 2, semente: Math.floor(r() * 9999), semFrente: true,
      });
    }
  }));
  // atrás e, dos lados, só para lá das casas que dão para a rua
  fila({ x: l.x1 + 9, y: 0, z: l.z1, rumo: -Math.PI / 2 }, l.x1 - l.x0 + 18);
  fila({ x: l.x1, y: 0, z: l.z0 + 12, rumo: 0 }, l.z1 - l.z0 - 12);
  fila({ x: l.x0, y: 0, z: l.z1, rumo: Math.PI }, l.z1 - l.z0 - 12);
}
