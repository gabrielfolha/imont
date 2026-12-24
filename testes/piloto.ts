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

  /** `noFreioDeMao`: já parado, segura no freio de mão. Numa missão não pode: puxar o freio de mão é dizer que terminou. */
  constructor(criar: (p: Piloto) => Roteiro, private readonly dt: number, private readonly noFreioDeMao = false) {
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
  *virar(alvo: number, naMao: (v: Visao) => boolean = () => false): Roteiro {
    this.alvoVolante = alvo;
    do yield { ...this.cmd(0, 0), freioMao: Number(naMao(this.ultima)) };
    while (Math.abs(this.volante - alvo) > 0.005);
  }

  /**
   * Anda até a função `falta` (na unidade dela) chegar a zero e para. `porMetro` = quanto ela cai por metro.
   * Onde `naMao` disser, para e segura no freio de mão, como quem para no meio da rampa.
   */
  *andar(sentido: 1 | -1, falta: (v: Visao) => number, porMetro: number, guiar?: (v: Visao) => number, naMao: (v: Visao) => boolean = () => false): Roteiro {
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
      const v0 = v.velocidade * sentido;
      if (naMao(v) && (v0 < -0.02 || (pedido < 0 && v0 < 0.3))) yield { ...(pedido > 0 ? pedal(sentido, Math.min(0.9, pedido)) : this.cmd(0, 0)), freioMao: 1 };
      else yield pedido >= 0 ? pedal(sentido, Math.min(0.9, pedido)) : pedal(-sentido, Math.min(0.9, -pedido));
    }
    // pisa até parar e espera o câmbio ir para P. Quem pode, já parado, puxa o freio de mão: ali o pedal do outro lado engata a outra marcha e vira acelerador
    const segura = (v: Visao) => Math.abs(v.velocidade) < (naMao(v) ? 0.4 : this.noFreioDeMao ? 0.12 : 0);
    for (let t = 0; t < 1; t += Math.abs(this.ultima.velocidade) < 0.05 ? this.dt : 0) yield segura(this.ultima) ? { ...this.cmd(0, 0), freioMao: 1 } : pedal(-sentido, 0.7);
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

/** Trecho do planejador: anda `metros` (negativo é ré) com o volante parado em `curva` = 1/raio. */
interface Trecho {
  curva: number;
  metros: number;
}

const volta = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * Segue um caminho do planejador, trecho a trecho, parando para virar o volante. A `Visao` aqui é o meio do eixo
 * traseiro no mapa, e o erro é medido contra o caminho ideal, para ele não se somar de um trecho ao outro.
 */
export function* seguir(p: Piloto, inicio: { x: number; z: number; rumo: number }, trechos: readonly Trecho[], entreEixos: number, estercoMaximo: number, inclinado: (v: Visao) => boolean): Roteiro {
  let { x, z, rumo } = inicio;
  const volanteDe = (curva: number) => Math.max(-1, Math.min(1, Math.atan(curva * entreEixos) / estercoMaximo));
  for (const { curva, metros } of trechos) {
    const s = metros > 0 ? 1 : -1;
    const de = { x, z, rumo };
    const [sx, cx] = [Math.sin(de.rumo), Math.cos(de.rumo)];
    const reto = Math.abs(curva) < 1e-6;
    let andado = 0;
    // centro do arco, à esquerda de quem segue se a curva é positiva
    const [ox, oz] = reto ? [0, 0] : [de.x + cx / curva, de.z - sx / curva];
    /** Metros já andados pelo caminho ideal, rumo ideal ali e quanto o carro está para a esquerda dele. */
    const onde = (v: Visao): { feito: number; rumo: number; lado: number } => {
      if (reto) {
        const [dx, dz] = [v.x - de.x, v.z - de.z];
        return { feito: (dx * sx + dz * cx) * s, rumo: de.rumo, lado: dx * cx - dz * sx };
      }
      const [dx, dz] = [(v.x - ox) * -curva, (v.z - oz) * -curva];
      const giro = volta(Math.atan2(-dz, dx) - de.rumo);
      // o ângulo recomeça a cada volta: vale a leitura mais perto de onde o carro estava há pouco
      const roda = (2 * Math.PI) / Math.abs(curva);
      const feito = (giro / curva) * s;
      andado = feito + Math.round((andado - feito) / roda) * roda;
      return { feito: andado, rumo: de.rumo + giro, lado: (1 - Math.hypot(dx, dz)) / curva };
    };
    const total = Math.abs(metros);
    // um acerto de poucos centímetros ninguém faz: some no trecho seguinte
    if (total > 0.05) {
      yield* p.virar(volanteDe(curva), inclinado);
      yield* p.andar(s, (v) => total - onde(v).feito, 1, (v) => {
        const o = onde(v);
        return volanteDe(curva - 0.45 * o.lado - s * 1.1 * volta(v.rumo - o.rumo));
      }, inclinado);
    }
    if (reto) [x, z] = [de.x + sx * metros, de.z + cx * metros];
    else {
      rumo = de.rumo + curva * metros;
      [x, z] = [de.x + (cx - Math.cos(rumo)) / curva, de.z + (Math.sin(rumo) - sx) / curva];
    }
  }
}
