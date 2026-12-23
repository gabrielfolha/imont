import type { FichaCarro } from '../carros';
import type { Carro, FotoCarro } from '../fisica/carro';
import { Estacionados } from '../fisica/estacionados';
import { type CarroDaRua, Frota, type NovoCarro, type ObjetoCarro } from '../fisica/frota';
import type { Jolt } from '../fisica/jolt';
import { type Quat, type V3, emVolta } from '../fisica/matematica';
import { Mundo } from '../fisica/mundo';
import type { PisoEm } from '../fisica/pisos';
import type { Ajustes } from '../jogo/ajustes';
import { Cambio, type EscolhaCambio, PE_NO_FREIO, modoDe } from '../jogo/cambio';
import { type ComandoCompleto, type ComandosDeixados, DO_JOGADOR, PASSO, type Partida } from '../jogo/partida';
import { Pedais } from '../jogo/pedais';
import { Setas } from '../jogo/setas';
import { Quebra } from '../quebra/quebra';

/** O documento do carro do jogador, seja qual for o da garagem: ele chega sempre como o mesmo carro. */
const DOCUMENTO = 0;

/** O que o painel, o som e as luzes leem de uma missão. O compilador cobra daqui o que eles passarem a ler. */
type NaTela = Pick<Partida, 'carro' | 'ficha' | 'pedais' | 'setas' | 'cambio' | 'pneus' | 'dirigindo' | 'resistindo' | 'tempo' | 'toques'>;

/**
 * Dirigir à vontade pela cidade: a mesma física, câmbio, pedais e setas das missões, sem vaga nem nota.
 * Tem os campos que o painel, o som e as luzes leem de uma missão, para servir no lugar dela.
 */
export class Passeio implements NaTela {
  readonly mundo: Mundo;
  /** O que se derruba na rua: qualquer carro que esteja na física derruba. */
  readonly quebra: Quebra;
  /** O chão debaixo de um ponto, no andar de `y`: nada do que caiu afunda nele. */
  chaoDe: (x: number, z: number, y: number) => number | null = (x, z, y) => this.mundo.alturaAbaixo(x, y + 3, z);
  /** Todos os carros da cidade que estão na física, com o do jogador junto. */
  readonly frota: Frota;
  /** O carro em que o jogador está ou de que acabou de sair. */
  dele: CarroDaRua;
  /** Os carros parados na guia: viram de verdade quando o jogador chega perto. */
  readonly estacionados: Estacionados;
  /** Um carro parado saiu da física: some da tela também. */
  aoTirar: (c: CarroDaRua) => void = () => undefined;
  /** O chão debaixo de cada roda, de qualquer carro. */
  pisoEm: PisoEm = () => 'asfalto';
  /** Já há chão na física neste ponto? Carro parado não chega nem fica onde não há. */
  firme: (x: number, z: number) => boolean = () => true;
  readonly pedais = new Pedais();
  readonly setas = new Setas();
  cambio: Cambio;
  readonly missao = { nome: 'Cidade', instrucao: 'Dirija à vontade.' };
  /** Há alguém ao volante. Sem ninguém, o motor fica desligado e o carro parado não custa conta. */
  dirigindo = true;
  tempo = 0;
  toques = 0;
  /** Chamado ao fim de cada passo da física, com os contatos dele ainda à mão. */
  aoPassar: (dt: number) => void = () => undefined;
  /** Ele está descendo: o carro ainda está como as mãos dele o deixaram. */
  aoLargar: () => void = () => undefined;
  private sobra = 0;

  constructor(J: Jolt, public ficha: FichaCarro, public ajustes: Ajustes, private escolha: EscolhaCambio, retrovisores?: V3[]) {
    this.mundo = new Mundo(J, [], []);
    this.quebra = new Quebra(this.mundo, (x, z, y = 0) => this.chaoDe(x, z, y) ?? -Infinity);
    this.frota = new Frota(this.mundo, [], 2, (x, z) => this.pisoEm(x, z));
    this.dele = this.nascer(ficha, [0, 400, 0], [0, 0, 0, 1], retrovisores);
    this.estacionados = new Estacionados(this, (x, z) => this.firme(x, z));
    this.cambio = this.cambioDe(ficha);
  }

  get carro(): Carro {
    return this.dele.carro;
  }

  /** O que as lanternas de trás contam a quem vem atrás. O alerta diz que ele vai parar, mas não para que lado. */
  get luzes(): { re: boolean; seta: -1 | 0 | 1; alerta: boolean } {
    const { lado, alerta } = this.setas;
    return { re: this.dirigindo && this.cambio.marcha === 'R', seta: lado === 'esquerda' ? 1 : lado === 'direita' ? -1 : 0, alerta };
  }

  chegar(o: ObjetoCarro, novo?: NovoCarro): CarroDaRua {
    return this.frota.por(o, novo);
  }

  tirar(c: CarroDaRua): void {
    this.frota.tirar(c);
    this.aoTirar(c);
  }

  andou(c: CarroDaRua): number {
    return this.frota.andou(c);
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
    this.prender();
    this.frota.saltar(this.dele);
    return true;
  }

  /** O carro escolhido na garagem entra no lugar do que estava na rua. */
  trocarCarro(ficha: FichaCarro, retrovisores?: V3[]): void {
    const velho = this.dele;
    const { pos, rot } = velho.carro.foto();
    this.tirar(velho);
    // um palmo acima, para um carro mais baixo ou mais alto assentar sozinho
    this.dele = this.nascer(ficha, [pos[0], pos[1] + 0.12, pos[2]], rot, retrovisores);
    this.ficha = ficha;
    this.cambio = this.cambioDe(ficha);
    this.pedais.zerar();
    this.setas.zerar();
    this.prender();
  }

  /** Carro sem ninguém não pode ir embora só por ter sido posto noutro lugar. */
  private prender(): void {
    const { carro, ficha } = this;
    if (!this.dirigindo) carro.pedais = { ...carro.pedais, marcha: ficha.transmissao.tipo === 'manual' ? '1' : 'P', freioMao: 1 };
  }

  /** Desce do carro. Ele fica onde está e como está: marcha, freio de mão, volante, pneus e lataria. */
  largar(): void {
    if (!this.dirigindo) return;
    this.aoLargar();
    const { carro } = this;
    carro.pedais = { ...carro.pedais, marcha: this.cambio.marcha, acelerador: 0, freio: 0 };
    carro.ocupado = false;
    carro.trem.zerar();
    this.pedais.zerar();
    // o pisca-alerta continua com a chave desligada; a seta, não
    if (!this.setas.alerta) this.setas.zerar();
    this.dirigindo = false;
  }

  /** A pé, vai entrar neste carro. Ele ainda está como o dono deixou. */
  escolher(quem: CarroDaRua): void {
    this.largar();
    if (quem === this.dele) return;
    this.setas.zerar();
    this.dele = quem;
    this.ficha = quem.carro.ficha;
    this.mundo.dirigido = quem.carro;
  }

  /** Senta ao volante. Devolve os comandos como estavam neste carro. */
  assumir(): ComandosDeixados {
    const { carro } = this;
    const { marcha, volante, freioMao } = carro.pedais;
    this.dirigindo = true;
    carro.trem.zerar();
    carro.ocupado = true;
    carro.acordar();
    this.cambio = this.cambioDe(this.ficha);
    this.cambio.receber(marcha);
    this.frota.abrirEspelhos(this.dele);
    return { volante, freioMao };
  }

  private nascer(ficha: FichaCarro, pos: V3, rot: Quat, retrovisores?: V3[]): CarroDaRua {
    const c = this.frota.por({ nome: 'carro', forma: { tipo: 'carro', ficha, cor: '#ffffff' }, pos, rot }, { retrovisores, dono: DO_JOGADOR, documento: DOCUMENTO });
    c.carro.ocupado = this.dirigindo;
    this.mundo.dirigido = c.carro;
    return c;
  }

  /** Mudou a escolha nos ajustes, talvez com o carro andando. */
  trocarCambio(escolha: EscolhaCambio): void {
    this.escolha = escolha;
    const novo = this.cambioDe(this.ficha);
    if (novo.modo === this.cambio.modo) return;
    if (this.dirigindo) novo.continuar(this.cambio, this.carro.trem.engatada);
    this.cambio = novo;
  }

  /** O câmbio que este carro tem nas mãos de quem joga. */
  private cambioDe({ transmissao }: FichaCarro): Cambio {
    return new Cambio(modoDe(this.escolha, transmissao), transmissao);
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
    if (this.dirigindo) this.dirigir(c);
    this.frota.passo(PASSO);
    this.quebra.passo(PASSO);
    this.setas.passo(this.carro.pedais.volante * this.carro.geometria.volanteMaximo, PASSO);
    this.tempo += PASSO;
    this.aoPassar(PASSO);
  }

  private dirigir(c: ComandoCompleto): void {
    const a = this.ajustes;
    const v = this.carro.velocidade;
    const decisao = this.cambio.passo(c, v, PASSO);
    if (this.cambio.peNoFreio) this.pedais.pousarNoFreio(PE_NO_FREIO);
    const pes = this.pedais.passo(decisao, c.analogico, c.meioPe, a, PASSO, v, this.ficha.assistenteFreio);
    this.carro.ajustes = { acelerador: a.forcaAcelerador, freio: a.forcaFreio, marchaLenta: a.marchaLenta, suspensao: a.suspensao };
    this.carro.pedais = { marcha: decisao.marcha, ...pes, freioMao: c.freioMao, volante: c.volante };
  }

  /** Quanto do último passo da física já deve aparecer na tela, de 0 a 1. */
  get entrePassos(): number {
    return this.sobra / PASSO;
  }

  /** Estado para desenhar agora, entre os dois últimos passos. */
  foto(c: CarroDaRua = this.dele): FotoCarro {
    return this.frota.foto(c, this.entrePassos);
  }

  /** Acelerando com o freio de mão puxado. */
  get resistindo(): boolean {
    return this.dirigindo && this.carro.pedais.freioMao > 0.5 && this.pedais.acelerador.valor > 0.12;
  }

  get pneus(): { uso: number; guia: boolean } {
    const r = this.carro.rodas;
    return { uso: Math.max(...r.map((x) => (x.uso > 0.97 ? Math.min(1, Math.abs(x.omega * this.ficha.raioRoda - this.carro.velocidade) / 2) : 0))), guia: r.some((x) => x.naGuia) };
  }

  destruir(): void {
    this.quebra.destruir();
    this.mundo.destruir();
  }
}
