import type { BufferGeometry } from 'three';
import type { Aparencia } from '../aparencia';
import { type Esqueleto, O } from '../esqueleto';
import { tecerAvental, tecerBolsas, tecerChapeu, tecerGola, tecerNaMao, tecerOculos } from './acessorios';
import { criarRosto, tecerCabeca } from './cabeca';
import { tecerCabelo } from './cabelo';
import { tecerBraco, tecerPerna } from './membros';
import { tecerPe } from './pes';
import { Tecelao, degrau } from './tecelao';
import { tecerRegata } from './regata';
import { criarTronco, tecerPescoco, tecerSaia, tecerTronco } from './tronco';

/** Pele inteira de uma pessoa, numa malha só. `detalhe` 1 é de perto; 0,5 e 0,25 são para longe. */
export function tecerPessoa(a: Aparencia, e: Esqueleto, detalhe = 1): BufferGeometry {
  const t = new Tecelao(detalhe);
  const b = criarTronco(e);
  const { k, ombro } = e.medidas;
  const queixo = e.lugar[O.cabeca]![1] - 0.05 * e.medidas.cabeca;
  t.sombra = ([x, y, z]) => {
    const entre = degrau(0.07 * k, 0, Math.abs(x)) * degrau(b.yCoxa + 0.01, b.yCoxa - 0.09 * k, y) * degrau(0.3, b.yCoxa - 0.05, y);
    const axila = degrau(0.07 * k, 0, Math.abs(Math.abs(x) - ombro * 0.82)) * degrau(b.y(0.4), b.y(0.62), y) * degrau(b.y(0.76), b.y(0.68), y) * degrau(0.09, 0.04, Math.abs(z));
    const pescoco = degrau(0.075 * k, 0.05 * k, Math.hypot(x, z)) * degrau(queixo + 0.03, queixo - 0.02, y) * degrau(queixo - 0.12, queixo - 0.03, y);
    return 1 - 0.42 * entre - 0.35 * axila - 0.3 * pescoco;
  };
  const r = criarRosto(e);
  tecerCabeca(t, a, r);
  tecerCabelo(t, a, r, e);
  tecerChapeu(t, a, r);
  tecerOculos(t, a, r);
  tecerPescoco(t, a, e, b);

  const vestido = a.baixo === 'vestido';
  const saia = a.baixo === 'saia';
  const porDentro = a.cima === 'social' || saia;
  t.vestir({ cor: a.corBaixo, estampa: a.estampaBaixo, cor2: a.estampaBaixo === 'refletiva' ? a.corDetalhe : a.corBaixo });
  if (vestido) t.vestir({ cor: a.corCima, cor2: a.corDetalhe, estampa: a.estampa });
  if (vestido || saia) tecerSaia(t, e, b, vestido ? 0.13 : 0.165, vestido ? 0.94 : 0.84, vestido ? 0.42 : 0.2);
  else {
    tecerTronco(t, e, b, -0.115, porDentro ? 0.165 : 0.14, 0.0125, { barra: -0.016 });
    fundilho(t, e, b.yCoxa);
  }
  if (porDentro && !vestido && !saia) {
    t.vestir({ cor: '#201a17', aspereza: 0.5 });
    tecerTronco(t, e, b, 0.13, 0.17, 0.0165);
  }
  t.vestir({ cor: a.corCima, cor2: a.corDetalhe, estampa: a.estampa });
  if (a.cima === 'regata') tecerRegata(t, a, e, b, vestido ? 0.075 : saia ? 0.12 : -0.06, vestido);
  else tecerTronco(t, e, b, porDentro ? 0.13 : -0.07, a.cima === 'camiseta' || a.cima === 'manga-longa' ? 0.862 : 0.875, 0.0125, { barra: porDentro ? 0 : 0.012, gola: true });
  tecerGola(t, a, e, b);
  tecerAvental(t, a, e, b);
  tecerBolsas(t, a, e, b);
  for (const l of ['E', 'D'] as const) {
    tecerBraco(t, a, e, l);
    tecerPerna(t, a, e, l);
    tecerPe(t, a, e, l);
  }
  tecerNaMao(t, a, e);
  return t.geometria();
}

/** Fecha a calça entre as pernas. */
function fundilho(t: Tecelao, e: Esqueleto, y: number): void {
  const { k } = e.medidas;
  t.bola([0, y - 0.035 * k, -0.008 * k], [0.075 * k, 0.06 * k, 0.095 * k], [['quadril', 0.7], ['coxaE', 0.15], ['coxaD', 0.15]], 12, 6);
}
