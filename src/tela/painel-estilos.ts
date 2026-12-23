/** A cara do quadro de cada carro em volta dos mostradores, que vêm do próprio modelo. */
export interface EstiloPainel {
  /** Cor das luzes do painel: marcha engatada, números e combustível. */
  luz: string;
  /** Plástico em volta. */
  moldura: string;
  /** Letra do painel. */
  fonte: string;
  /** Cantos: carro antigo é reto, carro novo é redondo. Em pontos. */
  canto: number;
  /** Os mostradores já dão a velocidade em número grande: não se repete embaixo. */
  numero: boolean;
}

const LISA = '"Helvetica Neue", Arial, sans-serif';
const DIGITAL = 'Menlo, ui-monospace, monospace';

/** Carro sem estilo próprio usa este. */
export const ESTILO_COMUM: EstiloPainel = { luz: '#f3f0ea', moldura: '#15181a', fonte: LISA, canto: 12, numero: false };

const ESTILOS: Readonly<Record<string, Partial<EstiloPainel>>> = {
  lumiar4: { luz: '#e39a26', moldura: '#1b1d1f', fonte: DIGITAL, canto: 18, numero: true },
  // três telas digitais: letra branca em fundo quase preto; o vermelho da faixa de giros já vem na tela dele
  'lumiar-s5': { luz: '#ffffff', moldura: '#0b0c0e', canto: 10, numero: true },
  hatch91: { luz: '#f0672f', moldura: '#211f1c', canto: 5 },
  quadradinho: { luz: '#e4e5e1', moldura: '#2b2e31', canto: 4 },
  carreto: { luz: '#d9964a', moldura: '#17181a', canto: 14 },
  picolo: { luz: '#4fd0f0', moldura: '#121619', canto: 26 },
  vertice: { luz: '#8fdcff', moldura: '#14181c', canto: 20, numero: true },
  sterna: { luz: '#7db9ea', moldura: '#101214', canto: 20, numero: true },
  cerrado: { luz: '#3aa0ff', moldura: '#111417', canto: 8, numero: true },
  major: { luz: '#2fb4d8', moldura: '#121417', canto: 14 },
  norte: { luz: '#aebcf0', moldura: '#12151c', canto: 14, numero: true },
  tufao: { luz: '#ffb45a', moldura: '#151617', canto: 8, numero: true },
};

export const estiloDe = (id: string): EstiloPainel => ({ ...ESTILO_COMUM, ...ESTILOS[id] });
