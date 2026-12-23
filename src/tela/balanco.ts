import { Quaternion, Vector3 } from 'three';
import type { Carro } from '../fisica/carro';
import type { BalancoCamera } from '../jogo/ajustes';
import { limitar } from '../fisica/matematica';
import { Embalo, Presa } from './embalo';

/** Quanto do balanço cada escolha deixa passar. */
const FORCA: Record<BalancoCamera, number> = { desligado: 0, leve: 0.5, normal: 1 };

/** Da carroceria até a cabeça, em metros para cima: quando o carro cabeceia ou joga de lado, é ela que anda mais. */
const PESCOCO = 0.6;
/** Quanto a cabeça tomba por metro que sai do lugar, em rad: 5 cm dão 2 graus. */
const TOMBA = 0.7;
/** Parte do solavanco da carroceria que não chega aos olhos: quem dirige segura o olhar no caminho. */
const FIRMA_O_OLHAR = 0.5;
/** Quanto a câmera de trás deita para dentro da curva, em rad por metro que ficou para trás. */
const DEITA = 0.14;
/** Acelerando a força é bem menor que freando: sem este ganho a câmera quase não recuaria. */
const ACELERANDO = 1.8;
/** ABS: vezes por segundo que o pedal bate, segundos até a tremida sumir e o tamanho dela, em rad e em metros. */
const ABS = { ritmo: 14, some: 0.09, giro: 0.0016, sobe: 0.0014 } as const;
/** De fora, a lente abre até isto (graus), e chega a dois terços do caminho nesta velocidade (m/s). */
const LENTE = { abre: 9, em: 28 } as const;

/** O que a força do carro faz com quem olha: a cabeça do motorista e a câmera que vem atrás. */
export class Balanco {
  private escolha: BalancoCamera = 'normal';
  private readonly embalo = new Embalo();
  /** A cabeça, nos eixos do carro. Com 1 g de freada ela vai uns 5 cm para a frente. */
  private readonly cabeca = { lado: new Presa(13, 0.065), alto: new Presa(20, 0.03), frente: new Presa(12.8, 0.075) };
  /** O que o olhar não acompanha do cabeceio e do jogo de lado da carroceria, em rad. */
  private readonly olhar = { cabeceio: new Presa(14, 0.03), jogo: new Presa(14, 0.03) };
  /** A câmera de trás: chega perto e se afasta, deita na curva e não pula junto com o carro na lombada. */
  private readonly atras = { frente: new Presa(4, 1), lado: new Presa(6, 0.26), alto: new Presa(3, 0.22) };
  private tremida = 0;
  private relogio = 0;
  private velocidade = 0;

  /** Uma vez por quadro desenhado, antes da câmera. */
  sentir(carro: Pick<Carro, 'corpo' | 'absAgindo' | 'velocidade'>, escolha: BalancoCamera, dt: number): void {
    this.escolha = escolha;
    const { dv, dw } = this.embalo.medir(carro, dt);
    const { cabeca, olhar, atras } = this;
    // a cabeça está acima do meio do carro: cabecear a leva para a frente, e jogar de lado, para o lado
    cabeca.lado.passar(dv[0] - dw[2] * PESCOCO, dt);
    cabeca.alto.passar(dv[1], dt);
    cabeca.frente.passar(dv[2] + dw[0] * PESCOCO, dt);
    olhar.cabeceio.passar(dw[0] * FIRMA_O_OLHAR, dt);
    olhar.jogo.passar(dw[2] * FIRMA_O_OLHAR, dt);
    atras.frente.passar(dv[2], dt);
    atras.lado.passar(dv[0], dt);
    atras.alto.passar(dv[1], dt);
    this.relogio += dt;
    this.velocidade = Math.abs(carro.velocidade);
    this.tremida = carro.absAgindo && this.velocidade > 1.5 ? 1 : this.tremida * Math.exp(-dt / ABS.some);
  }

  /** Carro novo ou missão recomeçada. */
  zerar(): void {
    for (const p of [this.cabeca, this.olhar, this.atras].flatMap((g) => Object.values(g))) p.soltar();
    this.tremida = 0;
  }

  /** Quanto a cabeça do motorista saiu do lugar e tombou, nos eixos do carro (esquerda, cima, frente). */
  daCabeca(): { sai: Vector3; giro: Quaternion } {
    const f = FORCA[this.escolha];
    const { cabeca, olhar } = this;
    const [lado, alto, frente] = [cabeca.lado.saiu, cabeca.alto.saiu, cabeca.frente.saiu];
    const bate = this.batendo();
    const sai = new Vector3(lado, alto + bate * ABS.sobe, frente).multiplyScalar(f);
    // para a frente ela abaixa o queixo; para a direita, tomba para a direita
    const giro = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), f * (limitar(frente, -0.03, 1) * TOMBA + olhar.cabeceio.saiu + bate * ABS.giro));
    return { sai, giro: giro.multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), f * (olhar.jogo.saiu - lado * TOMBA))) };
  }

  /**
   * A câmera de fora. `deTras` é 1 com ela atrás do carro, -1 na frente e 0 do lado: freando, a de trás chega perto e a da
   * frente se afasta. `perto` em metros, `sobe` é quanto ela não acompanha o pulo do carro, `deita` e `treme` em rad e `abre` em graus.
   */
  deFora(deTras: number): { perto: number; sobe: number; deita: number; treme: number; abre: number } {
    const f = FORCA[this.escolha];
    const { frente, lado, alto } = this.atras;
    const puxa = frente.saiu;
    return {
      perto: f * deTras * (puxa < 0 ? puxa * ACELERANDO : puxa),
      sobe: f * alto.saiu,
      deita: -f * deTras * lado.saiu * DEITA,
      treme: f * this.batendo() * ABS.giro * 0.5,
      abre: f * LENTE.abre * (1 - Math.exp(-((this.velocidade / LENTE.em) ** 2))),
    };
  }

  private batendo(): number {
    return this.tremida < 0.01 ? 0 : this.tremida * Math.sin(this.relogio * ABS.ritmo * 2 * Math.PI);
  }
}
