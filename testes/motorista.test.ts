import { beforeAll, describe, expect, it } from 'vitest';
import { hatch91 } from '../src/carros';
import type { Jolt } from '../src/fisica/jolt';
import { rumoDe } from '../src/fisica/matematica';
import type { Pose } from '../src/mapa/vaga';
import type { Passeio } from '../src/real/passeio';
import { NADA, jolt } from './apoio';
import { cidadeDaHistoria, consultaDaHistoria } from './apoio-historia';
import { cidadeSolida } from './apoio-rua-fisica';
import { Motorista, type Vivo, vagasPerto } from './motorista';

/*
 * O motorista do dia inteiro na rua de verdade, com os carros parados e sem trânsito: sai da vaga, chega, encosta e não bate.
 * O roteiro do navegador (ferramentas/roteiros-dia.mjs) usa este mesmo motorista.
 */

let J: Jolt;
const cidade = cidadeDaHistoria();
const consulta = consultaDaHistoria();
const [trabalho, casa] = [cidade.marco('restaurante').porta, cidade.casa()];

/** Os carros parados que existem perto dele, já firmes no chão. */
function chegar(p: Passeio, { x, z, rumo }: Pose): void {
  expect(p.colocar(x, z, rumo)).toBe(true);
  for (let i = 0; i < 40; i++) p.estacionados.seguir(x, z);
  for (let i = 0; i < 240; i++) p.passo({ ...NADA, freioMao: 1 });
}

function viajar(p: Passeio, de: Pose, destino: { x: number; z: number }, aoMenos: number, vivos: () => Vivo[] = () => []) {
  chegar(p, de);
  const m = new Motorista({ passeio: p, cidade, consulta, vivos, fechados: () => [] }, destino, aoMenos);
  let [batidas, pior] = [0, 0];
  for (let i = 0; i < 240 * 600 && !m.pronto && !m.desistiu; i++) {
    p.passo({ ...NADA, ...m.comando() });
    if (i % 4 === 0) p.estacionados.seguir(m.aqui.x, m.aqui.z);
    for (const b of p.mundo.impactos) if (b.quem === p.dele.objeto || b.em === p.dele.objeto) [batidas, pior] = [batidas + 1, Math.max(pior, b.velocidade)];
  }
  const { pos, rot } = p.foto();
  // para fora da guia, medido na rua em que ele encostou
  const r = cidade.naRua({ x: pos[0], z: pos[2] });
  const guia = cidade.ruas.via(r.peca).g - Math.abs(r.fora) - p.ficha.largura / 2;
  const torto = Math.abs(Math.sin(rumoDe(rot) - cidade.ruas.eixo(r.peca, r.s).rumo));
  process.stdout.write(`MOTORISTA ${m.resumo}; ${guia.toFixed(2)} m da guia, torto ${torto.toFixed(2)}, ${batidas} batidas, a pior a ${pior.toFixed(2)} m/s\n`);
  return { m, batidas, guia, torto, longe: Math.hypot(pos[0] - destino.x, pos[2] - destino.z) };
}

beforeAll(async () => void (J = await jolt()), 60_000);

describe('quem dirige sozinho pela cidade', () => {
  it('sempre há vaga perto do trabalho e de casa', () => {
    for (const l of [trabalho, casa.porta]) {
      const vagas = vagasPerto(cidade, l);
      expect(vagas.length).toBeGreaterThan(4);
      expect(Math.hypot(vagas[0]!.x - l.x, vagas[0]!.z - l.z)).toBeLessThan(110);
    }
  });

  it('atravessa o centro, estaciona perto do trabalho e sai de lá sem encostar em ninguém', () => {
    // a mão única dá uma volta grande: o recorte precisa ter o caminho inteiro
    const p = cidadeSolida(J, hatch91, undefined, { i0: -1, j0: -1, i1: 2, j1: 2 });
    const de = vagasPerto(cidade, { x: 0, z: 0 }, 0, 160)[0]!;
    const ida = viajar(p, de, trabalho, 16);
    expect(ida.m.fase, ida.m.porque).toBe('encostado');
    expect(ida.batidas).toBe(0);
    expect(ida.guia).toBeGreaterThan(0);
    expect(ida.guia).toBeLessThan(0.9);
    expect(ida.torto).toBeLessThan(0.12);
    expect(ida.longe).toBeGreaterThan(15);
    const volta = viajar(p, ida.m.aqui, de, 0);
    expect(volta.m.fase, volta.m.porque).toBe('encostado');
    expect(volta.batidas).toBe(0);
    p.destruir();
  }, 240_000);

  it('sai da frente de casa, dá a volta na quadra e encosta de novo', () => {
    const [i, j] = [casa.x, casa.z].map((v) => Math.floor(v / consulta.indice.lado)) as [number, number];
    const p = cidadeSolida(J, hatch91, undefined, { i0: i - 1, j0: j - 1, i1: i + 1, j1: j + 1 });
    const longe = vagasPerto(cidade, casa.porta, 60, 170)[0]!;
    const ida = viajar(p, casa, longe, 0);
    expect(ida.m.fase, ida.m.porque).toBe('encostado');
    const volta = viajar(p, ida.m.aqui, casa.porta, 0);
    expect(volta.m.fase, volta.m.porque).toBe('encostado');
    expect(ida.batidas + volta.batidas).toBe(0);
    p.destruir();
  }, 240_000);
});
