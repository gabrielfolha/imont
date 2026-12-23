import type { CarroDaRua } from './fisica/frota';
import { CARAS } from './jogo/turno/clientela';
import { fachada } from './jogo/turno/lugar';
import type { AcertoDeContas, Porta } from './jogo/turno/porta';
import type { Turno } from './jogo/turno/turno';
import type { Pose } from './mapa/vaga';
import type { Aparencia } from './pessoas/aparencia';
import { type Atendente, type Ato, Cliente, type Elenco, type Fachada } from './pessoas/elenco';
import type { CarroComPortas } from './pessoas/pela-porta';

/** O que a recepção usa do jogo. */
export interface Calcada {
  readonly elenco: Elenco;
  readonly manobrista: Atendente;
  /** Este carro, para alguém passar pela porta dele. Só o da vez tem portas que abrem. */
  comPortas(c: CarroDaRua): CarroComPortas;
}

const cara = (id: string): Aparencia => {
  const a = CARAS[id];
  if (!a) throw new Error(`O cliente ${id} não tem cara`);
  return a;
};

/** Os clientes do turno em pessoa, na porta do restaurante. O turno conta o tempo e o dinheiro; aqui se chega, espera, paga e vai embora. */
export class Recepcao implements Porta, Ato {
  aoDarChave: () => void = () => undefined;
  aoPagar: () => void = () => undefined;
  aoPartir: () => void = () => undefined;
  private readonly clientes = new Map<string, Cliente>();
  private readonly fachada: Fachada;
  /** Quem está sendo atendido, e quem já está ao volante para ir embora. */
  private vez: Cliente | null = null;
  private saindo: Cliente | null = null;
  private carro: CarroDaRua | null = null;
  private pago = false;

  constructor(private readonly turno: Turno, private readonly calcada: Calcada) {
    const { sitio } = turno;
    const { dentro, fora, espera, rumo } = fachada(sitio.frente);
    this.fachada = { dentro: sitio.ponto(dentro), fora: sitio.ponto(fora), espera: sitio.ponto(espera), rumo: rumo + sitio.lugar.rumo };
  }

  get passando(): boolean {
    const e = this.vez?.estado;
    return e === 'chegando' || e === 'indo';
  }

  get onde(): Pose | null {
    const { vez } = this;
    if (!vez) return null;
    const { p } = vez.quem;
    return { x: p.x, z: p.z, rumo: p.rumo };
  }

  /** O cliente da vez. */
  private chamado(): Cliente {
    const { cliente: { id, dono } } = this.turno;
    const { elenco, manobrista } = this.calcada;
    elenco.encenar(this);
    let c = this.clientes.get(id);
    if (!c) this.clientes.set(id, (c = new Cliente(elenco.criar(dono, cara(id)), this.fachada, manobrista)));
    this.vez = c;
    this.pago = false;
    c.aoMudar = (e) => {
      if (e === 'entregando') this.aoDarChave();
      else if (e === 'indo') this.pagou();
      else if (e === 'aoVolante') this.sentou();
    };
    return c;
  }

  private pagou(): void {
    if (this.pago) return;
    this.pago = true;
    this.aoPagar();
  }

  private sentou(): void {
    this.saindo = this.vez;
    this.vez = null;
    this.aoPartir();
  }

  vir(carro: CarroDaRua): void {
    this.chamado().vir(this.calcada.comPortas(carro));
  }

  atender(carro: CarroDaRua | null): void {
    const c = this.chamado();
    const { fala } = this.turno.pedido;
    if (carro) c.chegar(this.calcada.comPortas(carro), fala);
    else c.pedir(fala);
  }

  chamar(): void {
    this.vez?.chamar();
  }

  entregar(carro: CarroDaRua, a: AcertoDeContas): void {
    this.carro = carro;
    this.vez?.receber(this.calcada.comPortas(carro), a);
  }

  apressar(): void {
    const { vez, carro } = this;
    if (!vez || !carro) return;
    this.pagou();
    vez.vir(this.calcada.comPortas(carro));
    this.sentou();
  }

  despedir(): void {
    this.saindo?.partir();
    this.saindo = null;
  }

  /** Um quadro. */
  passo(dt: number): void {
    if (this.vez) this.vez.paciencia = this.turno.paciencia;
    for (const c of this.clientes.values()) c.passo(dt);
  }

  /** O turno acabou no meio: ninguém fica na calçada. */
  zerar(): void {
    for (const c of this.clientes.values()) {
      c.aoMudar = () => undefined;
      c.zerar();
    }
    this.vez = this.saindo = this.carro = null;
  }

  /** O turno foi largado: a cena sai do elenco. */
  encerrar(): void {
    this.calcada.elenco.encerrar(this);
  }
}
