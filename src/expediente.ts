import type { FichaCarro } from './carros';
import type { CarroDaRua } from './fisica/frota';
import type { V3 } from './fisica/matematica';
import type { Palco } from './jogo/palco';
import type { Partida } from './jogo/partida';
import type { TurnoEscalado } from './jogo/turno/escala';
import { pertoDoQuadro } from './jogo/turno/lugar';
import { type Destino, type Marca, Plantao, RECADO } from './jogo/turno/plantao';
import type { Rotulo } from './jogo/turno/rotulo';
import { type Fato, type Fechamento, Turno } from './jogo/turno/turno';
import type { Pose } from './mapa/vaga';
import { PainelTurno, reais } from './tela/painel-turno';
import { QuadroDeChaves } from './tela/quadro-chaves';

/** Quanto dura na tela o que o cliente diz ao chamar, em segundos. */
const FALA = 5;

/** O que o expediente precisa do jogo. */
export interface Casa {
  readonly partida: Partida;
  /** Onde o manobrista está, se está de pé na rua. */
  readonly andando: Pose | null;
  /** Troca de mapa no escuro e chama `pronto` com o mundo novo montado. */
  abrir(carro: string, palco: Palco, pronto: () => void): void;
  /** A câmera vê este ponto. */
  aVista(onde: V3): boolean;
  /** O quadro de chaves abriu (o jogo espera) ou fechou. */
  chaves(aberto: boolean): void;
  avisar(texto: string, tipo: 'ruim' | 'bom' | '', segundos: number): void;
  fechou(f: Fechamento): void;
}

/** Liga um turno do manobrista à tela: quadro de chaves, painel do pedido e recados. */
export class Expediente {
  readonly plantao: Plantao;
  readonly painel = new PainelTurno();
  readonly quadro: QuadroDeChaves;

  constructor(escala: TurnoEscalado, garagem: readonly FichaCarro[], private readonly casa: Casa) {
    this.plantao = new Plantao(new Turno(escala, garagem));
    this.quadro = new QuadroDeChaves(this.plantao, (id) => this.procurar(id), () => this.fecharChaves());
    this.plantao.aoAcontecer = (f) => this.aconteceu(f);
    this.plantao.aoPedir = () => this.anunciar();
    this.plantao.aoAcabar = (f) => casa.fechou(f);
  }

  get turno(): Turno {
    return this.plantao.turno;
  }

  /** Para onde o manobrista vai agora. */
  get destino(): Destino | null {
    return this.plantao.destino;
  }

  /** Os carros que importam agora, para o mapa do canto. */
  get marcas(): readonly Marca[] {
    return this.plantao.marcas;
  }

  /** De quem é este carro, qual é e onde está. */
  rotulo(c: CarroDaRua): Rotulo {
    return this.plantao.rotulo(c);
  }

  /** Começa a pé, na frente do restaurante, com o cliente pedindo. */
  comecar(): void {
    const { plantao, turno, casa } = this;
    casa.abrir(turno.cliente.ficha.id, plantao.palco, () => {
      plantao.comecar(casa.partida);
      this.anunciar();
    });
  }

  /** Um quadro com o jogo andando. */
  avancar(dt: number): void {
    this.plantao.avancar(dt, this.casa.andando, this.casa.aVista);
    this.painel.atualizar(this.plantao);
  }

  /** O carro que ele deveria pegar agora. */
  get esperado(): CarroDaRua | null {
    return this.plantao.esperado;
  }

  /** O que não deixa ele entrar neste carro. */
  barra(c: CarroDaRua): string | null {
    return this.plantao.barra(c);
  }

  /** De pé ao lado do quadro. */
  get noQuadro(): boolean {
    const { andando } = this.casa;
    return !!andando && pertoDoQuadro(andando.x, andando.z);
  }

  /** Tecla B, de qualquer lugar, ou F ao lado do quadro. É uma ajuda: diz de quem é cada carro e onde ele está. */
  alternarChaves(): void {
    if (this.quadro.aberto) this.fecharChaves();
    else this.abrirChaves();
  }

  private abrirChaves(): void {
    this.quadro.abrir();
    this.casa.chaves(true);
  }

  fecharChaves(): void {
    if (!this.quadro.aberto) return;
    this.quadro.fechar();
    this.casa.chaves(false);
  }

  private procurar(id: string): void {
    this.plantao.procurar(id);
    this.fecharChaves();
  }

  private anunciar(): void {
    const { cliente, pedido } = this.turno;
    this.casa.avisar(`${cliente.dono}: ${pedido.fala}`, '', FALA);
  }

  private aconteceu(f: Fato): void {
    if (f.tipo === 'fechou') this.casa.avisar(`${reais(f.conta.valor)}. ${f.texto}`, f.conta.valor > 0 ? 'bom' : 'ruim', RECADO);
    else this.casa.avisar(f.texto, 'ruim', 2.6);
  }
}
