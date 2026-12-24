import { readFileSync } from 'node:fs';
import { MeshBasicMaterial, Scene } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Ret } from '../src/casa/formato';
import { Caminhante } from '../src/fisica/caminhante';
import { CAMADA, type Jolt, type JoltModulo } from '../src/fisica/jolt';
import type { V3 } from '../src/fisica/matematica';
import { Mundo } from '../src/fisica/mundo';
import { type Unidade, unidadesDe } from '../src/interiores/casco';
import { Interior, type Palco, degrausDaPorta } from '../src/interiores/interior';
import { TABELAS, type Montagem, montarInterior } from '../src/interiores/montar';
import { type Interno, planejar } from '../src/interiores/planta';
import { Portaria } from '../src/interiores/portaria';
import { deFaces, rampaDoPortao } from '../src/interiores/rampa';
import { levar } from '../src/mapa/pedaco';
import type { Bloco } from '../src/real/formato';
import { chaoDe } from '../src/real/gerar';
import { FISICA } from '../src/real/malha';
import { Vizinhanca } from '../src/real/moradas';
import { jolt } from './apoio';
import { cidadeSobPedido, gerar } from './apoio-real';

/** Um bloco em cada tantos: uma amostra espalhada pela cidade toda. */
const DE_CADA = 48;
const c = cidadeSobPedido();
const todos = (JSON.parse(readFileSync(new URL('../public/cidade/indice.json', import.meta.url), 'utf8')) as { blocos: string[] }).blocos;

const dentroDe = (c: readonly (readonly [number, number])[], x: number, z: number): boolean => {
  let sim = false;
  for (let i = 0, j = c.length - 1; i < c.length; j = i++) {
    const [[ax, az], [bx, bz]] = [c[i]!, c[j]!];
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) sim = !sim;
  }
  return sim;
};

/** Os prédios de um bloco com o que há atrás de cada porta. */
function* prediosDe(k: string): Generator<{ nome: string; us: Unidade[]; tapada: boolean }> {
  const [i, j] = k.split('_').map(Number) as [number, number];
  c.emVoltaDe(i, j);
  const viz = [...c.blocos.values()].filter((b) => Math.abs(b.i - i) <= 1 && Math.abs(b.j - j) <= 1);
  const [chao, v] = [chaoDe(viz, c.relevo.altura, Object.values(c.indice.lotes ?? {})), new Vizinhanca(viz)];
  for (const [n, p] of (c.blocos.get(k)?.predios ?? []).entries()) if (p.uso !== 'terreno') {
    const us = unidadesDe(p, chao, v);
    // no mapa, uns prédios encostam a porta na parede do vizinho: por ali ninguém passa
    const fora = us[0] && levar(us[0].lugar, [0, 0, 0.55]);
    const tapada = !!fora && viz.some((b) => b.predios.some((o) => o !== p && dentroDe(o.contorno, fora[0], fora[2])));
    yield { nome: `${k}#${n} ${p.uso}`, us, tapada };
  }
}

const em = ([x0, z0, x1, z1]: Ret, x: number, z: number, f = 0) => x > x0 - f && x < x1 + f && z > z0 - f && z < z1 + f;

/** O que há de errado nesta planta, ou nada. */
function defeitos({ planta, passagens, miolos }: Interno): string[] {
  const saida: string[] = [];
  if (passagens.some((p) => p.alcancadas < p.de || p.alcancadas < 1)) saida.push('móvel no caminho');
  planta.andares.forEach((a, n) => {
    const paredes = a.paredes.map(({ linha: [x0, z0, x1, z1], grossura: g }): Ret => (Math.abs(z0 - z1) < 1e-3 ? [x0, z0 - g / 2, x1, z0 + g / 2] : [x0 - g / 2, z0, x0 + g / 2, z1]));
    for (const { area, nome } of a.comodos) {
      const [x0, z0, x1, z1] = area;
      // a sobra ao lado da escada, mais fina que a parede, não é cômodo
      if (Math.min(x1 - x0, z1 - z0) < 0.2) continue;
      // logo depois da beirada há parede, ou outro cômodo
      for (const t of [0.1, 0.3, 0.5, 0.7, 0.9]) for (const [x, z] of [[x0 - 0.03, z0 + (z1 - z0) * t], [x1 + 0.03, z0 + (z1 - z0) * t], [x0 + (x1 - x0) * t, z0 - 0.03], [x0 + (x1 - x0) * t, z1 + 0.03]] as const) {
        if (!paredes.some((r) => em(r, x, z, 0.01)) && !a.comodos.some((o) => em(o.area, x, z, 0.04))) saida.push(`furo: ${nome} do andar ${n}`);
        else if (!miolos.some(([a0, , b0, a1, , b1]) => em([a0, b0, a1, b1], (x0 + x1) / 2, (z0 + z1) / 2, 0.02))) saida.push(`fora do prédio: ${nome}`);
      }
      const semPiso = nome !== 'vazio' && [0.15, 0.5, 0.85].some((s) => [0.15, 0.5, 0.85].some((t) => !(a.lajes ?? []).some((l) => em(l, x0 + (x1 - x0) * s, z0 + (z1 - z0) * t, 0.01))));
      if (semPiso) saida.push(`sem piso: ${nome} do andar ${n}`);
    }
  });
  // cada lance começa onde o outro acaba, e o último chega no andar de cima
  for (const [n, a] of planta.andares.entries()) {
    const cima = planta.andares[n + 1];
    if (!cima) break;
    const lances = planta.escadas.filter((e) => e.y0 > a.y - 0.01 && e.y1 < cima.y + 0.01).sort((p, q) => p.y1 - q.y1 || p.y0 - q.y0);
    let y = a.y;
    for (const l of lances) {
      if (l.degraus && Math.abs(l.y0 - y) > 0.02) saida.push('escada com vão');
      if (l.degraus && (l.y1 - l.y0) / l.degraus > 0.21) saida.push('degrau alto');
      y = l.y1;
    }
    if (Math.abs(y - cima.y) > 0.02) saida.push('escada que não chega');
  }
  return saida;
}

describe('o que há atrás das portas da cidade', () => {
  it(`numa amostra de um bloco em cada ${DE_CADA}, quase todo prédio abre e tem planta sem furo`, () => {
    let [total, abrem, trancados, tapadas, sobrados, pior] = [0, 0, 0, 0, 0, 0];
    const erros: string[] = [];
    const feitios: Record<string, number> = {};
    for (const k of todos.filter((_, n) => n % DE_CADA === 5)) for (const { nome, us, tapada } of prediosDe(k)) {
      total++;
      const t = performance.now();
      const u = us[0];
      const q = u ? planejar(u) : 'sem porta';
      pior = Math.max(pior, performance.now() - t);
      if (typeof q === 'string' || degrausDaPorta(u!.terreno(0, 0.45), u!.porta.meia) === null) {
        trancados++;
        continue;
      }
      erros.push(...new Set(defeitos(q).map((d) => `${nome}: ${d}`)));
      if (tapada) {
        tapadas++;
        continue;
      }
      abrem++;
      feitios[q.feitio] = (feitios[q.feitio] ?? 0) + 1;
      if (q.planta.escadas.length) sobrados++;
    }
    console.log(`${total} prédios: ${abrem} abrem (${((100 * abrem) / total).toFixed(1)}%), ${trancados} trancados, ${tapadas} com a porta na parede do vizinho, ${sobrados} com escada, ${erros.length} com defeito; a planta mais demorada levou ${pior.toFixed(0)} ms`, feitios, erros.slice(0, 12));
    expect(total).toBeGreaterThan(400);
    expect(abrem / total).toBeGreaterThan(0.92);
    expect(erros.length / total).toBeLessThan(0.01);
    expect(sobrados).toBeGreaterThan(20);
  }, 60_000);

  it('a mesma porta dá sempre a mesma planta, e cada montagem cabe nas tabelas da luz', () => {
    let feitas = 0;
    for (const { us } of prediosDe('-1_0')) for (const u of us.slice(0, 1)) {
      if (feitas > 14) break;
      const [a, b] = [montarInterior('x', u, 0), montarInterior('x', u, 0)];
      if (typeof a === 'string' || typeof b === 'string') continue;
      feitas++;
      expect(a.malhas.map((m) => m.indices.length)).toEqual(b.malhas.map((m) => m.indices.length));
      expect(a.comodos).toEqual(b.comodos);
      expect(a.comodos.length).toBeLessThan(TABELAS.salas);
      expect(a.furos.miolos.length).toBeLessThan(TABELAS.furos);
      expect(a.luz.pes.some(Number.isNaN)).toBe(false);
    }
    expect(feitas).toBeGreaterThan(8);
  }, 60_000);

  it('os lotes de quem tem construção própria ficam de fora', async () => {
    const lotes = Object.values(c.indice.lotes ?? {});
    const portaria = new Portaria(c.indice, Promise.resolve(c.relevo), async (i, j): Promise<Bloco | null> => (c.emVoltaDe(i, j), c.blocos.get(`${i}_${j}`) ?? null));
    for (const l of lotes) {
      const perto = await portaria.entradas(l.x, l.z, 30);
      expect(perto.length).toBeGreaterThan(0);
      for (const e of perto) expect(Math.hypot(e.lugar.x - l.x, e.lugar.z - l.z)).toBeGreaterThan(l.frente / 2);
    }
  }, 30_000);
});

describe('andar lá dentro', () => {
  let J: Jolt;
  beforeAll(async () => void (J = await jolt()));

  /** Uma cidade de mentira em volta do interior de verdade: só o chão e as paredes deste bloco. */
  function noBloco(k: string): { mundo: Mundo; b: ReturnType<typeof gerar>; palco: Palco; dentro(x: number, z: number, folga: number): boolean } {
    const [i, j] = k.split('_').map(Number) as [number, number];
    c.emVoltaDe(i, j);
    const b = gerar(c, i, j);
    const mundo = new Mundo(J, [], []);
    const por = (camada: 'chao' | 'obstaculo', atrito: number) => b.malhas.filter((m) => FISICA[m.nome] === camada).map((m) => mundo.porMalha(Float32Array.from(m.posicoes), Uint32Array.from(m.indices), [b.x0, 0, b.z0], CAMADA[camada], atrito));
    const corpos = { chao: por('chao', 0.6), obstaculo: por('obstaculo', 0.3) as JoltModulo.Body[] };
    const nada = () => undefined;
    const unicos = new Proxy({}, { get: () => new MeshBasicMaterial() });
    const palco = {
      cena: new Scene(), mundo, cidade: { unicos, malhasEm: () => [], corposEm: () => corpos },
      luz: { usar: nada, acender: nada, acostumar: nada, vidro: { material: new MeshBasicMaterial(), olhar: nada } }, furos: { abrir: nada, vestir: nada, despir: nada },
    } as unknown as Palco;
    return { mundo, b, palco, dentro: (x, z, f) => x > b.x0 + f && x < b.x0 + 200 - f && z > b.z0 + f && z < b.z0 + 200 - f };
  }

  /** Anda por estes pontos, no quadro da porta. Devolve onde parou. */
  function andar(i: Interior, quem: Caminhante, pontos: readonly (readonly [number, number])[]): V3 {
    for (const [u, v] of pontos) for (let t = 0; t < 6; t += 1 / 60) {
      const p = i.aqui(quem.pos);
      const [du, dv] = [u - p[0], v - p[2]];
      const d = Math.hypot(du, dv);
      if (d < 0.06) break;
      const [s, k] = [Math.sin(i.m.lugar.rumo), Math.cos(i.m.lugar.rumo)];
      const r = Math.min(1.4, d * 6) / d;
      quem.quer = { vx: (du * k + dv * s) * r, vz: (-du * s + dv * k) * r };
      i.passo(1 / 60, quem.pos, false, 720);
      quem.atravessar(i.passa(quem.pos));
      quem.avancar(1 / 60);
    }
    return i.aqui(quem.pos);
  }

  /** Sai da porta para fora, de palmo em palmo, por onde um corpo passa e um pé sobe. Devolve até que distância dela se chega. */
  function ateOnde(i: Interior, mundo: Mundo): number {
    const P = 0.25;
    const chao = (u: number, v: number, y: number): number | null => {
      const [x, , z] = levar(i.m.lugar, [u, 0, v]);
      const terreno = mundo.alturaAbaixo(x, i.m.lugar.y + y + 1, z, 4);
      // o patamar que a fachada põe na frente da porta também é chão
      const d = mundo.livre([x, i.m.lugar.y + y + 0.4, z], [0, -1, 0], 4);
      return terreno === null || d < 0.01 || d > 3.9 ? terreno : Math.max(terreno, i.m.lugar.y + y + 0.4 - d);
    };
    const vistos = new Set<string>();
    const fila: [number, number, number][] = [];
    const por = (a: number, b: number, y: number) => void (!vistos.has(`${a},${b}`) && (vistos.add(`${a},${b}`), fila.push([a, b, y])));
    const h0 = chao(0, 2 * P, 0);
    if (h0 === null) return 0;
    por(0, 2, h0 - i.m.lugar.y);
    let longe = 0;
    for (let n = 0; n < fila.length && longe < 4; n++) {
      const [a, b, y] = fila[n]!;
      longe = Math.max(longe, Math.hypot(a, b) * P);
      for (const [da, db] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        if (b + db < 2 || Math.abs(a + da) > 20) continue;
        const h = chao((a + da) * P, (b + db) * P, y);
        if (h === null || Math.abs(h - i.m.lugar.y - y) > 0.36) continue;
        const [s, c] = [Math.sin(i.m.lugar.rumo), Math.cos(i.m.lugar.rumo)];
        const dir: V3 = [da * c + db * s, 0, -da * s + db * c];
        const livre = [-0.2, 0, 0.2].every((lado) => [0.5, 1.2].every((alto) => mundo.livre(levar(i.m.lugar, [a * P + lado * Math.abs(db), y + alto, b * P + lado * Math.abs(da)]), dir, P + 0.24) >= P + 0.2));
        if (livre) por(a + da, b + db, h - i.m.lugar.y);
      }
    }
    return longe;
  }

  it('da calçada se entra pela porta, se anda no piso, se sobe a escada e se volta para a rua', () => {
    let [entraram, tentaram, subiram, escadas, sairam, deLonge, chegaram] = [0, 0, 0, 0, 0, 0, 0];
    const [falhas, barrados]: [string[], string[]] = [[], []];
    for (const k of ['-1_0', '2_1', '-3_-2', '3_0', '-5_3']) {
      const { mundo, palco, dentro } = noBloco(k);
      for (const { nome, us, tapada } of prediosDe(k)) {
        const u = us[0];
        if (tapada || !u || !dentro(u.lugar.x, u.lugar.z, 6)) continue;
        const m = montarInterior(nome, u, 0) as Montagem | string;
        if (typeof m === 'string') continue;
        tentaram++;
        const i = new Interior(m, palco);
        for (const passo of i.erguer()) void passo;
        for (const f of i.folhas) if (!f.porta.aberta) i.mexer(f.porta, 0, f.entrada ? 1 : 9);
        for (let t = 0; t < 1.5; t += 0.1) i.passo(0.1, [0, -500, 0], false, 720);
        const { x, y, z } = i.emFrente;
        // da porta se chega à rua?
        deLonge++;
        const ate = ateOnde(i, mundo);
        if (ate >= 4) chegaram++;
        else barrados.push(`${nome} ${m.feitio} ${ate.toFixed(1)}`);
        const quem = new Caminhante(mundo, [x, y + 0.05, z]);
        const chegou = andar(i, quem, [[0, 0.6 + (i.aqui([x, y, z])[2] - 0.9)], [0, 0.2], [0, m.entrada.z - 0.65]]);
        const foi = Math.abs(chegou[1]) < 0.12 && Math.abs(chegou[2] - (m.entrada.z - 0.65)) < 0.3;
        if (foi) entraram++;
        else falhas.push(`${nome} ${m.feitio} parou em ${chegou.map((n) => n.toFixed(2)).join(' ')}; rua ${(y - m.lugar.y).toFixed(2)}`);
        if (foi) {
          const volta = andar(i, quem, [[0, 0.2], [0, i.aqui([x, y, z])[2]]]);
          if (volta[2] > 0.5 && Math.abs(volta[1] - (y - m.lugar.y)) < 0.5) sairam++;
          else falhas.push(`${nome} não saiu: ${volta.map((n) => n.toFixed(2)).join(' ')}`);
        }
        const q = planejar(u) as Interno;
        const lances = q.planta.escadas.filter((e) => e.y1 <= (q.planta.andares[1]?.y ?? 0) + 0.01).sort((a, b) => a.y1 - b.y1 || a.y0 - b.y0);
        if (lances.length) {
          escadas++;
          const meio = ({ area: [x0, z0, x1, z1] }: (typeof lances)[number]) => [(x0 + x1) / 2, (z0 + z1) / 2] as const;
          const ponta = (e: (typeof lances)[number], s: number) => {
            const [mx, mz] = meio(e);
            const [x0, z0, x1, z1] = e.area;
            const d = e.para === 'x+' ? [1, 0] : e.para === 'x-' ? [-1, 0] : e.para === 'z+' ? [0, 1] : [0, -1];
            return [mx + (d[0]! * s * (x1 - x0 + 0.8)) / 2, mz + (d[1]! * s * (z1 - z0 + 0.8)) / 2] as const;
          };
          const [px, pz] = ponta(lances[0]!, -1);
          quem.colocar(levar(m.lugar, [px, 0.05, pz]));
          const alto = andar(i, quem, [...lances.map(meio), ponta(lances.at(-1)!, 1)]);
          if (Math.abs(alto[1] - q.planta.andares[1]!.y) < 0.15) subiram++;
          else falhas.push(`${nome} não subiu: ${alto.map((n) => n.toFixed(2)).join(' ')} de ${q.planta.andares[1]!.y.toFixed(2)}`);
        }
        quem.destruir();
        i.derrubar();
      }
      mundo.destruir();
    }
    console.log(`${chegaram} de ${deLonge} com caminho até a rua`, barrados.slice(0, 30).join('; '));
    console.log(`${entraram} de ${tentaram} entraram a pé, ${sairam} saíram; ${subiram} de ${escadas} escadas subidas`, falhas.slice(0, 25));
    expect(tentaram).toBeGreaterThan(60);
    expect(chegaram / deLonge).toBeGreaterThan(0.95);
    expect(entraram / tentaram).toBeGreaterThan(0.95);
    expect(sairam / entraram).toBeGreaterThan(0.97);
    expect(subiram / escadas).toBeGreaterThan(0.95);
  }, 120_000);

  it('por todo portão aberto se entra no quintal e se volta para a calçada', () => {
    let [portoes, rampas, passagens] = [0, 0, 0];
    const presos: string[] = [];
    for (const k of ['-1_0', '-3_-2']) {
      const { mundo, b } = noBloco(k);
      for (const c of b.soltas.cercados) for (const t of c.trechos.filter((q) => q.nome === 'portao')) {
        const s = (t.x0 + t.x1) / 2;
        const l = { x: c.x + c.dx * s, z: c.z + c.dz * s, dx: c.dx, dz: c.dz, meio: (t.x1 - t.x0) / 2 };
        const em = (n: number): V3 => [l.x + l.dz * n, 0, l.z - l.dx * n];
        const rua = mundo.alturaAbaixo(l.x, 600, l.z, 900)!;
        const chao = ([x, , z]: V3) => mundo.alturaAbaixo(x, rua + 1.6, z, 5) ?? rua;
        portoes++;
        const r = rampaDoPortao(l, (x, z) => chao([x, 0, z]));
        if (r) {
          rampas++;
          for (const f of r.faces.slice(0, -2)) {
            const [a, b, c] = f as [V3, V3, V3];
            // de cima, a frente da face é a que se vê
            expect((b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2])).toBeGreaterThan(0);
          }
          const { posicoes, indices } = deFaces(r.faces);
          mundo.porMalha(posicoes, indices, [0, 0, 0], CAMADA.chao, 0.6);
        }
        for (const lado of [1, -1]) {
          const [x, , z] = em(lado);
          const quem = new Caminhante(mundo, [x, chao([x, 0, z]) + 0.03, z]);
          for (let n = 0; n < 110; n++) {
            quem.quer = { vx: -l.dz * lado * 1.4, vz: l.dx * lado * 1.4 };
            quem.avancar(1 / 60);
          }
          const foi = ((quem.pos[0] - l.x) * l.dz - (quem.pos[2] - l.z) * l.dx) * lado;
          if (foi < -0.6) passagens++;
          else presos.push(`${k} ${l.meio.toFixed(2)} ${foi.toFixed(2)}`);
          quem.destruir();
        }
      }
      mundo.destruir();
    }
    console.log(`${portoes} portões, ${rampas} com rampa, ${passagens} de ${portoes * 2} passagens`, presos.slice(0, 12));
    expect(portoes).toBeGreaterThan(20);
    expect(passagens / (portoes * 2)).toBeGreaterThan(0.95);
  }, 60_000);
});
