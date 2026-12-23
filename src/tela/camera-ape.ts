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
/** Quanto ela olha para baixo quando ninguém mexe. */
const ALTURA = -0.13;
/** Tempo que ela leva para alcançar quem anda, de lado e na altura (degrau e guia não sacodem a imagem), em segundos. */
const SEGUE = 0.09;
const SOBE = 0.14;
const suavizar = (dt: number, tempo: number) => 1 - Math.exp(-dt / tempo);
const menorAngulo = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** De onde ela gira, para que lado se afasta e até onde dá para se afastar. */
function atrasDe(cabeca: V3, rumo: number, altura: number, livre: Livre, ate = DISTANCIA): { de: V3; tras: V3; cabe: number } {
  const [s, c] = [Math.sin(rumo), Math.cos(rumo)];
  const [sa, ca] = [Math.sin(altura), Math.cos(altura)];
  const direita: V3 = [-c, 0, s];
  const ombro = Math.max(0, livre(cabeca, direita, OMBRO + 0.2) - 0.2);
  const de: V3 = [cabeca[0] + direita[0] * ombro, cabeca[1], cabeca[2] + direita[2] * ombro];
  const tras: V3 = [-s * ca, -sa, -c * ca];
  let cabe = ate;
  for (const [l, a] of [[0, 0], [0.13, 0], [-0.13, 0], [0, 0.1], [0, -0.1]] as const) {
    cabe = Math.min(cabe, livre([de[0] + direita[0] * l, de[1] + a, de[2] + direita[2] * l], tras, ate + 0.18) - 0.18);
  }
  return { de, tras, cabe: Math.max(0.35, cabe) };
}

/** Câmera por cima do ombro direito de quem está a pé. O dedo ou o mouse giram; sozinha, ela volta devagar para trás de quem anda. */
export class CameraAPe {
  /** Para onde se olha: 0 é +Z, positivo vira para +X. */
  rumo = 0;
  private altura = ALTURA;
  private distancia = DISTANCIA;
  /** Quem joga está num cômodo fechado. */
  entreParedes = false;
  /** Até onde ela se afasta agora: passa de uma distância para a outra sem salto. */
  private ate = DISTANCIA;
  private parada = 9;
  private lente = 56;
  /** O ponto em volta do qual ela gira, no chão, e onde a pessoa pisava no quadro anterior. */
  private pivo: V3 = [0, 0, 0];
  private antes: V3 | null = null;

  /** O rumo mais perto deste em que ela cabe atrás de quem está de pé em `pe`. De costas para um muro, ela ficaria na nuca. */
  static comEspaco(rumo: number, pe: V3, livre: Livre): number {
    const cabe = (r: number) => atrasDe([pe[0], pe[1] + PIVO, pe[2]], r, ALTURA, livre).cabe;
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
    const { de, tras, cabe } = atrasDe([this.pivo[0], this.pivo[1] + PIVO, this.pivo[2]], this.rumo, this.altura, livre, this.ate);
    // chega depressa quando algo entra na frente, sem atravessá-lo, e volta devagar
    this.distancia = Math.min(cabe + 0.09, this.distancia + (cabe - this.distancia) * suavizar(dt, cabe < this.distancia ? 0.05 : 0.35));
    camera.position.set(de[0] + tras[0] * this.distancia, de[1] + tras[1] * this.distancia, de[2] + tras[2] * this.distancia);
    camera.up.set(0, 1, 0);
    camera.lookAt(this.alvo.set(camera.position.x - tras[0], camera.position.y - tras[1], camera.position.z - tras[2]));
    this.lente += ((v > 2.6 ? 61 : 56) - this.lente) * suavizar(dt, 0.4);
    camera.fov = this.lente;
    camera.near = 0.06;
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
