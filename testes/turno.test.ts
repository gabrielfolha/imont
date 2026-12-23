import { describe, expect, it } from 'vitest';
import { type FichaCarro, carros } from '../src/carros';
import { geometriaDirecao } from '../src/fisica/direcao';
import { rumoDe } from '../src/fisica/matematica';
import { AJUSTES_PADRAO } from '../src/jogo/ajustes';
import { Partida } from '../src/jogo/partida';
import { type TurnoEscalado, TURNOS } from '../src/jogo/turno/escala';
import { type CarroDoTurno, comoObjeto } from '../src/jogo/turno/frota';
import { chegada, pelaRampa } from '../src/jogo/turno/lugar';
import { type Fato, Turno } from '../src/jogo/turno/turno';
import { RAMPA } from '../src/lugares/restaurante/medidas';
import { VAGAS, centrado, vagaDe } from '../src/lugares/restaurante/vagas';
import type { Pose } from '../src/mapa/vaga';
import { type Trecho, comprimento, contarManobras, recuar } from '../src/planejador/plano';
import { type Parado, ir, quemMexer } from '../src/planejador/vagas';
import { DT, NADA, jolt } from './apoio';
import { Piloto, seguir } from './piloto';

/** O que o planejador sabe do turno agora: carros parados, menos o que vai andar. */
function viagem(t: Turno, c: CarroDoTurno, ate: Pose) {
  t.atual = c;
  const parados: Parado[] = t.carros.filter((o) => o.pose && o !== c).map((o) => ({ id: o.id, objeto: comoObjeto(o, t.mapa.altura) }));
  const rua = t.palco().soltos.filter((o) => o.pos[2] < -6);
  return { mapa: t.mapa, ficha: c.ficha, de: c.pose!, ate, por: pelaRampa(c.pose!, ate), parados, soltos: rua, limite: 120_000 };
}

/** Caminho até a primeira vaga vazia em que dá para entrar, de ré ou de frente. */
function guardar(t: Turno, c: CarroDoTurno, menos: readonly string[] = []): Trecho[] {
  const ocupadas = new Set(t.carros.filter((o) => o.pose).map((o) => t.onde(o)));
  for (const { id, vaga } of VAGAS) {
    if (ocupadas.has(id) || menos.includes(id)) continue;
    const v = centrado(vaga, c.ficha);
    const deFrente = centrado({ ...vaga, rumo: vaga.rumo + Math.PI }, c.ficha);
    for (const ate of [v, deFrente]) {
      const trechos = ir({ ...viagem(t, c, ate), limite: 40_000 });
      if (trechos) return trechos;
    }
  }
  throw new Error('não coube em vaga nenhuma');
}

/** Dirige o caminho com os comandos do jogador, puxa o freio de mão e devolve o que o turno achou. */
async function dirigir(t: Turno, c: CarroDoTurno, trechos: Trecho[]): Promise<{ fato: Fato; toques: number }> {
  t.entrar(c.id);
  const p = new Partida(await jolt(), c.ficha, { ...AJUSTES_PADRAO }, 'automatico', undefined, t.palco());
  p.juiz = t;
  const { entreEixos: l } = c.ficha;
  const eixo = recuar(c.pose!, l / 2);
  const piloto = new Piloto((x) => seguir(x, eixo, trechos, l, geometriaDirecao(c.ficha).estercoMaximo, (v) => v.z > RAMPA.z0 - 0.5 && v.x > RAMPA.x1 - 1.5 && v.x < RAMPA.x0 + 2), DT);
  let fato: Fato | null = null;
  t.aoAcontecer = (f) => piloto.pronto && (fato = f);
  const batidas: string[] = [];
  p.aoBater = (e) => batidas.push(`${e.nome} em ${p.foto().pos.map((v) => v.toFixed(1)).join()}`);
  for (let s = 0; s < 500 && !fato; s += DT) {
    p.avancar(DT, () => {
      const { pos, rot } = p.carro.foto();
      const rumo = rumoDe(rot);
      const v = { ...recuar({ x: pos[0], z: pos[2], rumo }, l / 2), velocidade: p.carro.velocidade };
      return piloto.pronto ? { ...NADA, freioMao: 1 } : { ...NADA, ...piloto.comando(v) };
    });
  }
  const { pos } = p.foto();
  console.log(`${t.escala.id}: ${c.dono}, ${contarManobras(trechos)} manobras, ${comprimento(trechos).toFixed(0)} m, ${p.tempo.toFixed(0)} s, toques ${batidas.join(' ') || 0}, ${JSON.stringify(fato)} em ${pos.map((v) => v.toFixed(1)).join()}`);
  if (!fato) throw new Error('o carro não chegou');
  t.largar(p);
  p.destruir();
  return { fato, toques: batidas.length };
}

/** Joga o turno inteiro do jeito que o planejador mandar. */
async function jogar(escala: TurnoEscalado, f: FichaCarro): Promise<Turno> {
  const t = new Turno(escala, [f]);
  for (;;) {
    const { cliente, pedido } = t;
    if (pedido.tipo === 'guardar') {
      const { fato, toques } = await dirigir(t, cliente, guardar(t, cliente));
      expect([fato.tipo, toques]).toEqual(['fechou', 0]);
    } else {
      const porta = chegada(f, []);
      const suspeitos = t.carros.filter((o) => o.pose && /^\d+$/.test(t.onde(o)) && vagaDe(t.onde(o)).prende.includes(t.onde(cliente))).map((o) => o.id);
      const plano = quemMexer(viagem(t, cliente, porta), suspeitos);
      expect(plano).not.toBeNull();
      for (const id of plano!.mexer) {
        const { fato, toques } = await dirigir(t, t.carro(id), guardar(t, t.carro(id)));
        expect([fato.tipo, toques]).toEqual(['largou', 0]);
      }
      const { fato, toques } = await dirigir(t, cliente, ir(viagem(t, cliente, porta))!);
      expect([fato.tipo, toques]).toEqual(['fechou', 0]);
    }
    if (t.acabou) return t;
    t.chamar();
  }
}

describe.each(carros.map((c) => [c.ficha.id, c.ficha] as const))('com %s, o planejador acha o caminho e o carro de verdade faz sem encostar', (_id, f) => {
  it.each(TURNOS.map((t) => [t.id, t] as const))('%s', async (_n, escala) => {
    const t = await jogar(escala, f);
    const { ganho, possivel, estrelas, toques } = t.fechamento;
    console.log(`${escala.id} com ${f.id}: R$ ${ganho} de ${possivel}, ${estrelas} estrelas, ${t.tempo.toFixed(0)} s`);
    expect(toques).toBe(0);
    expect(ganho).toBeGreaterThan(0);
  });
});
