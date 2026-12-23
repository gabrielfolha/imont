import type { Arvore } from '../mapa/configRua';
import type { PedacoRua } from '../mapa/pedacoRua';
import { LARGURA_GUIA } from '../mapa/perfilRua';
import { acabamento } from './camadas';
import { mancha } from './chao';
import type { LoteMontado } from './lotes';
import type { Malha, P3 } from './malha';
import { type Especie, plantar } from './plantas/arvores';
import { caidas, capim } from './plantas/jardim';
import { sorteio } from './ruido';

const especieDe = (a: Arvore, i: number): Especie => a.especie ?? (a.flor === 'amarela' ? 'ipe' : (['ligustro', 'sibipiruna', 'ligustro', 'extremosa'] as const)[i % 4]!);

const QUEBRADO = acabamento('cimentadoVelho', '#ffffff', { baixo: 'terra', falha: 0.45 });
const RAIZ = acabamento('casca', '#b3a798');

/** Árvores da calçada: canteiro de terra, raiz levantando o piso, tronco caiado e o que caiu da copa. */
export function criarArvores(m: Malha, rua: PedacoRua): void {
  const { config, altura, perfil } = rua;
  const guia = config.meiaLargura + LARGURA_GUIA;
  config.arvores.forEach((a, i) => {
    const r = sorteio(config.semente * 13 + i * 97);
    const especie = especieDe(a, i);
    const s = Math.sign(a.x);
    const y = altura(a.x, a.z);
    // o canteiro cabe entre a guia e o meio da calçada
    const dentro = Math.min(0.42, Math.abs(a.x) - guia - 0.02);
    m.com({ classe: 'tinta' }, () => {
      mancha(m, altura, a.x + s * (0.42 - dentro) * 0.5, a.z, dentro + 0.42, 0.95, acabamento('terra', '#d6bfae', { baixo: 'grama', falha: 0.35 }), r, 9, 0.006);
      if (especie !== 'jeriva' && r() < 0.7) mancha(m, altura, a.x + s * 0.55, a.z + (r() - 0.5) * 0.8, 0.8, 1.7, QUEBRADO, r, 2.2, 0.004);
    });
    // raízes que saem do pé e somem no chão, mais baixas que a guia
    if (especie !== 'jeriva') {
      m.calado(() => {
        for (let k = 0; k < 6; k++) {
          const g = (k / 6) * Math.PI * 2 + r();
          const l = 0.3 + r() * 0.45;
          let p: P3 = [a.x + Math.cos(g) * 0.1 * a.porte, y + 0.09, a.z + Math.sin(g) * 0.1 * a.porte];
          for (let q = 1; q <= 3; q++) {
            const t = q / 3;
            const [x, z] = [a.x + Math.cos(g + t * 0.5) * l * t, a.z + Math.sin(g + t * 0.5) * l * t];
            if (Math.abs(x) < guia) break;
            const n: P3 = [x, altura(x, z) + 0.03 * (1 - t) - 0.02 * t, z];
            m.tubo(p, n, 0.055 - q * 0.011, RAIZ, 6, 0.045 - q * 0.011);
            p = n;
          }
        }
      });
    }
    plantar(m, especie, a.x, y, a.z, a.porte, r);
    for (let k = 0; k < 4; k++) capim(m, a.x + (r() - 0.5) * 0.5, y, a.z + (r() - 0.5) * 0.8, 0.14 + r() * 0.12, r);
    const serve = (x: number, z: number, l: number) => Math.abs(x) < perfil.muro - 0.3 && Math.abs(Math.abs(x) - config.meiaLargura) > 0.45
      && z > config.z0 + 1 && z < config.z1 - 1 && [-1, 1].every((d) => Math.abs(altura(x, z + d * l * 0.7) - altura(x, z)) < 0.07);
    if (especie !== 'jeriva') caidas(m, altura, a.x, a.z, 2.6 * a.porte, especie === 'ipe' ? 20 : 5, especie === 'ipe', serve, r);
  });
}

/** Capim que nasce na junta da guia e no pé do muro: pouco, e mais na frente de quem não cuida. */
export function criarMato(m: Malha, rua: PedacoRua, lotes: readonly LoteMontado[]): void {
  const r = sorteio(rua.config.semente + 41);
  const { altura, perfil, config } = rua;
  for (const { lote, uso } of lotes) {
    const s = lote.lado === 'esquerdo' ? 1 : -1;
    const largado = uso === 'muro' || uso === 'obra';
    const n = largado ? 10 : r() < 0.45 ? 3 : 1;
    for (let i = 0; i < n; i++) {
      const z = lote.z0 + 0.3 + r() * (lote.z1 - lote.z0 - 0.6);
      const x = s * (r() < 0.45 ? config.meiaLargura + LARGURA_GUIA + 0.03 : perfil.muro - 0.05);
      capim(m, x, altura(x, z), z, 0.09 + r() * (largado ? 0.2 : 0.08), r);
    }
  }
}
