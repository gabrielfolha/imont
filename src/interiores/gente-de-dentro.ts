import type { Scene } from 'three';
import type { JoltModulo } from '../fisica/jolt';
import type { V3 } from '../fisica/matematica';
import type { Lugar3D } from '../mapa/pedaco';
import { levar } from '../mapa/pedaco';
import { UNIFORMES, sortearAparencia } from '../pessoas/aparencia';
import { Ator, type CarroDoAtor } from '../pessoas/ator';
import type { Falante } from '../tela/baloes';
import type { Montagem } from './montar';

/** Quanto o balão fica no ar, em segundos: um tanto fixo e mais um pouco por letra. */
const DURA = { base: 2.2, letra: 0.05 };
/** Longe disto (m) ele não puxa conversa. */
const PERTO = 7;

const ROUPA: Record<string, keyof typeof UNIFORMES> = { mercado: 'mercado', padaria: 'mercado', oficina: 'borracheiro', borracharia: 'borracheiro', lavacar: 'borracheiro' };

/** Quem mora ou trabalha ali: fica no lugar dele, olha para quem entra e tem uma frase na ponta da língua. */
export class GenteDeDentro extends Ator {
  private fala: { texto: string; ate: number } | null = null;
  private ha = 0;
  private gesto = 3;
  private readonly rumo: number;

  constructor(cena: Scene, bordo: CarroDoAtor, m: Montagem, lugar: Lugar3D, casca: readonly JoltModulo.Body[]) {
    const { x, y, z, rumo } = m.gente!;
    const uniforme = ROUPA[m.ramo];
    super(cena, uniforme ? UNIFORMES[uniforme] : sortearAparencia(m.semente), m.semente % 1000, 1);
    this.assumir(bordo, () => []);
    this.andante.caminhante.atravessar(casca);
    const [px, py, pz] = levar(lugar, [x, y, z]);
    this.rumo = rumo + lugar.rumo;
    this.porEm(px, pz, this.rumo, py + 1);
  }

  dizer(texto: string): void {
    this.fala = { texto, ate: this.ha + DURA.base + texto.length * DURA.letra };
    this.animador.fazer('conversar');
    this.gesto = this.ha + 5;
  }

  /** `quem` é onde pisa o jogador, se está ali dentro. */
  viver(dt: number, quem: V3 | null, casca: readonly JoltModulo.Body[]): void {
    this.ha += dt;
    const { andante, animador } = this;
    andante.caminhante.atravessar(casca);
    andante.esperar(dt, []);
    const longe = quem ? Math.hypot(quem[0] - andante.x, quem[2] - andante.z) : 99;
    const visto = longe < PERTO;
    andante.virar(dt, visto ? Math.atan2(quem![0] - andante.x, quem![2] - andante.z) : this.rumo, 3);
    animador.olhar = visto ? [quem![0], quem![1] + 1.5, quem![2]] : null;
    if (this.ha > this.gesto) {
      this.gesto = this.ha + 8 + (this.ha % 3);
      animador.fazer(visto ? 'bracos' : 'relogio');
    }
    if (this.fala && this.ha > this.fala.ate) this.fala = null;
  }

  get falante(): Falante | null {
    if (!this.fala) return null;
    const [x, y, z] = this.animador.armacao.onde('cabeca');
    return { onde: [x, y + 0.26, z], texto: this.fala.texto, bravo: false, zonza: false };
  }
}
