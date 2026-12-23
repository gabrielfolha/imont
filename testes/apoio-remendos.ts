import type { Material } from 'three';

/** Quem remenda o texto dos materiais do Three. Cada `remendos-*.ts` desta pasta traz os seus, e o teste junta todos. */
export interface Remendos {
  /** O arquivo que remenda, a partir da raiz, e os materiais que ele faz. */
  arquivos: Record<string, () => readonly Material[]>;
  /** O que muda o texto padrão para todo mundo: liga-se depois, e tudo é montado de novo por cima. */
  liga?: () => void;
}
