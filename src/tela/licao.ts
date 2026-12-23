import { gravar, ler } from '../jogo/ajustes';
import type { Partida } from '../jogo/partida';

const CHAVE = 'imont.sabe.re';

/** A dica da ré: aparece no começo, volta se a pessoa pisa no S parado esperando andar para trás, e some de vez no primeiro R. */
export class LicaoRe {
  private sabe = ler(CHAVE) === true;
  private freando = true;
  private parado = 0;

  constructor(private readonly avisar: (texto: string, segundos: number) => void) {}

  comecou(): void {
    this.freando = true;
    if (!this.sabe) this.avisar('R engata a ré, W acelera', 6);
  }

  /** Uma vez por quadro, com o carro na mão do jogador. */
  olhar(p: Partida, dt: number): void {
    if (this.sabe) return;
    const freando = p.pedais.freio.valor > 0.05;
    if (freando && !this.freando && this.parado > 0.4) this.avisar('S só freia. R engata a ré, W acelera', 4);
    this.freando = freando;
    this.parado = Math.abs(p.carro.velocidade) < 0.05 ? this.parado + dt : 0;
  }

  aprendeu(): void {
    if (this.sabe) return;
    this.sabe = true;
    gravar(CHAVE, true);
  }
}
