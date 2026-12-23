import { type Acabamento, rodas } from '../carros';
import { gravar, ler } from '../jogo/ajustes';

/** O que o jogador escolheu para um carro. O que falta é como saiu de fábrica. */
export interface Visual {
  cor?: string;
  acabamento?: Acabamento;
  roda?: string;
}
/** Por id de carro. */
export type Visuais = Record<string, Visual>;

export const ACABAMENTOS: readonly { valor: Acabamento; nome: string }[] = [
  { valor: 'solido', nome: 'Sólido' },
  { valor: 'metalico', nome: 'Metálico' },
  { valor: 'fosco', nome: 'Fosco' },
];

/** As cores que se veem na rua, das mais comuns às mais raras. */
export const CORES: readonly { cor: string; nome: string }[] = [
  { cor: '#e9e8e2', nome: 'Branco' },
  { cor: '#aeb2b5', nome: 'Prata' },
  { cor: '#6b7075', nome: 'Cinza' },
  { cor: '#34383c', nome: 'Grafite' },
  { cor: '#0b0c0e', nome: 'Preto' },
  { cor: '#a5121a', nome: 'Vermelho' },
  { cor: '#4b0e18', nome: 'Vinho' },
  { cor: '#15305e', nome: 'Azul-marinho' },
  { cor: '#2f6db0', nome: 'Azul' },
  { cor: '#8fb2c4', nome: 'Azul-claro' },
  { cor: '#17402f', nome: 'Verde-escuro' },
  { cor: '#5d6a4c', nome: 'Verde-oliva' },
  { cor: '#c4ad7c', nome: 'Bege' },
  { cor: '#8b6a3c', nome: 'Dourado' },
  { cor: '#e0a70f', nome: 'Amarelo' },
  { cor: '#c94a12', nome: 'Laranja' },
];

/** Aceita só o que ainda existe: uma escolha velha ou estragada volta ao de fábrica. */
export function limparVisuais(bruto: unknown): Visuais {
  const saida: Visuais = {};
  if (typeof bruto !== 'object' || bruto === null) return saida;
  for (const [id, v] of Object.entries(bruto as Record<string, Visual | null>)) {
    if (typeof v !== 'object' || v === null) continue;
    const limpo: Visual = {};
    if (typeof v.cor === 'string' && /^#[0-9a-f]{6}$/i.test(v.cor)) limpo.cor = v.cor;
    if (ACABAMENTOS.some((a) => a.valor === v.acabamento)) limpo.acabamento = v.acabamento;
    if (rodas.some((r) => r.id === v.roda)) limpo.roda = v.roda;
    saida[id] = limpo;
  }
  return saida;
}

export const lerVisuais = (): Visuais => limparVisuais(ler('imont.garagem'));
export const salvarVisuais = (v: Visuais): void => gravar('imont.garagem', v);
