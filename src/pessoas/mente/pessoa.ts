import { sorteio } from '../../cenario/ruido';
import { type V3, limitar } from '../../fisica/matematica';
import { type NomeGesto, gesto } from '../anim/gestos';
import { menorAngulo } from '../anim/passos';
import type { Aparencia } from '../aparencia';
import { type Vizinho, desviar } from './desvio';
import { type Forma2, distancia } from './plano';
import type { Lugar, Trajeto } from './rede';
import { type CarroVisto, aproximar, velocidade, vezDeAtravessar } from './transito-perto';

/** O que quem está na rua percebe em volta neste instante. */
export interface EmVolta {
  carros: readonly CarroVisto[];
  parados(x: number, z: number, raio: number, saida: Forma2[]): Forma2[];
  pessoas: readonly Pessoa[];
  /** Quem anda por ali sem ser da multidão: o jogador a pé. */
  outros: readonly Vizinho[];
  avisar(tipo: TipoEvento, quem: Pessoa, carro?: CarroVisto): void;
}

export type TipoEvento = 'susto' | 'encostou' | 'reclamou' | 'agradeceu';

export interface Parada {
  /** Segundos que ainda fica. */
  resta: number;
  /** Para onde vira o corpo, ou nulo para ficar como está. */
  rumo: number | null;
  gesto: NomeGesto | null;
  /** Fica neste ponto: se sair para dar passagem, volta. */
  x: number;
  z: number;
}

const RAIO = 0.25;
const PENSAR = 0.12;

/** Uma pessoa a pé: anda pelo trajeto, desvia, espera a vez de atravessar e reage a carro. Não sabe de desenho. */
export class Pessoa implements Vizinho {
  readonly raio = RAIO;
  readonly sorte: () => number;
  vx = 0;
  vz = 0;
  /** Quanto anda por segundo quando não tem pressa. */
  ritmo: number;
  trajeto: Trajeto | null = null;
  /** Metros já andados no trajeto. */
  s = 0;
  /** Que lado da calçada prefere, de -1 a 1. */
  lado: number;
  parada: Parada | null = null;
  gesto: NomeGesto | null = null;
  /** Para onde olha: x, altura acima do chão dali, z. */
  olhar: V3 | null = null;
  humor = 0;
  sacolas = { E: 0, D: 0 };
  /** Mexe no celular enquanto anda, e demora mais para notar os carros. */
  distraida = false;
  /** Esperando para atravessar, há quantos segundos. */
  esperando = 0;
  /** Lugar do último destino, para a rotina escolher outro. */
  destino: Lugar | null = null;
  /** Segundos querendo andar sem sair do lugar. */
  empacada = 0;
  /** Onde estava no passo anterior, para desenhar sem tranco. */
  readonly antes: { x: number; z: number; rumo: number };
  private gestoAte = 0;
  private relogio = 0;
  private pensa: number;
  private quer = { vx: 0, vz: 0 };
  private liberada: string | null = null;
  private livreHa = 0;
  private reclamou = -99;
  /** Bronca guardada para logo depois do susto. */
  private broncaEm = Infinity;
  private assustou = -99;
  private agradeceu = '';
  private olhouAte = 0;
  private marco = { s: 0, t: 0 };
  private carroPerto: CarroVisto | null = null;
  private readonly perto: Forma2[] = [];

  constructor(readonly id: number, readonly aparencia: Aparencia, public x: number, public z: number, public rumo: number, semente: number) {
    this.sorte = sorteio(semente * 31 + 7);
    this.ritmo = 1.12 + this.sorte() * 0.34 - (aparencia.idade === 'idoso' ? 0.26 : 0);
    this.lado = this.sorte() * 1.7 - 0.85;
    this.pensa = this.sorte() * PENSAR;
    this.antes = { x, z, rumo };
  }

  get cabeca(): V3 {
    return [this.x, this.aparencia.altura * 0.92, this.z];
  }

  /** Segue por um caminho novo a partir de onde está. */
  seguir(t: Trajeto): void {
    this.trajeto = t;
    this.s = 0;
    this.parada = null;
    this.liberada = null;
    this.esperando = this.empacada = 0;
    this.marco = { s: 0, t: this.relogio };
  }

  /** Para onde está, por `segundos`. */
  ficar(segundos: number, nome: NomeGesto | null = null, rumo: number | null = null): void {
    this.parada = { resta: segundos, rumo, gesto: nome, x: this.x, z: this.z };
  }

  /** Gesto por cima do que estiver fazendo; o que acaba sozinho sai no tempo dele. */
  fazer(nome: NomeGesto, segundos = gesto(nome).dura): void {
    this.gesto = nome;
    this.gestoAte = this.relogio + Math.min(segundos, 600);
  }

  private get gesticulando(): boolean {
    return this.relogio < this.gestoAte;
  }

  passo(dt: number, m: EmVolta): void {
    this.relogio += dt;
    Object.assign(this.antes, { x: this.x, z: this.z, rumo: this.rumo });
    if (!this.gesticulando) this.gesto = this.parada?.gesto ?? (this.distraida && this.trajeto && !this.esperando ? 'celular' : null);
    const perigo = this.notarCarros(m);
    const alvo = this.vontade(dt, m);
    this.pensa -= dt;
    if (this.pensa <= 0 || perigo) {
      this.pensa = PENSAR;
      this.quer = this.decidir(alvo, perigo, m);
    }
    this.mover(dt, perigo, m);
    this.virar(dt, alvo);
    this.contarEmpacada();
  }

  /** O carro que importa, o susto e o olhar. Devolve se tem de sair da frente. */
  private notarCarros(m: EmVolta): boolean {
    let perigo = false;
    this.carroPerto = null;
    let importa = 0;
    for (const c of m.carros) {
      const v = velocidade(c);
      const longe = Math.hypot(c.forma.x - this.x, c.forma.z - this.z);
      if (longe > 32) continue;
      const a = v > 0.25 ? aproximar(c, this.x, this.z, this.vx, this.vz, this.raio) : { d: Infinity, t: 0 };
      if (a.d < 0.45 && a.t < 1.9 && v > 0.8) perigo = true;
      if (v > 2.2 && a.d < 0.35 && a.t < (this.distraida ? 0.7 : 1) && this.relogio - this.assustou > 5) this.assustar(m, c);
      // chama a atenção quem vem vindo, quem passa rápido e quem manobra ali do lado
      const vem = v > 0.3 && (c.vx * (this.x - c.forma.x) + c.vz * (this.z - c.forma.z)) / (v * (longe || 1)) > 0.25;
      const peso = v < 0.3 ? 0 : (vem ? 1 : 0.45) * Math.min(1.5, 0.4 + v / 6) * (1 - longe / (vem ? 26 : 11));
      if (peso > importa) [importa, this.carroPerto] = [peso, c];
    }
    const nota = this.distraida ? 0.62 : 0.24;
    if (this.carroPerto && importa > nota) this.olhouAte = this.relogio + 0.9;
    if (this.relogio > this.olhouAte) this.olhar = null;
    else if (this.carroPerto) this.olhar = [this.carroPerto.forma.x, 1.05, this.carroPerto.forma.z];
    if (this.relogio > this.reclamou + 4 && this.broncaEm === Infinity) this.humor += (0 - this.humor) * 0.02;
    return perigo;
  }

  private assustar(m: EmVolta, c: CarroVisto): void {
    this.assustou = this.relogio;
    this.distraida = false;
    this.fazer('susto');
    this.olhouAte = this.relogio + 4;
    this.humor = -1;
    this.broncaEm = this.relogio + 0.9;
    m.avisar('susto', this, c);
  }

  /** Depois do susto, ou com alguém parado em cima da faixa, vem a bronca. */
  private bronca(m: EmVolta, c: CarroVisto | null): void {
    this.reclamou = this.relogio;
    this.broncaEm = Infinity;
    this.humor = -1;
    this.fazer(this.sorte() < 0.5 ? 'reclamar' : 'xingar');
    if (c) this.olhar = [c.forma.x, 1.05, c.forma.z];
    this.olhouAte = this.relogio + 3;
    m.avisar('reclamou', this, c ?? undefined);
  }

  /** Velocidade que gostaria de ter agora, antes de desviar de qualquer coisa. */
  private vontade(dt: number, m: EmVolta): { vx: number; vz: number; rumo: number | null } {
    if (this.relogio >= this.broncaEm && !this.gesticulando) this.bronca(m, this.carroPerto);
    // de cara fechada, termina a bronca antes de andar
    const brigando = this.gesticulando && (this.gesto === 'reclamar' || this.gesto === 'xingar');
    if (brigando && !this.liberada) return { vx: 0, vz: 0, rumo: this.olhar ? Math.atan2(this.olhar[0] - this.x, this.olhar[2] - this.z) : null };
    if (this.parada) return this.ficando(dt);
    const t = this.trajeto;
    if (!t) return { vx: 0, vz: 0, rumo: null };
    this.s = t.andado(this.x, this.z, this.s);
    let falta = t.total - this.s;
    if (falta < 0.35) {
      this.trajeto = null;
      return { vx: 0, vz: 0, rumo: null };
    }
    const para = this.naFaixa(dt, m);
    if (para !== null) falta = para - this.s;
    const trecho = t.trecho(this.s + 0.6);
    const olhe = t.em(Math.min(this.s + 1.2, this.s + Math.max(0.05, falta)));
    const lado = this.lado * Math.max(0.1, trecho.meia - 0.32);
    const [ax, az] = [olhe.x + olhe.dz * lado - this.x, olhe.z - olhe.dx * lado - this.z];
    const d = Math.hypot(ax, az) || 1;
    const passo = this.ritmo * (this.distraida ? 0.84 : 1) * (this.liberada && trecho.travessia ? 1.12 : 1);
    const v = Math.min(passo, Math.sqrt(Math.max(0, falta - 0.05) * 2.2));
    const rumo = para !== null && falta < 0.5 ? Math.atan2(olhe.dx, olhe.dz) : null;
    if (falta < 0.12) return { vx: 0, vz: 0, rumo };
    return { vx: (ax / d) * v, vz: (az / d) * v, rumo };
  }

  private ficando(dt: number): { vx: number; vz: number; rumo: number | null } {
    const p = this.parada!;
    p.resta -= dt;
    if (p.resta <= 0) {
      this.parada = null;
      return { vx: 0, vz: 0, rumo: null };
    }
    const [dx, dz] = [p.x - this.x, p.z - this.z];
    const d = Math.hypot(dx, dz);
    if (d < (Math.hypot(this.vx, this.vz) > 0.1 ? 0.12 : 0.55)) return { vx: 0, vz: 0, rumo: p.rumo };
    const v = Math.min(this.ritmo * 0.8, d * 1.6);
    return { vx: (dx / d) * v, vz: (dz / d) * v, rumo: null };
  }

  /** Beira da faixa: espera a vez, agradece quem parou e reclama de quem parou em cima. Devolve onde parar, ou nulo. */
  private naFaixa(dt: number, m: EmVolta): number | null {
    const t = this.trajeto!;
    const aqui = t.trecho(this.s);
    if (aqui.travessia && this.liberada === aqui.travessia.id) return null;
    const p = t.proximaTravessia(this.s);
    if (!p || p.s0 - this.s > 2.4) return null;
    const { vez, carro } = vezDeAtravessar(p.travessia!, (p.s1 - p.s0) / this.ritmo + 0.4, m.carros);
    this.livreHa = vez === 'livre' ? this.livreHa + dt : 0;
    const chegou = p.s0 - this.s < 0.5;
    this.esperando = chegou ? this.esperando + dt : 0;
    if (chegou) this.olharOsDoisLados(p.travessia!.pontos, carro);
    if (vez === 'parado em cima' && this.esperando > 1.2) {
      if (this.relogio - this.reclamou > 14) this.bronca(m, carro);
      // paciência tem limite: dá a volta no carro
      if (this.esperando > 4) return this.liberar(p.travessia!.id, m);
    }
    if (chegou && this.livreHa > 0.45) return this.liberar(p.travessia!.id, m);
    return p.s0;
  }

  private liberar(id: string, m: EmVolta): null {
    const parou = m.carros.find((c) => velocidade(c) < 1.2 && Math.hypot(c.forma.x - this.x, c.forma.z - this.z) < 11);
    if (parou && this.esperando > 1 && this.agradeceu !== id && this.humor >= -0.2) {
      this.agradeceu = id;
      this.fazer('acenar', 1.6);
      this.olhar = [parou.forma.x, 1.1, parou.forma.z];
      this.olhouAte = this.relogio + 1.6;
      this.humor = 0.8;
      m.avisar('agradeceu', this, parou);
    }
    this.liberada = id;
    this.esperando = 0;
    return null;
  }

  private olharOsDoisLados([a, b]: readonly [V3, V3], carro: CarroVisto | null): void {
    this.olhouAte = this.relogio + 0.4;
    if (carro) return void (this.olhar = [carro.forma.x, 1.05, carro.forma.z]);
    const [dx, dz] = [b[0] - a[0], b[2] - a[2]];
    const l = Math.hypot(dx, dz) || 1;
    const s = Math.sin(this.relogio * 2.4) > 0 ? 1 : -1;
    this.olhar = [(a[0] + b[0]) / 2 - (dz / l) * 14 * s, 1.2, (a[2] + b[2]) / 2 + (dx / l) * 14 * s];
  }

  private decidir(alvo: { vx: number; vz: number }, perigo: boolean, m: EmVolta): { vx: number; vz: number } {
    const quieto = Math.hypot(alvo.vx, alvo.vz) < 0.05;
    const carros = m.carros.filter((c) => Math.hypot(c.forma.x - this.x, c.forma.z - this.z) < 16);
    const vizinhos = [...m.pessoas, ...m.outros].filter((o) => o !== this && Math.hypot(o.x - this.x, o.z - this.z) < 4);
    if (quieto && !perigo && !carros.some((c) => distancia(c.forma, this.x, this.z).d < 1.2)) return { vx: 0, vz: 0 };
    const t = this.trajeto;
    return desviar({
      x: this.x, z: this.z, raio: this.raio, querX: alvo.vx, querZ: alvo.vz, vx: this.quer.vx, vz: this.quer.vz, perigo, aflicao: Math.min(1, this.empacada / 2.5),
      parados: m.parados(this.x, this.z, 5, this.perto), vizinhos, carros,
      fora: (x, z) => {
        if (!t) return 0;
        const s = t.andado(x, z, this.s);
        const e = t.em(s);
        const passa = Math.hypot(x - e.x, z - e.z) - t.trecho(s).meia + 0.2;
        return passa > 0 ? Math.min(2.2, passa * 1.8) : 0;
      },
    });
  }

  private mover(dt: number, perigo: boolean, m: EmVolta): void {
    const [dx, dz] = [this.quer.vx - this.vx, this.quer.vz - this.vz];
    const falta = Math.hypot(dx, dz);
    const muda = Math.min(1, ((perigo ? 12 : 3.6) * dt) / (falta || 1));
    this.vx += dx * muda;
    this.vz += dz * muda;
    this.x += this.vx * dt;
    this.z += this.vz * dt;
    for (const o of [...m.pessoas, ...m.outros]) {
      if (o === this) continue;
      const d = Math.hypot(this.x - o.x, this.z - o.z) || 1e-4;
      const entrou = this.raio + o.raio - 0.04 - d;
      if (entrou > 0) this.empurrar(((this.x - o.x) / d) * entrou * 0.5, ((this.z - o.z) / d) * entrou * 0.5);
    }
    for (const c of m.carros) {
      const p = distancia(c.forma, this.x, this.z);
      if (p.d >= this.raio) continue;
      this.empurrar(p.nx * (this.raio - p.d), p.nz * (this.raio - p.d));
      const bateu = -(this.vx - c.vx) * p.nx - (this.vz - c.vz) * p.nz;
      if (bateu > 0.4) {
        this.vx += p.nx * bateu;
        this.vz += p.nz * bateu;
        if (this.relogio - this.assustou > 2) {
          this.assustar(m, c);
          m.avisar('encostou', this, c);
        }
      }
    }
    // parede, poste e carro parado têm a última palavra
    for (const f of m.parados(this.x, this.z, 1.5, this.perto)) {
      const p = distancia(f, this.x, this.z);
      if (p.d < this.raio) this.empurrar(p.nx * (this.raio - p.d), p.nz * (this.raio - p.d));
    }
  }

  private empurrar(dx: number, dz: number): void {
    this.x += dx;
    this.z += dz;
  }

  private virar(dt: number, alvo: { rumo: number | null }): void {
    const v = Math.hypot(this.vx, this.vz);
    // no susto pula para trás sem dar as costas para o carro
    const pulando = this.gesto === 'susto' && this.gesticulando && this.olhar;
    let quer = this.rumo;
    if (pulando) quer = Math.atan2(this.olhar![0] - this.x, this.olhar![2] - this.z);
    else if (v > 0.22) quer = Math.atan2(this.vx, this.vz);
    else if (alvo.rumo !== null) quer = alvo.rumo;
    const falta = menorAngulo(quer - this.rumo);
    const max = (v > 0.22 ? 5.5 : 3.6) * dt;
    this.rumo = menorAngulo(this.rumo + limitar(falta * Math.min(1, dt * 9), -max, max));
  }

  /** Quem quer andar e não anda troca de lado; se não adiantar, a rotina manda para outro lugar. */
  private contarEmpacada(): void {
    if (!this.trajeto || this.parada || this.esperando || this.gesticulando) {
      this.marco = { s: this.s, t: this.relogio };
      this.empacada = 0;
      return;
    }
    if (this.s > this.marco.s + 0.4) this.marco = { s: this.s, t: this.relogio };
    const antes = this.empacada;
    this.empacada = this.relogio - this.marco.t;
    if (Math.floor(this.empacada / 1.6) > Math.floor(antes / 1.6)) this.lado = this.sorte() * 2 - 1;
  }
}
