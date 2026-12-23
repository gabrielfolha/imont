import { type Quat, cruz, deEixos, unitario } from '../fisica/matematica';
import type { PecaVia } from './formato';
import { Pista } from './vias';

/*
 * Carros estacionados junto à guia, sorteados com semente fixa por lugar: a mesma vaga tem sempre o mesmo carro.
 * A lista é só dado (posição, giro, que modelo e que cor). Quem desenha e quem dá física recebe isto e escolhe a
 * ficha com `modelo` (um número de 0 a 1): é o formato combinado para a frota da rua.
 */
export interface Parado {
  /** Número que não muda para a mesma vaga: semente da placa e do dono, e chave do que o jogador empurrou. */
  id: number;
  /** Ponto do chão embaixo do meio do carro. */
  x: number;
  y: number;
  z: number;
  /** Assentado na rampa e no caimento da rua. */
  rot: Quat;
  /** De 0 a 1: escolhe o modelo entre os que houver. */
  modelo: number;
  cor: string;
}

/** Comprimento de cada vaga ao longo da guia e largura que o carro parado toma da pista. */
export const VAGA = { comprimento: 5.4, largura: 2.1 } as const;
/** Cores de carro como se vê na rua: muito branco, prata e preto, algum vermelho e azul. */
const CORES = ['#e9e8e4', '#e9e8e4', '#e9e8e4', '#b9bcc0', '#b9bcc0', '#8d9196', '#1b1c1e', '#1b1c1e', '#5b5f66', '#8c1f1c', '#23466b', '#7a2a2a', '#c9b48f', '#2e5d57'];

const sorte = (a: number, b: number, c: number): number => {
  let n = Math.imul(a + 1, 374761393) ^ Math.imul(b + 7, 668265263) ^ Math.imul(c + 3, 2246822519);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
};

/** Quanto das vagas fica ocupado: o centro vive cheio, o bairro tem folga. */
export function ocupacao(via: PecaVia): number {
  const e = via.estacoes[0]!;
  if (via.tipo === 'servico' || via.tipo === 'rodovia' || via.piso === 'terra') return 0;
  if (Math.hypot(e.x, e.z) < 550) return 0.78;
  if (via.tipo !== 'rua') return 0.5;
  // de 25 a 40%, conforme a quadra
  return 0.25 + sorte(via.trecho, 0, 0) * 0.15;
}

/** De que lados cabe fila de carro parado sem fechar a rua: 1 é a esquerda de quem segue as estações. */
export function ladosComVaga(via: PecaVia): (1 | -1)[] {
  const largura = via.g * 2;
  const passagem = (via.maoUnica ? via.faixas : Math.max(1, via.faixas - 1)) * 2.7;
  const lados: (1 | -1)[] = [];
  if (via.calcada[1] > 0 && largura - VAGA.largura >= passagem) lados.push(-1);
  if (via.calcada[0] > 0 && largura - VAGA.largura * 2 >= passagem) lados.push(1);
  return lados;
}

/** Os carros parados desta peça de rua: longe de esquina, de faixa de pedestre, de entrada de garagem e de lombada. */
export function carrosParados(via: PecaVia): Parado[] {
  const cheio = ocupacao(via);
  if (cheio === 0) return [];
  const p = new Pista(via);
  const saida: Parado[] = [];
  const longeDaPonta = (ponta: PecaVia['pontas'][number]) => (!ponta.cruzamento ? 0 : ponta.faixaPedestre ? 9 : 5) + VAGA.comprimento / 2;
  const [ini, fim] = [p.s0 + longeDaPonta(via.pontas[0]), p.s1 - longeDaPonta(via.pontas[1])];
  for (const lado of ladosComVaga(via)) {
    for (let k = Math.ceil(p.s0 / VAGA.comprimento); (k + 0.5) * VAGA.comprimento < p.s1; k++) {
      const meio = (k + 0.5) * VAGA.comprimento;
      // a vaga é da peça em que cai o meio dela
      if (meio < p.s0 || meio < ini || meio > fim) continue;
      if (sorte(via.trecho, k, lado) > cheio) continue;
      if (via.livres.some((l) => l.lado === lado && meio > l.s0 - 2.4 && meio < l.s1 + 2.4)) continue;
      if (via.rebaixos.some((r) => r.lado === lado && Math.abs(r.s - meio) < r.largura / 2 + 0.6 + 2.3)) continue;
      if (via.defeitos.some((d) => (d.tipo === 'lombada' || d.tipo === 'valeta') && Math.abs(d.s - meio) < 4.5)) continue;
      const acaso = (n: number) => sorte(via.trecho * 31 + n, k, lado);
      const s = meio + (acaso(1) - 0.5) * 0.5;
      // de 15 a 45 cm da guia, contando meia largura de um carro comum
      const u = lado * (via.g - 0.88 - 0.15 - acaso(2) * 0.3);
      // mão dupla: do lado esquerdo o carro olha para trás; um grau e meio de torto para cada lado
      const sentido = via.maoUnica || lado < 0 ? 1 : -1;
      const torto = (acaso(3) - 0.5) * 0.05;
      const [a, b] = [p.em(s - 1.3 * sentido, u - torto * 1.3 * lado), p.em(s + 1.3 * sentido, u + torto * 1.3 * lado)];
      const frente = unitario([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
      const q = p.quadro(s);
      const paraEsquerda = unitario([q.nx * sentido, ((p.alto(s, u + 0.8) - p.alto(s, u - 0.8)) / 1.6) * sentido, q.nz * sentido]);
      const cima = unitario(cruz(frente, paraEsquerda));
      const [x, y, z] = p.em(s, u);
      saida.push({ id: ((via.trecho * 4096 + (k & 2047)) * 2 + (lado > 0 ? 1 : 0)) >>> 0, x, y, z, rot: deEixos(cruz(cima, frente), cima, frente), modelo: acaso(4), cor: CORES[Math.floor(acaso(5) * CORES.length)]! });
    }
  }
  return saida;
}
