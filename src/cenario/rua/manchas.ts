import type { PedacoRua } from '../../mapa/pedacoRua';
import { acabamento } from '../camadas';
import { mancha } from '../chao';
import { type Sorte, chance, entre } from '../construcao/paleta';
import type { Malha, P3 } from '../malha';
import { sorteio } from '../ruido';

const OLEO = [acabamento('asfalto', '#a3a2a3', { baixo: 'asfaltoVelho', falha: 0.45, aspereza: 0.75 }), acabamento('asfalto', '#8f8e90', { baixo: 'asfaltoVelho', falha: 0.35, aspereza: 0.8 })] as const;
const AGUA = acabamento('liso', '#4a4d4c', { aspereza: 0.05 });

/** Água parada: um plano só, que o chão em volta corta na margem. */
function poca(m: Malha, x: number, z: number, l: number, c: number, y: number, r: Sorte): void {
  const n = 18;
  const pontos = Array.from({ length: n }, (_, i): P3 => {
    const t = (i / n) * Math.PI * 2;
    const k = 0.84 + 0.16 * Math.sin(t * 3 + l * 9) * r();
    return [x + (Math.cos(t) * l * k) / 2, y, z - (Math.sin(t) * c * k) / 2];
  });
  pontos.forEach((p, i) => m.face([[x, y, z], p, pontos[(i + 1) % n]!], AGUA));
}

/** O que o uso deixa no asfalto: óleo embaixo de onde se estaciona e água da última chuva nos buracos e na sarjeta. */
export function criarManchas(m: Malha, rua: PedacoRua): void {
  const { config: c, altura } = rua;
  const r = sorteio(c.semente + 303);
  m.com({ classe: 'tinta' }, () => {
    for (const lado of c.estaciona) {
      const s = lado === 'esquerdo' ? 1 : -1;
      for (let z = c.z0 + 4; z < c.z1 - 4; z += entre(r, 5, 9)) {
        if (chance(r, 0.3)) continue;
        const x = s * (c.meiaLargura - entre(r, 0.85, 1.25));
        mancha(m, altura, x, z, entre(r, 0.3, 0.6), entre(r, 0.4, 0.9), OLEO[0], r, 2, 0.003);
        for (let k = 0; k < 3; k++) mancha(m, altura, x + entre(r, -0.35, 0.35), z + entre(r, -0.9, 0.9), entre(r, 0.06, 0.16), entre(r, 0.06, 0.18), OLEO[1], r, 2, 0.003);
      }
    }
    for (const b of c.relevos) if (b.tipo === 'buraco') poca(m, b.x, b.z, b.raio * 1.7, b.raio * 1.7, altura(b.x, b.z) + b.fundo * 0.45 + 0.006, r);
    // na sarjeta só junta água onde a rua é plana
    for (let z = c.z0 + 6; z < c.z1 - 6; z += entre(r, 13, 24)) {
      const s = chance(r, 0.5) ? 1 : -1;
      const x = s * (c.meiaLargura - 0.2);
      if (Math.abs(altura(x, z + 1) - altura(x, z - 1)) > 0.03) continue;
      poca(m, x - s * 0.12, z, 0.62, entre(r, 1.6, 3.4), altura(x, z) + 0.012, r);
    }
  });
}
