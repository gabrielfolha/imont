import { type Quat, type V3, emVolta, juntar, limitar, misturarQuat, soma, somaVezes, sub, tamanho, vezes } from '../fisica/matematica';
import type { EstadoDaPessoa, EstadoDoCarro } from './mensagens';

/** Quanto se adivinha à frente do último estado, em segundos. Depois disto, ele fica onde a conta parou. */
const ADIVINHA = 0.3;
/** Pulou mais que isto além do que a velocidade explica, em metros: foi levado para outro lugar, e não andando. */
const SALTO = 6;
/** Em quantos segundos o erro da conta some aos poucos. */
const ACERTA = 0.11;
/** Quem está a pé aparece este tanto atrasado, em segundos: há sempre um estado de cada lado, e ele não desliza. */
const ATRAS = 0.13;
const GUARDA = 12;
/** Quando o relógio dele se acerta, quem está a pé alcança a hora certa andando um pouco mais ligeiro, e não num pulo. */
const LIGEIRO = 0.25;

/** Acha a que hora do nosso relógio corresponde a hora de quem mandou. O estado que chegou mais depressa é o que manda; relógios que andam diferente se acertam devagar. */
export class Relogios {
  private desvio: number | null = null;
  private em = 0;
  /** Metade do tempo de ida e volta, em segundos. */
  ida = 0.04;

  chegou(t: number, agora: number): void {
    const d = agora - t;
    // um segundo a mais ou a menos não é rede ruim: o relógio dele recomeçou
    if (this.desvio === null || Math.abs(d - this.desvio) > 4) this.desvio = d;
    else this.desvio = Math.min(d, this.desvio + 0.002 * (agora - this.em));
    this.em = agora;
  }

  /** Quantos segundos faz, agora, que o que ele mandou em `t` aconteceu. */
  idade(t: number, agora: number): number {
    return Math.max(0, agora - t - (this.desvio ?? agora - t) + this.ida);
  }
}

const NENHUM: V3 = [0, 0, 0];
const PARADO: Quat = [0, 0, 0, 1];

export interface Pose {
  pos: V3;
  rot: Quat;
  vel: V3;
  giro: V3;
}

/** Gira `q` pela velocidade de giro `w` (no mundo) por `t` segundos. */
function adiantar(q: Quat, w: V3, t: number): Quat {
  const v = tamanho(w);
  return v < 1e-4 ? q : juntar(emVolta(vezes(w, 1 / v), v * t), q);
}

/** O carro do amigo entre um estado e outro: segue a conta da velocidade e, quando chega notícia, escorrega para o lugar certo em vez de pular. */
export class RastroDoCarro {
  ultimo: EstadoDoCarro | null = null;
  private falta: { pos: V3; rot: Quat; desde: number } = { pos: NENHUM, rot: PARADO, desde: 0 };
  /** Quantas vezes ele foi levado de um lugar a outro sem andar até lá. */
  saltos = 0;

  constructor(private readonly relogios: Relogios) {}

  /** Chegou notícia. Devolve falso se é mais velha que a última. */
  chegou(e: EstadoDoCarro, agora: number): boolean {
    const u = this.ultimo;
    // o relógio dele dá a volta ou recomeça: aí a diferença é enorme
    if (u && e.t <= u.t && u.t - e.t < 4) return false;
    this.relogios.chegou(e.t, agora);
    if (!u) {
      this.ultimo = e;
      this.saltos++;
      return true;
    }
    const antes = this.em(agora);
    this.ultimo = e;
    const certo = this.conta(agora);
    const erro = sub(antes.pos, certo.pos);
    if (tamanho(erro) > SALTO + tamanho(e.vel) * 0.4) {
      this.falta = { pos: NENHUM, rot: PARADO, desde: agora };
      this.saltos++;
    } else {
      const [x, y, z, w] = certo.rot;
      this.falta = { pos: erro, rot: juntar(antes.rot, [-x, -y, -z, w]), desde: agora };
    }
    return true;
  }

  private conta(agora: number): Pose {
    const u = this.ultimo!;
    const t = Math.min(ADIVINHA, this.relogios.idade(u.t, agora));
    // numa curva a velocidade gira junto com o carro: o meio do caminho serve bem
    const vel = somaVezes(u.vel, giraNoChao(u.vel, u.giro[1]), t / 2);
    return { pos: somaVezes(u.pos, vel, t), rot: adiantar(u.rot, u.giro, t), vel: this.relogios.idade(u.t, agora) > ADIVINHA * 2 ? NENHUM : u.vel, giro: u.giro };
  }

  /** Onde ele está agora, até onde dá para saber. */
  em(agora: number): Pose {
    const c = this.conta(agora);
    const u = Math.exp(-Math.max(0, agora - this.falta.desde) / ACERTA);
    if (u < 0.01) return c;
    return { ...c, pos: somaVezes(c.pos, this.falta.pos, u), rot: juntar(misturarQuat(PARADO, this.falta.rot, u), c.rot) };
  }
}

/** Quanto a velocidade muda por segundo com o carro girando a `w` rad/s. */
const giraNoChao = ([x, , z]: V3, w: number): V3 => [z * w, 0, -x * w];

export interface PoseDaPessoa {
  pos: V3;
  rumo: number;
  vx: number;
  vz: number;
}

const menor = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/** Quem anda a pé muda de rumo a toda hora: em vez de adivinhar, mostra-se o que ele fez há um instante. */
export class RastroDaPessoa {
  private readonly lista: EstadoDaPessoa[] = [];
  /** A hora dele que se mostrou por último, e a nossa quando se mostrou. */
  private visto: { dele: number; nosso: number } | null = null;

  constructor(private readonly relogios: Relogios) {}

  get ultimo(): EstadoDaPessoa | null {
    return this.lista.at(-1) ?? null;
  }

  chegou(e: EstadoDaPessoa, agora: number): boolean {
    const u = this.ultimo;
    if (u && e.t <= u.t && u.t - e.t < 4) return false;
    if (u && (e.t < u.t || e.t - u.t > 2)) {
      this.lista.length = 0;
      this.visto = null;
    }
    this.relogios.chegou(e.t, agora);
    this.lista.push(e);
    if (this.lista.length > GUARDA) this.lista.shift();
    return true;
  }

  private hora(certa: number, agora: number): number {
    const v = this.visto;
    const passou = v ? agora - v.nosso : 0;
    const dele = !v || Math.abs(certa - v.dele) > 0.5 || passou < 0 ? certa : limitar(certa, v.dele + passou * (1 - LIGEIRO), v.dele + passou * (1 + LIGEIRO));
    this.visto = { dele, nosso: agora };
    return dele;
  }

  em(agora: number): PoseDaPessoa | null {
    const u = this.ultimo;
    if (!u) return null;
    // `ha` é quanto antes do último estado está o que se quer mostrar
    const quando = this.hora(u.t - ATRAS + this.relogios.idade(u.t, agora) - this.relogios.ida, agora);
    const ha = u.t - quando;
    if (ha <= 0) {
      const t = Math.min(0.2, -ha);
      const parou = -ha > 0.4;
      return { pos: soma(u.pos, [u.vx * t, 0, u.vz * t]), rumo: u.rumo, vx: parou ? 0 : u.vx, vz: parou ? 0 : u.vz };
    }
    let i = this.lista.length - 1;
    while (i > 0 && this.lista[i - 1]!.t > quando) i--;
    const [a, b] = [this.lista[i - 1] ?? this.lista[0]!, this.lista[i]!];
    if (a === b) return { pos: a.pos, rumo: a.rumo, vx: a.vx, vz: a.vz };
    const k = limitar((quando - a.t) / Math.max(1e-3, b.t - a.t), 0, 1);
    const d = sub(b.pos, a.pos);
    if (tamanho(d) > SALTO) return { pos: b.pos, rumo: b.rumo, vx: b.vx, vz: b.vz };
    return { pos: somaVezes(a.pos, d, k), rumo: a.rumo + menor(b.rumo - a.rumo) * k, vx: a.vx + (b.vx - a.vx) * k, vz: a.vz + (b.vz - a.vz) * k };
  }
}
