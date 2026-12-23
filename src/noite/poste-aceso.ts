import type { PecaVia } from '../real/formato';

/** A luz de um poste: as avenidas e o centro já trocaram para LED, e parte dos bairros ainda tem a de sódio, amarela. */
export type LuzDoPoste = 'led' | 'sodio';

/** Minutos do dia em que a primeira luz da rua acende, e em quantos todas já acenderam: cada poste tem a sua célula, que olha o céu. */
const [ACENDE, TARDA] = [1134, 20];
/** Um poste de bairro em cada tantos está queimado, esperando a prefeitura. */
const QUEIMADO = 48;

/** De 0 a 1, sempre o mesmo para o mesmo lugar. */
export function sorteDoLugar(x: number, z: number, n = 0): number {
  const s = Math.sin(Math.round(x * 10) * 12.9898 + Math.round(z * 10) * 78.233 + n * 37.719) * 43758.5453;
  return s - Math.floor(s);
}

/** Qual luz tem esta rua: a rua inteira a mesma. `daRua` é o número dela e `central` diz se fica no centro. */
export const luzDaVia = ({ tipo }: Pick<PecaVia, 'tipo'>, daRua: number, central: boolean): LuzDoPoste =>
  tipo === 'avenida' || tipo === 'coletora' || central || (daRua >>> 3) % 5 > 1 ? 'led' : 'sodio';

export interface Aceso {
  /** Minutos do dia em que acende. */
  as: number;
  /** De 0 (queimado) a pouco mais de 1. */
  forca: number;
}

export function acendeEm(x: number, z: number, luz: LuzDoPoste, avenida = false): Aceso {
  return {
    as: ACENDE + TARDA * sorteDoLugar(x, z),
    forca: !avenida && Math.floor(sorteDoLugar(x, z, 1) * QUEIMADO) === 0 ? 0 : (luz === 'sodio' ? 0.82 : 0.92) + 0.18 * sorteDoLugar(x, z, 2),
  };
}

/** Quanto tempo leva para chegar à luz cheia, em minutos do jogo: o LED é na hora, a de sódio esquenta aos poucos. */
export const ESQUENTA: Record<LuzDoPoste, number> = { led: 0.25, sodio: 3 };

/** Quanto do poste está aceso a esta hora, de 0 a 1. A conta da placa de vídeo é a mesma. */
export const quantoAceso = ({ as, forca }: Aceso, luz: LuzDoPoste, minuto: number): number => forca * Math.min(1, Math.max(0, (minuto - as) / ESQUENTA[luz]));
