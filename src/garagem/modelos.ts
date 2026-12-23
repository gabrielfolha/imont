import { Mesh, type MeshPhysicalMaterial } from 'three';
import { type FichaCarro, type ItemGaragem, type ModeloCarro, rodas } from '../carros';
import { geometriaRoda } from '../carros/rodas';
import type { Visual } from './visual';

/** Um carro montado, com o visual com que saiu de fábrica. */
export interface CarroMontado {
  ficha: FichaCarro;
  modelo: ModeloCarro;
  fabrica: Required<Visual>;
}

/** Modelos já montados: voltar a um carro não monta de novo. */
const prontos = new Map<string, CarroMontado>();

/** Lê a pintura e a roda no próprio modelo, que ainda ninguém mudou. */
function visualDeFabrica({ grupo, rodas: r }: ModeloCarro, ficha: FichaCarro): Required<Visual> {
  const tinta = (grupo.getObjectByName('pintura') as Mesh).material as MeshPhysicalMaterial;
  const geometria = (r.de.children[0] as Mesh).geometry;
  return {
    cor: `#${tinta.color.getHexString()}`,
    acabamento: tinta.clearcoat === 0 ? 'fosco' : tinta.metalness > 0.3 ? 'metalico' : 'solido',
    roda: (rodas.find((d) => geometriaRoda(d.id, ficha.raioRoda, ficha.larguraPneu) === geometria) ?? rodas[0]!).id,
  };
}

/** Monta o carro na primeira vez e devolve sempre o mesmo depois. Outro `exemplar` é outra lataria, com a pintura dela. */
export function montarCarro({ ficha, criar }: ItemGaragem, exemplar = ''): CarroMontado {
  const chave = ficha.id + exemplar;
  let c = prontos.get(chave);
  if (!c) {
    const modelo = criar(ficha);
    modelo.grupo.traverse((o) => (o.castShadow = true));
    prontos.set(chave, (c = { ficha, modelo, fabrica: visualDeFabrica(modelo, ficha) }));
  }
  return c;
}

export function vestir({ modelo, fabrica }: CarroMontado, v: Visual = {}): void {
  modelo.definirCor(v.cor ?? fabrica.cor, v.acabamento ?? fabrica.acabamento);
  modelo.definirRoda(v.roda ?? fabrica.roda);
}
