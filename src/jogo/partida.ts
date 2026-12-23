import type { FichaCarro } from '../carros';
import { Carro, type FotoCarro, misturarFotos } from '../fisica/carro';
import type { Jolt } from '../fisica/jolt';
import { type V3, limitar, rumoDe } from '../fisica/matematica';
import { type Encosto, Mundo } from '../fisica/mundo';
import type { Missao } from '../mapa/missoes';
import { type Objeto, assentar } from '../mapa/objetos';
import { Quebra } from '../quebra/quebra';
import type { Ajustes } from './ajustes';
import { Sonda } from './arredores';
import { ANGULO_ACEITO, type Encaixe, type Resultado, medir, pontuar } from './avaliacao';
import { Cambio, type Comando, type ModoCambio } from './cambio';
import { type Instrucao, instruir } from './guia';
import { type Lugar, avaliarLugar } from './lugar';
import { type Manobra, planejar } from './manobra';
import { type Palco, escola } from './palco';
import { Pedais } from './pedais';
import { type LadoSeta, Setas } from './setas';

export const PASSO = 1 / 240;
/** Puxar o freio de mão é dizer "fica aqui". Certo na vaga marcada, largar tudo também termina, com calma para quem ainda vai acertar. */
const TEMPO_FREIO_MAO = 0.5;
const TEMPO_LARGADO = 3.5;
/** Encostar de novo no mesmo objeto só conta outro toque depois de desgrudar por este tempo. */
const TEMPO_DESGRUDAR = 0.7;
/** Seta que vale: ligada por pelo menos este tempo antes de o carro entrar na vaga. */
const TEMPO_SETA = 0.8;

export interface ComandoCompleto extends Comando {
  /** Pedais vindos de algo analógico: vão direto, sem encher aos poucos. */
  analogico: boolean;
  meioPe: boolean;
}

/** Quem julga uma missão livre, em que só o resultado importa. Sem juiz, vale a avaliação de vaga da autoescola. */
export interface Juiz {
  /** Chamado a cada passo da física. */
  passo(p: Partida, dt: number): void;
  /** O jogador parou e puxou o freio de mão: é aqui que o carro fica. Uma vez por puxão. */
  ficou(p: Partida): void;
}

/** Uma missão em andamento: física, câmbio, pedais, contagem de toques e avaliação. Não sabe de tela. */
export class Partida {
  readonly carro: Carro;
  readonly pedais = new Pedais();
  readonly setas = new Setas();
  cambio: Cambio;
  readonly missoes: readonly Missao[];
  /** Tudo em que se pode bater, na ordem da física. */
  readonly obstaculos: readonly Objeto[];
  missao: Missao;
  /** O caminho de autoescola até a vaga, para guiar o jogador. */
  manobra: Manobra;
  indice = 0;
  tempo = 0;
  toques = 0;
  manobras = 0;
  encaixe!: Encaixe;
  resultado: Resultado | null = null;
  juiz: Juiz | null = null;
  /** Acabou para quem dirige: o carro segura o freio e não obedece mais. */
  encerrada = false;
  /** Progresso da parada obrigatória da ladeira, de 0 a 1; nulo se a missão não tem. */
  parada: number | null = null;
  recuo: number | null = null;
  /** Deu seta para o lado da vaga antes de entrar nela; nulo nas missões que não pedem. */
  sinalizou: boolean | null = null;
  aoBater: (e: Encosto) => void = () => undefined;
  /** Puxou o freio de mão onde não dá para deixar o carro. */
  aoRecusar: (l: Lugar) => void = () => undefined;
  /** A alavanca do freio de mão subiu (verdadeiro) ou desceu. */
  aoFreioDeMao: (puxou: boolean) => void = () => undefined;
  /** Mede o que há em volta do carro. */
  readonly sonda: Sonda;
  /** O que o carro derruba. Ouça as batidas por aqui. */
  readonly quebra: Quebra;
  /** Os obstáculos como estão agora: sem o que voou, com o que ficou caído. */
  presentes: readonly Objeto[];
  readonly mundo: Mundo;
  private versaoDaRua = 0;
  private readonly contato = new Map<number, number>();
  private relogio = 0;
  private sobra = 0;
  private comecou = false;
  private fim = 0;
  /** Já disse que ali não dá, neste puxão do freio de mão. */
  private recusou = false;
  private maoPuxada = false;
  private volanteAntes = 0;
  /** Pedais como em jogo, e pedais no trackpad: a guia fala a tecla certa. */
  private emJogo = false;
  private dedo = false;
  private sentido = 0;
  private andou = 0;
  private zMaisAlto = 0;
  private comSeta = 0;
  private antes: FotoCarro;
  private agora: FotoCarro;

  constructor(J: Jolt, readonly ficha: FichaCarro, public ajustes: Ajustes, modo: ModoCambio, retrovisores?: V3[], readonly palco: Palco = escola(ficha)) {
    this.missoes = palco.missoes;
    this.missao = this.missoes[0]!;
    this.manobra = planejar(this.missao, ficha);
    const { mapa } = palco;
    this.obstaculos = this.presentes = [...palco.soltos, ...mapa.fixos];
    this.sonda = new Sonda(this.obstaculos, ficha, (x, z) => mapa.altura(x, z, this.agora.pos[1] + 0.3));
    this.mundo = new Mundo(J, mapa.malhas(), [...this.obstaculos]);
    this.quebra = new Quebra(this.mundo, (i) => this.obstaculos[i], mapa.altura);
    this.carro = new Carro(this.mundo, ficha, [0, 1, 0], [0, 0, 0, 1], retrovisores);
    this.carro.pisoEm = mapa.piso;
    this.cambio = new Cambio(modo, ficha.transmissao);
    this.antes = this.agora = this.carro.foto();
    this.comecar(0);
  }

  comecar(indice: number): void {
    this.indice = indice;
    this.missao = this.missoes[indice]!;
    this.manobra = planejar(this.missao, this.ficha);
    this.quebra.repor();
    this.olharRua();
    const { x, z, rumo, y } = this.missao.inicio;
    const { pos, rot } = assentar(this.ficha, x, z, rumo, (a, b) => this.palco.mapa.altura(a, b, y));
    this.carro.colocar(pos, rot);
    this.cambio.zerar();
    this.carro.trem.reduzida = false;
    this.pedais.zerar();
    this.setas.zerar();
    this.sinalizou = this.ladoDaSeta ? false : null;
    this.comSeta = 0;
    this.tempo = this.toques = this.manobras = this.fim = this.sentido = this.andou = this.sobra = 0;
    this.comecou = this.recusou = this.encerrada = this.maoPuxada = false;
    this.resultado = null;
    this.parada = this.missao.parada ? 0 : null;
    this.recuo = null;
    this.contato.clear();
    this.antes = this.agora = this.carro.foto();
    this.medirVaga();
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

  private passo(c: ComandoCompleto): void {
    const a = this.ajustes;
    this.emJogo = c.emJogo === true;
    this.dedo = c.analogico;
    const terminou = this.resultado !== null || this.encerrada;
    const v = this.carro.velocidade;
    const decisao = this.cambio.passo(terminou ? { ...c, frente: 0, tras: 0, freioMao: 1 } : c, v, PASSO);
    const pes = this.pedais.passo(terminou ? { acelerador: 0, freio: 0.5 } : decisao, c.analogico, c.meioPe, a, PASSO, v);
    this.carro.ajustes = { acelerador: a.forcaAcelerador, freio: a.forcaFreio, marchaLenta: a.marchaLenta, suspensao: a.suspensao };
    this.carro.pedais = { marcha: decisao.marcha, ...pes, freioMao: terminou ? 1 : c.freioMao, volante: c.volante };
    const mao = this.carro.pedais.freioMao > 0.5;
    if (mao !== this.maoPuxada) this.aoFreioDeMao((this.maoPuxada = mao));
    this.carro.aplicarForcas(PASSO);
    this.mundo.passo(PASSO);
    this.quebra.passo(PASSO);
    if (this.quebra.versao !== this.versaoDaRua) this.olharRua();
    this.antes = this.agora;
    this.agora = this.carro.foto();
    this.relogio += PASSO;
    this.contarToques();
    this.setas.passo(this.carro.pedais.volante * this.carro.geometria.volanteMaximo, PASSO);
    if (terminou) return;
    this.comecou ||= c.frente > 0.05 || c.tras > 0.05 || Math.abs(v) > 0.1;
    if (this.comecou) this.tempo += PASSO;
    this.contarManobras(v);
    this.juiz?.passo(this, PASSO);
    this.medirVaga();
    this.conferirSeta();
    this.conferirParada(v);
    this.conferirFim(v, c);
  }

  /** Refaz a lista do que está no caminho quando alguma coisa cai ou volta ao lugar. */
  private olharRua(): void {
    if (this.versaoDaRua === this.quebra.versao) return;
    this.versaoDaRua = this.quebra.versao;
    this.presentes = this.obstaculos.flatMap((o, i) => this.quebra.resta(o, i));
    this.sonda.trocarObjetos(this.presentes);
  }

  private contarToques(): void {
    for (const e of this.mundo.encostos) {
      const ultimo = this.contato.get(e.indice) ?? -Infinity;
      this.contato.set(e.indice, this.relogio);
      if (this.relogio - ultimo < TEMPO_DESGRUDAR || this.resultado) continue;
      this.toques++;
      this.aoBater(e);
    }
  }

  /** Uma manobra é cada vez que o carro muda de sentido e anda pelo menos 10 cm. */
  private contarManobras(v: number): void {
    const s = Math.sign(v);
    if (Math.abs(v) < 0.05) return;
    if (s !== this.sentido) {
      this.andou += Math.abs(v) * PASSO;
      if (this.andou > 0.1) {
        if (this.sentido !== 0) this.manobras++;
        this.sentido = s;
        this.andou = 0;
      }
    } else this.andou = 0;
  }

  private medirVaga(): void {
    this.encaixe = medir(this.agora, this.ficha, this.missao.vaga, this.missao.rumo, this.missao.guia);
  }

  /** O lado em que a vaga está, nas missões em que se entra nela de ré. */
  get ladoDaSeta(): LadoSeta | null {
    const { entrada } = this.missao;
    if (entrada !== 'paralela' && entrada !== 'reta') return null;
    return this.manobra.via.lado === 1 ? 'direita' : 'esquerda';
  }

  private conferirSeta(): void {
    const lado = this.ladoDaSeta;
    if (!lado || this.sinalizou || this.visao.x < this.manobra.borda) return;
    this.comSeta = this.setas.indica(lado) ? this.comSeta + PASSO : 0;
    if (this.comSeta >= TEMPO_SETA) this.sinalizou = true;
  }

  private conferirParada(v: number): void {
    const p = this.missao.parada;
    if (!p || this.parada === null) return;
    const { via } = this.manobra;
    const { z } = via.ver(this.agora.pos[0], this.agora.pos[2]);
    if (this.parada < 1) {
      const naFaixa = medir(this.agora, this.ficha, p.vaga, via.direcao, null).dentro;
      // depois de parar, o balanço da suspensão não zera a contagem
      const parado = Math.abs(v) < (this.parada > 0 ? 0.15 : 0.05);
      this.parada = naFaixa && parado ? Math.min(1, this.parada + PASSO / p.segundos) : 0;
      if (this.parada === 1) {
        this.zMaisAlto = z;
        this.recuo = 0;
      }
    } else if (z < via.extensao(p.vaga).z1 + 4) {
      this.zMaisAlto = Math.max(this.zMaisAlto, z);
      this.recuo = Math.max(this.recuo ?? 0, (this.zMaisAlto - z) * 100);
    }
  }

  private conferirFim(v: number, c: ComandoCompleto): void {
    const mexeu = c.frente > 0.05 || c.tras > 0.05 || Math.abs(c.volante - this.volanteAntes) > 1e-5;
    this.volanteAntes = c.volante;
    const puxou = c.freioMao > 0.5;
    if (!puxou) this.recusou = false;
    const chegou = this.comecou || this.encaixe.dentro;
    if (!chegou || Math.abs(v) >= 0.05 || this.recusou || !(puxou || (!this.juiz && this.certo && !mexeu))) return void (this.fim = 0);
    this.fim += PASSO / (puxou ? TEMPO_FREIO_MAO : TEMPO_LARGADO);
    if (this.fim < 1) return;
    if (this.juiz) {
      this.recusou = true;
      return this.juiz.ficou(this);
    }
    const lugar = avaliarLugar(this.agora, this.ficha, this.missao, this.encaixe, this.presentes, this.sonda);
    if (lugar.vale) {
      this.cambio.estacionar();
      return void (this.resultado = this.pontuar(lugar));
    }
    this.recusou = true;
    // no meio da ladeira o freio de mão é parte da missão, não o fim dela
    if (this.parada === null || this.parada === 1) this.aoRecusar(lugar);
  }

  private pontuar(lugar: Lugar): Resultado {
    const { encaixe, tempo, toques, manobras, recuo, parada, sinalizou } = this;
    return pontuar(this.missao, { encaixe, lugar, tempo, toques, manobras, recuo, parou: parada === null ? null : parada === 1, seta: lugar.onde === 'marcada' ? sinalizou : null });
  }

  /** Acelerando contra o freio de mão. */
  get resistindo(): boolean {
    return this.maoPuxada && !this.resultado && this.pedais.acelerador.valor > 0.12;
  }

  /** O carro está certo na vaga (falta só ficar parado). */
  get certo(): boolean {
    return this.encaixe.dentro && this.encaixe.angulo <= ANGULO_ACEITO && (this.parada === null || this.parada === 1);
  }

  /** O que o jogador deve fazer agora. */
  get instrucao(): Instrucao {
    const { missao, ficha, manobra, encaixe, parada, certo, cambio } = this;
    if (missao.entrada === 'livre') return { etapa: 1, total: 1, texto: missao.instrucao, nota: '', icone: 'frente' };
    const faltaSeta = this.sinalizou === false && !this.setas.indica(this.ladoDaSeta!);
    return instruir({ missao, ficha, manobra, encaixe, parada, certo, faltaSeta, ...this.visao, velocidade: this.carro.velocidade, marcha: cambio.marcha, manual: cambio.modo === 'manual' || !this.emJogo, dedo: this.dedo });
  }

  /** O carro nas medidas da via da manobra. */
  get visao(): { x: number; z: number; rumo: number } {
    const { pos, rot } = this.agora;
    return this.manobra.via.ver(pos[0], pos[2], rumoDe(rot));
  }

  /** Quanto do último passo já se vê, de 0 a 1: tudo que anda é desenhado entre os dois últimos. */
  get entrePassos(): number {
    return this.sobra / PASSO;
  }

  /** Estado para desenhar agora, entre os dois últimos passos. */
  foto(): FotoCarro {
    return misturarFotos(this.antes, this.agora, this.entrePassos);
  }

  /** Maior escorregamento entre as rodas e se alguma raspa na guia, para o som. */
  get pneus(): { uso: number; guia: boolean } {
    const { rodas: r, velocidade, pedais } = this.carro;
    const { pos } = this.agora;
    // piso liso de garagem canta com o volante virado, mesmo devagar
    const canto = this.palco.mapa.piso(pos[0], pos[2]) === 'concreto' ? limitar((Math.abs(pedais.volante) - 0.35) / 0.65, 0, 1) * limitar(Math.abs(velocidade) / 2.2, 0, 1) * 0.55 : 0;
    return { uso: Math.max(canto, ...r.map((x) => (x.uso > 0.97 ? Math.min(1, Math.abs(x.omega * this.ficha.raioRoda - velocidade) / 2) : 0))), guia: r.some((x) => x.naGuia) };
  }

  destruir(): void {
    this.quebra.destruir();
    this.mundo.destruir();
  }
}
