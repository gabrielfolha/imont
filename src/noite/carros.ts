import { DynamicDrawUsage, InstancedBufferAttribute, type InstancedBufferGeometry, type Mesh, type Quaternion, Vector3 } from 'three';
import type { FichaCarro } from '../carros';
import { brilhoComLado } from './brilhos';
import { ATRIBUTOS_RENTE, quadrado } from './mapa-de-luz';
import { relogio } from './relogio';

/** Quantos carros acesos cabem, e quantas luzes cada um tem: no chão, o facho, o freio e a ré; e o clarão de cada farol e de cada lanterna. */
const CARROS = 72;
const [NO_CHAO, CLAROES] = [3, 4];
/** E quantas lâmpadas de semáforo: uma acesa por caixa, dos cruzamentos até 190 m. */
const SEMAFOROS = 160;
const TODOS = CARROS * CLAROES + SEMAFOROS;

/** Quanto cada lâmpada do carro está acesa, de 0 a 1. */
export interface LuzesDoCarro {
  /** O facho pintado no chão. O carro de quem joga tem farol de verdade, e aqui é 0. */
  facho: number;
  farol: number;
  freio: number;
  re: number;
}

/** Das lanternas de um carro do trânsito, de 0 a 1, para a luz que ele joga na rua. */
export function lampadas({ freio, re }: { freio: number; re: number }): LuzesDoCarro {
  const noite = relogio.noite.value;
  return { facho: noite, farol: noite, freio: freio * noite, re: re * noite };
}

/** Metade do comprido e do largo do facho no chão, e do vermelho e do branco atrás. */
const [FACHO, FREIO, RE] = [[14, 5.2], [2.6, 1.9], [3.6, 2.2]] as const;

const atributo = (g: InstancedBufferGeometry, nome: string, n: number, tamanho: number) => {
  const a = new InstancedBufferAttribute(new Float32Array(n * tamanho), tamanho).setUsage(DynamicDrawUsage) as InstancedBufferAttribute;
  g.setAttribute(nome, a);
  return a;
};

/** As luzes dos carros que andam: o que elas jogam no chão e o clarão que se vê de frente e de trás, na rua e nos espelhos. */
export class LuzDosCarros {
  /** Para o mapa de luz. */
  readonly noChao = quadrado();
  private readonly meio = atributo(this.noChao, 'meio', CARROS * NO_CHAO, ATRIBUTOS_RENTE.meio);
  private readonly eixo = atributo(this.noChao, 'eixo', CARROS * NO_CHAO, ATRIBUTOS_RENTE.eixo);
  private readonly brilho = atributo(this.noChao, 'brilho', CARROS * NO_CHAO, ATRIBUTOS_RENTE.brilho);
  private readonly geometria = quadrado();
  private readonly onde = atributo(this.geometria, 'onde', TODOS, 4);
  private readonly lado = atributo(this.geometria, 'lado', TODOS, 3);
  private readonly cor = atributo(this.geometria, 'cor', TODOS, 3);
  readonly clarao: Mesh = brilhoComLado(this.geometria);
  private readonly frente = new Vector3();
  private readonly ao = new Vector3();
  private n = 0;
  private k = 0;
  private carros = 0;

  private chao(x: number, y: number, z: number, sobe: number, dx: number, dz: number, [comprido, largo]: readonly [number, number], r: number, g: number, b: number, forma: number): void {
    const { n } = this;
    this.meio.setXYZW(n, x, y, z, sobe);
    this.eixo.setXYZW(n, dx, dz, comprido, largo);
    this.brilho.setXYZW(n, r, g, b, forma);
    this.n++;
  }

  /** Um carro aceso, de pé em `pos`, no chão embaixo do meio dele. */
  por(pos: Vector3, rot: Quaternion, { comprimento: c, largura: l, altura: h }: Pick<FichaCarro, 'comprimento' | 'largura' | 'altura'>, { facho, farol, freio, re }: LuzesDoCarro): void {
    // carro demais não toma o lugar das lâmpadas de semáforo
    if (this.k + CLAROES > TODOS || this.carros >= CARROS) return;
    this.carros++;
    const { frente, ao } = this;
    frente.set(0, 0, 1).applyQuaternion(rot);
    const deitado = Math.hypot(frente.x, frente.z) || 1;
    const [dx, dz, sobe] = [frente.x / deitado, frente.z / deitado, frente.y / deitado];
    const em = (d: number) => [pos.x + dx * d, pos.y + sobe * d, pos.z + dz * d] as const;
    if (facho > 0) this.chao(...em(c / 2 + FACHO[0] - 0.7), sobe, dx, dz, FACHO, 2.3 * facho, 1.95 * facho, 1.45 * facho, 1);
    if (freio > 0) this.chao(...em(-c / 2 - 1.1), -sobe, -dx, -dz, FREIO, 1.5 * freio, 0.07 * freio, 0.03 * freio, 0);
    if (re > 0) this.chao(...em(-c / 2 - 1.7), -sobe, -dx, -dz, RE, 1.5 * re, 1.5 * re, 1.55 * re, 0);
    for (const s of [-1, 1]) {
      if (farol > 0) this.brilhar(ao.set(s * (l / 2 - 0.3), Math.min(1, h * 0.45), c / 2 - 0.04).applyQuaternion(rot).add(pos), 0.075, dx, frente.y, dz, farol, farol * 0.88, farol * 0.68);
      if (freio > 0) this.brilhar(ao.set(s * (l / 2 - 0.2), Math.min(1.1, h * 0.56), -c / 2 + 0.04).applyQuaternion(rot).add(pos), 0.045, -dx, -frente.y, -dz, 0.75 * freio, 0.03 * freio, 0.015 * freio);
    }
  }

  /** Uma lâmpada de rua que brilha só para o lado de `para`, como a do semáforo. */
  lampada(x: number, y: number, z: number, tamanho: number, para: Vector3, r: number, g: number, b: number): void {
    if (this.k < TODOS) this.brilhar(this.ao.set(x, y, z), tamanho, para.x, para.y, para.z, r, g, b);
  }

  private brilhar(p: Vector3, tamanho: number, dx: number, dy: number, dz: number, r: number, g: number, b: number): void {
    const { k } = this;
    this.onde.setXYZW(k, p.x, p.y, p.z, tamanho);
    this.lado.setXYZ(k, dx, dy, dz);
    this.cor.setXYZ(k, r, g, b);
    this.k++;
  }

  /** Manda para a placa o que foi posto desde a última vez, e começa outra lista. `sempre` desenha mesmo sem nenhum, para o shader ficar pronto. */
  enviar(sempre = false): void {
    this.noChao.instanceCount = this.n;
    this.geometria.instanceCount = this.k;
    this.clarao.visible = sempre || this.k > 0;
    for (const [a, n] of [[this.meio, this.n], [this.eixo, this.n], [this.brilho, this.n], [this.onde, this.k], [this.lado, this.k], [this.cor, this.k]] as const) {
      if (!n) continue;
      a.clearUpdateRanges();
      a.addUpdateRange(0, n * a.itemSize);
      a.needsUpdate = true;
    }
    this.n = this.k = this.carros = 0;
  }
}
