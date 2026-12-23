import { type Quat, cruz, deEixos, unitario } from '../fisica/matematica';
import { pontoDaRua } from '../transito/ponto-da-rua';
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
  /** De 0 a 1: para quem quiser sortear outra coisa com a mesma semente. */
  modelo: number;
  /** Id da ficha do carro, já sorteado com o peso de cada modelo na rua e sem repetir o vizinho. */
  ficha: string;
  cor: string;
}

/** Dois carros parados com os meios mais perto que isto, em metros, são de ruas que se encontram numa esquina torta: um deles não cabe. */
export const COLADOS = 4.4;
/** Comprimento de cada vaga ao longo da guia e largura que o carro parado toma da pista. */
export const VAGA = { comprimento: 5.8, largura: 2.1 } as const;
/**
 * O que se vê parado numa cidade do interior: muito popular e hatch, picape, SUV e sedã na medida, e carro antigo em
 * no máximo 15%. `peso` é a parte de cada modelo; a largura (m) serve para encostar o carro na guia.
 */
export const FROTA_DA_RUA: readonly { id: string; peso: number; largura: number }[] = [
  { id: 'quadradinho', peso: 20, largura: 1.55 }, { id: 'picolo', peso: 18, largura: 1.68 }, { id: 'lumiar4', peso: 10, largura: 1.77 },
  { id: 'hatch91', peso: 12, largura: 1.6 }, { id: 'vertice', peso: 10, largura: 1.82 }, { id: 'carreto', peso: 9, largura: 1.73 },
  { id: 'tufao', peso: 7, largura: 1.93 }, { id: 'cerrado', peso: 6, largura: 1.89 }, { id: 'norte', peso: 5, largura: 1.82 },
  { id: 'major', peso: 2, largura: 1.86 }, { id: 'sterna', peso: 1, largura: 1.81 },
];
const PESO_TOTAL = FROTA_DA_RUA.reduce((s, m) => s + m.peso, 0);
/** Um modelo da rua, com `acaso` de 0 a 1: os comuns saem mais. */
export const modeloPor = (acaso: number) => {
  let resto = acaso * PESO_TOTAL;
  return FROTA_DA_RUA.find((m) => (resto -= m.peso) < 0) ?? FROTA_DA_RUA[0]!;
};
/** Cores de carro como se vê na rua: branco, prata, preto e cinza são quatro em cada cinco. */
export const CORES = [
  '#e9e8e4', '#e9e8e4', '#e9e8e4', '#e9e8e4', '#e9e8e4', '#e9e8e4', '#b9bcc0', '#b9bcc0', '#b9bcc0', '#b9bcc0', '#1b1c1e', '#1b1c1e', '#1b1c1e',
  '#5b5f66', '#5b5f66', '#5b5f66', '#8c1f1c', '#8c1f1c', '#23466b', '#7a2a2a', '#c9b48f', '#2e5d57',
];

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
  // conforme a quadra; onde só se para de um lado, ele fica mais cheio
  return (0.25 + sorte(via.trecho, 0, 0) * 0.15) * (ladosCheios(via).length > 1 ? 1 : 1.5);
}

/** De que lados cabe fila de carro parado sem fechar a rua: 1 é a esquerda de quem segue as estações. */
export function ladosComVaga(via: PecaVia): (1 | -1)[] {
  // rodovia e via lateral de rodovia: sem vaga, com ou sem guia
  if (via.semVaga || via.tipo === 'rodovia') return [];
  const largura = via.g * 2;
  const passagem = (via.maoUnica ? via.faixas : Math.max(1, via.faixas - 1)) * 2.7;
  const lados: (1 | -1)[] = [];
  if (via.calcada[1] > 0 && largura - VAGA.largura >= passagem) lados.push(-1);
  if (via.calcada[0] > 0 && largura - VAGA.largura * 2 >= passagem) lados.push(1);
  return lados;
}

/** Com menos pista livre que isto, em metros, dois carros não se cruzam. */
export const DOIS_CRUZAM = 4.6;

/** De que lados há mesmo carro parado. Na mão dupla estreita só de um, para os que vêm e os que vão passarem um pelo outro. */
export function ladosCheios(via: PecaVia): (1 | -1)[] {
  const lados = ladosComVaga(via);
  while (!via.maoUnica && lados.length && via.g * 2 - VAGA.largura * lados.length < DOIS_CRUZAM - 1e-6) lados.pop();
  return lados;
}

/** Um lugar de parar junto à guia, com carro ou sem. */
export interface Vaga {
  /** O mesmo do carro que o mapa deixa nela. */
  id: number;
  via: PecaVia;
  /** Metro do trecho em que fica o meio dela. */
  s: number;
  lado: 1 | -1;
  /** 1: o carro olha para onde as estações andam. */
  sentido: 1 | -1;
  parado: Parado | null;
}

/** Um carro assentado no asfalto junto à guia: `u` é o lado, a partir do meio da rua, e `torto` quanto ele ficou de través. */
function pousar(p: Pista, s: number, u: number, lado: 1 | -1, sentido: 1 | -1, torto: number): Pick<Parado, 'x' | 'y' | 'z' | 'rot'> {
  const [a, b] = [p.em(s - 1.3 * sentido, u - torto * 1.3 * lado), p.em(s + 1.3 * sentido, u + torto * 1.3 * lado)];
  const frente = unitario([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
  const q = p.quadro(s);
  const paraEsquerda = unitario([q.nx * sentido, ((p.alto(s, u + 0.8) - p.alto(s, u - 0.8)) / 1.6) * sentido, q.nz * sentido]);
  const cima = unitario(cruz(frente, paraEsquerda));
  const [x, y, z] = p.em(s, u);
  return { x, y, z, rot: deEixos(cruz(cima, frente), cima, frente) };
}

/** Onde fica um carro desta largura bem estacionado nesta vaga. */
export const naVaga = (v: Vaga, largura: number, p = new Pista(v.via)): Pick<Parado, 'x' | 'y' | 'z' | 'rot'> =>
  pousar(p, v.s, v.lado * (v.via.g - largura / 2 - 0.22), v.lado, v.sentido, 0);

/** As vagas desta peça de rua, cheias e vazias: longe de esquina, de faixa de pedestre, de entrada de garagem, de lombada e do ponto de ônibus. */
export function vagasDaRua(via: PecaVia): Vaga[] {
  const cheio = ocupacao(via);
  if (cheio === 0) return [];
  const p = new Pista(via);
  const saida: Vaga[] = [];
  const ponto = pontoDaRua(via);
  const longeDaPonta = (ponta: PecaVia['pontas'][number]) => (!ponta.cruzamento ? 0 : ponta.faixaPedestre ? 9 : 5) + VAGA.comprimento / 2;
  const [ini, fim] = [p.s0 + longeDaPonta(via.pontas[0]), p.s1 - longeDaPonta(via.pontas[1])];
  for (const lado of ladosCheios(via)) {
    // os últimos da fila deste lado: o próximo não repete nenhum dos três
    const fila: string[] = [];
    for (let k = Math.ceil(p.s0 / VAGA.comprimento); (k + 0.5) * VAGA.comprimento < p.s1; k++) {
      const meio = (k + 0.5) * VAGA.comprimento;
      // a vaga é da peça em que cai o meio dela
      if (meio < p.s0 || meio < ini || meio > fim) continue;
      if (via.livres.some((l) => l.lado === lado && meio > l.s0 - 2.4 && meio < l.s1 + 2.4)) continue;
      if (via.rebaixos.some((r) => r.lado === lado && Math.abs(r.s - meio) < r.largura / 2 + 0.6 + 2.3)) continue;
      if (ponto && lado < 0 && meio > ponto.de - 2.4 && meio < ponto.ate + 2.4) continue;
      if (via.defeitos.some((d) => (d.tipo === 'lombada' || d.tipo === 'valeta') && Math.abs(d.s - meio) < 4.5)) continue;
      const id = ((via.trecho * 4096 + (k & 2047)) * 2 + (lado > 0 ? 1 : 0)) >>> 0;
      // mão dupla: do lado esquerdo o carro olha para trás
      const vaga: Vaga = { id, via, s: meio, lado, sentido: via.maoUnica || lado < 0 ? 1 : -1, parado: null };
      saida.push(vaga);
      if (sorte(via.trecho, k, lado) > cheio) continue;
      const acaso = (n: number) => sorte(via.trecho * 31 + n, k, lado);
      const s = meio + (acaso(1) - 0.5) * 0.5;
      // nunca o mesmo modelo entre quatro vizinhos: se saiu um dos três últimos, sorteia de novo
      let carro = modeloPor(acaso(4));
      for (let vez = 6; fila.includes(carro.id) && vez < 16; vez++) carro = modeloPor(acaso(vez));
      fila.push(carro.id);
      if (fila.length > 3) fila.shift();
      // de 15 a 45 cm da guia, um grau e meio de torto para cada lado
      const u = lado * (via.g - carro.largura / 2 - 0.15 - acaso(2) * 0.3);
      vaga.parado = { id, ...pousar(p, s, u, lado, vaga.sentido, (acaso(3) - 0.5) * 0.05), modelo: acaso(4), ficha: carro.id, cor: CORES[Math.floor(acaso(5) * CORES.length)]! };
    }
  }
  return saida;
}

/** Os carros que o mapa deixa parados nesta peça de rua. */
export const carrosParados = (via: PecaVia): Parado[] => vagasDaRua(via).flatMap((v) => v.parado ?? []);
