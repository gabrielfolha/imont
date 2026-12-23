import type { V3 } from '../../fisica/matematica';
import type { Aparencia } from '../aparencia';
import { CAMPOS, type Campo, JUNTAS, type Junta } from './juntas';

/** Quanto de cada variação entra no corpo desta pessoa. */
export function receita(a: Aparencia): [Campo, number][] {
  const m = a.silhueta === 'm';
  const s = m ? 'h' : 'm';
  const [gordo, magro] = [Math.max(0, a.peso), Math.max(0, -a.peso)];
  const velho = { jovem: 0, adulto: 0.24, idoso: 0.66 }[a.idade];
  const l: [string, number][] = [
    ['Afro', a.tracos[0]], ['Asia', a.tracos[1]], ['Velho', velho],
    ['Gordo', gordo * 0.85], ['Magro', magro * 0.8], ['Forte', Math.max(0, a.musculo) * 0.8], ['Mole', Math.max(0, -a.musculo)],
  ];
  return [['hBase', 1], ...(m ? [] : ([['mBase', 1]] as [Campo, number][])), ...l.filter((x) => x[1] > 0.001).map(([n, w]): [Campo, number] => [`${s}${n}` as Campo, w])];
}

/** Onde fica cada junta deste corpo, em metros, antes da altura da pessoa. Conta linear, sem a malha. */
export function juntasDaForma(r: readonly (readonly [Campo, number])[]): Record<Junta, V3> {
  const soma = new Float64Array(JUNTAS.length * 3);
  for (const [campo, w] of r) CAMPOS[campo].forEach((x, i) => (soma[i]! += x * w));
  return Object.fromEntries(JUNTAS.map((n, i) => [n, [soma[i * 3]!, soma[i * 3 + 1]!, soma[i * 3 + 2]!]])) as unknown as Record<Junta, V3>;
}
