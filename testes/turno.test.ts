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
import { guardar, naFrente, proximo, trazer } from './rota-turno';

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
  const { p, t, fim, plantao } = cena;
  const batidas: string[] = [];
  p.aoBater = (e) => batidas.push(`${e.nome} em ${t.sitio.trazer({ x: p.foto().pos[0], z: p.foto().pos[2], rumo: 0 }).x.toFixed(1)}`);
  /** Com `preso`, só tira este carro da frente do outro. */
  const mover = (id: string, porta: boolean, preso: string | null = null) => {
    const c = t.carro(id);
    cena.entrar(id);
    const pensar = () => (porta ? trazer(t, c) : guardar(t, c, undefined, preso ? t.carro(preso) : null));
    const trechos = pensar();
    const antes = p.tempo;
    cena.dirigir(trechos, pensar);
    console.log(`${escala.id}: ${c.dono}, ${contarManobras(trechos)} manobras, ${comprimento(trechos).toFixed(0)} m, ${(p.tempo - antes).toFixed(0)} s, toques ${batidas.join(' ') || 0}, ${cena.deu} em ${t.onde(c)}`);
    // o dono deste já está na porta, e não gosta de ver o carro dele indo para outra vaga
    const quer = preso && t.visitaDe(c)?.fase === 'naPorta' ? 'recusou' : preso || porta ? 'largou' : 'guardou';
    expect([cena.deu, batidas]).toEqual([quer, []]);
  };
  for (;;) {
    cena.passar(900, () => !!proximo(t) || fim.length > 0);
    if (fim.length) break;
    const pedido = proximo(t);
    if (!pedido) throw new Error(`ninguém pede mais nada, e o turno não acaba: ${t.visitas.map((v) => `${v.id} ${v.fase}`).join(', ')}`);
    const { tipo, visita: v } = pedido;
    if (tipo === 'guardar') {
      mover(v.id, false);
      continue;
    }
    const mexer = naFrente(t, v.carro);
    expect(mexer).not.toBeNull();
    for (const id of mexer!) mover(id, false, v.id);
    mover(v.id, true);
    // o dono aparece, se ainda não estava ali, acerta e vai embora
    cena.passar(90, () => v.fase === 'acertando' || v.fase === 'foi');
    expect([v.id, v.fase]).toEqual([v.id, expect.stringMatching(/acertando|foi/)]);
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

describe('com os carros mais altos', () => {
  it.each(['cerrado', 'major'])('%s sobe a rampa, estaciona em cima e desce, sem raspar o teto na viga da boca', async (modelo) => {
    const cheia = escalaDe('casa-cheia');
    // o térreo cheio e um cliente só, para ninguém chegar no pé da rampa enquanto ele desce
    const nonato = cheia.carros.filter((c) => c.id === 'nonato').map((c) => ({ ...c, modelo }));
    const cena = await abrir({ ...cheia, carros: nonato, jantares: cheia.jantares.filter((j) => j.carro === 'nonato') }, catalogo.map((c) => c.ficha));
    const { p, t } = cena;
    const batidas: string[] = [];
    p.aoBater = (e) => batidas.push(e.nome);
    cena.chave('nonato');
    const c = t.carro('nonato');
    cena.entrar(c.id);
    cena.dirigir(guardar(t, c), () => guardar(t, c));
    expect([cena.deu, Number(t.onde(c)) > 100, batidas]).toEqual(['guardou', true, []]);
    cena.entrar(c.id);
    cena.dirigir(trazer(t, c), () => trazer(t, c));
    expect([t.naPorta(c), batidas]).toEqual([true, []]);
    p.destruir();
  });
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
