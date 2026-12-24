import { expect, it } from 'vitest';
import { ConsultaCidade } from '../src/real/consulta';
import { bairroReal } from '../src/transito/cidade';
import { Linha } from '../src/transito/linha';
import { Motorista } from '../src/transito/motorista';
import type { RedeViaria, Via } from '../src/transito/rede';
import { PASSO_RUA, Transito } from '../src/transito/transito';
import { lerCidade } from './apoio-real';

const CARRO = { comprimento: 4.2, largura: 1.72, balanco: 0.85, entreEixos: 2.5, arranca: 2, freia: 3 };

/** Vias em linha reta, uma depois da outra, com estes nomes e tamanhos. */
function emFila(tamanhos: Record<string, number>, fora: readonly string[] = []): RedeViaria {
  const vias = new Map<string, Via>();
  let z = 0;
  const nomes = Object.keys(tamanhos);
  nomes.forEach((id, i) => {
    const ate = z + tamanhos[id]!;
    const prox = nomes[i + 1];
    if (!fora.includes(id)) vias.set(id, { id, linha: new Linha([[0, z], [0, ate]]), largura: 3, guia: 2, calcada: 2, limite: 10, depois: prox && !fora.includes(prox) ? [prox] : [], faixas: [] } as unknown as Via);
    z = ate;
  });
  return { vias, farois: new Map() } as unknown as RedeViaria;
}

it('some uma rua por onde ele já passou: a viagem segue, sem ela e sem as de antes', () => {
  const tamanhos = { a: 6, b: 6, c: 6, d: 6, e: 200 };
  const m = new Motorista(0, CARRO, { pressa: 1, folga: 1, paciencia: 5, espia: 1 }, emFila(tamanhos), (d) => d[0]!);
  m.largar('a', 5);
  m.s = 26;
  m.planejar();
  expect(m.rota.map((t) => t.via.id)).toEqual(['a', 'b', 'c', 'd', 'e']);
  const antes = m.pose;
  const nova = emFila(tamanhos, ['c']);
  expect(m.trocarRede(nova)).toBe(true);
  expect(m.rota.map((t) => [t.via.id, t.ini])).toEqual([['d', 18], ['e', 24]]);
  for (const t of m.rota) expect(nova.vias.get(t.via.id)).toBe(t.via);
  expect(m.pose.z).toBeCloseTo(antes.z, 3);
});

it('as ruas prontas andam com quem joga por sete minutos: ninguém fica numa rua que não existe mais', () => {
  const { indice, relevo, blocos } = lerCidade({ i0: -5, j0: -4, i1: 3, j1: 4 });
  const cidade = new ConsultaCidade(indice, relevo, blocos.values());
  const em = (s: number) => ({ x: -200 + Math.sin(12 + s / 260) * 260, z: 100 + Math.cos((12 + s / 260) * 1.3) * 260 });
  let feito = em(0);
  let b = bairroReal(cidade, { ...feito, raio: 450 });
  const t = new Transito(b, 12);
  for (let i = 0; i < 46; i++) t.por();
  const mirar = (p: { x: number; z: number }) => (t.entradas.foco = { ...p, perto: 45, longe: 135 });
  mirar(feito);
  t.espalhar();
  for (let s = 0; s < 420; s += PASSO_RUA) {
    const onde = em(s * 9);
    mirar(onde);
    if (Math.hypot(onde.x - feito.x, onde.z - feito.z) > 130) {
      b = bairroReal(cidade, { ...onde, raio: 450 });
      t.trocarRede(b, b.linhas);
      feito = onde;
      for (const m of t.motoristas) if (t.naRua(m)) for (const q of m.rota) expect(b.vias.get(q.via.id), q.via.id).toBe(q.via);
    }
    t.avancar(PASSO_RUA + 1e-9);
  }
  expect(t.motoristas.filter((m) => t.naRua(m)).length).toBeGreaterThan(30);
}, 60000);
