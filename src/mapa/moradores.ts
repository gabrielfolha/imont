import type { FichaCarro } from '../carros';
import { pontas } from '../fisica/forma';
import type { Mapa } from './mapa';
import { type Objeto, assentar } from './objetos';
import { RUA } from './rua';

/** Lado da rua, meio da vaga ao longo dela, quantos centímetros a mais longe da guia, modelo e cor. */
type NaGuia = readonly [lado: 'direito' | 'esquerdo', z: number, folga: number, modelo: string, cor: string];

/**
 * Os carros de quem mora ou está de visita na rua, longe de garagem, da faixa de pedestres, da caçamba, do prédio e do
 * lado em que as missões passam rente. Só enchem a rua: nenhuma vaga de missão depende deles.
 */
const CARROS: readonly NaGuia[] = [
  ['direito', -40.5, 4, 'picolo', '#e9e8e4'],
  ['direito', -34.6, 0, 'vertice', '#8d9196'],
  ['direito', 79, 6, 'carreto', '#e9e8e4'],
  ['direito', 85.2, 0, 'hatch91', '#7a2a2a'],
  ['direito', 96.8, 9, 'lumiar4', '#1b1c1e'],
  ['esquerdo', -40.6, 8, 'carreto', '#b9bcc0'],
  ['esquerdo', -34.7, 2, 'hatch91', '#c9b48f'],
  ['esquerdo', 1.8, 5, 'picolo', '#8c1f1c'],
  ['esquerdo', 14.9, 0, 'vertice', '#e9e8e4'],
  ['esquerdo', 36.2, 3, 'lumiar4', '#5b5f66'],
  ['esquerdo', 41.9, 10, 'picolo', '#1b1c1e'],
  ['esquerdo', 53.6, 0, 'carreto', '#23466b'],
  ['esquerdo', 65.5, 6, 'vertice', '#1b1c1e'],
  ['esquerdo', 71.4, 2, 'hatch91', '#b9bcc0'],
  ['esquerdo', 81.4, 7, 'lumiar4', '#e9e8e4'],
  ['esquerdo', 90, 0, 'picolo', '#b9bcc0'],
  ['esquerdo', 95.7, 4, 'vertice', '#2e5d57'],
];

/** `fichaDe` devolve a ficha de um modelo; carro que a garagem não tem fica de fora. */
export function moradores(altura: Mapa['altura'], fichaDe: (id: string) => FichaCarro | undefined): Objeto[] {
  return CARROS.flatMap(([lado, meio, folga, modelo, cor]): Objeto[] => {
    const ficha = fichaDe(modelo);
    if (!ficha) return [];
    const { frente, traseira } = pontas(ficha);
    const x = RUA.meiaLargura - 0.2 - folga / 100 - (ficha.bitolaTraseira + ficha.larguraPneu) / 2;
    // cada lado para no sentido em que anda; o meio da vaga é o do carro inteiro, não o do entre-eixos
    const [s, rumo] = lado === 'direito' ? [-1, 0] : [1, Math.PI];
    return [{ nome: 'carro', forma: { tipo: 'carro', ficha, cor }, ...assentar(ficha, s * x, meio + (s * (frente + traseira)) / 2, rumo, altura) }];
  });
}
