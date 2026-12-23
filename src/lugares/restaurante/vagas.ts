import type { FichaCarro } from '../../carros';
import { pontas } from '../../fisica/forma';
import type { Vaga } from '../../mapa/vaga';
import { ANDAR, VAGA } from './medidas';

/** A é a parede da entrada; B, o miolo e a saída; C, o andar de cima. Cada um tem a sua cor na parede. */
export type Setor = 'A' | 'B' | 'C';

/** Vaga numerada do estacionamento. `vaga.rumo` é o de quem entra de ré: bico para o corredor. */
export interface VagaMarcada {
  id: string;
  setor: Setor;
  /** Como está pintada no chão, na parede e no pilar: "A 07". */
  nome: string;
  vaga: Vaga;
  /** Vagas cuja saída passa por esta: com carro aqui, quem está nelas fica preso. */
  prende: readonly string[];
  /** Baliza entre duas outras, em vez de vaga de frente para o corredor. */
  paralela?: boolean;
}

const { largura: l, comprimento: c } = VAGA;
const marca = (n: number): Pick<VagaMarcada, 'id' | 'setor' | 'nome'> => {
  const setor = n > 100 ? 'C' : n > 10 ? 'B' : 'A';
  return { id: String(n), setor, nome: `${setor} ${String(n).padStart(2, '0')}` };
};
const lista: VagaMarcada[] = [];
const por = (id: number, x: number, z: number, rumo: number, prende: readonly number[] = [], y = 0) =>
  lista.push({ ...marca(id), vaga: { x, z, rumo, largura: l, comprimento: c, y }, prende: prende.map(String) });

// parede do lado da entrada, 1 a 10
for (let i = 0; i < 10; i++) por(i + 1, 12.05 + c / 2, 1.2 + (i + 0.5) * l, -Math.PI / 2);
// miolo: a fileira da frente (11 a 16) prende a de trás (17 a 22)
for (let i = 0; i < 6; i++) por(i + 11, 4.8 - (i + 0.5) * l, 15.8 + c / 2, Math.PI, [i + 17]);
for (let i = 0; i < 6; i++) por(i + 17, 4.8 - (i + 0.5) * l, 20.6 + c / 2, Math.PI);
// balizas da saída, 23 a 25
for (let i = 0; i < 3; i++) {
  lista.push({ ...marca(23 + i), paralela: true, prende: [], vaga: { x: -15.75, z: 2.1 + (i + 0.5) * 5.6, rumo: Math.PI, largura: 2.2, comprimento: 5.6, y: 0 } });
}
// andar de cima: fundo (101 a 111), frente (112 a 121), as duas do corredor (122 e 123) e as duas da chegada (124 e 125)
for (let i = 0; i < 11; i++) por(101 + i, 16.8 - (i + 0.5) * l, 20.7 + c / 2, Math.PI, [], ANDAR.y);
for (let i = 0; i < 10; i++) por(112 + i, 16.8 - (i + 0.5) * l, 10.55 + c / 2, 0, [], ANDAR.y);
por(122, 14.4, 16.7, -Math.PI / 2, [101, 102, 112, 113], ANDAR.y);
por(123, 14.4, 19.3, -Math.PI / 2, [101, 102, 112, 113], ANDAR.y);
for (let i = 0; i < 2; i++) por(124 + i, -11.8 - (i + 0.5) * l, 10.55 + c / 2, 0, [], ANDAR.y);

export const VAGAS: readonly VagaMarcada[] = lista;
const porId = new Map(lista.map((v) => [v.id, v]));

export function vagaDe(id: string): VagaMarcada {
  const v = porId.get(id);
  if (!v) throw new Error(`Não existe a vaga ${id}`);
  return v;
}

/** Onde fica a origem do carro (meio do entre-eixos) para a carroceria ficar no meio da vaga. */
export function centrado(v: Vaga, f: FichaCarro): Vaga {
  const { frente, traseira } = pontas(f);
  const d = (frente + traseira) / 2;
  return { ...v, x: v.x - Math.sin(v.rumo) * d, z: v.z - Math.cos(v.rumo) * d };
}
