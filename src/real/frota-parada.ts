import { Color, Group, Matrix4, Quaternion, Vector3 } from 'three';
import { carregarMeio, geometriaDeLonge, geometriaDoMeio, idsDeLonge } from '../carros/longe';
import type { Objeto } from '../mapa/objetos';
import { CarrosJuntos } from './carros-juntos';

/*
 * Os carros parados na tela, enquanto são só desenho:
 *   longe (mais de 60 m)   a malha de uns 340 triângulos de cada modelo, todos os do bloco num desenho só;
 *   meio (menos de 60 m)   a de uns 2.100 triângulos, todos os da cidade num desenho só.
 * Perto do jogador o carro vira físico de verdade (src/fisica/estacionados.ts) e quem o desenha é o `CarrosNaRua`,
 * com o modelo leve e a placa dele; aqui a cópia some no mesmo quadro (`virar`), e volta quando ele deixa de ser físico.
 */
const MEIO = { entra: 60, sai: 68 };

/** Deixa pronta, atrás da tela de abertura, a malha do meio de todos os carros. */
export async function aquecerFrota(): Promise<void> {
  await carregarMeio();
}

/** Os da distância do meio, de todos os blocos: são poucos, sempre em volta de quem joga. */
export function criarMeio(): CarrosJuntos {
  const meio = new CarrosJuntos(geometriaDoMeio, 64);
  // cada carro é cortado sozinho: o grupo dá a volta em quem joga e está sempre na vista
  meio.malha.frustumCulled = false;
  meio.malha.castShadow = true;
  // um carro entra e sai: vazia, a malha não diz que dados traz em cada ponto, e o shader feito na abertura seria outro, que nem compila
  meio.sair(meio.entrar('hatch91', new Matrix4(), new Color()));
  return meio;
}

type Nivel = 'longe' | 'meio' | 'fisico';
interface Copia {
  id: string;
  cor: Color;
  lugar: Matrix4;
  nivel: Nivel;
  /** O número dele entre os do meio, enquanto está lá. */
  noMeio: number | null;
}

/** Os carros parados de um bloco na tela. */
export class FrotaParada {
  readonly grupo = new Group();
  /** O número de cada carro aqui é o mesmo dele na malha de longe. */
  private readonly copias: Copia[];
  private readonly longe: CarrosJuntos | null = null;

  constructor(carros: readonly Objeto[], private readonly meio: CarrosJuntos) {
    this.copias = carros.map(({ forma, pos, rot }) => ({
      id: forma.tipo === 'carro' && idsDeLonge.includes(forma.ficha.id) ? forma.ficha.id : 'hatch91',
      cor: new Color(forma.tipo === 'carro' ? forma.cor : '#888888'),
      lugar: new Matrix4().compose(new Vector3(...pos), new Quaternion(...rot), new Vector3(1, 1, 1)),
      nivel: 'longe',
      noMeio: null,
    }));
    if (carros.length === 0) return;
    this.longe = new CarrosJuntos(geometriaDeLonge, carros.length, new Set(this.copias.map((c) => c.id)));
    for (const { id, lugar, cor } of this.copias) this.longe.entrar(id, lugar, cor);
    // a sombra só alcança quem está perto, e o bloco inteiro sai ou entra na vista de uma vez
    this.longe.malha.perObjectFrustumCulled = false;
    this.longe.malha.computeBoundingSphere();
    this.grupo.add(this.longe.malha);
  }

  private por(n: number, nivel: Nivel): void {
    const c = this.copias[n]!;
    if (c.nivel === nivel) return;
    c.nivel = nivel;
    this.longe!.malha.setVisibleAt(n, nivel === 'longe');
    if (c.noMeio !== null) this.meio.sair(c.noMeio);
    c.noMeio = nivel === 'meio' ? this.meio.entrar(c.id, c.lugar, c.cor) : null;
  }

  /**
   * O carro de número `n` virou físico (`onde` nulo: quem desenha é outro, a cópia some) ou voltou a ser só desenho,
   * no lugar em que ficou, que pode não ser o da vaga se alguém o empurrou.
   */
  virar(n: number, onde: { pos: readonly [number, number, number]; rot: readonly [number, number, number, number] } | null): void {
    const c = this.copias[n];
    if (!c) return;
    this.por(n, 'fisico');
    if (!onde) return;
    c.lugar.compose(new Vector3(...onde.pos), new Quaternion(...onde.rot), new Vector3(1, 1, 1));
    this.longe!.malha.setMatrixAt(n, c.lugar);
    this.longe!.malha.computeBoundingSphere();
    this.por(n, 'meio');
  }

  /** O carro de número `n` chegou à vaga dele, ou foi embora dela, enquanto ninguém olhava. */
  aparecer(n: number, sim: boolean): void {
    if (this.copias[n]) this.por(n, sim ? 'longe' : 'fisico');
  }

  /** Acerta, vista do ponto (x, z), se cada carro aparece com a malha de longe ou com a do meio. */
  seguir(x: number, z: number): void {
    this.copias.forEach((c, n) => {
      if (c.nivel === 'fisico') return;
      const d = Math.hypot(c.lugar.elements[12]! - x, c.lugar.elements[14]! - z);
      if (c.nivel === 'longe' && d < MEIO.entra) this.por(n, 'meio');
      else if (c.nivel === 'meio' && d > MEIO.sai) this.por(n, 'longe');
    });
  }

  /** Sai da tela e devolve a memória. */
  descartar(): void {
    for (const c of this.copias) if (c.noMeio !== null) this.meio.sair(c.noMeio);
    this.longe?.malha.dispose();
  }
}
