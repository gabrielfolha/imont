import type { Portao as Planta } from './formato';

/** O que o portão enxerga a cada quadro. */
export interface NoPortao {
  /** Há carro ou gente no vão: ele não fecha em cima de ninguém. */
  noVao: boolean;
  /** Há alguém atrás do muro, no caminho da folha. */
  noTrilho: boolean;
  /** Um carro vem para ele: ainda não é hora de fechar sozinho. */
  chegando: boolean;
}

/** O que se ouve dele. */
export type SomDoPortao = 'liga' | 'bate';

/** Depressa (m/s), quanto o motor empurra e quanto ele freia (m/s²). Um portão de verdade é mais lento; este não faz ninguém esperar. */
const [ANDA, EMPURRA, FREIA] = [0.7, 0.9, 3];
/** Chegando no fim do curso o motor alivia até esta velocidade. */
const DE_LEVE = 0.12;
/** Aberto e sem ninguém no vão por tanto tempo (s), ele fecha. */
export const ESPERA = 18;
/** Quanto a folha passa do vão, para não sobrar fresta. */
const SOBRA = 0.16;

/** O portão de correr: um motor pequeno levando uma folha pesada. Aqui é só a conta; quem o põe no mundo é a casa. */
export class Portao {
  /** Quanto já abriu, em metros. */
  x = 0;
  /** Velocidade, positiva abrindo. */
  v = 0;
  quer: 'abrir' | 'fechar' | null = null;
  readonly vao: number;
  /** O comprimento da folha. */
  readonly folha: number;
  /** Para onde ela anda ao abrir, no x do lote. */
  readonly sentido: 1 | -1;
  /** O x da ponta que fecha, com o portão fechado. */
  readonly ponta: number;
  private parado = 0;
  ouvir: (s: SomDoPortao) => void = () => undefined;

  constructor(readonly planta: Planta) {
    this.vao = planta.ate - planta.de;
    this.folha = this.vao + SOBRA;
    this.sentido = planta.abre === 'esquerda' ? -1 : 1;
    this.ponta = this.sentido < 0 ? planta.ate : planta.de;
  }

  get fechado(): boolean {
    return this.x <= 0.01 && this.quer !== 'abrir';
  }

  /** Fechado ou fechando: apertar o controle abre. */
  get abriria(): boolean {
    return this.fechado || this.quer === 'fechar' || (this.quer === null && this.x < this.vao / 2);
  }

  /** O meio da folha, no x do lote. */
  get meio(): number {
    return this.ponta + this.sentido * (this.x + this.folha / 2);
  }

  /** O botão do controle. */
  apertar(): void {
    this.mandar(this.abriria ? 'abrir' : 'fechar');
  }

  mandar(o: 'abrir' | 'fechar'): void {
    if (this.quer === o || (o === 'abrir' ? this.x >= this.vao : this.x <= 0)) return;
    this.quer = o;
    this.parado = 0;
    this.ouvir('liga');
  }

  passo(dt: number, { noVao, noTrilho, chegando }: NoPortao): void {
    if (this.quer === 'fechar' && noVao) {
      // alguém passou na frente: para e volta a abrir
      this.quer = 'abrir';
      this.ouvir('liga');
    }
    if (this.quer === null) {
      this.parado = noVao || chegando ? 0 : this.parado + dt;
      if (this.x > 0.01 && this.parado > ESPERA) this.mandar('fechar');
    }
    const abre = this.quer === 'abrir';
    const falta = abre ? this.vao - this.x : this.x;
    const preso = abre && noTrilho;
    const quanto = this.quer && !preso ? Math.min(ANDA, Math.sqrt(2 * EMPURRA * Math.max(0, falta)) + DE_LEVE) : 0;
    const alvo = abre ? quanto : -quanto;
    // contra o próprio embalo ele freia; a favor, o motor empurra devagar uma folha de cem quilos
    const freando = alvo === 0 || this.v * alvo < 0 || Math.abs(this.v) > quanto;
    const passo = (freando ? FREIA : EMPURRA) * dt;
    this.v += Math.min(passo, Math.max(-passo, alvo - this.v));
    this.x += this.v * dt;
    if (!this.quer) return;
    if (abre ? this.x < this.vao : this.x > 0) return;
    this.x = abre ? this.vao : 0;
    this.v = 0;
    this.quer = null;
    this.ouvir('bate');
  }

  /** Fica onde está. */
  parar(): void {
    this.v = this.parado = 0;
    this.quer = null;
  }

  /** De uma vez, sem ninguém vendo. */
  por(aberto: boolean): void {
    this.x = aberto ? this.vao : 0;
    this.parar();
  }
}
