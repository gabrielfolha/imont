import type { CarroDaRua } from '../../fisica/frota';
import type { V3 } from '../../fisica/matematica';
import type { Pose } from '../../mapa/vaga';
import { Chofer } from './chofer';
import { comoObjeto } from './frota';
import { chegada } from './lugar';
import type { MundoDoTurno } from './mundo';
import type { Porta } from './porta';
import { daRuaAte, ruaAfora } from './rua';
import type { Turno } from './turno';

/** Mais perto que isto (m), quem está a pé vê o carro sumir. */
const DE_PERTO = 14;

/** Os clientes ao volante: quem vem vindo pela rua até a porta, e quem vai embora por ela. */
export class VaiVem {
  private vindo: { chofer: Chofer; carro: CarroDaRua } | null = null;
  private saindo: { chofer: Chofer | null; carro: CarroDaRua } | null = null;

  constructor(private readonly turno: Turno, private readonly porta: Porta, private readonly partida: MundoDoTurno) {}

  /** O carro que já vai embora com o dono. */
  get indo(): CarroDaRua | null {
    return this.saindo?.carro ?? null;
  }

  /** O dono está ao volante deste. */
  comODono(c: CarroDaRua): boolean {
    return c === this.vindo?.carro || c === this.indo;
  }

  private lugares(menos: CarroDaRua | null = null): Pose[] {
    const { partida: { frota, naRua = [] }, turno: { sitio } } = this;
    return [...frota.carros.filter((c) => c !== menos).map((c) => sitio.poseDe(c)), ...naRua.map((p) => sitio.trazer(p))];
  }

  /** O próximo chega de carro, e começaria bem na frente de quem está olhando? */
  apareceria(aVista: (onde: V3) => boolean): boolean {
    const { proximo, sitio } = this.turno;
    if (proximo?.tipo !== 'guardar') return false;
    const todos = this.lugares();
    const { de } = daRuaAte(sitio, chegada(this.turno.carro(proximo.carro).ficha, todos, sitio.frente), todos);
    return aVista(sitio.noChao(de, 0.5));
  }

  /** O cliente da vez, que ainda está com o carro, vem da rua até onde vai parar. */
  trazer(carro: CarroDaRua): void {
    const { turno: { cliente, sitio }, partida } = this;
    const { de, ate } = daRuaAte(sitio, cliente.pose!, this.lugares(carro));
    const { pos, rot } = comoObjeto({ ...cliente, pose: de }, sitio);
    carro.carro.colocar(pos, rot);
    partida.frota.saltar(carro);
    cliente.pose = de;
    this.vindo = { carro, chofer: new Chofer(carro, sitio.levar(ate), partida) };
    // com ele a pé, o carro que chega já vem com portas e com o dono dentro
    if (partida.dirigindo) return;
    partida.escolher(carro);
    this.porta.vir(carro);
  }

  /** O dono está ao volante: sai pela rua, se o caminho dela está livre. */
  levar(carro: CarroDaRua): void {
    const { turno: { sitio }, partida } = this;
    const ate = ruaAfora(sitio, sitio.poseDe(carro), partida.frota.carros.filter((c) => c !== carro).map((c) => sitio.poseDe(c)));
    this.saindo = { carro, chofer: ate && new Chofer(carro, sitio.levar(ate), partida) };
  }

  /** Um quadro. `pes` é onde o manobrista está, se está a pé. */
  passo(dt: number, pes: Pose | null, aVista: (onde: V3) => boolean): void {
    if (this.vindo) this.chegar(this.vindo, dt, pes);
    if (this.saindo) this.despedir(this.saindo, dt, pes, aVista);
  }

  private chegar({ carro, chofer }: NonNullable<VaiVem['vindo']>, dt: number, pes: Pose | null): void {
    const { partida } = this;
    // alguém tomou o volante dele
    if (partida.dirigindo && partida.dele === carro) return void (this.vindo = null);
    chofer.passo(dt, pes);
    if (!chofer.parou) return;
    // quem está noutro carro atende depois: o dono espera sentado
    if (partida.dele !== carro) {
      if (!pes) return;
      partida.escolher(carro);
    }
    this.vindo = null;
    // ele parou, e quem procura o carro o acha aqui, e não onde ele apareceu na rua
    const { cliente, sitio } = this.turno;
    cliente.pose = sitio.poseDe(carro);
    this.porta.atender(carro);
  }

  /** Some no fim da rua, ou onde estiver quando ninguém está olhando. */
  private despedir({ carro, chofer }: NonNullable<VaiVem['saindo']>, dt: number, pes: Pose | null, aVista: (onde: V3) => boolean): void {
    const { partida: p } = this;
    chofer?.passo(dt, pes);
    const { pos } = carro.objeto;
    const longe = ({ objeto: { pos: o } }: CarroDaRua): number => (pes ? Math.hypot(pes.x - o[0], pes.z - o[2]) : Infinity);
    if (aVista(pos) || (chofer && !chofer.parou && longe(carro) < DE_PERTO)) return;
    if (carro === p.dele) {
      if (!pes) return;
      const [outro] = p.frota.carros.filter((o) => o !== carro).sort((a, b) => longe(a) - longe(b));
      p.escolher(outro!);
    }
    this.porta.despedir();
    p.tirar(carro);
    this.saindo = null;
  }
}
