import { type Quat, type V3, cruz, deEixos, unitario } from '../fisica/matematica';
import { sorteio } from '../mapa/sorteio';
import { pontoDaRua } from '../transito/ponto-da-rua';
import type { PecaVia } from './formato';
import { noQuadro } from './perfil';
import { Pista } from './vias';

/*
 * Carros estacionados junto à guia, sorteados com semente fixa por lugar: a mesma vaga tem sempre o mesmo carro, do
 * mesmo jeito. Ninguém para igual: uns rentes, outros a dois palmos da guia, tortos, colados ou com um vão entre eles,
 * de vez em quando com duas rodas na calçada. E a rua não é igual à outra: o centro vive cheio, com buracos; no bairro
 * há quarteirão com um ou dois e quarteirão sem nenhum. O que muda com o prédio da frente e com a hora está em
 * hora-da-guia.ts. A lista é só dado (posição, giro, modelo e cor): serve a quem desenha e a quem dá física.
 */

/**
 * guia: na rua, junto à guia · meio: duas rodas na calçada · calcada: inteiro em cima dela · portao: na frente do
 * portão de casa · garagem: guardado dentro do lote.
 */
export type JeitoDeParar = 'guia' | 'meio' | 'calcada' | 'portao' | 'garagem';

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
  /** De 0 a 1: os de número baixo estão ali quase sempre; os de número alto, só quando o lugar enche. */
  vez: number;
  jeito: JeitoDeParar;
  /** Virado para o lado errado da rua. */
  contramao?: true;
  /** Como ficaram as rodas da frente, de -1 (direita) a 1 (esquerda). */
  volante: number;
  /** As horas do dia em que ele está ali, um bit para cada uma. */
  horas: number;
}

/** O dia inteiro. */
export const TODAS_AS_HORAS = 0xffffff;
/** Das seis da tarde às sete da manhã. */
export const HORAS_DE_DORMIR = 0xfc007f;
export const estaNaHora = (p: Pick<Parado, 'horas'>, hora: number): boolean => ((p.horas >>> hora) & 1) === 1;

/** Só o carro bem comportado sai dirigindo: quem está na calçada, no portão ou virado ao contrário fica. */
export const saiDirigindo = (p: Parado): boolean => p.jeito === 'guia' && !p.contramao;

/** Dois carros parados com os meios mais perto que isto, em metros, são de ruas que se encontram numa esquina torta: um deles não cabe. */
export const COLADOS = 4.4;
/** Em que trecho de rua ele está; quem está guardado num lote não é de rua nenhuma. */
export const ruaDe = ({ id }: Pick<Parado, 'id'>): number => (id >= 0x80000000 ? id : id >>> 13);
/** Comprimento de cada vaga ao longo da guia e largura que o carro parado toma da pista. */
export const VAGA = { comprimento: 5.8, largura: 2.1 } as const;
/** Até onde vai, a partir da guia, o mais torto e afastado deles, onde a rua tem largura para isso. */
const EXTREMO = 2.3;
/** Metros livres em cada ponta da vaga: dois vizinhos nunca ficam a menos do dobro disto. */
const SOBRA = 0.2;

interface Modelo {
  id: string;
  peso: number;
  largura: number;
  comprimento: number;
  eixos: number;
  bitola: number;
  /** Do eixo da frente ao para-choque. */
  balanco: number;
}
const modelo = (id: string, peso: number, largura: number, comprimento: number, eixos: number, bitola: number, balanco: number): Modelo => ({ id, peso, largura, comprimento, eixos, bitola, balanco });
/**
 * O que se vê parado numa cidade do interior: muito popular e hatch, picape, SUV e sedã na medida, e carro antigo em
 * no máximo 15%. `peso` é a parte de cada modelo; as medidas (m) são as da ficha e servem para encostar o carro na guia.
 */
export const FROTA_DA_RUA: readonly Modelo[] = [
  modelo('quadradinho', 20, 1.55, 3.64, 2.36, 1.35, 0.72), modelo('picolo', 18, 1.68, 4, 2.54, 1.44, 0.83), modelo('lumiar4', 10, 1.77, 4.26, 2.61, 1.51, 0.94),
  modelo('hatch91', 12, 1.6, 3.81, 2.36, 1.36, 0.78), modelo('vertice', 10, 1.82, 4.53, 2.65, 1.54, 0.89), modelo('carreto', 9, 1.73, 4.49, 2.75, 1.46, 0.79),
  modelo('tufao', 7, 1.93, 5.36, 3.13, 1.57, 0.93), modelo('cerrado', 6, 1.89, 4.39, 2.67, 1.6, 0.86), modelo('norte', 5, 1.82, 4.4, 2.64, 1.55, 0.92),
  modelo('major', 2, 1.86, 4.77, 2.79, 1.58, 0.93), modelo('sterna', 1, 1.81, 4.69, 2.84, 1.55, 0.79),
];
const PESO_TOTAL = FROTA_DA_RUA.reduce((s, m) => s + m.peso, 0);
/** Um modelo da rua, com `acaso` de 0 a 1: os comuns saem mais. */
export const modeloPor = (acaso: number, frota: readonly Modelo[] = FROTA_DA_RUA): Modelo => {
  let resto = acaso * (frota === FROTA_DA_RUA ? PESO_TOTAL : frota.reduce((s, m) => s + m.peso, 0));
  return frota.find((m) => (resto -= m.peso) < 0) ?? frota[0]!;
};
const da = (...ids: string[]): Modelo[] => FROTA_DA_RUA.filter((m) => ids.includes(m.id));
/** Seis turmas de peso parecido. Cada seis vagas usam as seis, uma vez cada: o mesmo modelo nunca se repete por perto. */
const TURMAS: readonly Modelo[][] = [da('quadradinho'), da('picolo'), da('hatch91', 'major', 'sterna'), da('lumiar4', 'norte'), da('vertice', 'cerrado'), da('carreto', 'tufao')];
/** O que para na frente de um galpão: caminhonete e carreto. */
const DE_TRABALHO: readonly Modelo[][] = [da('carreto', 'norte'), da('tufao', 'cerrado')];
/** Cores de carro como se vê na rua: branco, prata, preto e cinza são quatro em cada cinco. */
export const CORES = [
  '#e9e8e4', '#e9e8e4', '#e9e8e4', '#e9e8e4', '#e9e8e4', '#e9e8e4', '#b9bcc0', '#b9bcc0', '#b9bcc0', '#b9bcc0', '#1b1c1e', '#1b1c1e', '#1b1c1e',
  '#5b5f66', '#5b5f66', '#5b5f66', '#8c1f1c', '#8c1f1c', '#23466b', '#7a2a2a', '#c9b48f', '#2e5d57',
];
/** O pó da terra vermelha, que assenta em quem dorme na rua. */
const PO = [0x9b, 0x78, 0x5f] as const;
/** A cor debaixo de tanto pó, de 0 (lavado) a 1 (só pó). */
export const empoeirar = (cor: string, quanto: number): string =>
  `#${PO.map((p, i) => { const c = parseInt(cor.slice(1 + i * 2, 3 + i * 2), 16); return Math.round(c + (p - c) * quanto).toString(16).padStart(2, '0'); }).join('')}`;

const sorte = (a: number, b: number, c: number): number => {
  let n = Math.imul(a + 1, 374761393) ^ Math.imul(b + 7, 668265263) ^ Math.imul(c + 3, 2246822519);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
};

export const noCentro = (via: PecaVia): boolean => Math.hypot(via.estacoes[0]!.x, via.estacoes[0]!.z) < 550;

/** Há rua em que ninguém nunca para: a de serviço, a rodovia e a de terra. */
export const paraNaRua = (via: PecaVia): boolean => via.tipo !== 'servico' && via.tipo !== 'rodovia' && via.piso !== 'terra';

/** Parte dos quarteirões de bairro em que não para ninguém. */
const VAZIOS = 0.36;

/** Quanto das vagas fica ocupado na hora mais cheia, conforme a quadra: o centro vive cheio, com buracos; no bairro são um a quatro por quarteirão, ou nenhum. */
export function ocupacao(via: PecaVia): number {
  if (!paraNaRua(via)) return 0;
  const [quadra, quanto] = [sorte(via.trecho, 0, 0), sorte(via.trecho, 1, 0)];
  if (noCentro(via)) return 0.72 + quanto * 0.18;
  if (via.tipo !== 'rua') return quadra < 0.15 ? 0 : 0.12 + quanto * 0.4;
  return quadra < VAZIOS ? 0 : 0.07 + quanto * 0.21;
}

/** De que lados cabe fila de carro parado sem fechar a rua: 1 é a esquerda de quem segue as estações. */
export function ladosComVaga(via: PecaVia): (1 | -1)[] {
  // rodovia e via lateral de rodovia: sem vaga, com ou sem guia
  if (via.semVaga || via.tipo === 'rodovia') return [];
  const largura = via.g * 2;
  // avenida de mão dupla com quatro faixas ou mais é de passagem: as faixas todas ficam livres, ninguém para nelas
  const passagem = !via.maoUnica && via.faixas >= 4 ? via.faixas * 2.9 : (via.maoUnica ? via.faixas : Math.max(1, via.faixas - 1)) * 2.7;
  const lados: (1 | -1)[] = [];
  if (via.calcada[1] > 0 && largura - VAGA.largura >= passagem) lados.push(-1);
  // com carro parado dos dois lados têm de sobrar pelo menos 3 m no meio
  if (via.calcada[0] > 0 && largura - VAGA.largura * 2 >= Math.max(passagem, 3)) lados.push(1);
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

/** Até onde um carro parado pode ir, a partir da guia, sem estreitar demais a rua. */
export function ateOndeVai(via: PecaVia): number {
  const passagem = via.maoUnica ? via.faixas * 2.7 : Math.max(DOIS_CRUZAM, (via.faixas - 1) * 2.7);
  return Math.max(VAGA.largura, Math.min(EXTREMO, (via.g * 2 - passagem) / Math.max(1, ladosCheios(via).length)));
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

type Assento = Pick<Parado, 'x' | 'y' | 'z' | 'rot'>;

/** Um carro assentado no asfalto junto à guia: `u` é o lado, a partir do meio da rua, e `torto` quanto a frente dele puxa para a guia, em metros por metro. */
function pousar(p: Pista, s: number, u: number, lado: 1 | -1, sentido: 1 | -1, torto: number): Assento {
  const [a, b] = [p.em(s - 1.3 * sentido, u - torto * 1.3 * lado), p.em(s + 1.3 * sentido, u + torto * 1.3 * lado)];
  const frente = unitario([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
  const q = p.quadro(s);
  const paraEsquerda = unitario([q.nx * sentido, ((p.alto(s, u + 0.8) - p.alto(s, u - 0.8)) / 1.6) * sentido, q.nz * sentido]);
  const cima = unitario(cruz(frente, paraEsquerda));
  const [x, y, z] = p.em(s, u);
  return { x, y, z, rot: deEixos(cruz(cima, frente), cima, frente) };
}

/** O mesmo, com as quatro rodas medidas uma a uma: serve a quem tem roda em cima da calçada. */
function apoiar(p: Pista, s: number, u: number, lado: 1 | -1, sentido: 1 | -1, torto: number, m: Modelo): Assento {
  const [sen, cos] = [Math.sin(Math.atan(torto)), Math.cos(Math.atan(torto))];
  const roda = (ao: number, esquerda: number): V3 => {
    const [rs, ru] = [s + cos * sentido * ao - sen * lado * esquerda, u + sen * lado * ao + cos * sentido * esquerda];
    const fora = ru * lado;
    return noQuadro(p.quadro(rs), ru, fora > p.via.g ? p.altoNaCalcada(rs, lado, fora) : p.alto(rs, ru));
  };
  const [e, b] = [m.eixos / 2, m.bitola / 2];
  const [fe, fd, te, td] = [roda(e, b), roda(e, -b), roda(-e, b), roda(-e, -b)];
  const eixo = (k: 0 | 1 | 2) => [fe[k] + fd[k] - te[k] - td[k], fe[k] + te[k] - fd[k] - td[k], (fe[k] + fd[k] + te[k] + td[k]) / 4] as const;
  const [x, y, z] = [eixo(0), eixo(1), eixo(2)];
  const frente = unitario([x[0], y[0], z[0]]);
  const cima = unitario(cruz(frente, unitario([x[1], y[1], z[1]])));
  return { x: x[2], y: y[2], z: z[2], rot: deEixos(cruz(cima, frente), cima, frente) };
}

/** Onde fica um carro desta largura bem estacionado nesta vaga. */
export const naVaga = (v: Vaga, largura: number, p = new Pista(v.via)): Assento =>
  pousar(p, v.s, v.lado * (v.via.g - largura / 2 - 0.22), v.lado, v.sentido, 0);

/** Que carro para nesta vaga: de seis em seis vagas saem as seis turmas, embaralhadas de três em três. */
function modeloDaVaga(v: Vaga, frota?: 'trabalho'): Modelo {
  const k = Math.floor(v.s / VAGA.comprimento);
  const acaso = sorte(v.via.trecho * 31 + 4, k, v.lado);
  if (frota) return modeloPor(acaso, DE_TRABALHO[k & 1]);
  // a rua diz que turmas ficam em cada metade; a ordem dentro da metade muda a cada vez
  const ordem = [0, 1, 2, 3, 4, 5].sort((a, b) => sorte(v.via.trecho, a, 11) - sorte(v.via.trecho, b, 11));
  const roda = Math.floor(k / 3);
  const tres = ordem.slice((roda & 1) * 3, (roda & 1) * 3 + 3).sort((a, b) => sorte(v.via.trecho * 7 + v.lado, roda, a) - sorte(v.via.trecho * 7 + v.lado, roda, b));
  return modeloPor(acaso, TURMAS[tres[k - roda * 3]!]);
}

/** Do meio do entre-eixos ao meio da lataria. */
export const adiante = (m: Modelo): number => m.balanco + m.eixos / 2 - m.comprimento / 2;

/** Um pouco de pó em metade deles, e muito em um ou outro. */
function pintar(r: () => number): string {
  const cor = CORES[Math.floor(r() * CORES.length)]!;
  return empoeirar(cor, Math.max(0, r() ** 2 * 0.42 - 0.1));
}

/** Na ladeira, quem tem juízo vira a roda para a guia segurar o carro; no plano fica como a manobra deixou. `naEsquerda`: a guia está à esquerda dele. */
function rodas(p: Pista, s: number, sentido: 1 | -1, naEsquerda: boolean, r: () => number): number {
  const sobe = ((p.quadro(s + 2).y - p.quadro(s - 2).y) / 4) * sentido;
  const [juizo, quanto] = [r(), r()];
  if (Math.abs(sobe) > 0.045 && juizo < 0.7) return (naEsquerda === sobe < 0 ? 1 : -1) * (0.35 + quanto * 0.5);
  return juizo < 0.35 ? (quanto - 0.5) * 0.5 : 0;
}

/** Calçada que precisa sobrar para quem anda. */
const PASSA_GENTE = 1;

/** O carro desta vaga, do jeito que o dono o deixou. `outro` muda o que o lugar pede: a frota do galpão, ou nada na calçada onde há árvore ou poste. */
export function estacionado(v: Vaga, p = new Pista(v.via), outro: { frota?: 'trabalho'; soNaRua?: boolean } = {}): Parado {
  const { via, lado } = v;
  const m = modeloDaVaga(v, outro.frota);
  const r = sorteio(v.id);
  const [qual, virado, desvio, afasta, onde, canto, calha] = [r(), r(), r(), r(), r(), r(), r()];
  const calcada = via.calcada[lado > 0 ? 0 : 1];
  const bairro = via.tipo === 'rua' && !noCentro(via);
  const contramao = bairro && !via.maoUnica && virado < 0.1;
  const sentido = contramao ? (-v.sentido as 1 | -1) : v.sentido;

  const naCalcada = !outro.soNaRua;
  const inteiro = naCalcada && qual < 0.035 && calcada >= m.largura + PASSA_GENTE + 0.5;
  const meio = naCalcada && !inteiro && qual < (bairro ? 0.15 : 0.08) && calcada >= PASSA_GENTE + 0.45;
  // quase todos a menos de 3 graus; com roda na calçada, ainda menos, senão uma delas fica no ar
  const giro = (desvio < 0.5 ? -1 : 1) * Math.abs(desvio * 2 - 1) ** 1.7 * (meio || inteiro ? 1.8 : 6) * (Math.PI / 180);
  const meiaLargura = (g: number) => (m.largura * Math.cos(g)) / 2 + (m.comprimento * Math.sin(Math.abs(g))) / 2;
  let [fora, final] = [0, giro];
  if (inteiro) fora = via.g + 0.2 + afasta * (calcada - m.largura - PASSA_GENTE - 0.3) + meiaLargura(giro);
  else if (meio) fora = via.g + 0.45 + afasta * Math.min(0.35, calcada - PASSA_GENTE - 0.45) - m.largura / 2;
  else {
    // de 5 a 60 cm da guia, no canto mais perto dela
    const ate = ateOndeVai(via);
    const longe = Math.min(0.05 + 0.55 * afasta ** 1.25, ate - m.largura - 0.02);
    final = Math.sign(giro) * Math.min(Math.abs(giro), Math.asin((ate - longe - m.largura) / m.comprimento));
    fora = via.g - longe - meiaLargura(final);
  }

  // uns encostam no vizinho de trás, outros no da frente, e o resto fica em qualquer lugar da vaga
  const folga = Math.max(0, VAGA.comprimento - 2 * SOBRA - m.comprimento * Math.cos(final) - m.largura * Math.sin(Math.abs(final)));
  const ao = (onde < 0.3 ? canto * 0.15 : onde < 0.6 ? 1 - canto * 0.15 : canto) - 0.5;
  const s = v.s + ao * folga - sentido * adiante(m);
  const torto = Math.tan(final);
  const lugar = meio || inteiro ? apoiar(p, s, lado * fora, lado, sentido, torto, m) : pousar(p, s, lado * fora, lado, sentido, torto);
  return {
    id: v.id, ...lugar, modelo: calha, ficha: m.id, cor: pintar(r), vez: sorte(via.trecho, Math.floor(v.s / VAGA.comprimento), lado),
    jeito: inteiro ? 'calcada' : meio ? 'meio' : 'guia', ...(contramao && { contramao }), volante: rodas(p, s, sentido, lado === sentido, r), horas: TODAS_AS_HORAS,
  };
}

/** De onde a onde se para nesta peça: longe da esquina e da faixa de pedestre. */
function semEsquina(via: PecaVia): [de: number, ate: number] {
  const longe = (ponta: PecaVia['pontas'][number]) => (!ponta.cruzamento ? 0 : ponta.faixaPedestre ? 9 : 5);
  return [via.estacoes[0]!.s + longe(via.pontas[0]), via.estacoes.at(-1)!.s - longe(via.pontas[1])];
}

/** Um portão a cada tantos tem o carro da casa parado na frente dele. */
const NO_PORTAO = 0.06;

/** As garagens cujo dono deixou o próprio carro na frente do portão, com roda na guia rebaixada: só no bairro, e nunca num lote reservado. */
export function noPortao(via: PecaVia): { s: number; lado: 1 | -1; parado: Parado }[] {
  if (via.tipo !== 'rua' || noCentro(via) || ocupacao(via) === 0) return [];
  const lados = ladosCheios(via);
  const [de, ate] = semEsquina(via);
  let p: Pista | null = null;
  return via.rebaixos.flatMap(({ s, lado, largura, nivel }) => {
    const [aqui, calcada] = [Math.round(s), via.calcada[lado > 0 ? 0 : 1]];
    if (!lados.includes(lado) || nivel !== undefined || largura > 4.5 || calcada < PASSA_GENTE + 0.45 || s - 3 < de || s + 3 > ate) return [];
    if (via.livres.some((l) => l.lado === lado && s > l.s0 - 6 && s < l.s1 + 6) || via.defeitos.some((d) => (d.tipo === 'lombada' || d.tipo === 'valeta') && Math.abs(d.s - s) < 4.5)) return [];
    if (sorte(via.trecho * 31 + 17, aqui, lado) > NO_PORTAO) return [];
    p ??= new Pista(via);
    const id = ((via.trecho * 4096 + 2048 + (aqui & 2047)) * 2 + (lado > 0 ? 1 : 0)) >>> 0;
    const r = sorteio(id);
    const m = modeloPor(r());
    const sentido = via.maoUnica || lado < 0 ? 1 : -1;
    const fora = via.g + 0.45 + r() * Math.min(0.55, calcada - PASSA_GENTE - 0.45) - m.largura / 2;
    const lugar = apoiar(p, s + (r() - 0.5) * 0.6 - sentido * adiante(m), lado * fora, lado, sentido, (r() - 0.5) * 0.09, m);
    return [{ s, lado, parado: { id, ...lugar, modelo: r(), ficha: m.id, cor: pintar(r), vez: r(), jeito: 'portao' as const, volante: rodas(p, s, sentido, lado === sentido, r), horas: TODAS_AS_HORAS } }];
  });
}

/** As vagas desta peça de rua, cheias e vazias: longe de esquina, de faixa de pedestre, de entrada de garagem, de lombada e do ponto de ônibus. */
export function vagasDaRua(via: PecaVia): Vaga[] {
  if (!paraNaRua(via)) return [];
  const cheio = ocupacao(via);
  const p = new Pista(via);
  const saida: Vaga[] = [];
  const ponto = pontoDaRua(via);
  const [de, ate] = semEsquina(via);
  const [ini, fim] = [de + VAGA.comprimento / 2, ate - VAGA.comprimento / 2];
  const portoes = noPortao(via);
  for (const lado of ladosCheios(via)) {
    for (let k = Math.ceil(p.s0 / VAGA.comprimento); (k + 0.5) * VAGA.comprimento < p.s1; k++) {
      const meio = (k + 0.5) * VAGA.comprimento;
      // a vaga é da peça em que cai o meio dela
      if (meio < ini || meio > fim) continue;
      if (via.livres.some((l) => l.lado === lado && meio > l.s0 - 2.7 && meio < l.s1 + 2.7)) continue;
      if (via.rebaixos.some((r) => r.lado === lado && Math.abs(r.s - meio) < r.largura / 2 + 0.6 + 2.3)) continue;
      if (portoes.some((q) => q.lado === lado && Math.abs(q.s - meio) < 5.8)) continue;
      if (ponto && lado < 0 && meio > ponto.de - 2.7 && meio < ponto.ate + 2.7) continue;
      if (via.defeitos.some((d) => (d.tipo === 'lombada' || d.tipo === 'valeta') && Math.abs(d.s - meio) < 4.5)) continue;
      const id = ((via.trecho * 4096 + (k & 2047)) * 2 + (lado > 0 ? 1 : 0)) >>> 0;
      // mão dupla: do lado esquerdo o carro olha para trás
      const vaga: Vaga = { id, via, s: meio, lado, sentido: via.maoUnica || lado < 0 ? 1 : -1, parado: null };
      if (sorte(via.trecho, k, lado) < cheio) vaga.parado = estacionado(vaga, p);
      saida.push(vaga);
    }
  }
  return saida;
}

/** Os carros que o mapa deixa parados nesta peça de rua, sem contar o que o prédio da frente e a hora mudam. */
export const carrosParados = (via: PecaVia): Parado[] => [...vagasDaRua(via).flatMap((v) => v.parado ?? []), ...noPortao(via).map((q) => q.parado)];
