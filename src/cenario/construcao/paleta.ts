import { type Acabamento, acabamento, cor, misturarCor } from '../camadas';

export type Sorte = () => number;
export const escolher = <T>(r: Sorte, l: readonly T[]): T => l[Math.min(l.length - 1, Math.floor(r() * l.length))]!;
export const entre = (r: Sorte, a: number, b: number): number => a + (b - a) * r();
export const chance = (r: Sorte, p: number): boolean => r() < p;

/** Abaixo desta idade a casa está em dia: pintada há pouco, sem mancha, calha limpa e jardim cuidado. */
export const NOVA = 0.12;
/** Quase metade das casas é bem cuidada; o resto envelhece aos poucos, e poucas chegam a cair aos pedaços. */
export const sortearIdade = (r: Sorte): number => {
  const v = r();
  return v < 0.42 ? (v / 0.42) * NOVA : NOVA + ((v - 0.42) / 0.58) ** 1.5 * 0.85;
};

/** Tinta do ano: cor cheia, com branco e areia no meio para a rua não virar arco-íris. */
const NOVAS = ['#f3f0e6', '#f0d78f', '#eda77f', '#c9694a', '#a9d3b4', '#9cc8e0', '#e9dcbf', '#f3f0e6', '#d9b0a0', '#cbd68a', '#6f787d', '#5d8aa8', '#f2c56b', '#b5533c', '#dfe6e4'] as const;
const MADEIRAS_NOVAS = ['#5f9a78', '#4f86a6', '#e5c15f', '#b1482f', '#efe9d8', '#c98a4b'] as const;
/** Tinta de parede já queimada de sol: puxa para o bege. */
const PAREDES = ['#d8d0bd', '#cfc6b2', '#ddd9cc', '#d3c39e', '#c8b48a', '#c3bfb3', '#bcc4b6', '#a9b8a4', '#b3bfc4', '#d2b59c', '#cbb7a0', '#b9b0a0', '#c79a76', '#dccfa2', '#9fb0b8'] as const;
const MADEIRAS = ['#93a78e', '#86a0ab', '#d3c8a8', '#9c5744', '#8d7355', '#b9b29c', '#c2a06a'] as const;

export interface Paleta {
  parede: Acabamento;
  /** Barrado, moldura e detalhe. */
  detalhe: Acabamento;
  esquadria: Acabamento;
  ferro: Acabamento;
  telha: Acabamento;
  porta: Acabamento;
}

export const CONCRETO = acabamento('concreto', '#c9c6bd', { sujeira: 0.75, baixo: 'mofo', falha: 0.32 });
export const CIMENTO_VELHO = acabamento('concreto', '#a8a59b', { sujeira: 0.9, baixo: 'mofo', falha: 0.55 });
export const GRANITO = acabamento('liso', '#6f6d6a', { aspereza: 0.45, sujeira: 0.3 });
export const TIJOLO = acabamento('tijolo', '#ffffff', { sujeira: 0.55 });
export const ZINCO = acabamento('liso', '#8f9496', { aspereza: 0.55, metal: true });
export const FIO = acabamento('liso', '#1b1b1c', { aspereza: 0.8 });
export const PVC = acabamento('liso', '#c9c6bb', { aspereza: 0.6, sujeira: 0.3 });
export const FIBROCIMENTO = acabamento('fibrocimento', '#d2d0ca', { baixo: 'mofo', falha: 0.35 });
export const MADEIRA_CRUA = acabamento('madeira', '#7a5c40');
const ALUMINIO = acabamento('liso', '#b4b8ba', { aspereza: 0.5, metal: true });
const BRANCA = acabamento('liso', '#dedbd2', { aspereza: 0.55 });
const PRETA = acabamento('liso', '#262829', { aspereza: 0.55 });
const BRONZE = acabamento('liso', '#4d3d2f', { aspereza: 0.5, metal: true });

/** Cores e estado de conservação de uma construção. `idade` vai de 0 (acabou de pintar) a 1. */
export function sortearPaleta(r: Sorte, idade: number, tipo: 'alvenaria' | 'madeira' = 'alvenaria'): Paleta {
  const madeira = tipo === 'madeira';
  const nova = idade < NOVA;
  const tinta = misturarCor(cor(escolher<string>(r, madeira ? (nova ? MADEIRAS_NOVAS : MADEIRAS) : nova ? NOVAS : PAREDES)), cor('#8f8a80'), nova ? 0 : idade * 0.16);
  const escuro = misturarCor(tinta, cor(escolher(r, ['#5a4a3e', '#4d5350', '#6b5a48'])), entre(r, 0.35, 0.75));
  const suja = nova ? 0.06 : 0.12 + idade * 0.65;
  const ferro = acabamento('liso', escolher(r, ['#2b2d2e', '#dad7cd', '#3d4a45', '#5c3b2e', '#2b2d2e', '#7d8284']), { aspereza: 0.65, sujeira: suja * 0.6 });
  return {
    parede: madeira
      ? acabamento('madeira', tinta, { sujeira: suja })
      : acabamento('reboco', tinta, { sujeira: suja, baixo: chance(r, 0.6) ? 'mofo' : 'concreto', falha: idade < 0.45 ? 0 : (idade - 0.35) * 0.4 }),
    detalhe: madeira ? acabamento('madeira', chance(r, 0.6) ? '#ece8da' : escuro, { sujeira: suja * 0.6 }) : acabamento('reboco', chance(r, nova ? 0.7 : 0.4) ? (nova ? '#f6f4ec' : '#e2ded2') : escuro, { sujeira: suja }),
    esquadria: madeira ? acabamento('madeira', escolher(r, ['#ddd9cc', '#5e4430', '#3f5a4a', '#75442f']), { sujeira: 0.2 }) : escolher(r, [ALUMINIO, BRANCA, BRANCA, PRETA, BRONZE, acabamento('madeira', '#6e4e35')]),
    ferro,
    telha: acabamento('telha', misturarCor([1, 1, 1], cor(escolher(r, ['#c9a08a', '#ffffff', '#b98f7a', '#d8c4b8'])), 0.7), { baixo: 'mofo', falha: nova ? 0 : 0.06 + idade * 0.42, sujeira: 0 }),
    porta: escolher(r, [acabamento('madeira', '#6b4429'), acabamento('madeira', '#7f5a3a'), acabamento('liso', '#dcd9cf', { aspereza: 0.6 }), acabamento('liso', '#46525a', { aspereza: 0.6 })]),
  };
}
