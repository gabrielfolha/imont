import { PORTOES } from '../../lugares/restaurante/medidas';
import type { Pose } from '../../mapa/vaga';
import type { MundoDoTurno } from './mundo';
import type { Sitio } from './sitio';

/** Um risco no chão da rua, em coordenadas do mundo: daqui ninguém passa. `hx` é meia largura, `hz` meia espessura. */
export interface Risco extends Pose {
  hx: number;
  hz: number;
}

const { saida } = PORTOES;
/** O primeiro lugar do risco, antes do portão de saída, e até onde ele pode recuar para cair entre dois carros, em X. */
const [PRIMEIRO, ULTIMO, PASSO] = [saida.x0 - 1.7, saida.x0 - 19, 0.5];
/** Do meio de um carro da rua ao risco, no mínimo, em metros. */
const DE_UM_CARRO = 3.2;
/** Até onde (m) da guia se procura o canteiro do meio, e a largura que se segura onde não há canteiro: uma pista. */
const [LARGA, UMA_PISTA] = [9, 3.4];
/** O trecho diante do portão que o carro ocupa para sair, em X, e até onde da guia, em metros. */
const BOCA = { x0: saida.x0 - 1.5, x1: saida.x1 + 5, fundo: 4.4 };
/** Depois que ele passou, segundos até soltar a fila. */
const SOLTA = 1.2;

const larguras = new WeakMap<Sitio, number>();
/** Metros de rua, da guia ao canteiro: é o que há para segurar. */
function largura(s: Sitio): number {
  let l = larguras.get(s);
  if (l === undefined) {
    l = UMA_PISTA;
    for (let m = 1; m <= LARGA; m += 0.25) {
      if (s.rodavel(PRIMEIRO, -s.frente.guia - m)) continue;
      l = Math.max(2, m);
      break;
    }
    larguras.set(s, l);
  }
  return l;
}

/**
 * Na avenida a fila do sinal fecha o portão. Quando o manobrista vem saindo com um carro, alguém da casa põe a mão para a
 * frente: quem vem vindo para antes da guia rebaixada, a fila que já estava ali anda e abre o caminho.
 */
export class FilaDaRua {
  risco: Risco | null = null;
  /** Ainda há carro da rua na boca do portão. */
  fechada = false;
  private ha = 0;

  constructor(private readonly sitio: Sitio) {}

  /** Um quadro. `saindo`: ele está ao volante, a caminho da rua ou já nela. */
  passo(dt: number, { naRua }: Pick<MundoDoTurno, 'naRua'>, saindo: boolean): void {
    if (!naRua) return;
    this.ha = saindo ? 0 : this.ha + dt;
    if (this.ha > SOLTA) {
      this.risco = null;
      this.fechada = false;
      return;
    }
    const { sitio } = this;
    const { guia } = sitio.frente;
    const larga = largura(sitio);
    const nela = naRua.map((p) => sitio.trazer(p)).filter((p) => p.z < -guia + 0.5 && p.z > -guia - larga - 1);
    this.fechada = nela.some((p) => p.x > BOCA.x0 - 2 && p.x < BOCA.x1 + 2 && p.z > -guia - BOCA.fundo);
    if (this.risco) return;
    for (let x = PRIMEIRO; x >= ULTIMO; x -= PASSO) {
      if (nela.some((p) => Math.abs(p.x - x) < DE_UM_CARRO)) continue;
      this.risco = { ...sitio.levar({ x, z: -guia - larga / 2, rumo: Math.PI / 2 }), hx: larga / 2 - 0.2, hz: 0.15 };
      return;
    }
  }
}
