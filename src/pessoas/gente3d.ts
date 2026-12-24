import { Group, type Vector3 } from 'three';
import type { V3 } from '../fisica/matematica';
import type { Falante } from '../tela/baloes';
import type { Servico } from '../vida/servicos';
import { Animador, type Corpo } from './anim/animador';
import { chaoSob, noAssento } from './assento';
import { type Chao, menorAngulo } from './anim/passos';
import { quandoHouverCorpo } from './corpo/dados';
import { Corpo3D, NIVEIS } from './corpo3d';
import { criarEsqueleto } from './esqueleto';
import { type Multidao, PASSO_GENTE } from './mente/multidao';
import type { Pessoa } from './mente/pessoa';
import { PelaPorta } from './pela-porta';
import { Quedas } from './queda/quedas';
import { sumico } from './sumir';

/** Longe da câmera a animação roda de vez em quando: [até quantos metros, a cada quantos quadros]. */
const RITMOS = [[16, 1], [32, 2], [60, 3], [Infinity, 6]] as const;
/** Mais devagar que isto, em m/s, a pessoa está parada. */
const PARADA = 0.05;
/** A partir daqui a sombra é um borrão que ninguém nota. */
const SOMBRA_ATE = 42;

interface Desenhada {
  p: Pessoa;
  corpo: Corpo3D;
  animador: Animador;
  c: Corpo;
  /** Tempo acumulado desde a última pose calculada. */
  dt: number;
  /** Acabou de aparecer: a pose que tem na malha não é a dali. */
  nova: boolean;
  centro: V3;
  porta: PelaPorta | null;
  /** Sentada num banco no último quadro, e quanto as mãos descansam nas pernas, de 0 a 1. */
  sentada: boolean;
  maos: number;
}

/** Desenha a multidão: cada pessoa na sua malha, com o detalhe e o ritmo de animação que a distância pede. */
export class Gente {
  readonly grupo = new Group();
  /** Quem foi derrubado, enquanto não volta a andar. */
  readonly quedas: Quedas;
  private readonly todas: Desenhada[] = [];
  private quadro = 0;
  /** Segundos que passam só para quem está parado, com o jogo num menu. */
  private espera = 0;

  constructor(readonly multidao: Multidao, private readonly chao: Chao) {
    this.quedas = new Quedas(multidao, chao);
    multidao.chao = chao;
    this.acompanhar();
  }

  /** Cria o desenho de quem chegou à multidão desde a última vez. */
  acompanhar(): void {
    for (const p of this.multidao.pessoas.slice(this.todas.length)) {
      const esqueleto = criarEsqueleto(p.aparencia);
      const corpo = new Corpo3D(p.aparencia, esqueleto);
      const animador = new Animador(esqueleto, p.aparencia, p.id * 17 + 3, (x, z) => this.sob(p, x, z), p.jeito);
      const c = { x: p.x, y: this.chao(p.x, p.z), z: p.z, rumo: p.rumo, vx: 0, vz: 0 };
      animador.colocar(c);
      this.grupo.add(corpo.malha);
      this.todas.push({ p, corpo, animador, c, dt: 0, nova: true, centro: [p.x, c.y + 0.9, p.z], porta: null, sentada: false, maos: 1 });
    }
  }

  private sob({ piso }: Pessoa, x: number, z: number): number {
    return chaoSob(this.chao, piso, x, z);
  }

  /** Tece já a malha de longe de todo mundo. As outras vêm uma por vez, conforme alguém se aproxima. */
  tecer(): void {
    quandoHouverCorpo(() => this.todas.forEach((d) => d.corpo.preparar(2)));
  }

  /** O mesmo, uma pessoa por vez, e cada uma já com a malha vestida. */
  *vestir(): Servico {
    for (const { corpo } of this.todas) {
      corpo.preparar(2);
      corpo.definirNivel(2);
      yield;
    }
  }

  /** O jogo está parado num menu, mas a rua se vê: no próximo quadro, quem está de pé ou sentado nela respira por `dt` segundos. */
  esperar(dt: number): void {
    this.espera = dt;
  }

  /** `olho` é a câmera principal: os espelhos usam o mesmo detalhe. */
  atualizar(dt: number, olho: Vector3): void {
    this.quadro++;
    const u = this.multidao.resto / PASSO_GENTE;
    this.todas.forEach((d, i) => {
      const { p, c } = d;
      d.corpo.malha.visible = p.guia !== 'fora';
      if (p.guia === 'fora') return;
      if (p.caida) return this.derrubada(d, dt, olho);
      if (p.guia === 'carro') return this.noCarro(d, dt, olho);
      c.x = p.antes.x + (p.x - p.antes.x) * u;
      c.z = p.antes.z + (p.z - p.antes.z) * u;
      c.rumo = p.antes.rumo + menorAngulo(p.rumo - p.antes.rumo) * u;
      c.y = p.assento?.piso ?? this.sob(p, c.x, c.z);
      c.vx = p.vx;
      c.vz = p.vz;
      const parada = Math.hypot(p.vx, p.vz) < PARADA && d.animador.passos.andar < PARADA;
      d.animador.soRespira = dt === 0;
      d.dt += dt || (parada ? this.espera : 0);
      const longe = Math.hypot(c.x - olho.x, c.y + 1 - olho.y, c.z - olho.z);
      this.detalhar(d, longe);
      const cada = RITMOS.find(([ate]) => longe < ate)![1];
      if ((this.quadro + i) % cada === 0 || d.nova || this.quedas.perdeuAlgo(p)) this.posar(d, olho);
      else d.corpo.arrastar(c.x - d.centro[0], c.y + 0.9 - d.centro[1], c.z - d.centro[2]);
    });
  }

  animadorDe(p: Pessoa): Animador | null {
    return this.todas.find((d) => d.p === p)?.animador ?? null;
  }

  /** O que leva esta pessoa pela porta de um carro. */
  portaDe(p: Pessoa): PelaPorta {
    const d = this.todas.find((q) => q.p === p)!;
    return (d.porta ??= new PelaPorta(d.animador, d.corpo, (x, z) => this.chao(x, z)));
  }

  /** Saiu do carro ou apareceu noutro lugar: os pés vão para o chão dali. */
  plantar(p: Pessoa): void {
    const d = this.todas.find((q) => q.p === p)!;
    if (!d.corpo.malha.visible) d.animador.cortar();
    d.nova = true;
    Object.assign(p.antes, { x: p.x, z: p.z, rumo: p.rumo });
    Object.assign(d.c, { x: p.x, y: this.sob(p, p.x, p.z), z: p.z, rumo: p.rumo, vx: 0, vz: 0 });
    d.animador.colocar(d.c);
    d.dt = 0;
    d.sentada = false;
  }

  /** Passando pela porta ou sentada: o corpo é do carro. */
  private noCarro(d: Desenhada, dt: number, olho: Vector3): void {
    const { p, animador: a } = d;
    a.fazer(p.gesto, p.objeto);
    a.humor = p.humor;
    a.olhar = null;
    d.corpo.sumida = 0;
    const { pos } = d.porta!.carro.foto();
    d.porta!.posar(dt + d.dt);
    d.dt = 0;
    d.centro = [pos[0], pos[1] + 0.9, pos[2]];
    this.detalhar(d, Math.hypot(pos[0] - olho.x, pos[1] - olho.y, pos[2] - olho.z));
  }

  /** Quem está com balão ou estrelinhas em cima da cabeça agora. */
  falantes(): Falante[] {
    return this.todas.flatMap(({ p, animador, porta }): Falante[] => {
      const zonza = this.quedas.tomboDe(p)?.zonza ?? false;
      if ((!p.fala && !zonza && p.paciencia === null) || p.guia === 'fora') return [];
      const [x, y, z] = p.guia === 'carro' ? porta!.cabeca : animador.armacao.onde('cabeca');
      return [{ onde: [x, y + 0.26, z], texto: p.fala?.texto ?? null, bravo: p.humor < -0.3, zonza, paciencia: p.paciencia }];
    });
  }

  private detalhar({ corpo }: Desenhada, longe: number): void {
    const n = corpo.nivelAtual;
    // um metro de tolerância, para a malha não ficar trocando na divisa
    let quer = NIVEIS.findIndex((x) => longe < x.ate);
    if (quer === n + 1 && longe < NIVEIS[n]!.ate + 1) quer = n;
    corpo.definirNivel(quer);
    if (quer > 0 && longe < NIVEIS[quer - 1]!.ate + 8) corpo.adiantar(quer - 1);
    corpo.malha.castShadow = longe < SOMBRA_ATE;
  }

  /** O corpo é da queda, em todo quadro, até ela devolver a pessoa de pé. */
  private derrubada(d: Desenhada, dt: number, olho: Vector3): void {
    const { p, c, animador: a } = d;
    a.humor = p.humor;
    a.sacolas.E = p.sacolas.E;
    a.sacolas.D = p.sacolas.D;
    a.olhar = null;
    if (!this.quedas.passo(p, a, dt + d.dt)) {
      Object.assign(c, { x: p.x, y: this.sob(p, p.x, p.z), z: p.z, rumo: p.rumo, vx: 0, vz: 0 });
      a.atualizar(0, c);
    }
    d.dt = 0;
    d.centro = a.armacao.onde('quadril');
    this.detalhar(d, Math.hypot(d.centro[0] - olho.x, d.centro[1] - olho.y, d.centro[2] - olho.z));
    this.mostrar(d, dt, olho);
  }

  private mostrar(d: Desenhada, dt: number, olho: Vector3): void {
    const longe = this.quedas.coisas(d.p, d.animador, dt, [olho.x, olho.y, olho.z], d.centro);
    d.corpo.malha.boundingSphere!.radius = 1.25 + longe;
    d.corpo.sumida = sumico(olho, [d.centro[0], d.centro[1] - 0.9, d.centro[2]]);
    d.corpo.mostrar(d.animador.armacao, d.centro);
  }

  private posar(d: Desenhada, olho: Vector3): void {
    const { p, c, animador: a } = d;
    a.fazer(p.gesto, p.objeto);
    a.humor = p.humor;
    a.sacolas.E = p.sacolas.E;
    a.sacolas.D = p.sacolas.D;
    a.olhar = p.olhar ? [p.olhar[0], this.sob(p, p.olhar[0], p.olhar[2]) + p.olhar[1], p.olhar[2]] : null;
    a.manca = p.manca;
    if (p.assento) {
      d.maos += ((p.gesto ? 0 : 1) - d.maos) * Math.min(1, d.dt * 5);
      a.encaixar(d.dt, noAssento(a.esqueleto, p.assento, d.maos));
    } else {
      if (d.sentada) a.colocar(c);
      a.atualizar(d.dt, c);
    }
    d.sentada = p.assento !== null;
    d.centro = [c.x, c.y + 0.9, c.z];
    this.mostrar(d, d.dt, olho);
    d.dt = 0;
    d.nova = false;
  }

  destruir(): void {
    this.quedas.acabar();
    for (const d of this.todas) d.corpo.destruir();
    this.grupo.removeFromParent();
  }
}
