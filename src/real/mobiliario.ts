import type { Cruzamento, PecaVia } from './formato';
import type { NomeMalha, P3, Tecelao } from './malha';
import { sorteio } from './predios';
import { Pista } from './vias';
import { ALTURA_CALCADA } from './perfil';

/** Prisma de seis lados em pé: tronco e poste. Entra na física como obstáculo. */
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

/** Árvore de calçada: tronco sólido e copa de placas de folhas (só desenho). */
export function tecerArvore(t: Tecelao, x: number, y: number, z: number, semente: number): void {
  const r = sorteio(semente);
  const porte = 0.85 + r() * 0.45;
  const alto = 2.3 * porte;
  prisma(t, 'tronco', x, y, z, 0.12 * porte, alto, [0.36, 0.3, 0.24]);
  const ipe = r() < 0.1;
  const tom = 0.75 + r() * 0.35;
  const cor: P3 = ipe ? [1, 0.82, 0.2] : [0.62 * tom, 0.9 * tom, 0.5 * tom];
  for (let i = 0; i < 9; i++) {
    const [a, b] = [r() * Math.PI * 2, (r() - 0.35) * 1.1];
    const d = (0.3 + r() * 0.9) * porte;
    const centro: P3 = [x + Math.cos(a) * d, y + alto + (0.5 + r() * 1.5) * porte, z + Math.sin(a) * d];
    const meia = (0.9 + r() * 0.6) * porte;
    // placa inclinada, cada uma virada para um lado
    const [ux, uz] = [Math.cos(a + 1.3), Math.sin(a + 1.3)];
    const [vx, vy, vz] = [-uz * Math.sin(b), Math.cos(b), ux * Math.sin(b)];
    const canto = (su: number, sv: number): P3 => [centro[0] + ux * meia * su + vx * meia * sv, centro[1] + vy * meia * sv, centro[2] + uz * meia * su + vz * meia * sv];
    const ids = [t.ponto('copa', canto(-1, -1), [0, 0], cor), t.ponto('copa', canto(1, -1), [1, 0], cor), t.ponto('copa', canto(-1, 1), [0, 1], cor), t.ponto('copa', canto(1, 1), [1, 1], cor)];
    t.tri('copa', ids[0]!, ids[1]!, ids[2]!);
    t.tri('copa', ids[1]!, ids[3]!, ids[2]!);
  }
}

/** Árvores e postes na calçada de uma peça de rua, sorteados com a semente do trecho: saem iguais toda vez. */
export function tecerMobiliario(t: Tecelao, via: PecaVia): void {
  if (via.tipo === 'servico' || via.tipo === 'rodovia') return;
  const p = new Pista(via);
  const r = sorteio((via.trecho * 7919 + Math.round(p.s0 * 10)) >>> 0);
  for (const lado of [1, -1] as const) {
    const calcada = via.calcada[lado > 0 ? 0 : 1];
    if (calcada < 1.6) continue;
    const livre = (s: number, folga: number) => s > p.s0 + 2 && s < p.s1 - 2 && via.rebaixos.every((c) => c.lado !== lado || Math.abs(s - c.s) > c.largura / 2 + folga) && via.livres.every((l) => l.lado !== lado || s < l.s0 - 1.5 || s > l.s1 + 1.5);
    const [ini, fim] = [via.pontas[0].cruzamento ? 5 : 0, via.pontas[1].cruzamento ? 5 : 0];
    for (let s = Math.ceil((p.s0 + ini) / 13) * 13 + (lado > 0 ? 0 : 6.5); s < p.s1 - fim; s += 13) {
      const sorte = r();
      const onde = s + (r() - 0.5) * 3;
      if (!livre(onde, 1.4)) continue;
      const q = p.quadro(onde);
      const fora = lado * (via.g + 0.75);
      const [x, y, z] = [q.x + q.nx * fora, q.y + ALTURA_CALCADA - 0.02, q.z + q.nz * fora];
      // um poste a cada três vagas de um lado só; no resto, árvore sim, árvore não
      if (lado > 0 && Math.round(s / 13) % 3 === 0) prisma(t, 'poste', x, y, z, 0.11, 7.2, [0.56, 0.55, 0.52]);
      else if (sorte < 0.55) tecerArvore(t, x, y, z, (via.trecho * 131 + Math.round(s)) >>> 0);
    }
  }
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
