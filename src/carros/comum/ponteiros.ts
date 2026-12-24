/** Ponteiros de mostrador redondo: todos num desenho só, com os vértices refeitos a cada leitura. */
import { BufferAttribute, BufferGeometry, Matrix4, Mesh, MeshStandardMaterial } from 'three';
import { acenderDeNoite } from '../../noite/acesos';
import type { LeituraPainel } from '../tipos';
import { limitar } from './malha';
import type { P2 } from './malha';
import type { PainelVivo } from './montagem';

export interface Mostrador {
  /** Centro no plano do quadro, em metros, com X para a direita do motorista. */
  centro: P2;
  raio: number;
  /** De 0 a 1 na escala do mostrador. */
  ler(l: LeituraPainel): number;
  /** Ângulo do ponteiro na leitura, em radianos a partir da direita e para cima, nos mostradores com escala própria. */
  angulo?(k: number): number;
}

/** Mesma escala desenhada no atlas: começa embaixo à esquerda e varre 1,44 pi no sentido do relógio. */
const angulo = (k: number) => -Math.PI * (0.78 + 1.44 * limitar(k, -0.01, 1.03));

let laranja: MeshStandardMaterial | null = null;

export function criarPonteiros(quadro: Matrix4, mostradores: readonly Mostrador[]): PainelVivo {
  const g = new BufferGeometry();
  const n = mostradores.length;
  const pos = new BufferAttribute(new Float32Array(n * 4 * 3), 3);
  const nor = new BufferAttribute(new Float32Array(n * 4 * 3).map((_, i) => (i % 3 === 2 ? 1 : 0)), 3);
  g.setAttribute('position', pos);
  g.setAttribute('normal', nor);
  g.setIndex(mostradores.flatMap((_, i) => [0, 1, 2, 0, 2, 3].map((k) => i * 4 + k)));
  laranja ??= acenderDeNoite(new MeshStandardMaterial({ name: 'ponteiros', color: '#f0582a', emissive: '#f0582a', roughness: 0.6 }), 0.8, 0.35);
  const malha = new Mesh(g, laranja);
  malha.applyMatrix4(quadro);
  // os vértices mudam sempre e a peça é minúscula: não vale recalcular a caixa
  malha.frustumCulled = false;
  return {
    malha,
    definir(l) {
      mostradores.forEach(({ centro, raio, ler, angulo: proprio = angulo }, i) => {
        const a = proprio(ler(l));
        const [c, s] = [Math.cos(a), Math.sin(a)];
        const w = raio * 0.026;
        // cauda, lado, ponta e o outro lado
        ([[-0.16 * raio, 0], [0, -w], [0.84 * raio, 0], [0, w]] as const).forEach(([u, v], k) =>
          pos.setXYZ(i * 4 + k, centro[0] + u * c - v * s, centro[1] + u * s + v * c, 0),
        );
      });
      pos.needsUpdate = true;
    },
  };
}
