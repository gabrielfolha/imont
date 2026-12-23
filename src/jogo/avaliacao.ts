import type { FichaCarro } from '../carros';
import { contorno } from '../fisica/forma';
import type { FotoCarro } from '../fisica/carro';
import { rumoDe } from '../fisica/matematica';
import type { Missao, Vaga } from '../mapa/missoes';
import { type Ponto, cantosDaVaga, menorAngulo } from './via';

export interface Encaixe {
  /** Todo o carro dentro das linhas. */
  dentro: boolean;
  /** Pelo menos o meio do carro dentro. */
  perto: boolean;
  /** Erro de ângulo em graus. */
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

export function medir(f: FotoCarro, ficha: FichaCarro, v: Vaga, rumo: number, guia: Missao['guia']): Encaixe {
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
  if (guia !== null) {
    // a linha da vaga do lado da guia é a própria guia; conta o pneu mais longe dela
    const e = ficha.entreEixos / 2;
    const sinal = guia === 'direita' ? -1 : 1;
    const pneu = (b: number, z: number) => faixa([noChao(f, (sinal * (b + ficha.larguraPneu)) / 2, z)], c, -s)[0];
    const pneus = [pneu(ficha.bitolaDianteira, e), pneu(ficha.bitolaTraseira, -e)];
    ate = Math.max(0, (sinal < 0 ? Math.max(...pneus) - vd : ve - Math.min(...pneus)) * 100);
  }
  return {
    dentro: Object.values(sobra).every((x) => x > -3), perto: ao > vt && ao < vf && lado > vd && lado < ve,
    angulo: Math.abs(torto), guia: ate, desvio: Math.abs(sobra.frente - sobra.tras), torto, sobra,
  };
}

/** Vaga de rua apertada, entre dois carros: conta ficar no meio deles. */
export const centralizar = (m: Missao, e: Encaixe): boolean => m.entrada === 'paralela' && e.sobra.frente + e.sobra.tras < 200 && e.desvio > 50;

export const ANGULO_ACEITO = 6;

export interface Resultado {
  estrelas: 1 | 2 | 3;
  tempo: number;
  toques: number;
  manobras: number;
  encaixe: Encaixe;
  /** Quanto o carro voltou ao sair na ladeira, em cm. */
  recuo: number | null;
  /** O que faltou para a próxima estrela. */
  dica: string;
}

/** Terminar vale 1 estrela. A segunda pede limpeza; a terceira pede capricho de verdade. */
export function pontuar(m: Missao, e: Encaixe, tempo: number, toques: number, manobras: number, recuo: number | null): Resultado {
  const faltas2: string[] = [];
  const faltas3: string[] = [];
  if (toques > 0) (toques > 2 ? faltas2 : faltas3).push('não encoste em nada');
  if (e.angulo > 3.5) faltas2.push('deixe o carro mais reto');
  else if (e.angulo > 1.5) faltas3.push('ângulo de até 1,5°');
  if (e.guia !== null && e.guia > 45) faltas2.push('chegue mais perto da guia');
  else if (e.guia !== null && e.guia > 25) faltas3.push('pneus a até 25 cm da guia');
  if (recuo !== null && recuo > 40) faltas2.push('saia na ladeira sem deixar voltar');
  else if (recuo !== null && recuo > 8) faltas3.push('recuo de até 8 cm na ladeira');
  if (centralizar(m, e)) faltas3.push('centralize entre os dois carros');
  if (tempo > m.tempoBom * 1.8) faltas2.push(`termine em até ${Math.round(m.tempoBom * 1.8)} s`);
  else if (tempo > m.tempoBom) faltas3.push(`termine em até ${m.tempoBom} s`);
  if (manobras > m.manobrasBoas) faltas3.push(`até ${m.manobrasBoas} manobras`);
  const estrelas = faltas2.length > 0 ? 1 : faltas3.length > 0 ? 2 : 3;
  const dica = [...faltas2, ...faltas3].slice(0, 2).join(' e ');
  return { estrelas, tempo, toques, manobras, encaixe: e, recuo, dica };
}
