import type { Braco, Cruzamento } from './formato';
import { PARE } from './letras-pare';
import type { P3, Tecelao } from './malha';
import { prisma } from './mobiliario';
import { ALTURA_CALCADA } from './perfil';
import { type Esquinas, paradaNaEsquina } from './pintura';
import type { PlacaNaMalha } from './soltas';

/*
 * As placas que dizem para onde se anda: PARE em quem dá a preferência, sentido proibido em toda boca de contramão e a
 * seta de sentido na esquina, virada para quem chega. Tudo sai do sentido que o mapa aberto dá a cada rua.
 */

export interface Sinal {
  tipo: 'pare' | 'proibido' | 'seta';
  /** Para que lado a seta aponta, para quem a lê. */
  para?: 'esquerda' | 'direita';
  x: number;
  y: number;
  z: number;
  /** Para onde a placa olha: de lá vem quem a lê. */
  fx: number;
  fz: number;
  /** A rua de que ela fala. */
  trecho: number;
}

/** Quem está nesta rua chega ao cruzamento por ela. */
const chega = (b: Braco): boolean => !(b.maoUnica && b.sai);
const paraFora = (b: Braco): readonly [number, number] => (b.sai ? [Math.sin(b.estacao.rumo), Math.cos(b.estacao.rumo)] : [-Math.sin(b.estacao.rumo), -Math.cos(b.estacao.rumo)]);

/** As ruas de mão única que acabam neste cruzamento e em que alguém, vindo de outra, poderia entrar errado. Pista de rotatória não conta: quem chega a ela lê a seta. */
export const bocasDeContramao = (c: Cruzamento): Braco[] =>
  c.bracos.filter((b) => b.maoUnica && !b.sai && !b.rotatoria && c.bracos.some((o) => o !== b && chega(o)));

/** Um lugar na calçada ao lado da boca deste braço, `longe` metros para dentro da rua dele. `lado` 1 é a direita de quem chega ao cruzamento por ele. */
function naCalcada(b: Braco, lado: 1 | -1, longe: number): { x: number; y: number; z: number } {
  const [fx, fz] = paraFora(b);
  const calcada = b.calcada[(lado > 0) === b.sai ? 0 : 1];
  const fora = b.g + (calcada > 0 ? Math.min(0.5, calcada / 2) : 0.9);
  const { x, y, z } = b.estacao;
  return { x: x + fz * lado * fora + fx * longe, y: y + b.rampa * longe + (calcada > 0 ? ALTURA_CALCADA : 0), z: z - fx * lado * fora + fz * longe };
}

/** Que placas há neste cruzamento, e onde. */
export function planejarSinais(c: Cruzamento, esquinas: Pick<Esquinas, 'para'>): Sinal[] {
  const saida: Sinal[] = [];
  for (const b of c.bracos) {
    const [fx, fz] = paraFora(b);
    if (chega(b) && !b.cede && esquinas.para(b.estacao) && paradaNaEsquina(b, b.ponta).placa) saida.push({ tipo: 'pare', ...naCalcada(b, 1, 1.2), fx, fz, trecho: b.trecho });
  }
  for (const b of bocasDeContramao(c)) {
    const [fx, fz] = paraFora(b);
    // à direita de quem ia entrar; em rua larga, dos dois lados
    saida.push({ tipo: 'proibido', ...naCalcada(b, -1, 1.2), fx: -fx, fz: -fz, trecho: b.trecho });
    if (b.g > 4.2 || b.tipo === 'avenida') saida.push({ tipo: 'proibido', ...naCalcada(b, 1, 2.6), fx: -fx, fz: -fz, trecho: b.trecho });
  }
  for (const rua of c.bracos) {
    if (!rua.maoUnica || !rua.sai || rua.tipo === 'servico') continue;
    const [dx, dz] = paraFora(rua);
    let quantas = 0;
    for (const de of c.bracos) {
      if (de === rua || !chega(de) || de.rotatoria || de.tipo === 'servico') continue;
      const [fx, fz] = paraFora(de);
      // a direita de quem lê; de frente ou quase voltando não há o que apontar
      const direita = dx * fz - dz * fx;
      if (Math.abs(direita) < 0.56) continue;
      // na esquina de lá, à vista de quem chega
      const [q, w] = ([1, -1] as const).map((lado) => naCalcada(rua, lado, 0.9 + quantas * 0.7)) as [ReturnType<typeof naCalcada>, ReturnType<typeof naCalcada>];
      const longe = (p: typeof q) => Math.hypot(p.x - de.estacao.x, p.z - de.estacao.z);
      saida.push({ tipo: 'seta', para: direita > 0 ? 'direita' : 'esquerda', ...(longe(q) > longe(w) ? q : w), fx, fz, trecho: rua.trecho });
      quantas++;
    }
  }
  return saida;
}

const [VERMELHO, BRANCO, PRETO, COSTAS, FERRO] = [[0.72, 0.05, 0.05], [0.95, 0.95, 0.93], [0.05, 0.05, 0.05], [0.022, 0.023, 0.024], [0.55, 0.57, 0.56]] as const satisfies readonly P3[];
/** Altura do meio da chapa. */
const ALTURA = 2.35;

const roda = (raio: number, lados: number): [number, number][] => Array.from({ length: lados }, (_, k) => {
  const a = ((k + 0.5) / lados) * Math.PI * 2;
  return [Math.sin(a) * raio, Math.cos(a) * raio];
});
const barra = (x: number, y: number, dx: number, dy: number): [number, number][] => [[x - dx, y - dy], [x + dx, y - dy], [x + dx, y + dy], [x - dx, y + dy]];

/** Ergue as placas do cruzamento. Devolve o pé e o trecho de malha de cada uma. */
export function tecerSinais(t: Tecelao, c: Cruzamento, esquinas: Pick<Esquinas, 'para'>): PlacaNaMalha[] {
  return planejarSinais(c, esquinas).map(({ tipo, para, x, y, z, fx, fz }) => {
    const inicio = t.indices('placa');
    prisma(t, 'placa', x, y, z, 0.035, ALTURA + 0.3, FERRO);
    /** Um contorno sem reentrância na chapa, em metros a partir do meio dela: x para a direita de quem lê. `camada` 0 são as costas. */
    const chapa = (pontos: readonly (readonly [number, number])[], camada: number, cor: P3) => {
      const frente = camada ? 0.041 + camada * 0.006 : -0.041;
      const ids = pontos.map(([px, py]) => t.ponto('placa', [x + fz * px + fx * frente, y + ALTURA + py, z - fx * px + fz * frente], [0, 0], cor));
      const lado = Math.sign(frente);
      for (let k = 2; k < ids.length; k++) t.tri('placa', ids[0]!, ids[k - 1]!, ids[k]!, [fx * lado, 0, fz * lado]);
    };
    if (tipo === 'pare') {
      chapa(roda(0.34, 8), 0, COSTAS);
      chapa(roda(0.34, 8), 1, BRANCO);
      chapa(roda(0.315, 8), 2, VERMELHO);
      for (const traco of PARE) chapa(traco.map(([px, py]) => [px * 0.46, (py - 0.5) * 0.19] as const), 3, BRANCO);
    } else {
      chapa(roda(0.29, 18), 0, COSTAS);
      chapa(roda(0.29, 18), 1, tipo === 'proibido' ? BRANCO : VERMELHO);
      chapa(roda(tipo === 'proibido' ? 0.27 : 0.235, 18), 2, tipo === 'proibido' ? VERMELHO : BRANCO);
      if (tipo === 'proibido') chapa(barra(0, 0, 0.19, 0.045), 3, BRANCO);
      else {
        const s = para === 'direita' ? 1 : -1;
        chapa(barra(-0.05 * s, 0, 0.11, 0.026), 3, PRETO);
        chapa([[0.05 * s, -0.09], [0.05 * s, 0.09], [0.175 * s, 0]], 3, PRETO);
      }
    }
    return { x, y, z, dx: fz, dz: -fx, inicio, total: t.indices('placa') - inicio };
  });
}
