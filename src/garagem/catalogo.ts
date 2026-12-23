import { type FabricaCarro, type FichaCarro, type ItemGaragem, carros } from '../carros';
import { type Conjunto, conjuntos } from '../carros/conjuntos';

/** O que a pasta de um carro entrega: `src/carros/<id>/index.ts`. */
export interface ModuloCarro extends ItemGaragem {
  /** Versão leve, para o carro parado na rua. */
  criarEstacionado?: FabricaCarro;
}

/** Um carro que se pode escolher. O modelo só é baixado quando alguém o escolhe. */
export interface CarroDaGaragem {
  id: string;
  nome: string;
  ficha: FichaCarro;
  carregar(): Promise<ModuloCarro>;
}

/** A ficha com o motor, o câmbio e a tração do conjunto de mesmo id, se houver. */
export const equipar = (f: FichaCarro): FichaCarro => ({ ...f, ...(conjuntos as Record<string, Conjunto | undefined>)[f.id] });

const pasta = (caminho: string) => caminho.split('/').at(-2)!;
/** Só anda no trânsito: não é de quem joga. */
const DO_TRANSITO = new Set(['onibus']);

/** `prontos` já vieram com o jogo; `modulos` e `fichas` são as pastas dos outros, pelo caminho do arquivo. Pasta sem `ficha.ts` é carro em obra, e fica fora. */
export function montarCatalogo(prontos: readonly ItemGaragem[], modulos: Record<string, () => Promise<ModuloCarro>>, fichas: Record<string, Record<string, unknown>>): CarroDaGaragem[] {
  const ficha = new Map(Object.entries(fichas).map(([c, m]) => [pasta(c), Object.values(m).find((v) => (v as FichaCarro | undefined)?.id === pasta(c)) as FichaCarro | undefined]));
  const lista = prontos.map((item): CarroDaGaragem => {
    const f = equipar(item.ficha);
    return { id: f.id, nome: f.nome, ficha: f, carregar: () => Promise.resolve({ ...item, ficha: f }) };
  });
  for (const [caminho, baixar] of Object.entries(modulos)) {
    const id = pasta(caminho);
    const bruta = ficha.get(id);
    if (!bruta || DO_TRANSITO.has(id) || lista.some((c) => c.id === id)) continue;
    const f = equipar(bruta);
    lista.push({ id, nome: f.nome, ficha: f, carregar: async () => {
      const { criar, criarEstacionado } = await baixar();
      return { criar, criarEstacionado, ficha: f };
    } });
  }
  return lista;
}

/** Pôr um carro novo na garagem é criar a pasta dele, com `index.ts` e `ficha.ts`: nada aqui muda. */
export const catalogo: readonly CarroDaGaragem[] = montarCatalogo(
  carros,
  import.meta.glob<ModuloCarro>(['../carros/*/index.ts', '!../carros/rodas/index.ts']),
  import.meta.glob<Record<string, unknown>>('../carros/*/ficha.ts', { eager: true }),
);

const baixados = new Map<string, ModuloCarro>();

/** O carro com esse id ou, se ele não existe mais, o primeiro da garagem. */
export async function carregarCarro(id: string): Promise<ModuloCarro> {
  const c = catalogo.find((x) => x.id === id) ?? catalogo[0]!;
  let m = baixados.get(c.id);
  if (!m) baixados.set(c.id, (m = await c.carregar()));
  return m;
}

/** O que já foi baixado deste carro. */
export const baixado = (id: string): ModuloCarro | undefined => baixados.get(id);

/** O mesmo, sem esperar: só vale para carro que já passou por `carregarCarro`. */
export const carroDe = (id: string): ItemGaragem => baixados.get(id) ?? carros.find((c) => c.ficha.id === id) ?? carros[0]!;
