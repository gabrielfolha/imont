import { Group } from 'three';
import type { Quebrados } from '../cenario/quebra/quebrados';
import { Malha, type MateriaisMalha, type Peca } from '../cenario/malha';
import type { Objeto } from '../mapa/objetos';
import { type Lugar3D, levar, levarObjeto } from '../mapa/pedaco';
import { type Quebra, foiAbaixo } from '../quebra/quebra';
import { type Reacao, reacaoDe } from '../quebra/reacoes';
import { desenharPortao } from './desenho';
import type { Planta } from './formato';
import { TRILHO, aoLongo } from './obra';
import type { Portao } from './portao';

/** Cai como a folha de qualquer portão, mas do tamanho do vão: a ponta que passa dele por trás do muro não a pode prender ali. */
function reacaoDaFolha(o: Objeto, { vao, folha, sentido }: Portao): Reacao {
  if (o.forma.tipo !== 'caixa') return reacaoDe(o);
  const [, alto, fino] = o.forma.meia;
  const r = reacaoDe({ ...o, nome: 'portao', forma: { tipo: 'caixa', meia: [vao / 2, alto, fino] } });
  const lado = (-sentido * (folha - vao)) / 2;
  return { ...r, corpo: r.corpo.map((p) => ({ ...p, em: [p.em[0] + lado, p.em[1], p.em[2]] as const })) };
}

/** A folha do portão no mundo: o desenho e o corpo que o motor leva, e que uma batida amassa ou põe no chão. */
export class FolhaDoPortao {
  /** O desenho, nas medidas do lote. */
  readonly grupo = new Group();
  readonly objeto: Objeto;
  private readonly peca: Peca;
  private readonly y: number;

  constructor(planta: Planta, private readonly portao: Portao, private readonly lugar: Lugar3D, private readonly quebra: Quebra, unicos: MateriaisMalha) {
    const { folha, vao, sentido, ponta, meio } = portao;
    const m = new Malha();
    // por entre as barras a câmera passa; a chapa tapa
    const nome = planta.portao.desenho === 'chapa' ? 'portao' : 'grade';
    m.peca(nome, 0, 0, () => desenharPortao(m, planta, folha, vao, sentido < 0 ? 1 : -1));
    this.peca = m.derrubaveis[0]!;
    const g = m.montar(unicos);
    if (sentido > 0) g.rotation.y = Math.PI;
    this.grupo.add(g);
    this.grupo.position.set(ponta, 0, TRILHO);
    const o = aoLongo(nome, true, meio - folha / 2, meio + folha / 2, 0.04, planta.portao.alto, TRILHO - 0.03, TRILHO + 0.03);
    this.y = o.pos[1];
    this.objeto = levarObjeto(lugar, { ...o, reacao: reacaoDaFolha(o, portao) });
    quebra.mundo.por(this.objeto);
  }

  /** Saiu do trilho: o motor já não a leva. */
  get caida(): boolean {
    return foiAbaixo(this.quebra.mexidos.get(this.objeto));
  }

  /** Quem desenha o que quebrou precisa saber qual é o desenho dela, esteja ela onde estiver. */
  mostrarEm(quebrados: Quebrados): void {
    quebrados.registrarDono(this.objeto, this.peca);
  }

  /** O desenho e o corpo vão para onde a conta do portão diz. */
  seguir(): void {
    const { portao: p, grupo } = this;
    grupo.position.x = p.ponta + p.sentido * p.x;
    grupo.updateMatrixWorld(true);
    this.quebra.mudar(this.objeto, levar(this.lugar, [p.meio, this.y, TRILHO]));
  }

  /** Inteira outra vez, no trilho. Se tinha caído, volta aberta ou fechada. */
  consertar(aberta: boolean): void {
    if (this.caida) this.portao.por(aberta);
    this.quebra.consertar([this.objeto]);
    this.seguir();
  }
}
