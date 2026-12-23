import type { BufferGeometry } from 'three';
import type { Aparencia } from '../aparencia';
import type { Esqueleto } from '../esqueleto';
import { type Servico, ateOFim } from '../../vida/servicos';
import { tecerBolsas, tecerBrincos, tecerChapeu, tecerNaMao, tecerOculos } from './acessorios';
import { tecerCabelo } from './cabelo';
import { cascaDeBaixo, temSaia, tecerCalca } from './calca';
import { cascaDeCima, porDentro, temGola, tecerCamisa, tecerColete } from './camisa';
import { tecerCracha, tecerGola } from './gola';
import { moldar } from './molde';
import type { Obra } from './obra';
import { tecerBoca, tecerOlhos, tecerSobrancelhas } from './olhos';
import { tecerBarba, tecerPele } from './pele';
import { tecerAvental, tecerSaia } from './saia';
import { tecerCalcado } from './sapato';
import { Tecelao } from './tecelao';

/** Quanto cada nível guarda das peças feitas de tubos. */
const DETALHE = [1, 0.55, 0.3] as const;

/** Uma pessoa inteira numa malha só; nulo enquanto o corpo não chegou. Nível 0 é de perto, 2 de longe. */
export const tecerPessoa = (a: Aparencia, e: Esqueleto, nivel = 0): BufferGeometry | null => ateOFim(tecerAosPoucos(a, e, nivel));

/** O mesmo, uma peça por passo: de perto são dezenas de milissegundos, e a rua não espera. */
export function* tecerAosPoucos(a: Aparencia, e: Esqueleto, nivel = 0): Servico<BufferGeometry | null> {
  const m = moldar(a, e, nivel);
  if (!m) return null;
  yield;
  const t = new Tecelao(DETALHE[nivel]!);
  const o: Obra = { t, a, e, m, nivel };
  const baixo = temSaia(a) ? null : cascaDeBaixo(o);
  yield;
  const cima = cascaDeCima(o, baixo);
  yield;
  tecerPele(o);
  yield;
  tecerOlhos(o);
  tecerBoca(o);
  tecerSobrancelhas(o);
  tecerBarba(o);
  yield;
  tecerCabelo(o, cima);
  yield;
  tecerCamisa(o, cima);
  yield;
  if (baixo) tecerCalca(o, baixo, porDentro(a) && !a.colete);
  else tecerSaia(o, cima);
  yield;
  const colete = a.colete ? tecerColete(o, cima, baixo) : null;
  if (temGola(a)) tecerGola(o, cima, colete);
  if (colete) tecerCracha(o, colete);
  yield;
  tecerAvental(o, cima, baixo);
  tecerBolsas(o, colete ?? cima, baixo);
  tecerChapeu(o);
  tecerOculos(o);
  tecerBrincos(o);
  yield;
  t.noRepouso = e;
  for (const l of ['E', 'D'] as const) tecerCalcado(t, a, e, l, nivel);
  // o que vai na mão fica por último: quem está de mãos vazias desenha só até aqui
  const vazias = t.indices;
  t.noRepouso = null;
  tecerNaMao(t, a, e, nivel);
  yield;
  const g = t.geometria();
  g.userData.maosVazias = vazias;
  return g;
}
