import { type Object3D, Vector3 } from 'three';
import type { FichaCarro, ModeloCarro } from './carros';
import type { Cenario } from './cenario';
import { CarrosNaRua, descartarGeometrias } from './cenario/carros';
import { PareAqui, VagaNoChao } from './cenario/vaga';
import type { FotoCarro } from './fisica/carro';
import type { CarroDaRua } from './fisica/frota';
import { pontas } from './fisica/forma';
import type { Jolt } from './fisica/jolt';
import { carregarCarro, carroDe } from './garagem/catalogo';
import { type CarroMontado, montarCarro, vestir } from './garagem/modelos';
import type { Visual, Visuais } from './garagem/visual';
import type { Ajustes, Opcoes } from './jogo/ajustes';
import type { Arredores } from './jogo/arredores';
import { planejar } from './jogo/manobra';
import type { Palco } from './jogo/palco';
import { DO_JOGADOR, Partida } from './jogo/partida';
import { SensorEstacionamento } from './jogo/sensor';
import { respirar } from './tela/carregando';
import type { Fundo } from './tela/fundo';
import { Minimapa } from './tela/minimapa';
import { olhoDaRe } from './tela/olho-da-re';
import { VisaoPneus } from './tela/pneus';
import { Retrovisores } from './tela/retrovisores';

/** As marcas no chão de uma missão. Numa missão livre não há lugar marcado, e nada é pintado. */
export interface VagaDesenhada {
  vaga: VagaNoChao | null;
  parada: VagaNoChao | null;
  pare: PareAqui | null;
}

/**
 * O carro em que se dirige e tudo que é feito na medida dele: modelo inteiro, espelhos e mapas. A física e as vagas são
 * da missão, na medida do carro escolhido na garagem, e não mudam quando o jogador assume outro no meio da rua. O carro
 * da garagem já precisa ter passado por `carregarCarro`.
 */
export class Bordo {
  montado!: CarroMontado;
  espelhos!: Retrovisores;
  minimapa!: Minimapa;
  pneus!: VisaoPneus;
  sensor!: SensorEstacionamento;
  readonly partida: Partida;
  readonly vagas: VagaDesenhada[];
  /** Os outros carros, na versão leve. */
  readonly naRua: CarrosNaRua;
  /** O espaço em volta do carro na última medida. */
  arredores: Arredores | null = null;
  private vez = 0;
  /** O que é só deste bordo: some da placa junto com ele. */
  private readonly marcas: Object3D[];
  private readonly pecas: Object3D[];

  constructor(J: Jolt, private readonly cenario: Cenario, private readonly fundo: Fundo, id: string, palco: Palco, ajustes: Ajustes, cambio: Opcoes['cambio'], private readonly visuais: Visuais) {
    const { ficha, modelo } = montarCarro(carroDe(id));
    naOrigem(modelo);
    const { esquerdo, direito } = modelo.retrovisores;
    const pontos = [esquerdo, direito].map((e) => e.getWorldPosition(new Vector3()).toArray());
    this.partida = new Partida(J, ficha, ajustes, cambio, pontos, palco);
    this.naRua = new CarrosNaRua((c) => (doJogador(c) ? this.visualDe(c) : null));
    this.partida.aoTirar = (c) => this.naRua.tirar(c);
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
    this.pecas = [this.naRua.grupo, ...this.marcas];
    cenario.cena.add(...this.pecas);
    this.passarPara(this.partida.dele);
  }

  get ficha(): FichaCarro {
    return this.montado.ficha;
  }

  get modelo(): ModeloCarro {
    return this.montado.modelo;
  }

  /**
   * Baixa e monta o modelo inteiro de cada carro da rua antes de alguém precisar: entrar num deles depois não engasga.
   * Montar um para tudo por uns décimos de segundo, então cada um espera a `vez` dele.
   */
  async preparar(vez: () => Promise<void>): Promise<void> {
    const vieram: string[] = [];
    for (const id of new Set(this.partida.frota.carros.map((c) => c.carro.ficha.id))) {
      try {
        await carregarCarro(id);
        vieram.push(id);
      } catch {
        // sem rede para este: ele fica fora de alcance até ser baixado
      }
      // o próximo quadro monta a versão leve dele: uma por quadro
      await respirar();
    }
    for (const id of vieram) {
      await vez();
      const { modelo, ficha } = montarCarro(carroDe(id));
      olhoDaRe(modelo, ficha);
    }
  }

  /** Já dá para mostrar este carro por inteiro. */
  pronto(c: CarroDaRua): boolean {
    return carroDe(c.carro.ficha.id).ficha.id === c.carro.ficha.id;
  }

  /** O jogador escolheu outro carro do mundo: ele ganha o modelo inteiro, e o que ficou para trás volta ao leve, os dois no mesmo lugar e com a mesma cara. */
  passarPara(c: CarroDaRua): void {
    const montado = montarCarro(carroDe(c.carro.ficha.id));
    const { ficha, modelo } = montado;
    if (montado !== this.montado) {
      if (this.montado) this.recolher();
      this.montado = montado;
      naOrigem(modelo);
      this.espelhos = new Retrovisores(modelo, ficha);
      this.sensor = new SensorEstacionamento(ficha);
      this.cenario.cena.add(modelo.grupo);
    }
    this.minimapa = new Minimapa(this.fundo, ficha);
    this.pneus = new VisaoPneus(this.fundo, this.partida.sonda, ficha);
    this.arredores = null;
    this.vestir();
  }

  /** Cor, roda e placa: do jogador no carro dele, e do dono nos outros. Vale também depois de mexer na garagem. */
  vestir(): void {
    const { dele, frota } = this.partida;
    const meu = frota.carros.find(doJogador);
    if (meu) {
      frota.pintar(meu, this.visualDe(meu).cor!);
      this.naRua.refazer(meu);
    }
    vestir(this.montado, this.visualDe(dele));
    this.modelo.definirPlaca?.(dele.identidade.placa);
  }

  private visualDe(c: CarroDaRua): Visual {
    if (!doJogador(c)) return { cor: c.identidade.cor };
    const { ficha, fabrica } = montarCarro(carroDe(c.carro.ficha.id));
    const v = this.visuais[ficha.id] ?? {};
    // a roda de fábrica não se repete aqui: a versão leve tem a dela
    return { cor: v.cor ?? fabrica.cor, acabamento: v.acabamento ?? fabrica.acabamento, ...(v.roda && v.roda !== fabrica.roda && { roda: v.roda }) };
  }

  /** Leva à tela a pose de todos os carros sem ninguém dentro. */
  mover(): void {
    const { partida } = this;
    this.naRua.atualizar(partida.frota.carros, partida.dele, (c) => partida.foto(c));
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
    this.recolher();
    this.marcas.forEach(descartarGeometrias);
    this.naRua.destruir();
    this.partida.destruir();
  }

  private recolher(): void {
    this.cenario.cena.remove(this.modelo.grupo);
    this.espelhos.destruir();
  }
}

/** O carro que ele escolheu na garagem: usa a pintura e as rodas dele, dirigido ou não. */
const doJogador = (c: CarroDaRua): boolean => c.identidade.dono.id === DO_JOGADOR.id;

/** Os espelhos são medidos com o carro na origem. */
function naOrigem({ grupo }: ModeloCarro): void {
  grupo.position.set(0, 0, 0);
  grupo.quaternion.identity();
  grupo.updateMatrixWorld(true);
}
