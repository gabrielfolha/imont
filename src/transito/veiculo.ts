import type { FichaCarro } from '../carros';
import type { Veiculo } from './motorista';

/** As medidas de um modelo da garagem para quem anda na rua. */
export const veiculoDe = (f: FichaCarro, pesado = false): Veiculo => ({
  comprimento: f.comprimento, largura: f.largura, balanco: f.balancoDianteiro, entreEixos: f.entreEixos, arranca: pesado ? 0.95 : 1.7, freia: pesado ? 1.5 : 2.2,
});
