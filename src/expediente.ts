import type { FichaCarro } from './carros';
import { Parede } from './cenario/parede';
import type { CarroDaRua } from './fisica/frota';
import type { V3 } from './fisica/matematica';
import type { Palco } from './jogo/palco';
import type { TurnoEscalado } from './jogo/turno/escala';
import type { Risco } from './jogo/turno/fila-da-rua';
import { type Aceno, naMira } from './jogo/turno/aceno';
import { pertoDoQuadro } from './jogo/turno/lugar';
import type { MundoDoTurno } from './jogo/turno/mundo';
import { type Destino, type NoMapa, Plantao, type Plateia, RECADO } from './jogo/turno/plantao';
import type { Rotulo } from './jogo/turno/rotulo';
import type { Sitio } from './jogo/turno/sitio';
import { type Fato, type Fechamento, Turno } from './jogo/turno/turno';
import type { Sinal } from './jogo/turno/vaivem';
import type { Visita } from './jogo/turno/visita';
import { QUADRO } from './lugares/restaurante/medidas';
import type { Pose } from './mapa/vaga';
import { Porteiro } from './porteiro';
import { type Calcada, Recepcao } from './recepcao';
import { PainelTurno, reais } from './tela/painel-turno';
import { QuadroDeChaves } from './tela/quadro-chaves';

/** Os carros que já estão no estacionamento ou na rua em frente e não são do turno, vistos do restaurante. */
const jaLa = ({ frota }: MundoDoTurno, sitio: Sitio): Pose[] => frota.carros.map((c) => sitio.poseDe(c)).filter(({ x, z }) => Math.hypot(x, z) < 60);

/** Quanto dura na tela o aviso de que um cliente mudou de ideia, em segundos. */
const PASSOU = 3.2;
const NA_PASSAGEM = 'tem carro parado no caminho do portão';

/** O carro ao alcance da mão está na mira até isto (m) do meio dele; o quadro de chaves, até isto. */
const [NO_CARRO, NA_PLACA] = [1.5, 1.6];
/** Quanto dura virar-se para quem chama, em segundos. */
const VIRANDO = 0.9;
let ensinou = false;

/** O que a tecla F faz a pé, no turno. */
export interface Tecla {
  dica: string;
  fazer(): void;
}

/** O que o expediente precisa do jogo. */
export interface Casa extends Calcada {
  readonly partida: MundoDoTurno;
  /** Onde o manobrista está, se está de pé na rua. */
  readonly andando: Pose | null;
  /** Para onde ele olha, a pé: o rumo da câmera. */
  readonly mira: number;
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
  /** As luzes dos clientes ao volante neste quadro: seta de quem vai entrar, pisca-alerta de quem espera na guia. */
  sinalizar(quem: readonly { carro: CarroDaRua; sinal: Sinal }[]): void;
  /** Os carros da rua param antes deste risco; nulo solta a fila. */
  segurarRua?(risco: Risco | null): void;
  /** Um cliente chamou da rua: um toquinho ou a mão pesada. */
  buzinar(c: CarroDaRua, bravo: boolean): void;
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
  private porteiro: Porteiro | null = null;
  /** A vaga que ele indicaria agora. */
  private apontada: Destino | null = null;
  /** Ele acena para lá: segue virado por mais tantos segundos. */
  private virando: { rumo: number; falta: number } | null = null;

  /** Com `naCidade`, o turno acontece no mundo que já está aberto, com o restaurante neste lugar; sem ele, no mapa próprio. */
  constructor(escala: TurnoEscalado, garagem: readonly FichaCarro[], private readonly casa: Casa, private readonly naCidade?: Sitio) {
    const turno = naCidade ? new Turno(escala, garagem, naCidade, jaLa(casa.partida, naCidade)) : new Turno(escala, garagem);
    this.recepcao = new Recepcao(turno, casa);
    this.plantao = new Plantao(turno, this.recepcao);
    this.plantao.plateia = this;
    this.quadro = new QuadroDeChaves(this.plantao, (id) => this.procurar(id), () => this.fecharChaves());
  }

  get turno(): Turno {
    return this.plantao.turno;
  }

  /** Para onde o manobrista vai agora ou, com um cliente esperando ele dizer, a vaga para onde ele olha. */
  get destino(): Destino | null {
    return this.apontada ?? this.plantao.destino;
  }

  get noMapa(): NoMapa {
    const { plantao: { noMapa }, destino } = this;
    return { ...noMapa, destino };
  }

  comecar(): void {
    const { plantao, turno, casa } = this;
    if (this.naCidade) return casa.noEscuro(() => plantao.abrir(casa.partida));
    casa.abrir(turno.daCasa.ficha.id, plantao.palco, () => plantao.comecar(casa.partida));
  }

  /** Um quadro com o jogo andando. Quem move os clientes é o elenco. */
  avancar(dt: number): void {
    this.plantao.avancar(dt, this.casa.andando, this.casa.aVista);
    this.casa.sinalizar(this.plantao.sinais);
    this.segurarRua();
    this.virar(dt);
    this.painel.atualizar(this.plantao);
    this.parede.atualizar(dt, this.plantao);
  }

  /** Onde há trânsito, o Bira cuida do portão de saída. */
  private segurarRua(): void {
    const { casa, plantao: { fila }, turno: { sitio } } = this;
    if (!casa.segurarRua || !casa.partida.naRua) return;
    this.porteiro ??= new Porteiro(casa.elenco, fila, sitio);
    casa.segurarRua(fila.risco);
  }

  /** O carro que ele deveria pegar agora. */
  get esperado(): CarroDaRua | null {
    return this.plantao.esperado;
  }

  /** O que não deixa ele entrar neste carro. */
  barra(c: CarroDaRua): string | null {
    return this.plantao.barra(c);
  }

  /** De quem é este carro, qual é e onde está. */
  rotulo(c: CarroDaRua): Rotulo {
    return this.plantao.rotulo(c);
  }

  /**
   * O que o F faz a pé em vez de abrir a porta do carro ao alcance da mão, que é `carro` se ele pode levar: um aceno a quem
   * vem chegando ou o quadro de chaves. Vale o que ele está olhando.
   */
  tecla(carro: CarroDaRua | null): Tecla | null {
    const { casa: { andando, mira, manobrista }, turno: { sitio } } = this;
    this.apontada = null;
    // no meio da troca da chave ou do dinheiro a mão está ocupada
    if (!andando || manobrista.ocupado) return null;
    const [aqui, rumo] = [sitio.trazer(andando), mira - sitio.lugar.rumo];
    const olha = (p: { x: number; z: number }, folga: number) => ((m) => m.adiante > 0 && m.lado < folga)(naMira(aqui, rumo, p));
    const aceno = this.plantao.aceno(andando, mira);
    if (carro && (!aceno || this.quer(carro, aceno) || olha(sitio.poseDe(carro), NO_CARRO))) return null;
    if (aceno?.gesto === 'apontar') this.apontada = { que: 'vaga', onde: aceno.onde };
    const noQuadro = pertoDoQuadro(aqui.x, aqui.z);
    if (aceno && !(noQuadro && aceno.gesto !== 'apontar' && olha({ x: QUADRO.x, z: 0 }, NA_PLACA))) return { dica: aceno.dica, fazer: () => this.acenar(aceno) };
    return noQuadro ? { dica: 'ver as chaves', fazer: () => this.alternarChaves() } : null;
  }

  /** Este carro ao alcance da mão é o próprio serviço. Um qualquer, estacionado ali do lado, não cala o braço de quem recebe. */
  private quer(carro: CarroDaRua, { gesto }: Aceno): boolean {
    const c = this.plantao.de(carro);
    return gesto !== 'apontar' && !!c && this.turno.pedidos.some((p) => p.visita.carro === c);
  }

  /** O braço diz, e quem está ao volante obedece. */
  private acenar(a: Aceno): void {
    const { casa: { manobrista, andando } } = this;
    if (andando) this.virando = { rumo: Math.atan2(a.onde.x - andando.x, a.onde.z - andando.z), falta: VIRANDO };
    manobrista.fazer(a.gesto);
    a.fazer();
  }

  private virar(dt: number): void {
    const { virando, casa: { manobrista, andando } } = this;
    if (!virando || !andando || (virando.falta -= dt) < 0 || manobrista.rapidez > 0.5) return void (this.virando = null);
    manobrista.virar(dt, virando.rumo);
  }

  /** Tecla B, de qualquer lugar, ou F ao lado do quadro. É uma ajuda: diz de quem é cada carro e onde ele está. */
  alternarChaves(): void {
    if (this.quadro.aberto) return this.fecharChaves();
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

  aoPedir({ dono, fase, jantar: { passou } }: Visita): void {
    if (fase === 'conta') this.casa.avisar(`${passou ? `${passou}, ` : ''}${dono} pediu a conta`, '', PASSOU);
    else if (fase === 'naPorta') this.casa.avisar(`${dono} já está na porta`, '', PASSOU);
  }

  aoLotar({ dono }: Visita, fechado: boolean): void {
    this.casa.avisar(fechado ? `${dono} não consegue entrar: ${NA_PASSAGEM}` : `A faixa encheu: ${dono} espera na rua`, '', PASSOU);
  }

  aoPerguntar({ dono }: Visita): void {
    if (ensinou) return;
    ensinou = true;
    this.casa.avisar(`${dono} quer saber onde larga o carro. Olhe para uma vaga livre e aperte F para indicar. Ou pegue a chave.`, '', 7);
  }

  aoBuzinar(c: CarroDaRua, bravo: boolean, fechado: boolean): void {
    this.casa.buzinar(c, bravo);
    if (fechado) this.casa.avisar(`Ninguém entra: ${NA_PASSAGEM}`, 'ruim', PASSOU);
  }

  aoAcontecer(f: Fato): void {
    if (f.tipo === 'recusou' || f.tipo === 'descuidou') this.casa.avisar(f.texto, 'ruim', 2.6);
    else if (f.tipo !== 'entregou' && f.texto) this.casa.avisar(f.texto, '', RECADO);
  }

  aoGanhar(valor: number): void {
    const bom = valor > 0;
    if (bom) {
      this.casa.ganhou(valor);
      this.painel.receber(valor);
    }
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
    this.casa.sinalizar([]);
    this.casa.segurarRua?.(null);
    if (this.porteiro) this.casa.elenco.encerrar(this.porteiro);
    this.plantao.fechar();
    this.recepcao.encerrar();
    this.quadro.raiz.remove();
    this.parede.apagar();
  }
}
