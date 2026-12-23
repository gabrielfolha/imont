import type { Lugar, TipoComercio } from '../src/marcos';

interface Tamanho { largura: number; fundo: number; andares: number; recuo: number }
const COMUM: Tamanho = { largura: 11, fundo: 14, andares: 1, recuo: 2 };
const TAMANHOS: Partial<Record<TipoComercio, Tamanho>> = {
  posto: { largura: 28, fundo: 22, andares: 1, recuo: 3 },
  mercado: { largura: 32, fundo: 30, andares: 1, recuo: 11 },
  concessionaria: { largura: 26, fundo: 24, andares: 1, recuo: 8 },
  escola: { largura: 42, fundo: 22, andares: 2, recuo: 6 },
  ginasio: { largura: 34, fundo: 44, andares: 1, recuo: 6 },
  igreja: { largura: 13, fundo: 26, andares: 1, recuo: 4 },
  hospital: { largura: 46, fundo: 26, andares: 4, recuo: 9 },
  hotel: { largura: 18, fundo: 18, andares: 6, recuo: 0 },
  escritorios: { largura: 18, fundo: 20, andares: 8, recuo: 0 },
  apartamentos: { largura: 17, fundo: 22, andares: 10, recuo: 0 },
  galeria: { largura: 20, fundo: 18, andares: 4, recuo: 0 },
  estacionamento: { largura: 18, fundo: 10, andares: 1, recuo: 0 },
  outdoor: { largura: 14, fundo: 10, andares: 1, recuo: 0 },
};

/** Um lote do tamanho que esse comércio costuma ter, com a frente em z = 0 e a rua para +z. `rampa` é quanto a rua sobe por metro de x. */
export function lugar(tipo: TipoComercio, semente: number, rampa = 0, muda: Partial<Tamanho> & Pick<Lugar, 'calcada'> = {}): Lugar {
  const { largura, fundo, andares, recuo, calcada } = { calcada: undefined, ...COMUM, ...TAMANHOS[tipo], ...muda };
  return {
    tipo, semente, andares, recuo, calcada, chao: (a) => a * rampa,
    frente: [[0, 0], [largura, 0]], contorno: [[0, 0], [largura, 0], [largura, -fundo], [0, -fundo]],
  };
}
