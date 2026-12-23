import { type Casa, Expediente } from '../expediente';
import type { FotoCarro } from '../fisica/carro';
import type { CarroDaRua } from '../fisica/frota';
import { carregarCarro, catalogo } from '../garagem/catalogo';
import type { PedidoDeTurno, ResultadoDoTurno } from '../historia/dia';
import { type Trabalho, type TurnoEmCurso, resultadoDe } from '../historia/trabalho';
import type { TurnoEscalado } from '../jogo/turno/escala';
import { PATIO, PORTA_DA_CASA, dentroDo, pertoDoQuadro } from '../jogo/turno/lugar';
import { Sitio } from '../jogo/turno/sitio';
import { turnoDoDia } from '../jogo/turno/sorteado';
import type { Fechamento } from '../jogo/turno/turno';
import { TOQUE, buzina } from '../som/rua';
import { alarme, moedas } from '../som/turno';
import type { JogoReal } from './jogo-real';
import type { Lote } from './lote';
import { RuaDoTurno } from './mundo-do-turno';

/** O que o turno usa de quem roda a cidade. */
export type JogoDoTurno = Pick<JogoReal, 'passeio' | 'cidade' | 'vida' | 'aPe' | 'modelo' | 'hud' | 'som' | 'noEscuro' | 'esperar' | 'passarPara' | 'porExpediente'>;

/** De quanto em quanto tempo se vê se os carros largados pela cidade ainda têm chão, em segundos. */
const CONFERIR = 0.5;
/** Metros de calçada e de rua, em volta do lote, em que ele ainda está no serviço. */
const NA_FRENTE = 9;

/**
 * O turno no restaurante de verdade, dentro da cidade: ele pega no trabalho a pé, no quadro de chaves, o estacionamento
 * enche no escuro, e no fim cada um vai para casa. O carro dele é um carro como os outros, parado onde ele o deixou.
 */
export class TurnoNaCidade implements Trabalho {
  aoAcabar: (r: ResultadoDoTurno) => void = () => undefined;
  /** O carro do jogador, para quando ele o deixou tão longe que já saiu da física. */
  devolverMeu: () => CarroDaRua = () => this.jogo.passeio.dele;
  private readonly sitio: Sitio;
  private agora: { expediente: Expediente; rua: RuaDoTurno } | null = null;
  /** Acabou, e só falta ele estar parado em algum lugar para apagar as luzes. */
  private fim: Fechamento | null = null;
  /** Onde cada carro largado na rua estava com chão embaixo. */
  private readonly firmes = new Map<CarroDaRua, FotoCarro>();
  private conferir = 0;
  /** O pedido que vale: os modelos demoram a chegar, e nesse meio-tempo ele pode ter desistido. */
  private pedido: PedidoDeTurno | null = null;

  constructor(private readonly jogo: JogoDoTurno, private readonly lote: Lote) {
    this.sitio = new Sitio(lote.casa, lote.casa.lugar);
  }

  get expediente(): Expediente | null {
    return this.agora?.expediente ?? null;
  }

  get emCurso(): TurnoEmCurso | null {
    const e = this.expediente;
    // com a cortina ainda fechando, os carros do turno não existem
    return e?.plantao.partida ? { dono: () => null, esperado: e.esperado, barra: (c) => e.barra(c), emCasa: (x, z) => this.emCasa(x, z) } : null;
  }

  /** Do muro do fundo à pista da frente: o que ele para aqui é do serviço. */
  private emCasa(x: number, z: number): boolean {
    const p = this.sitio.trazer({ x, z, rumo: 0 });
    return dentroDo(PATIO, p.x, p.z, NA_FRENTE);
  }

  pertoDoQuadro(x: number, z: number): boolean {
    const p = this.sitio.trazer({ x, z, rumo: 0 });
    return pertoDoQuadro(p.x, p.z);
  }

  comecar(p: PedidoDeTurno): void {
    this.pedido = p;
    // sem rede para um dos modelos, o turno abre assim mesmo: o carro aparece quando chegar
    void Promise.allSettled(catalogo.map(({ id }) => carregarCarro(id))).then(() => this.pedido === p && this.abrir(turnoDoDia(p.n, p.semente)));
  }

  private abrir(turno: TurnoEscalado): void {
    const { jogo } = this;
    const { passeio } = jogo;
    const rua = new RuaDoTurno(passeio, (c) => jogo.passarPara(passeio.frota.carros.includes(c) ? c : this.devolverMeu()), () => jogo.vida?.rodando ?? []);
    const expediente = new Expediente(turno, catalogo.map((c) => c.ficha), this.casa(rua), this.sitio);
    this.agora = { expediente, rua };
    jogo.porExpediente(expediente);
    expediente.comecar();
  }

  /** O que o expediente pede ao jogo. */
  private casa(rua: RuaDoTurno): Casa {
    const { jogo, lote } = this;
    return {
      partida: rua,
      get andando() {
        const { modo, andante } = jogo.aPe.quem;
        return modo === 'aPe' ? { x: andante.x, z: andante.z, y: andante.corpo.y, rumo: andante.rumo } : null;
      },
      get mira() {
        return jogo.aPe.camera.rumo;
      },
      get elenco() {
        return jogo.vida!.elenco;
      },
      get manobrista() {
        return jogo.aPe.quem;
      },
      comPortas: (c) => ({ ficha: c.carro.ficha, modelo: jogo.modelo, foto: () => jogo.passeio.foto(c) }),
      abrir() {
        throw new Error('Na cidade o turno não troca de mapa');
      },
      noEscuro: (trocar) => jogo.noEscuro('', trocar),
      aVista: ([x, , z]) => !jogo.vida!.visao.escondido(x, z),
      chaves: (aberto) => jogo.esperar(aberto),
      avisar: (texto, tipo, s) => jogo.hud.avisar(texto, tipo, s),
      destravar({ carro: { ficha }, objeto: { pos, rot } }) {
        lote.pisca.piscar(ficha, pos, rot);
        jogo.vida!.barulho.tocar({ x: pos[0], z: pos[2] }, 1, alarme);
      },
      sinalizar: (quem) => lote.pisca.sinalizar(quem),
      segurarRua: (risco) => void (jogo.vida!.risco = risco),
      buzinar({ indice, objeto: { pos } }, bravo) {
        jogo.vida!.barulho.tocar({ x: pos[0], z: pos[2] }, 1, (s) => buzina(s, { tom: 370 + (indice % 4) * 28, toques: bravo ? TOQUE.insistente : TOQUE.leve }));
      },
      // o dinheiro entra no bolso uma vez só, no fim, pelas mãos do dia
      ganhou: (valor) => jogo.som.em(1, 0, (s) => moedas(s, valor)),
      fechou: (f) => void (this.fim = f),
    };
  }

  /** Um quadro com o jogo andando. */
  passo(dt: number): void {
    this.lote.pisca.passo(dt);
    const { expediente, jogo, fim } = this;
    if (!expediente?.plantao.partida) return;
    if ((this.conferir -= dt) <= 0) this.segurar();
    // longe daqui a rua em frente nem existe: o cliente reclama, mas ninguém chega nem sai
    const [x, , z] = this.sitio.noChao(PORTA_DA_CASA);
    if (jogo.cidade.firmeEm(x, z)) expediente.avancar(dt);
    else expediente.painel.atualizar(expediente.plantao);
    const { modo } = jogo.aPe.quem;
    if (fim && (modo === 'aPe' || modo === 'dentro')) this.fechar(fim);
  }

  /** Carro largado na rua não cai quando o chão de lá sai da física: volta para onde estava. */
  private segurar(): void {
    this.conferir = CONFERIR;
    const { lote, jogo: { passeio, cidade } } = this;
    const { plantao } = this.expediente!;
    for (const c of passeio.frota.carros) {
      const [x, , z] = c.objeto.pos;
      if (c === passeio.dele || !plantao.de(c) || lote.casa.dentro(x, z)) this.firmes.delete(c);
      else if (cidade.firmeEm(x, z)) this.firmes.set(c, c.carro.foto());
      else {
        const onde = this.firmes.get(c);
        if (onde && !c.carro.dormindo) c.carro.colocar(onde.pos, onde.rot);
      }
    }
  }

  /** O fim do turno, no escuro: os clientes que sobraram vão para casa, e ele continua onde estava, a pé. */
  private fechar(f: Fechamento): void {
    this.fim = null;
    const { jogo } = this;
    jogo.noEscuro('', () => {
      if (!jogo.aPe.fora) this.descer();
      this.largar();
      this.aoAcabar(resultadoDe(f));
    });
  }

  /** O carro em que ele está vai embora com o dono: ele aparece de pé na porta do restaurante. */
  private descer(): void {
    this.jogo.aPe.comecar(this.sitio.levar(PORTA_DA_CASA), this.sitio.noChao(PORTA_DA_CASA)[1]);
  }

  largar(): void {
    const { agora, jogo } = this;
    this.pedido = this.fim = null;
    if (!agora) return;
    agora.expediente.zerar();
    agora.rua.destruir();
    this.agora = null;
    this.firmes.clear();
    jogo.porExpediente(null);
  }
}
