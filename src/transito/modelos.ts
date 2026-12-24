import { type FabricaCarro, carros, criarHatch91Estacionado, criarLumiar4Estacionado } from '../carros';
import { carregarCarro, catalogo } from '../garagem/catalogo';
import { criarComPortas, criarComPortasAosPoucos } from '../carros/onibus';
import { respirar } from '../tela/carregando';
import type { Servico } from '../vida/servicos';
import type { ModeloDaRua } from './desenho';

const PRONTOS: Record<string, FabricaCarro> = { hatch91: criarHatch91Estacionado, lumiar4: criarLumiar4Estacionado };

/** Os carros da garagem que têm versão leve: os que já vieram com o jogo e, com `todos`, os que ainda precisam baixar. */
export async function modelosDaRua(todos = true): Promise<ModeloDaRua[]> {
  const lista: ModeloDaRua[] = carros.flatMap(({ ficha }) => (PRONTOS[ficha.id] ? [{ ficha, leve: PRONTOS[ficha.id]! }] : []));
  if (!todos) return lista;
  for (const c of catalogo) {
    if (PRONTOS[c.id]) continue;
    const { criarEstacionado } = await carregarCarro(c.id);
    if (criarEstacionado) lista.push({ ficha: c.ficha, leve: criarEstacionado });
  }
  return lista;
}

/** Os que já foram montados uma vez: montar outro igual quase não custa. */
const montados = new Set<string>();
export const jaMontado = ({ ficha }: ModeloDaRua): boolean => montados.has(ficha.id);
export function montarLeve({ ficha, leve }: ModeloDaRua): void {
  leve(ficha);
  montados.add(ficha.id);
}

let onibus: ReturnType<typeof criarComPortas> | null = null;

/** O ônibus da cidade, que é um só. */
export function* onibusDaRua(): Servico<NonNullable<typeof onibus>> {
  return (onibus ??= yield* criarComPortasAosPoucos());
}

/** Monta o ônibus e as versões leves uma por vez enquanto `sobra` tempo, primeiro as que vieram com o jogo. Montada uma vez, a versão fica pronta para quem a pedir. */
export async function montarLeves(sobra: () => boolean = () => true): Promise<void> {
  for (const todos of [false, true]) {
    for (const q of await modelosDaRua(todos)) {
      if (jaMontado(q)) continue;
      await respirar();
      if (!sobra()) return;
      montarLeve(q);
    }
  }
  for (const _ of onibusDaRua()) {
    await respirar();
    if (!sobra()) return;
  }
}
