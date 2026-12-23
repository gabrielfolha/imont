import { acabamento } from './camadas';
import { predio } from './construcao/comercio';
import { type Terreno, construir } from './construcao';
import { sortearPaleta } from './construcao/paleta';
import type { Mapa } from '../mapa/mapa';
import { type Retangulo, trazer } from '../mapa/pedaco';
import { type PedacoRua, ehRua } from '../mapa/pedacoRua';
import type { Malha, P3 } from './malha';
import { araucaria, bola } from './plantas/arvores';
import { sorteio } from './ruido';

/** Quanto os quintais passam do limite do mapa: o relevo de longe começa depois deles. */
const QUINTAIS = 5.5;

/** Ondas largas somadas: os morros do sudoeste, sem pico. */
function relevo(x: number, z: number): number {
  return 0.5 + 0.22 * Math.sin(x * 0.0121 + 1.3) * Math.cos(z * 0.0093 + 0.4) + 0.18 * Math.sin(x * 0.0067 - z * 0.0104 + 2.1) + 0.1 * Math.sin(x * 0.031 + z * 0.023);
}

interface Miolo extends Retangulo {
  /** Altura da rua ali, com o que sobra dos lados na altura do trecho em frente. */
  base(x: number, z: number): number;
}

function mioloDe(mapa: Mapa): Miolo {
  const { x0, x1, z0, z1 } = mapa.limites;
  const rua = mapa.pecas.find((p) => ehRua(p.pedaco))!;
  const { config } = rua.pedaco as PedacoRua;
  const base = (x: number, z: number) => {
    const [, a] = trazer(rua.lugar, x, z);
    return rua.lugar.y + config.alturaEm(Math.min(config.z1, Math.max(config.z0, a)));
  };
  return { x0: x0 - QUINTAIS, x1: x1 + QUINTAIS, z0: z0 - QUINTAIS, z1: z1 + QUINTAIS, base };
}

/** Altura do chão fora do mapa: igual à da rua na beira e subindo em morro conforme se afasta. */
function alturaLonge(o: Miolo, x: number, z: number): number {
  const [cx, cz] = [Math.min(o.x1, Math.max(o.x0, x)), Math.min(o.z1, Math.max(o.z0, z))];
  const d = Math.hypot(x - cx, z - cz);
  const t = Math.min(1, Math.max(0, (d - 25) / 230));
  const sobe = t * t * (3 - 2 * t);
  return o.base(cx, cz) * (1 - Math.min(1, d / 260) * 0.6) - 0.35 + sobe * (6 + 58 * relevo(x, z));
}

/** Onde o morro é mata e onde é pasto: positivo é mata. */
const matagal = (x: number, z: number): number => Math.sin(x * 0.05 + 3) * Math.cos(z * 0.043) + relevo(z, x) - 0.42;

/** Morros verdes com pasto, capão de mata e araucária, a segunda fileira de casas e os prédios do centro. */
export function criarHorizonte(m: Malha, mapa: Mapa): void {
  const miolo = mioloDe(mapa);
  const altura = (x: number, z: number) => alturaLonge(miolo, x, z);
  const [mx, mz] = [(miolo.x0 + miolo.x1) / 2, (miolo.z0 + miolo.z1) / 2];
  const [lx, lz] = [(miolo.x1 - miolo.x0) / 2, (miolo.z1 - miolo.z0) / 2];
  const aneis = [0, 1.2, 14, 30, 50, 75, 105, 140, 185, 240, 310];
  const N = 40;
  // anéis em volta do retângulo do mapa, cada vez maiores
  const no = (k: number, i: number): P3 => {
    const t = (i / N) * Math.PI * 2;
    const [c, s] = [Math.cos(t), -Math.sin(t)];
    const q = 1 / Math.max(Math.abs(c), Math.abs(s));
    const canto = 1 - Math.min(1, aneis[k]! / 90);
    const f = q * canto + (1 - canto);
    const [x, z] = [mx + c * f * (lx + aneis[k]!), mz + s * f * (lz + aneis[k]!)];
    return [x, altura(x, z), z];
  };
  // por baixo de tudo, terra: nenhum vão entre quintais mostra o vazio
  m.com({ classe: 'chao', luz: 0.7 }, () => {
    for (let i = 0; i < 12; i++) for (let j = 0; j < 12; j++) {
      const [x0, x1, z0, z1] = [mx + lx * (i / 6 - 1), mx + lx * ((i + 1) / 6 - 1), mz + lz * (j / 6 - 1), mz + lz * ((j + 1) / 6 - 1)];
      m.face(([[x0, z1], [x1, z1], [x1, z0], [x0, z0]] as const).map(([x, z]): P3 => [x, miolo.base(x, z) - 0.6, z]), acabamento('grama', '#ffffff', { baixo: 'terra', falha: 0.4 }));
    }
  });
  const pasto = acabamento('grama', '#f2ffd2');
  const mata = acabamento('grama', '#93b07a');
  m.marcar('longe');
  m.com({ classe: 'longe' }, () => {
    for (let k = 0; k + 1 < aneis.length; k++) {
      for (let i = 0; i < N; i++) {
        const [a, b, c, d] = [no(k, i), no(k + 1, i), no(k + 1, i + 1), no(k, i + 1)];
        const [cx, cz] = [(a[0] + c[0]) / 2, (a[2] + c[2]) / 2];
        m.face([a, b, c, d], matagal(cx, cz) > 0 ? mata : pasto);
      }
    }
  });

  const r = sorteio(321);
  // segunda fileira: os vizinhos de trás, vistos por cima dos telhados
  m.com({ simples: true }, () => {
    // cada lado do mapa, da esquerda para a direita de quem olha para fora
    const lados: { comprimento: number; em(a: number, fora: number): [number, number] }[] = [
      { comprimento: lz * 2, em: (a, d) => [miolo.x1 + d, miolo.z0 + a] }, { comprimento: lz * 2, em: (a, d) => [miolo.x0 - d, miolo.z1 - a] },
      { comprimento: lx * 2, em: (a, d) => [miolo.x1 - a, miolo.z1 + d] }, { comprimento: lx * 2, em: (a, d) => [miolo.x0 + a, miolo.z0 - d] },
    ];
    for (const { comprimento, em } of lados) {
      for (let a = 3; a < comprimento - 10; a += 11 + r() * 3) {
        const d = 9 + r() * 4;
        const [l, f] = [7.5 + r() * 2, 8 + r() * 2];
        const y = altura(...em(a + l / 2, d + f / 2));
        const t: Terreno = {
          frente: [em(a, d), em(a + l, d)], contorno: [em(a, d), em(a + l, d), em(a + l, d + f), em(a, d + f)],
          chao: () => y, uso: r() < 0.7 ? 'casa' : 'sobrado', andares: r() < 0.6 ? 1 : 2, semente: Math.floor(r() * 9999), semFrente: true,
        };
        construir(m, t);
        const [x, z] = em(a + l + 1.7, d + r() * f);
        if (r() < 0.75) bola(m, x, altura(x, z), z, 4.5 + r() * 3.5, r);
        else m.em({ x, y: altura(x, z), z, dx: 1, dz: 0 }, () => araucaria(m, 0.85 + r() * 0.35, r, true));
      }
    }
    // o centro, com os prédios de seis a quinze andares
    for (let i = 0; i < 9; i++) {
      const x = miolo.x0 - 46 - r() * 75;
      const z = mz + 32 + r() * 120;
      const l = 13 + r() * 7;
      const c = { m, r, p: sortearPaleta(r, 0.4), idade: 0.4, largura: l, quintal: altura(x, z), chao: () => altura(x, z) };
      m.entre([x, z + l], [x, z], () => predio(c, [[0, 0], [l, 0], [l, -14], [0, -14]], 6 + Math.floor(r() * 9)));
    }
  });
  // mata fechada nos capões, árvore solta no pasto e araucária por cima de tudo
  m.com({ classe: 'longe', simples: true }, () => {
    const noMorro = (perto: number, longe: number): [number, number, number] => {
      const [t, d] = [r() * Math.PI * 2, perto + r() ** 0.8 * (longe - perto)];
      const [x, z] = [mx + Math.cos(t) * (d + lx), mz + Math.sin(t) * (d + lz)];
      return [x, altura(x, z), z];
    };
    for (let i = 0; i < 620; i++) {
      const [x, y, z] = noMorro(24, 210);
      if (matagal(x, z) > 0 ? r() < 0.95 : r() < 0.16) bola(m, x, y, z, 5 + r() * 6, r);
    }
    for (let i = 0; i < 90; i++) {
      const [x, y, z] = noMorro(26, 190);
      m.em({ x, y, z, dx: 1, dz: 0 }, () => araucaria(m, 0.8 + r() * 0.6, r, true));
    }
    // uma ou outra casa de sítio, longe umas das outras
    for (let i = 0; i < 34; i++) {
      const [x, y, z] = noMorro(45, 170);
      if (matagal(x, z) > -0.1) continue;
      const p = sortearPaleta(r, 0.1);
      const [l, f, h] = [3.6 + r() * 2.5, 3.4 + r() * 2, 3];
      const t = r() * Math.PI * 2;
      m.em({ x, z, dx: Math.cos(t), dz: Math.sin(t) }, () => {
        m.caixa(-l, l, y - 2, y + h, -f, f, p.parede, 'fted');
        const [a, b, k] = [l + 0.5, f + 0.5, 1.5];
        m.face([[-a, y + h, b], [a, y + h, b], [a - b, y + h + k, 0], [b - a, y + h + k, 0]], p.telha);
        m.face([[a, y + h, -b], [-a, y + h, -b], [b - a, y + h + k, 0], [a - b, y + h + k, 0]], p.telha);
        m.face([[a, y + h, b], [a, y + h, -b], [a - b, y + h + k, 0]], p.telha);
        m.face([[-a, y + h, -b], [-a, y + h, b], [b - a, y + h + k, 0]], p.telha);
      });
    }
  });
}
