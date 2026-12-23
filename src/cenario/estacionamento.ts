import { CylinderGeometry, Euler, PlaneGeometry } from 'three';
import { ANDAR, DEPOSITO, ESCADA, LOTE, PORTOES, POSTES_ALTOS, RAMPA, SALAO } from '../lugares/restaurante/medidas';
import { degrau } from '../lugares/restaurante/pedaco';
import { acabamento } from './camadas';
import { TETO, TOPO } from './garagem/claridade';
import { Decalques } from './garagem/decalques';
import { criarInstalacoes } from './garagem/instalacoes';
import { criarParedes } from './garagem/paredes';
import { gastarPiso, pintarPiso, sombrearPiso } from './garagem/pintura';
import { criarPiso } from './garagem/piso';
import { type NomeLetreiro, letreiro, proporcaoDe } from './letreiros';
import { type Materiais, sombrio } from './materiais';
import type { Montador } from './montador';

const ENFEITE = { solido: false } as const;
const e = LOTE.parede;

/** Placa plana numa parede. `rumo` é para onde ela olha. */
export function placa(b: Montador, nome: NomeLetreiro, x: number, y: number, z: number, largura: number, rumo: number): void {
  b.por(letreiro(nome), new PlaneGeometry(largura, largura / proporcaoDe(nome)), x, y, z, { solido: false, sombra: false }, new Euler(0, rumo, 0));
}

/**
 * O estacionamento de dois andares, inteiro: piso, paredes, forro, placas e pintura. Só depende do lote,
 * então serve em qualquer rua em que ele for assentado.
 */
export function criarEstacionamento(b: Montador, m: Materiais): void {
  const d = new Decalques();
  criarPiso(b, m);
  muros(b, m);
  lajes(b);
  rampa(b, m);
  escada(b, m);
  postes(b, m);
  // o que é colado sai na ordem em que o tempo pôs: desgaste, tinta por cima e a sombra em cima de tudo
  gastarPiso(d);
  pintarPiso(d);
  sombrearPiso(d);
  criarParedes(b, d);
  criarInstalacoes(b, m, d);
  d.montar(b);
}

/** O corpo das paredes. A pintura de dentro é uma pele à parte, em garagem/paredes.ts. */
function muros(b: Montador, m: Materiais): void {
  const dentro = sombrio(m.parede('#d9d2c0'));
  const fora = m.parede('#c9b48f');
  const capa = m.cimento;
  const muro = (x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, mat = fora) => {
    b.caixa(mat, x0, x1, y0, y1, z0, z1);
    b.caixa(capa, x0 - 0.02, x1 + 0.02, y1, y1 + 0.05, z0 - 0.02, z1 + 0.02, 3, ENFEITE);
  };
  for (const [x0, x1] of [[LOTE.x0, LOTE.x0 + e], [LOTE.x1 - e, LOTE.x1]] as const) {
    muro(x0, x1, 0, ANDAR.z0, -0.3, 2.6);
    b.caixa(dentro, x0, x1, -0.3, TETO, ANDAR.z0, LOTE.z1);
    muro(x0, x1, ANDAR.z0, LOTE.z1, TETO, TOPO);
  }
  b.caixa(dentro, LOTE.x0, LOTE.x1, -0.3, TETO, LOTE.z1 - e, LOTE.z1);
  muro(LOTE.x0, LOTE.x1, LOTE.z1 - e, LOTE.z1, TETO, TOPO);
  const { entrada, saida } = PORTOES;
  const frente = m.parede('#c26a43');
  for (const [x0, x1] of [[LOTE.x0, saida.x0], [saida.x1, SALAO.x0], [SALAO.x1, entrada.x0], [entrada.x1, LOTE.x1]] as const) muro(x0, x1, 0, 0.2, -0.5, 2.6, frente);
  // portões de correr abertos, encostados por dentro do muro
  for (const [x0, x1] of [[entrada.x1 + 0.1, LOTE.x1 - e], [saida.x1 + 0.1, SALAO.x0]] as const) {
    for (let x = x0; x < x1 - 0.05; x += 0.14) b.caixa(m.metalEscuro, x, x + 0.03, 0.05, 2.1, 0.21, 0.24, 1);
    for (const y of [0.1, 1.1, 2.05]) b.caixa(m.metalEscuro, x0, x1, y, y + 0.05, 0.21, 0.245, 1);
  }
  placa(b, 'entrada', (entrada.x1 + LOTE.x1) / 2, 1.75, -0.012, 2.2, Math.PI);
  placa(b, 'livres', (entrada.x1 + LOTE.x1) / 2, 0.94, -0.012, 2.2, Math.PI);
  placa(b, 'saida', (LOTE.x0 + saida.x0) / 2 + 0.05, 1.75, -0.012, 1.9, Math.PI);
  // mureta da frente do andar de cima, com o vão da escada
  for (const [x0, x1] of [[LOTE.x0 + e, ESCADA.x0 - 0.1], [ESCADA.x1, LOTE.x1 - e]] as const) muro(x0, x1, ANDAR.z0, ANDAR.z0 + 0.15, TETO, TOPO, m.parede('#e2ddcc'));
  // depósito, com a porta que ninguém abre
  const x1 = DEPOSITO.x1;
  b.caixa(dentro, LOTE.x0 + e, x1, -0.1, TETO, DEPOSITO.z, DEPOSITO.z + 0.15);
  b.caixa(dentro, x1 - 0.15, x1, -0.1, TETO, DEPOSITO.z + 0.15, RAMPA.z0 - 0.2);
  b.caixa(sombrio(m.liso('#4a5a52', 0.6)), -12.9, -12, 0, 2.05, DEPOSITO.z - 0.03, DEPOSITO.z, 1, ENFEITE);
  placa(b, 'aviso', -15.7, 1.72, DEPOSITO.z - 0.018, 1.3, Math.PI);
}

function lajes(b: Montador): void {
  const forro = sombrio(acabamento('concreto', '#b4b5b4'));
  for (const [x0, x1, z0, z1] of [[LOTE.x0 + e, LOTE.x1 - e, ANDAR.z0, RAMPA.z0 - 0.2], [RAMPA.boca, LOTE.x1 - e, RAMPA.z0 - 0.2, LOTE.z1 - e], [LOTE.x0 + e, RAMPA.x1, RAMPA.z0 - 0.2, LOTE.z1 - e]] as const) {
    // um dedo para dentro da mureta da frente: rente a ela, as duas brigam para aparecer
    b.caixa(forro, x0, x1, TETO, ANDAR.y - 0.03, z0 === ANDAR.z0 ? z0 + 0.02 : z0, z1);
  }
  // vigas no sentido da largura: dão a altura de garagem baixa
  for (const z of [13.2, 18.4, 23]) b.caixa(forro, LOTE.x0 + e, LOTE.x1 - e, TETO - 0.12, TETO, z - 0.1, z + 0.1, 3, ENFEITE);
}

function rampa(b: Montador, m: Materiais): void {
  const parede = m.parede('#d9d2c0');
  b.caixa(parede, RAMPA.x1, RAMPA.boca, -0.1, TOPO, RAMPA.z0 - 0.2, RAMPA.z0);
  // o palmo entre o depósito e o pé da rampa
  b.caixa(parede, DEPOSITO.x1, RAMPA.x1, -0.1, TETO, RAMPA.z0 - 0.2, RAMPA.z0);
  b.caixa(m.cimento, RAMPA.x1 - 0.02, RAMPA.boca + 0.02, TOPO, TOPO + 0.05, RAMPA.z0 - 0.22, RAMPA.z0 + 0.02, 3, ENFEITE);
  b.caixa(m.parede('#e2ddcc'), RAMPA.boca, RAMPA.boca + 0.15, TETO, TOPO, RAMPA.z0 - 0.2, LOTE.z1 - e);
}

function escada(b: Montador, m: Materiais): void {
  const { x0, x1, degraus } = ESCADA;
  for (let i = 0; i < degraus; i++) {
    const d = degrau(i);
    b.caixa(m.cimento, x0, x1, -0.1, d.y, d.z0, d.z1);
    b.caixa(m.liso('#d8a31c', 0.7), x0, x1, d.y, d.y + 0.004, d.z0, d.z0 + 0.04, 1, ENFEITE);
    if (i % 2 === 0) b.caixa(m.metalEscuro, x0 - 0.05, x0 - 0.02, 0, d.y + 0.92, d.z0 + 0.08, d.z0 + 0.11, 1);
  }
  const [a, c] = [degrau(0), degrau(degraus - 1)];
  const [dy, dz] = [c.y - a.y, c.z0 - a.z0];
  const g = new CylinderGeometry(0.025, 0.025, Math.hypot(dy, dz), 8);
  b.por(m.metalEscuro, g, x0 - 0.035, (a.y + c.y) / 2 + 0.92, (a.z0 + c.z0) / 2 + 0.09, ENFEITE, new Euler(Math.atan2(dz, dy), 0, 0));
}

/** Postes de luz do andar de cima. */
function postes(b: Montador, m: Materiais): void {
  for (const [x, z, vira] of POSTES_ALTOS) b.peca('poste', x, z, () => {
    const y = ANDAR.y;
    b.por(m.metalEscuro, new CylinderGeometry(0.05, 0.07, 4.6, 10), x, y + 2.3, z);
    b.caixa(m.metalEscuro, x - 0.03, x + 0.03, y + 4.5, y + 4.56, Math.min(z, z + vira * 1.1), Math.max(z, z + vira * 1.1), 1, ENFEITE);
    b.caixa(m.metalClaro, x - 0.14, x + 0.14, y + 4.4, y + 4.5, z + vira * 0.9 - 0.25, z + vira * 0.9 + 0.25, 1, ENFEITE);
  });
}
