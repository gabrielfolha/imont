import { vi } from 'vitest';
import type { CarroDaRua, Frota } from '../src/fisica/frota';
import type { Comando } from '../src/jogo/cambio';
import type { ComandoCompleto } from '../src/jogo/partida';
import type { Plantao } from '../src/jogo/turno/plantao';
import type { Visita } from '../src/jogo/turno/visita';
import type { Pose } from '../src/mapa/vaga';
import { distancia, formaDoCarro } from '../src/pessoas/mente/plano';
import { NADA } from './apoio';
import { MAO } from './apoio-turno';
import * as rota from './quem-trabalha';

const QUADRO = 1 / 60;
const CENA: Partial<Record<Visita['fase'], string>> = { chegando: 'vindo', jantando: 'jantando', naPorta: 'esperando', acertando: 'acertando', foi: 'foi' };
const EM_CENA = { estado: (v: Visita): string | null => CENA[v.fase] ?? null };

/** O manobrista a pé, onde o roteiro o põe. */
export interface EmPe {
  modo: 'aPe' | 'dentro';
  x: number;
  y: number;
  z: number;
  rumo: number;
}

/** O que há por trás da página: a partida num mapa ou o passeio na cidade. */
interface Mundo {
  frota: Frota;
  dele: CarroDaRua;
  avancar(dt: number, comando: () => ComandoCompleto): void;
  largar(): void;
}

interface Cenario {
  p: Mundo;
  plantao: Plantao;
  assumir(c: CarroDaRua): void;
  acabou(): boolean;
  /** Os clientes em pessoa. Sem eles, cada um está onde o turno diz. */
  recepcao?: { estado(v: Visita): string | null };
  /** Roda a cada quadro, depois do carro e do turno: a rua em volta. */
  aoPassar?(dt: number, quem: EmPe): void;
  /** O que o roteiro do navegador usa para pensar os caminhos, se não for o de sempre. */
  caminhoDo?: typeof rota.caminhoDo;
}

/**
 * O jogo sem tela, com o que o roteiro do navegador (ferramentas/roteiros-turno.mjs) lê e mexe pela porta de teste: página,
 * teclado e pessoa de mentira, física de verdade. Quem usa desfaz os globais com `vi.unstubAllGlobals()`.
 */
export function paginaDeMentira({ p, plantao, assumir, acabou, aoPassar, recepcao = EM_CENA, caminhoDo = rota.caminhoDo }: Cenario) {
  const { turno } = plantao;
  const { sitio } = turno;
  let imposto: (() => Partial<Comando>) | null = null;
  const quem = { modo: 'aPe' as EmPe['modo'], x: 0, y: 0, z: 0, rumo: 0, porEm: (x: number, z: number, rumo: number, y: number) => void Object.assign(quem, { x, z, rumo, y: y - 1, modo: 'aPe' }) };
  const deLonge = (c: CarroDaRua, de: Pose): number => ((q) => (Math.abs((q.y ?? 0) - (de.y ?? 0)) > 1.6 ? Infinity : distancia(formaDoCarro(c.carro.ficha, q.x, q.z, q.rumo), de.x, de.z).d))(sitio.poseDe(c));
  const jogo = {
    tela: 'jogando', passeio: p, partida: undefined,
    expediente: { turno, plantao, quadro: { aberto: false }, recepcao },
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
      aoPassar?.(dt, quem);
      if (acabou()) jogo.tela = 'resultado';
    },
  };
  const passar = (segundos: number): void => {
    for (let s = 0; s < segundos; s += QUADRO) jogo.quadro(QUADRO);
  };
  const comandar = (c: typeof imposto | Partial<Comando>): void => void (imposto = c === null || typeof c === 'function' ? c : () => c);
  vi.stubGlobal('window', { __rota: { ...rota, caminhoDo }, __imont: { jogo, comandar, camera: () => undefined, get estado() { return { tela: jogo.tela, x: p.dele.objeto.pos[0], z: p.dele.objeto.pos[2], fps: 60 }; } } });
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
        const nao = plantao.barra(c);
        if (nao) throw new Error(nao);
        assumir(c);
        quem.modo = 'dentro';
      } else {
        passar(0.7);
        p.largar();
        const { x, y, z, rumo } = sitio.poseDe(p.dele);
        Object.assign(quem, sitio.levar({ x: x + Math.cos(rumo) * 1.5, y, z: z - Math.sin(rumo) * 1.5, rumo }), { modo: 'aPe' });
      }
    } },
  };
  return { pagina, teclas, jogo };
}
