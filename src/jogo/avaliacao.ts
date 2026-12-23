import type { FichaCarro } from '../carros';
import { contorno } from '../fisica/forma';
import type { FotoCarro } from '../fisica/carro';
import { rumoDe } from '../fisica/matematica';
import type { Missao, Vaga } from '../mapa/missoes';
import type { Lugar } from './lugar';
import { type Ponto, cantosDaVaga, menorAngulo } from './via';

export interface Encaixe {
  /** Todo o carro dentro das linhas. */
  dentro: boolean;
  /** Pelo menos o meio do carro dentro. */
  perto: boolean;
  /** O carro está de ponta-cabeça em relação ao rumo da vaga: entrou de frente onde se esperava ré, ou o contrário. */
  invertido: boolean;
  /** Erro de ângulo em graus, com a vaga vista no sentido em que o carro entrou. */
  angulo: number;
  /** Do pneu mais longe até a guia, em cm; nulo se a vaga não tem guia. */
  guia: number | null;
  /** Diferença entre a folga da frente e a de trás, em cm. */
  desvio: number;
  /** Graus com sinal: positivo é o bico virado para a esquerda de quem está na vaga. */
  torto: number;
  /** Quanto sobra até cada linha da vaga, em cm. Negativo: o carro passou dela. */
  sobra: { frente: number; tras: number; esquerda: number; direita: number };
}

const noChao = (f: FotoCarro, x: number, z: number): Ponto => {
  const a = rumoDe(f.rot);
  return [f.pos[0] + x * Math.cos(a) + z * Math.sin(a), f.pos[2] - x * Math.sin(a) + z * Math.cos(a)];
};

/** Passou disto, o carro entrou ao contrário. Um pouco mais que 90 graus, para quem chega de lado não ficar trocando. */
const MEIA_VOLTA = 1.75;

export function medir(f: FotoCarro, ficha: FichaCarro, v: Vaga, rumoDaVaga: number, guiaDaVaga: Missao['guia']): Encaixe {
  const invertido = Math.abs(menorAngulo(rumoDe(f.rot) - rumoDaVaga)) > MEIA_VOLTA;
  const rumo = invertido ? rumoDaVaga + Math.PI : rumoDaVaga;
  const guiaNaDireita = guiaDaVaga && (guiaDaVaga === 'direita') !== invertido;
  const torto = menorAngulo(rumoDe(f.rot) - rumo) * (180 / Math.PI);
  // vaga e carro medidos pelos olhos de quem já está estacionado: à frente e à esquerda
  const [s, c] = [Math.sin(rumo), Math.cos(rumo)];
  const faixa = (pontos: Ponto[], ex: number, ez: number) => {
    const d = pontos.map(([x, z]) => x * ex + z * ez);
    return [Math.min(...d), Math.max(...d)] as const;
  };
  const linhas = cantosDaVaga(v);
  const cantos = contorno(ficha).map(([x, z]) => noChao(f, x, z));
  const [vt, vf] = faixa(linhas, s, c);
  const [ct, cf] = faixa(cantos, s, c);
  const [vd, ve] = faixa(linhas, c, -s);
  const [cd, ce] = faixa(cantos, c, -s);
  const sobra = { frente: (vf - cf) * 100, tras: (ct - vt) * 100, esquerda: (ve - ce) * 100, direita: (cd - vd) * 100 };
  const meio = noChao(f, 0, 0);
  const [ao, lado] = [faixa([meio], s, c)[0], faixa([meio], c, -s)[0]];
  let ate: number | null = null;
  if (guiaNaDireita !== null) {
    // a linha da vaga do lado da guia é a própria guia; conta o pneu mais longe dela
    const e = ficha.entreEixos / 2;
    const sinal = guiaNaDireita ? -1 : 1;
    const pneu = (b: number, z: number) => faixa([noChao(f, (sinal * (b + ficha.larguraPneu)) / 2, z)], c, -s)[0];
    const pneus = [pneu(ficha.bitolaDianteira, e), pneu(ficha.bitolaTraseira, -e)];
    ate = Math.max(0, (sinal < 0 ? Math.max(...pneus) - vd : ve - Math.min(...pneus)) * 100);
  }
  return {
    dentro: Object.values(sobra).every((x) => x > -3), perto: ao > vt && ao < vf && lado > vd && lado < ve,
    invertido, angulo: Math.abs(torto), guia: ate, desvio: Math.abs(sobra.frente - sobra.tras), torto, sobra,
  };
}

/** Vaga de rua apertada, entre dois carros: conta ficar no meio deles. */
export const centralizar = (m: Missao, e: Encaixe): boolean => m.entrada === 'paralela' && e.sobra.frente + e.sobra.tras < 200 && e.desvio > 50;

export const ANGULO_ACEITO = 6;

/** Tudo que se sabe da missão na hora em que o carro ficou parado. */
export interface Feito {
  encaixe: Encaixe;
  lugar: Lugar;
  tempo: number;
  toques: number;
  manobras: number;
  /** Quanto o carro voltou ao sair na ladeira, em cm. */
  recuo: number | null;
  /** Fez a parada obrigatória; nulo se a missão não tem. */
  parou: boolean | null;
  /** Deu seta para o lado da vaga antes de entrar; nulo se a missão não pede. */
  seta: boolean | null;
}

export interface Resultado extends Feito {
  estrelas: 1 | 2 | 3;
  /** De 0 a 100: desempata duas vagas com as mesmas estrelas. */
  nota: number;
  /** O que faltou para a próxima estrela. */
  dica: string;
}

/** Pontos que se perde por esquecer a seta. Só pontos: a estrela fica. */
export const PONTOS_SETA = 5;

/** Cada descuido desconta um pouco, com teto, para a nota não zerar por uma coisa só. */
function darNota(m: Missao, f: Feito): number {
  const ate = (teto: number, v: number) => Math.min(teto, Math.max(0, v));
  const perdeu = ate(60, f.toques * 20) + (f.lugar.passagem === 'livre' ? 0 : 15) + (f.lugar.calcada ? 0 : 10) + ate(25, (f.tempo - m.tempoBom) / 3)
    + (f.parou === false ? 15 : 0) + ate(10, ((f.recuo ?? 0) - 10) * 0.25) + (f.seta === false ? PONTOS_SETA : 0);
  return Math.round(100 - ate(100, perdeu));
}

/**
 * Vale o que os outros sentiriam: não encostar em nada, não atrapalhar quem passa e não demorar.
 * De frente, de ré, em duas ou em dez manobras, tanto faz.
 */
export function pontuar(m: Missao, f: Feito): Resultado {
  const faltas2: string[] = [];
  const faltas3: string[] = [];
  if (f.toques > 0) (f.toques > 2 ? faltas2 : faltas3).push('não encoste em nada');
  if (f.lugar.passagem !== 'livre') faltas3.push('deixe mais espaço para os outros carros passarem');
  if (!f.lugar.calcada) faltas3.push('deixe a calçada livre para quem anda a pé');
  if (f.parou === false) faltas3.push('pare na faixa amarela antes de subir');
  if (f.tempo > m.tempoBom * 2) faltas2.push(`termine em até ${Math.round(m.tempoBom * 2)} s`);
  else if (f.tempo > m.tempoBom) faltas3.push(`termine em até ${m.tempoBom} s`);
  const estrelas = faltas2.length > 0 ? 1 : faltas3.length > 0 ? 2 : 3;
  // a seta tira ponto, não estrela: só entra na dica quando não falta coisa maior
  const dica = [...faltas2, ...faltas3, ...(f.seta === false ? ['ligue a seta antes de entrar na vaga'] : [])].slice(0, 2).join(' e ');
  return { ...f, estrelas, nota: darNota(m, f), dica };
}
