import type { Group, Scene, Vector3 } from 'three';
import { montarMapa } from '../cenario';
import { Lampadas } from '../cenario/luzes';
import type { MateriaisMalha } from '../cenario/malha';
import { criarMateriais } from '../cenario/materiais';
import { ChaoDosPneus } from '../fisica/chao-pneu';
import { CAMADA } from '../fisica/jolt';
import type { Mundo } from '../fisica/mundo';
import type { Piso, PisoEm } from '../fisica/pisos';
import type { RestauranteNaCidade } from '../lugares/restaurante/na-cidade';
import type { MalhaFaixa } from '../mapa/malha';
import type { Cameras } from '../tela/cameras';

/** Daqui para lá (m) o lote não aparece: a neblina e as casas da frente já o esconderam. */
const VER = 220;

/** Todas as malhas numa só, do jeito que a física pede. */
function juntar(malhas: readonly MalhaFaixa[]): { posicoes: Float32Array; indices: Uint32Array } {
  const posicoes: number[] = [];
  const indices: number[] = [];
  for (const m of malhas) {
    const n = posicoes.length / 3;
    for (const v of m.posicoes) posicoes.push(v);
    for (const i of m.indices) indices.push(i + n);
  }
  return { posicoes: Float32Array.from(posicoes), indices: Uint32Array.from(indices) };
}

/**
 * Um lote desenhado à mão dentro da cidade, com chão, paredes, luz e câmera dele. A cidade já deixou o terreno vazio e mais
 * baixo ali. Fica na física o tempo todo: são poucas caixas paradas, e assim um carro guardado lá nunca perde o chão.
 */
export class Lote {
  private readonly montado: { grupo: Group; alto: Group };
  private readonly lampadas = new Lampadas();

  constructor(readonly casa: RestauranteNaCidade, cena: Scene, mundo: Mundo, unicos: MateriaisMalha) {
    const { mapa } = casa;
    const { posicoes, indices } = juntar(mapa.malhas());
    mundo.porMalha(posicoes, indices, [0, 0, 0], CAMADA.chao, 0.6);
    for (const o of mapa.fixos) mundo.porObjeto(o);
    // o pneu sente os dois chãos na divisa, e só o da cidade longe dela
    const [cidade, daqui] = [mundo.chao, new ChaoDosPneus(mapa.malhas())];
    mundo.chao = {
      contatos: (pneu, centro, eixo) => {
        const la = cidade.contatos(pneu, centro, eixo);
        return casa.dentro(centro[0], centro[2], 1) ? [...la, ...daqui.contatos(pneu, centro, eixo)] : la;
      },
    };
    this.montado = montarMapa(criarMateriais(), unicos, mapa);
    this.lampadas.usar(mapa.lampadas);
    // as luzes entram antes de a placa compilar os materiais: a conta delas é a mesma perto e longe daqui
    cena.add(this.montado.grupo, this.montado.alto, this.lampadas.grupo);
  }

  /** O piso daqui dentro; fora do lote, o da cidade. */
  pisoEm(cidade: PisoEm): PisoEm {
    return (x, z): Piso => (this.casa.dentro(x, z) ? this.casa.mapa.piso(x, z) : cidade(x, z));
  }

  /** As câmeras respeitam as paredes e o andar em que se está; `altura` é a do carro. */
  porCameras(cameras: Cameras, altura: () => number): void {
    const { chao } = cameras;
    const { casa } = this;
    cameras.usarMapa(casa.mapa, casa.lugar);
    cameras.chao = (x, z) => (casa.dentro(x, z) ? casa.mapa.altura(x, z, altura() + 0.3) : chao(x, z));
    cameras.inclinacao = (x, z) => {
      if (!casa.dentro(x, z, -1)) return 0;
      const [a, b] = [cameras.chao(x + 1, z) - cameras.chao(x - 1, z), cameras.chao(x, z + 1) - cameras.chao(x, z - 1)];
      return Math.hypot(a, b) / 2;
    };
  }

  /** Um quadro. `deCima`: a câmera está acima do carro, e o que taparia ele some. */
  seguir(quem: Vector3, deCima: boolean): void {
    const { grupo, alto } = this.montado;
    const { x, z } = this.casa.lugar;
    grupo.visible = Math.hypot(quem.x - x, quem.z - z) < VER;
    alto.visible = grupo.visible && !deCima;
    this.lampadas.seguir(quem);
  }
}
