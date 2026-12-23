import type { Carro } from '../fisica/carro';
import { type Quat, type V3, cruz, girar, limitar, soma, sub } from '../fisica/matematica';
import { PISOS, type Piso } from '../fisica/pisos';

/** Como o pneu soa neste piso. */
interface SomDoPiso {
  /** Quanto a borracha canta ao escorregar, e com que nota: 1 é a do asfalto. */
  canta: number;
  tom: number;
  /** Quanto a nota é limpa (o Q do filtro): no piso liso é um assobio, na pedra vira ronco. */
  afina: number;
  /** Quanto ele raspa, e em que altura, em Hz: terra, pedrinha e grama não cantam, arrastam. */
  raspa: number;
  grave: number;
  /** Quanto se ouve só de rodar em cima. */
  roda: number;
}

export const SOM_DO_PISO: Readonly<Record<Piso, SomDoPiso>> = {
  asfalto: { canta: 1, tom: 1, afina: 13, raspa: 0.12, grave: 640, roda: 1 },
  asfaltoGasto: { canta: 0.8, tom: 0.93, afina: 9, raspa: 0.25, grave: 600, roda: 1.45 },
  // chão liso de garagem: o guincho é mais agudo e mais fácil
  concreto: { canta: 1.15, tom: 1.24, afina: 18, raspa: 0.06, grave: 700, roda: 0.8 },
  calcada: { canta: 0.8, tom: 1.05, afina: 10, raspa: 0.2, grave: 680, roda: 1.2 },
  paralelepipedo: { canta: 0.35, tom: 0.72, afina: 3, raspa: 0.6, grave: 560, roda: 2.1 },
  pedra: { canta: 0.22, tom: 0.62, afina: 2.5, raspa: 0.75, grave: 520, roda: 2.5 },
  grama: { canta: 0, tom: 1, afina: 3, raspa: 0.75, grave: 460, roda: 0.9 },
  terra: { canta: 0, tom: 1, afina: 3, raspa: 1, grave: 360, roda: 1.5 },
  cascalho: { canta: 0, tom: 1, afina: 3, raspa: 1.15, grave: 950, roda: 2.4 },
  lama: { canta: 0, tom: 1, afina: 3, raspa: 0.8, grave: 230, roda: 1.1 },
};

/** O que se ouve de uma roda agora. */
export interface RodaOuvida {
  piso: Piso;
  /** A borracha arrastando no chão, em m/s: 0 é roda rolando limpa. */
  arrasta: number;
  /** De 0 a 1 e pouco: a borracha cantando e o chão raspando. */
  canta: number;
  raspa: number;
  /** A nota do canto, em Hz, e o Q dela. */
  hz: number;
  afina: number;
}

/** Abaixo disto (m/s) a borracha só se torce, e não escorrega. */
const TORCE = 0.35;
/** As quatro rodas nunca cantam na mesma nota. */
const DESAFINA = [1, 1.035, 0.955, 0.985] as const;

const rampa = (v: number, de: number, ate: number) => limitar((v - de) / (ate - de), 0, 1);
const enche = (v: number, em: number) => 1 - Math.exp(-Math.max(0, v) / em);
const ler = (v: { GetX(): number; GetY(): number; GetZ(): number }): V3 => [v.GetX(), v.GetY(), v.GetZ()];

type Ouvido = Pick<Carro, 'corpo' | 'ficha' | 'pisoEm' | 'molhadoEm'> & { readonly rodas: readonly Pick<Carro['rodas'][number], 'x' | 'z' | 'esterco' | 'omega' | 'uso' | 'carga' | 'cargaNominal'>[] };

/** O quanto cada roda escorrega de verdade: a velocidade do carro em cima dela menos a que ela gira. */
export function ouvirRodas({ corpo, ficha: f, rodas, pisoEm, molhadoEm }: Ouvido): RodaOuvida[] {
  const q = corpo.GetRotation();
  const rot: Quat = [q.GetX(), q.GetY(), q.GetZ(), q.GetW()];
  const volta: Quat = [-rot[0], -rot[1], -rot[2], rot[3]];
  const pos = ler(corpo.GetPosition());
  const vel = girar(volta, ler(corpo.GetLinearVelocity()));
  const ang = girar(volta, ler(corpo.GetAngularVelocity()));
  const centro: V3 = [0, f.alturaCG, f.entreEixos * (f.pesoDianteiro - 0.5)];
  return rodas.map((r, i) => {
    const [x, , z] = soma(pos, girar(rot, [r.x, 0, r.z]));
    const piso = pisoEm(x, z);
    const som = SOM_DO_PISO[piso];
    const molhado = limitar(molhadoEm(x, z), 0, 1);
    const [vx, , vz] = soma(vel, cruz(ang, sub([r.x, 0, r.z], centro)));
    const [s, c] = [Math.sin(r.esterco), Math.cos(r.esterco)];
    const [frente, lado] = [vz * c + vx * s, vx * c - vz * s];
    const gira = r.omega * f.raioRoda;
    const peso = limitar(r.carga / r.cargaNominal, 0, 1.6);
    const arrasta = peso > 0 ? Math.hypot(frente - gira, lado) : 0;
    const travada = Math.abs(frente) > 1 && Math.abs(gira) < 0.15 * Math.abs(frente);
    return {
      piso, arrasta,
      canta: som.canta * (1 - 0.85 * molhado) * rampa(r.uso, 0.8, 1) * enche(arrasta - TORCE, 2.2) * Math.sqrt(peso),
      raspa: (som.raspa + 0.35 * molhado) * enche(arrasta - TORCE, 2.5) * peso,
      hz: som.tom * DESAFINA[i % 4]! * (560 + 380 * enche(arrasta, 7) + (travada ? 130 : 0)),
      afina: som.afina,
    };
  });
}

/** O trepidar das pedras debaixo da roda: quantas batidas por segundo e com que força, de 0 a 1. */
export function trepida(piso: Piso, v: number): { hz: number; forca: number } {
  const { tremida, passo } = PISOS[piso];
  return { hz: limitar(v / passo, 6, 140), forca: limitar(tremida / 0.012, 0, 1) * rampa(tremida, 0.003, 0.005) * rampa(v, 0.8, 7) };
}
