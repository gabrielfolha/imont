import { BoxGeometry, type BufferGeometry, CylinderGeometry, DataTexture, DoubleSide, Euler, IcosahedronGeometry, MeshStandardMaterial, NearestFilter, SRGBColorSpace, SphereGeometry, TorusGeometry } from 'three';
import { MIUDEZAS, type NomeMiudeza } from '../mapa/miudezas';
import { alturaChao } from '../mapa/terreno';
import type { Materiais } from './materiais';
import type { Montador } from './montador';
import { sorteio } from './ruido';

const ENFEITE = { solido: false } as const;

/** Tudo daqui é um material só: cada cor é um ponto desta régua, escolhido pelo UV. */
const CORES = {
  laranja: '#dd4d14', branco: '#e6e2d6', preto: '#1b1c1e', sacoClaro: '#2b2d31', madeira: '#7d5a38', tabua: '#a5713f', ferro: '#3a3f43', amarelo: '#e3a915', barro: '#a5552f', terra: '#3f2d20', folha: '#3f6b2a', folhaClara: '#5f8a37', orelhao: '#c25a1c', azul: '#2b5a86', cinza: '#8c8f90',
} as const;
type Cor = keyof typeof CORES;
const NOMES = Object.keys(CORES) as Cor[];

function criarRegua(): MeshStandardMaterial {
  const dados = new Uint8Array(NOMES.flatMap((n) => [1, 3, 5].map((k) => parseInt(CORES[n].slice(k, k + 2), 16)).concat(255)));
  const map = new DataTexture(dados, NOMES.length, 1);
  map.colorSpace = SRGBColorSpace;
  map.magFilter = map.minFilter = NearestFilter;
  map.needsUpdate = true;
  return new MeshStandardMaterial({ map, roughness: 0.62, side: DoubleSide });
}

/** Põe uma forma pintada, em medidas da própria peça. `z` é o fundo. */
type Por = (cor: Cor, g: BufferGeometry, x: number, y: number, z: number, giro?: readonly [number, number, number], enfeite?: boolean) => void;
const bloco = (l: number, a: number, c: number) => new BoxGeometry(l, a, c);
const tubo = (raio: number, altura: number, lados = 8, base = raio) => new CylinderGeometry(raio, base, altura, lados);

const DESENHOS: Record<Exclude<NomeMiudeza, 'portao'>, (por: Por, r: () => number) => void> = {
  cone(por) {
    por('preto', bloco(0.36, 0.035, 0.36), 0, 0.018, 0);
    // tronco do cone em cinco faixas, a partir da base
    const faixas: [Cor, number, number][] = [['laranja', 0.035, 0.24], ['branco', 0.24, 0.35], ['laranja', 0.35, 0.44], ['branco', 0.44, 0.53], ['laranja', 0.53, 0.7]];
    const raio = (y: number) => 0.135 - (y / 0.7) * 0.105;
    for (const [cor, a, b] of faixas) por(cor, new CylinderGeometry(raio(b), raio(a), b - a, 18, 1, true), 0, (a + b) / 2, 0);
  },
  cavalete(por) {
    for (const x of [-0.5, 0.5]) for (const s of [-1, 1]) por('madeira', bloco(0.05, 1.0, 0.035), x, 0.49, s * 0.115, [-s * 0.2, 0, 0]);
    for (const y of [0.86, 0.5]) {
      // tábua listrada de laranja e branco
      for (let k = 0; k < 8; k++) por(k % 2 ? 'branco' : 'laranja', bloco(0.15, 0.17, 0.022), -0.525 + k * 0.15, y, -0.075 - (0.86 - y) * 0.2, [0.2, 0, 0]);
    }
    por('madeira', bloco(1.05, 0.04, 0.05), 0, 0.97, 0);
  },
  saco(por, r) {
    const g = new IcosahedronGeometry(0.27, 2);
    const p = g.attributes.position!;
    const f = r() * 6;
    for (let i = 0; i < p.count; i++) {
      const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
      const a = Math.atan2(z, x);
      // barriga em cima do chão, pregas subindo para o nó
      const k = 1 + 0.07 * Math.sin(a * 7 + f) * (0.4 + y * 2) + 0.05 * Math.sin(a * 3 + y * 14 + f);
      const alto = y > 0 ? 1 - (y / 0.27) ** 2 * 0.35 : 1;
      p.setXYZ(i, x * k * alto, Math.max(-0.2, y * 0.95), z * k * alto);
    }
    g.computeVertexNormals();
    por(r() < 0.5 ? 'preto' : 'sacoClaro', g, 0, 0.2, 0);
    por('sacoClaro', tubo(0.06, 0.1, 7, 0.028), 0, 0.48, 0);
  },
  vaso(por, r) {
    por('barro', tubo(0.26, 0.44, 18, 0.17), 0, 0.22, 0);
    por('barro', new TorusGeometry(0.255, 0.024, 6, 20), 0, 0.44, 0, [Math.PI / 2, 0, 0]);
    por('terra', tubo(0.235, 0.02, 14), 0, 0.435, 0);
    // espada-de-são-jorge: lâminas em pé, abrindo um pouco
    for (let k = 0; k < 15; k++) {
      const a = (k / 15) * Math.PI * 2 + r();
      const [d, h] = [r() * 0.12, 0.42 + r() * 0.36];
      const g = tubo(0.004, h, 3, 0.034);
      g.translate(0, h / 2, 0);
      por(k % 3 ? 'folha' : 'folhaClara', g, Math.cos(a) * d, 0.42, Math.sin(a) * d, [Math.sin(a) * 0.16, a, -Math.cos(a) * 0.16], true);
    }
  },
  orelhao(por) {
    por('ferro', tubo(0.05, 1.62, 10), 0, 0.81, 0);
    por('ferro', tubo(0.12, 0.02, 12), 0, 0.012, 0);
    por('azul', bloco(0.2, 0.34, 0.1), 0, 1.4, -0.09);
    por('preto', bloco(0.05, 0.22, 0.05), -0.07, 1.42, -0.155, undefined, true);
    // concha aberta para a calçada
    por('orelhao', new SphereGeometry(0.44, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.62), 0, 1.86, 0.02, [-0.5, 0, 0], true);
  },
  banco(por) {
    for (const x of [-0.6, 0.6]) {
      por('ferro', bloco(0.05, 0.42, 0.42), x, 0.21, 0.02);
      por('ferro', bloco(0.05, 0.46, 0.04), x, 0.62, 0.2, [0.16, 0, 0]);
    }
    for (let k = 0; k < 4; k++) por('tabua', bloco(1.5, 0.03, 0.09), 0, 0.435, -0.18 + k * 0.105);
    for (let k = 0; k < 3; k++) por('tabua', bloco(1.5, 0.09, 0.025), 0, 0.56 + k * 0.115, 0.175 + k * 0.019, [0.16, 0, 0]);
  },
  grade(por) {
    for (const x of [-0.68, 0.68]) por('amarelo', tubo(0.026, 1.0, 10), x, 0.5, 0);
    for (const y of [0.18, 0.97]) por('amarelo', tubo(0.02, 1.36, 8), 0, y, 0, [0, 0, Math.PI / 2]);
    for (let k = 1; k < 10; k++) por('amarelo', tubo(0.009, 0.79, 6), -0.68 + k * 0.136, 0.575, 0);
  },
};

export function criarMiudezas(b: Montador, _m: Materiais): void {
  const regua = criarRegua();
  const r = sorteio(733);
  for (const o of MIUDEZAS) {
    // o portão é da casa: quem desenha é ela
    if (o.nome === 'portao') continue;
    const desenho = DESENHOS[o.nome];
    b.peca(o.nome, o.x, o.z, () => {
      const y0 = alturaChao(o.x, o.z);
      desenho((cor, g, x, y, z, giro = [0, 0, 0], enfeite = false) => {
        const u = (NOMES.indexOf(cor) + 0.5) / NOMES.length;
        const uv = g.attributes.uv!;
        for (let i = 0; i < uv.count; i++) uv.setXY(i, u, 0.5);
        g.rotateX(giro[0]).rotateY(giro[1]).rotateZ(giro[2]).translate(x, y, z);
        b.por(regua, g, o.x, y0, o.z, enfeite ? ENFEITE : {}, new Euler(0, o.aoLongo ? (o.x > 0 ? Math.PI / 2 : -Math.PI / 2) : 0, 0));
      }, r);
    });
  }
}
