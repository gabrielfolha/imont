import type { CarroDaRua, Frota, ObjetoCarro } from '../fisica/frota';
import type { MundoDoTurno, OuvinteDoTurno } from '../jogo/turno/mundo';
import type { Missao } from '../mapa/missoes';
import type { Objeto } from '../mapa/objetos';
import type { Pose } from '../mapa/vaga';
import type { Passeio } from './passeio';

/** Encostou de novo depois de tanto tempo solto (s): é outro raspão. */
const DESGRUDAR = 0.7;
/** Freio de mão puxado com o carro parado por este tempo (s) é dizer "fica aqui". */
const FREIO_DE_MAO = 0.5;
/** Mais devagar que isto (m/s), está parado: para o freio de mão valer e para descer. */
const [PARADO, PARADO_PARA_DESCER] = [0.05, 0.25];

/** O que o turno usa do passeio. */
type Rua = Pick<Passeio, 'frota' | 'dele' | 'dirigindo' | 'carro' | 'mundo' | 'chegar' | 'tirar' | 'aoPassar' | 'aoLargar'>;

/**
 * O passeio pela cidade como o turno o vê. A cidade não tem missão nem nota: é aqui que se conta raspão, se percebe o freio de
 * mão puxado e se avisa o turno de que ele desceu. Quem já ouvia o passeio continua ouvindo.
 */
export class RuaDoTurno implements MundoDoTurno {
  juiz: OuvinteDoTurno | null = null;
  missao: Missao | null = null;
  toques = 0;
  private relogio = 0;
  /** Quando cada coisa encostou pela última vez no carro da vez. */
  private readonly contato = new Map<Objeto, number>();
  private aoVolante: CarroDaRua | null = null;
  private quieto = 0;
  /** O freio de mão continua puxado desde que ele disse "fica aqui", ou desde que sentou. */
  private disse = false;
  private readonly soltar: () => void;

  /** `sentar` faz deste o carro da vez, com o desenho e os espelhos dele; `transito` diz quem mais anda pela rua. */
  constructor(private readonly rua: Rua, private readonly sentar: (c: CarroDaRua) => void, private readonly transito: () => readonly Pose[] = () => []) {
    const { aoPassar, aoLargar } = rua;
    rua.aoPassar = (dt) => {
      aoPassar(dt);
      this.passo(dt);
    };
    rua.aoLargar = () => {
      aoLargar();
      this.largou();
    };
    this.soltar = () => Object.assign(rua, { aoPassar, aoLargar });
  }

  get frota(): Frota {
    return this.rua.frota;
  }

  get dele(): CarroDaRua {
    return this.rua.dele;
  }

  get dirigindo(): boolean {
    return this.rua.dirigindo;
  }

  get naRua(): readonly Pose[] {
    return this.transito();
  }

  trocarMissao(m: Missao | null): void {
    this.missao = m;
  }

  chegar(o: ObjetoCarro): CarroDaRua {
    return this.rua.chegar(o, { freioMao: 1 });
  }

  tirar(c: CarroDaRua): void {
    this.contato.delete(c.objeto);
    this.rua.tirar(c);
  }

  escolher(c: CarroDaRua): void {
    if (c !== this.rua.dele) this.sentar(c);
  }

  /** O turno acabou: o passeio volta a ser só dele. */
  destruir(): void {
    this.juiz = null;
    this.soltar();
  }

  private get puxado(): boolean {
    return this.rua.carro.pedais.freioMao > 0.5;
  }

  private passo(dt: number): void {
    this.relogio += dt;
    const { dirigindo, dele, carro } = this.rua;
    const antes = this.aoVolante;
    this.aoVolante = dirigindo ? dele : null;
    if (this.aoVolante) {
      const sentou = this.aoVolante !== antes;
      if (sentou) {
        this.contato.clear();
        // quem o deixou ali já disse o que queria: só vale puxar de novo
        this.disse = this.puxado;
      }
      this.contarToques(sentou);
      this.juiz?.passo(this, dt);
      if (!this.puxado) this.disse = false;
      const vale = this.puxado && !this.disse && Math.abs(carro.velocidade) < PARADO;
      this.quieto = vale ? this.quieto + dt : 0;
      if (this.quieto < FREIO_DE_MAO) return;
      this.disse = true;
      this.juiz?.ficou(this, false);
    } else this.juiz?.passo(this, dt);
  }

  /** O que já encostava no carro quando ele sentou não é culpa dele. */
  private contarToques(sentou: boolean): void {
    for (const { objeto } of this.rua.mundo.encostos) {
      const ultimo = this.contato.get(objeto) ?? -Infinity;
      this.contato.set(objeto, this.relogio);
      if (!sentou && this.relogio - ultimo >= DESGRUDAR) this.toques++;
    }
  }

  /** Desceu, com o carro ainda como estava: parado e de freio de mão puxado, é aqui que ele fica. */
  private largou(): void {
    if (this.aoVolante && this.puxado && Math.abs(this.rua.carro.velocidade) < PARADO_PARA_DESCER) this.juiz?.ficou(this, true);
    this.aoVolante = null;
  }
}
