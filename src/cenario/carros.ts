import { Group } from 'three';
import { type FabricaCarro, type ModeloCarro, criarHatch91Estacionado, criarLumiar4Estacionado } from '../carros';
import type { FotoCarro } from '../fisica/carro';
import type { CarroDaRua } from '../fisica/frota';
import { baixado, carregarCarro } from '../garagem/catalogo';
import type { Visual } from '../garagem/visual';
import { posicionar } from '../tela/carro';

const PRONTOS: Record<string, FabricaCarro> = { hatch91: criarHatch91Estacionado, lumiar4: criarLumiar4Estacionado };

/** Versão leve do carro com este id, ou o modelo inteiro de quem não tem uma. Nulo enquanto ele não foi baixado. */
function fabricaLeve(id: string): FabricaCarro | null {
  const m = baixado(id);
  return PRONTOS[id] ?? m?.criarEstacionado ?? m?.criar ?? null;
}

interface Leve {
  modelo: ModeloCarro;
  /** A pose que está na tela. */
  foto: FotoCarro | null;
}

/** Os carros em que não há ninguém: cada um com a versão leve do modelo, na cor, na roda e com a placa dele, onde a física o deixou. */
export class CarrosNaRua {
  readonly grupo = new Group();
  private readonly leves = new Map<number, Leve>();
  private readonly pedidos = new Set<string>();

  constructor(private readonly visualDe: (c: CarroDaRua) => Visual) {}

  private criar(c: CarroDaRua): Leve | null {
    const { ficha } = c.carro;
    const fabrica = fabricaLeve(ficha.id);
    if (!fabrica) {
      if (!this.pedidos.has(ficha.id)) void carregarCarro(ficha.id).catch(() => this.pedidos.delete(ficha.id));
      this.pedidos.add(ficha.id);
      return null;
    }
    const modelo = fabrica(ficha);
    const { cor, acabamento, roda } = this.visualDe(c);
    if (cor) modelo.definirCor(cor, acabamento);
    if (roda) modelo.definirRoda(roda);
    modelo.definirPlaca?.(c.identidade.placa);
    modelo.grupo.name = `carro ${c.identidade.placa}`;
    this.grupo.add(modelo.grupo);
    const leve = { modelo, foto: null };
    this.leves.set(c.indice, leve);
    return leve;
  }

  /** O modelo leve deste carro, se ele já apareceu. */
  de(c: CarroDaRua): ModeloCarro | undefined {
    return this.leves.get(c.indice)?.modelo;
  }

  /** Mudou a pintura ou a roda deste carro. */
  refazer(c: CarroDaRua): void {
    const leve = this.leves.get(c.indice);
    if (!leve) return;
    this.grupo.remove(leve.modelo.grupo);
    this.leves.delete(c.indice);
  }

  /** Põe cada um no lugar. `inteiro` é o que está na tela com o modelo completo, e aqui some. */
  atualizar(carros: readonly CarroDaRua[], inteiro: CarroDaRua, foto: (c: CarroDaRua) => FotoCarro): void {
    for (const c of carros) {
      const leve = this.leves.get(c.indice) ?? (c === inteiro ? null : this.criar(c));
      if (!leve) continue;
      leve.modelo.grupo.visible = c !== inteiro;
      if (c === inteiro) continue;
      const agora = foto(c);
      if (agora === leve.foto) continue;
      leve.foto = agora;
      posicionar(leve.modelo, agora, c.carro.pedais.volante * c.carro.geometria.volanteMaximo);
    }
  }
}
