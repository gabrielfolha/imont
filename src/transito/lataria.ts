import type { Quaternion, Vector3 } from 'three';
import type { FichaCarro, ModeloCarro } from '../carros';
import type { FotoCarro } from '../fisica/carro';

/** Onde o carro está e como estão as rodas dele. */
export interface Postura {
  pos: Vector3;
  rot: Quaternion;
  /** Quanto as rodas já rolaram, em radianos. */
  giro: number;
  /** Para onde apontam as da frente, positivo para a esquerda. */
  esterco: number;
  /** Carroceria que abaixa o bico ao frear, em radianos. */
  mergulho: number;
  /** Cada roda por si, para quem está na física: de, dd, te, td. Sem isto valem `giro` e `esterco`. */
  rodas?: FotoCarro['rodas'] | null;
}

/** Brilho de cada lanterna, de 0 a 1. */
export type Lanternas = Record<'freio' | 're' | 'farol' | 'setaEsquerda' | 'setaDireita', number>;

/** O desenho de um carro do trânsito, seja no lote ou num modelo só dele. */
export interface Lataria {
  readonly ficha: FichaCarro;
  mover(p: Postura): void;
  acender(l: Lanternas): void;
  mostrar(sim: boolean): void;
  pintar(cor: string): void;
  /** Mostra ou esconde quem está ao volante. */
  ocupar(sim: boolean): void;
}

/** Brilho cheio de cada lâmpada no material dos modelos. */
const CHEIO: Lanternas = { freio: 1.9, re: 2.5, farol: 1.2, setaEsquerda: 2.6, setaDireita: 2.6 };

/** Um modelo inteiro, com material próprio: para o ônibus, que abre as portas. */
export class ModeloSo implements Lataria {
  constructor(readonly ficha: FichaCarro, readonly modelo: ModeloCarro) {
    for (const r of Object.values(modelo.rodas)) r.rotation.order = 'YXZ';
  }

  mover({ pos, rot, giro, esterco }: Postura): void {
    const { grupo, rodas, volante } = this.modelo;
    grupo.position.copy(pos);
    grupo.quaternion.copy(rot);
    rodas.de.rotation.set(giro, esterco, 0);
    rodas.dd.rotation.set(giro, esterco, 0);
    rodas.te.rotation.x = rodas.td.rotation.x = giro;
    volante.rotation.z = -esterco * 9;
  }

  acender(l: Lanternas): void {
    for (const k of Object.keys(CHEIO) as (keyof Lanternas)[]) this.modelo.luzes[k].emissiveIntensity = l[k] * CHEIO[k];
  }

  mostrar(sim: boolean): void {
    this.modelo.grupo.visible = sim;
  }

  pintar(cor: string): void {
    this.modelo.definirCor(cor, 'solido');
  }

  ocupar(): void {}
}
