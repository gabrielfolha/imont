import type { FichaCarro } from '../carros';
import { sorteio } from '../cenario/ruido';
import { Carro, type FotoCarro, misturarFotos } from '../fisica/carro';
import { pontas } from '../fisica/forma';
import type { JoltModulo } from '../fisica/jolt';
import { type V3, girar, limitar, misturarQuat, ponto, rumoDe, soma, somaVezes, sub, tamanho, vezes } from '../fisica/matematica';
import type { Movel, Mundo, NoPasso } from '../fisica/mundo';
import type { PisoEm } from '../fisica/pisos';
import type { P2 } from './linha';
import type { Motorista, Solto } from './motorista';
import { type EmPe, emPe } from './postura';
import { PASSO_RUA, type Transito } from './transito';

/** A menos de `entra` metros de quem joga o carro do trânsito tem corpo na física; a mais de `sai`, volta a ser só desenho. */
const PERTO = { entra: 42, sai: 54 };
/** O batido fica na física até sumir de vista a mais de `cedo` metros, ou de qualquer jeito a mais de `sempre`. */
const LARGA = { cedo: 55, sempre: 140, demora: 40 };
/** Tranco, em m/s ganhos de uma vez, que tira o carro da mão de quem dirige. Abaixo disto é um esbarrão. */
const TRANCO = 0.45;
/** Empurrado para mais longe que isto do caminho, em metros, também. */
const EMPURRADO = 0.18;
/** No meio de uma manobra, atravessado na rua, ele só larga o volante por mais que isto: dali não teria como voltar para a faixa sozinho. */
const NA_MANOBRA = { tranco: 1.7, empurrado: 0.6 };
/** Velocidade com que volta para o lugar quando a física o tirou um dedo dele, m/s. */
const ACERTA = 0.5;
/** Ônibus e caminhão, em kg: quem bate neles é que se mexe. */
const PESADO = 6000;
/** Segundos até o pé achar o freio, e com que força. */
const REAGE = { em: 0.28, freio: 0.85 };
/** Segundos parado, no mínimo, antes de pensar em seguir viagem. Se continuam a empurrá-lo, passado `basta` tenta assim mesmo. */
const PASMO = { parado: 2.5, total: 6, basta: 9 };
/** Segundos em que quem voltou a andar não para de novo por um empurrãozinho. */
const SEGUE = 6;
/** Quem encosta nele de leve só o faz parar para reclamar de tantos em tantos segundos. */
const PARA_DE_NOVO = 20;
/** Segundos em que o carro que volta a andar assenta no chão do caminho. */
const ASSENTA = 0.8;
/** Daqui para lá ninguém ouve a reclamação. */
const OUVE = 20;

interface Corpo {
  m: Motorista;
  carro: Carro;
  solto: boolean;
  /** Onde o caminho o quer, no quadro desenhado e um passo de rua depois. */
  de: EmPe;
  ate: EmPe;
  /** Segundos de física desde `de`. */
  t: number;
  vel: V3;
  giro: V3;
  /** Segundos desde a última vez em que outro carro o tocou. */
  semToque: number;
  antes: FotoCarro;
  agora: FotoCarro;
  /** Segundos desde a batida e segundos parado depois dela. */
  desde: number;
  parado: number;
  tenta: number;
  /** Até que segundo do trânsito já reclamou do que tinha para reclamar. */
  calado: number;
  /** Até que segundo um toque de leve não o para. */
  segue: number;
  /** De onde ele saiu ao voltar a andar, enquanto assenta. */
  volta: { foto: FotoCarro; t: number } | null;
}

const v3 = (v: { GetX(): number; GetY(): number; GetZ(): number }): V3 => [v.GetX(), v.GetY(), v.GetZ()];
const entre = (a: V3, b: V3, u: number): V3 => somaVezes(a, sub(b, a), u);

/**
 * Dá corpo na física aos carros do trânsito que estão perto de quem joga. Enquanto ninguém bate, o corpo segue o
 * caminho de quem dirige; numa batida ele é solto com a velocidade que tinha, freia com os pneus de verdade, liga o
 * pisca-alerta e só depois volta para a faixa, se ainda der.
 */
export class Corpos implements NoPasso {
  private readonly todos = new Map<Motorista, Corpo>();
  private readonly donos = new WeakMap<Movel, Motorista>();
  private readonly temp: { pos: JoltModulo.RVec3; rot: JoltModulo.Quat };
  private readonly sorte = sorteio(47);
  escondido: (x: number, z: number) => boolean = () => true;
  /** Alguma coisa para dizer: o motivo, e daqui a quantos segundos. */
  aoReclamar: (m: Motorista, por: 'batida' | 'esbarrao', em: number) => void = () => undefined;

  constructor(
    private readonly mundo: Mundo, private readonly transito: Transito, private readonly ficha: (m: Motorista) => FichaCarro,
    private readonly altura: (x: number, z: number) => number, private readonly piso?: PisoEm,
  ) {
    this.temp = { pos: new mundo.J.RVec3(0, 0, 0), rot: new mundo.J.Quat(0, 0, 0, 1) };
    mundo.noPasso.add(this);
    // dois que travaram passam um pelo outro; em quem joga, os dois continuam a bater
    mundo.semContato = (a, b) => {
      const [m, o] = [this.donos.get(a), this.donos.get(b)];
      return !!m && !!o && m.atravessa.has(o);
    };
  }

  get quantos(): number {
    return this.todos.size;
  }

  /** O corpo deste carro do trânsito, se ele tem um agora. */
  de(m: Motorista): Carro | null {
    return this.todos.get(m)?.carro ?? null;
  }

  /** Como o batido está, `u` do caminho entre os dois últimos passos da física; nulo para quem segue o caminho. */
  foto(m: Motorista, u = 1): FotoCarro | null {
    const c = this.todos.get(m);
    return c?.solto ? misturarFotos(c.antes, c.agora, u) : null;
  }

  /** Onde está quem segue o caminho e já tem corpo. */
  emPe(m: Motorista): EmPe | null {
    const c = this.todos.get(m);
    return c && !c.solto ? c.de : null;
  }

  /** Uma vez por quadro, depois de o trânsito andar. `x, z` é quem joga. */
  seguir(x: number, z: number, dt: number): void {
    const { transito } = this;
    for (const m of transito.motoristas) {
      let c = this.todos.get(m);
      // quem ainda não entrou na rua não tem lugar nenhum
      if (!c && !transito.naRua(m)) continue;
      const p = m.pose;
      const longe = Math.hypot(p.x - x, p.z - z);
      if (c?.solto) this.depoisDaBatida(c, longe, dt);
      else if (!transito.naRua(m) || longe > PERTO.sai) this.largar(m);
      else {
        if (!c && longe < PERTO.entra) c = this.pegar(m);
        if (c) this.preparar(c, dt);
      }
    }
  }

  private pegar(m: Motorista): Corpo {
    const { mundo } = this;
    const ficha = this.ficha(m);
    const de = emPe(m, m.s + m.v * this.transito.resto, this.altura);
    // sem os espelhos: eles se cruzam a um palmo numa rua estreita, e isso não é batida
    const carro = new Carro(mundo, ficha, de.pos, de.rot, []);
    if (this.piso) carro.pisoEm = this.piso;
    mundo.corpos.SetGravityFactor(carro.corpo.GetID(), 0);
    const foto = carro.foto();
    const c: Corpo = { m, carro, solto: false, de, ate: de, t: 0, vel: [0, 0, 0], giro: [0, 0, 0], semToque: 9, antes: foto, agora: foto, desde: 0, parado: 0, tenta: 0, calado: 0, segue: 0, volta: null };
    this.todos.set(m, c);
    this.donos.set(carro, m);
    return c;
  }

  private largar(m: Motorista): void {
    this.todos.get(m)?.carro.destruir();
    this.todos.delete(m);
  }

  /** O caminho até o próximo passo da rua. */
  private preparar(c: Corpo, dt: number): void {
    const { m } = c;
    const s = m.s + m.v * this.transito.resto;
    c.de = emPe(m, s, this.altura);
    c.ate = m.v > 0.01 ? emPe(m, s + m.v * PASSO_RUA, this.altura) : c.de;
    c.t = 0;
    if (!c.volta) return;
    c.volta.t += dt;
    const u = Math.min(1, c.volta.t / ASSENTA);
    const { pos, rot } = c.volta.foto;
    const assentar = (e: EmPe): EmPe => ({ ...e, pos: [e.pos[0], entre(pos, e.pos, u)[1], e.pos[2]], rot: misturarQuat(rot, e.rot, u) });
    [c.de, c.ate] = [assentar(c.de), assentar(c.ate)];
    if (u === 1) c.volta = null;
  }

  antes(h: number): void {
    for (const c of this.todos.values()) {
      if (c.solto) c.carro.aplicarForcas(h);
      else this.guiar(c, h);
    }
  }

  /** Dá ao corpo a velocidade que o põe onde o caminho o quer no fim deste passo. */
  private guiar(c: Corpo, h: number): void {
    const { mundo, temp } = this;
    const { corpo } = c.carro;
    c.t += h;
    const u = c.t / PASSO_RUA;
    const alvo = entre(c.de.pos, c.ate.pos, u);
    const anda = vezes(sub(c.ate.pos, c.de.pos), h / PASSO_RUA);
    let aqui = v3(corpo.GetPosition());
    if (tamanho(sub(alvo, aqui)) > 0.6 && c.semToque > 0.5) {
      // mudou de lugar de uma vez: ninguém o empurrou até lá
      aqui = sub(alvo, anda);
      temp.pos.Set(...aqui);
      temp.rot.Set(...c.de.rot);
      mundo.corpos.SetPositionAndRotation(corpo.GetID(), temp.pos, temp.rot, mundo.J.EActivation_Activate);
    }
    const falta = sub(sub(alvo, aqui), anda);
    const torto = tamanho(falta);
    temp.pos.Set(...soma(aqui, somaVezes(anda, falta, Math.min(1, (ACERTA * h) / (torto || 1)))));
    temp.rot.Set(...misturarQuat(c.de.rot, c.ate.rot, u));
    mundo.corpos.MoveKinematic(corpo.GetID(), temp.pos, temp.rot, h);
    [c.vel, c.giro] = [v3(corpo.GetLinearVelocity()), v3(corpo.GetAngularVelocity())];
  }

  depois(h: number): void {
    const { mundo } = this;
    const tocados = new Set<Movel>(mundo.juntos.flat());
    for (const c of this.todos.values()) {
      const { carro } = c;
      const batida = tocados.has(carro) ? mundo.impactos.find((i) => i.quem === carro.objeto || i.em === carro.objeto) : undefined;
      if (c.solto) {
        c.antes = c.agora;
        c.agora = carro.foto();
        if (batida && batida.velocidade > TRANCO * 2 && c.desde > 1) this.baterDeNovo(c, batida.velocidade);
        continue;
      }
      c.semToque = tocados.has(carro) ? 0 : c.semToque + h;
      if (c.semToque > 0) continue;
      // está saindo de perto de quem encostou: não vira estátua outra vez
      if (this.transito.tempo < c.segue && (batida?.velocidade ?? 0) < TRANCO * 3) {
        if (batida) this.esbarrar(c, batida.velocidade, false);
        continue;
      }
      const tranco = tamanho(sub(v3(carro.corpo.GetLinearVelocity()), c.vel)) + tamanho(sub(v3(carro.corpo.GetAngularVelocity()), c.giro));
      const forca = batida?.velocidade ?? tranco;
      const [solta, longe] = c.m.manobra ? [NA_MANOBRA.tranco, NA_MANOBRA.empurrado] : [TRANCO, EMPURRADO];
      const saiu = tamanho(sub(v3(carro.corpo.GetPosition()), entre(c.de.pos, c.ate.pos, c.t / PASSO_RUA))) > longe;
      if (carro.ficha.massa > PESADO) {
        if (batida) this.esbarrar(c, forca, forca > TRANCO * 2);
      } else if (tranco > solta || saiu) this.soltar(c, forca);
      else if (batida) this.esbarrar(c, forca, false);
    }
  }

  /** Dali em diante quem manda é a física. */
  private soltar(c: Corpo, forca: number): void {
    const { m, carro } = c;
    this.mundo.corpos.SetGravityFactor(carro.corpo.GetID(), 1);
    const v = ponto(v3(carro.corpo.GetLinearVelocity()), girar(c.de.rot, [0, 0, 1]));
    for (const r of carro.rodas) r.omega = v / carro.ficha.raioRoda;
    carro.ocupado = true;
    carro.pedais = { marcha: 'N', acelerador: 0, freio: m.freando ? 0.5 : 0, freioMao: m.vazio ? 1 : 0, volante: limitar(c.de.esterco / 0.6, -1, 1) };
    c.agora = c.antes = carro.foto();
    Object.assign(c, { solto: true, desde: 0, parado: 0, tenta: 0, volta: null });
    this.transito.soltar(m, this.onde(c));
    this.transito.avisar({ tipo: 'batida', quem: m, forca });
    this.aoReclamar(m, 'batida', 0.9);
  }

  private baterDeNovo(c: Corpo, forca: number): void {
    [c.desde, c.parado] = [Math.min(c.desde, PASMO.total / 2), 0];
    this.transito.avisar({ tipo: 'batida', quem: c.m, forca });
    this.aoReclamar(c.m, 'batida', 0.7);
  }

  /** Encostaram sem tirar o carro do lugar: ele para, buzina e reclama. */
  private esbarrar(c: Corpo, forca: number, forte: boolean): void {
    const { m } = c;
    const { tempo } = this.transito;
    // quem fica encostado não reclama a cada passo
    if (tempo < c.calado) return;
    c.calado = tempo + (forte ? 5 : 3);
    if (forte || tempo > c.segue) m.espera = Math.max(m.espera, forte ? 7 : 2.5);
    c.segue = Math.max(c.segue, tempo + (forte ? 0 : PARA_DE_NOVO));
    this.transito.avisar({ tipo: forte ? 'batida' : 'esbarrão', quem: m, forca });
    this.aoReclamar(m, forte ? 'batida' : 'esbarrao', 0.6);
  }

  private onde({ carro, agora: { pos, rot } }: Corpo): Solto {
    const { frente, traseira } = pontas(carro.ficha);
    const [x, , z] = somaVezes(pos, girar(rot, [0, 0, 1]), (frente + traseira) / 2);
    const v = carro.corpo.GetLinearVelocity();
    return { x, z, rumo: rumoDe(rot), vx: v.GetX(), vz: v.GetZ() };
  }

  /** O susto, o freio, a reclamação e a tentativa de seguir viagem. */
  private depoisDaBatida(c: Corpo, longe: number, dt: number): void {
    const { m, carro } = c;
    const { transito } = this;
    const onde = (m.solto = this.onde(c));
    c.desde += dt;
    c.parado = carro.agito < 0.06 ? c.parado + dt : 0;
    Object.assign(m, { v: Math.hypot(onde.vx, onde.vz), a: 0, freando: !m.vazio && c.desde > REAGE.em });
    if (longe > LARGA.sempre || ((longe > LARGA.cedo || c.desde > LARGA.demora) && this.escondido(onde.x, onde.z))) {
      this.largar(m);
      return transito.recolher(m);
    }
    // sem ninguém dentro, fica como a batida o deixou até o levarem
    if (m.vazio) return;
    if (c.desde > REAGE.em) carro.pedais = { ...carro.pedais, freio: REAGE.freio, freioMao: c.parado > 0.4 ? 1 : 0 };
    if (longe < OUVE && c.desde > 5 && this.sorte() < dt / 9) this.aoReclamar(m, 'batida', 0);
    if (c.desde < PASMO.total || (c.parado < PASMO.parado && c.desde < PASMO.basta) || m.v > 0.6 || (c.tenta -= dt) > 0) return;
    c.tenta = 0.5;
    const { pos, rot } = c.agora;
    if (girar(rot, [0, 1, 0])[1] < 0.9) return;
    const eixo = (z: number): P2 => {
      const [ex, , ez] = somaVezes(pos, girar(rot, [0, 0, 1]), z);
      return [ex, ez];
    };
    const meio = carro.ficha.entreEixos / 2;
    if (!transito.retomar(m, eixo(meio), eixo(-meio))) return;
    this.mundo.corpos.SetGravityFactor(carro.corpo.GetID(), 0);
    c.solto = false;
    c.volta = { foto: c.agora, t: 0 };
    c.segue = transito.tempo + SEGUE;
    this.preparar(c, 0);
  }

  destruir(): void {
    this.mundo.noPasso.delete(this);
    for (const m of [...this.todos.keys()]) {
      if (m.solto) this.transito.recolher(m);
      this.largar(m);
    }
    this.mundo.J.destroy(this.temp.pos);
    this.mundo.J.destroy(this.temp.rot);
  }
}
