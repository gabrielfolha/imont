import type { PecaCrua } from '../marcos/bloco';
import { CHEIO } from '../marcos/pecas';

/** Uma luz de comércio que cai no chão da frente: vitrine, lâmpada de marquise, forro de posto, lampião de praça. */
export interface LuzDeLoja {
  x: number;
  /** A altura do chão que ela ilumina. */
  y: number;
  z: number;
  /** Para onde a loja olha. */
  dx: number;
  dz: number;
  /** Metade do comprido, para a rua, e do largo, em metros. */
  comprido: number;
  largo: number;
  cor: readonly [number, number, number];
  /** A que altura do chão a lâmpada brilha para quem olha: só a do lampião, que fica à vista em cima de um poste. */
  alto?: number;
  /** O minuto do dia em que apaga, como em `apagaEm`. */
  apaga: number;
}

/** Luz de vitrine e de lâmpada, já com a força. */
const [VITRINE, LAMPADA] = [[1.15, 1.02, 0.84], [1.05, 0.93, 0.74]] as const;
/** Brilho de letreiro a partir do qual ele é uma lâmpada, e quanto o recorte dela pode diferir do pedaço branco da folha. */
const [E_LAMPADA, IGUAL] = [1.15, 1e-4];
/** Do pé da chapa acesa do lampião ao meio da lanterna. */
const LANTERNA = 0.2;

/** Que lâmpada é, pela largura da peça: a altura dela em cima do chão, até onde chega e a força. */
function tipoDaLampada(largura: number, deitada: boolean): readonly [altura: number, raio: number, forca: number] {
  if (!deitada) return [3.5, 9, 1.5];
  if (largura < 0.22) return [4.5, 9, 1.6];
  if (largura >= 0.8) return [5, 6.5, 1.5];
  return largura > 0.65 ? [5.4, 9, 2] : [2.9, 3.6, 0.85];
}

/** As luzes que os comércios e as praças de um bloco jogam no chão, tiradas das peças prontas dele. (x0, z0) é o canto do bloco. */
export function luzesDasPecas(pecas: readonly PecaCrua[], x0: number, z0: number): LuzDeLoja[] {
  const saida: LuzDeLoja[] = [];
  for (const p of pecas) {
    if (p.classe !== 'vitrine' && p.classe !== 'letras') continue;
    const [pos, nor, uv, cor, dados] = ['position', 'normal', 'uv', 'color', 'dados'].map((n) => p.atributos.find((a) => a.nome === n)!.vetor) as [Float32Array, Float32Array, Float32Array, Float32Array, Float32Array];
    for (let v = 0; v * 3 < pos.length; v += 4) {
      const no = (k: number) => [pos[(v + k) * 3]!, pos[(v + k) * 3 + 1]!, pos[(v + k) * 3 + 2]!] as const;
      const [a, b, c] = [no(0), no(1), no(2)];
      const [mx, mz, l] = [(a[0] + b[0]) / 2, (a[2] + b[2]) / 2, Math.hypot(b[0] - a[0], b[2] - a[2])];
      const [nx, ny, nz] = [nor[v * 3]!, nor[v * 3 + 1]!, nor[v * 3 + 2]!];
      if (p.classe === 'vitrine') {
        if (l < 0.6) continue;
        const forca = cor[v * 3]! * Math.min(1, (c[1] - a[1]) / 2.2);
        saida.push({ x: x0 + mx + nx * 1.9, y: a[1], z: z0 + mz + nz * 1.9, dx: nx, dz: nz, comprido: 4, largo: l / 2 + 1.7, cor: VITRINE.map((k) => k * forca) as [number, number, number], apaga: cor[v * 3 + 2]! });
        continue;
      }
      if (dados[v * 4]! < E_LAMPADA || Math.abs(uv[v * 2]! - CHEIO.u0) > IGUAL || Math.abs(uv[v * 2 + 1]! - CHEIO.v0) > IGUAL) continue;
      const [x, z] = [x0 + (a[0] + c[0]) / 2, z0 + (a[2] + c[2]) / 2];
      const antes = saida.at(-1);
      // o lampião de praça são duas chapas cruzadas no mesmo lugar
      if (antes && Math.hypot(antes.x - x, antes.z - z) < 0.2) continue;
      const [altura, raio, forca] = tipoDaLampada(l, Math.abs(ny) > 0.5);
      const luz: LuzDeLoja = { x, y: a[1] - altura, z, dx: 0, dz: 1, comprido: raio, largo: raio, cor: LAMPADA.map((k) => k * forca) as [number, number, number], apaga: dados[v * 4 + 1]! };
      if (Math.abs(ny) < 0.5) luz.alto = altura + LANTERNA;
      saida.push(luz);
    }
  }
  return saida;
}

/** As luzes de comércio dos blocos carregados. */
export class LuzesDasLojas {
  private readonly blocos = new Map<string, LuzDeLoja[]>();
  /** Muda quando um bloco entra, sai ou ganha os detalhes. */
  versao = 0;

  por(bloco: string, pecas: readonly PecaCrua[], x0: number, z0: number): void {
    this.blocos.set(bloco, luzesDasPecas(pecas, x0, z0));
    this.versao++;
  }

  /** Luzes que não vêm de peças de bloco. */
  fixas(nome: string, luzes: LuzDeLoja[]): void {
    this.blocos.set(nome, luzes);
    this.versao++;
  }

  tirar(bloco: string): void {
    if (this.blocos.delete(bloco)) this.versao++;
  }

  *todas(): Iterable<LuzDeLoja> {
    for (const b of this.blocos.values()) yield* b;
  }
}

