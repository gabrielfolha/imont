import { Box3, PerspectiveCamera, Quaternion, Ray, Vector3 } from 'three';
import type { FichaCarro, ModeloCarro } from '../carros';
import { SO_DIRETO } from '../cenario/malha';
import { limitar, rumoDe } from '../fisica/matematica';
import type { Mapa } from '../mapa/mapa';
import type { Objeto } from '../mapa/objetos';
import { alturaChao } from '../mapa/terreno';
import { type Lugar3D, NO_LUGAR, trazer } from '../mapa/pedaco';
import type { Ajustes } from '../jogo/ajustes';
import type { Via } from '../jogo/via';
import { Balanco } from './balanco';
import { QUEDA, assentar } from './olho';

export type NomeCamera = 'atras' | 'motorista' | 'roda' | 'cima' | 'vitrine' | 'apresentacao';
/** Debaixo de um teto, a câmera de cima só mostra o que está até esta altura (m) acima do chão do carro. */
const CORTE_CIMA = 2.2;
/** A céu aberto ela mostra tudo até aqui: casa cortada ao meio aparece oca na beira da tela. */
const CORTE_ABERTO = 11;
const ORDEM: NomeCamera[] = ['atras', 'motorista', 'roda', 'cima'];

/** Lados para onde o motorista olha com as teclas. */
export interface Olhar {
  esquerda: boolean;
  direita: boolean;
  tras: boolean;
}

/** O que a câmera da roda precisa saber da manobra. */
export interface Manobrando {
  re: boolean;
  /** Lado que interessa: 1 é o esquerdo, 0 tanto faz. */
  lado: number;
  /** Espaço livre desse lado, em metros. */
  vao: number;
}

/** Caixas que a câmera não atravessa, alinhadas aos eixos do lugar em que foram desenhadas. */
function paredesDe(fixos: readonly Objeto[], lugar: Lugar3D): Box3[] {
  return fixos.flatMap((o) => {
    if (o.forma.tipo !== 'caixa' || !['muro', 'parede', 'pilar', 'laje', 'mureta'].includes(o.nome)) return [];
    const [a, b, c] = o.forma.meia;
    const [x, z] = trazer(lugar, o.pos[0], o.pos[2]);
    const y = o.pos[1];
    const giro = rumoDe(o.rot) - lugar.rumo;
    const [s, k] = [Math.abs(Math.sin(giro)), Math.abs(Math.cos(giro))];
    const [mx, mz] = [a * k + c * s, a * s + c * k];
    // por cima de um muro baixo a câmera passa; do teto ela guarda distância
    const lados = o.nome === 'pilar' ? 0.45 : 0.18;
    return [new Box3(new Vector3(x - mx, y - b, z - mz), new Vector3(x + mx, y + b, z + mz)).expandByVector(new Vector3(lados, o.nome === 'laje' ? 0.3 : 0, lados))];
  });
}

/** Apresentação da missão: tempo olhando a vaga e tempo de voo até o carro, em segundos. */
const OLHANDO = 1.7;
const VOANDO = 1.5;

/** Carro em que as distâncias dos ajustes foram medidas. */
const PADRAO = { comprimento: 3.81, altura: 1.35 };

/** Depois de tanto tempo sem mexer o ponteiro (s), andando para a frente, a câmera volta para a frente do carro, com esta calma (s). */
const [ESPERA, VOLTA] = [2, 0.55];

/** Largura por altura da tela em que a vista do motorista foi acertada. */
const LARGA = 16 / 9;

const CIMA = new Vector3(0, 1, 0);
const suavizar = (dt: number, tempo: number) => 1 - Math.exp(-dt / tempo);
const menorAngulo = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export class Cameras {
  readonly camera = new PerspectiveCamera(55, 1, 0.05, 600);
  nome: NomeCamera = 'vitrine';
  /** A força do carro na cabeça de quem dirige e na câmera que vem atrás. */
  readonly balanco = new Balanco();
  /** O carro da vez: as câmeras de fora recuam e sobem com o tamanho dele. */
  ficha: Pick<FichaCarro, 'comprimento' | 'altura'> = PADRAO;
  /** Giro livre somado pelo arrasto. */
  private giro = 0;
  private altura = 0;
  /** Há quanto tempo o ponteiro não mexe na câmera. */
  private quieta = 0;
  private olharY = 0;
  private olharX = 0;
  private rumo = 0;
  private distancia = 5;
  private lado = 1;
  private viradaLado = 0;
  private relogio = 0;
  private readonly roda = { lado: -1, re: false, afastada: 0.6, trocou: 0 };
  private readonly centro = new Vector3();
  /** Na câmera do motorista, parte da altura da tela que o espelho de dentro deixa livre em cima. */
  acimaDoEspelho = 0.25;
  private pronta = false;

  constructor() {
    this.camera.layers.enable(SO_DIRETO);
  }
  private cena: { alvo: Vector3; de: Vector3; destino: NomeCamera; t: number } | null = null;
  /** O mapa em que a câmera anda: altura do chão, inclinação da rua e caixas que ela não atravessa. O padrão é a rua de bairro. */
  chao: (x: number, z: number) => number = alturaChao;
  inclinacao = (x: number, z: number): number => Math.hypot(this.chao(x + 1, z) - this.chao(x - 1, z), this.chao(x, z + 1) - this.chao(x, z - 1)) / 2;
  paredes: readonly Box3[] = [];
  /** Onde as paredes estão assentadas: o raio da câmera é lido nas coordenadas de lá. */
  private lugar: Lugar3D = NO_LUGAR;
  private readonly outros: { paredes: readonly Box3[]; lugar: Lugar3D }[] = [];

  /** Passa a respeitar as paredes deste mapa. `lugar` é onde ele está, se foi assentado com outro rumo. */
  usarMapa(mapa: Mapa, lugar: Lugar3D = NO_LUGAR): void {
    this.paredes = paredesDe(mapa.fixos, lugar);
    this.lugar = lugar;
  }

  /** Mais um lugar com paredes, assentado com o rumo dele. */
  juntar(fixos: readonly Objeto[], lugar: Lugar3D): void {
    this.outros.push({ paredes: paredesDe(fixos, lugar), lugar });
  }

  /** Mostra a vaga e voa até a câmera em que se vai jogar. Vaga coberta é vista de baixo, da rua pelo portão. */
  apresentar(alvo: Vector3, via: Via): void {
    const destino = this.nome === 'vitrine' || this.nome === 'apresentacao' ? 'atras' : this.nome;
    this.lado = 1;
    this.viradaLado = 0;
    this.trocar('apresentacao');
    const olhando = (x: number, y: number, z: number) => {
      const [ox, oz] = via.noMapa(0, 0);
      const [px, pz] = via.noMapa(x, z);
      return new Vector3(px - ox, y, pz - oz);
    };
    const alto = olhando(6.2, 4.4, -6.4);
    const coberta = this.livre(alvo, alto.clone().normalize(), alto.length()) < alto.length();
    this.cena = { alvo, de: coberta ? olhando(12.4, 1.75, -1.6) : alto, destino, t: 0 };
  }

  /** Verdadeiro quando a apresentação acabou ou foi pulada. */
  get apresentou(): boolean {
    return !this.cena || this.cena.t >= OLHANDO + VOANDO;
  }

  /** Vendo o carro de trás, ou voando para lá. */
  get deTras(): boolean {
    return (this.cena?.destino ?? this.nome) === 'atras';
  }

  /** Largura do menu aberto por cima da vitrine, em pontos. */
  menu = 540;

  /** Proporção da tela e o desvio que tira o carro de trás do que está na frente dele: o menu à esquerda ou, visto de trás, o quadro de instrumentos. */
  usarTela(largura: number, altura: number, aPe = false): void {
    const c = this.camera;
    c.aspect = largura / altura;
    if (this.nome === 'vitrine') c.setViewOffset(largura, altura, -Math.min(this.menu / 2, largura * 0.2), 0, largura, altura);
    else if (this.deTras && !aPe) c.setViewOffset(largura, altura, 0, altura * 0.035, largura, altura);
    else if (c.view) c.clearViewOffset();
    c.updateProjectionMatrix();
  }

  encerrarApresentacao(): void {
    if (this.cena) this.trocar(this.cena.destino);
    this.cena = null;
  }

  proxima(): void {
    this.trocar(ORDEM[(ORDEM.indexOf(this.nome) + 1) % ORDEM.length]!);
  }

  trocar(n: NomeCamera): void {
    this.nome = n;
    this.pronta = false;
    this.giro = this.altura = 0;
  }

  arrastar(dx: number, dy: number): void {
    // o tremor da mão pousada não conta como mexer
    if (Math.abs(dx) + Math.abs(dy) > 1) this.quieta = 0;
    this.giro -= dx * 0.004;
    this.altura = limitar(this.altura - dy * 0.003, -0.7, 0.9);
    // de fora dá para rodar à vontade, e a volta é sempre pelo lado mais curto
    this.giro = this.nome === 'motorista' ? limitar(this.giro, -2.7, 2.7) : menorAngulo(this.giro);
  }

  atualizar(modelo: ModeloCarro, velocidade: number, olhar: Olhar, a: Ajustes, m: Manobrando, dt: number): void {
    this.relogio += dt;
    this.quieta += dt;
    // de ré ou parado ela fica onde o jogador deixou
    if (this.nome !== 'vitrine' && velocidade > 1.5 && this.quieta > ESPERA) {
      const volta = suavizar(dt * Math.min(1, (this.quieta - ESPERA) * 2), VOLTA);
      this.giro *= 1 - volta;
      this.altura *= 1 - volta;
    }
    if (this.cena) this.voar(this.cena, modelo, olhar, a, m, dt);
    else this.enquadrar(this.nome, modelo, olhar, a, m, dt);
    this.pronta = true;
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
  }

  private enquadrar(nome: NomeCamera, modelo: ModeloCarro, olhar: Olhar, a: Ajustes, m: Manobrando, dt: number): void {
    const g = modelo.grupo;
    if (nome === 'motorista') this.dentro(modelo, olhar, dt);
    else if (nome === 'cima') this.deCima(g.position, dt);
    else if (nome === 'roda') this.naRoda(modelo, m, dt);
    else this.deFora(g.position, g.quaternion, olhar, a, dt);
  }

  private voar(c: NonNullable<Cameras['cena']>, modelo: ModeloCarro, olhar: Olhar, a: Ajustes, m: Manobrando, dt: number): void {
    c.t += dt;
    this.enquadrar(c.destino, modelo, olhar, a, m, dt);
    const k = limitar((c.t - OLHANDO) / VOANDO, 0, 1);
    const s = k * k * (3 - 2 * k);
    const { camera } = this;
    const chegada = { pos: camera.position.clone(), giro: camera.quaternion.clone(), fov: camera.fov };
    camera.position.copy(c.alvo).add(c.de.clone().applyAxisAngle(new Vector3(0, 1, 0), (Math.min(c.t, OLHANDO) - OLHANDO) * 0.09));
    camera.lookAt(c.alvo);
    // no meio do voo sobe um pouco, para passar por cima dos carros parados
    camera.position.lerp(chegada.pos, s).y += Math.sin(s * Math.PI) * 1.2;
    camera.quaternion.slerp(chegada.giro, s);
    this.lente(45 + (chegada.fov - 45) * s, 0.1);
  }

  private dentro(modelo: ModeloCarro, o: Olhar, dt: number): void {
    const alvoY = o.tras ? -2.62 : Number(o.esquerda) * 1.15 - Number(o.direita) * 1.2;
    this.olharY += (alvoY - this.olharY) * suavizar(dt, 0.09);
    this.olharX += ((o.esquerda || o.direita ? -0.16 : o.tras ? -0.08 : 0) - this.olharX) * suavizar(dt, 0.09);
    // tela mais quadrada abre a lente para cima e para baixo, em vez de cortar o espelho de dentro
    const meia = Math.tan((66 * Math.PI) / 360) * Math.max(LARGA, this.camera.aspect);
    const { recuo, livre } = assentar(modelo, meia, this.camera.aspect);
    this.acimaDoEspelho = livre;
    const y = this.olharY + this.giro;
    const x = -QUEDA + this.olharX + this.altura;
    // a cabeça acompanha: chega para o vidro ao olhar de lado, para o meio do carro ao olhar para trás
    const olho = modelo.olhoMotorista.clone();
    olho.x += Math.sin(limitar(y, -1.6, 1.6)) * 0.07 - (Math.abs(y) > 1.7 ? (Math.abs(y) - 1.7) * 0.16 : 0);
    olho.z += (1 - Math.cos(limitar(y, -1.6, 1.6))) * 0.05 - recuo * Math.max(0, 1 - Math.abs(y));
    const { sai, giro } = this.balanco.daCabeca();
    this.camera.position.copy(modelo.grupo.localToWorld(olho.add(sai)));
    const local = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI + y).multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), x));
    this.camera.quaternion.copy(modelo.grupo.quaternion).multiply(giro).multiply(local);
    this.lente((2 * Math.atan(meia / this.camera.aspect) * 180) / Math.PI, 0.045);
  }

  /** Do lado de fora, na altura do retrovisor: a roda de trás na ré, a da frente indo para a frente. */
  private naRoda(modelo: ModeloCarro, m: Manobrando, dt: number): void {
    const { roda } = this;
    const lado = m.lado || roda.lado;
    // troca de lado no corte, e não a toda hora
    if ((lado !== roda.lado || m.re !== roda.re) && (!this.pronta || this.relogio - roda.trocou > 0.9)) {
      Object.assign(roda, { lado, re: m.re, trocou: this.relogio });
      this.pronta = false;
    }
    const { de, dd, te, td } = modelo.rodas;
    const alvo = (roda.re ? (roda.lado > 0 ? te : td) : roda.lado > 0 ? de : dd).position;
    const [s, frente] = [roda.lado, roda.re ? -1 : 1];
    // apertado entre dois carros, a câmera encosta na porta
    const afastada = limitar(m.vao - 0.12, 0.2, 0.62);
    roda.afastada = this.pronta ? roda.afastada + (afastada - roda.afastada) * suavizar(dt, 0.25) : afastada;
    const { grupo } = modelo;
    this.camera.position.copy(grupo.localToWorld(new Vector3(alvo.x + s * (0.12 + roda.afastada), 1.28, alvo.z - frente * 1.62)));
    this.camera.up.set(0, 1, 0).applyQuaternion(grupo.quaternion);
    this.camera.lookAt(grupo.localToWorld(new Vector3(alvo.x + s * 0.2, 0.1, alvo.z + frente * 0.22)));
    this.camera.up.set(0, 1, 0);
    // ela fica no lugar e vira a cabeça: girar em volta da roda atravessaria o carro
    this.camera.rotateOnWorldAxis(CIMA, this.giro);
    this.camera.rotateX(this.altura);
    this.lente(62, 0.05);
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
    // o plano de perto corta a laje e as vigas que tapariam o carro
    const coberto = this.livre(new Vector3(pos.x, pos.y + 1, pos.z), CIMA, CORTE_ABERTO) < CORTE_ABERTO;
    this.lente(42, 17 - (coberto ? CORTE_CIMA + Math.min(0.22, this.inclinacao(pos.x, pos.z)) * 7 : CORTE_ABERTO));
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
    const [maisLongo, maisAlto] = [this.ficha.comprimento - PADRAO.comprimento, this.ficha.altura - PADRAO.altura];
    // a câmera não anda colada ao carro: assim se vê ele mergulhar na freada, pular na lombada e sair na frente dela
    const solta = vitrine ? null : this.balanco.deFora(Math.cos(angulo - rumoCarro - Math.PI));
    const alvo = pos.clone().add(new Vector3(0, 0.95 + maisAlto * 0.6 + (solta?.sobe ?? 0), 0));
    const dist = (vitrine ? 5.4 : a.distanciaCamera - (solta?.perto ?? 0)) + maisLongo * 0.8;
    const alto = vitrine ? 0.75 : limitar(a.alturaCamera + maisAlto - 0.95 + this.altura * 4, -0.5, 7);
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
    const chao = this.chao(this.camera.position.x, this.camera.position.z) + 0.25;
    if (this.camera.position.y < chao) this.camera.position.y = chao;
    this.camera.lookAt(alvo);
    if (solta) this.camera.rotateZ(solta.deita).rotateX(solta.treme);
    this.lente(vitrine ? 38 : 50 + solta!.abre, 0.1);
  }

  private viradaPronta(): boolean {
    return Math.abs(this.viradaLado - (this.lado > 0 ? 0 : Math.PI)) < 0.1;
  }

  /** Recomeçar a missão: a câmera volta para trás do carro. */
  zerar(): void {
    this.lado = 1;
    this.viradaLado = 0;
    this.balanco.zerar();
    this.trocar(this.nome);
  }

  private livre(de: Vector3, direcao: Vector3, ate: number): number {
    let menor = ate;
    const ponto = new Vector3();
    for (const { paredes, lugar } of [{ paredes: this.paredes, lugar: this.lugar }, ...this.outros]) {
      const [x, z] = trazer(lugar, de.x, de.z);
      const daqui = new Vector3(x, de.y, z);
      const raio = new Ray(daqui, direcao.clone().applyAxisAngle(CIMA, -lugar.rumo));
      for (const b of paredes) {
        if (b.containsPoint(daqui)) continue;
        if (raio.intersectBox(b, ponto)) menor = Math.min(menor, ponto.distanceTo(daqui));
      }
    }
    return Math.max(0.6, menor);
  }

  private lente(graus: number, perto: number): void {
    this.camera.fov = graus;
    this.camera.near = perto;
  }
}
