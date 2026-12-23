import { ChaoDosPneus, type ContatoPneu, type MedidaPneu } from '../fisica/chao-pneu';
import type { V3 } from '../fisica/matematica';
import type { MalhaFaixa } from '../mapa/terreno';
import type { Malha } from './malha';

interface Pedaco {
  x0: number;
  z0: number;
  /** Até onde os triângulos vão, em coordenadas da cidade, com folga para o pneu. */
  caixa: [x0: number, x1: number, z0: number, z1: number];
  chao: ChaoDosPneus;
}

/** O chão que os pneus sentem, em pedaços que entram e saem com os blocos da cidade. Cada pedaço guarda os triângulos perto do canto dele. */
export class ChaoEmBlocos {
  private readonly pedacos = new Map<string, Pedaco[]>();

  /** Põe as malhas de chão de um bloco; as posições são relativas a (x0, z0). */
  por(chave: string, malhas: readonly Malha[], x0: number, z0: number): void {
    let [ax, bx, az, bz] = [Infinity, -Infinity, Infinity, -Infinity];
    for (const m of malhas) {
      for (let k = 0; k < m.posicoes.length; k += 3) {
        ax = Math.min(ax, m.posicoes[k]!);
        bx = Math.max(bx, m.posicoes[k]!);
        az = Math.min(az, m.posicoes[k + 2]!);
        bz = Math.max(bz, m.posicoes[k + 2]!);
      }
    }
    // só lê posições e índices: os vetores prontos servem como estão
    const chao = new ChaoDosPneus(malhas as unknown as MalhaFaixa[]);
    const lista = this.pedacos.get(chave) ?? [];
    lista.push({ x0, z0, caixa: [x0 + ax - 1, x0 + bx + 1, z0 + az - 1, z0 + bz + 1], chao });
    this.pedacos.set(chave, lista);
  }

  tirar(chave: string): void {
    this.pedacos.delete(chave);
  }

  contatos(pneu: MedidaPneu, centro: V3, eixo: V3): ContatoPneu[] {
    const saida: ContatoPneu[] = [];
    for (const lista of this.pedacos.values()) {
      for (const p of lista) {
        if (centro[0] < p.caixa[0] || centro[0] > p.caixa[1] || centro[2] < p.caixa[2] || centro[2] > p.caixa[3]) continue;
        for (const c of p.chao.contatos(pneu, [centro[0] - p.x0, centro[1], centro[2] - p.z0], eixo)) saida.push({ ...c, onde: [c.onde[0] + p.x0, c.onde[1], c.onde[2] + p.z0] });
      }
    }
    return saida;
  }
}
