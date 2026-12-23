import type { Cruzamento } from './formato';
import type { NomeMalha, P3, Tecelao } from './malha';
import { ALTURA_CALCADA } from './perfil';
import type { PlacaNaMalha } from './soltas';

/** Prisma de seis lados em pé: o poste do sinal. Entra na física como obstáculo. */
function prisma(t: Tecelao, nome: NomeMalha, x: number, y: number, z: number, raio: number, altura: number, cor: P3): void {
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
    return [{ x, y, z, dx: nx, dz: nz, inicio, total: t.indices('placa') - inicio }];
  });
}

/** Semáforo de poste em cada chegada de um cruzamento sinalizado: fica na calçada, à direita de quem chega. Ainda não muda de cor. */
export function tecerSemaforos(t: Tecelao, c: Cruzamento): void {
  if (!c.semaforo) return;
  for (const b of c.bracos) {
    // quem só sai do cruzamento por aqui não tem sinal para olhar
    if (b.tipo === 'servico' || (b.sai && b.maoUnica)) continue;
    const e = b.estacao;
    const sinal = b.sai ? 1 : -1;
    // a direita de quem chega é a esquerda de quem olha para fora do cruzamento
    const [nx, nz] = [Math.cos(e.rumo) * sinal, -Math.sin(e.rumo) * sinal];
    const [fx, fz] = [Math.sin(e.rumo) * sinal, Math.cos(e.rumo) * sinal];
    const calcada = b.calcada[b.sai ? 0 : 1];
    if (calcada <= 0) continue;
    const [x, z] = [e.x + nx * (b.g + 0.55) + fx * 0.6, e.z + nz * (b.g + 0.55) + fz * 0.6];
    const y = e.y + ALTURA_CALCADA;
    prisma(t, 'poste', x, y, z, 0.07, 3.3, [0.2, 0.22, 0.2]);
    // caixa das luzes, virada para quem chega (que vem de fora): três discos em pé
    const cores: P3[] = [[0.9, 0.12, 0.1], [0.95, 0.7, 0.1], [0.15, 0.75, 0.3]];
    const escuro: P3 = [0.08, 0.09, 0.08];
    const quadro = (meia: number, y0: number, y1: number, frente: number, cor: P3) => {
      const p = (lado: number, alto: number): P3 => [x + nx * lado * meia + fx * frente, alto, z + nz * lado * meia + fz * frente];
      const ids = [t.ponto('poste', p(-1, y0), [0, 0], cor), t.ponto('poste', p(1, y0), [1, 0], cor), t.ponto('poste', p(-1, y1), [0, 1], cor), t.ponto('poste', p(1, y1), [1, 1], cor)];
      t.tri('poste', ids[0]!, ids[1]!, ids[2]!, [fx, 0, fz]);
      t.tri('poste', ids[1]!, ids[3]!, ids[2]!, [fx, 0, fz]);
    };
    quadro(0.17, y + 2.35, y + 3.35, 0.08, escuro);
    cores.forEach((cor, k) => quadro(0.09, y + 3.05 - k * 0.31, y + 3.25 - k * 0.31, 0.09, cor));
  }
}
