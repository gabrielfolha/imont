import type { Cruzamento } from './formato';
import type { NomeMalha, P3, Tecelao } from './malha';
import { ALTURA_CALCADA } from './perfil';
import type { PlacaNaMalha } from './soltas';

/** Prisma de seis lados em pé: o poste da placa. Entra na física como obstáculo. */
export function prisma(t: Tecelao, nome: NomeMalha, x: number, y: number, z: number, raio: number, altura: number, cor: P3): void {
  const N = 6;
  const baixo: number[] = [];
  const cima: number[] = [];
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * Math.PI * 2;
    const [px, pz] = [x + Math.cos(a) * raio, z + Math.sin(a) * raio];
    baixo.push(t.ponto(nome, [px, y - 0.3, pz], [i / N, 0], cor));
    cima.push(t.ponto(nome, [px, y + altura, pz], [i / N, altura], cor));
  }
  for (let i = 0; i < N; i++) {
    const a = ((i + 0.5) / N) * Math.PI * 2;
    const fora: P3 = [Math.cos(a), 0, Math.sin(a)];
    t.tri(nome, baixo[i]!, baixo[i + 1]!, cima[i]!, fora);
    t.tri(nome, baixo[i + 1]!, cima[i + 1]!, cima[i]!, fora);
  }
}

/** Placa de dê a preferência em cada entrada de rotatória: triângulo de ponta para baixo, na calçada à direita de quem chega. Devolve o pé e o trecho de malha de cada uma. */
export function tecerPlacas(t: Tecelao, c: Cruzamento): PlacaNaMalha[] {
  return c.bracos.flatMap((b) => {
    if (!b.cede) return [];
    const inicio = t.indices('placa');
    const e = b.estacao;
    const sinal = b.sai ? 1 : -1;
    const [nx, nz] = [Math.cos(e.rumo) * sinal, -Math.sin(e.rumo) * sinal];
    const [fx, fz] = [Math.sin(e.rumo) * sinal, Math.cos(e.rumo) * sinal];
    const calcada = b.calcada[b.sai ? 0 : 1];
    const [x, z] = [e.x + nx * (b.g + (calcada > 0 ? 0.5 : 0.9)) + fx * 1.2, e.z + nz * (b.g + (calcada > 0 ? 0.5 : 0.9)) + fz * 1.2];
    const y = e.y + (calcada > 0 ? ALTURA_CALCADA : 0);
    prisma(t, 'placa', x, y, z, 0.035, 2.75, [0.55, 0.57, 0.56]);
    // quem chega vem de fora: a face olha para (fx, fz); vermelho por fora, branco por dentro, as costas cinza
    const triangulo = (meia: number, y0: number, y1: number, frente: number, cor: P3) => {
      const p = (lado: number, alto: number): P3 => [x + nx * lado * meia + fx * frente, alto, z + nz * lado * meia + fz * frente];
      const ids = [t.ponto('placa', p(0, y0), [0.5, 0], cor), t.ponto('placa', p(-1, y1), [0, 1], cor), t.ponto('placa', p(1, y1), [1, 1], cor)];
      t.tri('placa', ids[0]!, ids[1]!, ids[2]!, [fx * Math.sign(frente), 0, fz * Math.sign(frente)]);
    };
    triangulo(0.4, y + 2.02, y + 2.72, -0.045, [0.5, 0.52, 0.5]);
    triangulo(0.4, y + 2.02, y + 2.72, 0.045, [0.82, 0.08, 0.07]);
    triangulo(0.26, y + 2.16, y + 2.64, 0.052, [0.95, 0.95, 0.93]);
    // na praça redonda, no mesmo poste e embaixo do triângulo: o disco azul de sentido circular, com o anel de setas
    // branco. No mesmo poste porque dali se sabe que ele está na calçada; plantado adiante, numa rua em curva, caía na pista.
    if (c.tipo === 2) {
      const disco = (r0: number, r1: number, frente: number, cor: P3, saltar: boolean) => {
        const p = (r: number, k: number): P3 => {
          const a = (k / 12) * Math.PI * 2;
          return [x + nx * Math.sin(a) * r + fx * frente, y + 1.62 + Math.cos(a) * r, z + nz * Math.sin(a) * r + fz * frente];
        };
        const para: P3 = [fx * Math.sign(frente), 0, fz * Math.sign(frente)];
        for (let k = 0; k < 12; k++) {
          // o anel branco é de três arcos com vão entre eles, como as três setas
          if (saltar && k % 4 === 3) continue;
          const ids = [p(r0, k), p(r1, k), p(r1, k + 1), p(r0, k + 1)].map((q) => t.ponto('placa', q, [0, 0], cor));
          t.tri('placa', ids[0]!, ids[1]!, ids[2]!, para);
          t.tri('placa', ids[0]!, ids[2]!, ids[3]!, para);
        }
      };
      disco(0, 0.3, -0.045, [0.5, 0.52, 0.5], false);
      disco(0, 0.3, 0.045, [0.08, 0.25, 0.62], false);
      disco(0.13, 0.2, 0.052, [0.95, 0.95, 0.93], true);
    }
    return [{ x, y, z, dx: nx, dz: nz, inicio, total: t.indices('placa') - inicio }];
  });
}
