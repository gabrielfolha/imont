/** Acabamento da medida: onde a forma ainda passa do que se vê, ou falta, apara os cascos ali perto. */
import type { FichaCarro, Lataria } from '../../src/carros/tipos';
import { cascos as formas } from '../../src/fisica/forma';
import { desvios, saida } from './conferir';
import { type P2, type P3, ateContorno, casco, fatia } from './geometria';
import { Vistas } from './malha';

/** Desvio, em metros, a partir do qual um carro precisa de acabamento, e o que ele deixa passar. */
const RUIM = 0.015;
const FOLGA = 0.012;
/** A faixa que encosta nos outros, do chão, em metros. */
const [Y0, Y1] = [0.2, 1];
/** Até onde, para a frente e para trás, um conserto muda a conta, em metros; e o teto da camada de baixo, em mm. */
const JANELA = 0.35;
const CAMADA = 1010;

/** Enquanto a soma do que passa da folga cair, anda com uns pontos de um casco ou corta a ponta dele num plano. */
export function aparar(vistas: Vistas, ficha: FichaCarro, lataria: Lataria): Lataria {
  const cascos = lataria.cascos.map((c) => [...c]);
  const com = () => ({ ...ficha, lataria: { ...lataria, cascos } });
  if (Object.values(desvios(vistas, com())).every((d) => Math.abs(d.quanto) < RUIM)) return lataria;
  const colunas = vistas.vistas.map((_, k) => vistas.coluna(k, Y0, Y1));
  const seVe = colunas.flatMap((c, k) => Array.from(c, (a, i): P2 | null => (a > -Infinity ? Vistas.ponto(k, i, a) : null)).filter((p) => p !== null));
  const silhueta = vistas.silhueta(Y0, Y1);
  const medir = (meio: number | null) => {
    const forma = formas(com()).map((c) => fatia(casco(c as P3[]), Y0, Y1)).filter((c) => c.length > 2);
    const ruins: { quanto: number; onde: P2 }[] = [];
    for (const [pontos, lado] of [[silhueta, 1], [seVe, -1]] as const) {
      for (const onde of pontos) {
        if (meio !== null && Math.abs(onde[1] - meio) > JANELA) continue;
        const ate = forma.map((c) => ateContorno(c, ...onde));
        const quanto = -Math.min(...ate);
        if (quanto * lado <= FOLGA) continue;
        if (lado > 0) {
          const k = (Math.round(saida(forma[ate.indexOf(-quanto)]!, onde) / Vistas.rumo(1)) + colunas.length) % colunas.length;
          const [i, avanco] = Vistas.casa(k, onde);
          if (colunas[k]![i]! > avanco + quanto / 2) continue;
        }
        ruins.push({ quanto, onde });
      }
    }
    return { soma: ruins.reduce((s, r) => s + ((Math.abs(r.quanto) - FOLGA) * 1000) ** 2, 0), ruins: ruins.sort((a, b) => Math.abs(b.quanto) - Math.abs(a.quanto)) };
  };
  const nome = ([x, z]: P2) => `${Math.abs(x).toFixed(1)} ${Math.abs(z).toFixed(1)}`;
  const semJeito = new Set<string>();
  for (;;) {
    const alvo = medir(null).ruins.find((r) => !semJeito.has(nome(r.onde)));
    if (!alvo) return { ...lataria, cascos };
    // os cascos guardam só um lado do carro, em mm
    const [x, z] = [Math.abs(alvo.onde[0]) * 1000, alvo.onde[1] * 1000];
    let melhor = { soma: medir(alvo.onde[1]).soma - 0.5, i: -1, casco: [] as number[] };
    cascos.forEach((antes, i) => {
      const pontos = Array.from({ length: antes.length / 3 }, (_, k) => k * 3);
      if (!pontos.some((k) => Math.abs(antes[k + 2]! - z) < 260)) return;
      const tentar = (quais: readonly number[], muda: (x: number, z: number) => readonly [number, number]) => {
        if (!quais.length) return;
        const novo = [...antes];
        for (const k of quais) [novo[k], novo[k + 2]] = muda(antes[k]!, antes[k + 2]!);
        cascos[i] = novo;
        const { soma } = medir(alvo.onde[1]);
        if (soma < melhor.soma) melhor = { soma, i, casco: novo };
        cascos[i] = antes;
      };
      const perto = pontos.filter((k) => Math.abs(antes[k + 2]! - z) < 60 && antes[k]! > x - 150);
      for (const [dx, dz] of [[0, 1], [0, -1], [1, 0], [-1, 0]] as const) for (const mm of [4, 12, 25]) tentar(perto, (px, pz) => [Math.max(0, px + dx * mm), pz + dz * mm]);
      for (const lado of [1, -1]) {
        for (const folga of [-20, -10, -4, 0, 4]) {
          const ate = Math.round(lado * z + folga);
          const passa = pontos.filter((k) => antes[k + 2]! * lado > ate && antes[k + 2]! * lado < ate + 260);
          for (const quais of [passa.filter((k) => antes[k + 1]! < CAMADA), passa]) tentar(quais, (px) => [px, ate * lado]);
        }
      }
    });
    if (melhor.i < 0) semJeito.add(nome(alvo.onde));
    else cascos[melhor.i] = melhor.casco;
  }
}
