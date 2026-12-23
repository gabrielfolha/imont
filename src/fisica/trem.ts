import { limitar, rumoA } from './matematica';

export type MarchaManual = '1' | '2' | '3' | '4' | '5';
export type Marcha = 'P' | 'R' | 'N' | 'D' | MarchaManual;

export interface AjustesTrem {
  /** Multiplica a força do motor. */
  acelerador: number;
  /** Multiplica a força do freio. */
  freio: number;
  /** Velocidade de marcha lenta no plano, em km/h. */
  marchaLenta: number;
}

const FORCA_MAXIMA = 3100;
const FORCA_ARRANQUE_LENTA = 640;
const FREIO_MOTOR = -170;
const LIMITE_FRENTE = 40 / 3.6;
const LIMITE_RE = 16 / 3.6;
export const RESISTENCIA_ROLAGEM = 0.013;

/** Rotação do motor por m/s em cada marcha do câmbio manual (relação total sobre o raio da roda). */
const GIRO_POR_VELOCIDADE: Record<MarchaManual | 'R', number> = { R: 610, 1: 640, 2: 345, 3: 226, 4: 162, 5: 128 };
export const ROTACAO = { lenta: 850, corte: 6000 } as const;
/** Força na roda com torque cheio em primeira; as outras marchas diminuem na proporção. */
const FORCA_PRIMEIRA = 3700;

/** Força que puxa o carro sozinho com o pé fora dos pedais, sumindo perto da velocidade de marcha lenta. */
function puxaSozinho(v: number, alvo: number, massa: number, forca: number, minimo: number): number {
  if (alvo <= 0) return 0;
  const atrito = RESISTENCIA_ROLAGEM * massa * 9.81;
  return limitar(atrito + ((forca - atrito) * (alvo - v)) / alvo, minimo, forca);
}

/**
 * Força que o motor quer fazer nas rodas (N, positiva = empurra no sentido da marcha).
 * Imita um automático com conversor de torque.
 */
export function forcaAutomatico(v: number, acelerador: number, massa: number, re: boolean, a: AjustesTrem): number {
  const lenta = puxaSozinho(v, a.marchaLenta / 3.6, massa, FORCA_ARRANQUE_LENTA, FREIO_MOTOR);
  if (acelerador <= 0.02) return lenta;
  const corte = limitar(((re ? LIMITE_RE : LIMITE_FRENTE) - v) / 1.2, 0, 1);
  return Math.max(lenta, 0) + acelerador ** 1.35 * FORCA_MAXIMA * a.acelerador * corte;
}

/** Torque do motor em fração do máximo: fraco embaixo, cheio no meio, caindo no alto. */
export function curvaTorque(rpm: number): number {
  const x = rpm / 1000;
  if (x < 3) return 0.42 + 0.58 * limitar((x - 0.8) / 2.2, 0, 1) ** 0.8;
  return limitar(1 - 0.05 * (x - 3) ** 1.6, 0, 1);
}

/**
 * Câmbio manual com embreagem automática. Marcha alta em baixa rotação dá pouca força;
 * marcha baixa em alta rotação segura o carro; no limite de giro o motor corta.
 */
export function forcaManual(marcha: MarchaManual | 'R', v: number, acelerador: number, massa: number, a: AjustesTrem): number {
  const relacao = GIRO_POR_VELOCIDADE[marcha];
  const reducao = relacao / GIRO_POR_VELOCIDADE[1];
  const giroRodas = v * relacao;
  const alvoLenta = (ROTACAO.lenta / relacao) * (a.marchaLenta / 6);
  const lenta = puxaSozinho(v, alvoLenta, massa, FORCA_ARRANQUE_LENTA * reducao, 0);
  const forcaCheia = FORCA_PRIMEIRA * reducao;
  // freio-motor cresce com a rotação e com a redução da marcha
  const segura = giroRodas > ROTACAO.lenta ? -(0.05 + 0.33 * limitar(giroRodas / ROTACAO.corte, 0, 1.6)) * forcaCheia : 0;
  if (acelerador <= 0.02) return lenta + segura;
  if (giroRodas > ROTACAO.corte) return segura * 0.6;
  // abaixo da lenta a embreagem patina e o motor trabalha um pouco acima da lenta
  const rpm = Math.max(giroRodas, ROTACAO.lenta + acelerador * 500);
  return Math.max(lenta, 0) + segura * (1 - acelerador) + acelerador ** 1.35 * curvaTorque(rpm) * forcaCheia * a.acelerador;
}

/** Motor + câmbio: atraso da força, troca de marcha e rotação para o som. */
export class TremDeForca {
  private forca = 0;
  rpm: number = ROTACAO.lenta;

  passo(marcha: Marcha, acelerador: number, v: number, massa: number, a: AjustesTrem, dt: number): number {
    const manual = marcha >= '1' && marcha <= '5';
    const sentido = marcha === 'R' ? -1 : marcha === 'D' || manual ? 1 : 0;
    let alvo = 0;
    if (manual) alvo = forcaManual(marcha as MarchaManual, v, acelerador, massa, a);
    else if (sentido !== 0) alvo = sentido * forcaAutomatico(v * sentido, acelerador, massa, marcha === 'R', a);
    // a força chega em rampa: é isso que tira o tranco ao engatar e ao sair
    const passo = (Math.abs(alvo) < Math.abs(this.forca) ? 9000 : 5200) * dt;
    this.forca = rumoA(this.forca, alvo, passo);
    this.rpm += (this.rotacao(marcha, manual, acelerador, v) - this.rpm) * (1 - Math.exp(-dt / 0.16));
    return this.forca;
  }

  private rotacao(marcha: Marcha, manual: boolean, acelerador: number, v: number): number {
    if (manual) return limitar(v * GIRO_POR_VELOCIDADE[marcha as MarchaManual], ROTACAO.lenta + acelerador * 500, 6600);
    if (marcha === 'N' || marcha === 'P') return ROTACAO.lenta + acelerador * 3400;
    return Math.max(ROTACAO.lenta + Math.min(Math.abs(v), 12) * 165, ROTACAO.lenta + acelerador * 1500);
  }

  zerar(): void {
    this.forca = 0;
    this.rpm = ROTACAO.lenta;
  }
}
