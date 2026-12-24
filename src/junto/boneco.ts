import type { Scene, Vector3 } from 'three';
import type { V3 } from '../fisica/matematica';
import { Animador } from '../pessoas/anim/animador';
import { type Aparencia, UNIFORMES } from '../pessoas/aparencia';
import { Corpo3D, NIVEIS } from '../pessoas/corpo3d';
import { criarEsqueleto } from '../pessoas/esqueleto';
import { type Veste, aparenciaDe } from '../pessoas/eu';
import { type CarroComPortas, PelaPorta } from '../pessoas/pela-porta';
import { sumico } from '../pessoas/sumir';
import type { EstadoDaPessoa } from './mensagens';
import type { PoseDaPessoa } from './rastro';

/** Altura do chão embaixo de um ponto, procurando de `de` para baixo até `ate` metros; nulo se ali não há. */
export type ChaoPerto = (x: number, z: number, de: number, ate: number) => number | null;

/** De mais longe que isto, em metros, os pés não procuram o chão: vale a altura que ele contou. E de mais longe ainda, ninguém o vê. */
const [PISA, SOME] = [40, 260];
const SOMBRA_ATE = 40;
/** Em quantos segundos some a diferença entre onde a porta o deixou e onde ele já está. */
const EMENDA = 0.22;
/** E em quantos segundos ele some na porta de um prédio que aqui não está aberto. */
const SOME_EM = 0.25;

/** Como o amigo se fez. De uniforme, o colete tem a cor dele na sala; de folga, quem a mostra é só o nome. */
export function roupaDoAmigo(veste: Veste | null, cor: string): Aparencia {
  const a = veste ? aparenciaDe(veste.eu, veste.uniforme) : UNIFORMES.manobrista;
  return a.colete ? { ...a, colete: cor } : a;
}

/** O corpo de um amigo: anda, entra e sai do carro com as mesmas animações de quem joga. Só desenho. */
export class Boneco {
  private readonly corpo: Corpo3D;
  private readonly animador: Animador;
  private readonly porta: PelaPorta;
  private modo: EstadoDaPessoa['modo'] | null = null;
  private carro: CarroComPortas | null = null;
  private y = 0;
  private dePerto = true;
  private emenda: [number, number] = [0, 0];
  /** Entrou onde daqui não se vê: 1 é não estar mais na tela. */
  private some: number | null = null;
  private abrindo = false;

  constructor(private readonly cena: Scene, aparencia: Aparencia, private readonly chao: ChaoPerto) {
    const esqueleto = criarEsqueleto(aparencia);
    this.corpo = new Corpo3D(aparencia, esqueleto, 1);
    const em = (x: number, z: number, de: number, ate: number) => (this.dePerto ? (this.chao(x, z, de, ate) ?? this.y) : this.y);
    this.animador = new Animador(esqueleto, aparencia, 41, (x, z) => em(x, z, this.y + 0.55, 1.5));
    this.porta = new PelaPorta(this.animador, this.corpo, em);
    this.corpo.malha.visible = false;
    cena.add(this.corpo.malha);
  }

  /** Um pouco acima da cabeça, onde fica o nome. */
  get alto(): V3 {
    const dentro = this.modo !== 'aPe' && this.carro !== null;
    const [x, y, z] = dentro ? this.porta.cabeca : this.animador.armacao.onde('cabeca');
    return [x, dentro ? this.carro!.foto().pos[1] + this.carro!.ficha.altura + 0.22 : y + 0.3, z];
  }

  get visivel(): boolean {
    return this.corpo.malha.visible;
  }

  esconder(): void {
    this.corpo.malha.visible = false;
    this.some = null;
  }

  /** Já está assim, sem passar pela porta: acabou de aparecer, ou a notícia se perdeu. */
  private cortar(modo: 'dentro' | 'aPe', p: PoseDaPessoa): void {
    this.porta.largar();
    this.animador.cortar();
    this.modo = modo;
    this.emenda = [0, 0];
    if (modo === 'aPe') this.animador.colocar({ x: p.pos[0], y: this.y, z: p.pos[2], rumo: p.rumo, vx: p.vx, vz: p.vz });
  }

  /** Acompanha o que ele conta que está fazendo. Quem passa pela porta aqui leva o mesmo tempo que lá. */
  private acompanhar(dt: number, e: EstadoDaPessoa, p: PoseDaPessoa): void {
    const { porta } = this;
    if (!this.carro) return void (this.modo === 'aPe' || this.cortar('aPe', p));
    if (this.modo === null) return this.cortar(e.modo === 'aPe' || e.modo === 'entrando' ? 'aPe' : 'dentro', p);
    if (this.modo === 'aPe') {
      if (e.modo === 'aPe') return;
      porta.banco = e.carona === null ? 'E' : 'D';
      const vao = e.modo === 'entrando' ? porta.vaos(() => []).find((v) => v.lado === e.porta) : undefined;
      if (!vao) return this.cortar('dentro', p);
      porta.entrar(vao, p.rumo);
      this.modo = 'entrando';
    } else if (this.modo === 'dentro') {
      if (e.modo === 'aPe') return this.cortar('aPe', p);
      if (e.modo !== 'saindo') return;
      const vao = porta.vaos(() => []).find((v) => v.lado === e.porta);
      if (!vao) return;
      porta.sair(vao);
      this.modo = 'saindo';
    }
    const fim = porta.avancar(dt);
    if (!fim) {
      // desistiu no meio, ou já está longe dali
      if (this.modo === 'entrando' && e.modo === 'aPe' && Math.hypot(p.vx, p.vz) > 0.6) this.cortar('aPe', p);
      return;
    }
    if (fim.sentido === 'entrar') return void (this.modo = 'dentro');
    this.modo = 'aPe';
    this.animador.colocar({ x: fim.vao.x, y: fim.y, z: fim.vao.z, rumo: fim.vao.rumo, vx: 0, vz: 0 });
    this.emenda = [fim.vao.x - p.pos[0], fim.vao.z - p.pos[2]];
    if (Math.hypot(...this.emenda) > 3) this.emenda = [0, 0];
  }

  /** `carro` é aquele em que ele está ou de que chega perto; nulo se não está na tela com portas. `dentro`: passou por uma porta que aqui está fechada. */
  desenhar(dt: number, e: EstadoDaPessoa, p: PoseDaPessoa, carro: CarroComPortas | null, olho: Vector3, dentro = false): void {
    if (carro?.modelo !== this.carro?.modelo) {
      this.porta.largar();
      // sem carro na tela, quem estava dentro dele some com ele
      if (this.modo !== 'aPe') this.modo = null;
      if (carro) this.porta.assumir(carro, false);
      this.carro = carro;
    }
    this.y = p.pos[1];
    const onde = e.modo === 'aPe' || !carro ? p.pos : carro.foto().pos;
    const longe = Math.hypot(onde[0] - olho.x, onde[1] + 1 - olho.y, onde[2] - olho.z);
    this.dePerto = longe < PISA;
    this.corpo.malha.visible = longe < SOME && (carro !== null || e.modo === 'aPe' || e.modo === 'entrando');
    this.some = this.some === null ? Number(dentro) : Math.min(1, Math.max(0, this.some + (dentro ? dt : -dt) / SOME_EM));
    if (this.some === 1) this.corpo.malha.visible = false;
    if (!this.visivel) return void (this.modo = null);
    this.acompanhar(dt, e, p);
    this.detalhar(longe);
    if (this.modo !== 'aPe') {
      this.corpo.sumida = 0;
      return this.porta.posar(dt);
    }
    const sobra = Math.exp(-dt / EMENDA);
    this.emenda = [this.emenda[0] * sobra, this.emenda[1] * sobra];
    const [x, z] = [p.pos[0] + this.emenda[0], p.pos[2] + this.emenda[1]];
    this.animador.encara = Math.abs(e.olha) > 0.05 ? { h: e.olha, v: 0 } : null;
    if (e.abre && !this.abrindo) this.animador.fazer('porta');
    this.abrindo = e.abre;
    this.animador.atualizar(dt, { x, y: this.y, z, rumo: p.rumo, vx: p.vx, vz: p.vz });
    this.corpo.sumida = Math.max(this.some, sumico(olho, [x, this.y, z]));
    this.corpo.mostrar(this.animador.armacao, [x, this.y + 0.9, z]);
  }

  private detalhar(longe: number): void {
    const { corpo } = this;
    let quer = NIVEIS.findIndex((n) => longe < n.ate);
    // um metro de tolerância, para a malha não ficar trocando na divisa
    if (quer === corpo.nivelAtual + 1 && longe < NIVEIS[corpo.nivelAtual]!.ate + 1) quer = corpo.nivelAtual;
    corpo.definirNivel(quer);
    corpo.malha.castShadow = longe < SOMBRA_ATE;
  }

  destruir(): void {
    this.porta.largar();
    this.cena.remove(this.corpo.malha);
    this.corpo.destruir();
  }
}
