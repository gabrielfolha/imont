import type { FichaCarro } from '../../carros';
import { rumoDe } from '../../fisica/matematica';
import { mapaDe } from '../../lugares/mapas';
import type { Mapa } from '../../mapa/mapa';
import type { Missao } from '../../mapa/missoes';
import type { Pose } from '../../mapa/vaga';
import type { Palco } from '../palco';
import type { Juiz, Partida } from '../partida';
import { corredorLivre } from './corredor';
import type { PedidoDoTurno, TurnoEscalado } from './escala';
import { type CarroDoTurno, carrosDaRua, comoObjeto, montarFrota } from './frota';
import { type Conta, estrelasDoTurno, gorjeta, paciencia } from './gorjeta';
import { EMBARQUE, NO_QUADRO, PATIO, aPe, chegada, inteiroNoPatio, naRampa, noEmbarque, ondeEsta, vagaEm } from './lugar';

/** Vão ao lado do carro para a porta abrir e o manobrista sair. */
const PORTA_ABRE = 0.38;
/** Do pneu à calçada, daqui para lá o cliente reclama do pulo. */
const LONGE = 0.85;

const PORTA_PRESA = 'A porta não abre: falta espaço dos dois lados';
const NA_RAMPA = 'Na rampa, não: ninguém mais sobe nem desce';

const poseDe = (p: Partida): Pose => {
  const { pos, rot } = p.foto();
  return { x: pos[0], z: pos[2], y: pos[1], rumo: rumoDe(rot) };
};

export type Fato =
  | { tipo: 'fechou'; conta: Conta; texto: string }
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
  servicos: { pedido: PedidoDoTurno; dono: string; conta: Conta }[];
}

/**
 * Um turno do manobrista. Diz o que o cliente quer e cobra as consequências; como fazer é com quem joga.
 * Não sabe de tela nem de física: quem dirige é a `Partida`, e aqui se julga onde o carro ficou.
 */
export class Turno implements Juiz {
  readonly mapa: Mapa = mapaDe('restaurante');
  readonly carros: readonly CarroDoTurno[];
  private readonly rua: ReturnType<typeof carrosDaRua>;
  /** O carro em que o manobrista está; nulo é a pé. */
  atual: CarroDoTurno | null = null;
  /** Onde o manobrista está quando anda a pé. */
  private pes: Pose = NO_QUADRO;
  private vez = 0;
  /** Segundos do pedido em curso. */
  relogio = 0;
  tempo = 0;
  ganho = 0;
  /** O relógio já anda. Começa quando o manobrista se mexe. */
  valendo = false;
  /** O pedido em curso já foi resolvido e o próximo ainda não começou. */
  resolvido = false;
  private toquesAntes = 0;
  private toquesNoPedido = 0;
  private toquesVistos = 0;
  private readonly servicos: Fechamento['servicos'] = [];
  aoAcontecer: (f: Fato) => void = () => undefined;

  constructor(readonly escala: TurnoEscalado, garagem: readonly FichaCarro[]) {
    this.carros = montarFrota(escala, garagem);
    this.rua = carrosDaRua(garagem, this.mapa.altura);
    this.receber();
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

  get paciencia(): number {
    return paciencia(this.relogio, this.pedido.calma, this.pedido.limite);
  }

  get toques(): number {
    return this.toquesAntes + this.toquesVistos;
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

  /** "Trazer: Hatch 91 azul da Dra. Célia, vaga 116". */
  get resumo(): string {
    const { cliente, pedido } = this;
    const lugar = this.onde(cliente);
    const vaga = /^\d+$/.test(lugar) ? `vaga ${lugar}` : lugar === 'rua' ? 'na rua' : lugar;
    return `${cliente.ficha.nome} ${cliente.cor.nome}, ${cliente.dono}${pedido.tipo === 'buscar' && cliente !== this.atual ? `, ${vaga}` : ''}`;
  }

  /** O cliente que chega de carro para na frente da porta. `outros` são os lugares ainda tomados por quem já não é deste turno. */
  private receber(outros: readonly Pose[] = []): void {
    const { cliente } = this;
    if (this.pedido.tipo !== 'guardar' || cliente.pose) return;
    cliente.pose = chegada(cliente.ficha, [...outros, ...this.carros.flatMap((c) => c.pose ?? [])]);
  }

  /** Vai a pé até o carro e senta ao volante. Devolve quantos segundos levou. */
  entrar(id: string): number {
    const c = this.carro(id);
    if (!c.pose) throw new Error(`O carro ${id} não está aqui`);
    // a chave de quem acabou de chegar está na mão do cliente; as outras, no quadro
    const s = c === this.cliente && this.pedido.tipo === 'guardar' ? aPe(this.pes, c.pose) : aPe(this.pes, NO_QUADRO) + aPe(NO_QUADRO, c.pose);
    this.relogio += s;
    this.tempo += s;
    this.atual = c;
    return s;
  }

  /** O pedido em curso para quem está com este carro. */
  missao({ pose }: CarroDoTurno): Missao {
    const { pedido } = this;
    if (!pose) throw new Error('Este carro não está aqui');
    const { x, z, rumo, y } = pose;
    return {
      id: this.escala.id, nome: this.escala.nome, instrucao: `${this.cliente.dono}: ${pedido.fala}`, entrada: 'livre', referencia: '',
      inicio: { x, z, rumo, ...(y !== undefined && { y }) },
      vaga: pedido.tipo === 'guardar' ? PATIO : EMBARQUE, rumo: 0, guia: null, tempoBom: pedido.calma, manobrasBoas: 99,
    };
  }

  /** O mundo para quem dirige este carro: os outros são obstáculos. */
  palco(carro = this.atual): Palco {
    const { mapa } = this;
    if (!carro) throw new Error('Ninguém ao volante');
    return { mapa, missoes: [this.missao(carro)], soltos: [...this.carros.filter((c) => c !== carro && c.pose).map((c) => comoObjeto(c, mapa.altura)), ...this.rua] };
  }

  passo(p: Partida, dt: number): void {
    this.valendo ||= p.tempo > 0 || this.tempo > 0;
    if (this.valendo && !this.resolvido) {
      this.relogio += dt;
      this.tempo += dt;
    }
    if (p.toques > this.toquesVistos) this.toquesNoPedido += p.toques - this.toquesVistos;
    this.toquesVistos = p.toques;
  }

  /** A porta abre o bastante para o manobrista sair? */
  private portaAbre(p: Partida): boolean {
    const { esquerda, direita } = p.sonda.medir(p.foto()).vaos;
    return Math.max(esquerda?.distancia ?? 9, direita?.distancia ?? 9) > PORTA_ABRE;
  }

  /** O que não deixa sair deste carro agora e ir a pé buscar outro; nulo se nada. */
  impede(p: Partida): string | null {
    if (Math.abs(p.carro.velocidade) > 0.1) return 'Pare o carro antes de sair dele';
    if (p.carro.pedais.freioMao < 0.5) return 'Puxe o freio de mão antes de sair (Espaço)';
    if (naRampa(poseDe(p))) return NA_RAMPA;
    return this.portaAbre(p) ? null : PORTA_PRESA;
  }

  /** Guarda onde o carro ficou, para dirigir outro num mundo novo. O manobrista está a pé: em `pes`, se já andou por aí, ou ao lado do carro. */
  largar(p: Partida, pes: Pose | null = null): void {
    if (!this.atual) return;
    this.atual.pose = poseDe(p);
    this.pes = pes ?? this.atual.pose;
    this.atual = null;
    this.toquesAntes += this.toquesVistos;
    this.toquesVistos = 0;
  }

  /** O carro fica aqui. Se ele já desceu, a porta abriu, e o quadro de chaves está a uma caminhada. */
  ficou(p: Partida, desceu = false): void {
    if (this.resolvido || !this.atual) return;
    const { atual, cliente, pedido } = this;
    const pose = poseDe(p);
    const recusar = (texto: string) => this.aoAcontecer({ tipo: 'recusou', texto });
    if (!desceu && !this.portaAbre(p)) return recusar(PORTA_PRESA);
    atual.pose = pose;
    if (atual !== cliente) return this.aoAcontecer({ tipo: 'largou', texto: 'Carro largado aqui. B abre o quadro de chaves' });
    if (pedido.tipo === 'buscar') {
      if (!noEmbarque(pose)) return recusar('O cliente espera na porta do restaurante');
      const { direita, esquerda } = p.sonda.medir(p.foto()).guia;
      return this.fechar({ corredor: false, longe: Math.min(direita ?? 9, esquerda ?? 9) > LONGE });
    }
    if (naRampa(pose)) return recusar(NA_RAMPA);
    if (!inteiroNoPatio(atual.ficha, pose)) return recusar('Carro de cliente fica no estacionamento');
    this.fechar({ corredor: !corredorLivre(this.mapa, this.palco().soltos, comoObjeto(atual, this.mapa.altura)), longe: false });
  }

  private fechar(s: { corredor: boolean; longe: boolean }): void {
    const { atual, pedido } = this;
    const conta = gorjeta({ ...s, base: pedido.base, paciencia: this.paciencia, toques: this.toquesNoPedido });
    this.ganho += conta.valor;
    this.resolvido = true;
    this.servicos.push({ pedido, dono: atual!.dono, conta });
    this.aoAcontecer({ tipo: 'fechou', conta, texto: this.comentario(s) });
  }

  /** Uma frase sobre o serviço: o que doeu mais primeiro. */
  private comentario({ corredor, longe }: { corredor: boolean; longe: boolean }): string {
    const { atual, pedido, toquesNoPedido: t } = this;
    const preso = this.prendeu(atual!);
    if (t > 1) return `${atual!.dono} contou os raspões. Em voz alta.`;
    if (t === 1) return 'Um raspão. "Já estava assim", disse você, sem ninguém perguntar.';
    if (corredor) return 'Fechou o corredor. O próximo vai ter que sair voando.';
    if (preso) return `Prendeu o carro da vaga ${preso}. Reze para ele pedir sobremesa.`;
    if (longe) return 'Longe da calçada: o cliente teve que pegar impulso.';
    if (this.paciencia <= 0) return 'Entregue. O cliente já tinha chamado o neto.';
    if (this.paciencia < 0.5) return 'Serviço feito, com o cliente olhando o relógio.';
    return pedido.tipo === 'guardar' ? 'Guardado. Carro dormindo, chave no quadro.' : 'Na porta e sem demora. O cliente até sorriu.';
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
    this.relogio = this.toquesNoPedido = 0;
    this.receber(outros);
  }

  /** Recado do que vem depois, para quem quiser pensar antes de estacionar. */
  get depois(): string | null {
    const { proximo } = this;
    if (!proximo) return null;
    const c = this.carro(proximo.carro);
    return proximo.tipo === 'guardar' ? 'chega outro carro para guardar' : `${c.dono} vai pedir o carro (${this.onde(c)})`;
  }

  get fechamento(): Fechamento {
    const possivel = this.escala.pedidos.reduce((s, p) => s + p.base, 0);
    return { id: this.escala.id, ganho: this.ganho, possivel, estrelas: estrelasDoTurno(this.ganho, possivel), tempo: this.tempo, toques: this.toques, servicos: this.servicos };
  }
}
