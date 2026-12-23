import { noAlto } from '../jogo/turno/lugar';
import type { Plantao } from '../jogo/turno/plantao';
import { ANDAR, LOTE } from '../lugares/restaurante/medidas';
import { VAGAS, type VagaMarcada } from '../lugares/restaurante/vagas';
import { madeiraDoQuadro, repintar, vagas } from './letreiros';

type Tela = CanvasRenderingContext2D;
const [L, A] = [512, 410];
const MARGEM = 26;
const METRO = (L - 2 * MARGEM) / (LOTE.x1 - LOTE.x0);
/** Onde começa a planta de cada andar no quadro: o de cima em cima, como no prédio. */
const PE = { alto: 176, baixo: A - 22 };

/** Meio da vaga no quadro, visto da calçada: o fundo do lote em cima, e a entrada à esquerda. */
function gancho({ id, vaga }: VagaMarcada): [x: number, y: number] {
  const alto = noAlto(vaga.y);
  // na fila comprida do térreo as chaves não cabem uma embaixo da outra: vão em zigue-zague
  const pula = !alto && vaga.x > 12 ? (Number(id) % 2 ? 11 : -11) : 0;
  return [MARGEM + (LOTE.x1 - vaga.x) * METRO + pula, alto ? PE.alto - (vaga.z - ANDAR.z0) * METRO * 0.86 : PE.baixo - vaga.z * METRO * 0.52];
}

function chave(c: Tela, x: number, y: number, cor: string, destaque: string | null): void {
  if (destaque) {
    c.fillStyle = destaque;
    c.fillRect(x - 13, y - 12, 26, 31);
  }
  c.fillStyle = '#d9d3c4';
  c.fillRect(x - 2, y - 11, 4, 8);
  c.fillStyle = cor;
  c.strokeStyle = 'rgba(20, 12, 6, 0.8)';
  c.lineWidth = 2;
  c.beginPath();
  c.roundRect(x - 9, y - 5, 18, 21, 4);
  c.fill();
  c.stroke();
}

/** O que a parede do restaurante conta do turno: que chaves estão penduradas, com a cor do carro, e quantas vagas sobram. */
export class Parede {
  private antes = '';
  private falta = 0;

  /** Um quadro com o jogo andando. */
  atualizar(dt: number, { turno, pendurada, livres, presos, de }: Pick<Plantao, 'turno' | 'pendurada' | 'livres' | 'presos' | 'de'>): void {
    if ((this.falta -= dt) > 0) return;
    this.falta = 0.25;
    const { pedido } = turno;
    const pedida = pedido?.tipo === 'buscar' ? pedido.visita.carro : null;
    const prendem = presos.map((c) => de(c));
    const naVaga = new Map(turno.carros.filter((c) => c.pose && pendurada(c)).map((c) => [turno.onde(c), c]));
    const agora = [pedida?.id, ...prendem.map((c) => c?.id), livres.length, ...[...naVaga].map(([v, c]) => v + c.id)].join();
    if (agora === this.antes) return;
    this.antes = agora;
    repintar('chaves', (c) => {
      madeiraDoQuadro(c);
      c.fillStyle = 'rgba(243, 234, 214, 0.16)';
      c.fillRect(MARGEM - 8, 26, L - 2 * MARGEM + 16, 160);
      c.fillRect(MARGEM - 8, 200, L - 2 * MARGEM + 16, 192);
      for (const v of VAGAS) {
        const [x, y] = gancho(v);
        const dono = naVaga.get(v.id);
        c.fillStyle = '#2c1a0d';
        c.beginPath();
        c.arc(x, y - 9, 3, 0, 6.283);
        c.fill();
        if (dono) chave(c, x, y, dono.cor.cor, dono === pedida ? '#ffd23f' : prendem.includes(dono) ? '#ef6a4c' : null);
      }
    });
    const emCima = livres.filter((v) => v.alto).length;
    repintar('livres', (c) => vagas(c, { emCima, embaixo: livres.length - emCima }));
  }

  apagar(): void {
    repintar('chaves', madeiraDoQuadro);
    repintar('livres', (c) => vagas(c, null));
  }
}
