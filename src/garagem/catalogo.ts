import { type FabricaCarro, type FichaCarro, type ItemGaragem, carros } from '../carros';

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

const pasta = (caminho: string) => caminho.split('/').at(-2)!;

/** `prontos` já vieram com o jogo; `modulos` e `fichas` são as pastas dos outros, pelo caminho do arquivo. Pasta sem `ficha.ts` é carro em obra, e fica fora. */
export function montarCatalogo(prontos: readonly ItemGaragem[], modulos: Record<string, () => Promise<ModuloCarro>>, fichas: Record<string, Record<string, unknown>>): CarroDaGaragem[] {
  const ficha = new Map(Object.entries(fichas).map(([c, m]) => [pasta(c), Object.values(m).find((v) => (v as FichaCarro | undefined)?.id === pasta(c)) as FichaCarro | undefined]));
  const lista = prontos.map((item): CarroDaGaragem => ({ id: item.ficha.id, nome: item.ficha.nome, ficha: item.ficha, carregar: () => Promise.resolve(item) }));
  for (const [caminho, baixar] of Object.entries(modulos)) {
    const id = pasta(caminho);
    const f = ficha.get(id);
    if (f && !lista.some((c) => c.id === id)) lista.push({ id, nome: f.nome, ficha: f, carregar: baixar });
  }
  return lista;
}

/** Pôr um carro novo na garagem é criar a pasta dele, com `index.ts` e `ficha.ts`: nada aqui muda. O ônibus é só do trânsito. */
export const catalogo: readonly CarroDaGaragem[] = montarCatalogo(
  carros,
  import.meta.glob<ModuloCarro>(['../carros/*/index.ts', '!../carros/rodas/index.ts', '!../carros/onibus/index.ts']),
  import.meta.glob<Record<string, unknown>>(['../carros/*/ficha.ts', '!../carros/onibus/ficha.ts'], { eager: true }),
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
