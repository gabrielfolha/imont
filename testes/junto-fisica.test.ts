import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { hatch91, lumiar4 } from '../src/carros';
import { ChaoDosPneus } from '../src/fisica/chao-pneu';
import { CAMADA } from '../src/fisica/jolt';
import { AJUSTES_PADRAO } from '../src/jogo/ajustes';
import { Amigo } from '../src/junto/amigo';
import { CorposDosAmigos } from '../src/junto/corpo-do-amigo';
import { type Fio, type RedeRuim, abrirLocal } from '../src/junto/local';
import { meuCarro } from '../src/junto/meu-estado';
import { type OuvinteDaSala, Sala } from '../src/junto/sala';
import { Passeio } from '../src/real/passeio';
import { NADA, jolt, planoInclinado } from './apoio';

const QUADRO = 1 / 60;
const CARRO = { id: 'lumiar4', cor: '#a5121a', acabamento: 'solido', roda: null, placa: 'AAA000A' } as const;

/** Fios de mentira: o que um escreve todos os outros leem. */
function fiacao(): () => Fio {
  const todos = new Set<Fio>();
  return () => {
    const f: Fio = {
      onmessage: null,
      postMessage: (m) => {
        for (const o of todos) if (o !== f) o.onmessage?.({ data: structuredClone(m) });
      },
      close: () => void todos.delete(f),
    };
    todos.add(f);
    return f;
  };
}

async function jogador(nome: string, fio: Fio, criou: boolean, rede: RedeRuim, onde: [number, number, number]) {
  const p = new Passeio(await jolt(), nome === 'a' ? lumiar4 : hatch91, { ...AJUSTES_PADRAO }, 'automatico');
  const chao = planoInclinado(0, 300);
  p.mundo.chao = new ChaoDosPneus(chao);
  p.mundo.porMalha(new Float32Array(chao[0]!.posicoes), new Uint32Array(chao[0]!.indices), [0, 0, 0], CAMADA.chao, 0.6);
  p.colocar(...onde);
  // relógios que não começaram juntos, como em dois computadores
  const atraso = criou ? 0 : 37.4;
  const agora = () => performance.now() / 1000 + atraso;
  const amigos = new Map<string, Amigo>();
  const corpos = new CorposDosAmigos(p.mundo);
  corpos.carros = () => p.frota.carros.map((c) => ({ objeto: c.objeto, ficha: c.carro.ficha, foto: () => c.carro.foto(), cede: () => 0 }));
  const ouvinte: OuvinteDaSala = {
    chegou: (m) => {
      const a = new Amigo(m);
      amigos.set(m.id, a);
      corpos.donos.add(a);
    },
    sumiu: (m, volta) => {
      if (volta) return;
      corpos.tirar(amigos.get(m.id)!);
      amigos.delete(m.id);
    },
    voltou: () => undefined,
    estado: (m, e, t) => amigos.get(m.id)!.chegou(e, t),
    outros: () => undefined, trocouDeCarro: () => undefined, buzina: () => undefined, fala: () => undefined, deitou: () => undefined, amanheceu: () => undefined, falhou: () => undefined,
  };
  const sala = new Sala({ sessao: `sessao-${nome}`, nome, carro: { ...CARRO, id: p.ficha.id } }, criou, criou ? 700 : 900, ouvinte, agora);
  sala.ligar(abrirLocal(nome, fio, sala.naRede, rede));
  let mandou = 0;
  let quadros = 0;
  return {
    p, sala, amigos, corpos,
    get amigo() {
      return [...amigos.values()][0]!;
    },
    quadro(c: Partial<typeof NADA> = {}) {
      p.avancar(QUADRO, () => ({ ...NADA, ...c }));
      const { pos: [x, , z] } = p.foto();
      corpos.seguir(x, z, agora(), p.entrePassos / 240);
      sala.passo();
      if (++quadros && agora() - mandou > 1 / 15 - 0.004) {
        mandou = agora();
        sala.mandar(meuCarro(p, agora()));
      }
    },
    fim() {
      sala.sair();
      corpos.destruir();
      p.destruir();
    },
  };
}
type Jogador = Awaited<ReturnType<typeof jogador>>;

async function dois(rede: RedeRuim, a: [number, number, number], b: [number, number, number]) {
  const fio = fiacao();
  const [ja, jb] = [await jogador('a', fio(), true, rede, a), await jogador('b', fio(), false, rede, b)];
  const juntos = async (segundos: number, ca: Partial<typeof NADA> | (() => Partial<typeof NADA>) = {}, cb: typeof ca = {}, aCada: (t: number) => void = () => undefined) => {
    const valor = (c: typeof ca) => (typeof c === 'function' ? c() : c);
    for (let t = 0; t < segundos; t += QUADRO) {
      ja.quadro(valor(ca));
      jb.quadro(valor(cb));
      await vi.advanceTimersByTimeAsync(QUADRO * 1000);
      aCada(t);
    }
  };
  return { ja, jb, juntos, fim: () => [ja, jb].forEach((j) => j.fim()) };
}
const onde = (j: Jogador) => j.p.foto().pos;
/** Onde `j` vê o carro do outro. */
const visto = (j: Jogador) => j.amigo.corpo!.foto(1).pos;
const longe = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0]! - b[0]!, a[2]! - b[2]!);

beforeEach(() => void vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] }));
afterEach(() => void vi.useRealTimers());

const MUNDO: RedeRuim = { atraso: 0.075, treme: 0.02, perde: 0.05 };

describe('dois carros pela rede', () => {
  it('com 150 ms de ida e volta, o carro do outro anda liso e perto do lugar certo', async () => {
    const { ja, jb, juntos, fim } = await dois(MUNDO, [0, -40, 0], [6, -40, 0]);
    await juntos(1.5);
    expect(ja.amigos.size).toBe(1);
    expect(jb.sala.lider?.nome).toBe('a');
    const [erros, pulos]: [number[], number[]] = [[], []];
    let antes = visto(jb);
    await juntos(6, { frente: 0.6 }, {}, (t) => {
      const v = visto(jb);
      if (t > 1) {
        erros.push(longe(v, onde(ja)));
        const anda = Math.hypot(v[0] - antes[0], v[2] - antes[2]) / QUADRO;
        pulos.push(Math.abs(anda - ja.p.carro.velocidade));
      }
      antes = v;
    });
    expect(ja.p.carro.velocidade).toBeGreaterThan(6);
    expect(Math.max(...erros)).toBeLessThan(0.7);
    // quanto a velocidade vista difere da de verdade: é o que o olho lê como tranco
    expect(Math.max(...pulos)).toBeLessThan(2);
    fim();
  });

  it('batendo num carro parado com atraso, os dois lados concordam, e nada treme nem voa', async () => {
    const { ja, jb, juntos, fim } = await dois(MUNDO, [0, -30, 0], [0, 0, 0]);
    await juntos(1.5);
    let forte = 0;
    let alto = 0;
    const PRESO = { tras: 1, freioMao: 1 };
    await juntos(5, () => (ja.p.foto().pos[2] < -6 ? { frente: 0.8 } : PRESO), PRESO, () => {
      forte = Math.max(forte, jb.p.carro.velocidade);
      alto = Math.max(alto, onde(ja)[1], onde(jb)[1], visto(ja)[1], visto(jb)[1]);
    });
    expect(forte).toBeGreaterThan(0.8);
    expect(alto).toBeLessThan(0.5);
    await juntos(3, PRESO, PRESO);
    // parados, cada um vê o outro onde ele está
    expect(longe(visto(ja), onde(jb))).toBeLessThan(0.3);
    expect(longe(visto(jb), onde(ja))).toBeLessThan(0.3);
    // e ninguém ficou dentro de ninguém
    expect(Math.abs(onde(ja)[2] - onde(jb)[2])).toBeGreaterThan(3.2);
    let treme = 0;
    const [pa, pb] = [visto(ja), visto(jb)];
    await juntos(2, PRESO, PRESO, () => (treme = Math.max(treme, longe(visto(ja), pa), longe(visto(jb), pb))));
    expect(treme).toBeLessThan(0.03);
    fim();
  });

  it('de frente, os dois andando, ninguém é atirado longe', async () => {
    const { ja, jb, juntos, fim } = await dois(MUNDO, [0, -40, 0], [0.3, 40, Math.PI]);
    await juntos(1.5);
    let [bateu, rapido, alto] = [false, 0, 0];
    await juntos(8, () => ({ frente: bateu ? 0 : 0.7 }), () => ({ frente: bateu ? 0 : 0.7 }), () => {
      bateu ||= longe(onde(ja), onde(jb)) < 4.6;
      if (bateu) rapido = Math.max(rapido, ...[ja, jb].map((j) => Math.hypot(...j.p.carro.guardar().vel)));
      alto = Math.max(alto, onde(ja)[1], onde(jb)[1]);
    });
    expect(bateu).toBe(true);
    expect(rapido).toBeLessThan(16);
    expect(alto).toBeLessThan(0.8);
    expect(longe(onde(ja), onde(jb))).toBeGreaterThan(3);
    expect(longe(onde(ja), onde(jb))).toBeLessThan(25);
    await juntos(2);
    expect(longe(visto(ja), onde(jb))).toBeLessThan(0.4);
    fim();
  });

  it('empurrando devagar um carro solto, ele vai junto nos dois mundos', async () => {
    const { ja, jb, juntos, fim } = await dois(MUNDO, [0, -6, 0], [0, 0, 0]);
    jb.p.cambio.marcha = 'N';
    await juntos(1.5, {}, { });
    const z = onde(jb)[2];
    await juntos(6, () => ({ frente: ja.p.carro.velocidade < 1.6 ? 0.35 : 0 }));
    expect(onde(jb)[2] - z).toBeGreaterThan(1.5);
    expect(longe(visto(ja), onde(jb))).toBeLessThan(1.2);
    fim();
  });

  it('quem aparece em cima do meu carro não me empurra: passamos um pelo outro até separar', async () => {
    const { ja, juntos, fim } = await dois(MUNDO, [0, 0, 0], [0.4, 0.5, 0.2]);
    const antes = onde(ja);
    await juntos(3);
    expect(longe(onde(ja), antes)).toBeLessThan(0.05);
    expect(ja.amigo.corpo!.atravessa).toBe(true);
    // ele sai dali, e volta a ser de lata
    await juntos(5, {}, { frente: 0.6 });
    expect(longe(onde(ja), antes)).toBeLessThan(0.05);
    expect(ja.amigo.corpo?.atravessa ?? false).toBe(false);
    fim();
  });
});
