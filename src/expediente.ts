import type { FichaCarro } from './carros';
import { Parede } from './cenario/parede';
import type { CarroDaRua } from './fisica/frota';
import type { V3 } from './fisica/matematica';
import type { Palco } from './jogo/palco';
import type { Partida } from './jogo/partida';
import type { TurnoEscalado } from './jogo/turno/escala';
import { PATIO, dentroDo, pertoDoQuadro } from './jogo/turno/lugar';
import { type Destino, type NoMapa, Plantao, type Plateia, RECADO } from './jogo/turno/plantao';
import type { Sitio } from './jogo/turno/sitio';
import { type Fato, type Fechamento, Turno } from './jogo/turno/turno';
import type { Pose } from './mapa/vaga';
import { type Calcada, Recepcao } from './recepcao';
import { PainelTurno, reais } from './tela/painel-turno';
import { QuadroDeChaves } from './tela/quadro-chaves';

/** Os carros que já estão no estacionamento e não são do turno, vistos do restaurante. */
const noLote = ({ frota }: Partida, sitio: Sitio): Pose[] => frota.carros.map((c) => sitio.poseDe(c)).filter(({ x, z }) => dentroDo(PATIO, x, z));

/** Quanto dura na tela o que se passou antes de o cliente chamar, em segundos. */
const PASSOU = 3.2;

/** O que o expediente precisa do jogo. */
export interface Casa extends Calcada {
  readonly partida: Partida;
  /** Onde o manobrista está, se está de pé na rua. */
  readonly andando: Pose | null;
  /** Troca de mapa no escuro e chama `pronto` com o mundo novo montado, ainda sem ninguém ver. */
  abrir(carro: string, palco: Palco, pronto: () => void): void;
  /** Escurece, chama `trocar` sem ninguém ver e volta ao mesmo mundo, com ele a pé onde estava. */
  noEscuro(trocar: () => void): void;
  /** A câmera vê este ponto. */
  aVista(onde: V3): boolean;
  /** O quadro de chaves abriu (o jogo espera) ou fechou. */
  chaves(aberto: boolean): void;
  avisar(texto: string, tipo: 'ruim' | 'bom' | '', segundos: number): void;
  /** O alarme deste carro apita e as setas piscam: é este aqui. */
  destravar(c: CarroDaRua): void;
  /** Dinheiro no bolso. */
  ganhou(valor: number): void;
  fechou(f: Fechamento): void;
}

/** Liga um turno do manobrista ao mundo e à tela: os clientes na porta, o quadro de chaves, o painel e os recados. */
export class Expediente implements Plateia {
  readonly plantao: Plantao;
  readonly painel = new PainelTurno();
  readonly quadro: QuadroDeChaves;
  readonly recepcao: Recepcao;
  private readonly parede = new Parede();

  /** Com `naCidade`, o turno acontece no mundo que já está aberto, com o restaurante neste lugar; sem ele, no mapa próprio. */
  constructor(escala: TurnoEscalado, garagem: readonly FichaCarro[], private readonly casa: Casa, private readonly naCidade?: Sitio) {
    const turno = naCidade ? new Turno(escala, garagem, naCidade, noLote(casa.partida, naCidade)) : new Turno(escala, garagem);
    this.recepcao = new Recepcao(turno, casa);
    this.plantao = new Plantao(turno, this.recepcao);
    this.plantao.plateia = this;
    this.quadro = new QuadroDeChaves(this.plantao, (id) => this.pegar(id), () => this.fecharChaves());
  }

  get turno(): Turno {
    return this.plantao.turno;
  }

  /** Para onde o manobrista vai agora. */
  get destino(): Destino | null {
    return this.plantao.destino;
  }

  get noMapa(): NoMapa {
    return this.plantao.noMapa;
  }

  comecar(): void {
    const { plantao, turno, casa } = this;
    if (this.naCidade) return casa.noEscuro(() => plantao.abrir(casa.partida));
    casa.abrir(turno.cliente.ficha.id, plantao.palco, () => plantao.comecar(casa.partida));
  }

  /** Um quadro com o jogo andando. Quem move os clientes é o elenco. */
  avancar(dt: number): void {
    this.plantao.avancar(dt, this.casa.andando, this.casa.aVista);
    this.painel.atualizar(this.turno);
    this.parede.atualizar(dt, this.plantao);
  }

  /** O que não deixa ele entrar neste carro. */
  barra(c: CarroDaRua): string | null {
    return this.plantao.barra(c);
  }

  /** De pé ao lado do quadro: dali se alcançam as chaves. */
  get noQuadro(): boolean {
    const { andando } = this.casa;
    if (!andando) return false;
    const { x, z } = this.turno.sitio.trazer(andando);
    return pertoDoQuadro(x, z);
  }

  /** Tecla B, de qualquer lugar, ou F ao lado do quadro. De longe só dá para ler. */
  alternarChaves(): void {
    if (this.quadro.aberto) return this.fecharChaves();
    this.painel.atualizar(this.turno);
    this.quadro.abrir(this.noQuadro);
    this.casa.chaves(true);
  }

  fecharChaves(): void {
    if (!this.quadro.aberto) return;
    this.quadro.fechar();
    this.casa.chaves(false);
  }

  private pegar(id: string): void {
    const { turno, naMao } = this.plantao;
    const { cliente } = turno;
    const tinha = naMao.has(cliente);
    this.plantao.pegar(id);
    this.fecharChaves();
    if (id !== cliente.id && !tinha && naMao.has(cliente)) this.casa.avisar(`A chave de ${cliente.dono} veio junto`, '', 3);
  }

  aoPedir(): void {
    const { pedido } = this.turno;
    if (pedido.tipo === 'buscar' && pedido.passou) this.casa.avisar(pedido.passou, '', PASSOU);
  }

  aoAcontecer(f: Fato): void {
    if (f.tipo === 'recusou') this.casa.avisar(f.texto, 'ruim', 2.6);
    else if (f.tipo === 'guardou') this.casa.avisar(f.texto, '', RECADO);
  }

  aoGanhar(valor: number): void {
    const bom = valor > 0;
    if (bom) this.casa.ganhou(valor);
    this.casa.avisar(bom ? `Gorjeta: ${reais(valor)}` : 'Sem gorjeta', bom ? 'bom' : 'ruim', RECADO);
  }

  aoDestravar(c: CarroDaRua): void {
    this.casa.destravar(c);
  }

  aoAcabar(f: Fechamento): void {
    this.casa.fechou(f);
  }

  /** O turno foi largado no meio. */
  zerar(): void {
    this.plantao.fechar();
    this.recepcao.encerrar();
    this.quadro.raiz.remove();
    this.parede.apagar();
  }
}
