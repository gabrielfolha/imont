import type { CarroDaRua } from '../../fisica/frota';
import { geometriaDirecao } from '../../fisica/direcao';
import { pontas } from '../../fisica/forma';
import { limitar, rumoDe } from '../../fisica/matematica';
import { type Pose, visto } from '../../mapa/vaga';
import { contornoDe, dentroDe } from '../arredores';
import type { MundoDoTurno } from './mundo';

/** Ninguém tem pressa em frente ao restaurante, em m/s. */
const PASSEIO = 5;
/** Freada de quem leva a sogra, em m/s². */
const FREADA = 1.3;
/** Metros que deixa entre ele e o que estiver na frente. */
const RESPEITO = 1.4;
/** Até onde olha. */
const VISTA = 14;
const GIRO_DO_VOLANTE = 1.1;
/** Segundos parado atrás de alguma coisa até desistir de chegar mais perto. */
const DESISTE = 5;

const volta = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/** Meias medidas de um carro do trânsito, em metros. */
const [MEIO_COMPRIDO, MEIA_LARGURA] = [2.3, 0.95];
function noMeio(o: Pose, [x, z]: readonly [number, number]): boolean {
  const v = visto(o, x, z);
  return Math.abs(v.frente) < MEIO_COMPRIDO && Math.abs(v.esquerda) < MEIA_LARGURA;
}

/**
 * O cliente ao volante: segue uma linha reta da rua até um ponto dela, sem encostar em nada, para e puxa o freio de mão.
 * Tudo em coordenadas do mundo. A física é a mesma do carro do jogador.
 */
export class Chofer {
  parou = false;
  private pe = 0;
  private preso = 0;
  private readonly estercoMaximo: number;

  /** `ate` é onde o meio do carro para, com o rumo da linha. */
  constructor(readonly quem: CarroDaRua, private readonly ate: Pose, private readonly mundo: Pick<MundoDoTurno, 'frota' | 'naRua'>) {
    const { carro } = quem;
    this.estercoMaximo = geometriaDirecao(carro.ficha).estercoMaximo;
    carro.trem.zerar();
    carro.ocupado = true;
    carro.acordar();
  }

  /** Metros livres à frente do para-choque, até onde ele olha. `pes` é gente que ele precisa ver. */
  private livre(pes: Pose | null): number {
    const { objeto: { pos, rot }, carro: { ficha } } = this.quem;
    const rumo = rumoDe(rot);
    const [s, c] = [Math.sin(rumo), Math.cos(rumo)];
    const { frente } = pontas(ficha);
    const { frota, naRua = [] } = this.mundo;
    const rodando = naRua.filter((o) => Math.hypot(o.x - pos[0], o.z - pos[2]) < VISTA + 8);
    const perto = frota.carros.filter((o) => o !== this.quem && Math.abs(o.objeto.pos[1] - pos[1]) < 2 && Math.hypot(o.objeto.pos[0] - pos[0], o.objeto.pos[2] - pos[2]) < VISTA + 6).map((o) => contornoDe(o.objeto));
    const meia = ficha.largura / 2 + 0.2;
    for (let d = 0.3; d < VISTA; d += 0.6) {
      const f = frente + d;
      for (const l of [-meia, 0, meia]) {
        const p: [number, number] = [pos[0] + s * f + c * l, pos[2] + c * f - s * l];
        if (perto.some((o) => dentroDe(p, o)) || rodando.some((o) => noMeio(o, p))) return d - 0.6;
        if (pes && Math.hypot(pes.x - p[0], pes.z - p[1]) < 0.75) return d - 0.6;
      }
    }
    return VISTA;
  }

  /** Um quadro. `pes` é o manobrista, se está de pé na rua. */
  passo(dt: number, pes: Pose | null): void {
    if (this.parou) return;
    const { quem: { carro, objeto: { pos, rot } }, ate } = this;
    const [s, c] = [Math.sin(ate.rumo), Math.cos(ate.rumo)];
    const [dx, dz] = [ate.x - pos[0], ate.z - pos[2]];
    const falta = dx * s + dz * c;
    const lado = dx * c - dz * s;
    const v = carro.velocidade;
    const livre = this.livre(pes) - RESPEITO;
    this.preso = Math.abs(v) < 0.1 && livre < 0.3 && falta > 0.3 ? this.preso + dt : 0;
    if (falta < 0.12 || this.preso > DESISTE) return this.frear(v);
    const quer = Math.min(PASSEIO, Math.sqrt(2 * FREADA * Math.max(0, Math.min(falta, livre) - 0.05)));
    const erro = quer - v;
    this.pe = limitar(this.pe + erro * 0.45 * dt, -0.8, 0.6);
    const pe = quer < 0.05 ? -0.5 : limitar(this.pe + erro * 0.3, -0.8, 0.6);
    const mira = limitar(lado * 0.22, -0.32, 0.32);
    const alvo = limitar((volta(mira - (rumoDe(rot) - ate.rumo)) * 1.5) / this.estercoMaximo, -1, 1);
    const passo = GIRO_DO_VOLANTE * dt;
    const volante = carro.pedais.volante + limitar(alvo - carro.pedais.volante, -passo, passo);
    carro.pedais = { marcha: 'D', acelerador: Math.max(0, pe), freio: Math.max(0, -pe), freioMao: 0, volante };
  }

  private frear(v: number): void {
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
