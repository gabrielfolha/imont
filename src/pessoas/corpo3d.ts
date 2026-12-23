import { Bone, BufferGeometry, Float32BufferAttribute, Matrix4, type MeshStandardMaterial, Skeleton, SkinnedMesh, Sphere, Vector3 } from 'three';
import type { V3 } from '../fisica/matematica';
import type { Armacao } from './anim/pose';
import type { Aparencia } from './aparencia';
import type { Servico } from '../vida/servicos';
import { tecerAosPoucos, tecerPessoa } from './corpo';
import { dadosDoCorpo } from './corpo/dados';
import { type Esqueleto, O, TOTAL_OSSOS } from './esqueleto';
import { criarMaterialPessoa } from './material';

/** Esqueleto que recebe as matrizes prontas da animação, sem passar por objetos do Three.js. */
class EsqueletoDireto extends Skeleton {
  constructor() {
    super(Array.from({ length: TOTAL_OSSOS }, () => new Bone()), Array.from({ length: TOTAL_OSSOS }, () => new Matrix4()));
    this.computeBoneTexture();
  }
  override update(): void {
    // as matrizes chegam por `escrever`
  }
}

const materiais: Partial<Record<'perto' | 'longe', MeshStandardMaterial>> = {};
/** O de longe serve também para quem viaja sentado nos carros da rua. */
export const materialPessoa = (perto = false): MeshStandardMaterial => (materiais[perto ? 'perto' : 'longe'] ??= criarMaterialPessoa(perto));

/** De perto, no meio e longe: até quantos metros vale cada malha. */
export const NIVEIS = [{ ate: 9 }, { ate: 24 }, { ate: Infinity }] as const;

/** Um ponto só, para quem ainda não tem malha: não desenha nada. */
export const semMalha = (): BufferGeometry => new BufferGeometry().setAttribute('position', new Float32BufferAttribute(9, 3));
const VAZIA = semMalha();

const NA_MAO = [O.sacolaE, O.sacolaD, O.celular, O.chave, O.nota];

let livre = 0;
/** Uma malha por quadro: quem chega junto não engasga o jogo. */
const podeTecer = (): boolean => performance.now() > livre;

/** Milissegundos de costura por quadro, e quanto se espera até o quadro seguinte. */
const COSTURA = 4;
const OUTRO_QUADRO = 8;
/** Parada este tempo, em ms, a costura de quem se afastou dá lugar à de outro. */
const LARGADA = 300;
/** A malha que está sendo tecida aos poucos: uma por vez na rua inteira. */
let costura: { de: Corpo3D; n: number; passos: Servico<BufferGeometry | null>; mexida: number } | null = null;

/** Uma pessoa desenhada. A malha de cada nível só é tecida quando alguém chega perto o bastante para vê-la. */
export class Corpo3D {
  readonly malha: SkinnedMesh;
  private readonly esqueletoDireto = new EsqueletoDireto();
  private readonly geometrias: (BufferGeometry | undefined)[] = [];
  /** O nível que está na tela (-1: nenhum ainda) e o que a distância pede. */
  private nivel = -1;
  private readonly centro = new Vector3();
  /** Quanto sumiu por estar colada na câmera: 0 é inteira, 1 não se vê. A sombra fica. */
  sumida = 0;

  constructor(readonly aparencia: Aparencia, readonly esqueleto: Esqueleto, private quer = 2) {
    this.malha = new SkinnedMesh(VAZIA, materialPessoa());
    this.malha.castShadow = this.malha.receiveShadow = true;
    this.malha.bindMode = 'detached';
    this.malha.bind(this.esqueletoDireto, new Matrix4());
    this.malha.boundingSphere = new Sphere(new Vector3(0, 0, 0), 1.25);
    // a posição vai direto na matriz do mundo
    this.malha.matrixAutoUpdate = this.malha.matrixWorldAutoUpdate = false;
    this.vestir();
  }

  /** Tece a malha deste nível antes de alguém precisar dela (custa alguns milissegundos). */
  preparar(n: number): void {
    if (dadosDoCorpo()) this.geometrias[n] ??= tecerPessoa(this.aparencia, this.esqueleto, n)!;
  }

  /** Tece agora a malha que vai ser pedida daqui a pouco, se a vez estiver livre. */
  adiantar(n: number): void {
    if (this.nivel === this.quer) this.tecer(n);
  }

  private tecer(n: number): void {
    if (this.geometrias[n] || !podeTecer() || !dadosDoCorpo()) return;
    const agora = performance.now();
    if (costura?.de !== this || costura.n !== n) {
      if (costura && costura.de !== this && agora - costura.mexida < LARGADA) return;
      costura = { de: this, n, passos: tecerAosPoucos(this.aparencia, this.esqueleto, n), mexida: agora };
    }
    let r;
    do r = costura.passos.next(); while (!r.done && performance.now() - agora < COSTURA);
    costura.mexida = performance.now();
    livre = costura.mexida + OUTRO_QUADRO;
    if (!r.done) return;
    costura = null;
    if (r.value) this.geometrias[n] = r.value;
  }

  /** Troca para a malha pedida, assim que o corpo tiver chegado e for a vez dela. Até lá vale a que houver. */
  private vestir(): void {
    if (this.nivel === this.quer) return;
    if (!this.geometrias[this.quer]) {
      if (!podeTecer()) return;
      // quem já tem alguma malha espera a outra com ela no corpo
      if (this.nivel >= 0) this.tecer(this.quer);
      else this.preparar(this.quer);
      if (!this.geometrias[this.quer]) return;
      if (this.nivel < 0) livre = performance.now() + 12;
    }
    this.nivel = this.quer;
    this.malha.geometry = this.geometrias[this.nivel]!;
    this.malha.material = materialPessoa(this.nivel < 2);
  }

  definirNivel(n: number): void {
    this.quer = n;
    this.vestir();
  }

  get nivelAtual(): number {
    return this.quer;
  }

  /** Leva a pose para a placa de vídeo. `centro` é onde a pessoa está, para o corte do que não aparece. */
  mostrar(a: Armacao, centro: V3): void {
    this.vestir();
    const { geometry: g } = this.malha;
    g.setDrawRange(0, NA_MAO.some((i) => a.s[i * 3]! > 0.01) ? Infinity : (g.userData.maosVazias as number | undefined) ?? Infinity);
    const matrizes = this.esqueletoDireto.boneMatrices as Float32Array;
    a.escrever(matrizes, centro);
    // este número da matriz é sempre zero, e o desenho o lê como sumiço: cada pessoa some sozinha com um material só
    matrizes[3] = this.sumida;
    if (this.esqueletoDireto.boneTexture) this.esqueletoDireto.boneTexture.needsUpdate = true;
    this.centro.set(...centro);
    this.malha.matrixWorld.makeTranslation(...centro);
  }

  /** Pose resolvida no espaço de outra coisa (o carro): `centro` é onde a pessoa está nele e `onde` a matriz dele no mundo. */
  mostrarEm(a: Armacao, centro: V3, onde: Matrix4): void {
    this.mostrar(a, centro);
    this.malha.matrixWorld.premultiply(onde);
  }

  /** Leva a última pose um pouco adiante, nos quadros em que ela não é calculada. */
  arrastar(dx: number, dy: number, dz: number): void {
    const { x, y, z } = this.centro;
    this.malha.matrixWorld.makeTranslation(x + dx, y + dy, z + dz);
  }

  destruir(): void {
    this.esqueletoDireto.dispose();
    for (const g of this.geometrias) g?.dispose();
  }
}
