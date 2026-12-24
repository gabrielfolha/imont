import { sorteio } from '../../cenario/ruido';
import type { Aparencia } from '../aparencia';
import { Arredor } from './arredor';
import { Curiosos } from './curiosos';
import { type EmVolta, type FarolDePe, Pessoa, type TipoEvento } from './pessoa';
import type { Vizinho } from './desvio';
import { type Estorvos, type Forma2, naAltura } from './plano';
import { Caminhos, type Lugar, type RedeAPe } from './rede';
import type { CarroVisto } from './transito-perto';

export const PASSO_GENTE = 1 / 30;
/** Quantos escolhem caminho no mesmo passo: a conta é grande, e os outros esperam um instante. */
const ESCOLHEM = 2;

export interface EventoGente {
  tipo: TipoEvento;
  quem: Pessoa;
  carro?: CarroVisto;
}

interface Conversa {
  a: Pessoa;
  b: Pessoa;
  resta: number;
  /** Segundos até trocar quem fala. */
  troca: number;
  fala: 0 | 1;
}

/** Quem dá a cada pessoa da rua uma coisa para fazer. */
export interface Missoes {
  passo(dt: number, gente: Iterable<Pessoa>): void;
}

/** Quem passa pela rua por conta própria: escolhe para onde ir, para um pouco, conversa e segue. */
export class Multidao implements EmVolta {
  readonly pessoas: Pessoa[] = [];
  carros: readonly CarroVisto[] = [];
  outros: readonly Vizinho[] = [];
  /** O que aconteceu desde a última vez que alguém leu. */
  readonly eventos: EventoGente[] = [];
  /** Quem quer saber na hora: o som, a missão. */
  readonly ouvintes = new Set<(e: EventoGente) => void>();
  caminhos: Caminhos;
  /** Perto daqui é que a vida acontece (o jogador); nulo espalha pela rede toda. */
  foco: { x: number; z: number; raio: number } | null = null;
  /** Só na cidade: a gente acompanha o foco, sem ninguém ver a mudança. */
  arredor: Arredor | null = null;
  /** Só na cidade: cada um com o seu destino. Sem isto, a gente passeia pela calçada. */
  missoes: Missoes | null = null;
  private readonly sorte: () => number;
  private readonly conversas: Conversa[] = [];
  private readonly folga = new Map<Pessoa, number>();
  private readonly passantes = new Set<Pessoa>();
  /** O farol de pedestre de cada faixa, onde tem. */
  farolDePe: (travessia: string) => FarolDePe | null = () => null;
  private readonly curiosos: Curiosos;
  private sobra = 0;
  private tempo = 0;

  constructor(rede: RedeAPe, private estorvos: Estorvos, private readonly semente: number) {
    this.caminhos = new Caminhos(rede);
    this.sorte = sorteio(semente);
    this.curiosos = new Curiosos(rede, (tipo, quem, carro) => this.avisar(tipo, quem, carro));
  }

  /** Põe a gente para viver em volta do foco, numa rede grande demais para ter gente em toda parte. */
  acompanharFoco(escondido: Arredor['escondido'], aoMudar: Arredor['aoMudar']): Arredor {
    this.arredor = Object.assign(new Arredor(this.caminhos, this.sorte), { escondido, aoMudar });
    return this.arredor;
  }

  /** A gente passa a andar por esta rede. Quem está a caminho segue o que já ia seguindo. */
  trocarRede(caminhos: Caminhos): void {
    this.caminhos = caminhos;
    this.curiosos.trocarRede(caminhos.rede);
    this.arredor?.trocarRede(caminhos);
  }

  /** Os carros parados mudaram de lugar. */
  trocarEstorvos(e: Estorvos): void {
    this.estorvos = e;
  }

  /** O chão de quem anda na rua; com ele, `rente` tira da conta o que está no andar de cima. */
  chao: ((x: number, z: number) => number) | null = null;

  parados(x: number, z: number, raio: number, saida: Forma2[], rente = false): Forma2[] {
    this.estorvos.perto(x, z, raio, saida);
    if (!rente || !this.chao || !saida.some((f) => f.alturas)) return saida;
    const y = this.chao(x, z);
    let n = 0;
    for (const f of saida) if (naAltura(f, y)) saida[n++] = f;
    saida.length = n;
    return saida;
  }

  avisar(tipo: TipoEvento, quem: Pessoa, carro?: CarroVisto): void {
    const e: EventoGente = { tipo, quem, ...(carro ? { carro } : {}) };
    this.eventos.push(e);
    for (const f of this.ouvintes) f(e);
    if (this.eventos.length > 40) this.eventos.shift();
    if (tipo !== 'atropelado') return;
    for (const p of this.pessoas) if (p !== quem && Math.hypot(p.x - quem.x, p.z - quem.z) < 15) p.espantar(quem.x, quem.z);
  }

  /** Põe alguém na rua. Com `rotina`, vive sozinho; sem ela, só obedece. */
  por(aparencia: Aparencia, x: number, z: number, rumo: number, rotina = true): Pessoa {
    const p = new Pessoa(this.pessoas.length, aparencia, x, z, rumo, this.semente * 100 + this.pessoas.length);
    this.pessoas.push(p);
    if (rotina) this.passantes.add(p);
    return p;
  }

  /** Avança o tempo em passos fixos: o mesmo passeio sai igual em qualquer máquina. */
  avancar(dt: number, carros: readonly CarroVisto[]): void {
    this.carros = carros;
    this.sobra += Math.min(dt, 0.25);
    while (this.sobra >= PASSO_GENTE) {
      this.sobra -= PASSO_GENTE;
      this.passo(PASSO_GENTE);
    }
  }

  /** Quanto do próximo passo já passou, em segundos, para desenhar sem tranco. */
  get resto(): number {
    return this.sobra;
  }

  private passo(dt: number): void {
    this.tempo += dt;
    if (this.arredor && this.foco) this.arredor.passo([...this.passantes], this.foco);
    if (this.missoes) this.missoes.passo(dt, this.passantes);
    else {
      let escolhem = ESCOLHEM;
      for (const p of this.passantes) if (escolhem > 0 && this.rotina(p)) escolhem--;
    }
    this.conversar(dt);
    this.curiosos.passo(dt, this.passantes, this.carros);
    for (const p of this.pessoas) p.passo(dt, this);
  }

  /** Um lugar qualquer da calçada, de preferência perto do foco. */
  lugar(p: Pessoa): Lugar {
    const perto = this.foco && this.arredor?.passeios(this.foco);
    const passeios = perto?.lista.length ? perto.lista : this.caminhos.rede.passeios;
    const total = passeios.reduce((s, q) => s + this.caminhos.metros(q.id), 0);
    let melhor: Lugar = { passeio: passeios[0]!.id, metros: 0 };
    let nota = -Infinity;
    for (let i = 0; i < 5; i++) {
      let r = p.sorte() * total;
      const q = passeios.find((e) => (r -= this.caminhos.metros(e.id)) < 0) ?? passeios.at(-1)!;
      const l = this.caminhos.metros(q.id);
      const lugar = { passeio: q.id, metros: Math.min(l - 0.5, 0.5 + p.sorte() * (l - 1)) };
      const e = this.caminhos.ir(lugar, { ...lugar, metros: lugar.metros + 0.1 })!.em(0);
      const longe = this.foco ? Math.hypot(e.x - this.foco.x, e.z - this.foco.z) : 0;
      const perto = Math.hypot(e.x - p.x, e.z - p.z);
      const n = -Math.max(0, longe - (this.foco?.raio ?? 0)) - Math.max(0, 14 - perto) * 2 + p.sorte() * 10;
      if (n > nota) [nota, melhor] = [n, lugar];
    }
    return melhor;
  }

  /** Decide o que esta pessoa faz agora, se não está fazendo nada. Devolve se escolheu um caminho. */
  private rotina(p: Pessoa): boolean {
    if (p.caida || p.parada || (p.trajeto && p.empacada < 8)) return false;
    const chegou = !p.trajeto && p.destino;
    if (chegou && p.sorte() < 0.7) {
      p.destino = null;
      p.distraida = false;
      const u = p.sorte();
      const o = u < 0.4 ? 'celular' : u < 0.52 ? 'bracos' : u < 0.64 ? 'cintura' : null;
      p.ficar(4 + p.sorte() * 11, o, p.rumo + (p.sorte() - 0.5) * 2.4);
      if (!o) p.fazer(p.sorte() < 0.5 ? 'relogio' : 'cocar');
      return false;
    }
    if (!this.caminhos.rede.passeios.length) {
      p.ficar(5);
      return false;
    }
    p.destino = this.lugar(p);
    // cada um no seu canto da calçada: parado no meio atrapalha quem passa
    p.lado = (p.sorte() < 0.5 ? -1 : 1) * (0.3 + p.sorte() * 0.6);
    p.distraida = p.sorte() < 0.16;
    const t = this.caminhos.ir(this.caminhos.achar(p.x, p.z), p.destino);
    if (t) p.seguir(t);
    else p.ficar(3);
    return true;
  }

  /** Conhecidos que se cruzam param para um dedo de prosa. */
  private conversar(dt: number): void {
    for (let i = this.conversas.length - 1; i >= 0; i--) {
      const c = this.conversas[i]!;
      c.resta -= dt;
      c.troca -= dt;
      const acabou = c.resta <= 0 || !c.a.parada || !c.b.parada || Math.hypot(c.a.x - c.b.x, c.a.z - c.b.z) > 2.6;
      if (acabou) {
        this.conversas.splice(i, 1);
        for (const p of [c.a, c.b]) {
          p.parada = null;
          p.humor = 0;
          this.folga.set(p, this.tempo + 45);
        }
        if (c.resta <= 0) c.a.fazer('acenar');
        continue;
      }
      if (c.troca <= 0) {
        c.fala = c.fala ? 0 : 1;
        c.troca = 2.5 + this.sorte() * 4;
      }
      [c.a, c.b].forEach((p, k) => {
        const o = k ? c.a : c.b;
        p.parada!.gesto = c.fala === k ? 'conversar' : 'ouvir';
        p.parada!.rumo = Math.atan2(o.x - p.x, o.z - p.z);
        if (!p.olhar) p.olhar = o.cabeca;
      });
    }
    for (const a of this.passantes) {
      if (!this.podeConversar(a)) continue;
      for (const b of this.passantes) {
        if (b.id <= a.id || !this.podeConversar(b) || Math.hypot(a.x - b.x, a.z - b.z) > 1.5) continue;
        if (this.sorte() < 0.35) this.juntar(a, b, 9 + this.sorte() * 14);
        else for (const p of [a, b]) this.folga.set(p, this.tempo + 6);
        break;
      }
    }
  }

  private podeConversar(p: Pessoa): boolean {
    return !!p.trajeto && !p.parada && !p.esperando && !p.trajeto.trecho(p.s).travessia && !p.trajeto.trecho(p.s + 1.5).travessia && this.tempo > (this.folga.get(p) ?? 0) && !this.pessoas.some((o) => o.par === p);
  }

  /** Onde os dois param: do lado da calçada em que já estão, para sobrar passagem. */
  private encostarNoCanto(a: Pessoa, b: Pessoa): [[number, number], [number, number]] | null {
    if (!a.trajeto) return null;
    const e = a.trajeto.em(a.s);
    const meia = a.trajeto.trecho(a.s).meia;
    const de = (p: Pessoa) => (p.x - e.x) * e.dz - (p.z - e.z) * e.dx;
    const lado = Math.sign(de(a) + de(b)) * (meia - 0.4);
    const frente = Math.sign((b.x - a.x) * e.dx + (b.z - a.z) * e.dz) || 1;
    const em = (f: number): [number, number] => [e.x + e.dz * lado + e.dx * f, e.z - e.dx * lado + e.dz * f];
    return [em(0), em(0.95 * frente)];
  }

  /** Põe duas pessoas para conversar onde estão. */
  juntar(a: Pessoa, b: Pessoa, segundos: number): void {
    const canto = this.encostarNoCanto(a, b);
    for (const p of [a, b]) {
      p.ficar(segundos + 1);
      if (canto) [p.parada!.x, p.parada!.z] = p === a ? canto[0] : canto[1];
      p.distraida = false;
      p.humor = 0.5;
    }
    this.conversas.push({ a, b, resta: segundos, troca: 3, fala: 0 });
  }
}
