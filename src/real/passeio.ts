import type { FichaCarro } from '../carros';
import { Carro, type FotoCarro, misturarFotos } from '../fisica/carro';
import type { Jolt } from '../fisica/jolt';
import { type V3, emVolta } from '../fisica/matematica';
import { Mundo } from '../fisica/mundo';
import type { Ajustes } from '../jogo/ajustes';
import { Cambio, type ModoCambio } from '../jogo/cambio';
import { type ComandoCompleto, PASSO } from '../jogo/partida';
import { Pedais } from '../jogo/pedais';
import { Setas } from '../jogo/setas';

/**
 * Dirigir à vontade pela cidade: a mesma física, câmbio, pedais e setas das missões, sem vaga nem nota.
 * Tem os campos que o painel, o som e as luzes leem de uma missão, para servir no lugar dela.
 */
export class Passeio {
  readonly mundo: Mundo;
  carro: Carro;
  readonly pedais = new Pedais();
  readonly setas = new Setas();
  cambio: Cambio;
  readonly missao = { nome: 'Cidade', instrucao: 'Dirija à vontade.' };
  tempo = 0;
  toques = 0;
  /** Chamado ao fim de cada passo da física, com os contatos dele ainda à mão. */
  aoPassar: (dt: number) => void = () => undefined;
  private sobra = 0;
  private antes: FotoCarro;
  private agora: FotoCarro;

  constructor(J: Jolt, public ficha: FichaCarro, public ajustes: Ajustes, modo: ModoCambio, retrovisores?: V3[]) {
    this.mundo = new Mundo(J, [], []);
    this.carro = new Carro(this.mundo, ficha, [0, 400, 0], [0, 0, 0, 1], retrovisores);
    this.cambio = new Cambio(modo, ficha.transmissao);
    this.antes = this.agora = this.carro.foto();
  }

  /** Põe o carro em pé em cima do primeiro chão abaixo de `topo` em (x, z), olhando para `rumo`. Devolve falso se ali ainda não há chão. */
  colocar(x: number, z: number, rumo: number, topo = 600): boolean {
    const y = this.mundo.alturaAbaixo(x, topo, z, 800);
    if (y === null) return false;
    this.carro.colocar([x, y + 0.12, z], emVolta([0, 1, 0], rumo));
    this.cambio.zerar();
    this.pedais.zerar();
    this.setas.zerar();
    this.sobra = 0;
    this.antes = this.agora = this.carro.foto();
    return true;
  }

  /** O jogador passa para o volante de outro carro deste mundo. */
  assumir(carro: Carro): void {
    this.carro = carro;
    this.ficha = carro.ficha;
    this.cambio = new Cambio(this.cambio.modo, carro.ficha.transmissao);
    this.pedais.zerar();
    this.setas.zerar();
    this.antes = this.agora = carro.foto();
  }

  trocarCambio(modo: ModoCambio): void {
    if (this.cambio.modo !== modo) this.cambio = new Cambio(modo, this.ficha.transmissao);
  }

  /** Avança o tempo real `dt`, em passos fixos. */
  avancar(dt: number, comando: () => ComandoCompleto): void {
    this.sobra += Math.min(dt, 0.1);
    while (this.sobra >= PASSO) {
      this.sobra -= PASSO;
      this.passo(comando());
    }
  }

  passo(c: ComandoCompleto): void {
    const a = this.ajustes;
    const v = this.carro.velocidade;
    const decisao = this.cambio.passo(c, v, PASSO);
    const pes = this.pedais.passo(decisao, c.analogico, c.meioPe, a, PASSO, v);
    this.carro.ajustes = { acelerador: a.forcaAcelerador, freio: a.forcaFreio, marchaLenta: a.marchaLenta, suspensao: a.suspensao };
    this.carro.pedais = { marcha: decisao.marcha, ...pes, freioMao: c.freioMao, volante: c.volante };
    this.carro.aplicarForcas(PASSO);
    this.mundo.passo(PASSO);
    this.antes = this.agora;
    this.agora = this.carro.foto();
    this.setas.passo(this.carro.pedais.volante * this.carro.geometria.volanteMaximo, PASSO);
    this.tempo += PASSO;
    this.aoPassar(PASSO);
  }

  /** Estado para desenhar agora, entre os dois últimos passos. */
  foto(): FotoCarro {
    return misturarFotos(this.antes, this.agora, this.sobra / PASSO);
  }

  get pneus(): { uso: number; guia: boolean } {
    const r = this.carro.rodas;
    return { uso: Math.max(...r.map((x) => (x.uso > 0.97 ? Math.min(1, Math.abs(x.omega * this.ficha.raioRoda - this.carro.velocidade) / 2) : 0))), guia: r.some((x) => x.naGuia) };
  }

  destruir(): void {
    this.mundo.destruir();
  }
}
