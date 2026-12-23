import type { Tracao } from '../carros/tipos';
import type { SaidaPneu } from './pneu';

/** Parte da força do motor que vai para cada eixo. */
export function forcaPorEixo(tracao: Tracao, divisaoFrente = 0.5): { dianteiro: number; traseiro: number } {
  const dianteiro = tracao === 'dianteira' ? 1 : tracao === 'traseira' ? 0 : divisaoFrente;
  return { dianteiro, traseiro: 1 - dianteiro };
}

/** Como uma roda responde neste passo a um torque do motor. */
export type Roda = (torque: number) => SaidaPneu;

/**
 * Acha o torque que uma trava precisa passar do lado que gira mais para o que gira menos, para os
 * dois girarem juntos. Se precisar de mais que `limite`, a trava escorrega e passa só o limite.
 */
export function travar<T>(limite: number, comTorque: (passado: number) => { sobra: number; saida: T }): T {
  let perto = { t: 0, ...comTorque(0) };
  if (limite <= 0 || Math.abs(perto.sobra) < 1e-4) return perto.saida;
  const t = limite * Math.sign(perto.sobra);
  let longe = { t, ...comTorque(t) };
  if (longe.sobra * perto.sobra > 0) return longe.saida;
  // corta o intervalo onde a sobra muda de sinal; cada ponta parada vale menos na próxima (Illinois)
  let [pesoPerto, pesoLonge] = [1, 1];
  for (let i = 0; i < 24; i++) {
    const [a, b] = [perto.sobra * pesoPerto, longe.sobra * pesoLonge];
    const meio = (perto.t * b - longe.t * a) / (b - a);
    const m = { t: meio, ...comTorque(meio) };
    if (Math.abs(m.sobra) < 1e-3) return m.saida;
    if (m.sobra * perto.sobra > 0) {
      perto = m;
      pesoPerto = 1;
      pesoLonge /= 2;
    } else {
      longe = m;
      pesoLonge = 1;
      pesoPerto /= 2;
    }
  }
  return perto.saida;
}

/** Diferencial de um eixo: aberto divide sempre ao meio; `trava` é quanto torque ele passa de um lado ao outro. */
export function eixo(esquerda: Roda, direita: Roda, torque: number, trava: number): [SaidaPneu, SaidaPneu] {
  return travar(trava, (t) => {
    const saida: [SaidaPneu, SaidaPneu] = [esquerda(torque / 2 - t), direita(torque / 2 + t)];
    return { sobra: saida[0].omega - saida[1].omega, saida };
  });
}
