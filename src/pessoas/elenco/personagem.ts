import { type NomeGesto, type Objeto, gesto } from '../anim/gestos';
import { rumoDe } from '../../fisica/matematica';
import { menorAngulo } from '../anim/passos';
import { melhorPorta } from '../ator';
import type { Gente } from '../gente3d';
import type { Pessoa } from '../mente/pessoa';
import { type Forma2, distancia, formaDoCarro } from '../mente/plano';
import { trajetoLivre } from '../mente/rede';
import type { Vao } from '../mente/vao';
import type { CarroComPortas, Parados } from '../pela-porta';
import type { LadoCarro } from '../portas';
import type { Maos } from './troca';

/** Uma coisa a fazer. Chamada em todo quadro, até devolver que acabou. */
export type Afazer = (dt: number) => boolean;
export type Ponto = readonly [x: number, z: number];

/** Com quantos segundos a mais do que o caminho pede ela desiste de desviar e vai reto. */
const ATRASO = 9;

/**
 * Alguém com papel na história: nome, cara fixa e uma fila de coisas a fazer. Por baixo é uma pessoa como as da
 * rua, então ela desvia, leva susto, é atropelada, e depois de levantar continua de onde parou.
 */
export class Personagem {
  private fila: Afazer[] = [];
  /** O carro em que está sentada. */
  carro: CarroComPortas | null = null;

  constructor(readonly nome: string, readonly p: Pessoa, private readonly gente: Gente, private readonly parados: Parados) {}

  /** Não tem mais nada para fazer. */
  get livre(): boolean {
    return this.fila.length === 0;
  }

  get visivel(): boolean {
    return this.p.guia !== 'fora';
  }

  /** Esquece o que ia fazer. Quem está no meio da porta termina de passar. */
  parar(): this {
    this.fila = this.p.guia === 'carro' && !this.carro ? this.fila.slice(0, 1) : [];
    if (this.p.guia === 'cena') this.p.guia = 'mente';
    this.p.trajeto = this.p.parada = null;
    return this;
  }

  passo(dt: number): void {
    const { p } = this;
    if (p.caida || (p.manca > 0 && p.gesticulando)) return;
    if (this.carro) this.sentada();
    for (let i = 0; i < 8 && this.fila.length; i++) {
      if (!this.fila[0]!(dt)) return;
      this.fila.shift();
      dt = 0;
    }
  }

  private sentada(): void {
    const { pos } = this.carro!.foto();
    [this.p.x, this.p.z] = [pos[0], pos[2]];
  }

  /** Vai chegando a um ponto que pode mudar a cada quadro. Devolve se está nele. */
  encostar(dt: number, x: number, z: number): boolean {
    const longe = Math.hypot(x - this.p.x, z - this.p.z);
    if (longe > 1.4) {
      if (this.p.guia === 'cena') this.p.guia = 'mente';
      if (!this.p.trajeto) this.p.parada = null, this.p.seguir(trajetoLivre([[this.p.x, this.p.z], [x, z]]));
      return false;
    }
    return this.conduzir(dt, [x, z]) && (this.p.guia = 'mente', true);
  }

  /** O carro visto de cima, para dar a volta nele. */
  formaDe(carro: CarroComPortas): Forma2 & { tipo: 'caixa' } {
    const { pos, rot } = carro.foto();
    return formaDoCarro(carro.ficha, pos[0], pos[2], rumoDe(rot));
  }

  /** As mãos dela, para trocar coisas com alguém. */
  get maos(): Maos {
    const { p } = this;
    return {
      get x() { return p.x; },
      get z() { return p.z; },
      get rumo() { return p.rumo; },
      animador: this.gente.animadorDe(p)!,
      virar: (dt, rumo) => void this.virar(dt, rumo),
      fazer: (nome, objeto) => p.fazer(nome, gesto(nome).dura, objeto),
    };
  }

  /** Põe na fila. As outras ordens passam por aqui. */
  depois(f: Afazer): this {
    this.fila.push(f);
    return this;
  }

  chamar(f: () => void): this {
    return this.depois(() => (f(), true));
  }

  quando(f: () => boolean): this {
    return this.depois(f);
  }

  esperar(segundos: number): this {
    let t = 0;
    return this.depois((dt) => (t += dt) >= segundos);
  }

  dizer(texto: string): this {
    return this.chamar(() => this.p.dizer(texto));
  }

  /** Faz o gesto até o fim. Os que não têm fim ficam até a próxima ordem. */
  fazer(nome: NomeGesto, objeto?: Objeto): this {
    const { dura } = gesto(nome);
    this.chamar(() => this.p.fazer(nome, dura, objeto));
    return Number.isFinite(dura) ? this.esperar(dura * 0.92) : this;
  }

  /** Vira o corpo para um ponto que pode se mexer. */
  olharPara(onde: () => Ponto): this {
    return this.depois((dt) => {
      const [x, z] = onde();
      return this.virar(dt, Math.atan2(x - this.p.x, z - this.p.z));
    });
  }

  virar(dt: number, rumo: number, rapidez = 5): boolean {
    const { p } = this;
    const falta = menorAngulo(rumo - p.rumo);
    p.ficar(0.5, null, rumo);
    if (p.guia === 'cena') p.rumo = p.antes.rumo = menorAngulo(p.rumo + Math.sign(falta) * Math.min(Math.abs(falta), rapidez * dt));
    return Math.abs(falta) < 0.12;
  }

  /** Anda até o fim destes pontos, contados na hora de sair, e para virada para `rumo`. Desvia de gente e de carro. */
  irPor(caminho: () => readonly Ponto[], rumo: number | null = null, folga = 0.3): this {
    let [t, prazo] = [0, 0];
    let pontos: readonly Ponto[] | null = null;
    return this.depois((dt) => {
      const { p } = this;
      pontos ??= caminho();
      const fim = pontos.at(-1)!;
      const falta = Math.hypot(fim[0] - p.x, fim[1] - p.z);
      if (prazo === 0) {
        let [metros, de]: [number, Ponto] = [0, [p.x, p.z]];
        for (const q of pontos) [metros, de] = [metros + Math.hypot(q[0] - de[0], q[1] - de[1]), q];
        prazo = metros / p.ritmo + ATRASO;
        p.lado = 0;
      }
      t += dt;
      if (falta < folga && !p.trajeto) {
        if (p.guia === 'cena') p.guia = 'mente';
        return rumo === null || this.virar(dt, rumo);
      }
      // encalhou: larga de desviar e vai
      if (t > prazo) return this.conduzir(dt, fim) && (p.guia = 'mente', true);
      if (!p.trajeto) {
        p.parada = null;
        p.seguir(trajetoLivre([[p.x, p.z], ...restantes(pontos, p)]));
      }
      return false;
    });
  }

  irAte(x: number, z: number, rumo: number | null = null): this {
    return this.irPor(() => [[x, z]], rumo);
  }

  /** Vai reto, sem desviar: passar por uma porta de casa. */
  atravessar(x: number, z: number): this {
    return this.depois((dt) => this.conduzir(dt, [x, z]) && (this.p.guia = 'mente', true));
  }

  /** Leva o corpo reto até o ponto, sem desviar. Devolve se chegou. */
  private conduzir(dt: number, [x, z]: Ponto, passando = false): boolean {
    const { p } = this;
    p.guia = 'cena';
    p.trajeto = p.parada = null;
    const [dx, dz] = [x - p.x, z - p.z];
    const d = Math.hypot(dx, dz);
    if (d < (passando ? 0.3 : 0.05)) {
      if (!passando) p.vx = p.vz = 0;
      return true;
    }
    const quer = passando ? p.ritmo : Math.min(p.ritmo, 0.25 + d * 2.6);
    const v = Math.min(quer, Math.hypot(p.vx, p.vz) + 4 * dt);
    [p.vx, p.vz] = [(dx / d) * v, (dz / d) * v];
    const anda = Math.min(d, v * dt);
    p.x += (dx / d) * anda;
    p.z += (dz / d) * anda;
    const falta = menorAngulo(Math.atan2(dx, dz) - p.rumo);
    if (d > 0.12) p.rumo = menorAngulo(p.rumo + Math.sign(falta) * Math.min(Math.abs(falta), 6 * dt));
    Object.assign(p.antes, { x: p.x, z: p.z, rumo: p.rumo });
    return false;
  }

  /** Senta neste carro de uma vez, sem ninguém ver. */
  sentarEm(carro: CarroComPortas, banco: LadoCarro = 'E'): this {
    const porta = this.gente.portaDe(this.p);
    porta.banco = banco;
    porta.assumir(carro, false);
    this.p.guia = 'carro';
    this.p.trajeto = this.p.parada = null;
    this.carro = carro;
    this.sentada();
    return this;
  }

  /** Desce do carro em que está. Sem espaço para a porta, espera ter. */
  descer(): this {
    const { p } = this;
    const porta = this.gente.portaDe(p);
    return this.depois((dt) => {
      if (!porta.passando) {
        const vaos = porta.vaos(this.parados);
        const vao = vaos.find((v) => v.lado === porta.banco) ?? vaos[0];
        if (!vao) return false;
        porta.sair(vao);
        this.carro = null;
      }
      const fim = porta.avancar(dt);
      if (!fim) return false;
      this.dePe(fim.vao.x, fim.vao.z, fim.vao.rumo);
      return true;
    });
  }

  /** Anda até a melhor porta e entra. */
  entrarEm(carro: CarroComPortas, banco: LadoCarro = 'E'): this {
    const { p } = this;
    const porta = this.gente.portaDe(p);
    let rumo: { vao: Vao; pontos: Ponto[]; longe: number } | null = null;
    return this.depois((dt) => {
      if (porta.passando) {
        if (!porta.avancar(dt)) return false;
        this.carro = carro;
        return true;
      }
      if (!rumo) {
        porta.banco = banco;
        if (porta.carro !== carro) porta.assumir(carro, false);
        const melhor = melhorPorta(porta, porta.vaos(this.parados), p.x, p.z);
        if (!melhor) return false;
        rumo = { ...melhor, longe: distancia(porta.forma, melhor.vao.x, melhor.vao.z).d };
      }
      if (Math.abs(distancia(porta.forma, rumo.vao.x, rumo.vao.z).d - rumo.longe) > 0.05) {
        // o carro andou
        rumo = null;
        return false;
      }
      if (rumo.pontos.length > 1) {
        if (this.conduzir(dt, rumo.pontos[0]!, true)) rumo.pontos.shift();
        return false;
      }
      if (!this.conduzir(dt, rumo.pontos[0]!) || !this.virar(dt, rumo.vao.rumo, 7)) return false;
      p.guia = 'carro';
      porta.entrar(rumo.vao, p.rumo);
      return false;
    });
  }

  private dePe(x: number, z: number, rumo: number): void {
    const { p } = this;
    Object.assign(p, { x, z, rumo, vx: 0, vz: 0, guia: 'mente' });
    this.gente.plantar(p);
  }

  /** Sai de vista: entrou pela porta do restaurante, foi embora. */
  sumir(): this {
    return this.chamar(() => {
      const { p } = this;
      Object.assign(p, { guia: 'fora', x: 1e4 + p.id * 10, z: 1e4, vx: 0, vz: 0, trajeto: null, parada: null, olhar: null, fala: null, paciencia: null });
      this.carro = null;
    });
  }

  aparecer(x: number, z: number, rumo: number): this {
    return this.chamar(() => this.dePe(x, z, rumo));
  }
}

/** Os pontos que ainda estão pela frente de quem já fez parte do caminho. */
function restantes(pontos: readonly Ponto[], p: Pessoa): readonly Ponto[] {
  let [i, menor] = [0, Infinity];
  pontos.forEach(([x, z], k) => {
    const d = Math.hypot(x - p.x, z - p.z);
    if (d < menor) [i, menor] = [k, d];
  });
  const a = pontos[i]!;
  const b = pontos[i + 1];
  // já passou deste: o próximo está mais perto dele do que de quem anda
  const passou = b && (b[0] - a[0]) * (p.x - a[0]) + (b[1] - a[1]) * (p.z - a[1]) > 0;
  return pontos.slice(passou ? i + 1 : i);
}
