import { describe, expect, it } from 'vitest';
import { type FichaCarro, carros, hatch91 } from '../src/carros';
import { catalogo } from '../src/garagem/catalogo';
import { type TurnoEscalado, TURNOS } from '../src/jogo/turno/escala';
import { chegada } from '../src/jogo/turno/lugar';
import type { Sitio } from '../src/jogo/turno/sitio';
import type { Turno } from '../src/jogo/turno/turno';
import type { Lugar3D } from '../src/mapa/pedaco';
import type { Pose } from '../src/mapa/vaga';
import { ir } from '../src/planejador/vagas';
import { comprimento, contarManobras } from '../src/planejador/plano';
import { abrir, assentado, escalaDe } from './apoio-turno';
import { guardar, naFrente, trazer } from './rota-turno';

/** Joga o turno inteiro, num mundo só, do jeito que o planejador mandar. */
async function jogar(escala: TurnoEscalado, garagem: readonly FichaCarro[], sitio?: Sitio): Promise<Turno> {
  const cena = await abrir(escala, garagem, sitio);
  try {
    return jogarNela(escala, cena);
  } finally {
    // um mundo que ficou para trás, mesmo de um turno que falhou, pesa em todos os seguintes
    cena.p.destruir();
  }
}

function jogarNela(escala: TurnoEscalado, cena: Awaited<ReturnType<typeof abrir>>): Turno {
  const { p, t, fatos, fim, plantao } = cena;
  const batidas: string[] = [];
  p.aoBater = (e) => batidas.push(`${e.nome} em ${t.sitio.trazer({ x: p.foto().pos[0], z: p.foto().pos[2], rumo: 0 }).x.toFixed(1)}`);
  const mover = (id: string, porta: boolean) => {
    const c = t.carro(id);
    // só quem chega dá a chave na mão; a dos outros está no quadro, e ele entra em qualquer carro sem esperar nada
    if (!porta && c === t.cliente) cena.chave(id);
    cena.entrar(id);
    const trechos = porta ? trazer(t) : guardar(t, c);
    const antes = p.tempo;
    cena.dirigir(trechos);
    console.log(`${escala.id}: ${c.dono}, ${contarManobras(trechos)} manobras, ${comprimento(trechos).toFixed(0)} m, ${(p.tempo - antes).toFixed(0)} s, toques ${batidas.join(' ') || 0}, ${fatos.at(-1)?.tipo} em ${t.onde(c)}`);
    expect([fatos.at(-1)?.tipo, batidas]).toEqual([porta ? 'entregou' : c === t.cliente ? 'guardou' : 'largou', []]);
  };
  for (;;) {
    const { pedido } = t;
    if (pedido.tipo === 'buscar') {
      const mexer = naFrente(t);
      expect(mexer).not.toBeNull();
      for (const id of mexer!) mover(id, false);
    }
    mover(pedido.carro, pedido.tipo === 'buscar');
    cena.esperar(40, undefined, () => t.pedido !== pedido || fim.length > 0);
    if (fim.length) break;
    expect(t.pedido).not.toBe(pedido);
  }
  expect(plantao.partida.toques).toBe(0);
  return t;
}

const conferir = (t: Turno, com: string) => {
  const { ganho, possivel, estrelas, toques } = t.fechamento;
  console.log(`${t.escala.id} com ${com}: R$ ${ganho} de ${possivel}, ${estrelas} estrelas, ${t.tempo.toFixed(0)} s`);
  expect(toques).toBe(0);
  expect(ganho).toBeGreaterThan(0);
};

describe.each(carros.map((c) => [c.ficha.id, c.ficha] as const))('com %s, o planejador acha o caminho e o carro de verdade faz sem encostar', (_id, f) => {
  it.each(TURNOS.map((t) => [t.id, t] as const))('%s', async (_n, escala) => conferir(await jogar(escala, [f]), f.id));
});

describe('com os carros de todo dia, um de cada tipo', () => {
  const garagem = catalogo.map((c) => c.ficha);
  it.each(TURNOS.map((t) => [t.id, t] as const))('%s', async (_n, escala) => conferir(await jogar(escala, garagem), 'a garagem inteira'));
});

/** Quarteirões inventados: rumo qualquer, longe da origem e noutra cota. */
const LOTES: Lugar3D[] = [{ x: 412.6, y: 11.8, z: -233.1, rumo: 0.71 }, { x: -188.3, y: -6.4, z: 951.9, rumo: -2.36 }];

describe('com o restaurante noutro ponto do mundo, girado e noutra altura', () => {
  it.each(LOTES)('a vaga dupla se resolve igual em %o', async (lugar) => conferir(await jogar(escalaDe('vaga-dupla'), [hatch91], assentado(lugar)), hatch91.id));

  it.each(LOTES)('o planejador também acha o caminho direto nas coordenadas do mundo, em %o', (lugar) => {
    const { mapa, lugar: l } = assentado(lugar);
    const sitio = assentado(l);
    const daRua: Pose = chegada(hatch91, []);
    const vagas: Pose[] = [{ x: 14.45, z: 7.2, rumo: -Math.PI / 2 }, { x: -2, z: 27.4, y: 1.4, rumo: -Math.PI / 2 }];
    const la = ir({ mapa, ficha: hatch91, de: sitio.levar(daRua), ate: sitio.levar(vagas[0]!), parados: [], limite: 120_000 });
    expect(la).not.toBeNull();
    const rampa = ir({ mapa, ficha: hatch91, de: sitio.levar(daRua), ate: sitio.levar(vagas[1]!), parados: [], limite: 120_000 });
    expect(rampa).not.toBeNull();
  });
});
