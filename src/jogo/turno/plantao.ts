import type { CarroDaRua } from '../../fisica/frota';
import { type V3, rumoDe } from '../../fisica/matematica';
import type { Objeto } from '../../mapa/objetos';
import { type Pose, cantos } from '../../mapa/vaga';
import type { Palco } from '../palco';
import { DO_JOGADOR } from '../partida';
import type { Aceno } from './aceno';
import { BancoDeTras } from './cuidado';
import { CORES } from './escala';
import { FilaDaRua } from './fila-da-rua';
import { type CarroDoTurno, comoObjeto } from './frota';
import { ENTRADA, PATIO, dentroDo, embarque, noAlto, ondeEsta, vagasLivres } from './lugar';
import type { MundoDoTurno, OuvinteDoTurno } from './mundo';
import { NaHora, type Porta } from './porta';
import { naFrenteDe } from './presos';
import { type Rotulo, doDono, lugarEmPalavras } from './rotulo';
import type { Fato, Fechamento, Turno } from './turno';
import { type Sinal, VaiVem } from './vaivem';
import type { Visita } from './visita';

/** Quanto se lê um recado, em segundos. O fim do turno espera por ele. */
export const RECADO = 3;
/** Depois disto (s), o dono já foi, tenha ou não acertado as contas. */
const PRAZO = 60;
/** Andou mais que isto (m) de carro: saiu do lugar. */
const SAIU = 0.7;
/** De quão longe (m) o controle faz o carro pedido piscar. */
const CONTROLE = 13;

/** O caminho do corredor do fundo até o portão de saída: com um carro pedido aqui, já se começa a segurar a rua. */
const SAIDA_DO_PATIO = { x0: -17, x1: -8, z0: -9, z1: 15 };

const longe = (a: Pose, b: Pose): number => Math.hypot(a.x - b.x, a.z - b.z);
const mesmoAndar = (a: Pose, b: Pose): boolean => Math.abs((a.y ?? 0) - (b.y ?? 0)) < 1.6;

/** Para onde o manobrista vai agora, em coordenadas do mundo. */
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

/** O turno visto de cima, em coordenadas do mundo. */
export interface NoMapa {
  destino: Destino | null;
  /** Onde o carro do cliente tem que ficar: o pátio ou a frente da porta. */
  area: readonly Ponto[];
  livres: readonly { cantos: readonly Ponto[]; y: number; alto: boolean }[];
  /** Os carros a destacar: quem não deixa o pedido sair e, por último, o pedido. */
  marcas: readonly Marca[];
}
type Ponto = [x: number, z: number];

/** O que a tela mostra e toca conforme o turno anda. */
export interface Plateia {
  /** Um cliente pediu a conta, ou já apareceu na porta: a fase dele diz qual. */
  aoPedir(v: Visita): void;
  /** Este vai esperar encostado na guia: a faixa encheu ou, com `fechado`, um carro parado não deixa entrar. */
  aoLotar(v: Visita, fechado: boolean): void;
  /** Este parou na faixa com o manobrista por perto, e espera ele dizer onde larga o carro. */
  aoPerguntar(v: Visita): void;
  aoAcontecer(f: Fato): void;
  /** Dinheiro no bolso, ou zero. */
  aoGanhar(valor: number): void;
  /** O controle deste carro foi apertado: o alarme responde. */
  aoDestravar(c: CarroDaRua): void;
  /** Um cliente que espera na rua chamou; com `fechado`, porque um carro parado não o deixa entrar. */
  aoBuzinar(c: CarroDaRua, bravo: boolean, fechado: boolean): void;
  aoAcabar(f: Fechamento): void;
}

const NADA = () => undefined;
const NINGUEM: Plateia = { aoPedir: NADA, aoLotar: NADA, aoPerguntar: NADA, aoAcontecer: NADA, aoGanhar: NADA, aoDestravar: NADA, aoBuzinar: NADA, aoAcabar: NADA };

/**
 * O turno jogado num mundo só, a pé e de carro. O cliente entra dirigindo, para na faixa de entrega e larga a chave. O
 * manobrista anda até um carro, qualquer um, dirige e desce, e o serviço termina quando ele desce. Nada recomeça entre um
 * carro e outro, e há vários clientes ao mesmo tempo: o `Turno` diz o que cada um quer e quanto paga; aqui se liga isso aos
 * carros do mundo e às pessoas da `Porta`. Não sabe de tela.
 */
export class Plantao implements OuvinteDoTurno {
  partida!: MundoDoTurno;
  plateia: Plateia = NINGUEM;
  private readonly porPlaca: Map<string, CarroDoTurno>;
  /** O carro que ele procurou no quadro e em que ainda não entrou. */
  private procurado: CarroDoTurno | null = null;
  /** Quem está na frente do carro pedido e não o deixa sair, agora. */
  presos: readonly CarroDaRua[] = [];
  /** Os carros pedidos que já responderam ao controle. */
  private readonly piscaram = new Set<Visita>();
  private vaivem: VaiVem | null = null;
  /** Os donos que já sentaram, e saem no quadro seguinte: o manobrista ainda está largando o carro. */
  private readonly partindo: Visita[] = [];
  /** Onde estava o carro quando ele sentou. */
  private sentou: Pose | null = null;
  /** Há quanto tempo o último cliente foi embora. */
  private vazio = 0;
  private fechado = false;
  private vista = -1;
  private readonly bancoDeTras = new BancoDeTras();
  /** Quem segura os carros da avenida para ele sair. */
  readonly fila: FilaDaRua;
  /** Como o mundo estava antes de `abrir`. */
  private antes: Pick<MundoDoTurno, 'juiz' | 'dele' | 'missao'> | null = null;
  /** As vagas sem carro. */
  livres: NoMapa['livres'] = [];
  /** Todos os carros parados do portão para dentro, sejam de quem forem. */
  noPatio: readonly CarroDaRua[] = [];
  /** Um cliente ainda à mesa com o carro preso atrás de outros: dá para abrir caminho antes de ele pedir. */
  adiantar: { visita: Visita; presos: readonly CarroDaRua[] } | null = null;

  constructor(readonly turno: Turno, private readonly porta: Porta = new NaHora()) {
    this.fila = new FilaDaRua(turno.sitio);
    this.porPlaca = new Map(turno.carros.map((c) => [c.placa, c]));
    turno.aoAcontecer = (f) => this.aconteceu(f);
    turno.aoMudar = (v) => this.mudou(v);
    porta.aoDarChave = (v) => this.recebeu(v);
    porta.aoPagar = (v) => this.plateia.aoGanhar(turno.pagar(v));
    porta.aoPartir = (v) => void this.partindo.push(v);
  }

  /** O começo: ele de pé no posto, e cada carro como o dono deixou. Quem ainda vai chegar não está em lugar nenhum. */
  get palco(): Palco {
    const { turno } = this;
    const { daCasa, posto, sitio } = turno;
    return { ...turno.palco(daCasa), carro: { cor: daCasa.cor.cor, placa: daCasa.placa, dono: { tipo: 'cliente', id: daCasa.id } }, aPe: sitio.levar(posto) };
  }

  comecar(p: MundoDoTurno): void {
    this.partida = p;
    this.vaivem = new VaiVem(this.turno, this.porta, p);
    this.vaivem.aoBuzinar = (_, c, bravo, fechado) => this.plateia.aoBuzinar(c, bravo, fechado);
    this.vaivem.aoEsperar = (v, fechado) => this.plateia.aoLotar(v, fechado);
    this.vaivem.aoPerguntar = (v) => this.plateia.aoPerguntar(v);
    p.juiz = this;
    this.olhar();
    this.presos = this.quemPrende();
  }

  /** Começa num mundo que já está andando, com ele a pé: os carros do turno chegam todos de uma vez, sem ninguém ver. */
  abrir(p: MundoDoTurno): void {
    const { carros, sitio, daCasa } = this.turno;
    for (const c of carros) if (c.pose) p.chegar(comoObjeto(c, sitio));
    this.antes = { juiz: p.juiz, dele: p.dele, missao: p.missao };
    p.trocarMissao(this.turno.missao(daCasa));
    this.comecar(p);
  }

  /** O fim do que `abrir` começou, também sem ninguém ver: os clientes foram todos para casa, e o que era dele fica. */
  fechar(): void {
    const { partida: p, antes } = this;
    if (!antes) return;
    this.antes = null;
    this.porta.zerar();
    p.escolher(antes.dele);
    p.juiz = antes.juiz;
    p.trocarMissao(antes.missao);
    for (const c of p.frota.carros.filter((o) => this.de(o))) p.tirar(c);
  }

  /** O turno foi largado no meio: ninguém fica na calçada. */
  zerar(): void {
    this.porta.zerar();
  }

  /** Quem é este carro no turno; nulo para os da rua. */
  de = (c: CarroDaRua): CarroDoTurno | null => this.porPlaca.get(c.identidade.placa) ?? null;

  /** Onde este carro está de verdade; nulo se ainda não chegou ou já foi. */
  carro({ placa }: CarroDoTurno): CarroDaRua | null {
    return this.partida.frota.carros.find((c) => c.identidade.placa === placa) ?? null;
  }

  /** As luzes que os clientes ao volante estão usando: a seta de quem vai entrar e o pisca-alerta de quem espera na guia. */
  get sinais(): readonly { carro: CarroDaRua; sinal: Sinal }[] {
    return this.vaivem?.sinais ?? [];
  }

  /** O que não deixa ele entrar neste carro: só estar com o dono. Chave não barra ninguém. */
  barra(c: CarroDaRua): string | null {
    const t = this.de(c);
    const v = t && this.turno.visitaDe(t);
    return v && !v.chaveNaCasa ? `Esse está com ${v.dono}` : null;
  }

  /** A chave deste carro está com o restaurante? A de quem ainda não a entregou, não; nem a do carro em que ele está. */
  pendurada = (t: CarroDoTurno): boolean => {
    const v = this.turno.visitaDe(t);
    return t !== this.turno.atual && (!v || v.chaveNaCasa);
  };

  /** De quem é este carro, qual é, onde está e o que ele é para o pedido em curso. */
  rotulo = (c: CarroDaRua): Rotulo => {
    const { turno, presos } = this;
    const { ficha } = c.carro;
    const { cor, dono } = c.identidade;
    const t = this.de(c);
    const tinta = t?.cor.nome ?? TINTAS.get(cor);
    return {
      carro: tinta ? `${ficha.nome} ${tinta}` : ficha.nome,
      doDono: t ? doDono(t.dono) : dono.id === DO_JOGADOR.id ? 'que é seu' : 'de quem mora na rua',
      lugar: lugarEmPalavras(ondeEsta(ficha, turno.sitio.poseDe(c))),
      cor,
      papel: presos.includes(c) ? 'prende' : t && t === turno.cliente ? 'pedido' : null,
    };
  };

  private get marcas(): Marca[] {
    const { presos, turno: { cliente } } = this;
    const pedido = this.partida && cliente ? this.carro(cliente) : null;
    return [...presos.map(({ objeto }): Marca => ({ objeto, papel: 'prende' })), ...(pedido ? [{ objeto: pedido.objeto, papel: 'pedido' } as const] : [])];
  }

  /** O marcador passa a apontar para este carro, até ele sentar ao volante de algum, e o alarme dele responde. */
  procurar(id: string): void {
    const { turno } = this;
    this.procurado = turno.carro(id);
    const v = turno.visitaDe(this.procurado);
    if (v && turno.pedidoDe(v)) turno.escolhida = v;
    this.destravar(this.procurado);
  }

  private destravar(t: CarroDoTurno): void {
    const c = this.carro(t);
    if (c) this.plateia.aoDestravar(c);
  }

  /** Para onde ir agora. Nulo quando é com ele: um lugar que ele escolhe, ou ninguém precisa de nada. */
  get destino(): Destino | null {
    const { turno, partida: p } = this;
    const { sitio } = turno;
    // enquanto a cortina fecha, o mundo do turno ainda não existe e o jogo já pergunta
    if (!p) return null;
    if (p.dirigindo) {
      const t = this.de(p.dele);
      const v = t && turno.visitaDe(t);
      const pedido = v && turno.pedidoDe(v);
      if (!pedido) return null;
      if (pedido.tipo === 'buscar') {
        const { x0, x1, z1 } = embarque(sitio.frente);
        return { que: 'vaga', onde: sitio.levar({ x: (x0 + x1) / 2, z: z1 - 1.6, rumo: 0 }) };
      }
      const { x, z } = sitio.poseDe(p.dele);
      // do portão para dentro, quem escolhe a vaga é ele
      return dentroDo(PATIO, x, z) ? null : { que: 'vaga', onde: sitio.levar(ENTRADA) };
    }
    const pose = this.proximoCarro?.pose;
    return pose ? { que: 'carro', onde: sitio.levar(pose) } : null;
  }

  /** O carro que ele vai pegar: o que procurou no quadro ou o do cliente da vez. */
  private get proximoCarro(): CarroDoTurno | null {
    return this.procurado ?? this.turno.cliente;
  }

  /** O mesmo, na rua. Nulo enquanto não há o que buscar. */
  get esperado(): CarroDaRua | null {
    const { proximoCarro } = this;
    return this.partida && proximoCarro ? this.carro(proximoCarro) : null;
  }

  get noMapa(): NoMapa {
    const { sitio, pedido } = this.turno;
    const { x0, x1, z0, z1 } = pedido?.tipo === 'buscar' ? embarque(sitio.frente) : PATIO;
    const area = ([[x0, z0], [x1, z0], [x1, z1], [x0, z1]] as const).map((p) => sitio.ponto(p));
    return { destino: this.destino, area, livres: this.livres, marcas: this.marcas };
  }

  passo(p: MundoDoTurno, dt: number): void {
    const { turno } = this;
    const antes = turno.atual;
    turno.atual = p.dirigindo ? this.de(p.dele) : null;
    if (turno.atual && turno.atual !== antes) {
      this.sentou = turno.sitio.poseDe(p.dele);
      this.procurado = null;
      turno.atual.recebido ??= p.dele.carro.tanque;
      this.bancoDeTras.zerar();
    }
    if (turno.atual && this.bancoDeTras.passo(dt, p.dele.carro.velocidade, rumoDe(p.dele.objeto.rot))) turno.sacudiu();
    turno.passo(p, dt);
  }

  ficou(p: MundoDoTurno, desceu: boolean): void {
    const { turno } = this;
    if (desceu) {
      this.olhar();
      turno.ficou(p);
      // já não está em carro nenhum, e a chave deste volta para a parede
      turno.atual = null;
      return;
    }
    // só puxou o freio de mão: ainda está no carro e pode mudar de ideia, mas o dono já se anima
    const t = this.de(p.dele);
    const v = t && turno.visitaDe(t);
    if (v?.fase !== 'naPorta') return;
    v.carro.pose = turno.sitio.poseDe(p.dele);
    if (turno.naPorta(v.carro)) this.porta.chamar(v);
  }

  /** Quem parou na entrada e espera ele dizer onde larga o carro. */
  get pergunta(): Visita | null {
    return this.vaivem?.pergunta ?? null;
  }

  /** Quem vem entrando, e a vaga que lhe apontaram, se já apontaram. */
  get vindo(): { visita: Visita; vaga: string | null } | null {
    const visita = this.turno.visitas.find((v) => v.fase === 'chegando');
    return visita ? { visita, vaga: this.vaivem?.vagaDe(visita) ?? null } : null;
  }

  /** O que segura o próximo cliente, se já era hora de ele aparecer na rua. */
  get segura(): VaiVem['segura'] {
    return this.vaivem?.segura ?? null;
  }

  /** O que o braço dele diria agora a quem chega: de pé em `aqui`, com o olhar em `rumo`, tudo em coordenadas do mundo. */
  aceno(aqui: Pose, rumo: number): Aceno | null {
    const { sitio } = this.turno;
    return this.vaivem?.aceno(sitio.trazer(aqui), rumo - sitio.lugar.rumo) ?? null;
  }

  /** Um quadro com o jogo andando. `pes` é onde ele está no mundo, se está de pé na rua; `aVista`, se a câmera vê aquele ponto. */
  avancar(dt: number, pes: Pose | null, aVista: (onde: V3) => boolean): void {
    const { turno, partida } = this;
    if (partida.frota.versao !== this.vista) this.olhar();
    this.presos = this.quemPrende();
    if (pes) this.controle(turno.sitio.trazer(pes));
    for (const v of this.partindo.splice(0)) this.sair(v);
    this.vaivem!.passo(dt, pes, aVista);
    this.fila.passo(dt, partida, this.saindo);
    for (const v of turno.visitas) this.acertar(v);
    if (!turno.acabou || this.fechado || (this.vazio += dt) < RECADO) return;
    this.fechado = true;
    this.plateia.aoAcabar(turno.fechamento);
  }

  /** Ele vai para a rua com um carro, ou já está nela, na frente do restaurante. */
  private get saindo(): boolean {
    const { partida: { dirigindo, dele }, turno, vaivem } = this;
    if (!dirigindo) return false;
    const { x, z, y } = turno.sitio.poseDe(dele);
    if ((y ?? 0) > 1.4) return false;
    const levando = turno.pedido?.tipo === 'buscar' && turno.pedido.visita.carro === turno.atual;
    return vaivem!.cruzando || (levando && dentroDo(SAIDA_DO_PATIO, x, z)) || (levando && z < 0 && dentroDo(PATIO, x, 1));
  }

  /** O carro está na porta e o dono também: ele acerta e vai embora. */
  private acertar(v: Visita): void {
    const { turno, partida: p, porta } = this;
    if (v.fase === 'acertando' && v.ha > PRAZO) return porta.apressar(v);
    if (v.fase !== 'naPorta' || !turno.naPorta(v.carro) || !porta.pronto(v)) return;
    const c = this.carro(v.carro);
    if (!c || (p.dirigindo && p.dele === c)) return;
    turno.entregar(v, c.carro.tanque);
  }

  /** Perto do carro pedido, o controle na mão faz ele piscar. */
  private controle(aqui: Pose): void {
    const { pedido } = this.turno;
    const pose = pedido?.visita.carro.pose;
    if (pedido?.tipo !== 'buscar' || !pose || this.piscaram.has(pedido.visita) || !mesmoAndar(aqui, pose) || longe(aqui, pose) > CONTROLE) return;
    this.piscaram.add(pedido.visita);
    this.destravar(pedido.visita.carro);
  }

  private quemPrende(): readonly CarroDaRua[] {
    const { pedido } = this.turno;
    const c = pedido?.tipo === 'buscar' ? this.carro(pedido.visita.carro) : null;
    return c ? this.naFrenteDele(c) : [];
  }

  private naFrenteDele(c: CarroDaRua): readonly CarroDaRua[] {
    const { turno, partida } = this;
    const parado = (o: CarroDaRua) => ({ c: o, ficha: o.carro.ficha, pose: turno.sitio.poseDe(o) });
    return naFrenteDe(parado(c), partida.frota.carros.filter((o) => o !== c).map(parado)).map((o) => o.c);
  }

  /** Quem está à mesa há mais tempo com o carro preso. */
  private quemAdiantar(): Plantao['adiantar'] {
    const { visitas } = this.turno;
    for (const visita of visitas.filter((v) => v.fase === 'jantando' && v.guardado).sort((a, b) => b.aMesa - a.aMesa)) {
      const c = this.carro(visita.carro);
      const presos = c ? this.naFrenteDele(c) : [];
      if (presos.length) return { visita, presos };
    }
    return null;
  }

  /** Os carros do turno estão onde a física os deixou, e não onde alguém os pôs: pancada também muda de lugar. */
  private olhar(): void {
    const { frota } = this.partida;
    this.vista = frota.versao;
    for (const c of frota.carros) {
      const t = this.de(c);
      if (t?.pose) t.pose = this.turno.sitio.poseDe(c);
    }
    const { sitio } = this.turno;
    this.noPatio = frota.carros.filter((c) => {
      const { x, z } = sitio.poseDe(c);
      return dentroDo(PATIO, x, z);
    });
    this.adiantar = this.quemAdiantar();
    this.livres = vagasLivres(frota.carros.map((c) => sitio.poseDe(c))).map(({ vaga }) => ({ cantos: cantos(sitio.levar(vaga)), y: (vaga.y ?? 0) + sitio.lugar.y, alto: noAlto(vaga.y) }));
  }

  private aconteceu(f: Fato): void {
    const { turno, partida: p } = this;
    // desceu sem ter tirado o carro do lugar: não há o que dizer
    if (f.tipo === 'recusou' && (!this.sentou || longe(this.sentou, turno.sitio.poseDe(p.dele)) < SAIU)) return;
    this.plateia.aoAcontecer(f);
    if (f.tipo !== 'entregou') return;
    const { visita: v, conta: { valor }, toques, paciencia, gasolina } = f;
    this.porta.entregar(v, this.carro(v.carro)!, { valor, toques, paciencia, gasolina });
  }

  private mudou(v: Visita): void {
    if (v.fase === 'naPorta') this.porta.sair(v);
    this.plateia.aoPedir(v);
  }

  /** O cliente largou a chave. */
  private recebeu(v: Visita): void {
    this.turno.largouAChave(v);
    this.destravar(v.carro);
  }

  /** O dono está ao volante, e sai pela rua. */
  private sair(v: Visita): void {
    const c = this.carro(v.carro);
    this.turno.foiEmbora(v);
    if (c) this.vaivem!.levar(v, c);
  }
}
