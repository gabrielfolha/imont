import type { FichaCarro } from '../../carros';
import type { CarroDaRua } from '../../fisica/frota';
import { geometriaDirecao } from '../../fisica/direcao';
import { pontas } from '../../fisica/forma';
import { limitar, rumoDe } from '../../fisica/matematica';
import { type Pose, visto } from '../../mapa/vaga';
import { contornoDe, dentroDe } from '../arredores';
import { type Caminho, em, metros } from './caminho';
import type { MundoDoTurno } from './mundo';

/** Ninguém tem pressa em frente ao restaurante, e menos ainda do portão para dentro, em m/s. */
const PASSEIO = 5;
const DENTRO = 2.6;
/** Freada de quem leva a sogra, e quanto se deixa jogar para o lado na curva, em m/s². */
const FREADA = 1.3;
const DE_LADO = 1.2;
/** Metros que deixa entre ele e o que estiver na frente, na rua e na fila. */
const RESPEITO = { rua: 1.4, dentro: 0.6 } as const;
/** E a mais, de frente para o carro que o manobrista está manobrando: ele precisa de lugar para dar ré. */
const PARA_MANOBRAR = 1.8;
/** Até onde olha. */
const VISTA = 14;
/** Quanto sobra de cada lado do carro para ele passar sem parar. */
const APERTO = 0.12;
const GIRO_DO_VOLANTE = 1.6;
/** Parado atrás de alguma coisa a menos disto (m) do fim, já chegou. */
const QUASE = 1.6;
const DESISTE = 4;

/** Meias medidas de um carro do trânsito, em metros. */
const [MEIO_COMPRIDO, MEIA_LARGURA] = [2.3, 0.95];
function noMeio(o: Pose, [x, z]: readonly [number, number]): boolean {
  const v = visto(o, x, z);
  return Math.abs(v.frente) < MEIO_COMPRIDO && Math.abs(v.esquerda) < MEIA_LARGURA;
}

type Forma = readonly (readonly [number, number])[];

/** Um carro com esta ficha, indo por aqui a partir de `de` metros, encostaria em alguma destas formas? */
export function caminhoBarrado(caminho: Caminho, ficha: FichaCarro, formas: readonly Forma[], de = 0): boolean {
  const s = metros(caminho);
  const frente = ficha.entreEixos / 2 + pontas(ficha).frente;
  const meia = ficha.largura / 2 + APERTO;
  for (let d = de + frente; d < s.at(-1)! + frente; d += 0.6) {
    const { x, z, rumo } = em(caminho, s, d);
    const [sen, cos] = [Math.sin(rumo), Math.cos(rumo)];
    if ([-meia, 0, meia].some((l) => formas.some((f) => dentroDe([x + cos * l, z - sen * l], f as [number, number][])))) return true;
  }
  return false;
}

/**
 * O cliente ao volante: segue um caminho no chão sem encostar em nada, para no fim dele e puxa o freio de mão. O caminho é
 * o do meio do eixo de trás, em coordenadas do mundo. A física é a mesma do carro do jogador.
 */
export class Chofer {
  parou = false;
  /** Segundos parado no caminho por causa de alguém. */
  preso = 0;
  private pe = 0;
  private detido = false;
  private caminho!: Caminho;
  private s!: readonly number[];
  /** A velocidade que cada ponto do caminho aguenta. */
  private cabe!: readonly number[];
  /** O ponto do caminho mais perto dele, e quantos metros já andou. */
  private i = 0;
  private onde = 0;
  private readonly estercoMaximo: number;
  private readonly frente: number;

  /** Nos últimos `calma` metros ele já está dentro do lote. */
  constructor(readonly quem: CarroDaRua, caminho: Caminho, calma: number, private readonly mundo: Pick<MundoDoTurno, 'frota' | 'naRua' | 'dirigindo' | 'dele'>) {
    const { ficha } = quem.carro;
    this.estercoMaximo = geometriaDirecao(ficha).estercoMaximo;
    this.frente = ficha.entreEixos / 2 + pontas(ficha).frente;
    this.seguir(caminho, calma);
  }

  /** Mandaram parar: freia e fica onde estiver. */
  deter(): void {
    this.detido = true;
  }

  /** Muda de caminho, ande ou não. */
  seguir(caminho: Caminho, calma: number): void {
    const { carro } = this.quem;
    this.caminho = caminho;
    const s = (this.s = metros(caminho));
    const total = s.at(-1)!;
    this.cabe = caminho.map((p, i) => {
      const [a, b] = [caminho[i - 1], caminho[i + 1]];
      const maximo = total - s[i]! < calma ? DENTRO : PASSEIO;
      if (!a || !b) return maximo;
      const vira = Math.atan2(b[0] - p[0], b[1] - p[1]) - Math.atan2(p[0] - a[0], p[1] - a[1]);
      const curva = Math.abs(Math.atan2(Math.sin(vira), Math.cos(vira))) / ((s[i + 1]! - s[i - 1]!) / 2 || 1);
      return Math.min(maximo, Math.sqrt(DE_LADO / Math.max(curva, 1e-3)));
    });
    this.i = this.onde = this.preso = this.pe = 0;
    this.parou = false;
    if (!carro.ocupado) carro.trem.zerar();
    carro.ocupado = true;
    carro.acordar();
  }

  /** Metros que faltam. */
  get falta(): number {
    return this.s.at(-1)! - this.onde;
  }

  /** Alguma destas formas está no que falta do caminho? */
  barrado(formas: readonly Forma[]): boolean {
    return caminhoBarrado(this.caminho, this.quem.carro.ficha, formas, this.onde);
  }

  /** Metros livres à frente do para-choque, até onde ele olha. `pes` é gente que ele precisa ver. */
  private livre(pes: Pose | null): number {
    const { objeto: { pos }, carro: { ficha } } = this.quem;
    const { frota, naRua = [], dirigindo, dele } = this.mundo;
    const doManobrista = dirigindo && dele !== this.quem && Math.abs(dele.objeto.pos[1] - pos[1]) < 2 ? contornoDe(dele.objeto) : null;
    const rodando = naRua.filter((o) => Math.hypot(o.x - pos[0], o.z - pos[2]) < VISTA + 8);
    const perto = frota.carros.filter((o) => o !== this.quem && Math.abs(o.objeto.pos[1] - pos[1]) < 2 && Math.hypot(o.objeto.pos[0] - pos[0], o.objeto.pos[2] - pos[2]) < VISTA + 6).map((o) => contornoDe(o.objeto));
    const meia = ficha.largura / 2 + APERTO;
    // o que está depois de onde ele vai parar não é problema dele
    const ate = Math.min(VISTA, this.falta + 0.3);
    for (let d = 0.3; d < ate; d += 0.6) {
      const { x, z, rumo } = em(this.caminho, this.s, this.onde + this.frente + d);
      const [s, c] = [Math.sin(rumo), Math.cos(rumo)];
      for (const l of [-meia, 0, meia]) {
        const p: [number, number] = [x + c * l, z - s * l];
        if (doManobrista && dentroDe(p, doManobrista)) return Math.max(0, d - 0.6 - PARA_MANOBRAR);
        if (perto.some((o) => dentroDe(p, o)) || rodando.some((o) => noMeio(o, p))) return d - 0.6;
        if (pes && Math.hypot(pes.x - p[0], pes.z - p[1]) < 0.75) return d - 0.6;
      }
    }
    return VISTA;
  }

  /** Um quadro. `pes` é o manobrista, se está de pé na rua. */
  passo(dt: number, pes: Pose | null): void {
    if (this.parou) return;
    const { quem: { carro, objeto: { pos, rot } }, caminho, s } = this;
    const { entreEixos: l } = carro.ficha;
    const rumo = rumoDe(rot);
    const [sen, cos] = [Math.sin(rumo), Math.cos(rumo)];
    const eixo = [pos[0] - (sen * l) / 2, pos[2] - (cos * l) / 2] as const;
    const ate = (i: number) => Math.hypot(caminho[i]![0] - eixo[0], caminho[i]![1] - eixo[1]);
    while (this.i + 1 < caminho.length && ate(this.i + 1) <= ate(this.i)) this.i++;
    const aqui = em(caminho, s, s[this.i]! + 0.01);
    this.onde = s[this.i]! + (eixo[0] - caminho[this.i]![0]) * Math.sin(aqui.rumo) + (eixo[1] - caminho[this.i]![1]) * Math.cos(aqui.rumo);

    const v = carro.velocidade;
    const { falta } = this;
    const dentro = this.cabe[this.i]! <= DENTRO;
    const livre = this.livre(pes) - (dentro ? RESPEITO.dentro : RESPEITO.rua);
    this.preso = Math.abs(v) < 0.1 && livre < 0.3 && falta > 0.3 ? this.preso + dt : 0;
    if (this.detido || falta < 0.12 || (falta < QUASE && this.preso > DESISTE)) return this.frear(v);
    let quer = Math.sqrt(2 * FREADA * Math.max(0, Math.min(falta, livre) - 0.05));
    for (let i = this.i; i < caminho.length && s[i]! - this.onde < VISTA; i++) quer = Math.min(quer, Math.sqrt(this.cabe[i]! ** 2 + 2 * FREADA * Math.max(0, s[i]! - this.onde)));
    const erro = quer - v;
    this.pe = limitar(this.pe + erro * 0.45 * dt, -0.8, 0.6);
    const pe = quer < 0.05 ? -0.5 : limitar(this.pe + erro * 0.3, -0.8, 0.6);

    // mira num ponto do caminho um pouco adiante, mais longe quanto mais corre
    const mira = em(caminho, s, this.onde + limitar(1.2 + 0.5 * v, 1.8, 4.5));
    const [dx, dz] = [mira.x - eixo[0], mira.z - eixo[1]];
    const d = Math.hypot(dx, dz) || 1;
    const alvo = limitar(Math.atan((2 * l * (dx * cos - dz * sen)) / (d * d)) / this.estercoMaximo, -1, 1);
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
