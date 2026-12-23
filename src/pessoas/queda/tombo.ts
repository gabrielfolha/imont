import type { Mundo } from '../../fisica/mundo';
import { type V3, limitar, soma, vezes } from '../../fisica/matematica';
import type { NomeObjeto } from '../../mapa/objetos';
import type { Animador } from '../anim/animador';
import { type Chao, menorAngulo } from '../anim/passos';
import { deRumo } from '../anim/pose';
import { degrau, mistura } from '../corpo/tecelao';
import { O } from '../esqueleto';
import type { Golpe, Pessoa } from '../mente/pessoa';
import { type Forma2, distancia } from '../mente/plano';
import { type CarroVisto, velocidade } from '../mente/transito-perto';
import { Boneco } from './boneco';
import { type Manobra, RECLAMA_SENTADA, cairSentada, levantar } from './levantar';
import type { Coisa, Perdidos } from './perdidos';
import { Retrato } from './retrato';

/** Velocidade de aproximação (m/s) a partir da qual o empurrão vira tombo e a partir da qual rola pelo capô. */
export const TOMBA = 1.4;
export const ROLA = 3.3;
/** Mais que isto no chão, levanta de qualquer jeito. */
const PACIENCIA = 6;
/** Quem voa passa por cima disto. */
const BAIXOS: ReadonlySet<NomeObjeto> = new Set(['carro', 'lixeira', 'placa', 'poste', 'arvore']);

/** O que a queda precisa saber da rua. */
export interface Rua {
  mundo: Mundo;
  chao: Chao;
  carros: readonly CarroVisto[];
  parados(x: number, z: number, raio: number, saida: Forma2[]): Forma2[];
}

/** Um atropelamento do começo ao fim: da pancada até a pessoa ficar de pé outra vez. Desenho animado: ninguém se machuca. */
export class Tombo {
  fase: 'solto' | 'sentada' | 'levantando' = 'solto';
  private boneco: Boneco | null = null;
  private manobra: Manobra | null = null;
  private readonly retrato = new Retrato();
  private t = 0;
  private quieto = 0;
  /** Força (m/s) da batida no chão neste quadro, para o som. */
  baque = 0;
  private descia = 0;
  private presa = 0;
  /** Lugar para onde sai de baixo do carro, revisto de vez em quando. */
  private fuga: { x: number; z: number; vale: number } | null = null;
  /** Para onde escorrega enquanto levanta, para não ficar de pé dentro da parede. */
  private ajuste = { x: 0, z: 0 };
  private rumo: number;
  private readonly perto: Forma2[] = [];

  constructor(readonly p: Pessoa, private readonly a: Animador, private readonly perdidos: Perdidos, private readonly rua: Rua, g: Golpe) {
    this.rumo = p.rumo;
    const deFrente = Math.abs(menorAngulo(Math.atan2(-g.nx, -g.nz) - p.rumo)) < 1.75;
    this.retrato.tirar(a.pose, a.armacao);
    if (g.forca < ROLA && deFrente) this.sentar(g);
    else this.soltar(g);
  }

  private sentar(g: Golpe): void {
    this.fase = 'sentada';
    this.rumo = Math.atan2(-g.nx, -g.nz);
    this.manobra = cairSentada(this.a.esqueleto, { x: this.p.x + g.nx * 0.12, z: this.p.z + g.nz * 0.12, rumo: this.rumo, chao: this.rua.chao });
    this.desviarDaParede(this.p.x + g.nx * 0.5, this.p.z + g.nz * 0.5);
    if (this.p.sacolas.E + this.p.sacolas.D > 0) this.largar(['sacolaE', 'sacolaD'], [g.nx * 0.6, 0.8, g.nz * 0.6]);
  }

  private soltar(g: Golpe): void {
    const { p, a, rua } = this;
    const voa = degrau(5.5, 10.5, g.forca);
    const v: V3 = [g.vx, 0, g.vz];
    this.boneco = new Boneco(rua.mundo, a.esqueleto, a.armacao, rua.chao);
    // quem é pego de lado sai rodando para o lado
    const fora = (g.nx * g.vz - g.nz * g.vx) / (Math.hypot(g.vx, g.vz) || 1);
    const pancada = {
      v: vezes(v, mistura(1, 0.95, voa)), voa, antes: [p.vx, 0, p.vz] as V3,
      sobe: g.forca < ROLA ? 0.3 : mistura(1.6, 3.1 + Math.min(2.6, (g.forca - 8) * 0.28), voa),
      gira: g.forca < ROLA ? -0.8 : mistura(2.8, limitar(3.5 + g.forca * 0.45, 5, 10), voa),
      torce: -fora * mistura(2, 5, voa) + (p.sorte() - 0.5) * 3 * voa,
    };
    this.boneco.lancar(pancada);
    const coisas: Coisa[] = ['sacolaE', 'sacolaD'];
    if (a.fazendo === 'celular') coisas.push('celular');
    if (g.forca > 5.5) coisas.push('chineloD');
    if (g.forca > 8) coisas.push('chineloE');
    this.largar(coisas, [g.vx * 0.7, 2 + pancada.sobe * 0.7, g.vz * 0.7]);
    a.fazer(null);
  }

  /** Larga o que a pessoa levava, com um empurrão parecido com o dela. */
  private largar(coisas: Coisa[], v: V3): void {
    const { p, a, perdidos, rua } = this;
    const r = () => p.sorte() - 0.5;
    for (const c of coisas) {
      if (c.startsWith('sacola') && p.sacolas[c.at(-1) as 'E' | 'D'] < 0.5) continue;
      if (c.startsWith('chinelo') && p.aparencia.calcado !== 'chinelo') continue;
      perdidos.soltar(rua.mundo, a.armacao, c, [v[0] * (0.8 + r() * 0.6) + r() * 2, v[1] * (0.8 + r() * 0.6), v[2] * (0.8 + r() * 0.6) + r() * 2], [r() * 24, r() * 14, r() * 24]);
      if (c.startsWith('sacola')) p.sacolas[c.at(-1) as 'E' | 'D'] = 0;
    }
  }

  /** Pode ser derrubada outra vez: já está se levantando. */
  get vulneravel(): boolean {
    return this.fase !== 'solto' && this.t > 0.7;
  }

  /** Momento em que está sentada no chão, de mãos livres, reclamando. */
  get reclamando(): boolean {
    return this.fase === 'sentada' && this.t > RECLAMA_SENTADA[0] && this.t < RECLAMA_SENTADA[1];
  }

  /** Vendo estrelas, logo depois de parar no chão. */
  get zonza(): boolean {
    if (this.fase === 'solto') return this.quieto > 0.1;
    return this.fase === 'levantando' ? this.t < 2 : this.t > 0.6 && this.t < 1.5;
  }

  /** Avança e resolve o corpo. Devolve verdadeiro quando a pessoa está de pé. */
  passo(dt: number): boolean {
    this.t += dt;
    return this.boneco ? this.rolar(dt, this.boneco) : this.erguer(dt);
  }

  private rolar(dt: number, b: Boneco): boolean {
    const { p, a, rua } = this;
    const m = b.meio;
    const y = rua.chao(m[0], m[2]);
    const v = b.velocidade;
    this.seguir(m[0], m[2], v[0], v[2]);
    this.barrar(b, m, y, v);
    this.baque = this.t > 0.12 && this.descia < -1.6 && v[1] > this.descia * 0.4 ? -this.descia : 0;
    this.descia = v[1];
    const preso = this.carroEmCima(dt, b, m, y);
    this.quieto = b.rapidez < 0.45 && !preso && m[1] - y < 0.5 ? this.quieto + dt : 0;
    if (this.t > 0.7 && m[1] - y < 0.6 && b.rapidez < 1.6) b.desembolar(dt);
    const base: V3 = [m[0], y, m[2]];
    a.pose.esticar('celular', 0);
    for (const l of ['sacolaE', 'sacolaD'] as const) a.pose.esticar(l, 0);
    b.posar(dt, a.pose, base, this.rumo);
    this.rosto(this.quieto > 0 ? 1 : 0);
    a.armacao.resolver(a.pose, base, deRumo(this.rumo));
    const caiu = this.quieto > 0.35 || (this.t > PACIENCIA && (!preso || this.presa > 3 || this.t > PACIENCIA * 2)) || m[1] < y - 0.6;
    if (caiu) this.comecarALevantar(b, m);
    p.rumo = p.antes.rumo = this.rumo;
    return false;
  }

  /** Muro, casa e grade seguram quem vem voando por cima deles. */
  private barrar(b: Boneco, m: V3, y: number, v: V3): void {
    const anda = Math.hypot(v[0], v[2]);
    if (anda < 1.2) return;
    const dir: V3 = [v[0] / anda, 0, v[2] / anda];
    const ate = 0.35 + anda * 0.05;
    if (this.rua.mundo.livre([m[0], y + 1.1, m[2]], dir, ate, BAIXOS) >= ate) return;
    b.cadaParte((c) => {
      const [x, h, z] = c.v;
      const contra = x * dir[0] + z * dir[2];
      if (contra > 0) c.mover([x - dir[0] * contra * 1.25, h, z - dir[2] * contra * 1.25]);
    });
  }

  /** Embaixo do carro ninguém é esmagado: some do caminho dele e, se ele parar ali, escorrega para fora. */
  private carroEmCima(dt: number, b: Boneco, m: V3, y: number): boolean {
    let preso = false;
    for (const c of this.rua.carros) {
      if (Math.hypot(c.forma.x - m[0], c.forma.z - m[2]) > 7) continue;
      const meio = distancia(c.forma, m[0], m[2]);
      const encosta = meio.d < 0.22;
      preso ||= encosta;
      if (encosta && velocidade(c) < 0.6) this.presa += dt;
      const noCapo = m[1] - y > 0.55;
      const sai = this.presa > 0.7 && meio.d < 0.3 ? this.saida(m, meio, noCapo ? 1.3 : 1.7) : null;
      b.cadaParte((x) => {
        const p = x.p;
        const d = distancia(c.forma, p[0], p[2]).d;
        x.porBaixo(d < 0.04 && p[1] - this.rua.chao(p[0], p[2]) < 0.34);
        if (sai) x.mover([sai[0], noCapo ? Math.max(x.v[1], 0.1) : x.v[1], sai[1]]);
      });
    }
    return preso;
  }

  /** Para onde sair de baixo (ou de cima) do carro: o lado mais perto, e contorna se ali tiver parede. */
  private saida(m: V3, lado: { nx: number; nz: number }, rapidez: number): [number, number] {
    if (!this.fuga || this.t > this.fuga.vale) this.fuga = { ...this.vaga(m[0], m[2]), vale: this.t + 0.3 };
    const [x, z] = [this.fuga.x - m[0], this.fuga.z - m[2]];
    const d = Math.hypot(x, z);
    return d < 0.05 ? [lado.nx * rapidez, lado.nz * rapidez] : [(x / d) * rapidez, (z / d) * rapidez];
  }

  /** O lugar mais perto daqui em que cabe alguém de pé, longe de parede e de carro. */
  private vaga(x: number, z: number): { x: number; z: number } {
    for (let r = 0; r < 2.6; r += 0.12) {
      const n = r === 0 ? 1 : 16;
      for (let i = 0; i < n; i++) {
        const [px, pz] = [x + Math.sin((i / n) * Math.PI * 2) * r, z + Math.cos((i / n) * Math.PI * 2) * r];
        if (this.rua.carros.some((c) => distancia(c.forma, px, pz).d < 0.34)) continue;
        if (this.rua.parados(px, pz, 1, this.perto).some((f) => distancia(f, px, pz).d < 0.42)) continue;
        // do outro lado do muro não vale
        if (r > 0 && this.rua.mundo.livre([x, this.rua.chao(x, z) + 1.1, z], [(px - x) / r, 0, (pz - z) / r], r, BAIXOS) < r) continue;
        return { x: px, z: pz };
      }
    }
    return { x, z };
  }

  private comecarALevantar(b: Boneco, m: V3): void {
    const { a, rua } = this;
    const costas = b.deCostas > -0.05;
    this.retrato.tirar(a.pose, a.armacao);
    // de costas senta olhando para os próprios pés; de bruços empurra o chão olhando para onde a cabeça aponta
    this.rumo = menorAngulo(b.rumoDaCabeca + (costas ? Math.PI : 0));
    b.destruir();
    this.boneco = null;
    this.fase = 'levantando';
    this.t = 0;
    this.manobra = levantar(costas, a.esqueleto, { x: m[0], z: m[2], rumo: this.rumo, chao: rua.chao });
    this.desviarDaParede(m[0], m[2]);
  }

  /** Quanto tem de sair do lugar para caber de pé onde caiu. */
  private desviarDaParede(x0: number, z0: number): void {
    const v = this.vaga(x0, z0);
    this.ajuste = { x: v.x - x0, z: v.z - z0 };
  }

  private erguer(dt: number): boolean {
    const { p, a, rua } = this;
    const m = this.manobra!;
    // cair sentada também faz barulho
    this.baque = this.fase === 'sentada' && this.t >= 0.5 && this.t - dt < 0.5 ? 2.6 : 0;
    const e = m.em(Math.min(this.t, m.dura));
    const u = degrau(0, 0.55, this.t / m.dura);
    const [dx, dz] = [this.ajuste.x * u, this.ajuste.z * u];
    const leva = (v: V3): V3 => [v[0] + dx, v[1] + rua.chao(v[0] + dx, v[2] + dz) - rua.chao(v[0], v[2]), v[2] + dz];
    const corpo = { ...e, quadril: leva(e.quadril), pes: { E: { ...e.pes.E, p: leva(e.pes.E.p) }, D: { ...e.pes.D, p: leva(e.pes.D.p) } }, maos: { E: { ...e.maos.E, p: leva(e.maos.E.p) }, D: { ...e.maos.D, p: leva(e.maos.D.p) } } };
    a.fazer(this.reclamando ? p.gesto : null);
    a.encaixar(dt, corpo);
    const [x, y, z] = corpo.quadril;
    const base: V3 = [x, y - a.esqueleto.lugar[O.quadril]![1], z];
    this.retrato.puxar(a.pose, a.armacao, base, this.rumo, 1 - degrau(0, this.fase === 'sentada' ? 0.16 : 0.75, this.t));
    if (this.fase === 'levantando') this.rosto(1 - degrau(0.3, 1.2, this.t));
    this.seguir(x, z, 0, 0);
    p.rumo = p.antes.rumo = this.rumo;
    return this.t >= m.dura;
  }

  /** Grita no ar e fica zonza no chão, de olhos fechados. */
  private rosto(zonza: number): void {
    const { pose } = this.a;
    const { cabeca } = this.a.esqueleto.medidas;
    if (this.fase !== 'solto' && zonza <= 0) return;
    pose.por('palpebra', [Math.sin((zonza * 1.15 - (1 - zonza) * 0.2) / 2), 0, 0, Math.cos((zonza * 1.15 - (1 - zonza) * 0.2) / 2)]);
    pose.mover('sobrancelha', 0, mistura(0.009, 0.004, zonza) * cabeca, 0);
    pose.esticar('boca', mistura(0.82, 0.9, zonza), mistura(1.05, 0.4, zonza), 1);
    pose.mover('olhos', 0, 0, 0);
  }

  /** A mente e o desenho acompanham o corpo. */
  private seguir(x: number, z: number, vx: number, vz: number): void {
    const { p } = this;
    p.x = p.antes.x = x;
    p.z = p.antes.z = z;
    p.vx = vx;
    p.vz = vz;
  }

  /** Onde a cabeça está, para o balão e as estrelinhas. */
  get cabeca(): V3 {
    return soma(this.a.armacao.onde('cabeca'), [0, 0.12, 0]);
  }

  destruir(): void {
    this.boneco?.destruir();
    this.boneco = null;
  }
}
