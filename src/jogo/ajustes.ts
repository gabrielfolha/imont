/** Tudo que o jogador pode regular no painel (tecla T). */
export interface Ajustes {
  giroVolante: number;
  voltaVolante: number;
  sensibilidadeTrackpad: number;
  forcaAcelerador: number;
  forcaFreio: number;
  tempoFreio: number;
  meioPe: number;
  marchaLenta: number;
  suspensao: number;
  distanciaCamera: number;
  alturaCamera: number;
}

export interface Opcoes {
  cambio: 'automatico' | 'manual';
  /** Como se vira o volante. */
  direcao: 'teclado' | 'trackpad';
  som: boolean;
  espelhosNaTela: boolean;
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
}

export const AJUSTES_PADRAO: Ajustes = {
  giroVolante: 900,
  voltaVolante: 480,
  sensibilidadeTrackpad: 0.9,
  forcaAcelerador: 1,
  forcaFreio: 1,
  tempoFreio: 1,
  meioPe: 0.5,
  marchaLenta: 6,
  suspensao: 1,
  distanciaCamera: 5.6,
  alturaCamera: 2.3,
};

export const OPCOES_PADRAO: Opcoes = { cambio: 'automatico', direcao: 'teclado', som: true, espelhosNaTela: true, carro: '' };

export const CONTROLES: Controle[] = [
  { chave: 'giroVolante', nome: 'Rapidez do volante', min: 300, max: 2000, passo: 20, unidade: '°/s' },
  { chave: 'voltaVolante', nome: 'Retorno do volante', min: 0, max: 1200, passo: 20, unidade: '°/s' },
  { chave: 'sensibilidadeTrackpad', nome: 'Sensibilidade do trackpad', min: 0.2, max: 2.5, passo: 0.05, unidade: '°/ponto' },
  { chave: 'forcaAcelerador', nome: 'Força do acelerador', min: 0.4, max: 1.6, passo: 0.05, unidade: 'x' },
  { chave: 'forcaFreio', nome: 'Força do freio', min: 0.4, max: 1.6, passo: 0.05, unidade: 'x' },
  { chave: 'tempoFreio', nome: 'Tempo para encher o freio', min: 0.2, max: 2.5, passo: 0.05, unidade: 's' },
  { chave: 'meioPe', nome: 'Limite do meio pé', min: 0.2, max: 0.8, passo: 0.05, unidade: '' },
  { chave: 'marchaLenta', nome: 'Marcha lenta', min: 0, max: 10, passo: 0.5, unidade: 'km/h' },
  { chave: 'suspensao', nome: 'Rigidez da suspensão', min: 0.5, max: 2.5, passo: 0.05, unidade: 'x' },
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

const ler = (chave: string): unknown => {
  try {
    return JSON.parse(localStorage.getItem(chave) ?? 'null');
  } catch {
    return null;
  }
};

const gravar = (chave: string, valor: unknown): void => {
  try {
    localStorage.setItem(chave, JSON.stringify(valor));
  } catch {
    // navegação privada ou armazenamento cheio: o jogo segue, só não lembra
  }
};

export const lerAjustes = (): Ajustes => limparAjustes(ler('imont.ajustes'));
export const salvarAjustes = (a: Ajustes): void => gravar('imont.ajustes', a);

export function lerOpcoes(): Opcoes {
  const b = (ler('imont.opcoes') ?? {}) as Partial<Opcoes>;
  return {
    cambio: b.cambio === 'manual' ? 'manual' : 'automatico',
    direcao: b.direcao === 'trackpad' ? 'trackpad' : 'teclado',
    som: b.som !== false,
    espelhosNaTela: b.espelhosNaTela !== false,
    carro: typeof b.carro === 'string' ? b.carro : '',
  };
}
export const salvarOpcoes = (o: Opcoes): void => gravar('imont.opcoes', o);
