import type { FichaCarro } from '../carros';
import { contorno } from '../fisica/forma';
import type { FotoCarro } from '../fisica/carro';
import { rumoDe } from '../fisica/matematica';
import type { Missao, Vaga } from '../mapa/missoes';
import { RUA } from '../mapa/rua';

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
}

const noChao = (f: FotoCarro, x: number, z: number): [number, number] => {
  const a = rumoDe(f.rot);
  return [f.pos[0] + x * Math.cos(a) + z * Math.sin(a), f.pos[2] - x * Math.sin(a) + z * Math.cos(a)];
};

const dentroDe = (v: Vaga, x: number, z: number, folga = 0): boolean => x > v.x0 - folga && x < v.x1 + folga && z > v.z0 - folga && z < v.z1 + folga;

export function medir(f: FotoCarro, ficha: FichaCarro, v: Vaga, rumo: number, comGuia: boolean): Encaixe {
  const cantos = contorno(ficha).map(([x, z]) => noChao(f, x, z));
  const erro = rumoDe(f.rot) - rumo;
  const angulo = Math.abs(Math.atan2(Math.sin(erro), Math.cos(erro))) * (180 / Math.PI);
  const meio = noChao(f, 0, 0);
  const xs = cantos.map((c) => c[0]);
  const zs = cantos.map((c) => c[1]);
  const deLado = Math.abs(Math.sin(rumo)) > 0.7;
  const desvio = deLado ? Math.min(...xs) - v.x0 - (v.x1 - Math.max(...xs)) : Math.min(...zs) - v.z0 - (v.z1 - Math.max(...zs));
  let guia: number | null = null;
  if (comGuia) {
    const e = ficha.entreEixos / 2;
    const pneu = (b: number) => -(b + ficha.larguraPneu) / 2;
    const frente = noChao(f, pneu(ficha.bitolaDianteira), e)[0];
    const tras = noChao(f, pneu(ficha.bitolaTraseira), -e)[0];
    guia = Math.max(0, (Math.max(frente, tras) + RUA.meiaLargura) * 100);
  }
  return { dentro: cantos.every(([x, z]) => dentroDe(v, x, z, 0.03)), perto: dentroDe(v, ...meio), angulo, guia, desvio: Math.abs(desvio) * 100 };
}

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
  if (m.id === 'baliza' && e.desvio > 50) faltas3.push('centralize entre os dois carros');
  if (tempo > m.tempoBom * 1.8) faltas2.push(`termine em até ${Math.round(m.tempoBom * 1.8)} s`);
  else if (tempo > m.tempoBom) faltas3.push(`termine em até ${m.tempoBom} s`);
  if (manobras > m.manobrasBoas) faltas3.push(`até ${m.manobrasBoas} manobras`);
  const estrelas = faltas2.length > 0 ? 1 : faltas3.length > 0 ? 2 : 3;
  const dica = [...faltas2, ...faltas3].slice(0, 2).join(' e ');
  return { estrelas, tempo, toques, manobras, encaixe: e, recuo, dica };
}
