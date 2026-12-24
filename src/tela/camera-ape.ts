import { type PerspectiveCamera, Vector3 } from 'three';
import { type V3, limitar } from '../fisica/matematica';

/** Quanto dá para ir de um ponto numa direção sem atravessar nada. */
export type Livre = (de: V3, direcao: V3, ate: number) => number;

const PIVO = 1.5;
const OMBRO = 0.36;
const DISTANCIA = 2.75;
/** Dentro de casa ela chega mais perto: num quarto de três metros, a de sempre viveria batendo na parede. */
const EM_CASA = 1.75;
/** Com menos que isto atrás dele, o corpo tapa a rua. */
const FOLGADA = 2.3;
/** Com menos que isto ela começa a subir, até tantos metros acima da altura de sempre. */
const APERTADO = 1.9;
const NO_ALTO = 0.3;
/** Quanto ela olha para baixo quando ninguém mexe. */
const ALTURA = -0.13;
/** Tempo que ela leva para alcançar quem anda, de lado e na altura (degrau e guia não sacodem a imagem), em segundos. */
const SEGUE = 0.09;
const SOBE = 0.14;
const suavizar = (dt: number, tempo: number) => 1 - Math.exp(-dt / tempo);
const menorAngulo = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

const direitaDe = (rumo: number): V3 => [-Math.cos(rumo), 0, Math.sin(rumo)];

/** Quanto sobra entre a cabeça e a parede deste lado, com a folga da câmera. */
const aoLado = (cabeca: V3, rumo: number, lado: 1 | -1, livre: Livre): number => {
  const d = direitaDe(rumo);
  return Math.max(0, livre(cabeca, [d[0] * lado, 0, d[2] * lado], 1) - 0.2);
};

/** De onde ela gira, para que lado se afasta e até onde dá para se afastar. `ombro` é quanto ela sai para a direita da cabeça. */
function atrasDe(cabeca: V3, rumo: number, altura: number, ombro: number, livre: Livre, ate = DISTANCIA): { de: V3; tras: V3; cabe: number } {
  const [s, c] = [Math.sin(rumo), Math.cos(rumo)];
  const [sa, ca] = [Math.sin(altura), Math.cos(altura)];
  const direita = direitaDe(rumo);
  const de: V3 = [cabeca[0] + direita[0] * ombro, cabeca[1], cabeca[2] + direita[2] * ombro];
  const tras: V3 = [-s * ca, -sa, -c * ca];
  let cabe = ate;
  for (const [l, a] of [[0, 0], [0.13, 0], [-0.13, 0], [0, 0.1], [0, -0.1]] as const) {
    cabe = Math.min(cabe, livre([de[0] + direita[0] * l, de[1] + a, de[2] + direita[2] * l], tras, ate + 0.18) - 0.18);
  }
  return { de, tras, cabe: Math.max(0.1, cabe) };
}

/**
 * Câmera por cima do ombro direito de quem está a pé. O dedo ou o mouse giram; sozinha, ela volta devagar para trás de quem anda.
 * Em cômodo pequeno ela sobe, abre a lente e olha por cima do ombro, e com parede à direita passa para o esquerdo.
 */
export class CameraAPe {
  /** Para onde se olha: 0 é +Z, positivo vira para +X. */
  rumo = 0;
  /** Quanto ela olha para cima, em radianos; negativo, para baixo. */
  altura = ALTURA;
  private distancia = DISTANCIA;
  /** Quem joga está num cômodo fechado. */
  entreParedes = false;
  /** Até onde ela se afasta agora: passa de uma distância para a outra sem salto. */
  private ate = DISTANCIA;
  private parada = 9;
  private lente = 56;
  /** Quanto ela sai para a direita da cabeça (negativo, para a esquerda), e de que lado prefere ficar. */
  private ombro = OMBRO;
  private lado: 1 | -1 = 1;
  /** Falta de espaço atrás dele, de 0 a 1. */
  private aperto = 0;
  /** O ponto em volta do qual ela gira, no chão, e onde a pessoa pisava no quadro anterior. */
  private pivo: V3 = [0, 0, 0];
  private antes: V3 | null = null;

  /** O rumo mais perto deste em que ela cabe atrás de quem está de pé em `pe`. De costas para um muro, ela ficaria na nuca. */
  static comEspaco(rumo: number, pe: V3, livre: Livre): number {
    const cabeca: V3 = [pe[0], pe[1] + PIVO, pe[2]];
    const cabe = (r: number) => atrasDe(cabeca, r, ALTURA, Math.min(OMBRO, aoLado(cabeca, r, 1, livre)), livre).cabe;
    const rumos = [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5].map((k) => menorAngulo(rumo + k * 0.35));
    return rumos.find((r) => cabe(r) > FOLGADA) ?? rumos.reduce((a, b) => (cabe(b) > cabe(a) + 0.1 ? b : a));
  }

  /** Começa atrás de quem olha para este rumo. */
  comecar(rumo: number): void {
    this.rumo = rumo;
    this.altura = ALTURA;
    this.distancia = DISTANCIA;
    this.parada = 9;
    this.antes = null;
    this.aperto = 0;
    this.lado = 1;
    this.ombro = OMBRO;
  }

  /** Leva o olhar para este rumo sem pressa, se o jogador não estiver mexendo nele. */
  virarPara(rumo: number, dt: number): void {
    if (this.parada > 0.6) this.rumo = menorAngulo(this.rumo + menorAngulo(rumo - this.rumo) * suavizar(dt, 0.45));
  }

  arrastar(dx: number, dy: number): void {
    this.rumo = menorAngulo(this.rumo - dx * 0.0032);
    this.altura = limitar(this.altura - dy * 0.0026, -1.05, 0.62);
    this.parada = 0;
  }

  /** `pe` é onde a pessoa pisa, `anda` a velocidade dela e `v` o quanto corre. */
  atualizar(camera: PerspectiveCamera, pe: V3, anda: { vx: number; vz: number }, livre: Livre, dt: number): void {
    this.parada += dt;
    const v = Math.hypot(anda.vx, anda.vz);
    if (this.parada > 1.3 && v > 0.6) {
      const falta = menorAngulo(Math.atan2(anda.vx, anda.vz) - this.rumo);
      // vindo de frente para a câmera, ela não rodopia
      if (Math.abs(falta) < 2.3) this.rumo = menorAngulo(this.rumo + falta * suavizar(dt, 0.95));
      this.altura += (ALTURA - this.altura) * suavizar(dt, 1.6);
    }
    this.seguir(pe, dt);
    this.ate += ((this.entreParedes ? EM_CASA : DISTANCIA) - this.ate) * suavizar(dt, 0.5);
    const { de, tras, cabe } = this.porCimaDoOmbro(livre, dt);
    // chega depressa quando algo entra na frente, sem atravessá-lo, e volta devagar
    this.distancia = Math.min(cabe + 0.09, this.distancia + (cabe - this.distancia) * suavizar(dt, cabe < this.distancia ? 0.05 : 0.35));
    camera.position.set(de[0] + tras[0] * this.distancia, de[1] + tras[1] * this.distancia, de[2] + tras[2] * this.distancia);
    camera.up.set(0, 1, 0);
    camera.lookAt(this.alvo.set(camera.position.x - tras[0], camera.position.y - tras[1], camera.position.z - tras[2]));
    this.lente += ((v > 2.6 ? 61 : 56) + 7 * this.aperto - this.lente) * suavizar(dt, 0.4);
    camera.fov = this.lente;
    camera.near = 0.06;
  }

  /** Onde ela cabe agora: com parede perto das costas, mais alta e olhando um pouco para baixo. */
  private porCimaDoOmbro(livre: Livre, dt: number): ReturnType<typeof atrasDe> {
    const { rumo, pivo } = this;
    const cabeca: V3 = [pivo[0], pivo[1] + PIVO, pivo[2]];
    const [direita, esquerda] = [aoLado(cabeca, rumo, 1, livre), aoLado(cabeca, rumo, -1, livre)];
    // só volta para o ombro de sempre com folga: andando rente ao muro ela não fica trocando
    if (this.lado > 0 ? direita < 0.33 && esquerda > direita + 0.1 : direita > 0.65 || (esquerda < 0.33 && direita > esquerda + 0.1)) this.lado = this.lado > 0 ? -1 : 1;
    this.ombro += (limitar(this.lado * OMBRO, -esquerda, direita) - this.ombro) * suavizar(dt, 0.16);
    this.ombro = limitar(this.ombro, -esquerda, direita);
    const costas = livre(cabeca, [-Math.sin(rumo), 0, -Math.cos(rumo)], DISTANCIA);
    this.aperto += (limitar((APERTADO - costas) / (APERTADO - 0.8), 0, 1) - this.aperto) * suavizar(dt, 0.25);
    const sobe = Math.min(this.aperto * NO_ALTO, Math.max(0, livre(cabeca, [0, 1, 0], NO_ALTO + 0.2) - 0.2));
    return atrasDe([cabeca[0], cabeca[1] + sobe, cabeca[2]], rumo, this.altura - 0.12 * this.aperto, this.ombro, livre, this.ate);
  }

  /** O ponto em volta do qual ela gira vem macio atrás de quem anda. A conta é a exata para quem anda sempre igual: o quadro que demora não sacode a imagem. */
  private seguir(pe: V3, dt: number): void {
    const { antes, pivo } = this;
    this.antes = pe;
    // apareceu noutro lugar: corte
    if (!antes || Math.hypot(pe[0] - pivo[0], pe[2] - pivo[2]) > 3 || Math.abs(pe[1] - pivo[1]) > 1.2) return void (this.pivo = [pe[0], pe[1], pe[2]]);
    if (dt < 1e-5) return;
    this.pivo = [0, 1, 2].map((i) => {
      const tempo = i === 1 ? SOBE : SEGUE;
      const atraso = ((pe[i]! - antes[i]!) / dt) * tempo;
      return pe[i]! - atraso + (pivo[i]! - antes[i]! + atraso) * Math.exp(-dt / tempo);
    }) as unknown as V3;
  }

  private readonly alvo = new Vector3();
}
