import { limitar } from './matematica';

/**
 * Perfis dos defeitos e obstáculos da rua, em metros. Cada função devolve quanto somar à altura do
 * chão a `d` metros do centro. O mapa usa isto para subir ou baixar os vértices da malha; a roda
 * sente a malha. Para ficar redondo, os vértices ali precisam estar a uns 10 cm um do outro.
 */

const onda = (t: number): number => (1 + Math.cos(Math.PI * limitar(t, 0, 1))) / 2;

/** Lombada em arco. Padrões brasileiros: 1,5 m de comprimento por 8 cm, ou 3,7 m por 10 cm. */
export const lombada = (d: number, comprimento = 1.5, altura = 0.08): number => altura * Math.max(0, 1 - (2 * d / comprimento) ** 2);

/** Valeta de água atravessando a rua. */
export const valeta = (d: number, largura = 1.2, fundo = 0.1): number => -fundo * onda(Math.abs(2 * d) / largura);

/** Buraco redondo, com a beirada quebrada em rampa curta. `d` é a distância até o centro. */
export const buraco = (d: number, raio = 0.4, fundo = 0.1, beirada = 0.08): number => -fundo * limitar((raio - Math.abs(d)) / beirada, 0, 1);

/** Tampa de bueiro que afundou: buraco raso de parede quase reta. */
export const tampaAfundada = (d: number, raio = 0.32, fundo = 0.035): number => buraco(d, raio, fundo, 0.02);

/** Guia: `d` é a distância para dentro da calçada. */
export const degrau = (d: number, altura = 0.13, face = 0.015): number => altura * limitar(d / face, 0, 1);
