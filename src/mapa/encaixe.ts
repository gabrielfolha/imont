import type { Mapa } from './mapa';
import type { Lugar3D } from './pedaco';

/**
 * Um conjunto pronto para ser posto num terreno maior: o contorno no chão, por onde ele se liga à rua de fora e a
 * altura do chão na beirada, para o terreno em volta chegar na mesma altura. Tudo nas coordenadas do próprio conjunto:
 * quem encaixa gira e anda com `levar` (pedaco.ts).
 */
export interface Encaixe {
  id: string;
  /** Polígono em volta de tudo, em sentido horário visto de cima. */
  contorno: readonly (readonly [x: number, z: number])[];
  /** Eixo da rua em cada ponta, olhando para FORA do conjunto. O carro entra pela primeira e sai pela segunda. */
  bocas: readonly Boca[];
  /** Altura do chão ao longo do contorno, a cada metro mais ou menos. */
  borda: readonly (readonly [x: number, y: number, z: number])[];
}

export interface Boca extends Lugar3D {
  /** De guia a guia e de muro a muro. */
  pista: number;
  larguraTotal: number;
}

const PASSO = 1;

/** Anda pelo contorno anotando a altura do chão um dedo para dentro dele. */
export function medirBorda(mapa: Mapa, contorno: Encaixe['contorno']): Encaixe['borda'] {
  const saida: (readonly [number, number, number])[] = [];
  contorno.forEach(([x0, z0], i) => {
    const [x1, z1] = contorno[(i + 1) % contorno.length]!;
    const comprimento = Math.hypot(x1 - x0, z1 - z0);
    const n = Math.max(1, Math.round(comprimento / PASSO));
    // sentido horário visto de cima, com Z para baixo: o lado de dentro fica à direita de quem anda
    const [dx, dz] = [(-(z1 - z0) / comprimento) * 0.01, ((x1 - x0) / comprimento) * 0.01];
    for (let k = 0; k < n; k++) {
      const [x, z] = [x0 + ((x1 - x0) * k) / n, z0 + ((z1 - z0) * k) / n];
      saida.push([x, mapa.altura(x + dx, z + dz), z]);
    }
  });
  return saida;
}
