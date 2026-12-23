import { Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Jolt } from '../src/fisica/jolt';
import { type V3, rumoDe } from '../src/fisica/matematica';
import { type Objeto, SEM_GIRO } from '../src/mapa/objetos';
import { sortearAparencia } from '../src/pessoas/aparencia';
import { Gente } from '../src/pessoas/gente3d';
import { Multidao } from '../src/pessoas/mente/multidao';
import type { TipoEvento } from '../src/pessoas/mente/pessoa';
import { Estorvos, distancia, formaDoCarro, vistoDeCima } from '../src/pessoas/mente/plano';
import type { RedeAPe } from '../src/pessoas/mente/rede';
import { Ensaio, jolt, planoInclinado } from './apoio';

let J: Jolt;
beforeAll(async () => {
  J = await jolt();
});

const QUADRO = 1 / 60;
const REDE: RedeAPe = { passeios: [{ id: 'a', pontos: [[-5, 0, -40], [-5, 0, 60]], largura: 2, ligaInicio: [], ligaFim: [] }], travessias: [] };
const muro = (pos: V3, meia: V3): Objeto => ({ nome: 'muro', pos, rot: SEM_GIRO, forma: { tipo: 'caixa', meia } });

interface Caso {
  /** Velocidade do carro, m/s. */
  v: number;
  rumo?: number;
  lado?: number;
  objetos?: Objeto[];
  /** O carro freia depois da batida; senão segue embalado. */
  freia?: boolean;
  semente?: number;
  chinelo?: boolean;
  segundos?: number;
  rotina?: boolean;
}

/** Um carro lançado contra alguém que não sai da frente, no plano, a nove metros. */
function atropelar({ v, rumo = 0, lado = 0, objetos = [], freia = true, semente = 5, chinelo = true, segundos = 14, rotina = false }: Caso) {
  const en = new Ensaio(J, planoInclinado(0), objetos);
  const m = new Multidao(REDE, new Estorvos(objetos.map(vistoDeCima)), semente);
  const p = m.por({ ...sortearAparencia(semente), calcado: chinelo ? 'chinelo' : 'tenis' }, lado, 9, rumo, rotina);
  p.sacolas = { E: 1, D: 0 };
  p.reflexo = Infinity;
  p.ficar(rotina ? 9 / v + 1 : 999);
  const g = new Gente(m, () => 0);
  g.quedas.trocarMundo(en.mundo);
  en.mundo.corpos.SetLinearVelocity(en.carro.corpo.GetID(), new J.Vec3(0, 0, v));
  for (const r of en.carro.rodas) r.omega = v / en.carro.ficha.raioRoda;
  Object.assign(en.carro.pedais, { marcha: 'N', acelerador: 0, freio: 0 });
  const eventos: TipoEvento[] = [];
  m.ouvintes.add((e) => eventos.push(e.tipo));
  const s = { bateu: -1, vBateu: 0, vDepois: 0, fases: [] as string[], alto: 0, fundo: 9, longe: 0, dePe: -1, perdeu: false, cambalhota: 0, zMax: 0, pulo: 0 };
  let x0: V3 = [0, 0, 0];
  let antes: V3 | null = null;
  const osso = (o: 'quadril' | 'cabeca' | 'peito') => g.animadorDe(p)!.armacao.onde(o);
  for (let t = 0; t < segundos; t += QUADRO) {
    if (s.bateu >= 0 && freia) en.carro.pedais.freio = 0.8;
    for (let i = 0; i < 4; i++) en.passo();
    const { pos, rot } = en.carro.foto();
    const r = rumoDe(rot);
    const vc = en.carro.velocidade;
    m.avancar(QUADRO, [{ forma: formaDoCarro(en.carro.ficha, pos[0], pos[2], r), vx: Math.sin(r) * vc, vz: Math.cos(r) * vc }]);
    if (p.caida && s.bateu < 0) {
      s.bateu = t;
      s.vBateu = vc;
      x0 = [p.x, 0, p.z];
    }
    if (s.bateu >= 0 && t - s.bateu < 0.3) s.vDepois = vc;
    g.atualizar(QUADRO, new Vector3(0, 2, 0));
    const q = g.quedas.tomboDe(p);
    if (q && s.fases.at(-1) !== q.fase) s.fases.push(q.fase);
    const agora = osso('quadril');
    // nenhum quadro teletransporta o corpo
    if (antes && s.bateu >= 0) s.pulo = Math.max(s.pulo, Math.hypot(agora[0] - antes[0], agora[1] - antes[1], agora[2] - antes[2]));
    antes = agora;
    if (q?.fase === 'solto') {
      s.alto = Math.max(s.alto, agora[1]);
      s.fundo = Math.min(s.fundo, agora[1], osso('peito')[1], osso('cabeca')[1]);
      if (osso('cabeca')[1] < agora[1] - 0.25 && agora[1] > 0.5) s.cambalhota++;
    }
    if (s.bateu >= 0) {
      s.longe = Math.max(s.longe, Math.hypot(p.x - x0[0], p.z - x0[2]));
      s.zMax = Math.max(s.zMax, p.z);
      if (s.dePe < 0 && !p.caida) {
        s.dePe = t - s.bateu;
        s.perdeu = g.quedas.perdeuAlgo(p);
      }
    }
  }
  const fim = { ...s, eventos, p, altura: osso('cabeca')[1] };
  g.destruir();
  expect(en.mundo.soltos.size).toBe(0);
  en.mundo.destruir();
  return fim;
}

describe('atropelamento de desenho animado', () => {
  it('encostar devagar só empurra; mais forte derruba sentada; médio rola; rápido joga longe', () => {
    const leve = atropelar({ v: 1.1, segundos: 12 });
    expect(leve.eventos).not.toContain('atropelado');
    const senta = atropelar({ v: 2.5, rumo: Math.PI });
    expect(senta.fases).toEqual(['sentada']);
    const rola = atropelar({ v: 5.5, rumo: 1 });
    const voa = atropelar({ v: 13, rumo: 1 });
    expect(rola.fases).toEqual(['solto', 'levantando']);
    expect(voa.alto).toBeGreaterThan(rola.alto + 0.4);
    expect(voa.longe).toBeGreaterThan(rola.longe * 1.6);
    expect(voa.cambalhota).toBeGreaterThan(3);
    expect(voa.perdeu).toBe(true);
  });

  it('todo mundo levanta, de qualquer jeito que o carro pegue', () => {
    for (const v of [1.8, 2.6, 3.6, 5, 7, 9, 12, 16]) {
      for (const rumo of [0, 1.6, 3.1, -1.6]) {
        for (const [freia, lado] of [[true, 0.5], [false, -0.7]] as const) {
          const r = atropelar({ v, rumo, lado, freia, semente: Math.round(v * 10 + rumo) });
          const caso = `${v} m/s, rumo ${rumo}, ${freia ? 'freia' : 'segue'}: ${JSON.stringify({ ...r, p: 0 })}`;
          if (r.bateu < 0) continue;
          expect(r.dePe, caso).toBeGreaterThan(1);
          expect(r.dePe, caso).toBeLessThan(11);
          expect(r.fundo, caso).toBeGreaterThan(0);
          expect(r.altura, caso).toBeGreaterThan(1.1);
          expect(r.pulo, caso).toBeLessThan(0.36);
          expect(r.eventos.filter((e) => e === 'levantou').length, caso).toBe(r.eventos.filter((e) => e === 'atropelado').length);
        }
      }
    }
  }, 40_000);

  it('o carro não sente a batida', () => {
    for (const v of [4, 12]) {
      const r = atropelar({ v, freia: false });
      expect(Math.abs(r.vDepois - r.vBateu)).toBeLessThan(0.25);
    }
  });

  it('muro segura quem voa, e ninguém levanta dentro dele', () => {
    const objetos = [muro([0, 1.1, 13], [12, 1.1, 0.1]), muro([1.7, 1.1, 5], [0.1, 1.1, 8])];
    for (const semente of [1, 2, 3, 4, 5, 6]) {
      const r = atropelar({ v: 13, objetos, semente, lado: 0.4, rumo: semente });
      expect(r.zMax).toBeLessThan(13.1);
      expect(r.dePe).toBeGreaterThan(1);
      for (const o of objetos) expect(distancia(vistoDeCima(o), r.p.x, r.p.z).d).toBeGreaterThan(0.2);
    }
  });

  it('levanta, sacode a roupa, reclama, sai mancando e volta para a calçada', () => {
    const r = atropelar({ v: 6, rotina: true, segundos: 34, semente: 8 });
    expect(r.eventos.indexOf('reclamou')).toBeGreaterThan(r.eventos.indexOf('levantou'));
    expect(r.p.manca).toBe(0);
    expect(Math.abs(r.p.x + 5)).toBeLessThan(1.2);
  });

  it('atento quase sempre escapa; distraído no celular, bem menos', () => {
    const quantos = (distraida: boolean): number => {
      let n = 0;
      for (let i = 0; i < 60; i++) {
        const m = new Multidao(REDE, new Estorvos([]), i);
        const p = m.por(sortearAparencia(i), 0, 0, i, false);
        p.distraida = distraida;
        p.ficar(99);
        for (let t = 0; t < 6 && !p.caida; t += QUADRO) m.avancar(QUADRO, [{ forma: { tipo: 'caixa', x: 0.2, z: -26 + 9 * t, rumo: 0, hx: 0.85, hz: 2 }, vx: 0, vz: 9 }]);
        n += p.caida ? 1 : 0;
      }
      return n / 60;
    };
    const [atento, distraido] = [quantos(false), quantos(true)];
    expect(atento).toBeGreaterThan(0.03);
    expect(atento).toBeLessThan(0.35);
    expect(distraido).toBeGreaterThan(atento + 0.2);
    expect(distraido).toBeLessThan(0.95);
  });
});
