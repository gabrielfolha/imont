import { sorteDoLugar } from './poste-aceso';

/*
 * Que janela de casa e de apartamento está acesa a cada hora. Cada uma tem um número, que sai do lugar dela, e o número diz
 * a que horas alguém acende a luz ali e a que horas apaga. A mesma conta roda aqui, para os testes, e na placa de vídeo.
 */

/** Uma em cada tantas partes das janelas é de cômodo que alguém usa à noite. */
const USADAS = 0.52;
/** Minuto em que a primeira acende, e em quantos a última já acendeu. */
const [ACENDE, TARDA] = [1075, 110];
/** O mesmo para apagar: das dez e pouco à uma da manhã. */
const [APAGA, DEMORA] = [1285, 215];
/** Quem dorme tarde: esta parte das usadas passa a noite acesa. */
const TARDE = 0.05;

const fracao = (v: number) => v - Math.floor(v);

/** A janela de número `n` (de 0 a 1) está acesa neste minuto do dia? */
export function janelaAcesa(n: number, minuto: number): boolean {
  if (n >= USADAS) return false;
  const [a, b] = [fracao(n * 57.31 + 0.13), fracao(n * 91.73 + 0.61)];
  return minuto >= ACENDE + TARDA * a && minuto < (b < TARDE ? 1700 : APAGA + DEMORA * b);
}

/** `float janelaAcesa(float n, float minuto)`: 0 ou 1. E a cor da lâmpada dela: quase todas quentes, algumas brancas, uma ou outra é a televisão. */
export const JANELA_ACESA = /* glsl */ `
float janelaAcesa(float n, float minuto) {
  float a = fract(n * 57.31 + 0.13), b = fract(n * 91.73 + 0.61);
  return step(n, ${USADAS.toFixed(4)}) * step(${ACENDE.toFixed(1)} + ${TARDA.toFixed(1)} * a, minuto) * step(minuto, b < ${TARDE.toFixed(4)} ? 1700.0 : ${APAGA.toFixed(1)} + ${DEMORA.toFixed(1)} * b);
}
vec3 corDaLampada(float n) {
  float c = fract(n * 33.71 + 0.29);
  return c < 0.62 ? vec3(1.0, 0.66, 0.34) : c < 0.9 ? vec3(1.0, 0.86, 0.66) : vec3(0.42, 0.62, 1.0) * 0.55;
}`;

/** Quantos números diferentes de janela existem. Cabem na parte inteira de um dado que o vidro já levava. */
export const JANELAS = 251;
/** Metros de parede que um cômodo ocupa: as folhas de uma janela larga, e as de uma sacada fechada, acendem juntas. */
const COMODO = 3.2;

/**
 * O número, de 1 a `JANELAS`, da janela cujo meio fica em (x, y) na parede em que se desenha. Sai do lugar dela na cidade: a versão
 * de longe e a de perto do mesmo prédio dão o mesmo.
 */
export function numeroDaJanela(noMapa: (x: number, z: number) => readonly [number, number], x: number, y: number): number {
  const [[ox, oz], [ux, uz], [px, pz]] = [noMapa(0, 0), noMapa(1, 0), noMapa(x, 0)];
  const [dx, dz] = [ux - ox, uz - oz];
  const [ao, atras] = [Math.floor((px * dx + pz * dz) / COMODO), Math.round(px * dz - pz * dx)];
  return 1 + Math.floor(sorteDoLugar(ao + Math.round(y) * 0.37, atras, 7) * JANELAS);
}
