import type { FichaCarro } from '../carros';
import type { Objeto } from '../mapa/objetos';
import { meiaLargura } from '../fisica/forma';
import type { V3 } from '../fisica/matematica';
import { contornoDe, dentroDe, noMapa } from './arredores';

/** 'E' é o lado do motorista. */
export type LadoPorta = 'E' | 'D';

export interface Porta {
  /** Dá para uma pessoa passar por ela. */
  livre: boolean;
  /** Espaço ao lado da lataria, em metros, até o máximo que interessa a uma porta. */
  folga: number;
}

export type Portas = Readonly<Record<LadoPorta, Porta>>;

/** Uma porta aberta inteira precisa de mais ou menos isto, em metros. */
const TODA = 1.4;
/** Menos que isto ninguém passa. */
const MINIMO = 0.47;
const COMPRIMENTO = 1.05;
const PASSO = 0.04;

/** O espaço para abrir cada porta da frente do carro parado em `pos`, com o que há em volta. */
export function medirPortas(f: FichaCarro, pos: V3, rumo: number, emVolta: readonly Objeto[]): Portas {
  const alcance = f.largura / 2 + TODA;
  const perto = emVolta
    .filter((o) => Math.abs(o.pos[1] - pos[1]) < 3 && Math.hypot(o.pos[0] - pos[0], o.pos[2] - pos[2]) < alcance + raio(o))
    .map(contornoDe);
  // a dobradiça fica logo atrás da caixa de roda
  const frente = f.entreEixos / 2 - f.raioRoda - 0.12;
  const medir = (lado: 1 | -1): Porta => {
    let folga = TODA;
    for (let z = frente - COMPRIMENTO; z <= frente + 1e-6; z += COMPRIMENTO / 5) {
      const lata = meiaLargura(f, z);
      for (let d = PASSO; d < folga; d += PASSO) {
        const [p] = noMapa([[lado * (lata + d), z]], pos[0], pos[2], rumo);
        if (perto.some((c) => dentroDe(p!, c))) folga = d;
      }
    }
    return { livre: folga >= MINIMO, folga };
  };
  return { E: medir(1), D: medir(-1) };
}

function raio({ forma }: Objeto): number {
  if (forma.tipo === 'caixa') return Math.hypot(forma.meia[0], forma.meia[2]);
  return forma.tipo === 'cilindro' ? forma.raio : forma.ficha.comprimento;
}
