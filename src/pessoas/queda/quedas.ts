import type { Mundo } from '../../fisica/mundo';
import type { V3 } from '../../fisica/matematica';
import type { Animador } from '../anim/animador';
import type { Chao } from '../anim/passos';
import { chaoSob } from '../assento';
import { frase } from '../falas';
import type { Multidao } from '../mente/multidao';
import type { Pessoa } from '../mente/pessoa';
import { Perdidos } from './perdidos';
import { type Rua, Tombo } from './tombo';

/** Longe assim da câmera, ninguém vê o chinelo voltar para o pé. */
const LONGE = 26;

interface Caso {
  tombo: Tombo | null;
  /** Qual pancada este tombo está encenando. */
  pancada: number;
  perdidos: Perdidos;
  sacolas: { E: number; D: number };
}

/** Quem está caído, rolando ou levantando na rua, e o que cada um deixou pelo chão. */
export class Quedas {
  private readonly casos = new Map<Pessoa, Caso>();
  private mundo: Mundo | null = null;

  constructor(private readonly multidao: Multidao, private readonly chao: Chao) {}

  /** Em que mundo as pessoas caem. Quem estava caído no outro fica de pé. */
  trocarMundo(m: Mundo | null): void {
    this.acabar();
    this.mundo = m;
  }

  /** Todo mundo de pé, com os chinelos no pé: a missão recomeçou. */
  acabar(): void {
    for (const [p, c] of this.casos) {
      c.tombo?.destruir();
      c.perdidos.devolver();
      p.sacolas = { ...c.sacolas };
      if (p.caida) p.levantar(this.multidao, 'atropelada');
      p.manca = 0;
    }
    this.casos.clear();
  }

  /** Avança a queda desta pessoa e deixa o corpo resolvido. Devolve falso se ela está de pé. */
  passo(p: Pessoa, a: Animador, dt: number): boolean {
    if (!p.caida) return false;
    const { mundo } = this;
    if (!mundo) {
      p.levantar(this.multidao, 'susto');
      return false;
    }
    let c = this.casos.get(p);
    if (!c) this.casos.set(p, (c = { tombo: null, pancada: 0, perdidos: new Perdidos(a.esqueleto), sacolas: { ...p.sacolas } }));
    if (!c.tombo || c.pancada !== p.pancadas) {
      c.tombo?.destruir();
      const { multidao } = this;
      const chao: Chao = (x, z) => chaoSob(this.chao, p.piso, x, z);
      const rua: Rua = {
        mundo, chao,
        get carros() {
          return multidao.carros;
        },
        parados: (x, z, r, s) => multidao.parados(x, z, r, s),
      };
      c.tombo = new Tombo(p, a, c.perdidos, rua, p.caida);
      c.pancada = p.pancadas;
    }
    const { tombo } = c;
    if (tombo.reclamando && p.gesto !== 'reclamar') {
      p.gesto = 'reclamar';
      p.dizer(frase('sentada', p.sorte));
    }
    const dePe = tombo.passo(dt);
    p.vulneravel = tombo.vulneravel;
    if (dePe) {
      tombo.destruir();
      c.tombo = null;
      a.colocar({ x: p.x, y: chaoSob(this.chao, p.piso, p.x, p.z), z: p.z, rumo: p.rumo, vx: 0, vz: 0 });
      const perdeu = (['chineloE', 'chineloD'] as const).some((n) => c.perdidos.perdeu(n));
      p.levantar(this.multidao, perdeu && p.sorte() < 0.5 ? 'descalca' : c.perdidos.perdeu('sacolaE') && p.sorte() < 0.6 ? 'sacola' : 'atropelada');
    }
    return !dePe;
  }

  /** As coisas perdidas ficam onde caíram até a câmera ir embora. Chamar com o corpo já resolvido; devolve até onde o desenho vai, a partir de `centro`. */
  coisas(p: Pessoa, a: Animador, dt: number, olho: V3, centro: V3): number {
    const c = this.casos.get(p);
    if (!c?.perdidos.tem) return 0;
    c.perdidos.passo(dt);
    if (!c.tombo && !p.caida && c.perdidos.longeDe(olho) > LONGE && Math.hypot(p.x - olho[0], p.z - olho[2]) > LONGE) {
      c.perdidos.devolver();
      p.sacolas = { ...c.sacolas };
      this.casos.delete(p);
      return 0;
    }
    c.perdidos.aplicar(a.armacao);
    return c.perdidos.alcance(centro);
  }

  tomboDe(p: Pessoa): Tombo | null {
    return this.casos.get(p)?.tombo ?? null;
  }

  /** Tem coisa dela caída por aí: a pose precisa sair em todo quadro. */
  perdeuAlgo(p: Pessoa): boolean {
    return this.casos.get(p)?.perdidos.tem ?? false;
  }
}
