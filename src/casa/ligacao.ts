import type { Scene } from 'three';
import type { Lampadas } from '../cenario/luzes';
import type { MateriaisMalha } from '../cenario/malha';
import { rumoDe } from '../fisica/matematica';
import type { CasaPorDentro } from '../historia/rotina';
import { type Forma2, formaDoCarro } from '../pessoas/mente/plano';
import type { JogoReal } from '../real/jogo-real';
import type { LoteReservado } from '../real/formato';
import type { Passeio } from '../real/passeio';
import { assentar } from './assentar';
import { Casa, type Morador } from './casa';
import { sobrado } from './sobrado';
import { SonsDaCasa } from './sons';

/** Só interessam ao portão os carros a menos disto da casa, em metros. */
const POR_PERTO = 30;
/** Um carro no lote procura o chão a partir daqui (m) acima dele: mais alto, acharia o piso do quarto. */
const ACIMA = 1.5;

/** A casa do personagem ligada ao jogo: o que ela precisa saber dele e o que ele pergunta a ela. */
export class CasaNoJogo {
  readonly casa: Casa;
  private jogo: Pick<JogoReal, 'aPe' | 'passeio' | 'cameras' | 'som' | 'soltas'> | null = null;

  constructor(lote: LoteReservado, cena: Scene, private readonly passeio: Passeio, unicos: MateriaisMalha, lampadas: Lampadas | null) {
    const { x, y, z, rumo, fundo } = lote;
    this.casa = new Casa(assentar(sobrado, false, fundo), { x, y, z, rumo }, cena, passeio.mundo, passeio.quebra, unicos, lampadas);
    const { chaoDe } = passeio;
    passeio.chaoDe = (px, pz, py) => this.casa.altura(px, pz, py) ?? chaoDe(px, pz, py);
  }

  /** Chame quando o jogo tiver personagem, câmeras e som. */
  ligar(jogo: JogoReal): void {
    this.jogo = jogo;
    const { casa, passeio } = this;
    const { cameras } = jogo;
    const { chao } = cameras;
    cameras.chao = (x, z) => (casa.dentro(x, z) ? (passeio.mundo.alturaAbaixo(x, jogo.modelo.grupo.position.y + ACIMA, z, 12) ?? chao(x, z)) : chao(x, z));
    cameras.juntar(casa.paredes, casa.lugar);
    casa.sons = new SonsDaCasa(jogo.som);
    casa.folhaDoPortao.mostrarEm(jogo.soltas.quebrados);
  }

  /** Quem joga, a pé ou ao volante; nulo no meio de abrir a porta de um carro. */
  private get morador(): Morador | null {
    const { jogo } = this;
    if (!jogo) return null;
    const { aPe, passeio } = jogo;
    const { modo, pe } = aPe.quem;
    if (modo !== 'aPe' && modo !== 'dentro') return null;
    const { carro, cambio } = passeio;
    const { objeto: { pos, rot } } = passeio.dele;
    return {
      pe: modo === 'aPe' ? pe : null,
      olha: aPe.camera.rumo,
      carroNaMao: aPe.podeEntrar,
      carro: { x: pos[0], z: pos[2], rumo: rumoDe(rot), velocidade: carro.velocidade, re: cambio.marcha === 'R' },
      carros: this.carros,
    };
  }

  /** Os carros por perto, vistos de cima. */
  private readonly carros = (): Forma2[] => {
    const { passeio: { frota }, casa: { lugar } } = this;
    return frota.carros.flatMap(({ carro: { ficha }, objeto: o }) => (Math.hypot(o.pos[0] - lugar.x, o.pos[2] - lugar.z) < POR_PERTO ? [formaDoCarro(ficha, o.pos[0], o.pos[2], rumoDe(o.rot))] : []));
  };

  /** O que o dia precisa saber dela: onde se dorme, onde se acorda e onde o carro amanhece. */
  readonly interior: CasaPorDentro = ((c: CasaNoJogo) => ({
    get naCama() {
      const { morador } = c;
      return !!morador?.pe && c.casa.naCama(morador.pe, morador.olha);
    },
    get acorda() {
      return c.casa.aoAcordar!;
    },
    get vaga() {
      return c.casa.vaga;
    },
    amanhecer: () => c.casa.amanhecer(c.carros()),
  }))(this);

  /** O chão do térreo no lote; nulo fora dele. */
  terreo = (x: number, z: number): number | null => this.casa.terreo(x, z);

  passo(dt: number): void {
    const { jogo, morador } = this;
    if (!jogo || !morador) return;
    this.casa.passo(dt, morador);
    jogo.aPe.camera.entreParedes = !!morador.pe && this.casa.entreParedes(morador.pe);
  }

  /** `x` e `z` são de quem joga. */
  desenhar(x: number, z: number): void {
    const { position: p, matrixWorld: { elements: e } } = this.jogo!.cameras.camera;
    // a câmera olha para o -z dela
    this.casa.sons?.ouvir(p.x, p.z, Math.atan2(-e[8]!, -e[10]!));
    this.casa.desenhar(x, z, [p.x, p.y, p.z]);
  }

  /** O que a tecla F faz aqui. */
  get dica(): string | null {
    return this.casa.dica;
  }

  agir(): boolean {
    const { morador } = this;
    return !!morador && this.casa.agir(morador);
  }
}
