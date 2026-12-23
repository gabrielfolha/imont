import { type Quat, type V3, cruz, deEixos, ponto, soma, somaVezes, sub, tamanho, unitario, vezes } from '../../fisica/matematica';

export const inverso = (q: Quat): Quat => [-q[0], -q[1], -q[2], q[3]];

/**
 * Membro de dois ossos que pende para -Y em repouso (coxa e canela, braço e antebraço).
 * Devolve os giros globais dos dois para a ponta chegar em `alvo`, com a junta do meio apontando para `polo`.
 */
export function dobrar(raiz: V3, alvo: V3, l1: number, l2: number, polo: V3, frente: 1 | -1 = 1): { cima: Quat; baixo: Quat; fim: V3 } {
  let d = sub(alvo, raiz);
  let t = tamanho(d);
  const max = (l1 + l2) * 0.9995;
  const min = Math.abs(l1 - l2) + 0.02;
  if (t < 1e-6) {
    d = [0, -1, 0];
    t = min;
  }
  const dir = vezes(d, 1 / tamanho(d));
  t = Math.min(max, Math.max(min, t));
  const cos = Math.min(1, Math.max(-1, (l1 * l1 + t * t - l2 * l2) / (2 * l1 * t)));
  const sen = Math.sqrt(1 - cos * cos);
  let lado = somaVezes(polo, dir, -ponto(polo, dir));
  if (tamanho(lado) < 1e-4) lado = Math.abs(dir[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0];
  lado = unitario(somaVezes(lado, dir, -ponto(lado, dir)));
  const junta = soma(somaVezes(raiz, dir, l1 * cos), vezes(lado, l1 * sen));
  const fim = somaVezes(raiz, dir, t);
  // o eixo Z do osso acompanha o lado para onde a junta dobra (joelho para a frente, cotovelo para trás)
  const z = vezes(lado, frente);
  return { cima: orientar(sub(raiz, junta), z), baixo: orientar(sub(junta, fim), z), fim };
}

/** Osso com +Y em `y` e a frente o mais perto possível de `z`. */
export function orientar(y: V3, z: V3): Quat {
  const cima = unitario(y);
  let f = somaVezes(z, cima, -ponto(z, cima));
  if (tamanho(f) < 1e-5) f = Math.abs(cima[1]) < 0.9 ? cruz([0, 1, 0], cima) : [0, 0, 1];
  f = unitario(somaVezes(f, cima, -ponto(f, cima)));
  return deEixos(cruz(cima, f), cima, f);
}
