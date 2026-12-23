import type { EscolhaCambio } from './cambio';
import { gaveta } from './gaveta';

/** Tudo que o jogador pode regular no painel (tecla T). */
export interface Ajustes {
  giroVolante: number;
  voltaVolante: number;
  sensibilidadeTrackpad: number;
  /** Curso do pedal, em %, que cada ponto do dedo anda. */
  sensibilidadePedal: number;
  /** Metade da faixa do meio em que o dedo não aperta nada, de 0 a 1. */
  zonaNeutra: number;
  /** 0 ou 1. */
  inverterPedais: number;
  inverterVolante: number;
  forcaAcelerador: number;
  forcaFreio: number;
  tempoFreio: number;
  meioPe: number;
  marchaLenta: number;
  suspensao: number;
  /** Do bipe do sensor de estacionamento, de 0 a 1. */
  volumeSensor: number;
  distanciaCamera: number;
  alturaCamera: number;
}

/**
 * Completa: passo a passo da manobra, medidas, planta dos pneus, placa na vaga e trajeto.
 * Normal: o objetivo no começo, a marca no minimapa e o sensor de estacionamento.
 * Nenhuma: só o painel do carro.
 */
export type Ajuda = 'completa' | 'normal' | 'nenhuma';

export type EspelhosDentro = 'direito' | 'dois' | 'nenhum';
const ESCOLHAS_CAMBIO: readonly EscolhaCambio[] = ['carro', 'automatico', 'manual'];
/** Ordem da tecla G dentro do carro. */
export const ESPELHOS_DENTRO: readonly EspelhosDentro[] = ['direito', 'dois', 'nenhum'];

/** Quanto a câmera sente a força do carro. */
export type BalancoCamera = 'desligado' | 'leve' | 'normal';

export interface Opcoes {
  /** De cada carro, tudo automático ou tudo manual. */
  caixa: EscolhaCambio;
  /** Tudo no teclado, o volante no trackpad ou o volante e os pedais no trackpad. */
  direcao: 'teclado' | 'trackpad' | 'pedais';
  /** Como no carro: W sempre acelera e S sempre freia. Como em jogo: parado, S dá ré e os dois trocam de papel. */
  pedais: 'carro' | 'jogo';
  som: boolean;
  /** Os três espelhos no alto da tela, nas câmeras de fora. */
  espelhosNaTela: boolean;
  /** Espelhos em quadro na câmera do motorista: o direito fica fora da vista de quem olha para a frente. */
  espelhosDentro: EspelhosDentro;
  /** A telinha da traseira, com a ré engatada. */
  cameraRe: boolean;
  /** O espelho direito baixa sozinho na ré, nos carros que têm isso. */
  espelhoBaixa: boolean;
  /** Quanto o jogo ajuda por cima da imagem. */
  ajuda: Ajuda;
  balanco: BalancoCamera;
  /** Id do carro escolhido; vazio é o primeiro da garagem. */
  carro: string;
}

export interface Controle {
  chave: keyof Ajustes;
  nome: string;
  min: number;
  max: number;
  passo: number;
  unidade: string;
  /** Sim ou não, guardado como 1 ou 0. */
  liga?: true;
}

export const AJUSTES_PADRAO: Ajustes = {
  giroVolante: 900,
  voltaVolante: 480,
  sensibilidadeTrackpad: 0.9,
  sensibilidadePedal: 0.4,
  zonaNeutra: 0.14,
  inverterPedais: 0,
  inverterVolante: 0,
  forcaAcelerador: 1,
  forcaFreio: 1,
  tempoFreio: 1,
  meioPe: 0.5,
  marchaLenta: 6,
  suspensao: 1,
  volumeSensor: 0.5,
  distanciaCamera: 5.6,
  alturaCamera: 2.3,
};

export const OPCOES_PADRAO: Opcoes = { caixa: 'carro', direcao: 'teclado', pedais: 'carro', som: true, espelhosNaTela: true, espelhosDentro: 'direito', cameraRe: true, espelhoBaixa: true, ajuda: 'normal', balanco: 'normal', carro: '' };

export const CONTROLES: Controle[] = [
  { chave: 'giroVolante', nome: 'Rapidez do volante', min: 300, max: 2000, passo: 20, unidade: '°/s' },
  { chave: 'voltaVolante', nome: 'Retorno do volante', min: 0, max: 1200, passo: 20, unidade: '°/s' },
  { chave: 'sensibilidadeTrackpad', nome: 'Trackpad: giro do volante', min: 0.2, max: 2.5, passo: 0.05, unidade: '°/ponto' },
  { chave: 'sensibilidadePedal', nome: 'Trackpad: curso dos pedais', min: 0.1, max: 1.2, passo: 0.05, unidade: '%/ponto' },
  { chave: 'zonaNeutra', nome: 'Trackpad: zona neutra', min: 0.04, max: 0.4, passo: 0.02, unidade: '' },
  { chave: 'inverterPedais', nome: 'Trackpad: inverter os pedais', min: 0, max: 1, passo: 1, unidade: '', liga: true },
  { chave: 'inverterVolante', nome: 'Trackpad: inverter o volante', min: 0, max: 1, passo: 1, unidade: '', liga: true },
  { chave: 'forcaAcelerador', nome: 'Força do acelerador', min: 0.4, max: 1.6, passo: 0.05, unidade: 'x' },
  { chave: 'forcaFreio', nome: 'Força do freio', min: 0.4, max: 1.6, passo: 0.05, unidade: 'x' },
  { chave: 'tempoFreio', nome: 'Tempo para encher o freio', min: 0.2, max: 2.5, passo: 0.05, unidade: 's' },
  { chave: 'meioPe', nome: 'Limite do meio pé', min: 0.2, max: 0.8, passo: 0.05, unidade: '' },
  { chave: 'marchaLenta', nome: 'Marcha lenta', min: 0, max: 10, passo: 0.5, unidade: 'km/h' },
  { chave: 'suspensao', nome: 'Rigidez da suspensão', min: 0.5, max: 2.5, passo: 0.05, unidade: 'x' },
  { chave: 'volumeSensor', nome: 'Volume do sensor', min: 0, max: 1, passo: 0.05, unidade: '' },
  { chave: 'distanciaCamera', nome: 'Distância da câmera', min: 3.5, max: 10, passo: 0.1, unidade: 'm' },
  { chave: 'alturaCamera', nome: 'Altura da câmera', min: 1, max: 6, passo: 0.1, unidade: 'm' },
];

/** Aceita só números dentro da faixa: um dado velho ou estragado não quebra o jogo. */
export function limparAjustes(bruto: unknown): Ajustes {
  const saida = { ...AJUSTES_PADRAO };
  if (typeof bruto !== 'object' || bruto === null) return saida;
  for (const c of CONTROLES) {
    const v = (bruto as Record<string, unknown>)[c.chave];
    if (typeof v === 'number' && Number.isFinite(v)) saida[c.chave] = Math.min(c.max, Math.max(c.min, v));
  }
  return saida;
}

/** Cada um guarda a sua parte na gaveta, que é uma chave só no navegador. */
export const ler = (parte: string): unknown => gaveta.ler(parte);
export const gravar = (parte: string, valor: unknown): void => gaveta.gravar(parte, valor);

export const lerAjustes = (): Ajustes => limparAjustes(ler('imont.ajustes'));
export const salvarAjustes = (a: Ajustes): void => gravar('imont.ajustes', a);

export function lerOpcoes(): Opcoes {
  const b = (ler('imont.opcoes') ?? {}) as Partial<Opcoes> & { cambio?: unknown };
  return {
    // antes se guardava `cambio`, e o automático era o de quem nunca escolheu: só o manual foi de propósito
    caixa: ESCOLHAS_CAMBIO.find((e) => e === b.caixa) ?? (b.cambio === 'manual' ? 'manual' : 'carro'),
    direcao: b.direcao === 'trackpad' || b.direcao === 'pedais' ? b.direcao : 'teclado',
    pedais: b.pedais === 'jogo' ? 'jogo' : 'carro',
    som: b.som !== false,
    espelhosNaTela: b.espelhosNaTela !== false,
    espelhosDentro: ESPELHOS_DENTRO.find((e) => e === b.espelhosDentro) ?? 'direito',
    cameraRe: b.cameraRe !== false,
    espelhoBaixa: b.espelhoBaixa !== false,
    ajuda: b.ajuda === 'completa' || b.ajuda === 'nenhuma' ? b.ajuda : 'normal',
    balanco: b.balanco === 'desligado' || b.balanco === 'leve' ? b.balanco : 'normal',
    carro: typeof b.carro === 'string' ? b.carro : '',
  };
}
export const salvarOpcoes = (o: Opcoes): void => gravar('imont.opcoes', o);
