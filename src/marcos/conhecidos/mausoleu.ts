import { acabamento } from '../../cenario/camadas';
import { CONCRETO, GRANITO } from '../../cenario/construcao/paleta';
import { type Ponto, arrumar, volume } from '../../cenario/construcao/paredes';
import { cobertura, platibanda } from '../../cenario/construcao/telhados';
import { moita } from '../../cenario/plantas/jardim';
import { sorteio } from '../../cenario/ruido';
import { canteiro, forrar } from './chaos';
import { type Marco, type Obrado, lugarDeGente, solido } from './marco';
import { banco, lampiao } from './mobilia';
import { nivelAdro, terraco } from './niveis';
import { SIBIPIRUNA, arvore } from './verde';

/*
 * Jardim redondo ao norte da matriz, na altura do adro, com o mausoléu no meio e o muro de pedra que o segura do lado
 * da praça. Contornos do OpenStreetMap, muro de uma foto de licença livre; o mausoléu é só o volume, sem o detalhe.
 */
const JARDIM_ALTO: readonly Ponto[] = [[165.8, 62.7], [202.7, 67.1], [211.2, 68.1], [210.65, 73.86], [208.28, 96.18], [187.89, 94.24], [178.1, 92.8], [172.6, 92.3], [172.2, 91.7], [169.5, 87.2], [166, 83.3], [164.3, 81.8]];
/** No mapa o muro acaba em 202,7: dali em diante o morro de verdade alcança o jardim. O relevo aberto fica 1,5 m abaixo, e o muro segue. */
const MUROS: readonly (readonly Ponto[])[] = [
  [[172.2, 91.7], [169.5, 87.2], [166, 83.3], [164.3, 81.8], [165.8, 62.7], [202.7, 67.1], [211.2, 68.1], [210.65, 73.86]],
  [[208.6, 89.4], [208.28, 96.18]],
];
const MAUSOLEU: readonly Ponto[] = [[186.57, 82.52], [190.77, 77.41], [186.76, 74.11], [182.56, 79.23]];
const JARDIM_MAUSOLEU: readonly (readonly Ponto[])[] = [
  [[177.34, 80.86], [174.9, 80.63], [173.93, 92.0], [187.89, 94.0], [188.03, 91.96], [185.99, 91.58], [184.04, 90.85], [182.26, 89.78], [180.68, 88.42], [179.37, 86.8], [178.36, 84.99], [177.67, 83.02]],
  [[201.04, 81.22], [202.46, 67.95], [176.18, 64.7], [175.36, 74.86], [178.45, 75.18], [178.72, 74.53], [179.92, 72.71], [181.44, 71.13], [183.22, 69.86], [185.19, 68.94], [187.31, 68.4], [189.49, 68.25], [191.65, 68.5], [193.74, 69.14], [195.67, 70.16], [197.39, 71.51], [198.83, 73.16], [199.94, 75.03], [200.69, 77.08], [201.05, 79.14]],
];

const PEDRA = acabamento('pedra', '#d8d4cc', { sujeira: 0.4 });
const INOX = acabamento('liso', '#c6cacb', { aspereza: 0.3, metal: true });

export const mausoleu: Marco = {
  id: 'mausoleu',
  nome: 'Jardim do mausoléu',
  centro: [188, 80],
  raio: 34,
  ocupa: [JARDIM_ALTO],
  pisos: [JARDIM_ALTO],
  paredes: [MAUSOLEU],
  erguer(o) {
    o.m.com({ semente: 0.19, solo: -99 }, () => {
      jardimAlto(o);
      tumba(o);
      const alto = terraco(o.chao);
      o.m.marcar('moveis');
      for (const [x, z] of [[174.7, 86], [175.3, 70], [193.2, 84.2]] as const) lampiao(o, x, z, 0, false, 4.2, alto(x, z));
      for (const [x, z, a] of [[175.6, 77.4, -Math.PI / 2], [190.6, 92.2, 0.09]] as const) banco(o, x, z, a, false, alto(x, z));
      for (const [x, z, a] of [[181.5, 84.4, 2.4], [193.6, 77.6, -1.6]] as const) o.m.em({ x, z, dx: 1, dz: 0 }, () => lugarDeGente(o, 'ficar', 0, alto(x, z), 0, a));
    });
  },
};

function jardimAlto(o: Obrado): void {
  const { m } = o;
  const alto = { ...o, chao: terraco(o.chao) };
  const r = sorteio(53);
  m.marcar('jardim do mausoléu');
  forrar(alto, JARDIM_ALTO, acabamento('petitPave', '#e2ddd2', { sujeira: 0.25 }), 0);
  for (const g of JARDIM_MAUSOLEU) canteiro(alto, g);
  for (const [i, [x, z, e]] of ([[195.5, 90.5, 0.5], [205.5, 80, 0.55], [179.2, 67, 0.42]] as const).entries()) arvore(alto, x, z, SIBIPIRUNA, 360 + i, e);
  if (!m.simples) for (const [i, [x, z]] of ([[176.6, 88.6], [181.5, 91.6], [177.6, 72.4], [199.6, 70.6], [201.2, 75]] as const).entries()) moita(m, x, alto.chao(x, z) + 0.08, z, 0.7, 0.75, i % 2 ? 'canteiro' : 'trepadeira', r, 9);
  // muro de pedra que segura o jardim, com guarda de cano em cima
  for (const muro of MUROS) muro.slice(1).forEach((b, i) => {
    const a = muro[i]!;
    m.entre(b, a, (l) => {
      const topo = nivelAdro(o.chao);
      const pe = Math.min(o.chao(...a), o.chao(...b)) - 0.4;
      if (topo - pe < 0.5) return;
      m.placa(0, l, pe, topo + 0.32, 0.12, PEDRA, { topo: topo + 0.32 });
      m.caixa(0, l, topo - 0.2, topo + 0.32, -0.16, 0.12, PEDRA, 't');
      m.caixa(-0.05, l + 0.05, topo + 0.32, topo + 0.4, -0.2, 0.17, CONCRETO, 'ftedcb');
      solido(o, 0, l, pe, topo + 0.4, -0.16, 0.12);
      const n = Math.max(1, Math.round(l / 2));
      if (!m.simples) m.com({ classe: 'miudo' }, () => {
        for (let k = 0; k <= n; k++) m.tubo([(l * k) / n, topo + 0.4, 0], [(l * k) / n, topo + 1.05, 0], 0.022, INOX, 5);
        for (const h of [0.72, 1.05]) m.tubo([0, topo + h, 0], [l, topo + h, 0], 0.022, INOX, 5);
      });
    });
  });
}

/** Só o volume baixo no meio do círculo: não há foto livre que mostre o detalhe. */
function tumba(o: Obrado): void {
  const { m } = o;
  m.marcar('mausoleu');
  const c = arrumar(MAUSOLEU);
  const alto = terraco(o.chao);
  const y = Math.max(...c.map(([x, z]) => alto(x, z)));
  const marmore = acabamento('liso', '#cfc9bd', { aspereza: 0.7, sujeira: 0.5 });
  c.forEach((a, i) => m.entre(a, c[(i + 1) % c.length]!, (l) => { for (const [k, h] of [[0.7, 0.16], [0.35, 0.32]] as const) m.caixa(-k, l + k, y - 0.3, y + h, -0.2, k, GRANITO, 'fedc'); }));
  volume(m, c, y - 0.8, y + 2.4, marmore, () => [], y + 2.4);
  platibanda(m, c, y + 2.4, 0.25, marmore, GRANITO);
  cobertura(m, c, y + 2.45, CONCRETO, 0);
}
