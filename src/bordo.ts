import { type InstancedMesh, type Object3D, Vector3 } from 'three';
import type { FichaCarro, ModeloCarro } from './carros';
import type { Cenario } from './cenario';
import { descartarGeometrias } from './cenario/carros';
import { PareAqui, VagaNoChao } from './cenario/vaga';
import type { FotoCarro } from './fisica/carro';
import { pontas } from './fisica/forma';
import type { Jolt } from './fisica/jolt';
import { carroDe } from './garagem/catalogo';
import { type CarroMontado, montarCarro } from './garagem/modelos';
import type { Ajustes, Opcoes } from './jogo/ajustes';
import type { Arredores } from './jogo/arredores';
import { planejar } from './jogo/manobra';
import type { Palco } from './jogo/palco';
import { Partida } from './jogo/partida';
import { SensorEstacionamento } from './jogo/sensor';
import { sombrasDosParados } from './tela/contato';
import type { Fundo } from './tela/fundo';
import { Minimapa } from './tela/minimapa';
import { VisaoPneus } from './tela/pneus';
import { Retrovisores } from './tela/retrovisores';

/** As marcas no chão de uma missão. Numa missão livre não há lugar marcado, e nada é pintado. */
export interface VagaDesenhada {
  vaga: VagaNoChao | null;
  parada: VagaNoChao | null;
  pare: PareAqui | null;
}

/** O carro em que se dirige e tudo que é feito na medida dele: física, missões, espelhos e mapas. Trocar de carro é trocar de bordo. O carro já precisa ter passado por `carregarCarro`. */
export class Bordo {
  readonly ficha: FichaCarro;
  readonly montado: CarroMontado;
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
  /** O que é só deste bordo: some da placa junto com ele. */
  private readonly marcas: Object3D[];
  private readonly pecas: Object3D[];
  private readonly sombras: InstancedMesh;

  constructor(J: Jolt, private readonly cenario: Cenario, fundo: Fundo, id: string, palco: Palco, ajustes: Ajustes, cambio: Opcoes['cambio'], exemplar?: string) {
    this.montado = montarCarro(carroDe(id), exemplar);
    const { ficha, modelo } = this.montado;
    this.ficha = ficha;
    this.modelo = modelo;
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
    this.marcas = this.vagas.flatMap((v) => [v.vaga, v.pare, v.parada].flatMap((o) => (o ? [o.grupo] : [])));
    this.pecas = [grupo, (this.sombras = sombrasDosParados(this.partida.obstaculos)), ...this.marcas];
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
    this.marcas.forEach(descartarGeometrias);
    this.sombras.dispose();
    this.espelhos.destruir();
    this.partida.destruir();
  }
}
