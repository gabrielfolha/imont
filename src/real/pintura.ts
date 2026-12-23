import { sorteio } from '../mapa/sorteio';
import { pontoDaRua } from '../transito/ponto-da-rua';
import type { Bloco, Estacao, MedidasVia, PecaVia } from './formato';
import { PARE } from './letras-pare';
import type { P3, Tecelao } from './malha';
import { VAGA, ladosComVaga, ocupacao, vagasDaRua } from './parados';
import { RAMPA_REBAIXO, SARJETA, noQuadro } from './perfil';
import { daRua, semente } from './trechos';
import { Pista } from './vias';

/*
 * A pintura das ruas, na regra brasileira: amarelo separa sentidos opostos; branco separa faixas do mesmo sentido, marca
 * a beirada e o que há na esquina. Rua de mão única não tem linha amarela: tem tracejado branco e seta no chão.
 * Rua de bairro não tem linha no meio, só a retenção e o PARE de quem dá a preferência, e nem todas. Pedra e terra não
 * têm tinta. Primeiro sai o plano (`planejarPintura`), em metros da rua; `pintar` o estende no asfalto.
 */

export type Papel = 'eixo' | 'faixa' | 'bordo' | 'seta' | 'pedestre' | 'retencao' | 'pare' | 'cede' | 'zebrado' | 'lombada' | 'vaga' | 'ponto';
export type Tinta = 'tintaBranca' | 'tintaAmarela';
type Vao = readonly [number, number];

/** Um pedaço de tinta: começa no metro `a` do trecho, com a largura `ua` de través, e acaba no metro `b`, com a largura `ub`. */
export interface Traco {
  papel: Papel;
  tinta: Tinta;
  /** Quanto resta dela: 1 é nova, 0 é nenhuma. */
  resta: number;
  a: number;
  b: number;
  ua: Vao;
  ub: Vao;
}

const FOLGA_TINTA = 0.008;
/** Metros da boca da rua até a faixa de pedestre, o fim dela, e a linha de retenção com ela e sem ela. */
const PEDESTRE = { de: 0.7, ate: 3.7 };
const RETEM = { grossa: 0.4, comFaixa: 4.3, semFaixa: 0.7 };
/** A palavra no chão: vão até a retenção, comprimento e largura. */
const ESCRITA = { antes: 1.2, alta: 2.4, larga: 2.2 };
/** Com menos pista livre que isto, em metros, dois carros não se cruzam, e se estaciona de um lado só. */
const DOIS_CRUZAM = 4.6;
/** Raio do centro, em metros: até onde as ruas comuns têm linha no meio e as vagas são pintadas. */
const CENTRO = 550;

const sorte = (...ns: number[]): number => sorteio(semente(...ns))();
const entre = (v: number) => Math.min(1, Math.max(0, v));

const noCentro = (via: PecaVia): boolean => Math.hypot(via.estacoes[0]!.x, via.estacoes[0]!.z) < CENTRO;
/** Só o asfalto da cidade leva tinta. */
const temTinta = (via: Pick<MedidasVia, 'piso' | 'tipo'>): boolean => via.piso === 'asfalto' && via.tipo !== 'servico';
/** Rua com linhas ao longo dela. */
const temLinhas = (via: PecaVia): boolean => temTinta(via) && (via.tipo !== 'rua' || via.faixas >= 4 || noCentro(via));

type Idade = 'nova' | 'comum' | 'velha';
/** Que parte dos quarteirões foi recapeada há pouco. */
const NOVAS: Record<PecaVia['tipo'], number> = { rodovia: 0.3, avenida: 0.3, coletora: 0.16, rua: 0.07, servico: 0 };
/** Quanto resta da tinta que não é nova. */
const RESTA: Record<PecaVia['tipo'], Vao> = { rodovia: [0.75, 0.95], avenida: [0.5, 0.9], coletora: [0.4, 0.85], rua: [0.35, 0.8], servico: [0.4, 0.8] };

function idadeDe(via: PecaVia): Idade {
  const q = sorte(via.trecho, 5);
  return q < NOVAS[via.tipo] ? 'nova' : q > 0.68 ? 'velha' : 'comum';
}

/** O tom do asfalto de um quarteirão: quase preto o recapeado, desbotado o velho. Multiplica a cor da foto. */
export function tomDoAsfalto(via: PecaVia): P3 {
  const claro = 0.95 + sorte(via.trecho, 6) * 0.1;
  const tom: Record<Idade, P3> = { nova: [0.64, 0.65, 0.68], comum: [1, 1, 1], velha: [1.17, 1.14, 1.08] };
  const [r, g, b] = tom[idadeDe(via)];
  return [r * claro, g * claro, b * claro];
}

const restaDa = (via: PecaVia): number => {
  const [de, ate] = RESTA[via.tipo];
  return idadeDe(via) === 'nova' ? 1 : de + (ate - de) * sorte(via.trecho, 7);
};

/** Do meio da rua até onde acaba a pista livre de carro parado, de cada lado. É a mesma conta das faixas do trânsito. */
function livreDe(via: PecaVia): [esquerda: number, direita: number] {
  const lados = ocupacao(via) > 0 ? ladosComVaga(via) : [];
  while (!via.maoUnica && lados.length && via.g * 2 - VAGA.largura * lados.length < DOIS_CRUZAM - 1e-6) lados.pop();
  return [via.g - (lados.includes(1) ? VAGA.largura : 0), via.g - (lados.includes(-1) ? VAGA.largura : 0)];
}

/** De que lado do meio da rua corre a linha amarela, em metros para a esquerda; nulo em rua sem ela. */
export function eixoPintado(via: PecaVia): number | null {
  if (via.maoUnica || via.faixas < 2 || !temLinhas(via)) return null;
  const [e, d] = livreDe(via);
  return via.faixas >= 4 ? 0 : (e - d) / 2;
}

/** As faixas da mão única, da direita para a esquerda: o meio de cada uma e a largura delas. */
function faixasDe(via: PecaVia): { meios: number[]; largura: number; direita: number } {
  const [e, d] = livreDe(via);
  const n = Math.max(1, Math.min(via.faixas, Math.floor((e + d) / 2.6)));
  const largura = n > 1 ? (e + d) / n : Math.min(3.2, e + d);
  return { meios: Array.from({ length: n }, (_, k) => -d + largura * (k + 0.5)), largura, direita: -d };
}

/** Na rodovia, da guia até a linha de bordo. As medidas com que o preparo calcula a largura: 2,5 m de cada lado na pista simples; 0,6 m e 1,6 m na alça de mão única. */
function bordosDe(via: PecaVia): number[] {
  if (via.tipo === 'rodovia') {
    const [esquerda, direita] = via.maoUnica ? [0.6, 1.6] : [2.5, 2.5];
    return via.g * 2 > via.faixas * 3.2 + esquerda + direita ? [via.g - esquerda, -via.g + direita] : [];
  }
  // avenida sem guia: a linha diz onde o asfalto acaba
  return via.tipo === 'avenida' ? ([1, -1] as const).filter((l) => via.calcada[l > 0 ? 0 : 1] <= 0).map((l) => l * (via.g - SARJETA - 0.12)) : [];
}

/** Tamanho da seta de sentido: a haste, a ponta e a largura das duas. */
const setaDe = (via: PecaVia) => (via.tipo === 'avenida' || via.tipo === 'rodovia' ? { haste: 3, ponta: 2, fina: 0.2, larga: 0.95 } : { haste: 2.1, ponta: 1.5, fina: 0.17, larga: 0.8 });

/** Em que metros começam as setas da mão única: logo depois da boca, antes da esquina e, nas peças do meio, uma. */
function setasEm(via: PecaVia): number[] {
  const [s0, s1] = [via.estacoes[0]!.s, via.estacoes.at(-1)!.s];
  const { haste, ponta } = setaDe(via);
  const [ini, fim] = via.pontas;
  const tamanho = haste + ponta;
  const saida: number[] = [];
  if (fim.cruzamento) saida.push(s1 - (fim.faixaPedestre ? 10 : fim.cede ? 8 : fim.linhaPare ? 6.5 : 2.5) - tamanho);
  // numa peça que vai de esquina a esquina, duas só se couberem folgadas
  if (ini.cruzamento && s1 - s0 > (fim.cruzamento ? 30 : 13)) saida.push(s0 + (ini.faixaPedestre ? 6 : 3.5));
  if (!ini.cruzamento && !fim.cruzamento) saida.push((s0 + s1 - tamanho) / 2);
  return saida.filter((s) => s > s0 + 0.5 && s + tamanho < s1);
}

/**
 * O que há na esquina para quem tem de parar: a linha, a palavra no chão e a placa. A tinta some em parte das ruas de
 * bairro e nunca existe na pedra; a placa falta em algumas, mas nunca junto com a tinta.
 */
export function paradaNaEsquina(via: Pick<MedidasVia, 'piso' | 'tipo'> & { trecho: number }, ponta: 0 | 1): { linha: boolean; escrita: boolean; placa: boolean; resta: number } {
  const resta = 0.3 + 0.6 * sorte(via.trecho, ponta, 13);
  if (!temTinta(via)) return { linha: false, escrita: false, placa: true, resta };
  if (via.tipo !== 'rua') return { linha: true, escrita: true, placa: true, resta: Math.max(0.55, resta) };
  const q = sorte(via.trecho, ponta, 11);
  return { linha: q > 0.22, escrita: q > 0.42, placa: q < 0.42 || sorte(via.trecho, ponta, 12) < 0.7, resta };
}

class Prancheta {
  readonly tracos: Traco[] = [];

  constructor(private readonly resta: number) {}

  /** Um retângulo. As pontas podem vir em qualquer ordem. */
  reto(papel: Papel, tinta: Tinta, s: Vao, u: Vao, resta = this.resta): void {
    const [a, b] = [Math.min(...s), Math.max(...s)];
    const vao: Vao = [Math.min(...u), Math.max(...u)];
    if (b - a > 0.05 && vao[1] - vao[0] > 0.02) this.tracos.push({ papel, tinta, resta, a, b, ua: vao, ub: vao });
  }

  /** Uma linha ao longo da rua, com `u` no meio dela. */
  linha(papel: Papel, tinta: Tinta, a: number, b: number, u: number, resta = this.resta): void {
    if (b > a) this.reto(papel, tinta, [a, b], [u - 0.06, u + 0.06], resta);
  }

  /** Um contorno sem reentrância, em pontos (metro da rua, distância do eixo): sai cortado em cada quina. */
  contorno(papel: Papel, tinta: Tinta, pontos: readonly Vao[], resta = this.resta): void {
    const cortes = [...new Set(pontos.map(([s]) => s))].sort((x, y) => x - y);
    const vao = (s: number): Vao => {
      const us = pontos.flatMap(([s0, u0], k) => {
        const [s1, u1] = pontos[(k + 1) % pontos.length]!;
        return s0 === s1 || s < Math.min(s0, s1) || s > Math.max(s0, s1) ? [] : [u0 + ((u1 - u0) * (s - s0)) / (s1 - s0)];
      });
      return [Math.min(...us), Math.max(...us)];
    };
    for (let k = 1; k < cortes.length; k++) {
      const [a, b] = [cortes[k - 1]!, cortes[k]!];
      const fio = Math.min(1e-5, (b - a) / 4);
      if (b - a > 1e-3) this.tracos.push({ papel, tinta, resta, a, b, ua: vao(a + fio), ub: vao(b - fio) });
    }
  }
}

/** O plano da tinta de uma peça de rua. `farol` diz em que pontas há semáforo: ali se para na linha, sem a palavra. */
export function planejarPintura(via: PecaVia, farol: readonly [boolean, boolean] = [false, false]): Traco[] {
  const [s0, s1] = [via.estacoes[0]!.s, via.estacoes.at(-1)!.s];
  const resta = restaDa(via);
  const folha = new Prancheta(resta);
  if (via.piso !== 'asfalto' || s1 - s0 < 3) return [];
  if (via.maoUnica) setas(folha, via, Math.max(0.55, resta));
  if (via.tipo === 'servico') return folha.tracos;
  if (temLinhas(via) || via.maoUnica) aoLongo(folha, via, resta);
  if (s1 - s0 >= 8) for (const k of [0, 1] as const) naBoca(folha, via, k, farol[k]);
  lombadas(folha, via);
  if (noCentro(via)) vagas(folha, via);
  const ponto = pontoDaRua(via);
  if (ponto) {
    // o lugar do ônibus: a caixa amarela junto à guia
    const [dentro, fora] = [-(via.g - SARJETA), -(via.g - 2.7)];
    folha.linha('ponto', 'tintaAmarela', ponto.de, ponto.ate, fora);
    for (const s of [ponto.de, ponto.ate]) folha.reto('ponto', 'tintaAmarela', [s - 0.06, s + 0.06], [dentro, fora]);
  }
  return folha.tracos;
}

function setas(folha: Prancheta, via: PecaVia, resta: number): void {
  const { haste, ponta, fina, larga } = setaDe(via);
  for (const s of setasEm(via)) for (const u of faixasDe(via).meios) {
    folha.reto('seta', 'tintaBranca', [s, s + haste], [u - fina / 2, u + fina / 2], resta);
    folha.contorno('seta', 'tintaBranca', [[s + haste, u - larga / 2], [s + haste, u + larga / 2], [s + haste + ponta, u]], resta);
  }
}

/** Eixo, divisão de faixas e bordo. */
function aoLongo(folha: Prancheta, via: PecaVia, resta: number): void {
  const [ini, fim] = via.pontas;
  const [s0, s1] = [via.estacoes[0]!.s, via.estacoes.at(-1)!.s];
  // perto do cruzamento a faixa de pedestre, a retenção e o bico da rotatória tomam o lugar das linhas da pista
  const recuo = (p: typeof ini) => (!p.cruzamento ? 0 : p.faixaPedestre ? 5.2 : p.cede ? (via.maoUnica ? 7 : 9.1) : p.linhaPare ? 1.6 : 0.6);
  const [a, b] = [s0 + recuo(ini), s1 - recuo(fim)];
  if (b <= a) return;
  const daqui = daRua(via);
  const tracejar = (papel: Papel, tinta: Tinta, u: number, de: number, ate: number, [cheio, vao]: Vao) => {
    const passo = cheio + vao;
    for (let k = Math.floor(de / passo); k * passo < ate; k++) {
      // na tinta gasta falta um traço aqui e outro ali
      if (sorte(via.trecho, k, u * 10, 17) < (1 - resta) * 0.35) continue;
      folha.linha(papel, tinta, Math.max(de, k * passo), Math.min(ate, k * passo + cheio), u);
    }
  };
  /** Tracejada, e contínua nos últimos metros antes da esquina em que se para. */
  const comEsquina = (papel: Papel, tinta: Tinta, u: number, cadencia: Vao) => {
    const para = (p: typeof ini) => p.cruzamento && (p.linhaPare || p.faixaPedestre);
    const x = para(ini) && !via.maoUnica ? Math.min(b, a + 12) : a;
    const y = para(fim) ? Math.max(x, b - 12) : b;
    folha.linha(papel, tinta, a, x, u);
    tracejar(papel, tinta, u, x, y, cadencia);
    folha.linha(papel, tinta, y, b, u);
  };
  const dupla = (u: number) => [-0.12, 0.12].forEach((d) => folha.linha('eixo', 'tintaAmarela', a, b, u + d));

  for (const u of bordosDe(via)) folha.linha('bordo', 'tintaBranca', a, b, u);
  if (via.maoUnica) {
    const { meios, largura, direita } = faixasDe(via);
    for (let k = 1; k < meios.length; k++) comEsquina('faixa', 'tintaBranca', direita + largura * k, via.tipo === 'rodovia' ? [4, 8] : [2, 4]);
    return;
  }
  const eixo = eixoPintado(via);
  if (eixo === null) return;
  if (via.faixas >= 4) {
    dupla(eixo);
    const faixa = ((via.g - SARJETA) * 2) / via.faixas;
    for (let k = 1; k < via.faixas / 2; k++) for (const lado of [1, -1]) comEsquina('faixa', 'tintaBranca', lado * k * faixa, [2, 4]);
  } else if (via.tipo === 'rodovia') {
    // não se ultrapassa em curva nem perto de cruzamento
    const [e0, e1] = [via.estacoes[0]!.rumo, via.estacoes.at(-1)!.rumo];
    const curva = Math.abs(Math.atan2(Math.sin(e1 - e0), Math.cos(e1 - e0))) > 0.05;
    if (curva || ini.cruzamento || fim.cruzamento) dupla(eixo);
    else tracejar('eixo', 'tintaAmarela', eixo, a, b, [4, 8]);
  } else if (via.tipo === 'avenida' && sorte(daqui, 19) < 0.5) dupla(eixo);
  else comEsquina('eixo', 'tintaAmarela', eixo, ([[2, 2], [2, 4], [3, 5]] as const)[Math.floor(sorte(daqui, 18) * 3)]!);
}

/** O que se pinta na ponta que dá num cruzamento. Quem chega anda no sentido das estações no fim da rua e contra elas no começo. */
function naBoca(folha: Prancheta, via: PecaVia, k: 0 | 1, farol: boolean): void {
  const ponta = via.pontas[k];
  if (!ponta.cruzamento) return;
  const [s0, s1] = [via.estacoes[0]!.s, via.estacoes.at(-1)!.s];
  const e = via.g - SARJETA;
  const de = (d: number) => (k ? s1 - d : s0 + d);
  const parada = paradaNaEsquina(via, k);
  const velha = temLinhas(via) ? restaDa(via) : parada.resta;
  if (ponta.faixaPedestre) {
    for (let u = -e + 0.35, n = 0; u + 0.45 < e - 0.2; u += 0.9, n++) folha.reto('pedestre', 'tintaBranca', [de(PEDESTRE.de), de(PEDESTRE.ate)], [u, u + 0.45], entre(velha - (1 - velha) * 0.5 * sorte(via.trecho, k, n)));
  }
  // na mão única ninguém chega ao começo dela
  if (via.maoUnica && !k) return;
  const chega = k ? 1 : -1;
  const eixo = eixoPintado(via) ?? 0;
  const mao: Vao = via.maoUnica ? [-e + 0.2, e - 0.2] : chega > 0 ? [-e + 0.2, eixo - 0.1] : [eixo + 0.1, e - 0.2];
  if (ponta.cede) return cede(folha, via, de, mao, ponta.faixaPedestre, eixo, velha * 0.85);
  if (!ponta.linhaPare || !(farol || parada.linha)) return;
  const d = ponta.faixaPedestre ? RETEM.comFaixa : RETEM.semFaixa;
  const resta = farol ? Math.max(0.55, velha) : Math.min(1, Math.max(velha, parada.resta));
  folha.reto('retencao', 'tintaBranca', [de(d), de(d + RETEM.grossa)], mao, resta);
  const topo = d + RETEM.grossa + ESCRITA.antes;
  if (farol || !parada.escrita || s1 - s0 < topo + ESCRITA.alta + 2) return;
  for (const meio of via.maoUnica ? faixasDe(via).meios : [(mao[0] + mao[1]) / 2]) {
    const larga = Math.min(ESCRITA.larga, mao[1] - mao[0] - 0.4);
    // de pé para quem chega: o alto das letras fica do lado do cruzamento, e a direita dele é a das letras
    for (const traco of PARE) folha.contorno('pare', 'tintaBranca', traco.map(([x, y]): Vao => [de(topo + (1 - y) * ESCRITA.alta), meio - chega * x * larga]), resta);
  }
}

/** Entrada de rotatória: a linha tracejada grossa e o triângulo na mão de quem chega; entre quem entra e quem sai, o bico zebrado. */
function cede(folha: Prancheta, via: PecaVia, de: (d: number) => number, mao: Vao, comFaixa: boolean, eixo: number, resta: number): void {
  for (let u = mao[0]; u + 0.5 <= mao[1] + 0.01; u += 0.9) folha.reto('cede', 'tintaBranca', [de(0.5), de(0.9)], [u, u + 0.5], resta);
  if (comFaixa) folha.reto('retencao', 'tintaBranca', [de(RETEM.comFaixa), de(RETEM.comFaixa + RETEM.grossa)], mao, resta);
  if (!via.maoUnica && via.estacoes.at(-1)!.s - via.estacoes[0]!.s > 16) {
    // amarelo, porque separa sentidos opostos
    const meia = (d: number) => 0.12 + ((9 - d) / 9) * 0.75;
    const ponto = (d: number, lado: number, dentro = 0): Vao => [de(d), eixo + lado * (meia(d) - dentro)];
    for (const lado of [1, -1]) folha.contorno('zebrado', 'tintaAmarela', [ponto(0.4, lado), ponto(9, lado), ponto(9, lado, 0.1), ponto(0.4, lado, 0.1)], resta);
    for (let d = 0.9; d < 7; d += 1.5) folha.contorno('zebrado', 'tintaAmarela', [ponto(d, -1, 0.1), ponto(d + 0.3, -1, 0.1), ponto(d + 1.2, 1, 0.1), ponto(d + 0.9, 1, 0.1)], resta);
  }
  const um = (mao[0] + mao[1]) / 2;
  if (mao[1] - mao[0] <= 2) return;
  // o triângulo vazado, com o bico para quem chega
  const [base, dobra, oco, bico] = [3.2, 3.44, 5.3, 6.2];
  folha.reto('cede', 'tintaBranca', [de(base), de(dobra)], [um - 0.7, um + 0.7], resta);
  for (const lado of [1, -1]) folha.contorno('cede', 'tintaBranca', [[de(dobra), um + lado * 0.64], [de(bico), um], [de(oco), um], [de(dobra), um + lado * 0.45]], resta);
}

/** Listras amarelas de través no quebra-molas. Nem todo mundo volta para repintar. */
function lombadas(folha: Prancheta, via: PecaVia): void {
  const e = via.g - SARJETA;
  for (const d of via.defeitos) {
    if (d.tipo !== 'lombada' || sorte(via.trecho, d.s * 10, 31) > (via.tipo === 'rua' ? 0.6 : 0.9)) continue;
    const [a, b] = [d.s - d.a / 2 + 0.05, d.s + d.a / 2 - 0.05];
    const resta = 0.4 + 0.6 * sorte(via.trecho, d.s * 10, 32);
    for (let u = -e + 0.35; u + 1.05 < e - 0.3; u += 0.85) folha.contorno('lombada', 'tintaAmarela', [[a, u], [a, u + 0.4], [b, u + 1.05], [b, u + 0.65]], resta);
  }
}

/** As vagas do centro: a linha ao longo da fila e os traços que separam um carro do outro. */
function vagas(folha: Prancheta, via: PecaVia): void {
  const meia = VAGA.comprimento / 2;
  const todas = vagasDaRua(via);
  for (const lado of [1, -1] as const) {
    const ss = todas.filter((v) => v.lado === lado).map((v) => v.s).sort((x, y) => x - y);
    const [fora, dentro] = [lado * (via.g - VAGA.largura - 0.12), lado * (via.g - SARJETA)];
    ss.forEach((s, k) => {
      folha.linha('vaga', 'tintaBranca', s - meia, s + meia, fora);
      const colada = k > 0 && s - ss[k - 1]! < VAGA.comprimento + 0.1;
      for (const q of colada ? [s + meia] : [s - meia, s + meia]) folha.reto('vaga', 'tintaBranca', [q - 0.05, q + 0.05], [fora, dentro]);
    });
  }
}

/** Trechos de guia pintados de amarelo, onde não se para: garagem, ponto de ônibus e esquina movimentada. */
export function guiasAmarelas(via: PecaVia): { a: number; b: number; lado: 1 | -1; resta: number }[] {
  if (via.tipo === 'servico' || via.tipo === 'rodovia') return [];
  const [s0, s1] = [via.estacoes[0]!.s, via.estacoes.at(-1)!.s];
  const saida: ReturnType<typeof guiasAmarelas> = [];
  const por = (a: number, b: number, lado: 1 | -1, n: number) => {
    const [x, y] = [Math.max(s0, a), Math.min(s1, b)];
    if (y - x > 0.5) saida.push({ a: x, b: y, lado, resta: 0.35 + 0.6 * sorte(via.trecho, n, lado, 23) });
  };
  const ponto = pontoDaRua(via);
  for (const lado of [1, -1] as const) {
    if (via.calcada[lado > 0 ? 0 : 1] <= 0) continue;
    for (const r of via.rebaixos) if (r.lado === lado && sorte(via.trecho, r.s * 10, lado, 21) < 0.36) por(r.s - r.largura / 2 - RAMPA_REBAIXO - 0.4, r.s + r.largura / 2 + RAMPA_REBAIXO + 0.4, lado, r.s);
    if (ponto && lado < 0) por(ponto.de, ponto.ate, lado, 1);
    if (via.tipo === 'rua' && !noCentro(via)) continue;
    if (via.pontas[0].cruzamento && sorte(via.trecho, lado, 24) < 0.45) por(s0, s0 + 5, lado, 2);
    if (via.pontas[1].cruzamento && sorte(via.trecho, lado, 25) < 0.45) por(s1 - 5, s1, lado, 3);
  }
  return saida;
}

interface Furo {
  a: number;
  b: number;
  u0: number;
  u1: number;
}

/** Onde a tinta foi embora com o asfalto: buraco, tampa e o remendo que veio depois dela. */
function furosDe(via: PecaVia): Furo[] {
  const nova = idadeDe(via) === 'nova';
  return via.defeitos.flatMap((d): Furo[] => {
    if (d.tipo === 'remendo') return nova || sorte(via.trecho, d.s * 10, 29) > 0.7 ? [] : [{ a: d.s - d.b / 2, b: d.s + d.b / 2, u0: d.lado - d.a / 2, u1: d.lado + d.a / 2 }];
    return d.tipo === 'buraco' || d.tipo === 'tampa' ? [{ a: d.s - d.a, b: d.s + d.a, u0: d.lado - d.a, u1: d.lado + d.a }] : [];
  });
}

/** A mesma largura de ponta a ponta. */
const reto = ({ ua, ub }: Traco): boolean => ua[0] === ub[0] && ua[1] === ub[1];

/** O que sobra de um traço reto depois do furo; o traço torto fica inteiro ou some. */
function furar(q: Traco, f: Furo): Traco[] {
  const [u0, u1] = [Math.min(q.ua[0], q.ub[0]), Math.max(q.ua[1], q.ub[1])];
  if (f.b <= q.a || f.a >= q.b || f.u1 <= u0 || f.u0 >= u1) return [q];
  if (!reto(q)) {
    const [s, u] = [(q.a + q.b) / 2, (u0 + u1) / 2];
    return s > f.a && s < f.b && u > f.u0 && u < f.u1 ? [] : [q];
  }
  const [a, b] = [Math.max(q.a, f.a), Math.min(q.b, f.b)];
  const pedaco = (x: number, y: number, v0: number, v1: number): Traco[] => (y - x < 0.04 || v1 - v0 < 0.02 ? [] : [{ ...q, a: x, b: y, ua: [v0, v1], ub: [v0, v1] }]);
  return [...pedaco(q.a, a, u0, u1), ...pedaco(b, q.b, u0, u1), ...pedaco(a, b, u0, f.u0), ...pedaco(a, b, f.u1, u1)];
}

/** Quais pontas de rua dão num semáforo ou pedem que se pare, pelo lugar delas. */
export interface Esquinas {
  farol(e: Estacao): boolean;
  para(e: Estacao): boolean;
}
const lugar = (e: Estacao): string => `${e.x},${e.z}`;
export function esquinasDe(blocos: readonly Bloco[]): Esquinas {
  const farois = new Set(blocos.flatMap((b) => b.cruzamentos.filter((c) => c.semaforo).flatMap((c) => c.bracos.map((q) => lugar(q.estacao)))));
  const param = new Set(blocos.flatMap((b) => b.vias.flatMap((v) => v.pontas.flatMap((p, k) => (p.linhaPare && !p.cede ? [lugar(k ? v.estacoes.at(-1)! : v.estacoes[0]!)] : [])))));
  return { farol: (e) => farois.has(lugar(e)), para: (e) => param.has(lugar(e)) && !farois.has(lugar(e)) };
}

/** Estende a tinta de uma peça de rua no asfalto dela. `fileiras` são os cortes da malha do asfalto (`tecerVia`), para assentar em buraco e lombada. */
export function pintar(t: Tecelao, via: PecaVia, fileiras: readonly number[], esquinas: Esquinas): void {
  const p = new Pista(via);
  const furos = furosDe(via);
  /** A tinta não gasta por igual: cada 7 m tem o seu tanto. */
  const gasta = (resta: number, s: number): P3 => {
    const k = Math.floor(s / 7);
    const f = s / 7 - k;
    const local = sorte(via.trecho, k, 27) * (1 - f) + sorte(via.trecho, k + 1, 27) * f;
    return [entre(1 - (1 - resta) * (0.5 + local)), 0, 0];
  };
  const estender = (q: Traco) => {
    const ss = [q.a, ...fileiras.filter((s) => s > q.a + 0.01 && s < q.b - 0.01), q.b];
    const n = ss.map((_, i) => i);
    const beira = (qual: 0 | 1) => ss.map((s) => t.ponto(q.tinta, p.em(s, q.ua[qual] + ((q.ub[qual] - q.ua[qual]) * (s - q.a)) / (q.b - q.a), FOLGA_TINTA), undefined, gasta(q.resta, s)));
    t.costurar(q.tinta, beira(0), n, beira(1), n);
  };
  const plano = planejarPintura(via, [esquinas.farol(via.estacoes[0]!), esquinas.farol(via.estacoes.at(-1)!)]);
  for (const traco of plano) {
    let pedacos = [traco];
    for (const f of furos) pedacos = pedacos.flatMap((q) => furar(q, f));
    for (const q of pedacos) {
      // o asfalto tem um lombo no meio: a tinta que vai de um lado ao outro dobra ali
      if (reto(q) && q.ua[0] < -0.25 && q.ua[1] > 0.25) {
        for (const u of [[q.ua[0], 0], [0, q.ua[1]]] as const) estender({ ...q, ua: u, ub: u });
      } else estender(q);
    }
  }
  for (const { a, b, lado, resta } of guiasAmarelas(via)) {
    const ss = [a, ...fileiras.filter((s) => s > a + 0.01 && s < b - 0.01), b];
    const n = ss.map((_, i) => i);
    const cortes = ss.map((s) => p.perfil(s, lado));
    // o pé e o alto da face, e a beira e o fundo do topo da guia
    const [pe, alto, beira, fundo] = ([[2, -0.006, 0.006], [3, -0.006, 0.004], [4, 0, 0.005], [5, 0, 0.005]] as const).map(([k, sai, sobe]) =>
      ss.map((s, i) => t.ponto('tintaAmarela', noQuadro(p.quadro(s), lado * (cortes[i]!.fora[k]! + sai), cortes[i]!.alto[k]! + sobe), undefined, gasta(resta, s)))) as [number[], number[], number[], number[]];
    const q = p.quadro((a + b) / 2);
    t.costurar('tintaAmarela', pe, n, alto, n, [-lado * q.nx, 0.3, -lado * q.nz]);
    t.costurar('tintaAmarela', alto, n, beira, n);
    t.costurar('tintaAmarela', beira, n, fundo, n);
  }
  if (via.tipo === 'rodovia' && via.piso === 'asfalto') tachas(t, p);
}

/** Os olhos de gato da rodovia: um dado baixo a cada 8 m, amarelo no eixo e branco nos bordos. */
function tachas(t: Tecelao, p: Pista): void {
  const eixo = eixoPintado(p.via);
  const linhas: [Tinta, number][] = [...bordosDe(p.via).map((u): [Tinta, number] => ['tintaBranca', u + Math.sign(u) * 0.14]), ...(eixo === null ? [] : [['tintaAmarela', eixo] as [Tinta, number]])];
  for (let s = Math.ceil((p.s0 + 1) / 8) * 8; s < p.s1 - 1; s += 8) for (const [tinta, u] of linhas) {
    const quina = (meia: number, alto: number) => ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([x, y]) => t.ponto(tinta, p.em(s + x * meia, u + y * meia, alto)));
    const [baixo, cima] = [quina(0.055, 0.004), quina(0.035, 0.024)];
    for (let k = 0; k < 4; k++) {
      const m = (k + 1) % 4;
      t.tri(tinta, baixo[k]!, baixo[m]!, cima[k]!);
      t.tri(tinta, baixo[m]!, cima[m]!, cima[k]!);
    }
    t.tri(tinta, cima[0]!, cima[1]!, cima[2]!);
    t.tri(tinta, cima[0]!, cima[2]!, cima[3]!);
  }
}
