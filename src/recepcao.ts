import type { CarroDaRua } from './fisica/frota';
import { CARAS } from './jogo/turno/clientela';
import { naFaixa } from './jogo/turno/faixa';
import { ateAPorta, fachada } from './jogo/turno/lugar';
import type { MundoDoTurno } from './jogo/turno/mundo';
import type { AcertoDeContas, Porta } from './jogo/turno/porta';
import type { Turno } from './jogo/turno/turno';
import type { Visita } from './jogo/turno/visita';
import { type Aparencia, sortearCliente } from './pessoas/aparencia';
import { type Atendente, type Ato, Cliente, type Elenco, type Estado, type Fachada } from './pessoas/elenco';
import { CarroFantasma } from './pessoas/elenco/fantasma';
import { frase } from './pessoas/falas';
import type { CarroComPortas } from './pessoas/pela-porta';

/** O que a recepção usa do jogo. */
export interface Calcada {
  readonly elenco: Elenco;
  readonly manobrista: Atendente;
  readonly partida: Pick<MundoDoTurno, 'dele'>;
  /** Este carro, para alguém passar pela porta dele. Só o da vez tem portas que abrem. */
  comPortas(c: CarroDaRua): CarroComPortas;
}

/** Freguês tem cara conhecida; quem está numa mesa qualquer tem a que o carro dele sortear, sempre a mesma. */
const cara = (id: string): Aparencia => CARAS[id] ?? sortearCliente([...id].reduce((s, c) => (s * 31 + c.charCodeAt(0)) % 100_003, 7));

/** Depois de tantos segundos tentando sair do carro ou dar a chave, ela fica no contato, e ele aparece lá dentro. */
const PRAZO = 45;

interface EmCena {
  cliente: Cliente;
  /** O carro em que vai entrar ou de que está saindo. */
  carro: CarroDaRua | null;
  deuAChave: boolean;
  pagou: boolean;
  /** Já disse, ainda ao volante, o que queria com o carro. */
  avisou: boolean;
  /** Há quantos segundos parou na faixa sem largar a chave. */
  ha: number;
}

/** Os clientes do turno em pessoa, vários ao mesmo tempo. O turno conta o tempo e o dinheiro; aqui se chega, espera, paga e vai embora. */
export class Recepcao implements Porta, Ato {
  aoDarChave: (v: Visita) => void = () => undefined;
  aoPagar: (v: Visita) => void = () => undefined;
  aoPartir: (v: Visita) => void = () => undefined;
  private readonly emCena = new Map<Visita, EmCena>();

  constructor(private readonly turno: Turno, private readonly calcada: Calcada) {}

  /** Só conta a porta que abre: nos outros carros se passa sem mexer em nada. */
  get passando(): boolean {
    const { dele } = this.calcada.partida;
    return [...this.emCena.values()].some(({ carro, cliente: { estado } }) => carro === dele && (estado === 'chegando' || estado === 'indo'));
  }

  /** O que este cliente está fazendo; nulo se ainda não apareceu. */
  estado(v: Visita): Estado | null {
    return this.emCena.get(v)?.cliente.estado ?? null;
  }

  pronto(v: Visita): boolean {
    return this.estado(v) === 'esperando';
  }

  /** A casa como este cliente a usa: cada um espera num canto da calçada. */
  private fachada(v: Visita): Fachada {
    const { sitio, visitas } = this.turno;
    const { dentro, fora, esperas, rumo, doPatio } = fachada(sitio.frente);
    return {
      dentro: sitio.ponto(dentro), fora: sitio.ponto(fora), espera: sitio.ponto(esperas[visitas.indexOf(v) % esperas.length]!), rumo: rumo + sitio.lugar.rumo,
      doPatio: {
        dentro: sitio.ponto(doPatio.dentro), fora: sitio.ponto(doPatio.fora),
        por: ([x, z]) => {
          const de = sitio.trazer({ x, z, rumo: 0 });
          const tapada = this.turno.carros.some(({ pose }) => pose && naFaixa(pose) && Math.abs(pose.z - doPatio.fora[1]) < 3.2);
          return ateAPorta(de.x, de.z, tapada).map((p) => sitio.ponto(p));
        },
      },
    };
  }

  private de(v: Visita): EmCena {
    let e = this.emCena.get(v);
    if (e) return e;
    const { elenco, manobrista } = this.calcada;
    elenco.encenar(this);
    const cliente = new Cliente(elenco.criar(v.dono, cara(v.id)), this.fachada(v), manobrista);
    e = { cliente, carro: null, deuAChave: v.jantar.chega === null, pagou: false, avisou: false, ha: 0 };
    this.emCena.set(v, e);
    cliente.aoMudar = (s) => {
      if (s === 'entregando') this.deuAChave(v);
      else if (s === 'indo') this.pagou(v);
      else if (s === 'aoVolante') this.aoPartir(v);
    };
    return e;
  }

  private deuAChave(v: Visita): void {
    const e = this.de(v);
    if (e.deuAChave) return;
    e.deuAChave = true;
    this.aoDarChave(v);
  }

  private pagou(v: Visita): void {
    const e = this.de(v);
    if (e.pagou) return;
    e.pagou = true;
    this.aoPagar(v);
  }

  /** O carro do jeito que quem passa pela porta precisa: o de verdade enquanto é o da vez, e o lugar do banco quando não é. */
  private portas(c: CarroDaRua): CarroComPortas {
    const { calcada } = this;
    const { ficha } = c.carro;
    const fantasma = new CarroFantasma(ficha);
    return {
      ficha,
      get modelo() {
        return calcada.partida.dele === c ? calcada.comPortas(c).modelo : fantasma.modelo;
      },
      foto() {
        const f = calcada.comPortas(c).foto();
        fantasma.por(f);
        return f;
      },
    };
  }

  vir(v: Visita, carro: CarroDaRua): void {
    this.de(v).cliente.vir(this.portas(carro));
  }

  chegar(v: Visita, carro: CarroDaRua): void {
    const e = this.de(v);
    e.carro = carro;
    e.cliente.chegar(this.portas(carro), e.avisou ? '' : (v.jantar.entra ?? ''));
  }

  sair(v: Visita): void {
    this.de(v).cliente.pedir(v.jantar.pede);
  }

  dizer(v: Visita, o: Parameters<Porta['dizer']>[1]): void {
    const e = this.de(v);
    const { p } = e.cliente.quem;
    // quem tem pressa, ou pede um cuidado, diz antes de lhe apontarem a vaga: é por aí que se escolhe
    const { entra, pista, cuidado } = v.jantar;
    if (o !== 'largoAqui' || !entra || !(pista || cuidado)) return void p.dizer(frase(o, p.sorte));
    e.avisou = true;
    p.dizer(entra, 6);
  }

  chamar(v: Visita): void {
    this.de(v).cliente.chamar();
  }

  entregar(v: Visita, carro: CarroDaRua, a: AcertoDeContas): void {
    const e = this.de(v);
    e.carro = carro;
    e.cliente.receber(this.portas(carro), a);
  }

  apressar(v: Visita): void {
    const { cliente, carro } = this.de(v);
    if (!carro) return;
    this.pagou(v);
    cliente.vir(this.portas(carro));
    this.aoPartir(v);
  }

  despedir(v: Visita): void {
    this.de(v).cliente.partir();
  }

  /** Um quadro. */
  passo(dt: number): void {
    for (const [v, e] of this.emCena) {
      e.cliente.paciencia = this.turno.paciencia(v);
      e.cliente.passo(dt);
      if (e.deuAChave || !e.carro || (e.ha += dt) < PRAZO) continue;
      e.cliente.entrarLogo();
      this.deuAChave(v);
    }
  }

  /** O turno acabou no meio: ninguém fica na calçada. */
  zerar(): void {
    for (const { cliente } of this.emCena.values()) {
      cliente.aoMudar = () => undefined;
      cliente.zerar();
    }
    this.emCena.clear();
  }

  /** O turno foi largado: a cena sai do elenco. */
  encerrar(): void {
    this.calcada.elenco.encerrar(this);
  }
}
