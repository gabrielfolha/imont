import { Box3, PerspectiveCamera, Quaternion, Ray, Vector3 } from 'three';
import type { ModeloCarro } from '../carros';
import { limitar } from '../fisica/matematica';
import { OBSTACULOS, PREDIO } from '../mapa/obstaculos';
import { inclinacaoRua } from '../mapa/rua';
import { alturaChao } from '../mapa/terreno';
import type { Ajustes } from '../jogo/ajustes';

export type NomeCamera = 'atras' | 'motorista' | 'cima' | 'vitrine';
/** A câmera de cima só mostra o que está até esta altura (m) acima do chão do carro. */
const CORTE_CIMA = 2.55;
const ORDEM: NomeCamera[] = ['atras', 'motorista', 'cima'];

/** Lados para onde o motorista olha com as teclas. */
export interface Olhar {
  esquerda: boolean;
  direita: boolean;
  tras: boolean;
}

/** Caixas que a câmera não atravessa. Todas alinhadas ao mapa. */
const PAREDES: Box3[] = OBSTACULOS.flatMap((o) => {
  if (o.forma.tipo !== 'caixa' || !['muro', 'parede', 'pilar'].includes(o.nome)) return [];
  const [x, y, z] = o.pos;
  const [a, b, c] = o.forma.meia;
  return [new Box3(new Vector3(x - a, y - b, z - c), new Vector3(x + a, y + b, z + c)).expandByScalar(o.nome === 'pilar' ? 0.45 : 0.18)];
});
const tetoGaragem = alturaChao(-10, (PREDIO.z0 + PREDIO.z1) / 2) + PREDIO.andar;
PAREDES.push(new Box3(new Vector3(PREDIO.x0, tetoGaragem - 0.35, PREDIO.z0), new Vector3(PREDIO.x1 + 0.6, tetoGaragem + 9, PREDIO.z1)));

const suavizar = (dt: number, tempo: number) => 1 - Math.exp(-dt / tempo);
const menorAngulo = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export class Cameras {
  readonly camera = new PerspectiveCamera(55, 1, 0.05, 600);
  nome: NomeCamera = 'vitrine';
  /** Giro livre somado pelo arrasto. */
  private giro = 0;
  private altura = 0;
  private olharY = 0;
  private olharX = 0;
  private rumo = 0;
  private distancia = 5;
  private lado = 1;
  private viradaLado = 0;
  private relogio = 0;
  private readonly centro = new Vector3();
  private pronta = false;

  proxima(): void {
    this.trocar(ORDEM[(ORDEM.indexOf(this.nome) + 1) % ORDEM.length]!);
  }

  trocar(n: NomeCamera): void {
    this.nome = n;
    this.pronta = false;
    this.giro = this.altura = 0;
  }

  arrastar(dx: number, dy: number): void {
    this.giro -= dx * 0.005;
    this.altura = limitar(this.altura - dy * 0.004, -0.7, 0.9);
    if (this.nome === 'motorista') this.giro = limitar(this.giro, -2.7, 2.7);
  }

  atualizar(modelo: ModeloCarro, velocidade: number, olhar: Olhar, a: Ajustes, dt: number): void {
    const g = modelo.grupo;
    this.relogio += dt;
    // andando para a frente o olhar livre volta devagar para o centro
    if (this.nome !== 'vitrine' && velocidade > 1.5) {
      this.giro *= 1 - suavizar(dt, 1.6);
      this.altura *= 1 - suavizar(dt, 1.6);
    }
    if (this.nome === 'motorista') this.dentro(modelo, olhar, dt);
    else if (this.nome === 'cima') this.deCima(g.position, dt);
    else this.deFora(g.position, g.quaternion, olhar, a, dt);
    this.pronta = true;
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
  }

  private dentro(modelo: ModeloCarro, o: Olhar, dt: number): void {
    const alvoY = o.tras ? -2.62 : Number(o.esquerda) * 1.15 - Number(o.direita) * 1.2;
    this.olharY += (alvoY - this.olharY) * suavizar(dt, 0.09);
    this.olharX += ((o.esquerda || o.direita ? -0.16 : o.tras ? -0.08 : 0) - this.olharX) * suavizar(dt, 0.09);
    const y = this.olharY + this.giro;
    const x = -0.1 + this.olharX + this.altura;
    // a cabeça acompanha: chega para o vidro ao olhar de lado, para o meio do carro ao olhar para trás
    const olho = modelo.olhoMotorista.clone();
    olho.x += Math.sin(limitar(y, -1.6, 1.6)) * 0.07 - (Math.abs(y) > 1.7 ? (Math.abs(y) - 1.7) * 0.16 : 0);
    olho.z += (1 - Math.cos(limitar(y, -1.6, 1.6))) * 0.05;
    this.camera.position.copy(modelo.grupo.localToWorld(olho));
    const local = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI + y).multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), x));
    this.camera.quaternion.copy(modelo.grupo.quaternion).multiply(local);
    this.lente(66, 0.045);
  }

  private deCima(pos: Vector3, dt: number): void {
    const t = this.pronta ? suavizar(dt, 0.25) : 1;
    this.centro.lerp(pos, t);
    // o carro fica um pouco abaixo do meio: sobra tela para o que vem pela frente
    const [fx, fz] = [Math.sin(this.giro), Math.cos(this.giro)];
    const mira = new Vector3(this.centro.x + fx * 1.3, this.centro.y, this.centro.z + fz * 1.3);
    this.camera.position.set(mira.x, mira.y + 17, mira.z);
    this.camera.up.set(fx, 0, fz);
    this.camera.lookAt(mira);
    this.camera.up.set(0, 1, 0);
    // o plano de perto corta copa, fio e telhado que tapariam o carro
    this.lente(42, 17 - CORTE_CIMA - inclinacaoRua(pos.z) * 7);
  }

  private deFora(pos: Vector3, rot: Quaternion, o: Olhar, a: Ajustes, dt: number): void {
    const vitrine = this.nome === 'vitrine';
    const f = new Vector3(0, 0, 1).applyQuaternion(rot);
    const rumoCarro = Math.atan2(f.x, f.z);
    this.rumo = this.pronta ? this.rumo + menorAngulo(rumoCarro - this.rumo) * suavizar(dt, 0.28) : rumoCarro;
    const espia = o.tras ? Math.PI : Number(o.direita) * 1.3 - Number(o.esquerda) * 1.3;
    this.olharY = this.pronta ? this.olharY + (espia - this.olharY) * suavizar(dt, 0.14) : espia;
    this.viradaLado += ((this.lado > 0 ? 0 : Math.PI) - this.viradaLado) * (this.pronta ? suavizar(dt, 0.35) : 1);
    const angulo = this.rumo + Math.PI + this.giro + this.olharY + this.viradaLado + (vitrine ? Math.PI + 0.55 + Math.sin(this.relogio * 0.16) * 0.2 : 0);
    const alvo = pos.clone().add(new Vector3(0, 0.95, 0));
    const dist = vitrine ? 5.4 : a.distanciaCamera;
    const alto = vitrine ? 0.75 : limitar(a.alturaCamera - 0.95 + this.altura * 4, -0.5, 7);
    const direcao = new Vector3(Math.sin(angulo) * dist, alto, Math.cos(angulo) * dist);
    const cheia = direcao.length();
    direcao.normalize();
    const livre = this.livre(alvo, direcao, cheia);
    // de ré contra uma parede, passa para a frente do carro em vez de espremer
    if (!vitrine && this.pronta && livre < 2.7 && this.viradaPronta()) {
      const oposta = direcao.clone().multiply(new Vector3(-1, 1, -1));
      if (this.livre(alvo, oposta, cheia) > livre + 1.2) this.lado *= -1;
    }
    this.distancia = !this.pronta || livre < this.distancia ? livre : this.distancia + (livre - this.distancia) * suavizar(dt, 0.4);
    this.camera.position.copy(alvo).addScaledVector(direcao, this.distancia);
    const chao = alturaChao(this.camera.position.x, this.camera.position.z) + 0.25;
    if (this.camera.position.y < chao) this.camera.position.y = chao;
    this.camera.lookAt(alvo);
    this.lente(vitrine ? 38 : 50, 0.1);
  }

  private viradaPronta(): boolean {
    return Math.abs(this.viradaLado - (this.lado > 0 ? 0 : Math.PI)) < 0.1;
  }

  /** Recomeçar a missão: a câmera volta para trás do carro. */
  zerar(): void {
    this.lado = 1;
    this.viradaLado = 0;
    this.trocar(this.nome);
  }

  private livre(de: Vector3, direcao: Vector3, ate: number): number {
    const raio = new Ray(de, direcao);
    const ponto = new Vector3();
    let menor = ate;
    for (const b of PAREDES) {
      if (b.containsPoint(de)) continue;
      if (raio.intersectBox(b, ponto)) menor = Math.min(menor, ponto.distanceTo(de));
    }
    return Math.max(0.6, menor);
  }

  private lente(graus: number, perto: number): void {
    this.camera.fov = graus;
    this.camera.near = perto;
  }
}
