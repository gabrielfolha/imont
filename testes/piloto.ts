import type { Comando } from '../src/jogo/cambio';
import type { Manobra } from '../src/jogo/manobra';
import type { Vaga } from '../src/mapa/missoes';

/** O que o piloto enxerga, nas medidas da via da manobra (`Partida.visao`): serve a qualquer rua, e a vaga está sempre "à direita". */
export interface Visao {
  x: number;
  z: number;
  rumo: number;
  velocidade: number;
}

type Roteiro = Generator<Comando, void, Visao>;

const GRAU = Math.PI / 180;
/** Volta completa de batente a batente em uns 2,6 s, ritmo de gente. */
const RITMO_VOLANTE = 0.75;

/** Piloto automático dos testes: usa os mesmos comandos do jogador, com os pedais como em jogo, e nada mais. */
export class Piloto {
  private volante = 0;
  private alvoVolante = 0;
  private ultima: Visao = { x: 0, z: 0, rumo: 0, velocidade: 0 };
  private readonly roteiro: Roteiro;
  pronto = false;
  /** Pé que já estava no acelerador ao soltar o freio de mão. */
  private embalo = 0;

  constructor(criar: (p: Piloto) => Roteiro, private readonly dt: number) {
    this.roteiro = criar(this);
    this.roteiro.next();
  }

  comando(v: Visao): Comando {
    this.ultima = v;
    const r = this.roteiro.next(v);
    if (r.done) this.pronto = true;
    const passo = RITMO_VOLANTE * this.dt;
    this.volante += Math.min(passo, Math.max(-passo, this.alvoVolante - this.volante));
    return { ...(r.value ?? this.cmd(0, 0)), volante: this.volante };
  }

  private cmd(frente: number, tras: number): Comando {
    return { frente, tras, volante: 0, freioMao: 0, emJogo: true };
  }

  /** Vira o volante com o carro parado (o câmbio já está em P). */
  *virar(alvo: number): Roteiro {
    this.alvoVolante = alvo;
    do yield this.cmd(0, 0);
    while (Math.abs(this.volante - alvo) > 0.005);
  }

  /** Anda até a função `falta` (na unidade dela) chegar a zero e para. `porMetro` = quanto ela cai por metro. */
  *andar(sentido: 1 | -1, falta: (v: Visao) => number, porMetro: number, guiar?: (v: Visao) => number): Roteiro {
    const pedal = (sentidoPedal: number, forca: number) => (sentidoPedal === sentido ? this.cmd(sentido > 0 ? forca : 0, sentido > 0 ? 0 : forca) : this.cmd(sentido > 0 ? 0 : forca, sentido > 0 ? forca : 0));
    // o pé que se ajusta sozinho: afunda na subida, freia na descida
    let pe = this.embalo;
    // solta tudo e engata, a não ser que já venha com o pé embaixo
    if (this.embalo === 0) for (let i = 0; i < 3; i++) yield this.cmd(0, 0);
    this.embalo = 0;
    for (;;) {
      const v = this.ultima;
      if (guiar) this.alvoVolante = guiar(v);
      const metros = falta(v) / porMetro;
      if (metros <= 0.012) break;
      // velocidade que ainda dá para parar com freada leve
      const alvo = Math.min(1.1, Math.sqrt(2 * 0.45 * Math.max(0, metros - 0.01)) + 0.05);
      const erro = alvo - v.velocidade * sentido;
      pe = Math.max(-0.7, Math.min(0.9, pe + erro * 0.9 * this.dt));
      const pedido = pe + erro * 0.7 + 0.06;
      yield pedido >= 0 ? pedal(sentido, Math.min(0.9, pedido)) : pedal(-sentido, Math.min(0.9, -pedido));
    }
    // pisa até parar e espera o câmbio ir para P
    for (let t = 0; t < 1; t += Math.abs(this.ultima.velocidade) < 0.05 ? this.dt : 0) yield pedal(-sentido, 0.7);
  }

  /** Vai reto pela linha x até z. */
  *seguirLinha(x: number, z: number): Roteiro {
    const guiar = (v: Visao) => Math.max(-0.8, Math.min(0.8, ((x - v.x) * 0.55 - v.rumo) * 1.9));
    yield* this.andar(1, (v) => z - v.z, 1, guiar);
  }

  /** Arco com o volante no batente até o rumo pedido. */
  *arco(sentido: 1 | -1, volante: 1 | -1, rumo: number, raio: number): Roteiro {
    yield* this.virar(volante);
    const sinal = sentido * volante;
    yield* this.andar(sentido, (v) => (rumo - v.rumo) * sinal, 1 / raio);
  }

  get onde(): Visao {
    return this.ultima;
  }

  /** Freio de mão puxado, com o acelerador onde for pedido. */
  *segurar(segundos: number, acelerador = 0): Roteiro {
    for (let t = 0; t < segundos; t += this.dt) yield { ...this.cmd(acelerador, 0), freioMao: 1 };
    this.embalo = acelerador;
  }

  *reto(sentido: 1 | -1, metros: number): Roteiro {
    yield* this.virar(0);
    const { x, z } = this.ultima;
    yield* this.andar(sentido, (v) => metros - Math.hypot(v.x - x, v.z - z), 1);
  }
}

/** Entrada em S pela manobra da missão: ré à direita, reto, ré à esquerda, um acerto para a frente e centraliza. */
export function* paralela(p: Piloto, m: Manobra): Roteiro {
  yield* p.seguirLinha(m.pare.x, m.pare.z);
  yield* p.arco(-1, -1, m.angulo, m.raio);
  yield* p.reto(-1, m.reto);
  yield* p.arco(-1, 1, m.sobra, m.raio);
  yield* p.arco(1, -1, 0.2 * GRAU, m.raio);
  yield* p.virar(0);
  const falta = m.fim.z - p.onde.z;
  yield* p.reto(falta > 0 ? 1 : -1, Math.abs(falta));
  yield* p.segurar(1);
}

/** Garagem: passa do portão, ré até a linha da vaga e entra reto. */
export function* reta(p: Piloto, m: Manobra): Roteiro {
  yield* p.seguirLinha(m.pare.x, m.pare.z);
  yield* p.arco(-1, -1, m.angulo - 0.4 * GRAU, m.raio);
  yield* p.virar(0);
  const [s, c] = [Math.sin(m.angulo), Math.cos(m.angulo)];
  const deLado = (v: Visao) => (v.x - m.fim.x) * c - (v.z - m.fim.z) * s;
  const guiar = (v: Visao) => Math.max(-0.5, Math.min(0.5, (v.rumo - m.angulo - deLado(v) * 0.5) * 2));
  yield* p.andar(-1, (v) => (v.x - m.fim.x) * s + (v.z - m.fim.z) * c, 1, guiar);
  yield* p.segurar(1);
}

/** Ladeira: para na faixa, espera, arranca com o freio de mão e estaciona como na baliza. */
export function* ladeira(p: Piloto, m: Manobra, faixa: Vaga): Roteiro {
  const { x0, x1, z0, z1 } = m.via.extensao(faixa);
  yield* p.seguirLinha((x0 + x1) / 2, (z0 + z1) / 2 + 0.1);
  yield* p.segurar(3.6);
  yield* p.segurar(0.7, 0.55);
  yield* paralela(p, m);
}
