import type { Vida } from '../real/vida';
import type { Pessoa } from '../pessoas/mente/pessoa';
import { CARAS, quemDirige } from '../transito/desenho';
import { sumir } from '../vida/andar';
import type { PessoaDeFora } from './de-fora';
import { DONOS, NA_PESSOA } from './remessa';

/** Segundos para sentar, e para levantar. */
const SENTA = 1.1;
/** Com que pressa quem ficou para trás, por causa de um tombo só daqui, volta ao lugar dele, em m/s; e de mais longe que isto vai de uma vez. */
const [ALCANCA, LONGE] = [2.6, 7] as const;
/** Quem caiu aqui há menos que isto, em segundos, não cai outra vez por conta do outro lado. */
const CAIU = 6;
/** Segundos à espera de quem tem a mesma cara, que ainda anda por aqui, antes de aceitar qualquer um. */
const ESPERA = 2.5;

/** Alguém da rua de um amigo, na rua daqui. */
export interface Figura {
  readonly p: Pessoa;
  /** Em que segundo esteve caída aqui pela última vez, e se lá estava caída na última notícia. */
  caiuEm: number;
  caidaLa: boolean;
  gesto: Pessoa['gesto'];
}

/** Acaba já com o gesto que estivesse fazendo. */
const calar = (p: Pessoa): void => {
  p.fazer('relogio', 0);
  p.gesto = null;
};

const menor = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * A gente da rua dos amigos. São as mesmas pessoas que andam na rua daqui: as que estão de folga emprestam o corpo, e
 * quem precisa continuar por conta própria só segue andando.
 */
export class GenteDeFora {
  readonly todas = new Map<PessoaDeFora, Figura>();
  private readonly emUso = new Set<Pessoa>();
  private readonly espera = new WeakMap<PessoaDeFora, number>();
  private prontos = 0;

  constructor(private readonly vida: Vida) {}

  /** Quem está na rua por conta daqui, com o número de cada um. */
  *daqui(): Iterable<{ cara: number; p: Pessoa }> {
    const { passantes, elenco } = this.vida;
    for (let i = 0; i < passantes.length; i++) if (!this.emUso.has(passantes[i]!)) yield { cara: i, p: passantes[i]! };
    for (let k = 0; k < CARAS; k++) {
      const d = elenco.de(`dono-${k}`);
      if (d) yield { cara: DONOS + k, p: d.p };
    }
  }

  /** Um corpo por vez para quem desce de um carro na rua dos amigos, feito antes de precisar: tecer um inteiro já à vista trava o jogo. */
  aprontar(): void {
    if (this.prontos < CARAS) this.dono(this.prontos++);
  }

  private dono(k: number): Pessoa {
    return this.vida.elenco.criar(`de-fora-${k}`, quemDirige(k)).p;
  }

  /** O corpo de alguém com esta cara; de outro, se a dele está ocupada há tempo demais. */
  private corpo(d: PessoaDeFora, agora: number): Pessoa | null {
    const { cara } = d.ultimo;
    const { passantes } = this.vida;
    if (cara >= DONOS) {
      const p = this.dono(cara - DONOS);
      if (!this.emUso.has(p)) return p;
    }
    const livre = (p: Pessoa | undefined) => p && p.guia === 'fora' && !this.emUso.has(p);
    const mesma = passantes[cara];
    if (livre(mesma)) return mesma!;
    const desde = this.espera.get(d) ?? agora;
    this.espera.set(d, desde);
    return mesma && agora - desde < ESPERA ? null : (passantes.find(livre) ?? null);
  }

  private passante(p: Pessoa): boolean {
    return this.vida.passantes.includes(p);
  }

  /** Uma vez por quadro, para cada um que se vê. */
  mover(d: PessoaDeFora, agora: number, dt: number): void {
    const { vida } = this;
    const { ultimo: u } = d;
    const alvo = d.em(agora);
    let f = this.todas.get(d);
    if (!f) {
      const p = this.corpo(d, agora);
      if (!p) return;
      if (this.passante(p)) vida.missoes.emprestar(p);
      p.largar(alvo.x, alvo.z, alvo.rumo);
      p.guia = 'cena';
      this.emUso.add(p);
      this.todas.set(d, (f = { p, caiuEm: -1e3, caidaLa: false, gesto: null }));
      // quem já estava sentado aparece sentado
      if (u.bits & NA_PESSOA.sentada && u.marcado) p.assento = { x: u.x, z: u.z, y: u.marcado.piso + u.marcado.assento, piso: u.marcado.piso, rumo: u.rumo, u: 1 };
      vida.gente.plantar(p);
    }
    const { p } = f;
    const caida = (u.bits & NA_PESSOA.caida) !== 0;
    // lá alguém o derrubou: aqui ele cai também, uma vez só
    if (caida && !f.caidaLa && !p.caida && agora - f.caiuEm > CAIU) {
      const v = Math.hypot(u.vx, u.vz) || 1;
      p.derrubar({ vx: u.vx, vz: u.vz, nx: u.vx / v, nz: u.vz / v, forca: Math.max(1.5, Math.min(12, v)) }, vida.gente.multidao);
    }
    f.caidaLa = caida;
    if (p.caida) {
      f.caiuEm = agora;
      return;
    }
    // acabou de se levantar: sacode a roupa antes de voltar a andar
    if (agora - f.caiuEm < CAIU && p.gesto === 'limpar' && p.gesticulando) return void (p.guia = 'cena');
    p.guia = 'cena';
    p.manca = Math.max(0, p.manca - dt / 6);
    p.sacolas.E = u.bits & NA_PESSOA.sacolaE ? 1 : 0;
    p.sacolas.D = u.bits & NA_PESSOA.sacolaD ? 1 : 0;
    p.naPista = (u.bits & NA_PESSOA.naPista) !== 0;
    this.sentar(p, u, dt);
    const [fx, fz] = [alvo.x - p.x, alvo.z - p.z];
    const falta = Math.hypot(fx, fz);
    const anda = d.calado(agora) || caida ? 0 : 1;
    const passo = (Math.hypot(u.vx, u.vz) + ALCANCA) * dt;
    const vai = falta > LONGE ? 1 : Math.min(1, passo / (falta || 1));
    p.x += fx * vai;
    p.z += fz * vai;
    // quem corre atrás do lugar dele mexe as pernas
    const atras = falta > passo && falta <= LONGE;
    p.vx = atras ? (fx / falta) * ALCANCA : u.vx * anda;
    p.vz = atras ? (fz / falta) * ALCANCA : u.vz * anda;
    p.rumo = menor(p.rumo + menor(alvo.rumo - p.rumo) * Math.min(1, dt * 9));
    if (falta > LONGE) vida.gente.plantar(p);
    Object.assign(p.antes, { x: p.x, z: p.z, rumo: p.rumo });
    this.gesticular(f, u.gesto);
  }

  private sentar(p: Pessoa, u: PessoaDeFora['ultimo'], dt: number): void {
    const { marcado: m } = u;
    if (u.bits & NA_PESSOA.sentada && m) {
      const { x, z, rumo } = u;
      p.assento ??= { x, z, y: m.piso + m.assento, piso: m.piso, rumo, u: 0 };
      p.assento.u = Math.min(1, p.assento.u + dt / SENTA);
    } else if (p.assento && (p.assento.u -= dt / SENTA) <= 0) p.assento = null;
    p.piso = m?.piso ?? null;
  }

  private gesticular(f: Figura, gesto: Pessoa['gesto']): void {
    const { p } = f;
    if (gesto === f.gesto && (gesto === null || p.gesticulando)) return;
    f.gesto = gesto;
    if (gesto) p.fazer(gesto, 600);
    else calar(p);
  }

  /** Quem o simulava não o tem mais. `aVista`: segue por conta daqui; senão, some. */
  soltar(d: PessoaDeFora, aVista: boolean): void {
    const f = this.todas.get(d);
    if (!f) return;
    this.todas.delete(d);
    const { p } = f;
    this.emUso.delete(p);
    if (!p.caida) calar(p);
    p.assento = null;
    if (!this.passante(p)) return sumir(p);
    // caído, ele se levanta e segue a vida daqui
    if (aVista || p.caida) this.vida.missoes.seguirDaqui(p);
    else this.vida.missoes.aguardar(p);
  }

  largarTudo(): void {
    for (const d of [...this.todas.keys()]) this.soltar(d, true);
  }
}
