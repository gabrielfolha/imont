import type { FichaCarro } from '../../carros';
import { Mapa } from '../../mapa/mapa';
import type { Missao } from '../../mapa/missoes';
import type { Pose } from '../../mapa/vaga';
import type { Palco } from '../palco';
import { corredorLivre } from './corredor';
import { CUIDADOS, noSol } from './cuidado';
import type { TurnoEscalado } from './escala';
import { naFaixa } from './faixa';
import { type CarroDoTurno, carrosDaRua, comoObjeto, montarFrota } from './frota';
import { type Conta, daGasolina, estrelasDoTurno, gorjeta, paciencia } from './gorjeta';
import { NO_QUADRO, PATIO, RECEBENDO, daGuia, inteiroNoPatio, naRampa, noEmbarque, ondeEsta, vagaEm } from './lugar';
import type { MundoDoTurno } from './mundo';
import { Ritmo } from './ritmo';
import { nomeDaVaga } from './rotulo';
import { type Sitio, noDesenho } from './sitio';
import { CONTA, OUTROS_ANTES, Visita } from './visita';

/** Da lataria à calçada, em metros: daqui para lá o cliente reclama do pulo. */
const LONGE = 0.8;
const NA_RAMPA = 'Na rampa, não: ninguém mais sobe nem desce';
/** Quem chega nos primeiros segundos do turno já encontra o manobrista na entrada. */
const LOGO = 20;

export type Fato =
  /** O carro do cliente ficou no estacionamento. */
  | { tipo: 'guardou'; texto: string }
  /** O carro está na porta, e o dono vai pagar. `toques` são os raspões no carro dele. */
  | { tipo: 'entregou'; visita: Visita; conta: Conta; toques: number; paciencia: number; /** Voltou com o tanque mais vazio do que ele deixou. */ gasolina: boolean }
  | { tipo: 'largou'; texto: string }
  /** O cliente tinha pedido um cuidado, e não foi desta vez. */
  | { tipo: 'descuidou'; texto: string }
  | { tipo: 'recusou'; texto: string };

/** O que há para fazer: guardar um carro que ficou na faixa ou levar um até o dono. */
export interface Pedido {
  tipo: 'guardar' | 'buscar';
  visita: Visita;
}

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
 * Um turno do manobrista, com vários clientes ao mesmo tempo. Conta o jantar de cada um, diz o que há para fazer e cobra as
 * consequências; como e em que ordem fazer é com quem joga. Não sabe de tela nem de quem está dirigindo: isso é do
 * `Plantao`. Tudo aqui está nas coordenadas do restaurante.
 */
export class Turno {
  readonly carros: readonly CarroDoTurno[];
  /** Os fregueses da escala e, no fim da lista, as mesas que o ritmo do turno chamou. */
  get visitas(): readonly Visita[] {
    return this.todas;
  }
  private readonly todas: Visita[];
  private readonly ritmo = new Ritmo(this);
  /** O carro em que o manobrista está; nulo é a pé. */
  atual: CarroDoTurno | null = null;
  /** De quem ele disse que ia cuidar, no quadro de chaves. */
  escolhida: Visita | null = null;
  /** Alguém espera na rua porque a faixa encheu. */
  temFila = false;
  tempo = 0;
  /** O que já está no bolso. */
  ganho = 0;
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
  private readonly aReceber = new Map<Visita, number>();
  aoAcontecer: (f: Fato) => void = () => undefined;
  /** Um cliente passou para outra fase sozinho: pediu a conta ou apareceu na porta. */
  aoMudar: (v: Visita) => void = () => undefined;

  /** `jaLa` são os lugares, no restaurante, dos carros que já estavam ali ou na rua em frente e não são do turno. */
  constructor(readonly escala: TurnoEscalado, readonly garagem: readonly FichaCarro[], readonly sitio: Sitio = noDesenho(), jaLa: readonly Pose[] = []) {
    this.carros = montarFrota(escala, garagem, jaLa);
    this.todas = escala.jantares.map((j) => new Visita(j, this.carro(j.carro)));
  }

  get acabou(): boolean {
    return this.visitas.every((v) => v.fase === 'foi');
  }

  /** Quem já devia estar chegando, na ordem. */
  get porVir(): readonly Visita[] {
    return this.visitas.filter((v) => v.fase === 'porVir' && v.jantar.chega! <= this.tempo + this.ritmo.adianto).sort((a, b) => a.jantar.chega! - b.jantar.chega!);
  }

  /** O que há para fazer, com o mais urgente na frente: com fila na rua, é tirar carro da faixa; sem ela, é quem espera na porta. */
  get pedidos(): readonly Pedido[] {
    const peso = ({ tipo, visita: v }: Pedido): number => (tipo === 'guardar' ? (this.temFila ? 0 : 2) : v.fase === 'naPorta' ? 1 : 3);
    // na faixa, o da frente sai primeiro; na porta, quem está lá há mais tempo
    const ordem = ({ tipo, visita: v }: Pedido): number => (tipo === 'guardar' ? -(v.carro.pose?.z ?? 0) : -v.ha);
    // o que já está na porta só espera o dono
    const falta = (v: Visita) => v.carro === this.atual || !this.naPorta(v.carro);
    return this.visitas.flatMap((v) => (falta(v) && this.pedidoDe(v)) || []).sort((a, b) => peso(a) - peso(b) || ordem(a) - ordem(b));
  }

  pedidoDe(v: Visita): Pedido | null {
    if (v.fase === 'conta' || v.fase === 'naPorta') return { tipo: 'buscar', visita: v };
    return v.fase === 'jantando' && !v.guardado ? { tipo: 'guardar', visita: v } : null;
  }

  /** Aquele de que a tela fala agora: o do carro em que ele está, o que ele escolheu no quadro ou o mais urgente. */
  get pedido(): Pedido | null {
    const { atual, escolhida } = this;
    const dele = atual && this.visitaDe(atual);
    return (dele && this.pedidoDe(dele)) || (escolhida && this.pedidoDe(escolhida)) || (this.pedidos[0] ?? null);
  }

  /** O carro de que esse pedido fala. */
  get cliente(): CarroDoTurno | null {
    return this.pedido?.visita.carro ?? null;
  }

  visitaDe(c: CarroDoTurno): Visita | null {
    return this.visitas.find((v) => v.carro === c) ?? null;
  }

  visita(id: string): Visita {
    const v = this.visitas.find((o) => o.id === id);
    if (!v) throw new Error(`${id} não é cliente deste turno`);
    return v;
  }

  /** De 1 a 0. Só quem está de pé na porta perde a paciência. */
  paciencia(v: Visita): number {
    return v.fase === 'naPorta' ? paciencia(v.ha, v.jantar.calma, v.jantar.limite) : 1;
  }

  /** Onde o manobrista começa: na entrada, se alguém já vem vindo, ou ao lado das chaves. */
  get posto(): Pose {
    return this.visitas.some(({ jantar: { chega } }) => chega !== null && chega < LOGO) ? RECEBENDO : NO_QUADRO;
  }

  carro(id: string): CarroDoTurno {
    const c = this.carros.find((v) => v.id === id);
    if (!c) throw new Error(`Não há carro ${id} neste turno`);
    return c;
  }

  onde(c: CarroDoTurno): string {
    return c.pose ? ondeEsta(c.ficha, c.pose) : 'fora';
  }

  /** O pátio, para quem está com este carro, em coordenadas do mundo. */
  missao({ pose }: CarroDoTurno): Missao {
    const { sitio } = this;
    if (!pose) throw new Error('Este carro não está aqui');
    const { x, z, rumo, y } = sitio.levar(pose);
    return {
      id: this.escala.id, nome: this.escala.nome, instrucao: this.escala.resumo, entrada: 'livre', referencia: '',
      inicio: { x, z, rumo, ...(y !== undefined && { y }) }, vaga: sitio.area(PATIO), rumo: 0, guia: null, tempoBom: 0, manobrasBoas: 99,
    };
  }

  /** O carro que já está no estacionamento e dá nome ao mundo do turno, com ele a pé: o do primeiro cliente que está lá, ou qualquer um. */
  get daCasa(): CarroDoTurno {
    return this.visitas.find((v) => v.carro.pose)?.carro ?? this.carros.find((c) => c.pose)!;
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
  passo(p: Pick<MundoDoTurno, 'toques'>, dt: number): void {
    this.tempo += dt;
    const mesa = this.ritmo.passo(dt);
    if (mesa) this.todas.push(mesa);
    for (const v of this.visitas) this.passar(v, dt);
    const novos = p.toques - (this.vistos ?? p.toques);
    this.vistos = p.toques;
    if (novos > 0 && this.atual) this.raspou(this.atual.id, novos);
  }

  /** O relógio de um cliente. */
  private passar(v: Visita, dt: number): void {
    if (v.fase === 'porVir' || v.fase === 'foi') return;
    v.ha += dt;
    if (v.fase === 'jantando' && v.ha >= v.jantar.janta && this.jaPode(v)) v.mudar('conta');
    else if (v.fase === 'conta' && v.ha >= CONTA) v.mudar('naPorta');
    else return;
    this.aoMudar(v);
  }

  /** Já chegou gente bastante depois dele? Quem estava lá antes do turno não espera ninguém. */
  private jaPode(v: Visita): boolean {
    const { chega } = v.jantar;
    if (chega === null) return true;
    const depois = this.visitas.filter((o) => o.jantar.chega !== null && o.jantar.chega > chega);
    return depois.filter((o) => o.fase !== 'porVir').length >= Math.min(OUTROS_ANTES, depois.length);
  }

  /** O dono paga pelo raspão. Se ele não volta neste turno, quem ouve é o cliente que vai pagar a próxima gorjeta. */
  private raspou(id: string, n: number): void {
    this.toques += n;
    const faltam = this.visitas.filter((v) => v.fase !== 'acertando' && v.fase !== 'foi');
    const conta = faltam.find((v) => v.id === id) ?? this.pedido?.visita ?? faltam[0];
    if (conta) this.cobrados.set(conta.id, (this.cobrados.get(conta.id) ?? 0) + n);
    this.raspoes.set(id, (this.raspoes.get(id) ?? 0) + n);
  }

  /** O que ia no banco de trás do carro em que ele está virou. O dono pediu cuidado, e vai saber. */
  sacudiu(): void {
    const v = this.atual && this.visitaDe(this.atual);
    if (v?.jantar.cuidado === 'macio') this.descuidou(v);
  }

  private descuidou(v: Visita): void {
    if (v.descuido) return;
    v.descuido = true;
    this.aoAcontecer({ tipo: 'descuidou', texto: CUIDADOS[v.jantar.cuidado!].ai });
  }

  /** O cliente apareceu na rua, ao volante. */
  chegou(v: Visita): void {
    v.mudar('chegando');
  }

  /** Largou a chave: daqui para a frente o carro é com o manobrista, e o jantar começa a contar. */
  largouAChave(v: Visita): void {
    if (v.fase === 'chegando') v.mudar('jantando');
  }

  /** O dono foi mandado para uma vaga e estacionou ele mesmo. Fora de vaga ou da faixa, o carro ainda é serviço. */
  sozinho(v: Visita): void {
    const { carro } = v;
    const vaga = carro.pose && vagaEm(carro.ficha, carro.pose);
    if (!vaga) return;
    v.guardado = v.sozinho = true;
    this.aoAcontecer({ tipo: 'guardou', texto: `${v.dono} parou na ${vaga.nome}. Sem a sua ajuda, e vai contar para todo mundo.` });
  }

  /** O manobrista desceu do carro em que estava, e ele fica aqui. */
  ficou(p: Pick<MundoDoTurno, 'dele'>): void {
    const { atual, sitio: { frente } } = this;
    if (!atual) return;
    const recusar = (texto: string) => this.aoAcontecer({ tipo: 'recusou', texto });
    const pose = (atual.pose = this.sitio.poseDe(p.dele));
    if (naRampa(pose)) return recusar(NA_RAMPA);
    const v = this.visitaDe(atual);
    const pedido = v && this.pedidoDe(v);
    if (pedido?.tipo === 'buscar') {
      // quem o entrega é o dono, quando chega perto: aqui o carro só espera por ele
      if (noEmbarque(pose, frente)) return this.aoAcontecer({ tipo: 'largou', texto: pedido.visita.fase === 'conta' ? `${v!.dono} ainda está na conta. O carro já está na porta.` : '' });
      this.atrapalha(atual);
      return pedido.visita.fase === 'naPorta' ? recusar(`${v!.dono} espera na porta do restaurante`) : this.aoAcontecer({ tipo: 'largou', texto: '' });
    }
    if (pedido?.tipo !== 'guardar') {
      this.atrapalha(atual);
      return this.aoAcontecer({ tipo: 'largou', texto: '' });
    }
    if (!inteiroNoPatio(atual.ficha, pose)) return recusar('Carro de cliente fica no estacionamento');
    if (naFaixa(pose)) return recusar('Na faixa de entrega, não: o próximo não tem onde parar');
    const fechado = this.atrapalha(atual);
    v!.guardado = true;
    if (this.escolhida === v) this.escolhida = null;
    this.aoAcontecer({ tipo: 'guardou', texto: this.comentario(atual, fechado) });
    if (v!.jantar.cuidado === 'coberto' && noSol(pose)) this.descuidou(v!);
  }

  /** Está parado onde o dono entra nele? */
  naPorta(c: CarroDoTurno): boolean {
    return !!c.pose && noEmbarque(c.pose, this.sitio.frente);
  }

  /** Vê se este carro ficou no meio do corredor, e guarda para a conta do dono. */
  private atrapalha(c: CarroDoTurno): boolean {
    // os da faixa passam, e não contam
    const fechado = !corredorLivre(this.carros.filter((o) => o !== c && o.pose && !naFaixa(o.pose)), c);
    if (fechado) this.noCaminho.add(c.id);
    else this.noCaminho.delete(c.id);
    return fechado;
  }

  /** O dono e o carro se encontraram na porta. `tanque` são os litros com que ele volta. */
  entregar(v: Visita, tanque: number): void {
    if (v.fase !== 'naPorta') return;
    const { carro, jantar: { base } } = v;
    const sumiu = (carro.recebido ?? tanque) - tanque;
    const sobrou = this.paciencia(v);
    const longe = !!carro.pose && daGuia(carro.ficha, carro.pose, this.sitio.frente) > LONGE;
    const conta = gorjeta({ base, paciencia: sobrou, toques: this.cobrados.get(v.id) ?? 0, corredor: this.noCaminho.has(v.id), longe, sumiu, naRua: v.naRua, sozinho: v.sozinho, ...(v.jantar.cuidado && { cuidado: v.jantar.cuidado, descuido: v.descuido }), ...(v.jantar.pista === 'rapido' && { comPressa: v.ha }) });
    this.aReceber.set(v, conta.valor);
    this.servicos.push({ dono: v.dono, conta });
    v.mudar('acertando');
    if (this.escolhida === v) this.escolhida = null;
    this.aoAcontecer({ tipo: 'entregou', visita: v, conta, toques: this.raspoes.get(v.id) ?? 0, paciencia: sobrou, gasolina: daGasolina(sumiu) > 0 });
  }

  /** O dinheiro trocou de mão. Devolve quanto. */
  pagar(v: Visita): number {
    const valor = this.aReceber.get(v) ?? 0;
    this.ganho += valor;
    this.aReceber.delete(v);
    return valor;
  }

  /** O dono saiu com o carro. */
  foiEmbora(v: Visita): void {
    v.mudar('foi');
    v.carro.pose = null;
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

  /** Uma linha sobre a noite: quantos carros na faixa, quem espera na rua, quantos à mesa. */
  get movimento(): string {
    const quantos = (n: number, um: string, varios: string) => (n ? [n === 1 ? um : `${n} ${varios}`] : []);
    const { visitas } = this;
    const naFila = visitas.filter((v) => v.fase === 'chegando' && v.naRua > 0).length;
    return [
      ...quantos(visitas.filter((v) => v.fase === 'jantando' && !v.guardado).length, 'um carro na faixa', 'carros na faixa'),
      ...quantos(naFila, 'um esperando na rua', 'esperando na rua'),
      ...quantos(visitas.filter((v) => v.fase === 'jantando').length, 'um cliente à mesa', 'clientes à mesa'),
    ].join(', ');
  }

  get fechamento(): Fechamento {
    const possivel = this.visitas.reduce((s, { jantar: { base } }) => s + base, 0);
    return { id: this.escala.id, ganho: this.ganho, possivel, estrelas: estrelasDoTurno(this.ganho, possivel), tempo: this.tempo, toques: this.toques, servicos: this.servicos };
  }
}
