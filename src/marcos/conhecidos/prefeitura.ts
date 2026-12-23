import { acabamento, cor } from '../../cenario/camadas';
import { CONCRETO, GRANITO } from '../../cenario/construcao/paleta';
import { type Ponto, arrumar } from '../../cenario/construcao/paredes';
import { cobertura, platibanda } from '../../cenario/construcao/telhados';
import type { P3 } from '../../cenario/malha';
import { INTERIORES } from '../interiores';
import { ALUMINIO, BRANCO, CHEIO, LUZ, PRETO, escrever } from '../pecas';
import { araucaria, moita } from '../plantas';
import { canteiro, forrar } from './chaos';
import { type Chao, type Marco, type Obrado, lugarDeGente, solido } from './marco';
import { banco, corrimao, lixeira } from './mobilia';
import { COPUDA, arvore, cipreste } from './verde';

/*
 * Prefeitura, de 1968: bloco branco de três andares, com as janelas em faixa contínua, o nome na testeira e jardim na
 * frente. Contorno, andares e endereço do OpenStreetMap; o corpo branco aparece ao longe numa foto aérea de licença
 * livre. Não há foto livre da fachada: a divisão das janelas, a marquise da entrada e o jardim são palpite de época.
 */
const CONTORNO: readonly Ponto[] = [[12.3, 181.04], [-6.32, 141.62], [-14.96, 145.7], [-8.6, 159.16], [-10.57, 160.09], [-12, 157.06], [-18.96, 160.35], [-12.13, 174.81], [-5.4, 171.63], [-6.95, 168.34], [-4.98, 167.4], [3.44, 185.22]];
const D = { dx: -0.4271, dz: -0.9042 };
const mapa = (x: number, z: number): Ponto => [12.3 + x * D.dx - z * D.dz, 181.04 + x * D.dz + z * D.dx];
const L = 43.6;
/** Do prédio até a calçada da Rua Caramuru. */
const JARDIM = 9.5;

export const prefeitura: Marco = {
  id: 'prefeitura',
  nome: 'Prefeitura Municipal',
  centro: [2, 163],
  raio: 42,
  ocupa: [CONTORNO],
  pisos: [[mapa(-1, JARDIM), mapa(L + 1, JARDIM), mapa(L + 1, 0), mapa(-1, 0)]],
  paredes: [CONTORNO],
  erguer,
};

const PAREDE = acabamento('reboco', '#ebe9e2', { sujeira: 0.35 });
const PE = 3.45;

/** Nível do térreo: acima do ponto mais alto do chão em volta da entrada. */
const terreo = (chao: Chao): number => Math.max(...[-4, 0, 4].flatMap((x) => [0, 2, 3.8].map((z) => chao(...mapa(L / 2 + x, z))))) + 0.2;

function erguer(o: Obrado): void {
  const { m, x, chao } = o;
  const y = terreo(chao);
  const base = Math.min(...CONTORNO.map(([a, b]) => chao(a, b))) - 0.8;
  const topo = y + PE * 3;
  const c = arrumar(CONTORNO);
  m.com({ solo: y - 0.2, semente: 0.52 }, () => {
    m.marcar('prefeitura');
    c.forEach((a, i) => m.entre(a, c[(i + 1) % c.length]!, (l) => {
      m.placa(0, l, base, topo + 1.1, 0, PAREDE, { topo: topo + 1.1 });
      if (l < 5) return;
      for (let k = 0; k < 3; k++) {
        const [y0, y1] = [y + PE * k + 0.95, y + PE * k + 2.75];
        const [e, d] = [0.45, l - 0.45];
        const chaoAqui = Math.max(chao(...m.noMapa(1, 0.4)), chao(...m.noMapa(l - 1, 0.4)));
        if (y1 < chaoAqui + 0.4) continue;
        x.vitrine(m, e, d, y0, y1, 0.02, INTERIORES.indexOf('escritorio'), y + PE * k, [0.1, l - 0.1], 0.55);
        // a faixa: peitoril e verga salientes, montante a cada folha
        m.caixa(e - 0.2, d + 0.2, y0 - 0.16, y0, 0, 0.22, BRANCO, 'fcbed');
        m.caixa(e - 0.2, d + 0.2, y1, y1 + 0.2, 0, 0.3, BRANCO, 'fcbed');
        if (m.simples) continue;
        m.com({ classe: 'miudo' }, () => {
          const n = Math.round((d - e) / 1.35);
          for (let q = 0; q <= n; q++) { const p = e + ((d - e) * q) / n; m.caixa(p - 0.025, p + 0.025, y0, y1, 0.02, 0.07, ALUMINIO, 'fed'); }
          m.placa(e, d, y0 + 1.2, y0 + 1.25, 0.06, ALUMINIO);
        });
      }
    }));
    platibanda(m, c, topo, 1.1, PAREDE, CONCRETO);
    cobertura(m, c, topo + 0.1, CONCRETO, 0);
    m.entre(CONTORNO[0]!, CONTORNO[1]!, () => fachada(o, y, topo));
  });
  jardim(o);
}

function fachada(o: Obrado, y: number, topo: number): void {
  const { m, x } = o;
  escrever(o, 'PREFEITURA MUNICIPAL DE PATO BRANCO', L / 2 - 13, L / 2 + 13, topo + 0.12, topo + 0.92, 0.02, '#2a4d74', { relevo: 0.1 });
  // entrada: porta de vidro larga debaixo de uma laje com dois pilares
  const [e, d] = [L / 2 - 3, L / 2 + 3];
  x.vitrine(m, e, d, y, y + 2.75, 0.06, INTERIORES.indexOf('recepcao'), y, [e - 2, d + 2], 0.95);
  m.com({ classe: 'miudo' }, () => { for (let k = 0; k <= 4; k++) { const p = e + ((d - e) * k) / 4; m.caixa(p - 0.04, p + 0.04, y, y + 2.75, 0.05, 0.14, PRETO, 'fed'); } });
  m.caixa(e - 1, d + 1, y + 2.85, y + 3.2, 0, 3.6, BRANCO, 'fedc', { topo: y + 3.2 });
  m.com({ luz: 0.6 }, () => m.piso(e - 1, d + 1, y + 2.85, 0, 3.6, BRANCO, true));
  for (const p of [e - 0.5, d + 0.5]) {
    m.caixa(p - 0.18, p + 0.18, y - 1.5, y + 2.85, 3, 3.36, PAREDE, 'ftde');
    solido(o, p - 0.18, p + 0.18, y - 1.5, y + 2.85, 3, 3.36);
  }
  if (!m.simples) for (const p of [e + 0.8, d - 0.8]) x.letraEm(m, CHEIO, [[p - 0.4, y + 2.84, 1.4], [p + 0.4, y + 2.84, 1.4], [p + 0.4, y + 2.84, 1.8], [p - 0.4, y + 2.84, 1.8]], cor(LUZ), 1.3);
  // patamar e degraus
  const rua = o.chao(...mapa(L / 2, 6));
  const n = Math.max(1, Math.round((y - rua) / 0.17));
  m.caixa(e - 1, d + 1, y - 2, y - 0.01, 0, 3.8, GRANITO, 'fted');
  for (let i = 1; i <= n; i++) m.caixa(e - 1, d + 1, y - 2.4, y - ((y - rua) * i) / (n + 1), 3.8, 3.8 + i * 0.32, GRANITO, 'fted');
}

function jardim(o: Obrado): void {
  const { m, chao } = o;
  m.marcar('jardim');
  const calcada = acabamento('petitPave');
  const pol = (x0: number, x1: number, z0: number, z1: number): Ponto[] => [mapa(x0, z1), mapa(x1, z1), mapa(x1, z0), mapa(x0, z0)];
  forrar(o, pol(L / 2 - 4, L / 2 + 4, 4.5, JARDIM), calcada, 0.05, 4);
  forrar(o, pol(-1, L + 1, JARDIM - 1.2, JARDIM + 1.1), calcada, 0.05, 4);
  const canteiros = [[-0.6, L / 2 - 4.3], [L / 2 + 4.3, L + 0.6]] as const;
  canteiros.forEach(([a, b], k) => {
    canteiro(o, pol(a, b, 0.3, JARDIM - 1.4), 0.16);
    for (let i = 0; i < 6; i++) {
      const [x, z] = mapa(a + 1.6 + (i * (b - a - 3.2)) / 5, 1.6 + (i % 2) * 1.2);
      moita(o, x, chao(x, z) + 0.1, z, 0.6 + (i % 3) * 0.12, 130 + k * 10 + i, i % 3 === 1);
    }
    const [cx, cz] = mapa(k ? b - 2 : a + 3.4, 4.6);
    if (k) cipreste(o, cx, cz, 6.4, 0.95, 151);
    else { araucaria(o, cx, chao(cx, cz), cz, 13.5, 150); solido(o, cx - 0.35, cx + 0.35, chao(cx, cz), chao(cx, cz) + 7, cz - 0.35, cz + 0.35); }
    arvore(o, ...mapa(k ? a + 9.5 : b - 6.5, 4.6), COPUDA, 160 + k, 0.62);
  });
  // três mastros com pano dos dois lados
  const panos = ['#2f8a4a', '#2a5fa8', '#e8e6df'].map((c) => acabamento('liso', c, { aspereza: 0.95 }));
  m.em({ x: mapa(0, 0)[0], z: mapa(0, 0)[1], dx: D.dx, dz: D.dz }, () => panos.forEach((a, i) => {
    const px = L / 2 + 6.5 + i * 1.8;
    const pz = 6;
    const b = chao(...mapa(px, pz));
    const alto = b + (i ? 7.6 : 8.2);
    m.tubo([px, b - 0.2, pz], [px, alto, pz], 0.05, BRANCO, 6, 0.03);
    solido(o, px - 0.06, px + 0.06, b, alto, pz - 0.06, pz + 0.06);
    for (const s of [1, -1]) for (let k = 0; k < 3; k++) {
      const no = (q: number, h: number): P3 => [px + 0.06 + q * 0.48, alto - 1.05 + h - q * 0.06, pz + Math.sin(q * 1.8 + i) * 0.14];
      const f: P3[] = [no(k, 0), no(k + 1, 0), no(k + 1, 1), no(k, 1)];
      m.face(s > 0 ? f : f.reverse(), a);
    }
  }));
  if (m.simples) return;
  // bancos virados para a rua, lixeira, corrimão da escada e o vaivém de quem espera atendimento
  const giro = Math.atan2(D.dz, D.dx);
  const [e, d] = [L / 2 - 4, L / 2 + 4];
  for (const x of [e - 5.5, e - 9.5, d + 13.5]) { const [bx, bz] = mapa(x, JARDIM - 1.95); banco(o, bx, bz, giro, false, chao(bx, bz) + 0.12); }
  lixeira(o, ...mapa(e - 2.6, JARDIM - 1.6), giro);
  const y = terreo(chao);
  const rua = chao(...mapa(L / 2, 6));
  const fim = 3.8 + Math.max(1, Math.round((y - rua) / 0.17)) * 0.32;
  for (const x of [e + 0.12, L / 2, d - 0.12]) { const [a, b] = [mapa(x, 3.8), mapa(x, fim)]; corrimao(o, [[a[0], y, a[1]], [b[0], rua, b[1]]], ALUMINIO); }
  m.em({ x: mapa(0, 0)[0], z: mapa(0, 0)[1], dx: D.dx, dz: D.dz }, () => {
    for (const [x, z, g] of [[L / 2 - 2.6, 1.6, 0.4], [L / 2 + 2.4, 2.4, -2.2], [L / 2 + 3.2, 1.7, 1.2]] as const) lugarDeGente(o, 'ficar', x, y, z, g);
    for (const [x, z, g] of [[e - 1.4, 7.2, 2.4], [d + 1.8, 8.7, 0.3]] as const) lugarDeGente(o, 'ficar', x, chao(...mapa(x, z)) + 0.05, z, g);
  });
}
