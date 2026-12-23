import { type NomeGesto, type Objeto, gesto } from '../anim/gestos';
import { rumoDe } from '../../fisica/matematica';
import { menorAngulo } from '../anim/passos';
import { melhorPorta } from '../ator';
import type { Gente } from '../gente3d';
import type { Pessoa } from '../mente/pessoa';
import { type Forma2, distancia, formaDoCarro } from '../mente/plano';
import { trajetoLivre } from '../mente/rede';
import { type Vao, darAVolta } from '../mente/vao';
import type { CarroComPortas, Parados } from '../pela-porta';
import type { LadoCarro } from '../portas';
import type { Maos } from './troca';

/** Uma coisa a fazer. Chamada em todo quadro, até devolver que acabou. */
export type Afazer = (dt: number) => boolean;
export type Ponto = readonly [x: number, z: number];

/** Com quantos segundos a mais do que o caminho pede ela desiste de desviar e vai reto. */
const ATRASO = 9;
const UM_PASSO = 0.6;
/** Quem ela segue andou mais que isto (m): o caminho é outro. */
const MUDOU = 0.7;

/**
 * Alguém com papel na história: nome, cara fixa e uma fila de coisas a fazer. Por baixo é uma pessoa como as da
 * rua, então ela desvia, leva susto, é atropelada, e depois de levantar continua de onde parou.
 */
export class Personagem {
  private fila: Afazer[] = [];
  /** O carro em que está sentada. */
  carro: CarroComPortas | null = null;
  /** Atrás de que ponto ela vai em `encostar`. */
  private alvo: Ponto | null = null;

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

  /** Vai chegando a um ponto que pode mudar a cada quadro, dando a volta neste carro. Devolve se está nele. */
  encostar(dt: number, x: number, z: number, carro: CarroComPortas | null = null): boolean {
    const { p } = this;
    if (Math.hypot(x - p.x, z - p.z) > 1.4) {
      if (p.guia === 'cena') p.guia = 'mente';
      if (p.trajeto && this.alvo && Math.hypot(x - this.alvo[0], z - this.alvo[1]) < MUDOU) return false;
      this.alvo = [x, z];
      p.parada = null;
      p.seguir(trajetoLivre([[p.x, p.z], ...(carro ? darAVolta(this.formaDe(carro), [p.x, p.z], [x, z]) : [this.alvo])]));
      return false;
    }
    this.alvo = null;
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

  /**
   * Anda por estes pontos e para virada para `rumo`, desviando de gente e de carro. O caminho é contado ao sair e de
   * novo se ela for derrubada no meio.
   */
  irPor(caminho: () => readonly Ponto[], rumo: number | null = null): this {
    let [t, prazo] = [0, 0];
    let chegou = false;
    let reto: Ponto[] | null = null;
    let fim: Ponto = [0, 0];
    return this.depois((dt) => {
      const { p } = this;
      if (chegou) return rumo === null || this.virar(dt, rumo);
      if (prazo === 0) {
        const pontos = caminho();
        let [metros, de]: [number, Ponto] = [0, [p.x, p.z]];
        for (const q of pontos) [metros, de] = [metros + Math.hypot(q[0] - de[0], q[1] - de[1]), q];
        fim = de;
        prazo = metros / p.ritmo + ATRASO;
        p.lado = 0;
      }
      t += dt;
      // o trajeto acaba a um passo do fim: esse último é da cena, para parar no lugar certo
      if (!p.trajeto && Math.hypot(fim[0] - p.x, fim[1] - p.z) < UM_PASSO) reto ??= [fim];
      // encalhou: larga de desviar e vai
      else if (t > prazo) reto ??= [...caminho()];
      if (reto) {
        if (this.conduzir(dt, reto[0]!, reto.length > 1) && reto.shift() && !reto.length) {
          p.guia = 'mente';
          chegou = true;
        }
        return false;
      }
      if (!p.trajeto) {
        const pontos = caminho();
        fim = pontos.at(-1)!;
        // vinha de uma cena, como a de entregar a chave: volta a andar por conta própria
        if (p.guia === 'cena') p.guia = 'mente';
        p.parada = null;
        p.seguir(trajetoLivre([[p.x, p.z], ...pontos]));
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
