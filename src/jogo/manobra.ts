import type { FichaCarro } from '../carros';
import { geometriaDirecao } from '../fisica/direcao';
import { pontas } from '../fisica/forma';
import type { Missao } from '../mapa/missoes';
import { type Ponto, Via, meioDaVaga, menorAngulo } from './via';

/**
 * O jeito de autoescola de entrar na vaga, em medidas do carro escolhido. Serve à guia do jogador, ao minimapa e ao
 * piloto dos testes. `pare`, `fim` e `borda` estão nas medidas da `via`; `caminho` está no mapa.
 */
export interface Manobra {
  via: Via;
  raio: number;
  /** Onde parar antes da ré (meio do carro). */
  pare: { x: number; z: number };
  /** Paralela: ângulo em que se solta o volante e quanto se anda reto de ré. Reta: quanto o carro gira ao todo. */
  angulo: number;
  reto: number;
  /** Ângulo em que a ré termina e começa o acerto para a frente. */
  sobra: number;
  /** Meio do carro certo na vaga. */
  fim: { x: number; z: number };
  /** Lado da vaga por onde se entra. */
  borda: number;
  /** Caminho do meio do carro, da parada até a vaga. */
  caminho: Ponto[];
}

const GRAU = Math.PI / 180;
/** Do lado do carro da frente até o nosso, na hora de parar ao lado dele. */
const AO_LADO = 0.75;

/** Anda em arco (raio com sinal: positivo vira para +X) ou reto, guardando o caminho. O estado é do eixo traseiro. */
class Lapis {
  readonly pontos: Ponto[] = [];
  constructor(private readonly via: Via, private x: number, private z: number, private rumo: number, private readonly meio: number) {
    this.anotar();
  }

  private anotar(): void {
    this.pontos.push(this.via.noMapa(this.x + Math.sin(this.rumo) * this.meio, this.z + Math.cos(this.rumo) * this.meio));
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
  switch (m.entrada) {
    case 'reta': return reta(m, raio, meio);
    case 'paralela': return paralela(m, f, raio, meio);
    default: return direta(m, raio);
  }
}

function paralela(m: Missao, f: FichaCarro, raio: number, meio: number): Manobra {
  const { frente, traseira } = pontas(f);
  // sem guia, a vaga fica do lado oposto ao que o carro começa
  const aDireita = m.guia ? m.guia === 'direita' : new Via(meioDaVaga(m.vaga), m.rumo, 1).ver(m.inicio.x, m.inicio.z).x > 0;
  const via = new Via(meioDaVaga(m.vaga), m.rumo, aDireita ? 1 : -1);
  const v = via.extensao(m.vaga);
  const balanco = -traseira - meio;
  const fimX = v.x0 + 0.2 + (f.bitolaTraseira + f.larguraPneu) / 2;
  const x = v.x1 + AO_LADO - 0.35 + f.largura / 2;
  const angulo = 40 * GRAU;
  // o acerto para a frente tem de caber na folga da vaga
  const folga = v.z1 - v.z0 - f.comprimento;
  const sobra = Math.min(14 * GRAU, Math.asin(Math.min(1, Math.max(0, folga - 0.62) / raio)));
  const reto = Math.max(0, (x - fimX - 2 * raio * (Math.cos(sobra) - Math.cos(angulo))) / Math.sin(angulo));
  const volta = raio * Math.sin(angulo) + reto * Math.cos(angulo) + raio * (Math.sin(angulo) - Math.sin(sobra));
  const eixoNoFim = v.z0 + 0.22 + balanco * Math.cos(sobra) + (f.largura / 2) * Math.sin(sobra);
  const z = eixoNoFim + volta + meio;
  const l = new Lapis(via, x, z - meio, 0, meio);
  l.andar(-raio * angulo, -1 / raio);
  l.andar(-reto, 0);
  l.andar(-raio * (angulo - sobra), 1 / raio);
  l.andar(raio * sobra, -1 / raio);
  return { via, raio, pare: { x, z }, angulo, reto, sobra, fim: { x: fimX, z: -(frente + traseira) / 2 }, borda: v.x1, caminho: l.pontos };
}

/** De ré, em ângulo: o carro passa da vaga, gira até ficar na linha dela e entra reto. */
function reta(m: Missao, raio: number, meio: number): Manobra {
  const giro = menorAngulo(m.rumo - m.inicio.rumo);
  // quem não começa na rua da vaga chega a ela em ângulo reto
  const daRua = Math.abs(Math.sin(giro)) > 0.5;
  const via = new Via(meioDaVaga(m.vaga), daRua ? m.inicio.rumo : m.rumo - Math.PI / 2, daRua && giro < 0 ? -1 : 1);
  const angulo = daRua ? Math.abs(giro) : Math.PI / 2;
  const [s, c] = [Math.sin(angulo), Math.cos(angulo)];
  const borda = via.extensao(m.vaga).x1;
  const x = Math.max(daRua ? via.ver(m.inicio.x, m.inicio.z).x : borda + 3, raio * (1 - c) - meio * s);
  // ponto da linha da vaga em que o eixo traseiro termina a curva
  const q = (x - raio * (1 - c)) / s;
  const z = q * c + raio * s + meio;
  const l = new Lapis(via, x, z - meio, 0, meio);
  l.andar(-raio * angulo, -1 / raio);
  l.andar(-(q + meio), 0);
  return { via, raio, pare: { x, z }, angulo, reto: 0, sobra: 0, fim: { x: 0, z: 0 }, borda, caminho: l.pontos };
}

/** Sem receita: só leva até o lugar marcado. */
function direta(m: Missao, raio: number): Manobra {
  const via = new Via(meioDaVaga(m.vaga), m.rumo, 1);
  const fim = { x: 0, z: 0 };
  return { via, raio, pare: fim, angulo: 0, reto: 0, sobra: 0, fim, borda: via.extensao(m.vaga).x1, caminho: [] };
}
