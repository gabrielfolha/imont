import type { FichaCarro } from '../../carros';
import { Mapa } from '../../mapa/mapa';
import type { Missao } from '../../mapa/missoes';
import type { Pose } from '../../mapa/vaga';
import type { Palco } from '../palco';
import { corredorLivre } from './corredor';
import type { Buscar, PedidoDoTurno, TurnoEscalado } from './escala';
import { type CarroDoTurno, carrosDaRua, comoObjeto, montarFrota } from './frota';
import { type Conta, daGasolina, estrelasDoTurno, gorjeta, paciencia } from './gorjeta';
import { NO_QUADRO, PATIO, RECEBENDO, chegada, daGuia, embarque, inteiroNoPatio, naRampa, noEmbarque, ondeEsta, vagaEm } from './lugar';
import type { MundoDoTurno } from './mundo';
import { lugarEmPalavras, nomeDaVaga } from './rotulo';
import { type Sitio, noDesenho } from './sitio';

/** Da lataria à calçada, em metros: daqui para lá o cliente reclama do pulo. */
const LONGE = 0.8;
const NA_RAMPA = 'Na rampa, não: ninguém mais sobe nem desce';

export type Fato =
  /** O carro do cliente ficou no estacionamento. */
  | { tipo: 'guardou'; texto: string }
  /** O carro está na porta, e o dono vai pagar. `toques` são os raspões no carro dele. */
  | { tipo: 'entregou'; conta: Conta; toques: number; paciencia: number; /** Voltou com o tanque mais vazio do que ele deixou. */ gasolina: boolean }
  | { tipo: 'largou'; texto: string }
  | { tipo: 'recusou'; texto: string };

export interface Fechamento {
  /** Do turno. */
  id: string;
  ganho: number;
  possivel: number;
  estrelas: 1 | 2 | 3;
  tempo: number;
  toques: number;
  servicos: { dono: string; conta: Conta }[];
}

/**
 * Um turno do manobrista. Diz o que o cliente quer e cobra as consequências; como fazer é com quem joga. Não sabe de tela
 * nem de quem está dirigindo: isso é do `Plantao`. Tudo aqui está nas coordenadas do restaurante.
 */
export class Turno {
  readonly carros: readonly CarroDoTurno[];
  /** O carro em que o manobrista está; nulo é a pé. */
  atual: CarroDoTurno | null = null;
  private vez = 0;
  /** Segundos que o cliente da vez espera. */
  relogio = 0;
  tempo = 0;
  /** O que já está no bolso. */
  ganho = 0;
  /** O relógio já anda. Começa quando o manobrista se mexe. */
  valendo = false;
  /** O pedido em curso já foi resolvido e o próximo ainda não começou. */
  resolvido = false;
  /** Raspões no turno inteiro, só com carro de cliente. */
  toques = 0;
  /** Os que já tinham sido contados. */
  private vistos: number | null = null;
  /** Raspões na conta de cada dono, e os que são no carro dele mesmo. */
  private readonly cobrados = new Map<string, number>();
  private readonly raspoes = new Map<string, number>();
  /** Carros guardados onde os outros não passam. */
  private readonly noCaminho = new Set<string>();
  private readonly servicos: Fechamento['servicos'] = [];
  private aReceber = 0;
  aoAcontecer: (f: Fato) => void = () => undefined;

  /** `jaLa` são os lugares, no restaurante, dos carros que já estavam ali ou na rua em frente e não são do turno. */
  constructor(readonly escala: TurnoEscalado, readonly garagem: readonly FichaCarro[], readonly sitio: Sitio = noDesenho(), jaLa: readonly Pose[] = []) {
    this.carros = montarFrota(escala, garagem, jaLa);
    this.receber(jaLa);
  }

  get pedido(): PedidoDoTurno {
    return this.escala.pedidos[this.vez]!;
  }

  get proximo(): PedidoDoTurno | null {
    return this.escala.pedidos[this.vez + 1] ?? null;
  }

  get acabou(): boolean {
    return this.resolvido && !this.proximo;
  }

  /** De 1 a 0. Quem deixou o carro foi jantar e não espera nada. */
  get paciencia(): number {
    const { pedido } = this;
    return pedido.tipo === 'buscar' ? paciencia(this.relogio, pedido.calma, pedido.limite) : 1;
  }

  /** Onde o manobrista espera o pedido: recebendo quem chega ou ao lado das chaves. */
  get posto(): Pose {
    return this.pedido.tipo === 'guardar' ? RECEBENDO : NO_QUADRO;
  }

  carro(id: string): CarroDoTurno {
    const c = this.carros.find((v) => v.id === id);
    if (!c) throw new Error(`Não há carro ${id} neste turno`);
    return c;
  }

  /** O carro de que o pedido fala. */
  get cliente(): CarroDoTurno {
    return this.carro(this.pedido.carro);
  }

  onde(c: CarroDoTurno): string {
    return c.pose ? ondeEsta(c.ficha, c.pose) : 'fora';
  }

  /** "Hatch 91 azul, na vaga C 116". */
  get resumo(): string {
    const { cliente, pedido } = this;
    const lugar = this.onde(cliente);
    const vaga = /^\d+$/.test(lugar) ? `na vaga ${nomeDaVaga(lugar)}` : lugar === 'rua' ? 'na rua' : lugar;
    return `${cliente.ficha.nome} ${cliente.cor.nome}${pedido.tipo === 'buscar' && cliente !== this.atual && !this.resolvido ? `, ${vaga}` : ''}`;
  }

  /** O cliente que chega de carro para na frente da porta. `outros` são os lugares ainda tomados por quem já não é deste turno. */
  private receber(outros: readonly Pose[] = []): void {
    const { cliente } = this;
    if (this.pedido.tipo !== 'guardar' || cliente.pose) return;
    cliente.pose = chegada(cliente.ficha, [...outros, ...this.carros.flatMap((c) => c.pose ?? [])], this.sitio.frente);
  }

  /** O pedido em curso para quem está com este carro, em coordenadas do mundo. */
  missao({ pose }: CarroDoTurno): Missao {
    const { pedido, sitio } = this;
    if (!pose) throw new Error('Este carro não está aqui');
    const { x, z, rumo, y } = sitio.levar(pose);
    return {
      id: this.escala.id, nome: this.escala.nome, instrucao: `${this.cliente.dono}: ${pedido.fala}`, entrada: 'livre', referencia: '',
      inicio: { x, z, rumo, ...(y !== undefined && { y }) },
      vaga: sitio.area(pedido.tipo === 'guardar' ? PATIO : embarque(sitio.frente)), rumo: 0, guia: null, tempoBom: 0, manobrasBoas: 99,
    };
  }

  /** O mundo para quem começa com este carro: os outros são obstáculos. */
  palco(carro: CarroDoTurno): Palco {
    const { sitio, garagem } = this;
    const { mapa } = sitio;
    if (!(mapa instanceof Mapa)) throw new Error('Na cidade o turno começa no mundo que já está aberto');
    const outros = this.carros.filter((c) => c !== carro && c.pose).map((c) => comoObjeto(c, sitio));
    return { mapa, missoes: [this.missao(carro)], soltos: [...outros, ...carrosDaRua(garagem, sitio)] };
  }

  /** Um passo da física. */
  passo(p: MundoDoTurno, dt: number): void {
    if (this.valendo) {
      this.tempo += dt;
      if (!this.resolvido) this.relogio += dt;
    }
    const novos = p.toques - (this.vistos ?? p.toques);
    this.vistos = p.toques;
    if (novos > 0 && this.atual) this.raspou(this.atual.id, novos);
  }

  /** O dono paga pelo raspão. Se ele não volta neste turno, quem ouve é o cliente que vai pagar a próxima gorjeta. */
  private raspou(id: string, n: number): void {
    this.toques += n;
    const porVir = this.escala.pedidos.slice(this.resolvido ? this.vez + 1 : this.vez).filter((q) => q.tipo === 'buscar');
    const conta = porVir.find((q) => q.carro === id) ?? porVir[0];
    if (conta) this.cobrados.set(conta.carro, (this.cobrados.get(conta.carro) ?? 0) + n);
    this.raspoes.set(id, (this.raspoes.get(id) ?? 0) + n);
  }

  /** O manobrista desceu do carro em que estava, e ele fica aqui. */
  ficou(p: MundoDoTurno): void {
    if (this.resolvido || !this.atual) return;
    const { atual, cliente, pedido, sitio: { frente } } = this;
    const recusar = (texto: string) => this.aoAcontecer({ tipo: 'recusou', texto });
    const pose = (atual.pose = this.sitio.poseDe(p.dele));
    if (naRampa(pose)) return recusar(NA_RAMPA);
    if (atual !== cliente) {
      this.atrapalha(atual);
      return this.aoAcontecer({ tipo: 'largou', texto: '' });
    }
    if (pedido.tipo === 'buscar') {
      if (!noEmbarque(pose, frente)) return recusar(`${cliente.dono} espera na porta do restaurante`);
      const { tanque } = p.dele.carro;
      return this.entregar(pedido, daGuia(atual.ficha, pose, frente) > LONGE, (atual.recebido ?? tanque) - tanque);
    }
    if (!inteiroNoPatio(atual.ficha, pose)) return recusar('Carro de cliente fica no estacionamento');
    const fechado = this.atrapalha(atual);
    this.resolvido = true;
    this.aoAcontecer({ tipo: 'guardou', texto: this.comentario(atual, fechado) });
  }

  /** Está parado onde o dono entra nele? */
  naPorta(c: CarroDoTurno): boolean {
    return !!c.pose && noEmbarque(c.pose, this.sitio.frente);
  }

  /** Vê se este carro ficou no meio do corredor, e guarda para a conta do dono. */
  private atrapalha(c: CarroDoTurno): boolean {
    const fechado = !corredorLivre(this.carros.filter((o) => o !== c && o.pose), c);
    if (fechado) this.noCaminho.add(c.id);
    else this.noCaminho.delete(c.id);
    return fechado;
  }

  private entregar(pedido: Buscar, longe: boolean, sumiu: number): void {
    const { id, dono } = this.cliente;
    const conta = gorjeta({ base: pedido.base, paciencia: this.paciencia, toques: this.cobrados.get(id) ?? 0, corredor: this.noCaminho.has(id), longe, sumiu });
    this.aReceber = conta.valor;
    this.resolvido = true;
    this.servicos.push({ dono, conta });
    this.aoAcontecer({ tipo: 'entregou', conta, toques: this.raspoes.get(id) ?? 0, paciencia: this.paciencia, gasolina: daGasolina(sumiu) > 0 });
  }

  /** O dinheiro trocou de mão. Devolve quanto. */
  pagar(): number {
    const valor = this.aReceber;
    this.ganho += valor;
    this.aReceber = 0;
    return valor;
  }

  /** Uma frase sobre o lugar em que o carro ficou: o que doeu mais primeiro. */
  private comentario(c: CarroDoTurno, fechado: boolean): string {
    const t = this.raspoes.get(c.id) ?? 0;
    const preso = this.prendeu(c);
    if (t > 1) return `${t} raspões. ${c.dono} ainda não sabe.`;
    if (t === 1) return 'Um raspão. "Já estava assim", disse você, sem ninguém perguntar.';
    if (fechado) return 'Fechou o corredor. O próximo vai ter que sair voando.';
    if (preso) return `Prendeu o carro da vaga ${nomeDaVaga(preso)}. Reze para ele pedir sobremesa.`;
    return 'Guardado. Carro dormindo, chave no quadro.';
  }

  /** A vaga ocupada que ficou presa atrás deste carro. */
  private prendeu(c: CarroDoTurno): string | null {
    const v = vagaEm(c.ficha, c.pose!);
    return v?.prende.find((id) => this.carros.some((o) => o !== c && o.pose && vagaEm(o.ficha, o.pose)?.id === id)) ?? null;
  }

  /** Chama o próximo cliente. Quem recebeu o carro vai embora com ele, mas pode ainda estar saindo: `outros` são esses lugares. */
  chamar(outros: readonly Pose[] = []): void {
    if (!this.resolvido || !this.proximo) return;
    if (this.pedido.tipo === 'buscar') this.cliente.pose = null;
    this.vez++;
    this.resolvido = false;
    this.relogio = 0;
    this.receber(outros);
  }

  /** Recado do que vem depois, para quem quiser pensar antes de estacionar. */
  get depois(): string | null {
    const { proximo } = this;
    // o mesmo carro vai voltar: disso o jogador já sabe
    if (!proximo || proximo.carro === this.pedido.carro) return null;
    const c = this.carro(proximo.carro);
    return proximo.tipo === 'guardar' ? 'chega outro carro para guardar' : `${c.dono} vai pedir o carro (${lugarEmPalavras(this.onde(c))})`;
  }

  get fechamento(): Fechamento {
    const possivel = this.escala.pedidos.reduce((s, p) => s + (p.tipo === 'buscar' ? p.base : 0), 0);
    return { id: this.escala.id, ganho: this.ganho, possivel, estrelas: estrelasDoTurno(this.ganho, possivel), tempo: this.tempo, toques: this.toques, servicos: this.servicos };
  }
}
