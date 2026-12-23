import type { FichaCarro } from '../carros';
import { geometriaDirecao } from '../fisica/direcao';
import { pontas } from '../fisica/forma';
import type { Missao } from '../mapa/missoes';
import { RUA } from '../mapa/rua';

export type Ponto = [x: number, z: number];

/** O jeito de autoescola de entrar na vaga, em medidas do carro escolhido. Serve à guia do jogador, ao minimapa e ao piloto dos testes. */
export interface Manobra {
  raio: number;
  /** Onde parar antes da ré (meio do carro). */
  pare: { x: number; z: number };
  /** Paralela: ângulo em que se solta o volante e quanto se anda reto de ré. */
  angulo: number;
  reto: number;
  /** Ângulo em que a ré termina e começa o acerto para a frente. */
  sobra: number;
  /** Meio do carro certo na vaga. */
  fim: { x: number; z: number };
  /** Caminho do meio do carro, da parada até a vaga. */
  caminho: Ponto[];
}

const GRAU = Math.PI / 180;
/** Do lado do carro da frente até o nosso, na hora de parar ao lado dele. */
const AO_LADO = 0.75;

/** Anda em arco (raio com sinal: positivo vira para +X) ou reto, guardando o caminho. O estado é do eixo traseiro. */
class Lapis {
  readonly pontos: Ponto[] = [];
  constructor(private x: number, private z: number, private rumo: number, private readonly meio: number) {
    this.anotar();
  }

  private anotar(): void {
    this.pontos.push([this.x + Math.sin(this.rumo) * this.meio, this.z + Math.cos(this.rumo) * this.meio]);
  }

  /** `metros` negativo é de ré; `curva` é 1/raio. */
  andar(metros: number, curva: number): void {
    const n = Math.max(1, Math.ceil(Math.abs(metros) / 0.25));
    for (let i = 0; i < n; i++) {
      const d = metros / n;
      const a = this.rumo + (d * curva) / 2;
      this.x += Math.sin(a) * d;
      this.z += Math.cos(a) * d;
      this.rumo += d * curva;
      this.anotar();
    }
  }
}

export function planejar(m: Missao, f: FichaCarro): Manobra {
  const raio = geometriaDirecao(f).raioMinimo;
  const meio = f.entreEixos / 2;
  return m.entrada === 'reta' ? reta(m, raio, meio) : paralela(m, f, raio, meio);
}

function paralela(m: Missao, f: FichaCarro, raio: number, meio: number): Manobra {
  const { frente, traseira } = pontas(f);
  const v = m.vaga;
  const balanco = -traseira - meio;
  const fimX = v.x0 + 0.2 + (f.bitolaTraseira + f.larguraPneu) / 2;
  const x = v.x1 + AO_LADO - 0.35 + f.largura / 2;
  const angulo = 40 * GRAU;
  // o acerto para a frente tem de caber na folga da vaga
  const folga = v.z1 - v.z0 - f.comprimento;
  const sobra = Math.min(14 * GRAU, Math.asin((folga - 0.62) / raio));
  const reto = (x - fimX - 2 * raio * (Math.cos(sobra) - Math.cos(angulo))) / Math.sin(angulo);
  const volta = raio * Math.sin(angulo) + reto * Math.cos(angulo) + raio * (Math.sin(angulo) - Math.sin(sobra));
  const eixoNoFim = v.z0 + 0.22 + balanco * Math.cos(sobra) + (f.largura / 2) * Math.sin(sobra);
  const z = eixoNoFim + volta + meio;
  const l = new Lapis(x, z - meio, 0, meio);
  l.andar(-raio * angulo, -1 / raio);
  l.andar(-reto, 0);
  l.andar(-raio * (angulo - sobra), 1 / raio);
  l.andar(raio * sobra, -1 / raio);
  return { raio, pare: { x, z }, angulo, reto, sobra, fim: { x: fimX, z: (v.z0 + v.z1) / 2 - (frente + traseira) / 2 }, caminho: l.pontos };
}

function reta(m: Missao, raio: number, meio: number): Manobra {
  const v = m.vaga;
  const zVaga = (v.z0 + v.z1) / 2;
  const x = -1;
  const z = zVaga + raio + meio;
  const fimX = (v.x0 + v.x1) / 2;
  const l = new Lapis(x, z - meio, 0, meio);
  l.andar((-raio * Math.PI) / 2, -1 / raio);
  l.andar(-(x - raio - (fimX - meio)), 0);
  return { raio, pare: { x, z }, angulo: Math.PI / 2, reto: 0, sobra: 0, fim: { x: fimX, z: zVaga }, caminho: l.pontos };
}

/** Meio da pista da mão certa, onde o caminho até a vaga corre. */
export const FAIXA_CERTA = -RUA.meiaLargura * 0.3;
