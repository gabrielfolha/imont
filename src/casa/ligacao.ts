import type { Scene } from 'three';
import type { Lampadas } from '../cenario/luzes';
import type { MateriaisMalha } from '../cenario/malha';
import { rumoDe } from '../fisica/matematica';
import type { CasaPorDentro } from '../historia/rotina';
import { type Forma2, formaDoCarro } from '../pessoas/mente/plano';
import type { JogoReal } from '../real/jogo-real';
import type { Indice, LoteReservado } from '../real/formato';
import type { Passeio } from '../real/passeio';
import { assentar } from './assentar';
import { Casa, DO_VIZINHO, type Morador } from './casa';
import { daDireita, daEsquerda } from './geminadas';
import type { Planta } from './formato';
import { sobrado } from './sobrado';
import { SonsDaCasa } from './sons';

/** Só interessam ao portão os carros a menos disto da casa, em metros. */
const POR_PERTO = 30;
/** Um carro no lote procura o chão a partir daqui (m) acima dele: mais alto, acharia o piso do quarto. */
const ACIMA = 1.5;

/** A casa do personagem e as duas geminadas com ela, ligadas ao jogo: o que elas precisam saber dele e o que ele pergunta a elas. */
export class CasaNoJogo {
  /** A do personagem. */
  readonly casa: Casa;
  /** Ela e as que há dos lados, com a planta virada. */
  readonly casas: readonly Casa[];
  private jogo: Pick<JogoReal, 'aPe' | 'passeio' | 'cameras' | 'som' | 'soltas'> | null = null;

  constructor(lote: LoteReservado, { geminadaDireita, geminadaEsquerda }: NonNullable<Indice['lotes']>, cena: Scene, private readonly passeio: Passeio, unicos: MateriaisMalha, lampadas: Lampadas | null) {
    const erguer = (planta: Planta, virada: boolean, { x, y, z, rumo, fundo }: LoteReservado) => new Casa(assentar(planta, virada, fundo), { x, y, z, rumo }, cena, passeio.mundo, passeio.quebra, unicos, lampadas, virada ? DO_VIZINHO : undefined);
    this.casa = erguer(sobrado, false, lote);
    this.casas = [this.casa, ...(geminadaDireita ? [erguer(daDireita, true, geminadaDireita)] : []), ...(geminadaEsquerda ? [erguer(daEsquerda, true, geminadaEsquerda)] : [])];
    const { chaoDe } = passeio;
    passeio.chaoDe = (px, pz, py) => this.altura(px, pz, py) ?? chaoDe(px, pz, py);
  }

  /** Em qual das casas está este ponto do mapa. */
  em(x: number, z: number): Casa | undefined {
    return this.casas.find((c) => c.dentro(x, z));
  }

  /** O piso debaixo deste ponto, no andar de `y`; nulo fora dos lotes. */
  altura(x: number, z: number, y: number): number | null {
    return this.em(x, z)?.altura(x, z, y) ?? null;
  }

  /** O que não sai do caminho de quem anda pela rua. */
  get estorvos(): Forma2[] {
    return this.casas.flatMap((c) => c.estorvos);
  }

  /** Chame quando o jogo tiver personagem, câmeras e som. */
  ligar(jogo: JogoReal): void {
    this.jogo = jogo;
    const { passeio } = this;
    this.casa.aoVestir = () => jogo.porCima?.abrirProvador(true);
    const { cameras } = jogo;
    const { chao } = cameras;
    cameras.chao = (x, z) => (this.em(x, z) ? (passeio.mundo.alturaAbaixo(x, jogo.modelo.grupo.position.y + ACIMA, z, 12) ?? chao(x, z)) : chao(x, z));
    for (const casa of this.casas) {
      cameras.juntar(casa.paredes, casa.lugar);
      casa.sons = new SonsDaCasa(jogo.som);
      casa.folhaDoPortao.mostrarEm(jogo.soltas.quebrados);
    }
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
    amanhecer: () => {
      for (const casa of c.casas) casa.amanhecer(c.carros());
    },
  }))(this);

  /** O chão do térreo no lote; nulo fora dele. */
  terreo = (x: number, z: number): number | null => this.em(x, z)?.terreo(x, z) ?? null;

  /** Com qual das casas a tecla F fala: a do lote em que se está ou, da rua, a do portão mais perto. */
  private qual({ pe, carro }: Morador): Casa {
    const [x, z] = pe ? [pe[0], pe[2]] : [carro.x, carro.z];
    return this.em(x, z) ?? this.casas.reduce((a, b) => (b.ateOPortao(x, z) < a.ateOPortao(x, z) ? b : a));
  }

  passo(dt: number): void {
    const { jogo, morador } = this;
    if (!jogo || !morador) return;
    const daVez = this.qual(morador);
    for (const casa of this.casas) casa.passo(dt, morador, casa === daVez);
    jogo.aPe.camera.entreParedes = !!morador.pe && this.casas.some((c) => c.entreParedes(morador.pe!));
  }

  /** `x` e `z` são de quem joga. */
  desenhar(x: number, z: number): void {
    const { position: p, matrixWorld: { elements: e } } = this.jogo!.cameras.camera;
    // a câmera olha para o -z dela
    const [rumo, onde] = [Math.atan2(-e[8]!, -e[10]!), this.em(x, z)];
    for (const casa of this.casas) {
      casa.sons?.ouvir(p.x, p.z, rumo);
      casa.desenhar(x, z, [p.x, p.y, p.z], !!onde && onde !== casa);
    }
  }

  /** O que a tecla F faz aqui. */
  get dica(): string | null {
    return this.casas.find((c) => c.dica)?.dica ?? null;
  }

  agir(): boolean {
    const { morador } = this;
    return !!morador && this.qual(morador).agir(morador);
  }
}
