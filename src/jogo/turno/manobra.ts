import type { CarroDaRua } from '../../fisica/frota';
import { geometriaDirecao } from '../../fisica/direcao';
import { limitar, rumoDe } from '../../fisica/matematica';
import type { Pose } from '../../mapa/vaga';
import { type Trecho, andar, recuar } from '../../planejador/plano';
import { contornoDe, dentroDe } from '../arredores';
import { cantosDo } from './lugar';
import type { MundoDoTurno } from './mundo';

/** De manobra, em m/s, e com que calma freia, em m/s². */
const RITMO = 1.1;
const FREADA = 0.6;
const GIRO_DO_VOLANTE = 1.5;
/** Volante no lugar quando falta menos que isto, de -1 a 1. */
const NO_PONTO = 0.03;
/** Quanto adiante olha antes de cada palmo, e a que distância respeita quem está de pé, em metros. */
const OLHA = 1.1;
const DE_GENTE = 0.7;
/** Saiu da linha por mais que isto (m, rad): não sabe mais onde está. */
const [DESVIO, TORTO] = [0.45, 0.3];

/** Pisando sem ninguém na frente e sem sair do lugar por tantos segundos: a roda calçou em alguma coisa. */
const CALCOU = 4;

const menor = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/** O cliente ao volante numa manobra pensada antes, de frente e de ré, trecho por trecho. */
export class Manobra {
  /** Acabou, com o freio de mão puxado, na vaga ou onde se perdeu. */
  parou = false;
  perdido = false;
  /** Segundos parado porque há alguém no caminho. */
  preso = 0;
  private i = 0;
  /** Onde este trecho começa, sem erro nenhum, no meio do eixo de trás. */
  private de: Pose;
  private feito = 0;
  private pe = 0;
  private quieto = 0;
  private fase: 'volante' | 'anda' | 'freia' = 'volante';
  private readonly estercoMaximo: number;

  constructor(readonly quem: CarroDaRua, private readonly trechos: readonly Trecho[], private readonly mundo: Pick<MundoDoTurno, 'frota'>) {
    const { carro } = quem;
    this.estercoMaximo = geometriaDirecao(carro.ficha).estercoMaximo;
    this.de = this.eixo;
    carro.trem.zerar();
    carro.ocupado = true;
    carro.acordar();
  }

  /** O meio do eixo de trás, no mundo. */
  private get eixo(): Pose {
    const { objeto: { pos, rot }, carro: { ficha } } = this.quem;
    return recuar({ x: pos[0], z: pos[2], rumo: rumoDe(rot) }, ficha.entreEixos / 2);
  }

  /** Um palmo adiante ele encostaria em gente ou num carro que está andando? Os parados já entraram na conta de quem pensou. */
  private barrado(curva: number, sentido: number, falta: number, pes: Pose | null): boolean {
    const { quem, mundo: { frota } } = this;
    const { ficha } = quem.carro;
    const andando = frota.carros.filter((o) => o !== quem && o.carro.ocupado && Math.hypot(o.objeto.pos[0] - quem.objeto.pos[0], o.objeto.pos[2] - quem.objeto.pos[2]) < 9).map((o) => contornoDe(o.objeto));
    if (!pes && !andando.length) return false;
    const aqui = this.eixo;
    for (const d of [OLHA / 3, OLHA]) {
      const meio = recuar(andar(aqui, curva, sentido * Math.min(d, falta)), -ficha.entreEixos / 2);
      const meu = cantosDo(ficha, meio);
      if (andando.some((o) => meu.some((p) => dentroDe([p[0], p[1]], o)) || o.some((p) => dentroDe([p[0], p[1]], meu as [number, number][])))) return true;
      if (pes && this.perto(meu, pes)) return true;
    }
    return false;
  }

  private perto(meu: readonly (readonly [number, number])[], { x, z }: Pose): boolean {
    return meu.some(([ax, az], i) => {
      const [bx, bz] = meu[(i + 1) % meu.length]!;
      const [dx, dz] = [bx - ax, bz - az];
      const u = limitar(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1);
      return Math.hypot(ax + dx * u - x, az + dz * u - z) < DE_GENTE;
    });
  }

  /** Um quadro. */
  passo(dt: number, pes: Pose | null): void {
    if (this.parou) return;
    const t = this.trechos[this.i];
    if (!t) return this.largar();
    const { carro } = this.quem;
    const { entreEixos } = carro.ficha;
    const sentido = t.metros < 0 ? -1 : 1;
    const total = Math.abs(t.metros);
    const marcha = sentido < 0 ? 'R' : 'D';
    const v = carro.velocidade * sentido;
    const volanteDe = (curva: number) => limitar(Math.atan(curva * entreEixos) / this.estercoMaximo, -1, 1);
    const girar = (alvo: number) => carro.pedais.volante + limitar(alvo - carro.pedais.volante, -GIRO_DO_VOLANTE * dt, GIRO_DO_VOLANTE * dt);

    if (this.fase === 'volante') {
      const alvo = volanteDe(t.curva);
      carro.pedais = { ...carro.pedais, marcha, acelerador: 0, freio: 0.5, freioMao: 0, volante: girar(alvo) };
      if (Math.abs(carro.pedais.volante - alvo) < NO_PONTO && Math.abs(v) < 0.05) [this.fase, this.feito, this.pe] = ['anda', 0, 0];
      return;
    }
    if (this.fase === 'freia') {
      carro.pedais = { ...carro.pedais, acelerador: 0, freio: 0.5 };
      if (Math.abs(v) > 0.04) return;
      this.de = andar(this.de, t.curva, t.metros);
      this.i++;
      this.fase = 'volante';
      return;
    }

    const aqui = this.eixo;
    const longe = (d: number) => ((p) => Math.hypot(p.x - aqui.x, p.z - aqui.z))(andar(this.de, t.curva, d * sentido));
    while (this.feito < total && longe(this.feito + 0.02) < longe(this.feito)) this.feito += 0.02;
    const falta = total - this.feito;
    const o = andar(this.de, t.curva, this.feito * sentido);
    const lado = (aqui.x - o.x) * Math.cos(o.rumo) - (aqui.z - o.z) * Math.sin(o.rumo);
    const torto = menor(aqui.rumo - o.rumo);
    if (Math.abs(lado) > DESVIO || Math.abs(torto) > TORTO || this.quieto > CALCOU) {
      this.perdido = true;
      return this.parar(v);
    }
    if (falta < 0.03 || (falta < 0.12 && v < 0.05 && this.pe > 0.3)) return void (this.fase = 'freia');
    const barrado = this.barrado(t.curva, sentido, falta, pes);
    this.preso = barrado && v < 0.1 ? this.preso + dt : 0;
    this.quieto = !barrado && Math.abs(v) < 0.04 ? this.quieto + dt : 0;
    const quer = barrado ? 0 : Math.min(RITMO, Math.sqrt(2 * FREADA * falta) + 0.05);
    const erro = quer - v;
    // embalou mais do que queria: alivia logo, que a parede está perto
    this.pe = erro < -0.08 ? this.pe * Math.exp(-6 * dt) : limitar(this.pe + erro * 0.5 * dt, -0.2, 0.5);
    const pe = quer === 0 ? -0.5 : limitar(this.pe + erro * (erro < 0 ? 0.9 : 0.35), -0.7, 0.6);
    carro.pedais = { marcha, acelerador: Math.max(0, pe), freio: Math.max(0, -pe), freioMao: 0, volante: girar(volanteDe(t.curva - 0.45 * lado - sentido * 1.1 * torto)) };
  }

  private parar(v: number): void {
    const { carro } = this.quem;
    carro.pedais = { ...carro.pedais, acelerador: 0, freio: 0.6 };
    if (Math.abs(v) < 0.05) this.largar();
  }

  /** Freio de mão, P e motor desligado. */
  largar(): void {
    const { carro } = this.quem;
    carro.pedais = { ...carro.pedais, marcha: 'P', acelerador: 0, freio: 0, freioMao: 1 };
    carro.trem.zerar();
    carro.ocupado = false;
    this.parou = true;
  }
}
