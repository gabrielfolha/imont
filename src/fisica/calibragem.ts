import { limitar } from './matematica';

/** O que a pressão muda no pneu. Tudo vale 1 na pressão recomendada. */
export interface EfeitoPressao {
  /** Dureza para cima e para baixo. */
  dureza: number;
  /** Firmeza de lado e de comprido: pneu murcho demora a responder ao volante. */
  firmeza: number;
  atrito: number;
  /** Resistência ao rolamento. */
  rolagem: number;
  /** Quanto afunda no chão mole: murcho pisa mais largo. */
  afunda: number;
}

/** `relacao` é a pressão de agora dividida pela recomendada: 1 é certo, 0,5 é murcho, 1,4 é cheio demais. */
export function efeitoPressao(relacao: number): EfeitoPressao {
  const p = limitar(relacao, 0.05, 2);
  const murcho = Math.max(0, 1 - p);
  const vazio = Math.max(0, 0.5 - p);
  const cheio = Math.max(0, p - 1);
  return {
    dureza: 0.15 + 0.85 * p,
    firmeza: 0.4 + 0.6 * Math.min(p, 1.2),
    atrito: 1 - 0.18 * murcho * murcho - 0.14 * cheio,
    rolagem: p ** -0.5 + 14 * vazio * vazio,
    afunda: limitar(0.45 + 0.55 * p, 0.45, 1.2),
  };
}
