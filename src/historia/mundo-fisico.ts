import type { Carro, FotoCarro } from '../fisica/carro';
import { capacidadeDe } from '../fisica/tanque';
import { type Quat, type V3, girar, rumoDe, sub } from '../fisica/matematica';
import { DO_JOGADOR } from '../jogo/partida';
import { calibragemDe } from '../jogo/posses';
import type { Passeio } from '../real/passeio';
import type { Pose } from '../mapa/vaga';
import { litrosPara } from './tanque';
import type { CarroDaMissao, Leitura, MundoDaHistoria, RodaNome } from './tipos';

/** O carro em que se está e o mundo dele. Quem roda o jogo entrega isto: hoje é o `Passeio`. */
export type AoVolante = Pick<Passeio, 'mundo' | 'carro' | 'ficha' | 'cambio' | 'aoPassar' | 'foto' | 'colocar' | 'dele' | 'frota' | 'chegar' | 'tirar'>;

/** Os carros que uma missão põe na rua, no meio dos outros. */
export interface CarrosDaMissao {
  por(id: string, carro: CarroDaMissao, onde: Pose): void;
  tirar(id: string): void;
  /** Onde está cada um agora. */
  readonly onde: Readonly<Record<string, Pose>>;
  /** Id do carro com o jogador; `meu` é o dele, e `outro` é um da rua que a missão não conhece. */
  readonly aoVolante: string;
}

export const SEM_CARROS: CarrosDaMissao = { por: () => undefined, tirar: () => undefined, onde: {}, aoVolante: 'meu' };

const RODAS: readonly RodaNome[] = ['de', 'dd', 'te', 'td'];
/** Abaixo desta altura do carro é o fundo raspando no chão ou a guia, e não uma batida. */
const LATARIA = 0.28;
/** Quanto tempo depois de encostar ainda é a mesma pancada, em segundos. */
const PANCADA = 0.05;
/** Encostado e arrastando é uma batida só, a não ser que venha outra forte destas (m/s). */
const SOLTOU = 0.5;
const FORTE = 1;
/** De quanto em quanto tempo a história olha o mundo. */
export const PASSO_HISTORIA = 1 / 60;

export interface Ligacoes {
  /** Recebe a leitura do mundo, a 60 por segundo. */
  aoOlhar(l: Leitura): void;
  carros?: CarrosDaMissao;
  /** Onde o jogador está, quando fora do carro. */
  pe?(): { x: number; z: number } | null;
  /** Gente que ainda está passando pela porta. */
  passando?(): readonly string[];
}

/** A história em cima da física de verdade: sente as batidas e os solavancos do carro e mexe no pneu, no peso e no tanque dele. */
export class MundoFisico implements MundoDaHistoria {
  toques = 0;
  /** Tamanho da última batida, em m/s. */
  pancada = 0;
  private batendo: { de: V3; pior: number; ha: number } | null = null;
  private semEncostar = 9;
  private antes: V3 = [0, 0, 0];
  private subia: number | null = null;
  private sobra = 0;
  private readonly carros: CarrosDaMissao;
  /** Os quilos da missão e em que carro eles entraram: quem troca de carro deixa a carga onde ela está. */
  private readonly carga = { quilos: 0, em: 'meu' };

  constructor(private readonly passeio: AoVolante, private readonly l: Ligacoes) {
    this.carros = l.carros ?? SEM_CARROS;
    passeio.aoPassar = (dt) => this.passo(dt);
  }

  private passo(dt: number): void {
    this.sentirBatida(dt);
    this.sobra += dt;
    if (this.sobra < PASSO_HISTORIA - 1e-9) return;
    this.l.aoOlhar(this.ler(this.sobra));
    this.sobra = 0;
  }

  /** A física diz onde encostou; o tamanho da pancada é quanto a velocidade do carro mudou enquanto encostava. */
  private sentirBatida(dt: number): void {
    const { carro, mundo } = this.passeio;
    const v = carro.corpo.GetLinearVelocity();
    const agora: V3 = [v.GetX(), 0, v.GetZ()];
    this.semEncostar += dt;
    if (this.batendo) {
      const b = this.batendo;
      b.pior = Math.max(b.pior, Math.hypot(...sub(agora, b.de)));
      if ((b.ha += dt) >= PANCADA) {
        this.batendo = null;
        if (this.semEncostar > SOLTOU || b.pior > FORTE) {
          this.toques++;
          this.pancada = b.pior;
        }
        this.semEncostar = 0;
      }
    } else if ((mundo.encostos.length > 0 || mundo.raspoes.length > 0) && this.naLataria(carro.foto())) this.batendo = { de: this.antes, pior: 0, ha: 0 };
    this.antes = agora;
  }

  private naLataria({ pos, rot }: FotoCarro): boolean {
    const { encostos, raspoes } = this.passeio.mundo;
    const inverso: Quat = [-rot[0], -rot[1], -rot[2], rot[3]];
    return [...encostos, ...raspoes].some((e) => girar(inverso, sub(e.onde, pos))[1] > LATARIA);
  }

  /** O carro do personagem, mesmo com ele ao volante do de outro. */
  private get meu(): Carro {
    const { frota, carro } = this.passeio;
    return frota.carros.find((c) => c.identidade.dono.id === DO_JOGADOR.id)?.carro ?? carro;
  }

  ler(dt: number): Leitura {
    const { carro, cambio } = this.passeio;
    const { pos, rot } = carro.foto();
    const vy = carro.corpo.GetLinearVelocity().GetY();
    const pulo = this.subia === null ? 0 : (vy - this.subia) / dt;
    this.subia = vy;
    const certa = calibragemDe(carro.ficha);
    return {
      dt, x: pos[0], y: pos[1], z: pos[2], rumo: rumoDe(rot), velocidade: carro.velocidade, acelerador: carro.pedais.acelerador, marcha: String(cambio.marcha), freioMao: carro.pedais.freioMao > 0.5,
      toques: this.toques, pancada: this.pancada, pulo, pe: this.l.pe?.() ?? null, passando: this.l.passando?.() ?? [], carro: this.carros.aoVolante, carros: this.carros.onde,
      tanque: carro.tanque, pressao: carro.pressao.map((p, i) => p / certa[i]!) as [number, number, number, number],
    };
  }

  /** O carro foi levado para outro lugar ou é outro: nada disso é batida nem buraco. */
  saltou(): void {
    this.batendo = null;
    this.subia = null;
    this.antes = [0, 0, 0];
  }

  porPressao(roda: RodaNome | 'todos', relacao: number): void {
    const { meu } = this;
    const certa = calibragemDe(meu.ficha);
    RODAS.forEach((r, i) => (roda === r || roda === 'todos') && (meu.pressao[i] = certa[i]! * relacao));
  }

  /** Quem traz gasolina põe no carro que secou, seja de quem for. */
  porTanque(litros: number): void {
    const { carro } = this.passeio;
    const alvo = carro.tanque <= 0 ? carro : this.meu;
    alvo.tanque = Math.min(capacidadeDe(alvo.ficha), litros);
  }

  porTanquePara(metros: number): void {
    this.porTanque(litrosPara(metros, this.meu.ficha));
  }

  porPeso(kg: number): void {
    if (kg > this.carga.quilos) this.carga.em = this.carros.aoVolante;
    this.carga.quilos = kg;
    this.pesar();
  }

  /** Põe no carro em uso a carga que é dele. */
  pesar(): void {
    const { carga: { quilos, em }, passeio } = this;
    passeio.carro.corpo.GetMotionProperties().SetInverseMass(1 / (passeio.ficha.massa + (em === this.carros.aoVolante ? quilos : 0)));
  }

  porCarro(id: string, carro: CarroDaMissao, onde: Pose): void {
    this.carros.por(id, carro, onde);
  }

  tirarCarro(id: string): void {
    this.carros.tirar(id);
  }
}
