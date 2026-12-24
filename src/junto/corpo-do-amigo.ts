import type { FichaCarro } from '../carros';
import { Carro, type FotoCarro, misturarFotos } from '../fisica/carro';
import { pontas } from '../fisica/forma';
import type { JoltModulo } from '../fisica/jolt';
import { type Quat, type V3, cruz, girar, juntar, limitar, ponto, soma, somaVezes, sub, tamanho, vezes } from '../fisica/matematica';
import type { Movel, Mundo, NoPasso } from '../fisica/mundo';
import type { Pose } from './rastro';

/** A menos de `entra` metros de quem joga o carro do amigo tem corpo na física; a mais de `sai`, é só desenho. */
const PERTO = { entra: 55, sai: 70 } as const;
/** O que os pneus dele fariam: freando, empurrado de roda solta e acelerando, em m/s². É tudo de força que o corpo tem para ir aonde a rede o quer. */
const PNEU = { freia: 8, solto: 1.2, acelera: 3.5, gira: 7 } as const;
/** Depois de um toque, manda a física: a notícia dele batido leva este tanto a mais que a ida e volta, em segundos, e então ele volta ao lugar aos poucos. */
const ESPERA = 0.12;
const VOLTA = 0.7;
/** Com que pressa corrige o lugar, por segundo, e até que velocidade, em m/s. */
const CORRIGE = { livre: 14, tocado: 4, maximo: 2.5 } as const;
/** Mais longe do lugar certo que isto, em metros, e por este tempo, em segundos, os dois passam um pelo outro até se separarem. */
const PERDIDO = { longe: 1.6, ha: 0.9, pula: 5 } as const;
/** Um corpo que entra numa batida mais depressa que isto, em m/s, entra só com isto. */
const MAIS_RAPIDO = 45;

const v3 = (v: { GetX(): number; GetY(): number; GetZ(): number }): V3 => [v.GetX(), v.GetY(), v.GetZ()];

/**
 * O carro do amigo na física daqui: segura e empurra. Cada um resolve o próprio carro; este corpo segue o que a rede
 * conta, mas com a força que um carro tem. Batido, ele cede como cederia de verdade, e só depois volta ao que o outro lado
 * viu. É isso que evita a tremedeira: por um instante os dois têm razão, e ninguém é puxado de volta para dentro do outro.
 */
export class CorpoDoAmigo {
  readonly carro: Carro;
  /** Passa por dentro dos outros até se separar deles. */
  atravessa = true;
  antes: FotoCarro;
  agora: FotoCarro;
  /** Segundos desde o último toque de quem anda por conta própria. */
  semToque = 9;
  private perdido = 0;

  constructor(private readonly mundo: Mundo, readonly ficha: FichaCarro, private readonly temp: { pos: JoltModulo.RVec3; rot: JoltModulo.Quat; vel: JoltModulo.Vec3; giro: JoltModulo.Vec3 }, p: Pose) {
    this.carro = new Carro(mundo, ficha, p.pos, p.rot, []);
    // quem o põe no chão é a rede, e não o peso
    mundo.corpos.SetGravityFactor(this.carro.corpo.GetID(), 0);
    this.antes = this.agora = this.carro.foto();
  }

  /** Vai para onde a rede o quer no fim deste passo. `demora` é a ida e volta até ele. */
  guiar(alvo: Pose, freando: boolean, demora: number, h: number): void {
    const { corpo } = this.carro;
    const aqui = v3(corpo.GetPosition());
    const q = corpo.GetRotation();
    const rot: Quat = [q.GetX(), q.GetY(), q.GetZ(), q.GetW()];
    const erro = sub(alvo.pos, aqui);
    const longe = tamanho(erro);
    const livre = this.semToque > demora + ESPERA + VOLTA;
    if (longe > PERDIDO.pula) return this.saltar(alvo);
    this.perdido = !livre && longe > PERDIDO.longe ? this.perdido + h : 0;
    if (this.perdido > PERDIDO.ha) return this.saltar(alvo);
    const rapido = tamanho(alvo.vel);
    const vel = rapido > MAIS_RAPIDO ? vezes(alvo.vel, MAIS_RAPIDO / rapido) : alvo.vel;
    const torto = diferenca(rot, alvo.rot);
    // a velocidade do Jolt é a do centro de massa; a da rede, a do meio do entre-eixos, no chão
    const braco = sub(v3(corpo.GetCenterOfMassPosition()), aqui);
    if (livre) return this.mover(somaVezes(vel, erro, CORRIGE.livre), somaVezes(alvo.giro, torto, CORRIGE.livre), braco);
    // logo depois do toque ele só acompanha a velocidade; o lugar certo volta a puxar aos poucos
    const u = Math.max(longe > 0.3 ? 0.15 : 0, limitar((this.semToque - demora - ESPERA) / VOLTA, 0, 1));
    const deitado = Math.hypot(erro[0], erro[2]);
    const puxa = Math.min(CORRIGE.tocado * u, CORRIGE.maximo / (deitado || 1));
    const w = v3(corpo.GetAngularVelocity());
    const v = sub(v3(corpo.GetLinearVelocity()), cruz(w, braco));
    const dv: V3 = [vel[0] + erro[0] * puxa - v[0], 0, vel[2] + erro[2] * puxa - v[2]];
    const forca = ponto(dv, v) < 0 ? (freando ? PNEU.freia : PNEU.solto) : PNEU.acelera;
    const anda = soma(v, ate(dv, forca * h));
    const gira = w[1] + limitar(alvo.giro[1] + torto[1] * CORRIGE.tocado * u - w[1], -PNEU.gira * h, PNEU.gira * h);
    // no chão e a prumo quem manda é a rua, que é a mesma dos dois lados
    this.mover([anda[0], alvo.vel[1] + erro[1] * CORRIGE.livre, anda[2]], [alvo.giro[0] + torto[0] * CORRIGE.livre, gira, alvo.giro[2] + torto[2] * CORRIGE.livre], braco);
  }

  private mover(vel: V3, giro: V3, braco: V3): void {
    const { temp, mundo } = this;
    temp.vel.Set(...soma(vel, cruz(giro, braco)));
    temp.giro.Set(...giro);
    mundo.corpos.SetLinearAndAngularVelocity(this.carro.corpo.GetID(), temp.vel, temp.giro);
  }

  /** Aparece noutro lugar. Se há alguém ali, um passa por dentro do outro até se separarem: ninguém é atirado longe. */
  saltar(p: Pose): void {
    const { temp, mundo } = this;
    temp.pos.Set(...p.pos);
    temp.rot.Set(...p.rot);
    mundo.corpos.SetPositionAndRotation(this.carro.corpo.GetID(), temp.pos, temp.rot, mundo.J.EActivation_Activate);
    this.mover(p.vel, p.giro, sub(v3(this.carro.corpo.GetCenterOfMassPosition()), p.pos));
    this.atravessa = true;
    this.perdido = 0;
    this.semToque = 9;
    this.antes = this.agora = this.carro.foto();
  }

  depois(tocado: boolean, h: number): void {
    this.semToque = tocado ? 0 : this.semToque + h;
    this.antes = this.agora;
    this.agora = this.carro.foto();
  }

  foto(u: number): FotoCarro {
    return misturarFotos(this.antes, this.agora, u);
  }

  /** A lataria de um está dentro, ou quase, da lataria do outro? */
  dentroDe(o: Movel & { ficha: FichaCarro; foto(): FotoCarro }): boolean {
    return seCobrem(this.ficha, this.agora, o.ficha, o.foto(), 0.12);
  }

  destruir(): void {
    this.carro.destruir();
  }
}

const ate = (v: V3, maximo: number): V3 => {
  const n = tamanho(v);
  return n > maximo ? vezes(v, maximo / n) : v;
};

/** O giro, como eixo vezes ângulo, que leva `a` até `b`. */
export function diferenca(a: Quat, b: Quat): V3 {
  const d = juntar(b, [-a[0], -a[1], -a[2], a[3]]);
  const s = d[3] < 0 ? -1 : 1;
  const n = Math.hypot(d[0], d[1], d[2]);
  if (n < 1e-6) return [0, 0, 0];
  const k = (s * 2 * Math.atan2(n, Math.abs(d[3]))) / n;
  return [d[0] * k, d[1] * k, d[2] * k];
}

type NoLugar = Pick<FotoCarro, 'pos' | 'rot'>;

/** As duas latarias, vistas como caixas no chão, se cobrem? `folga` conta como encostado. */
export function seCobrem(fa: FichaCarro, a: NoLugar, fb: FichaCarro, b: NoLugar, folga = 0): boolean {
  if (Math.abs(a.pos[1] - b.pos[1]) > Math.max(fa.altura, fb.altura)) return false;
  const caixa = (f: FichaCarro, p: NoLugar) => {
    const { frente, traseira } = pontas(f);
    const z = girar(p.rot, [0, 0, 1]);
    const x = girar(p.rot, [1, 0, 0]);
    return { meio: somaVezes(p.pos, z, (frente + traseira) / 2), eixos: [x, z] as const, meias: [f.largura / 2 + folga / 2, (frente - traseira) / 2 + folga / 2] as const };
  };
  const [p, q] = [caixa(fa, a), caixa(fb, b)];
  const d = sub(q.meio, p.meio);
  // separadas em algum dos quatro eixos, não se tocam
  return [...p.eixos, ...q.eixos].every((e) => {
    const [ex, ez] = [e[0], e[2]];
    const n = Math.hypot(ex, ez) || 1;
    const no = (v: V3) => Math.abs(v[0] * ex + v[2] * ez) / n;
    const raio = (c: typeof p) => c.meias[0] * no(c.eixos[0]) + c.meias[1] * no(c.eixos[1]);
    return no(d) < raio(p) + raio(q);
  });
}

export interface Dono {
  corpo: CorpoDoAmigo | null;
  readonly ficha: FichaCarro | null;
  /** Onde a rede o quer em `t`; nulo se ele não está na rua. */
  alvo(t: number): { pose: Pose; freando: boolean; demora: number } | null;
  /** Em quem este corpo encosta; sem isto, em todos. */
  toca?(outro: Movel): boolean;
  /** De quão perto de quem joga ele tem corpo; sem isto, o de um amigo. */
  readonly perto?: { readonly entra: number; readonly sai: number };
}

/** Todos os corpos de amigos deste mundo, e os passos deles. */
export class CorposDosAmigos implements NoPasso {
  readonly donos = new Set<Dono>();
  private readonly temp;
  private readonly deQuem = new Map<Movel, CorpoDoAmigo>();
  private readonly donoDe = new Map<Movel, Dono>();
  private semContatoAntes: Mundo['semContato'];
  /** O relógio da física: a cada passo anda um passo, e a cada quadro se acerta com o de verdade. */
  private t = 0;

  constructor(private readonly mundo: Mundo) {
    const { J } = mundo;
    this.temp = { pos: new J.RVec3(0, 0, 0), rot: new J.Quat(0, 0, 0, 1), vel: new J.Vec3(0, 0, 0), giro: new J.Vec3(0, 0, 0) };
    mundo.noPasso.add(this);
    this.semContatoAntes = mundo.semContato;
    this.envolver();
  }

  private readonly passaPorDentro: Mundo['semContato'] = (a, b) => this.deixa(a, b) || this.deixa(b, a) || this.semContatoAntes(a, b);

  /** O corpo `a` deixa o outro passar por dentro dele? */
  private deixa(a: Movel, outro: Movel): boolean {
    if (this.deQuem.get(a)?.atravessa) return true;
    const d = this.donoDe.get(a);
    return !!d?.toca && !d.toca(outro);
  }

  /** O trânsito põe a regra dele quando chega à rua; a daqui vai por cima. */
  private envolver(): void {
    if (this.mundo.semContato === this.passaPorDentro) return;
    this.semContatoAntes = this.mundo.semContato;
    this.mundo.semContato = this.passaPorDentro;
  }

  /** Uma vez por quadro, depois da física. `agora` é o relógio de verdade, e `resto` os segundos que ela ainda não andou. */
  seguir(x: number, z: number, agora: number, resto: number): void {
    this.envolver();
    const certo = agora - resto;
    this.t = Math.abs(certo - this.t) > 0.1 ? certo : this.t + (certo - this.t) * 0.1;
    for (const d of this.donos) {
      const { ficha } = d;
      const alvo = d.alvo(this.t);
      const longe = alvo ? Math.hypot(alvo.pose.pos[0] - x, alvo.pose.pos[2] - z) : Infinity;
      const { entra, sai } = d.perto ?? PERTO;
      if (d.corpo && (longe > sai || d.corpo.ficha !== ficha)) this.largar(d);
      if (!d.corpo && ficha && alvo && longe < entra) {
        d.corpo = new CorpoDoAmigo(this.mundo, ficha, this.temp, alvo.pose);
        this.deQuem.set(d.corpo.carro, d.corpo);
        this.donoDe.set(d.corpo.carro, d);
      }
    }
  }

  largar(d: Dono): void {
    if (!d.corpo) return;
    this.deQuem.delete(d.corpo.carro);
    this.donoDe.delete(d.corpo.carro);
    d.corpo.destruir();
    d.corpo = null;
  }

  tirar(d: Dono): void {
    this.largar(d);
    this.donos.delete(d);
  }

  antes(h: number): void {
    this.t += h;
    for (const d of this.donos) {
      if (!d.corpo) continue;
      const a = d.alvo(this.t);
      if (a) d.corpo.guiar(a.pose, a.freando, a.demora, h);
    }
  }

  /** Os carros de verdade em volta, para saber quando quem passava por dentro já se separou. */
  carros: () => Iterable<Movel & { ficha: FichaCarro; foto(): FotoCarro }> = () => [];

  depois(h: number): void {
    if (this.deQuem.size === 0) return;
    const tocados = new Set<Movel>();
    for (const [a, b] of this.mundo.juntos) {
      tocados.add(a);
      tocados.add(b);
    }
    for (const [carro, c] of this.deQuem) {
      c.depois(!c.atravessa && tocados.has(carro), h);
      if (c.atravessa && ![...this.carros()].some((o) => o !== carro && Math.hypot(o.objeto.pos[0] - c.agora.pos[0], o.objeto.pos[2] - c.agora.pos[2]) < 14 && c.dentroDe(o))) c.atravessa = false;
    }
  }

  destruir(): void {
    for (const d of [...this.donos]) this.tirar(d);
    this.mundo.noPasso.delete(this);
    if (this.mundo.semContato === this.passaPorDentro) this.mundo.semContato = this.semContatoAntes;
    for (const o of Object.values(this.temp)) this.mundo.J.destroy(o);
  }
}
