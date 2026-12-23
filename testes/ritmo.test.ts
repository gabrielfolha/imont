import { describe, expect, it } from 'vitest';
import { catalogo } from '../src/garagem/catalogo';
import { TURNOS, type TurnoEscalado } from '../src/jogo/turno/escala';
import { gorjeta } from '../src/jogo/turno/gorjeta';
import { turnoSorteado } from '../src/jogo/turno/sorteado';
import { Turno } from '../src/jogo/turno/turno';
import type { Visita } from '../src/jogo/turno/visita';
import { vagaDe } from '../src/lugares/restaurante/vagas';

const GARAGEM = catalogo.map((c) => c.ficha);
/** Quanto leva um cliente da esquina à faixa, e o manobrista em cada carro, em segundos. */
const [CHEGAR, SERVICO] = [16, 45];

/** O turno só no papel: ninguém dirige, cada carro leva `SERVICO` segundos, e quem está pronto vai embora na hora. */
function noPapel(escala: TurnoEscalado) {
  const t = new Turno(escala, GARAGEM);
  const chave = new Map<Visita, number>();
  const pediu = new Map<Visita, number>();
  /** Quando cada um apareceu na rua. */
  const veio: [v: Visita, aos: number][] = [];
  t.aoMudar = (v) => void (v.fase === 'conta' && pediu.set(v, t.tempo));
  const livres = [...escala.vazias];
  let [ocupado, atual, parado, pior]: [number, Visita | null, number, number] = [0, null, 0, 0];
  while (!t.acabou) {
    if (t.tempo > 3600) throw new Error('não acabou em uma hora');
    t.passo({ toques: 0 }, 1);
    for (const v of t.porVir) t.chegou(v), veio.push([v, t.tempo]);
    for (const v of t.visitas) {
      if (v.fase === 'chegando' && v.ha >= CHEGAR) t.largouAChave(v), chave.set(v, t.tempo);
      if (v.fase === 'naPorta' && v.ha > 3 && atual !== v && v.guardado && !v.carro.pose) t.entregar(v, v.carro.recebido ?? 30);
      if (v.fase === 'acertando' && v.ha > 4) t.pagar(v), t.foiEmbora(v);
    }
    if (atual && --ocupado <= 0) {
      // o que ele guardou fica numa vaga; o que ele trouxe já está na porta, fora do pátio
      if (atual.fase === 'jantando') (atual.guardado = true), (atual.carro.pose = vagaDe(livres.pop()!).vaga);
      else atual.carro.pose = null;
      atual = null;
    }
    const vez: Visita | undefined = atual ? undefined : t.pedidos.find((p) => p.tipo === 'guardar' || p.visita.carro.pose)?.visita;
    if (vez) [atual, ocupado] = [vez, SERVICO];
    // quem chega já é alguma coisa para olhar, e receber
    const nada = !atual && !t.visitas.some((v) => v.fase === 'chegando' || v.fase === 'acertando' || v.fase === 'naPorta');
    parado = nada ? parado + 1 : 0;
    pior = Math.max(pior, parado);
  }
  return { t, chave, pediu, veio, pior };
}

const sorteados = Array.from({ length: 60 }, (_, i) => turnoSorteado(i + 6, 1000 + i));
const TODOS = [...TURNOS, ...sorteados].map((t) => [t.id, t] as const);

describe('o ritmo de uma noite', () => {
  it.each(TODOS)('%s: entre a chave no quadro e o pedido do carro há pelo menos quatro minutos', (_, escala) => {
    const { chave, pediu, t } = noPapel(escala);
    expect(chave.size).toBe(escala.jantares.filter((j) => j.chega !== null).length);
    for (const [v, veio] of chave) expect(pediu.get(v)! - veio, v.dono).toBeGreaterThanOrEqual(240);
    expect(t.fechamento.servicos.length).toBe(t.visitas.length);
  });

  it.each(TODOS)('%s: nunca mais de um minuto sem nada para fazer', (_, escala) => {
    const { pior, t } = noPapel(escala);
    if (TURNOS.includes(escala)) console.log(`${escala.nome}: ${Math.round(t.tempo / 60)} min, ${t.visitas.length} clientes, ${pior} s na maior folga`);
    expect(pior).toBeLessThanOrEqual(60);
  });

  it.each(TODOS)('%s: na calmaria adianta um cliente só, e o seguinte não vem colado nele', (_, escala) => {
    const { veio } = noPapel(escala);
    veio.slice(1).forEach(([v, aos], i) => {
      const [antes, quando] = veio[i]!;
      expect(aos - quando, `${v.dono} depois de ${antes.dono}`).toBeGreaterThanOrEqual(Math.min(25, v.jantar.chega! - antes.jantar.chega!) - 1);
    });
  });

  it('quem disse que é rapidinho sai antes de quem disse que vai longe', () => {
    let vistos = 0;
    for (const { jantares, id } of [...TURNOS, ...sorteados]) {
      const [rapidos, demorados] = (['rapido', 'demora'] as const).map((p) => jantares.filter((j) => j.pista === p).map((j) => j.janta));
      for (const r of rapidos!) for (const d of demorados!) expect(d - r, id).toBeGreaterThan(60), vistos++;
    }
    expect(vistos).toBeGreaterThan(40);
  });

  it('o cuidado que o cliente pediu aparece na gorjeta, para mais ou para menos', () => {
    const conta = { base: 14, paciencia: 1, toques: 0, corredor: false, longe: false, sumiu: 0, naRua: 0 };
    const [sem, bem, mal] = [gorjeta(conta), gorjeta({ ...conta, cuidado: 'macio', descuido: false }), gorjeta({ ...conta, cuidado: 'macio', descuido: true })];
    expect(bem.valor).toBeGreaterThan(sem.valor);
    expect(mal.valor).toBeLessThan(sem.valor);
  });

  it('quem disse que era rapidinho paga mais se não esperou, e um pouco menos se esperou', () => {
    const conta = { base: 14, paciencia: 1, toques: 0, corredor: false, longe: false, sumiu: 0, naRua: 0 };
    const [sem, foi, demorou] = [gorjeta(conta), gorjeta({ ...conta, comPressa: 20 }), gorjeta({ ...conta, comPressa: 80 })];
    expect(foi.valor).toBeGreaterThan(sem.valor);
    expect(demorou.valor).toBeLessThan(sem.valor);
  });
});
