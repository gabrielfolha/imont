import type { Pessoa } from '../src/pessoas/mente/pessoa';
import type { P2 } from '../src/transito/linha';
import type { Motorista } from '../src/transito/motorista';
import type { Via } from '../src/transito/rede';
import { PASSO_RUA } from '../src/transito/transito';
import { QuemJoga, Relogio } from './apoio-jogador';
import { caixa, encostam } from './apoio-transito';
import { cidadeViva } from './apoio-vida';

/** Metros de rua antes e depois do cruzamento, no caminho de quem joga. */
const [ANTES, DEPOIS] = [70, 40];
/** A menos disto de quem joga, em metros, ninguém pode ficar dentro de ninguém. */
export const A_VISTA = 60;

/** Quem joga passa e torna a passar por um cruzamento da cidade, com a vida toda em volta, por `segundos`. */
export function passarPeloCruzamento(semente: number, [cx, cz]: P2, segundos = 600) {
  const c = cidadeViva({ x: cx, z: cz, semente, minutos: 10.3 * 60 });
  const { transito: t } = c;
  const vias = [...t.rede.vias.values()];
  const retos = vias.filter((v) => v.passa?.vira === 0 && Math.hypot(v.linha.em(0).x - cx, v.linha.em(0).z - cz) < 30);
  const via = retos[semente % retos.length]!;
  const caminho = [via];
  const soma = (de: number, ate?: number) => caminho.slice(de, ate).reduce((s, v) => s + v.linha.total, 0);
  const reta = (l: readonly Via[]) => l.filter((v) => !caminho.includes(v)).sort((a, b) => Math.abs(a.passa?.vira ?? 0) - Math.abs(b.passa?.vira ?? 0))[0];
  for (let v; soma(0, caminho.indexOf(via)) < ANTES && (v = reta(vias.filter((q) => q.depois.includes(caminho[0]!.id)))); ) caminho.unshift(v);
  for (let v; soma(caminho.indexOf(via) + 1) < DEPOIS && (v = reta(caminho.at(-1)!.depois.map((d) => t.rede.vias.get(d)!))); ) caminho.push(v);
  const linha = caminho.flatMap((v: Via) => Array.from({ length: Math.ceil(v.linha.total / 1.5) }, (_, i): P2 => {
    const p = v.linha.em(i * 1.5);
    return [p.x, p.z];
  }));
  const eu = new QuemJoga(t, linha, 8);
  eu.sinais = caminho.flatMap((v, i) => (v.passa?.grupo ? [{ s: soma(0, i), via: v }] : []));
  const r = new Relogio(t);
  let [ha, pior, vezes, junto] = [0, 0, 0, 0];
  const juntos = new Set<Motorista>();
  const pares = new Set<string>();
  const caidos = new Map<Pessoa, number>();
  for (let k = 0; k < segundos / PASSO_RUA; k++) {
    const { x, z, rumo } = eu.visto.forma;
    if (k % 6 === 0) c.mover(x, z, rumo);
    // ele recomeça o caminho quando não há ninguém ali
    const fora = k < 300 || (eu.s === 0 && t.motoristas.some((m) => t.naRua(m) && Math.hypot(m.pose.x - x, m.pose.z - z) < 8));
    if (!fora) eu.passo();
    c.passo(PASSO_RUA, fora ? [] : [eu.visto]);
    r.olhar();
    // sem o corpo desenhado, é o teste que levanta quem ele atropelou
    for (const p of c.multidao.pessoas) {
      if (!p.caida) caidos.delete(p);
      else if (t.tempo - (caidos.get(p) ?? caidos.set(p, t.tempo).get(p)!) > 6) p.levantar(c.multidao, 'atropelada');
    }
    // atrás de quem espera o sinal, ele também espera por ele
    const daFrente = t.motoristas.find((m) => t.naRua(m) && !m.naVaga && Math.hypot(m.pose.x - x - Math.sin(rumo) * 5, m.pose.z - z - Math.cos(rumo) * 5) < 2.5);
    ha = fora || eu.v > 0.1 ? 0 : ha + (eu.noSinal || daFrente?.comRazao ? 0 : PASSO_RUA);
    pior = Math.max(pior, ha);
    for (const m of t.motoristas) {
      if (m.atravessa.size && !juntos.has(m)) vezes += 0.5;
      if (m.atravessa.size) juntos.add(m);
      else juntos.delete(m);
    }
    if (k % 6) continue;
    const perto = t.motoristas.filter((m) => t.naRua(m) && !m.naVaga && Math.hypot(m.pose.x - x, m.pose.z - z) < A_VISTA).map((m) => ({ m, f: caixa(m) }));
    perto.forEach(({ m, f }, i) => {
      for (const o of perto.slice(i + 1)) {
        if (!encostam(f, o.f)) continue;
        junto += 6 * PASSO_RUA;
        pares.add(`${m.id} e ${o.m.id}`);
      }
    });
  }
  return { problemas: r.problemas, pior, dosOutros: r.pior, voltas: eu.voltas, vezes, junto, pares };
}
