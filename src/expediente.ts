import type { FichaCarro } from './carros';
import type { Pose } from './mapa/vaga';
import type { Palco } from './jogo/palco';
import type { Partida } from './jogo/partida';
import type { TurnoEscalado } from './jogo/turno/escala';
import type { CarroDoTurno } from './jogo/turno/frota';
import { type Fato, type Fechamento, Turno } from './jogo/turno/turno';
import { PainelTurno, reais } from './tela/painel-turno';
import { QuadroDeChaves } from './tela/quadro-chaves';

/** Quanto se lê o recado do cliente antes de vir o próximo, em segundos. */
const RECADO = 3.4;

/** O que o expediente precisa do jogo. */
export interface Casa {
  readonly partida: Partida;
  /** Onde o manobrista está, se já desceu do carro. */
  readonly andando: Pose | null;
  /** Põe o jogador ao volante deste carro. */
  embarcar(c: CarroDoTurno, palco: Palco, turno: Turno): void;
  /** Troca de cena no escuro, com uma linha de texto. */
  passar(texto: string, trocar: () => void): void;
  /** O quadro de chaves abriu (o carro espera) ou fechou. */
  chaves(aberto: boolean): void;
  avisar(texto: string, tipo: 'ruim' | 'bom' | '', segundos: number): void;
  fechou(f: Fechamento): void;
}

/** Liga um turno do manobrista à tela: quadro de chaves, painel do pedido e a troca de carro. */
export class Expediente {
  readonly turno: Turno;
  readonly painel = new PainelTurno();
  readonly quadro: QuadroDeChaves;
  private espera = 0;

  constructor(escala: TurnoEscalado, garagem: readonly FichaCarro[], private readonly casa: Casa) {
    this.turno = new Turno(escala, garagem);
    this.turno.aoAcontecer = (f) => this.aconteceu(f);
    this.quadro = new QuadroDeChaves(this.turno, (id) => this.escolher(id), () => this.fecharChaves());
  }

  /** Primeiro pedido: o carro do cliente na porta ou, se é para buscar, o quadro de chaves. */
  comecar(): void {
    const { turno, casa } = this;
    const { cliente, pedido } = turno;
    if (pedido.tipo === 'guardar') return this.ir(cliente.id);
    casa.passar('', () => {
      casa.embarcar(cliente, turno.palco(cliente), turno);
      this.abrirChaves();
    });
  }

  /** Um quadro com o jogo andando. */
  avancar(dt: number): void {
    this.painel.atualizar(this.turno);
    if (this.espera <= 0) return;
    this.espera -= dt;
    if (this.espera <= 0) this.seguir();
  }

  private seguir(): void {
    const { turno, casa } = this;
    if (turno.acabou) return casa.fechou(turno.fechamento);
    turno.largar(casa.partida, casa.andando);
    turno.chamar();
    if (turno.pedido.tipo === 'guardar') this.ir(turno.cliente.id);
    else this.abrirChaves();
  }

  private aconteceu(f: Fato): void {
    if (f.tipo === 'recusou') return this.casa.avisar(f.texto, 'ruim', 2.6);
    if (f.tipo === 'largou') return this.casa.avisar(f.texto, '', 3);
    this.casa.partida.encerrada = true;
    this.casa.avisar(`${reais(f.conta.valor)}. ${f.texto}`, f.conta.valor > 0 ? 'bom' : 'ruim', RECADO);
    this.espera = RECADO;
  }

  /** Tecla B ou, a pé ao lado do quadro, F. */
  alternarChaves(): void {
    if (this.espera > 0) return;
    if (!this.quadro.aberto) this.abrirChaves();
    else if (this.turno.atual) this.fecharChaves();
  }

  private abrirChaves(): void {
    this.painel.atualizar(this.turno);
    this.quadro.abrir();
    this.casa.chaves(true);
  }

  fecharChaves(): void {
    if (!this.turno.atual) return;
    this.quadro.fechar();
    this.casa.chaves(false);
  }

  private escolher(id: string): void {
    const { turno, casa } = this;
    if (turno.atual) {
      const impede = turno.impede(casa.partida);
      if (impede) {
        this.fecharChaves();
        return casa.avisar(impede, 'ruim', 2.6);
      }
      turno.largar(casa.partida, casa.andando);
    }
    this.quadro.fechar();
    this.ir(id);
  }

  private ir(id: string): void {
    const { turno, casa } = this;
    const s = turno.entrar(id);
    casa.passar(s > 4 ? `A pé até ${turno.carro(id) === turno.cliente && turno.pedido.tipo === 'guardar' ? 'a porta' : 'o carro'}: ${s} segundos` : '', () => casa.embarcar(turno.carro(id), turno.palco(), turno));
  }
}
