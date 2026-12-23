import { acabamento } from './camadas';
import { predio } from './construcao/comercio';
import { type Terreno, construir } from './construcao';
import { sortearPaleta } from './construcao/paleta';
import type { Malha, P3 } from './malha';
import { sorteio } from './ruido';

/** Faixa do mapa que o carro ocupa: o relevo de longe começa fora dela. */
export interface Miolo {
  x: number;
  z0: number;
  z1: number;
  /** Altura da rua em z, para o morro encostar nela. */
  alturaEm(z: number): number;
}

/** Ondas largas somadas: os morros do sudoeste, sem pico. */
function relevo(x: number, z: number): number {
  return 0.5 + 0.22 * Math.sin(x * 0.0121 + 1.3) * Math.cos(z * 0.0093 + 0.4) + 0.18 * Math.sin(x * 0.0067 - z * 0.0104 + 2.1) + 0.1 * Math.sin(x * 0.031 + z * 0.023);
}

/** Altura do chão fora da rua: igual a ela na beira e subindo em morro conforme se afasta. */
export function alturaLonge({ x: beira, z0, z1, alturaEm }: Miolo, x: number, z: number): number {
  const zr = Math.min(z1, Math.max(z0, z));
  const d = Math.hypot(Math.max(0, Math.abs(x) - beira), z - zr);
  const t = Math.min(1, Math.max(0, (d - 25) / 230));
  const sobe = t * t * (3 - 2 * t);
  return alturaEm(zr) * (1 - Math.min(1, d / 260) * 0.6) - 0.35 + sobe * (6 + 58 * relevo(x, z));
}

/** Morros com pasto, mata e casas espalhadas, a segunda fileira de casas e os prédios do centro. */
export function criarHorizonte(m: Malha, miolo: Miolo): void {
  const altura = (x: number, z: number) => alturaLonge(miolo, x, z);
  const meio = (miolo.z0 + miolo.z1) / 2;
  const aneis = [0, 1.2, 14, 30, 50, 75, 105, 140, 185, 240, 310];
  const N = 40;
  // anéis em volta do retângulo da rua, cada vez maiores
  const no = (k: number, i: number): P3 => {
    const t = (i / N) * Math.PI * 2;
    const [c, s] = [Math.cos(t), -Math.sin(t)];
    const q = 1 / Math.max(Math.abs(c), Math.abs(s));
    const canto = 1 - Math.min(1, aneis[k]! / 90);
    const f = q * canto + (1 - canto);
    const x = c * f * (miolo.x + aneis[k]!);
    const z = meio + s * f * ((miolo.z1 - miolo.z0) / 2 + aneis[k]!);
    return [x, altura(x, z), z];
  };
  const pasto = acabamento('grama', '#ffffff', { baixo: 'terra', falha: 0.12 });
  const mata = acabamento('grama', '#9fb58c');
  m.marcar('longe');
  m.com({ classe: 'longe' }, () => {
    for (let k = 0; k + 1 < aneis.length; k++) {
      for (let i = 0; i < N; i++) {
        const [a, b, c, d] = [no(k, i), no(k + 1, i), no(k + 1, i + 1), no(k, i + 1)];
        const [cx, cz] = [(a[0] + c[0]) / 2, (a[2] + c[2]) / 2];
        const q = Math.sin(cx * 0.05 + 3) * Math.cos(cz * 0.043) + relevo(cz, cx) - 0.5 > 0 ? mata : pasto;
        m.face([a, b, c, d], q);
      }
    }
  });

  const r = sorteio(321);
  // segunda fileira: os vizinhos de trás, vistos por cima dos telhados
  m.com({ simples: true }, () => {
    for (const lado of [1, -1] as const) {
      for (let z = miolo.z0 + 3; z < miolo.z1 - 6; z += 11 + r() * 3) {
        const x = lado * (miolo.x + 9 + r() * 4);
        const y = altura(x, z);
        const [l, f] = [7.5 + r() * 2, 8 + r() * 2];
        const t: Terreno = {
          frente: lado > 0 ? [[x, z], [x, z + l]] : [[x, z + l], [x, z]],
          contorno: [[x, z], [x, z + l], [x + lado * f, z + l], [x + lado * f, z]],
          chao: () => y, uso: r() < 0.7 ? 'casa' : 'sobrado', andares: r() < 0.6 ? 1 : 2, semente: Math.floor(r() * 9999), semFrente: true,
        };
        construir(m, t);
      }
    }
    // o centro, com os prédios de seis a quinze andares
    for (let i = 0; i < 9; i++) {
      const x = -70 - r() * 75;
      const z = 60 + r() * 120;
      const l = 13 + r() * 7;
      const c = { m, r, p: sortearPaleta(r, 0.4), idade: 0.4, largura: l, quintal: altura(x, z), chao: () => altura(x, z) };
      m.entre([x, z + l], [x, z], () => predio(c, [[0, 0], [l, 0], [l, -14], [0, -14]], 6 + Math.floor(r() * 9)));
    }
  });
  // casinhas espalhadas pelo morro
  m.com({ classe: 'longe' }, () => {
    for (let i = 0; i < 150; i++) {
      const [t, d] = [r() * Math.PI * 2, 60 + r() * 170];
      const x = Math.cos(t) * d;
      const z = meio + Math.sin(t) * (d + (miolo.z1 - miolo.z0) / 2 - 20);
      const y = altura(x, z);
      const p = sortearPaleta(r, 0.3);
      const [l, f, h] = [3.6 + r() * 2.5, 3.4 + r() * 2, r() < 0.7 ? 3 : 5.8];
      m.em({ x, z, dx: Math.cos(t + r()), dz: Math.sin(t + r()) }, () => {
        const g = m;
        g.caixa(-l, l, y - 2, y + h, -f, f, p.parede, 'fted');
        const [a, b, k] = [l + 0.5, f + 0.5, 1.5];
        g.face([[-a, y + h, b], [a, y + h, b], [a - b, y + h + k, 0], [b - a, y + h + k, 0]], p.telha);
        g.face([[a, y + h, -b], [-a, y + h, -b], [b - a, y + h + k, 0], [a - b, y + h + k, 0]], p.telha);
        g.face([[a, y + h, b], [a, y + h, -b], [a - b, y + h + k, 0]], p.telha);
        g.face([[-a, y + h, -b], [-a, y + h, b], [b - a, y + h + k, 0]], p.telha);
      });
    }
  });
}
