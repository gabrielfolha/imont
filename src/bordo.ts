import { type Object3D, Vector3 } from 'three';
import { type FichaCarro, type ItemGaragem, type ModeloCarro, carros } from './carros';
import type { Cenario } from './cenario';
import { PareAqui, VagaNoChao } from './cenario/vaga';
import type { FotoCarro } from './fisica/carro';
import { pontas } from './fisica/forma';
import type { Jolt } from './fisica/jolt';
import type { Ajustes, Opcoes } from './jogo/ajustes';
import type { Arredores } from './jogo/arredores';
import { planejar } from './jogo/manobra';
import type { Palco } from './jogo/palco';
import { Partida } from './jogo/partida';
import { SensorEstacionamento } from './jogo/sensor';
import type { Fundo } from './tela/fundo';
import { Minimapa } from './tela/minimapa';
import { VisaoPneus } from './tela/pneus';
import { Retrovisores } from './tela/retrovisores';

/** O carro com esse id ou, se ele não existe mais, o primeiro da garagem. */
export const carroDe = (id: string): ItemGaragem => carros.find((c) => c.ficha.id === id) ?? carros[0]!;

/** Modelos já montados: voltar a um carro não monta de novo. */
const prontos = new Map<string, ModeloCarro>();

/** Com `cor`, é o carro de um cliente: outro exemplar, para a pintura não passar para o carro do jogador. */
function modeloDe({ ficha, criar }: ItemGaragem, cor?: string): ModeloCarro {
  const chave = cor === undefined ? ficha.id : `${ficha.id}:cliente`;
  let m = prontos.get(chave);
  if (!m) {
    m = criar(ficha);
    m.grupo.traverse((o) => (o.castShadow = true));
    prontos.set(chave, m);
  }
  if (cor !== undefined) m.definirCor(cor);
  return m;
}

/** As marcas no chão de uma missão. Numa missão livre não há lugar marcado, e nada é pintado. */
export interface VagaDesenhada {
  vaga: VagaNoChao | null;
  parada: VagaNoChao | null;
  pare: PareAqui | null;
}

/** O carro em que se dirige e tudo que é feito na medida dele: física, missões, espelhos e mapas. Trocar de carro é trocar de bordo. */
export class Bordo {
  readonly ficha: FichaCarro;
  readonly modelo: ModeloCarro;
  readonly partida: Partida;
  readonly espelhos: Retrovisores;
  readonly minimapa: Minimapa;
  readonly pneus: VisaoPneus;
  readonly sensor: SensorEstacionamento;
  readonly vagas: VagaDesenhada[];
  /** O espaço em volta do carro na última medida. */
  arredores: Arredores | null = null;
  private vez = 0;
  private readonly pecas: Object3D[];

  constructor(J: Jolt, private readonly cenario: Cenario, fundo: Fundo, id: string, palco: Palco, ajustes: Ajustes, cambio: Opcoes['cambio'], cor?: string) {
    const item = carroDe(id);
    const ficha = (this.ficha = item.ficha);
    this.modelo = modeloDe(item, cor);
    const { grupo, retrovisores } = this.modelo;
    // os espelhos são medidos com o carro na origem
    grupo.position.set(0, 0, 0);
    grupo.quaternion.identity();
    grupo.updateMatrixWorld(true);
    this.espelhos = new Retrovisores(this.modelo);
    const pontos = [retrovisores.esquerdo, retrovisores.direito].map((e) => e.getWorldPosition(new Vector3()).toArray());
    this.partida = new Partida(J, ficha, ajustes, cambio, pontos, palco);
    this.minimapa = new Minimapa(fundo, this.partida.obstaculos, ficha);
    this.pneus = new VisaoPneus(fundo, this.partida.sonda, ficha);
    this.sensor = new SensorEstacionamento(ficha);
    const { frente, traseira } = pontas(ficha);
    this.vagas = this.partida.missoes.map((m) => {
      if (m.entrada === 'livre') return { vaga: null, parada: null, pare: null };
      const { via, pare } = planejar(m, ficha);
      const [x, z] = via.noMapa(pare.x, pare.z);
      return {
        vaga: new VagaNoChao(m.vaga, m.rumo),
        parada: m.parada ? new VagaNoChao(m.parada.vaga, 0, '#ffc425') : null,
        pare: new PareAqui(x, z + frente, z + traseira, ficha.largura),
      };
    });
    this.pecas = [grupo, ...this.vagas.flatMap((v) => [v.vaga, v.pare, v.parada].flatMap((o) => (o ? [o.grupo] : [])))];
    cenario.cena.add(...this.pecas);
    cenario.estacionar(this.partida.obstaculos);
  }

  /** Mede o espaço em volta. Meia taxa de quadros basta para os olhos e poupa conta. */
  medir(foto: FotoCarro): Arredores {
    if (this.vez++ % 2 === 0 || !this.arredores) this.arredores = this.partida.sonda.medir(foto);
    return this.arredores;
  }

  /** Mostra só a vaga da missão em curso. */
  mostrarVaga(): void {
    this.vagas.forEach((v, i) => {
      for (const o of [v.vaga, v.parada, v.pare]) if (o) o.grupo.visible = i === this.partida.indice;
    });
  }

  /** Tira o carro da rua e devolve a memória da física e dos espelhos. */
  sair(): void {
    this.cenario.cena.remove(...this.pecas);
    this.espelhos.destruir();
    this.partida.destruir();
  }
}
