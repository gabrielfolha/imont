import { afterEach, expect, it, vi } from 'vitest';
import type { CarroDaRua } from '../src/fisica/frota';
import { catalogo } from '../src/garagem/catalogo';
import type { Comando } from '../src/jogo/cambio';
import type { Visita } from '../src/jogo/turno/visita';
import type { Pose } from '../src/mapa/vaga';
import { distancia, formaDoCarro } from '../src/pessoas/mente/plano';
import { NADA } from './apoio';
import { MAO, abrir, escalaDe } from './apoio-turno';
import * as rota from './quem-trabalha';

/*
 * O roteiro do navegador joga o turno por nomes de dentro do jogo, em código que o compilador não confere: quando o turno muda,
 * só se descobriria na fila do navegador. Aqui ele roda igual, contra a mesma física, com página, teclado e pessoa de mentira.
 */
const { umTurno } = await import(new URL('../ferramentas/roteiros-turno.mjs', import.meta.url).href);
const QUADRO = 1 / 60;
const CENA: Partial<Record<Visita['fase'], string>> = { chegando: 'vindo', jantando: 'jantando', naPorta: 'esperando', acertando: 'acertando', foi: 'foi' };

afterEach(() => vi.unstubAllGlobals());

/** O turno sem tela, com o que o roteiro lê e mexe pela porta de teste. */
async function paginaDeMentira(id: string) {
  const { plantao, p, t, fim } = await abrir(escalaDe(id), catalogo.map((c) => c.ficha));
  const { sitio } = t;
  let imposto: (() => Partial<Comando>) | null = null;
  const quem = { modo: 'aPe', x: 0, y: 0, z: 0, rumo: 0, porEm: (x: number, z: number, rumo: number, y: number) => void Object.assign(quem, { x, z, rumo, y: y - 1, modo: 'aPe' }) };
  const deLonge = (c: CarroDaRua, de: Pose): number => ((q) => (Math.abs((q.y ?? 0) - (de.y ?? 0)) > 1.6 ? Infinity : distancia(formaDoCarro(c.carro.ficha, q.x, q.z, q.rumo), de.x, de.z).d))(sitio.poseDe(c));
  const jogo = {
    tela: 'jogando', passeio: p, partida: undefined,
    expediente: { turno: t, plantao, quadro: { aberto: false }, recepcao: { estado: (v: Visita) => CENA[v.fase] ?? null } },
    aPe: {
      quem, camera: { comecar: () => undefined },
      get alvo(): CarroDaRua | null {
        const eu = sitio.trazer(quem);
        const longe = (c: CarroDaRua) => deLonge(c, eu) - (c === plantao.esperado ? 0.8 : 0);
        return quem.modo === 'aPe' ? (p.frota.carros.filter((c) => deLonge(c, eu) < 2.3).sort((a, b) => longe(a) - longe(b))[0] ?? null) : null;
      },
    },
    quadro(dt: number): void {
      if (jogo.tela !== 'jogando') return;
      p.avancar(dt, () => (quem.modo === 'dentro' && imposto ? { ...NADA, ...imposto() } : MAO));
      plantao.avancar(dt, quem.modo === 'aPe' ? quem : null, () => false);
      if (fim.length) jogo.tela = 'resultado';
    },
  };
  const passar = (segundos: number): void => {
    for (let s = 0; s < segundos; s += QUADRO) jogo.quadro(QUADRO);
  };
  const comandar = (c: typeof imposto | Partial<Comando>): void => void (imposto = c === null || typeof c === 'function' ? c : () => c);
  vi.stubGlobal('window', { __rota: rota, __imont: { jogo, comandar, camera: () => undefined, get estado() { return { tela: jogo.tela, x: p.dele.objeto.pos[0], z: p.dele.objeto.pos[2], fps: 60 }; } } });
  vi.stubGlobal('document', { querySelector: () => null });
  const avaliar = globalThis.eval;
  const teclas: string[] = [];
  const pagina = {
    evaluate: async (f: string | ((a: unknown) => unknown), a: unknown) => (typeof f === 'string' ? avaliar(f) : f(a)),
    async waitForFunction(f: string, _: null, { timeout }: { timeout: number }) {
      for (let ms = 0; !avaliar(f); ms += QUADRO * 1000) {
        if (ms > timeout) throw new Error(`não aconteceu: ${f}`);
        jogo.quadro(QUADRO);
      }
    },
    waitForTimeout: async (ms: number) => passar(ms / 1000),
    keyboard: { async press(k: string) {
      teclas.push(k);
      const { quadro } = jogo.expediente;
      if (k === 'KeyB') jogo.tela = (quadro.aberto = !quadro.aberto) ? 'parado' : 'jogando';
      else if (quem.modo === 'aPe') {
        const c = jogo.aPe.alvo!;
        expect(plantao.barra(c)).toBeNull();
        p.assumir(c);
        quem.modo = 'dentro';
      } else {
        passar(0.7);
        p.largar();
        const { x, y, z, rumo } = sitio.poseDe(p.dele);
        Object.assign(quem, sitio.levar({ x: x + Math.cos(rumo) * 1.5, y, z: z - Math.sin(rumo) * 1.5, rumo }), { modo: 'aPe' });
      }
    } },
  };
  return { pagina, t, teclas, jogo };
}

it('o roteiro faz o primeiro turno inteiro: guarda os três que chegam, devolve os quatro e não raspa em ninguém', async () => {
  const { pagina, t, teclas, jogo } = await paginaDeMentira('primeiro-cliente');
  const fotos: string[] = [];
  await umTurno({ pagina, foto: async (nome: string) => void fotos.push(nome), nome: 'ensaio' });
  // na calmaria uma das mesas pode pedir a conta também: mais uma devolução, com dois F
  const mesas = t.visitas.length - 4;
  expect([jogo.tela, t.visitas.every((v) => v.fase === 'foi'), t.toques]).toEqual(['resultado', true, 0]);
  expect(mesas).toBeLessThanOrEqual(2);
  expect(teclas.filter((k) => k === 'KeyF').length).toBe(14 + 2 * mesas);
  expect(t.ganho).toBeGreaterThan(20);
  expect(fotos.at(-1)).toMatch(/-fim$/);
}, 180_000);
