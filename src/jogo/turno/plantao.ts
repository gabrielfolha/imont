import type { CarroDaRua } from '../../fisica/frota';
import { type V3, rumoDe } from '../../fisica/matematica';
import type { Objeto } from '../../mapa/objetos';
import type { Pose } from '../../mapa/vaga';
import type { Palco } from '../palco';
import type { Juiz, Partida } from '../partida';
import { meioDaVaga } from '../via';
import { CORES } from './escala';
import { type CarroDoTurno, comoObjeto } from './frota';
import { NO_QUADRO, chegada, ondeEsta } from './lugar';
import { naFrenteDe } from './presos';
import { type Rotulo, doDono, lugarEmPalavras } from './rotulo';
import type { Fato, Fechamento, Turno } from './turno';

/** Quanto se lê o recado do cliente antes de vir o próximo, em segundos. */
export const RECADO = 3.4;
/** O carro que chega espera até isto (s) para não aparecer do nada na frente de quem olha. */
const SEM_OLHAR = 6;
/** Andou mais que isto (m), a pé ou de carro: saiu do lugar. */
const SAIU = 0.7;

const poseDe = ({ objeto: { pos, rot } }: CarroDaRua): Pose => ({ x: pos[0], z: pos[2], y: pos[1], rumo: rumoDe(rot) });
const longe = (a: Pose, b: Pose): number => Math.hypot(a.x - b.x, a.z - b.z);

/** Para onde o manobrista vai agora. */
export interface Destino {
  onde: Pose;
  que: 'carro' | 'vaga';
}

/** Um carro que importa para o pedido em curso. */
export interface Marca {
  objeto: Objeto;
  papel: NonNullable<Rotulo['papel']>;
}

/** Os nomes das tintas, para os carros que não são do turno. */
const TINTAS = new Map<string, string>(Object.values(CORES).map(({ nome, cor }) => [cor, nome]));

/**
 * O turno jogado num mundo só, a pé e de carro: anda até o carro, qualquer um, dirige, desce, e o serviço
 * termina quando ele desce. Nada recomeça entre um carro e outro: o que chega entra no mapa e o que foi entregue sai
 * dele. O `Turno` diz o que o cliente quer e quanto paga; aqui se liga isso aos carros da `Partida`. Não sabe de tela.
 */
export class Plantao implements Juiz {
  partida!: Partida;
  /** O próximo cliente chamou. */
  aoPedir: () => void = () => undefined;
  aoAcontecer: (f: Fato) => void = () => undefined;
  aoAcabar: (f: Fechamento) => void = () => undefined;
  private readonly porPlaca: Map<string, CarroDoTurno>;
  /** O carro que ele procurou no quadro e em que ainda não entrou. */
  private procurado: CarroDoTurno | null = null;
  /** Quem está na frente do carro pedido e não o deixa sair, agora. */
  presos: readonly CarroDaRua[] = [];
  /** Já está com o dono e vai embora quando ninguém estiver olhando. */
  private entregue: CarroDaRua | null = null;
  /** Onde estava o carro quando ele sentou. */
  private sentou: Pose | null = null;
  private espera = 0;
  private fechado = false;
  private vista = -1;

  constructor(readonly turno: Turno) {
    this.porPlaca = new Map(turno.carros.map((c) => [c.placa, c]));
    turno.aoAcontecer = (f) => this.aconteceu(f);
  }

  /** O começo: ele a pé ao lado do quadro de chaves, e cada carro como o dono deixou. */
  get palco(): Palco {
    const { turno } = this;
    const { cliente, pedido } = turno;
    const { x, z } = cliente.pose!;
    const rumo = pedido.tipo === 'guardar' ? Math.atan2(x - NO_QUADRO.x, z - NO_QUADRO.z) : NO_QUADRO.rumo;
    return { ...turno.palco(cliente), carro: { cor: cliente.cor.cor, placa: cliente.placa, dono: { tipo: 'cliente', id: cliente.id } }, aPe: { ...NO_QUADRO, rumo } };
  }

  comecar(p: Partida): void {
    this.partida = p;
    p.juiz = this;
    this.olhar();
    this.presos = this.quemPrende();
  }

  /** Quem é este carro no turno; nulo para os da rua. */
  de(c: CarroDaRua): CarroDoTurno | null {
    return this.porPlaca.get(c.identidade.placa) ?? null;
  }

  /** Onde este carro está de verdade; nulo se ainda não chegou ou já foi. */
  carro({ placa }: CarroDoTurno): CarroDaRua | null {
    return this.partida.frota.carros.find((c) => c.identidade.placa === placa) ?? null;
  }

  /** O que não deixa ele entrar neste carro. Só o que já foi entregue: em todos os outros ele entra. */
  barra(c: CarroDaRua): string | null {
    return c === this.entregue ? 'Esse já está com o dono' : null;
  }

  /** De quem é este carro, qual é, onde está e o que ele é para o pedido em curso. */
  rotulo = (c: CarroDaRua): Rotulo => {
    const { turno, presos } = this;
    const { ficha } = c.carro;
    const { cor } = c.identidade;
    const t = this.de(c);
    const tinta = t?.cor.nome ?? TINTAS.get(cor);
    return {
      carro: tinta ? `${ficha.nome} ${tinta}` : ficha.nome,
      doDono: t ? doDono(t.dono) : 'de quem mora na rua',
      lugar: lugarEmPalavras(ondeEsta(ficha, poseDe(c))),
      cor,
      papel: presos.includes(c) ? 'prende' : t === turno.cliente && !turno.resolvido ? 'pedido' : null,
    };
  };

  /** Quem não deixa o pedido sair e, por último, o pedido. */
  get marcas(): Marca[] {
    const { presos, turno } = this;
    const pedido = this.partida && !turno.resolvido ? this.carro(turno.cliente) : null;
    return [...presos.map(({ objeto }): Marca => ({ objeto, papel: 'prende' })), ...(pedido ? [{ objeto: pedido.objeto, papel: 'pedido' } as const] : [])];
  }

  /** O marcador passa a apontar para este carro, até ele sentar ao volante de algum. */
  procurar(id: string): void {
    this.procurado = this.turno.carro(id);
  }

  /** Para onde ir agora. Nulo quando é com ele: levou outro carro para um lugar que ele escolhe, ou espera o próximo cliente. */
  get destino(): Destino | null {
    const { turno, partida: p } = this;
    const { cliente } = turno;
    // enquanto a cortina fecha, o mundo do turno ainda não existe e o jogo já pergunta
    if (!p || turno.resolvido) return null;
    if (p.dirigindo) {
      if (this.de(p.dele) !== cliente) return null;
      const [x, z] = meioDaVaga(p.missao.vaga);
      return { que: 'vaga', onde: { x, z, rumo: 0 } };
    }
    const { pose } = this.proximoCarro;
    return pose ? { que: 'carro', onde: pose } : null;
  }

  /** O carro que ele vai pegar: o que procurou no quadro ou o do cliente. */
  private get proximoCarro(): CarroDoTurno {
    return this.procurado ?? this.turno.cliente;
  }

  /** O mesmo, na rua. Nulo enquanto não há o que buscar. */
  get esperado(): CarroDaRua | null {
    return this.partida && !this.turno.resolvido ? this.carro(this.proximoCarro) : null;
  }

  passo(p: Partida, dt: number): void {
    const { turno } = this;
    const antes = turno.atual;
    turno.atual = p.dirigindo ? this.de(p.dele) : null;
    if (turno.atual && turno.atual !== antes) {
      this.sentou = poseDe(p.dele);
      this.procurado = null;
      turno.valendo = true;
    }
    turno.passo(p, dt);
  }

  ficou(p: Partida, desceu: boolean): void {
    // só puxou o freio de mão: ainda está no carro e pode mudar de ideia
    if (!desceu) return;
    this.olhar();
    this.turno.ficou(p);
  }

  /** Um quadro com o jogo andando. `pes` é onde ele está, se está de pé na rua; `aVista`, se a câmera vê aquele ponto. */
  avancar(dt: number, pes: Pose | null, aVista: (onde: V3) => boolean): void {
    const { turno, partida } = this;
    if (partida.frota.versao !== this.vista) this.olhar();
    this.presos = this.quemPrende();
    if (pes && longe(pes, NO_QUADRO) > SAIU) turno.valendo = true;
    if (this.entregue) this.despedir(this.entregue, pes, aVista);
    if (!turno.resolvido || this.fechado) return;
    this.espera -= dt;
    if (this.espera > 0) return;
    if (turno.acabou) {
      this.fechado = true;
      return this.aoAcabar(turno.fechamento);
    }
    if (this.espera > -SEM_OLHAR && this.chegaria(aVista)) return;
    this.chamar();
  }

  /** O próximo chega de carro, e bem na frente de quem está olhando? */
  private chegaria(aVista: (onde: V3) => boolean): boolean {
    const { turno } = this;
    const { proximo } = turno;
    if (proximo?.tipo !== 'guardar') return false;
    const { x, z } = chegada(turno.carro(proximo.carro).ficha, this.partida.frota.carros.map(poseDe));
    return aVista([x, 0.5, z]);
  }

  private chamar(): void {
    const { turno, partida, entregue } = this;
    turno.chamar(entregue ? [poseDe(entregue)] : []);
    const { cliente } = turno;
    if (!this.carro(cliente)) partida.chegar(comoObjeto(cliente, turno.mapa.altura));
    partida.trocarMissao(turno.missao(cliente));
    this.presos = this.quemPrende();
    this.aoPedir();
  }

  private quemPrende(): readonly CarroDaRua[] {
    const { turno, partida } = this;
    const pedido = turno.pedido.tipo === 'buscar' && !turno.resolvido ? this.carro(turno.cliente) : null;
    if (!pedido) return [];
    const parado = (c: CarroDaRua) => ({ c, ficha: c.carro.ficha, pose: poseDe(c) });
    return naFrenteDe(parado(pedido), partida.frota.carros.filter((c) => c !== pedido).map(parado)).map(({ c }) => c);
  }

  /** Os carros do turno estão onde a física os deixou, e não onde alguém os pôs: pancada também muda de lugar. */
  private olhar(): void {
    const { frota } = this.partida;
    this.vista = frota.versao;
    for (const c of frota.carros) {
      const t = this.de(c);
      if (t?.pose) t.pose = poseDe(c);
    }
  }

  private aconteceu(f: Fato): void {
    const { turno, partida: p } = this;
    // desceu sem ter tirado o carro do lugar: não há o que dizer
    if (f.tipo === 'recusou' && (!this.sentou || longe(this.sentou, poseDe(p.dele)) < SAIU)) return;
    if (f.tipo === 'largou') return;
    if (f.tipo === 'fechou') {
      if (turno.pedido.tipo === 'buscar') this.entregue = p.dele;
      this.espera = RECADO;
    }
    this.aoAcontecer(f);
  }

  /** O dono vai embora com o carro, quando ninguém está olhando. */
  private despedir(c: CarroDaRua, pes: Pose | null, aVista: (onde: V3) => boolean): void {
    const { partida: p } = this;
    if (aVista(c.objeto.pos)) return;
    if (c === p.dele) {
      if (!pes) return;
      const [outro] = p.frota.carros.filter((o) => o !== c).sort((a, b) => longe(poseDe(a), pes) - longe(poseDe(b), pes));
      p.escolher(outro!);
    }
    p.tirar(c);
    this.entregue = null;
  }
}
