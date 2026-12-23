import type { Scene } from 'three';
import type { Carro } from '../fisica/carro';
import { rumoDe } from '../fisica/matematica';
import { paradaDe } from '../jogo/posto';
import type { Parada } from '../marcos/tipos';
import { UNIFORMES } from '../pessoas/aparencia';
import { Ator, type CarroDoAtor } from '../pessoas/ator';
import type { Vizinho } from '../pessoas/mente/desvio';

/** Só existe com o jogador a esta distância da bomba, em metros, e some um pouco depois. */
const PERTO = 60;
const LONGE = 75;
/** As duas bombas da mesma ilha estão a menos que isto uma da outra (m). */
const MESMA_ILHA = 4;
/** Onde ele espera: atrás da ilha, fora da faixa dos carros. */
const [NA_ILHA, ATRAS] = [1.7, 3.4];
/** Atendendo, fica ao lado da lataria. */
const DA_LATARIA = 0.4;
/** Carro mais rápido que isto (m/s) ainda não parou. */
const PARADO = 0.4;

interface Ponto {
  x: number;
  z: number;
}

/** De um ponto da bomba, para que lado fica a ilha, e o lugar em que o frentista espera. */
export function postoDele(p: Parada, paradas: readonly Parada[]): { ilha: Ponto; espera: Ponto } {
  const outra = paradas.find((q) => q !== p && q.tipo === 'abastecer' && Math.hypot(q.x - p.x, q.z - p.z) < MESMA_ILHA);
  const d = outra ? Math.hypot(outra.x - p.x, outra.z - p.z) : 1;
  // sem o par, vale a esquerda de quem para
  const ilha = outra ? { x: (outra.x - p.x) / d, z: (outra.z - p.z) / d } : { x: Math.cos(p.rumo), z: -Math.sin(p.rumo) };
  return { ilha, espera: { x: p.x + ilha.x * NA_ILHA - Math.sin(p.rumo) * ATRAS, z: p.z + ilha.z * NA_ILHA - Math.cos(p.rumo) * ATRAS } };
}

/** A quina do carro parado na bomba em que o frentista encosta: do lado da ilha e na ponta de onde ele vem. */
export function aoLado(p: Parada, ilha: Ponto, carro: Carro): Ponto {
  const { pos, rot } = carro.foto();
  const { largura, comprimento } = carro.ficha;
  const torto = Math.abs(Math.sin(rumoDe(rot) - p.rumo));
  const [meia, metade] = [largura / 2 + torto * (comprimento - largura) / 2 + DA_LATARIA, comprimento / 2 - 0.4];
  return { x: pos[0] + ilha.x * meia - Math.sin(p.rumo) * metade, z: pos[2] + ilha.z * meia - Math.cos(p.rumo) * metade };
}

class Frentista extends Ator {
  private aceno = 0;
  private falava = false;

  constructor(cena: Scene, carro: CarroDoAtor, readonly bomba: Parada, readonly espera: Ponto) {
    super(cena, UNIFORMES.frentista, 77, 0);
    this.assumir(carro, () => []);
    this.porEm(espera.x, espera.z, bomba.rumo, bomba.y + 1.5);
  }

  /** Vai até onde precisa, olha para quem chegou e gesticula enquanto conversa. */
  viver(dt: number, vai: Ponto, olha: Ponto, falando: boolean, gente: readonly Vizinho[]): void {
    const { andante, animador } = this;
    if (Math.hypot(vai.x - andante.x, vai.z - andante.z) > 0.35) andante.irAte(dt, vai.x, vai.z, false, gente);
    else {
      andante.esperar(dt, gente);
      andante.virar(dt, Math.atan2(olha.x - andante.x, olha.z - andante.z), 5);
    }
    animador.olhar = [olha.x, this.pe[1] + 1.4, olha.z];
    this.aceno -= dt;
    if (falando && (!this.falava || this.aceno < 0)) {
      animador.fazer('conversar');
      this.aceno = 4;
    } else if (!falando && this.aceno < 0) {
      animador.fazer('bracos');
      this.aceno = 9;
    }
    this.falava = falando;
  }
}

/** O posto com gente: um frentista na ilha mais perto, que vem até o carro que para na bomba. */
export class Atendimento {
  private quem: Frentista | null = null;

  constructor(private readonly cena: Scene, private readonly carro: () => CarroDoAtor) {}

  /** `jogador` é quem está de pé na rua, se está; `falando` com o painel do posto aberto. */
  atualizar(dt: number, todas: Iterable<Parada>, jogador: Vizinho | null, falando: boolean): void {
    const { partida } = this.carro();
    const { carro } = partida;
    const [cx, , cz] = carro.foto().pos;
    const olha = jogador ?? { x: cx, z: cz };
    const longe = (p: Ponto) => Math.hypot(p.x - olha.x, p.z - olha.z);
    const paradas = [...todas];
    const bombas = paradas.filter((p) => p.tipo === 'abastecer');
    const naBomba = Math.abs(carro.velocidade) < PARADO ? paradaDe(bombas, { x: cx, z: cz }) : null;
    if (this.quem && longe(this.quem.espera) > LONGE) this.tirar();
    if (!this.quem) {
      const perto = bombas.filter((p) => longe(p) < PERTO).sort((a, b) => longe(a) - longe(b))[0];
      if (!perto) return;
      this.quem = new Frentista(this.cena, this.carro(), perto, postoDele(perto, bombas).espera);
    }
    const { quem } = this;
    this.quem.viver(dt, naBomba ? aoLado(naBomba, postoDele(naBomba, bombas).ilha, carro) : quem.espera, olha, falando, jogador ? [jogador] : []);
  }

  desenhar(dt: number): void {
    this.quem?.posar(dt);
  }

  private tirar(): void {
    this.quem?.destruir();
    this.quem = null;
  }
}
