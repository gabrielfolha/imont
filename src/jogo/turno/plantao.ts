import type { CarroDaRua } from '../../fisica/frota';
import type { V3 } from '../../fisica/matematica';
import type { Pose } from '../../mapa/vaga';
import type { Palco } from '../palco';
import type { Juiz, Partida } from '../partida';
import { Chofer } from './chofer';
import { type CarroDoTurno, comoObjeto } from './frota';
import { EMBARQUE, ENTRADA, NO_QUADRO, PATIO, PORTA_DA_CASA, chegada, dentroDo } from './lugar';
import { NaHora, type Porta } from './porta';
import { type Trajeto, daRuaAte, ruaAfora } from './rua';
import type { Fato, Fechamento, Turno } from './turno';

/** Quanto se lê o recado antes de vir o próximo cliente, em segundos. */
export const RECADO = 3;
/** O cliente seguinte dá este tempo para o manobrista voltar à porta, em segundos. Mais perto que `EM_CASA` (m), já voltou. */
export const VOLTA = 22;
const EM_CASA = 9;
/** O carro que chega espera até isto (s) para não aparecer do nada na frente de quem olha. */
const SEM_OLHAR = 6;
/** Depois disto (s), o dono já foi, tenha ou não acertado as contas. */
const PRAZO = 60;
/** Andou mais que isto (m), a pé ou de carro: saiu do lugar. */
const SAIU = 0.7;
/** De quão longe (m) a chave na mão faz o carro piscar. */
const CONTROLE = 13;

const longe = (a: Pose, b: Pose): number => Math.hypot(a.x - b.x, a.z - b.z);
const mesmoAndar = (a: Pose, b: Pose): boolean => Math.abs((a.y ?? 0) - (b.y ?? 0)) < 1.6;

/** Para onde o manobrista vai agora, em coordenadas do mundo. */
export interface Destino {
  onde: Pose;
  que: 'chave' | 'carro' | 'vaga';
}

/** O que a tela mostra e toca conforme o turno anda. */
export interface Plateia {
  /** O próximo cliente chamou. */
  aoPedir(): void;
  aoAcontecer(f: Fato): void;
  /** Dinheiro no bolso, ou zero. */
  aoGanhar(valor: number): void;
  /** A chave que ele tem na mão é a deste carro: o alarme responde. */
  aoDestravar(c: CarroDaRua): void;
  aoAcabar(f: Fechamento): void;
}

const NINGUEM: Plateia = { aoPedir: () => undefined, aoAcontecer: () => undefined, aoGanhar: () => undefined, aoDestravar: () => undefined, aoAcabar: () => undefined };

/**
 * O turno jogado num mundo só, a pé e de carro. O cliente chega dirigindo, desce e dá a chave; as outras estão no quadro.
 * O manobrista anda até o carro, dirige e desce, e o serviço termina quando ele desce. Nada recomeça entre um carro e outro:
 * quem chega entra no mapa e quem recebe o carro vai embora com ele. O `Turno` diz o que o cliente quer e quanto paga; aqui
 * se liga isso aos carros da `Partida` e às pessoas da `Porta`. Não sabe de tela.
 */
export class Plantao implements Juiz {
  /** As chaves que estão com ele. */
  readonly naMao = new Set<CarroDoTurno>();
  partida!: Partida;
  plateia: Plateia = NINGUEM;
  private readonly porPlaca: Map<string, CarroDoTurno>;
  /** A última chave que ele pegou e ainda não usou. */
  private ultima: CarroDoTurno | null = null;
  /** Já responderam ao controle. */
  private readonly destravados = new Set<CarroDoTurno>();
  /** O cliente que vem vindo pela rua, e o que vai embora. */
  private vindo: { chofer: Chofer; carro: CarroDaRua } | null = null;
  private indo: { chofer: Chofer | null; carro: CarroDaRua } | null = null;
  /** Já é do dono, que está acertando as contas ou entrando nele. */
  private entregue: CarroDaRua | null = null;
  /** Onde estava o carro quando ele sentou. */
  private sentou: Pose | null = null;
  /** Quanto falta para a próxima cena e, passado isso, quanto se esperou por ela. */
  private espera = Infinity;
  private fechado = false;
  private vista = -1;

  constructor(readonly turno: Turno, private readonly porta: Porta = new NaHora()) {
    this.porPlaca = new Map(turno.carros.map((c) => [c.placa, c]));
    turno.aoAcontecer = (f) => this.aconteceu(f);
    porta.aoDarChave = () => this.naMao.add(this.turno.cliente);
    porta.aoPagar = () => this.pagou();
    porta.aoPartir = () => this.partiu();
  }

  /** O começo: ele de pé no posto, e cada carro como o dono deixou. */
  get palco(): Palco {
    const { turno } = this;
    const { cliente, posto, sitio } = turno;
    return { ...turno.palco(cliente), carro: { cor: cliente.cor.cor, placa: cliente.placa, dono: { tipo: 'cliente', id: cliente.id } }, aPe: sitio.levar(posto) };
  }

  comecar(p: Partida): void {
    this.partida = p;
    p.juiz = this;
    this.atender();
  }

  /** O turno foi largado no meio: ninguém fica na calçada. */
  zerar(): void {
    this.porta.zerar();
  }

  /** Quem é este carro no turno; nulo para os da rua. */
  de(c: CarroDaRua): CarroDoTurno | null {
    return this.porPlaca.get(c.identidade.placa) ?? null;
  }

  /** Onde este carro está de verdade; nulo se ainda não chegou ou já foi. */
  carro({ placa }: CarroDoTurno): CarroDaRua | null {
    return this.partida.frota.carros.find((c) => c.identidade.placa === placa) ?? null;
  }

  /** O que não deixa ele entrar neste carro; nulo se a chave está na mão. */
  barra(c: CarroDaRua): string | null {
    const t = this.de(c);
    const { cliente, pedido } = this.turno;
    if (!t) return 'Esse é de quem mora na rua';
    if (c === this.entregue || c === this.indo?.carro) return `Esse já está com ${t.dono}`;
    // a porta aberta é a do carro da vez, e só ele tem portas de verdade
    if (this.porta.passando && c !== this.partida.dele) return `Espere ${cliente.dono} passar pela porta`;
    if (this.naMao.has(t)) return null;
    return t === cliente && pedido.tipo === 'guardar' && !this.turno.resolvido ? `${t.dono} ainda está com a chave` : 'A chave deste está no quadro';
  }

  /** Com quem está a chave deste carro. */
  chaveCom = (t: CarroDoTurno): 'quadro' | 'voce' | 'dono' => {
    if (this.naMao.has(t)) return 'voce';
    const { cliente, pedido, resolvido } = this.turno;
    if (t !== cliente) return 'quadro';
    return (pedido.tipo === 'guardar') === resolvido ? 'quadro' : 'dono';
  };

  /** Pega uma chave no quadro. Quem vai tirar outro da frente já leva junto a que o cliente pediu. */
  pegar(id: string): void {
    const { turno } = this;
    const { cliente, pedido } = turno;
    const c = turno.carro(id);
    for (const t of pedido.tipo === 'buscar' && !turno.resolvido ? [cliente, c] : [c]) {
      this.naMao.add(t);
      this.destravados.delete(t);
    }
    this.ultima = c;
    turno.valendo = true;
    this.destravar(c);
  }

  private destravar(t: CarroDoTurno): void {
    const c = this.carro(t);
    if (c) this.plateia.aoDestravar(c);
  }

  /** Para onde ir agora. Nulo quando é com ele: um lugar que ele escolhe, ou espera o próximo cliente. */
  get destino(): Destino | null {
    const { turno, partida: p } = this;
    const { cliente, pedido, sitio } = turno;
    if (turno.resolvido) return null;
    if (p.dirigindo) {
      if (this.de(p.dele) !== cliente) return null;
      if (pedido.tipo === 'buscar') return { que: 'vaga', onde: sitio.levar({ x: (EMBARQUE.x0 + EMBARQUE.x1) / 2, z: EMBARQUE.z1 - 1.6, rumo: 0 }) };
      const { x, z } = sitio.poseDe(p.dele);
      // do portão para dentro, quem escolhe a vaga é ele
      return dentroDo(PATIO, x, z) ? null : { que: 'vaga', onde: sitio.levar(ENTRADA) };
    }
    const c = this.ultima ?? (this.naMao.has(cliente) ? cliente : null);
    if (c?.pose) return { que: 'carro', onde: sitio.levar(c.pose) };
    if (pedido.tipo === 'buscar') return { que: 'chave', onde: sitio.levar(NO_QUADRO) };
    const quem = this.porta.onde;
    return quem && { que: 'chave', onde: quem };
  }

  passo(p: Partida, dt: number): void {
    const { turno } = this;
    const antes = turno.atual;
    turno.atual = p.dirigindo ? this.de(p.dele) : null;
    if (turno.atual && turno.atual !== antes) {
      this.sentou = turno.sitio.poseDe(p.dele);
      this.ultima = null;
      turno.valendo = true;
    }
    turno.passo(p, dt);
  }

  ficou(p: Partida, desceu: boolean): void {
    const { turno } = this;
    if (desceu) {
      this.olhar();
      return turno.ficou(p);
    }
    // só puxou o freio de mão: ainda está no carro e pode mudar de ideia, mas o dono já se anima
    const c = this.de(p.dele);
    if (!c || c !== turno.cliente || turno.resolvido || turno.pedido.tipo !== 'buscar') return;
    c.pose = turno.sitio.poseDe(p.dele);
    if (turno.naPorta(c)) this.porta.chamar();
  }

  /** Um quadro com o jogo andando. `pes` é onde ele está no mundo, se está de pé na rua; `aVista`, se a câmera vê aquele ponto. */
  avancar(dt: number, pes: Pose | null, aVista: (onde: V3) => boolean): void {
    const { turno, partida } = this;
    if (partida.frota.versao !== this.vista) this.olhar();
    const aqui = pes && turno.sitio.trazer(pes);
    if (aqui) this.aPe(aqui);
    if (this.vindo) this.chegar(this.vindo, dt, pes);
    if (this.indo) this.despedir(this.indo, dt, pes, aVista);
    if (!turno.resolvido || this.fechado) return;
    this.espera -= dt;
    if (this.espera > 0) return;
    if (this.entregue) return this.porta.apressar();
    if (turno.acabou) {
      this.fechado = true;
      return this.plateia.aoAcabar(turno.fechamento);
    }
    // jantar leva tempo, e ele tem que voltar a pé
    if (this.espera > -VOLTA && !(aqui && mesmoAndar(aqui, NO_QUADRO) && longe(aqui, PORTA_DA_CASA) < EM_CASA)) return;
    if (this.espera > -VOLTA - SEM_OLHAR && this.apareceria(aVista)) return;
    this.chamar();
  }

  private aPe(aqui: Pose): void {
    const { turno } = this;
    if (longe(aqui, turno.posto) > SAIU && !turno.valendo) turno.valendo = true;
    for (const c of this.naMao) {
      if (this.destravados.has(c) || !c.pose || !mesmoAndar(aqui, c.pose) || longe(aqui, c.pose) > CONTROLE) continue;
      this.destravados.add(c);
      this.destravar(c);
    }
  }

  /** Lugares tomados por quem já não é do turno, e por quem é de outra história. */
  private get outros(): Pose[] {
    const { sitio } = this.turno;
    return this.partida.frota.carros.filter((c) => !this.de(c)?.pose || c === this.entregue || c === this.indo?.carro).map((c) => sitio.poseDe(c));
  }

  /** O próximo chega de carro, e começaria bem na frente de quem está olhando? */
  private apareceria(aVista: (onde: V3) => boolean): boolean {
    const { turno } = this;
    const { proximo, sitio } = turno;
    if (proximo?.tipo !== 'guardar') return false;
    const { ficha } = turno.carro(proximo.carro);
    const todos = this.partida.frota.carros.map((c) => sitio.poseDe(c));
    const { de } = daRuaAte(sitio, chegada(ficha, todos), todos);
    return aVista(sitio.noChao(de, 0.5));
  }

  /** O próximo cliente: chega dirigindo ou sai do restaurante. */
  private chamar(): void {
    const { turno, partida } = this;
    turno.chamar(this.outros);
    this.espera = Infinity;
    const { cliente } = turno;
    if (!this.carro(cliente)) partida.chegar(comoObjeto(cliente, turno.sitio));
    partida.trocarMissao(turno.missao(cliente));
    this.atender();
    this.plateia.aoPedir();
  }

  private atender(): void {
    const { turno, partida } = this;
    const { cliente, pedido, sitio } = turno;
    if (pedido.tipo === 'buscar') return this.porta.atender(null);
    const carro = this.carro(cliente)!;
    const outros = partida.frota.carros.filter((c) => c !== carro).map((c) => sitio.poseDe(c));
    const { de, ate }: Trajeto = daRuaAte(sitio, cliente.pose!, outros);
    const { pos, rot } = comoObjeto({ ...cliente, pose: de }, sitio);
    carro.carro.colocar(pos, rot);
    partida.frota.saltar(carro);
    cliente.pose = de;
    this.vindo = { carro, chofer: new Chofer(carro, sitio.levar(ate), partida.frota) };
    // com ele a pé, o carro que chega já vem com portas e com o dono dentro
    if (partida.dirigindo) return;
    partida.escolher(carro);
    this.porta.vir(carro);
  }

  private chegar(v: NonNullable<Plantao['vindo']>, dt: number, pes: Pose | null): void {
    // alguém tomou o volante dele
    if (this.partida.dirigindo && this.partida.dele === v.carro) return void (this.vindo = null);
    v.chofer.passo(dt, pes);
    if (!v.chofer.parou) return;
    // quem está noutro carro atende depois: o dono espera sentado
    if (this.partida.dele !== v.carro) {
      if (!pes) return;
      this.partida.escolher(v.carro);
    }
    this.vindo = null;
    this.porta.atender(v.carro);
  }

  /** Os carros do turno estão onde a física os deixou, e não onde alguém os pôs: pancada também muda de lugar. */
  private olhar(): void {
    const { frota } = this.partida;
    this.vista = frota.versao;
    for (const c of frota.carros) {
      const t = this.de(c);
      if (t?.pose) t.pose = this.turno.sitio.poseDe(c);
    }
  }

  private aconteceu(f: Fato): void {
    const { turno, partida: p } = this;
    const { cliente } = turno;
    // desceu sem ter tirado o carro do lugar: não há o que dizer
    if (f.tipo === 'recusou' && (!this.sentou || longe(this.sentou, turno.sitio.poseDe(p.dele)) < SAIU)) return;
    if (f.tipo === 'guardou') {
      this.naMao.delete(cliente);
      this.espera = RECADO;
    }
    if (f.tipo === 'entregou') {
      this.entregue = p.dele;
      this.espera = PRAZO;
      this.porta.entregar(p.dele, { valor: f.conta.valor, toques: f.toques, paciencia: f.paciencia });
    }
    this.plateia.aoAcontecer(f);
  }

  private pagou(): void {
    this.naMao.delete(this.turno.cliente);
    this.plateia.aoGanhar(this.turno.pagar());
  }

  /** O dono está ao volante: sai pela rua, se o caminho dela está livre. */
  private partiu(): void {
    const { entregue: carro, turno: { sitio }, partida: { frota } } = this;
    if (!carro) return;
    this.entregue = null;
    const ate = ruaAfora(sitio, sitio.poseDe(carro));
    this.indo = { carro, chofer: ate && new Chofer(carro, sitio.levar(ate), frota) };
    this.espera = Math.min(this.espera, RECADO);
  }

  /** Some no fim da rua, ou onde estiver quando ninguém está olhando. */
  private despedir(i: NonNullable<Plantao['indo']>, dt: number, pes: Pose | null, aVista: (onde: V3) => boolean): void {
    const { partida: p } = this;
    const { carro, chofer } = i;
    chofer?.passo(dt, pes);
    const { pos } = carro.objeto;
    const perto = pes && Math.hypot(pes.x - pos[0], pes.z - pos[2]) < 14;
    if (aVista(pos) || (chofer && !chofer.parou && perto)) return;
    if (carro === p.dele) {
      if (!pes) return;
      const [outro] = p.frota.carros.filter((o) => o !== carro).sort((a, b) => ateEle(a, pes) - ateEle(b, pes));
      p.escolher(outro!);
    }
    this.porta.despedir();
    p.tirar(carro);
    this.indo = null;
  }
}

const ateEle = ({ objeto: { pos } }: CarroDaRua, p: Pose): number => Math.hypot(pos[0] - p.x, pos[2] - p.z);
