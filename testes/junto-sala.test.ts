import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { rodas } from '../src/carros';
import { catalogo } from '../src/garagem/catalogo';
import { CORES } from '../src/garagem/visual';
import { chavesDe, codigoDe, enderecoDa, sortear } from '../src/junto/codigo';
import { type Fio, type RedeRuim, REDE_BOA, abrirLocal } from '../src/junto/local';
import { type EstadoDoCarro, TAMANHO, escrever, escreverEvento, ler, lerEvento, limpar } from '../src/junto/mensagens';
import { RastroDoCarro, Relogios } from '../src/junto/rastro';
import { type Membro, type OuvinteDaSala, Sala } from '../src/junto/sala';
import { CABEM, MAIOR } from '../src/junto/transporte';
import { PLACA_DO_JOGADOR, placaDe } from '../src/mapa/identidade';
import { PADRAO } from '../src/pessoas/eu';

const CARRO = { id: 'lumiar4', cor: '#a5121a', acabamento: 'solido', roda: null, placa: placaDe(7) } as const;
const ESTADO: EstadoDoCarro = { tipo: 'carro', t: 12.5, pos: [100, 760, -300], rot: [0, 0, 0, 1], vel: [0, 0, 8], giro: [0, 0.2, 0], volante: 0.3, rodas: [25, 25], subidas: [0, 0, 0, 0], luzes: 3, rpm: 2100 };

/** Um fio que se pode cortar. */
function fiacao() {
  const todos = new Set<Fio>();
  const cortados = new Set<Fio>();
  const novo = (): Fio => {
    const f: Fio = {
      onmessage: null,
      postMessage: (m) => {
        if (!cortados.has(f)) for (const o of todos) if (o !== f && !cortados.has(o)) o.onmessage?.({ data: structuredClone(m) });
      },
      close: () => void todos.delete(f),
    };
    todos.add(f);
    return f;
  };
  return { novo, cortados };
}

type Registro = { o: string; quem: string; valor?: unknown };

function entrar(nome: string, fio: Fio, criou: boolean, o: { minuto?: number; rede?: RedeRuim; atraso?: number; sessao?: string } = {}) {
  const ouvi: Registro[] = [];
  const conta = (que: string) => (m: Membro, valor?: unknown) => void ouvi.push({ o: que, quem: m.nome, valor });
  const ouvinte: OuvinteDaSala = {
    chegou: conta('chegou'), sumiu: conta('sumiu'), voltou: conta('voltou'), estado: conta('estado'), outros: (m, dados) => (conta('outros')(m, dados), true), trocouDeCarro: conta('carro'), buzina: conta('buzina'), fala: conta('fala'),
    deitou: () => undefined, amanheceu: () => void ouvi.push({ o: 'amanheceu', quem: nome }), falhou: () => undefined,
  };
  const sala = new Sala({ sessao: o.sessao ?? `sessao-${nome}`, nome, carro: CARRO }, criou, o.minuto ?? 600, ouvinte, () => performance.now() / 1000 + (o.atraso ?? 0));
  sala.ligar(abrirLocal(nome, fio, sala.naRede, o.rede));
  return { sala, fio, ouvi, teve: (que: string, quem?: string) => ouvi.filter((r) => r.o === que && (!quem || r.quem === quem)).length };
}
type Quem = ReturnType<typeof entrar>;

async function passar(segundos: number, ...quem: Quem[]): Promise<void> {
  for (let t = 0; t < segundos; t += 0.2) {
    for (const { sala } of quem) sala.passo();
    await vi.advanceTimersByTimeAsync(200);
  }
}

beforeEach(() => void vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] }));
afterEach(() => void vi.useRealTimers());

describe('o código da sala', () => {
  it('é longo, sorteado, volta do endereço, e o nome da sala não o entrega', async () => {
    const c = sortear();
    expect(c).toHaveLength(24);
    expect(sortear()).not.toBe(c);
    expect(codigoDe(enderecoDa(c, 'https://exemplo.test/jogo/?x=1#velho'))).toBe(c);
    for (const ruim of ['', '#sala=', '#sala=curto', `#sala=${c}a`, `#sala=${c.slice(1)}%3C`]) expect(codigoDe(ruim)).toBeNull();
    const { sala, senha } = await chavesDe(c);
    expect(sala).not.toContain(c);
    expect(senha.slice(0, 32)).not.toBe(sala);
  });
});

describe('o que chega de fora', () => {
  it('um estado volta como foi, no tamanho combinado', () => {
    const b = escrever(ESTADO).slice().buffer;
    expect(b.byteLength).toBe(TAMANHO.carro);
    const e = ler(b) as EstadoDoCarro;
    expect(e.pos).toEqual(ESTADO.pos);
    expect(e.vel[2]).toBeCloseTo(8, 2);
    expect(e.rpm).toBe(2100);
  });

  it('bytes sorteados, cortados ou com números impossíveis não viram estado', () => {
    const certo = escrever(ESTADO).slice();
    for (const n of [0, 1, 29, 30, 49, 51, 400]) expect(ler(new Uint8Array(n).fill(0xc1).buffer)).toBeNull();
    for (const [onde, valor] of [[5, NaN], [9, Infinity], [13, 1e9], [5, -40_000]] as const) {
      const d = certo.slice();
      new DataView(d.buffer).setFloat32(onde, valor);
      expect(ler(d.buffer)).toBeNull();
    }
    // um giro que não é giro nenhum
    const torto = certo.slice();
    torto.fill(0, 17, 25);
    expect(ler(torto.buffer)).toBeNull();
    // o que passa por acaso está dentro das faixas
    let s = 7;
    const dado = () => (s = (s * 48271) % 2147483647) & 255;
    for (let i = 0; i < 4000; i++) {
      const e = ler(Uint8Array.from({ length: i % 2 ? TAMANHO.carro : TAMANHO.pessoa }, (_, k) => (k ? dado() : i % 2 ? 0xc1 : 0xa1)).buffer);
      if (e) expect(Math.abs(e.pos[0]) <= 30_000 && Math.abs(e.pos[1]) <= 2000).toBe(true);
    }
    for (const x of [null, undefined, 3, 'oi', {}, [], new Uint8Array(50)]) expect(ler(x)).toBeNull();
  });

  it('evento estragado não passa, e texto de gente chega numa linha, no tamanho e só como texto', () => {
    const oi = { k: 'oi', v: 1, sessao: 'sessao-xx', nome: 'Zé', ordem: 1, carro: CARRO };
    expect(lerEvento(JSON.stringify(oi))).toMatchObject({ k: 'oi', nome: 'Zé' });
    const estragos = [
      '', '{', 'null', '3', '[]', '{"k":"nada"}', 'x'.repeat(5000), JSON.stringify({ ...oi, v: 9 }), JSON.stringify({ ...oi, ordem: -1 }), JSON.stringify({ ...oi, ordem: 1.5 }), JSON.stringify({ ...oi, sessao: '<b>' }),
      JSON.stringify({ ...oi, carro: { ...CARRO, cor: 'red;x' } }), JSON.stringify({ ...oi, carro: { ...CARRO, id: '../x' } }), JSON.stringify({ ...oi, carro: null }), JSON.stringify({ k: 'hora', hora: { v: 1, t: 0, minuto: 1e9 } }),
      JSON.stringify({ k: 'hora', hora: null }), JSON.stringify({ k: 'ping', t: 'agora' }), JSON.stringify({ k: 'fala', texto: '   ' }), JSON.stringify({ k: 'fala', texto: 7 }),
    ];
    for (const e of estragos) expect(lerEvento(e), e.slice(0, 60)).toBeNull();
    expect(lerEvento(7)).toBeNull();
    expect(limpar('  a\n\u0000b\u202e  c ', 90)).toBe('a b c');
    expect([...limpar('ã'.repeat(300), 90)]).toHaveLength(90);
  });

  it('quem inunda ou só manda lixo deixa de ser ouvido, e os outros não', async () => {
    const f = fiacao();
    const [a, b] = [entrar('a', f.novo(), true), entrar('b', f.novo(), false)];
    // entra como todo mundo e depois despeja
    const mau = f.novo();
    const manda = (tipo: string, dados: unknown) => mau.postMessage({ de: 'mau', para: null, tipo, dados });
    mau.onmessage = () => undefined;
    manda('oi', undefined);
    manda('evento', JSON.stringify({ k: 'oi', v: 1, sessao: 'sessao-mau', nome: 'mau', ordem: 7, carro: CARRO }));
    await passar(1, a, b);
    expect(a.sala.amigos.map((m) => m.nome).sort()).toEqual(['b', 'mau']);
    for (let i = 0; i < 3000; i++) manda('estado', new Uint8Array(50).fill(0xc1).buffer);
    for (let i = 0; i < 500; i++) manda('evento', JSON.stringify({ k: 'fala', texto: `oi ${i}` }));
    for (const x of [null, 7, {}, new ArrayBuffer(0), new ArrayBuffer(1e6)]) manda('estado', x);
    expect(a.teve('fala', 'mau')).toBeLessThanOrEqual(40);
    expect(a.teve('estado')).toBe(0);
    const antes = b.teve('fala');
    a.sala.falar('tudo certo');
    expect(b.teve('fala') - antes).toBe(1);
    // sem ser ouvido, ele some como quem caiu
    await passar(6, a, b);
    expect(a.teve('sumiu', 'mau')).toBe(1);
    expect(a.sala.lider).toBeNull();
  });
});

describe('o carro de cada um', () => {
  it('todo carro, cor, roda e placa que o jogo tem passa pela conferência', () => {
    const passa = (carro: object) => expect(lerEvento(JSON.stringify({ k: 'carro', carro })), JSON.stringify(carro)).toEqual({ k: 'carro', carro });
    for (const { ficha } of catalogo) passa({ ...CARRO, id: ficha.id });
    for (const { cor } of CORES) passa({ ...CARRO, cor });
    for (const { id } of rodas) passa({ ...CARRO, roda: id });
    for (const placa of [PLACA_DO_JOGADOR, placaDe(1), placaDe(999, 3)]) passa({ ...CARRO, placa });
  });
});

describe('a roupa de cada um', () => {
  const veste = { eu: { ...PADRAO, cabelo: 'cacheado', bone: '#b8413a' }, uniforme: false } as const;

  it('chega inteira ao amigo, na entrada e a cada troca; quem nunca escolheu vem com o uniforme', async () => {
    const f = fiacao();
    const [a, b] = [entrar('a', f.novo(), true), entrar('b', f.novo(), false)];
    a.sala.mudar({ veste });
    await passar(0.4, a, b);
    const visto = () => b.sala.amigos.find((m) => m.nome === 'a')!.veste;
    expect(visto()).toEqual(veste);
    a.sala.mudar({ carro: { ...CARRO, cor: '#0b0c0e' } });
    await passar(0.4, a, b);
    expect(visto()).toEqual(veste);
    a.sala.mudar({ veste: { ...veste, uniforme: true } });
    await passar(0.4, a, b);
    expect(visto()!.uniforme).toBe(true);
    expect(a.sala.amigos[0]!.veste).toBeNull();
    a.sala.mudar({ veste: null });
    await passar(0.4, a, b);
    expect(visto()).toBeNull();
    // quem entra depois também vê
    a.sala.mudar({ veste });
    const c = entrar('c', f.novo(), false);
    await passar(0.4, a, b, c);
    expect(c.sala.amigos.find((m) => m.nome === 'a')!.veste).toEqual(veste);
  });

  it('só passa o que existe: peça inventada, cor que não é cor ou campo faltando não entram, e o que sobra fica de fora', () => {
    const manda = (v: unknown) => lerEvento(JSON.stringify({ k: 'carro', carro: CARRO, veste: v }));
    const com = (c: object) => ({ ...veste, eu: { ...veste.eu, ...c } });
    expect(manda(veste)).toEqual({ k: 'carro', carro: CARRO, veste });
    expect(manda({ ...com({ altura: 90, malha: 'x' }), extra: 1 })).toEqual({ k: 'carro', carro: CARRO, veste });
    expect(manda(null)).toEqual({ k: 'carro', carro: CARRO });
    const { rosto: _, ...semRosto } = veste.eu;
    const estragos = [
      7, 'oi', [], {}, { eu: veste.eu }, { ...veste, uniforme: 1 }, { ...veste, eu: null }, { ...veste, eu: [] }, { ...veste, eu: semRosto }, com({ rosto: 1.5 }), com({ rosto: 99 }), com({ rosto: '1' }),
      com({ cabelo: 'constructor' }), com({ porte: '__proto__' }), com({ cima: 'x'.repeat(200) }), com({ corCima: 'red;x' }), com({ corCima: null }), com({ bone: '' }), com({ pele: '#00ff00' }),
    ];
    for (const v of estragos) expect(manda(v), JSON.stringify(v).slice(0, 80)).toBeNull();
    // a maior apresentação possível cabe numa mensagem
    const maior = escreverEvento({ k: 'oi', sessao: 'x'.repeat(32), nome: 'ã'.repeat(16), ordem: 60_000, carro: { ...CARRO, id: 'x'.repeat(40), roda: 'x'.repeat(40) }, veste });
    expect(maior.length).toBeLessThan(MAIOR.evento * 0.8);
    expect(lerEvento(maior)).toMatchObject({ k: 'oi', veste });
  });
});

describe('quem entra e quem sai', () => {
  it('cabem seis, cada um com o seu número', async () => {
    const f = fiacao();
    const todos: Quem[] = [];
    for (let i = 0; i < CABEM + 1; i++) {
      todos.push(entrar(`j${i}`, f.novo(), i === 0));
      await passar(0.4, ...todos);
    }
    await passar(2, ...todos);
    const ordens = todos.slice(0, CABEM).map((q) => q.sala.ordem);
    expect(new Set(ordens).size).toBe(CABEM);
    expect(todos[0]!.sala.amigos).toHaveLength(CABEM - 1);
  });

  it('a ligação cai: ele some em segundos, volta sozinho, e depois de muito tempo sai', async () => {
    const f = fiacao();
    const [a, b] = [entrar('a', f.novo(), true), entrar('b', f.novo(), false)];
    await passar(2, a, b);
    f.cortados.add(b.fio);
    await passar(5.5, a, b);
    expect(a.teve('sumiu', 'b')).toBe(1);
    f.cortados.clear();
    await passar(2.5, a, b);
    expect(a.teve('voltou', 'b')).toBe(1);
    f.cortados.add(b.fio);
    await passar(50, a, b);
    expect(a.sala.amigos).toHaveLength(0);
  });

  it('recarregou a página: o que era dele some na hora e o novo fica', async () => {
    const f = fiacao();
    const [a, b] = [entrar('a', f.novo(), true), entrar('b', f.novo(), false, { sessao: 'sessao-igual' })];
    await passar(1, a, b);
    f.cortados.add(b.fio);
    const outra = entrar('b2', f.novo(), false, { sessao: 'sessao-igual' });
    await passar(1, a, outra);
    expect(a.sala.amigos.map((m) => m.nome)).toEqual(['b2']);
  });
});

describe('a hora de todos', () => {
  it('com relógios diferentes e 150 ms de demora, a hora e os sinais andam juntos', async () => {
    const f = fiacao();
    const rede = { atraso: 0.075, treme: 0.02, perde: 0.05 };
    const [a, b] = [entrar('a', f.novo(), true, { rede, minuto: 700 }), entrar('b', f.novo(), false, { rede, minuto: 1100, atraso: 412.3 })];
    await passar(12, a, b);
    expect(b.sala.certa).toBe(true);
    expect(Math.abs(a.sala.relogio - b.sala.relogio)).toBeLessThan(0.03);
    expect(b.sala.minuto).toBeCloseTo(a.sala.minuto, 1);
    expect(a.sala.minuto).toBeCloseTo(701.2, 1);
  });

  it('quem criou sai: a hora passa para o seguinte sem pular', async () => {
    const f = fiacao();
    const [a, b, c] = [entrar('a', f.novo(), true, { minuto: 700 }), entrar('b', f.novo(), false, { atraso: 50 }), entrar('c', f.novo(), false, { atraso: 90 })];
    await passar(4, a, b, c);
    const [rb, rc] = [b.sala.relogio, c.sala.relogio];
    a.sala.sair();
    await passar(4, b, c);
    expect(b.sala.relogio - rb).toBeCloseTo(4, 1);
    expect(c.sala.relogio - rc).toBeCloseTo(4, 1);
    expect(Math.abs(b.sala.relogio - c.sala.relogio)).toBeLessThan(0.05);
    expect([b.sala.lider, c.sala.lider].filter((l) => l === null)).toHaveLength(1);
    expect(c.sala.minuto).toBeCloseTo(b.sala.minuto, 1);
  });

  it('a noite só passa com todos deitados, e só para quem deitou', async () => {
    const f = fiacao();
    const [a, b] = [entrar('a', f.novo(), true, { minuto: 1380 }), entrar('b', f.novo(), false)];
    await passar(3, a, b);
    b.sala.deitar(true);
    await passar(2, a, b);
    expect(b.teve('amanheceu') + a.teve('amanheceu')).toBe(0);
    a.sala.deitar(true);
    await passar(1, a, b);
    expect([a.teve('amanheceu'), b.teve('amanheceu')]).toEqual([1, 1]);
    expect(b.sala.minuto).toBeCloseTo(600.1, 0);
    expect(a.sala.deitado || b.sala.deitado).toBe(false);
    // sozinho, passa na hora
    b.sala.sair();
    await passar(1, a);
    a.sala.deitar(true);
    expect(a.teve('amanheceu')).toBe(2);
  });

  it('quem não manda na hora não consegue mudá-la', async () => {
    const f = fiacao();
    const [a, b] = [entrar('a', f.novo(), true, { minuto: 700 }), entrar('b', f.novo(), false)];
    await passar(2, a, b);
    f.novo().postMessage({ de: 'b', para: 'a', tipo: 'evento', dados: JSON.stringify({ k: 'hora', hora: { v: 1, t: 0, minuto: 100 }, acordou: true }) });
    expect(a.sala.minuto).toBeGreaterThan(690);
    expect(a.teve('amanheceu')).toBe(0);
  });
});

describe('o rastro do carro', () => {
  it('com o relógio parado na rede, ele não sai voando', () => {
    const r = new RastroDoCarro(new Relogios());
    r.chegou(ESTADO, 100);
    r.chegou({ ...ESTADO, t: 12.6, pos: [100, 760, -299.2] }, 100.1);
    const longe = r.em(130).pos;
    expect(Math.hypot(longe[0] - 100, longe[2] + 299.2)).toBeLessThan(6);
    // uma notícia velha que chegou depois não o puxa para trás
    expect(r.chegou({ ...ESTADO, t: 12.4, pos: [0, 0, 0] }, 130.1)).toBe(false);
  });

  it('a rede boa é a que não atrasa', () => expect(REDE_BOA).toEqual({ atraso: 0, treme: 0, perde: 0 }));
});
