/*
 * Atravessa a cidade de carro com a vida em volta, como no jogo mas sem placa de vídeo, e conta o que deu: quantos carros e
 * pessoas há em cada bairro, quem surgiu ou sumiu à vista, e o custo por quadro.
 * `node --import ./ferramentas/vida/ts.mjs ferramentas/vida/viagem.ts [x0] [z0] [x1] [z1] [metros por segundo]`
 */
import { readFileSync } from 'node:fs';
import { PerspectiveCamera } from 'three';
import { gerar, lerCidade } from '../../testes/apoio-real';
import type { Som } from '../../src/som/som';
import type { BlocoGerado } from '../../src/real/gerar';
import { ConsultaCidade } from '../../src/real/consulta';
import { type Parado, estaNaHora } from '../../src/real/parados';
import { Vida } from '../../src/real/vida';
import { bairroReal } from '../../src/transito/cidade';
import { distancias } from '../../src/transito/rumo';
import { folhaDeMentira } from './folha';

folhaDeMentira();
// os blocos vêm do disco como viriam da rede
const pasta = new URL('../../public/cidade/', import.meta.url);
globalThis.fetch = (async (u: string) => ({ json: async () => JSON.parse(readFileSync(new URL(u.replace('cidade/', ''), pasta), 'utf8')) as unknown })) as unknown as typeof fetch;

const [x0 = -1200, z0 = -1546, x1 = 128, z1 = 245, anda = 12] = process.argv.slice(2).map(Number);
const toda = lerCidade({ i0: -99, i1: 99, j0: -99, j1: 99 });
const inteira = new ConsultaCidade(toda.indice, toda.relevo, toda.blocos.values());
const ruas = bairroReal(inteira);

/** O caminho pelas ruas de um ponto ao outro, em pontos de metro em metro. */
function caminho(): [number, number][] {
  const perto = (x: number, z: number) => [...ruas.vias.values()].filter((v) => !v.passa).reduce((a, b) => (b.linha.achar(x, z).longe < a.linha.achar(x, z).longe ? b : a));
  const [de, ate] = [perto(x0, z0), perto(x1, z1)];
  const mapa = distancias(ruas, ate.id, 2e4);
  const pontos: [number, number][] = [];
  for (let v = de; ; ) {
    for (let s = 0; s < v.linha.total; s++) pontos.push([v.linha.em(s).x, v.linha.em(s).z]);
    if (v === ate) return pontos;
    const [id] = v.depois.map((d) => [d, (mapa.get(d) ?? 1e9) + ruas.vias.get(d)!.linha.total] as const).sort((a, b) => a[1] - b[1])[0]!;
    v = v.depois.includes(ate.id) ? ate : ruas.vias.get(id)!;
  }
}
const pontos = caminho();
console.log(`viagem de ${pontos.length} m`);

const cidade = new ConsultaCidade(toda.indice, toda.relevo);
cidade.base = 'cidade/';
await cidade.janelaEm(...pontos[0]!, cidade.raio);
const vida = await Vida.abrir(cidade, { saida: null, em: () => undefined } as unknown as Som, { x: pontos[0]![0], z: pontos[0]![1] });
const gerados = new Map<string, BlocoGerado>();
const levados = new Set<number>();
let [portas, lugares, doMapa, bloco] = [[] as BlocoGerado['portas'], [] as BlocoGerado['gente'], new Map<number, Parado>(), ''];
vida.usarRua(() => portas, () => lugares, { ha: (id) => doMapa.has(id) && !levados.has(id), levar: (id) => !!levados.add(id), devolver: (id) => void levados.delete(id), parado: (id) => (levados.has(id) ? null : doMapa.get(id) ?? null) });
/** Os prédios e os carros parados em volta, que no jogo o obreiro prepara. */
function arredores(x: number, z: number): void {
  const [i, j] = [Math.floor(x / 200), Math.floor(z / 200)];
  if (bloco === `${i}_${j}`) return;
  bloco = `${i}_${j}`;
  const perto = [-1, 0, 1].flatMap((b) => [-1, 0, 1].map((a): [number, number] => [i + a, j + b])).filter(([a, b]) => toda.blocos.has(`${a}_${b}`));
  const l = perto.map(([a, b]) => {
    const k = `${a}_${b}`;
    if (!gerados.has(k)) gerados.set(k, gerar(toda, a, b));
    return gerados.get(k)!;
  });
  portas = l.flatMap((b) => b.portas);
  lugares = l.flatMap((b) => b.gente);
  doMapa = new Map(l.flatMap((b) => b.parados.filter((p) => estaNaHora(p, 15)).map((p) => [p.id, p])));
}

/** Milissegundos de processador deste fio. */
const cpu = (): number => { const { user, system } = process.threadCpuUsage(); return (user + system) / 1000; };
const { transito, gente: { multidao }, visao } = vida;
const camera = new PerspectiveCamera(60, 1.6, 0.1, 900);
const custos = { passo: [] as number[], desenhar: [] as number[] };
const contas = { trocas: 0, surgiram: 0, sumiram: 0, semRua: 0 };
const dt = 1 / 60;
let rede = vida.rede;
let antes = new Map(transito.motoristas.map((m) => [m, { na: false, x: 0, z: 0 }]));
let [soma, vezes] = [{ carros: 0, onibus: 0, gente: 0 }, 0];
const PARADO = 12;
const segundos = PARADO + pontos.length / anda + PARADO;
for (let k = 0; k * dt < segundos; k++) {
  const s = Math.min(pontos.length - 2, Math.max(0, (k * dt - PARADO) * anda));
  const [a, b] = [pontos[Math.floor(s)]!, pontos[Math.floor(s) + 1]!];
  const [x, z] = [a[0] + (b[0] - a[0]) * (s % 1), a[1] + (b[1] - a[1]) * (s % 1)];
  const olha = pontos[Math.min(pontos.length - 1, Math.floor(s) + 12)]!;
  if (k % 24 === 0) {
    arredores(x, z);
    cidade.seguir(x, z);
    // dá vez ao que veio do disco
    await new Promise((r) => setTimeout(r, 0));
  }
  camera.position.set(x, cidade.altura(x, z) + 1.4, z);
  camera.lookAt(olha[0] + 0.01, camera.position.y, olha[1]);
  camera.updateMatrixWorld();
  const t0 = cpu();
  vida.passo(dt, { x, z, carros: [], aPe: null });
  const t1 = cpu();
  vida.desenhar(dt, camera);
  if (k > 1) {
    custos.passo.push(t1 - t0);
    custos.desenhar.push(cpu() - t1);
  }
  if (process.env.VER && k > 1 && t1 - t0 > 8) console.log(`  ${(k * dt).toFixed(1)}s passo de ${(t1 - t0).toFixed(1)} ms${rede === vida.rede ? '' : ' (troca de rede)'}`);
  if (rede !== vida.rede) contas.trocas++;
  rede = vida.rede;
  const agora = new Map(transito.motoristas.map((m) => {
    const na = transito.naRua(m);
    return [m, na ? { na, x: m.pose.x, z: m.pose.z } : { na, x: 0, z: 0 }];
  }));
  if (k > 60) for (const [m, q] of agora) {
    const v = antes.get(m)!;
    if (v.na === q.na) continue;
    const p = q.na ? q : v;
    const longe = Math.hypot(p.x - x, p.z - z);
    if (longe > 200 || visao.escondido(p.x, p.z)) continue;
    contas[q.na ? 'surgiram' : 'sumiram']++;
    if (process.env.VER) console.log(`  ${(k * dt).toFixed(1)}s ${q.na ? 'surgiu' : 'sumiu'} à vista o ${m.id}${m.linha ? ' (ônibus)' : ''}${m.manobra ? ' na manobra' : ''} a ${longe.toFixed(0)} m`);
  }
  antes = agora;
  if (![...rede.vias.values()].some((v) => v.linha.achar(x, z).longe < 12) && k % 60 === 0) contas.semRua++;
  if (k % 60 === 0) {
    const perto = (p: { x: number; z: number }, r: number) => Math.hypot(p.x - x, p.z - z) < r;
    soma.carros += transito.motoristas.filter((m) => !m.linha && transito.naRua(m) && !m.naVaga && perto(m.pose, 135)).length;
    soma.onibus += transito.motoristas.filter((m) => m.linha && transito.naRua(m)).length;
    soma.gente += multidao.pessoas.filter((p) => p.guia !== 'fora' && perto(p, 77)).length;
    vezes++;
    if (vezes === 15) {
      console.log(`${(k * dt).toFixed(0)}s em ${x.toFixed(0)},${z.toFixed(0)}: carros ${(soma.carros / vezes).toFixed(1)}, ônibus ${(soma.onibus / vezes).toFixed(1)}, gente ${(soma.gente / vezes).toFixed(1)}, visitas ${vida.visitas.todas.size}, vias ${rede.vias.size}`);
      [soma, vezes] = [{ carros: 0, onibus: 0, gente: 0 }, 0];
    }
  }
}
console.log(contas, vida.visitas.contas);
for (const [nome, l] of Object.entries(custos)) {
  l.sort((a, b) => a - b);
  console.log(`${nome}: médio ${(l.reduce((a, b) => a + b, 0) / l.length).toFixed(2)} ms, 99% ${l[Math.floor(l.length * 0.99)]!.toFixed(2)}, pior ${l.at(-1)!.toFixed(1)}`);
}
