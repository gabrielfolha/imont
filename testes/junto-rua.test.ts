import { describe, expect, it } from 'vitest';
import { RuaDeFora } from '../src/junto/de-fora';
import { Relogios } from '../src/junto/rastro';
import { type CarroContado, DONOS, NA_PESSOA, NO_CARRO, type PessoaContada, escreverCarros, escreverGente, escreverVagas, lerRemessa } from '../src/junto/remessa';
import { Remetente } from '../src/junto/remetente';
import { deQuemEAntes, quantoDele } from '../src/junto/rua-dividida';
import { MAIOR } from '../src/junto/transporte';
import { sorteio } from '../src/cenario/ruido';
import { FROTA_DA_RUA } from '../src/real/parados';
import { PASSO_RUA } from '../src/transito/transito';
import { cidadeViva } from './apoio-vida';

const CARRO: CarroContado = { id: 7, modelo: FROTA_DA_RUA[2]!.id, cor: '#a1b2c3', cara: 4, x: 1234.56, z: -987.65, rumo: 2.5, v: 9.3, a: -1.5, curva: 0.05, bits: NO_CARRO.freando | NO_CARRO.setaE, portas: 0, deitado: null };
const TOMBADO: CarroContado = { ...CARRO, id: 8, bits: NO_CARRO.solto, deitado: { y: 712.3, rot: [0, 0, 0.7071, 0.7071] } };
const ONIBUS: CarroContado = { ...CARRO, id: 9, modelo: 'onibus', bits: NO_CARRO.onibus, portas: 0.6 };
const PESSOA: PessoaContada = { id: 3, cara: 21, x: 1230, z: -980, rumo: -1.2, vx: 1.1, vz: -0.4, gesto: 'celular', bits: NA_PESSOA.sacolaE, marcado: null };
const SENTADA: PessoaContada = { ...PESSOA, id: 4, vx: 0, vz: 0, bits: NA_PESSOA.sentada, marcado: { piso: 712, assento: 0.45 } };
const CABECA = { t: 12.345, x: 1200, z: -1000, foram: [1, 65535] };
/** O pedaço escrito só vale até a próxima escrita. */
const copia = (b: Uint8Array): ArrayBuffer => b.slice().buffer as ArrayBuffer;

describe('as remessas da rua', () => {
  it('chegam como saíram', () => {
    const r = lerRemessa(copia(escreverCarros(CABECA, [CARRO, TOMBADO, ONIBUS])));
    if (r?.tipo !== 'carros') throw new Error('não leu');
    expect(r).toMatchObject({ t: 12.345, x: 1200, z: -1000, foram: [1, 65535] });
    expect(r.itens.map((c) => c.modelo)).toEqual([CARRO.modelo, CARRO.modelo, 'onibus']);
    const [c, t, o] = r.itens;
    expect(c).toMatchObject({ id: 7, cor: '#a1b2c3', cara: 4, bits: CARRO.bits, deitado: null });
    for (const [k, casas] of [['x', 2], ['z', 2], ['rumo', 3], ['v', 2], ['curva', 2]] as const) expect(c![k]).toBeCloseTo(CARRO[k], casas);
    expect(t!.deitado!.y).toBeCloseTo(712.3, 2);
    expect(Math.hypot(...t!.deitado!.rot)).toBeCloseTo(1, 5);
    expect(o!.portas).toBeCloseTo(0.6, 2);
    const g = lerRemessa(copia(escreverGente(CABECA, [PESSOA, SENTADA])));
    if (g?.tipo !== 'gente') throw new Error('não leu');
    expect(g.itens[0]).toMatchObject({ id: 3, cara: 21, gesto: 'celular', marcado: null });
    expect(g.itens[0]!.vx).toBeCloseTo(1.1, 1);
    expect(g.itens[1]!.marcado).toEqual({ piso: 712, assento: 0.45 });
    expect(lerRemessa(copia(escreverVagas([5, 4294967295])))).toEqual({ tipo: 'vagas', vagas: [5, 4294967295] });
  });

  it('não pedem mais corpos do que há: um dono de carro inventado é um dos de sempre', () => {
    const g = lerRemessa(copia(escreverGente(CABECA, [DONOS, DONOS + 9, 255].map((cara, id) => ({ ...PESSOA, id, cara })))));
    if (g?.tipo !== 'gente') throw new Error('não leu');
    expect(g.itens.map((p) => p.cara)).toEqual([DONOS, DONOS + 9, DONOS + 5]);
  });

  it('cabem num pacote, por mais cheia que esteja a rua', () => {
    const muitos = Array.from({ length: 200 }, (_, id) => ({ ...TOMBADO, id }));
    const b = escreverCarros({ ...CABECA, foram: Array.from({ length: 60 }, (_, i) => i) }, muitos);
    expect(b.length).toBeLessThanOrEqual(MAIOR.estado);
    const r = lerRemessa(copia(b));
    // os primeiros são os mais importantes
    expect(r?.tipo === 'carros' && r.itens.length > 20 && r.itens.every((c, i) => c.id === i)).toBe(true);
  });

  it('cortadas, esticadas ou fora da faixa, são como se não tivessem vindo', () => {
    for (const inteira of [copia(escreverCarros(CABECA, [CARRO, TOMBADO])), copia(escreverGente(CABECA, [PESSOA, SENTADA])), copia(escreverVagas([1, 2, 3]))]) {
      for (let n = 0; n < inteira.byteLength; n++) expect(lerRemessa(inteira.slice(0, n)), `${n} de ${inteira.byteLength}`).toBeNull();
      const maior = new Uint8Array(inteira.byteLength + 1);
      maior.set(new Uint8Array(inteira));
      expect(lerRemessa(maior.buffer)).toBeNull();
    }
    const mexer = (b: Uint8Array, em: number, com: (v: DataView, o: number) => void) => {
      const c = copia(b);
      com(new DataView(c), em);
      return lerRemessa(c);
    };
    const semIdos = { ...CABECA, foram: [] };
    // o modelo que não existe, a velocidade impossível, o lugar fora do mundo
    expect(mexer(escreverCarros(semIdos, [CARRO]), 11 + 2, (v, o) => v.setUint8(o, 200))).toBeNull();
    expect(mexer(escreverCarros(semIdos, [CARRO]), 11 + 12, (v, o) => v.setInt16(o, 32000))).toBeNull();
    expect(mexer(escreverCarros(semIdos, [CARRO]), 5, (v, o) => v.setInt16(o, 32000))).toBeNull();
    // uma altura e um giro que não são números
    expect(mexer(escreverCarros(semIdos, [TOMBADO]), 11 + 21, (v, o) => v.setFloat32(o, NaN))).toBeNull();
    expect(mexer(escreverCarros(semIdos, [TOMBADO]), 11 + 25, (v, o) => v.setInt16(o, 32767))).toBeNull();
    // quem anda mais depressa do que se corre, e um gesto inventado
    expect(mexer(escreverGente(semIdos, [PESSOA]), 11 + 8, (v, o) => v.setInt8(o, 127) ?? v.setInt8(o + 1, 127) ?? v.setInt8(o - 1, 127))).not.toMatchObject({ itens: [{ gesto: undefined }] });
    expect(mexer(escreverGente(semIdos, [PESSOA]), 11 + 10, (v, o) => v.setUint8(o, 180))).toBeNull();
  });

  it('bytes ao acaso nunca viram um número impossível', () => {
    const sorte = sorteio(5);
    let lidas = 0;
    for (let n = 0; n < 60_000; n++) {
      const itens = Math.floor(sorte() * 3);
      const [tipo, peso] = n % 2 ? [0xd1, 21] : [0xd2, 13];
      const b = new Uint8Array(11 + itens * peso).map(() => Math.floor(sorte() * 256));
      b.set([tipo], 0);
      b.set([itens, 0], 9);
      const r = lerRemessa(b.buffer);
      if (!r || r.tipo === 'vagas') continue;
      lidas++;
      for (const i of r.itens) for (const v of Object.values(i)) if (typeof v === 'number') expect(Number.isFinite(v)).toBe(true);
    }
    expect(lidas).toBeGreaterThan(100);
  });
});

/** Uma rua de verdade contada a um amigo por uma rede com atraso e perda. */
function contada({ atraso = 0.09, perde = 0.05, perto = 10 } = {}) {
  const [x, z] = [0, 0];
  const viva = cidadeViva({ x, z });
  const sorte = sorteio(9);
  const caminho: { em: number; dados: ArrayBuffer }[] = [];
  const conta = { bytes: 0, pacotes: 0, maior: 0 };
  const passantes = viva.multidao.pessoas.filter((p) => !viva.donos.includes(p));
  let agora = 0;
  const remetente = new Remetente({
    transito: viva.transito,
    *pessoas() {
      for (const [i, p] of passantes.entries()) yield { cara: i, p };
    },
    onde: (m) => ({ pos: [m.pose.x, 0, m.pose.z], rot: [0, 0, 0, 1] }), vazias: () => [],
  }, (dados) => {
    conta.bytes += dados.length;
    conta.pacotes++;
    conta.maior = Math.max(conta.maior, dados.length);
    if (sorte() > perde) caminho.push({ em: agora + atraso * (0.8 + sorte() * 0.4), dados: copia(dados) });
  });
  const la = new RuaDeFora(Object.assign(new Relogios(), { ida: atraso }));
  const ele = { id: 'b', x: x + perto, z };
  const andar = (segundos: number, cada: () => void = () => undefined, mandando = true) => {
    for (let t = 0; t < segundos; t += PASSO_RUA) {
      agora += PASSO_RUA;
      viva.passo();
      if (mandando) remetente.passo(agora, [ele]);
      for (let i = caminho.length - 1; i >= 0; i--) {
        if (caminho[i]!.em > agora) continue;
        const r = lerRemessa(caminho.splice(i, 1)[0]!.dados);
        expect(r).not.toBeNull();
        la.chegou(r!, agora);
      }
      la.passo(agora);
      cada();
    }
  };
  return { viva, la, conta, andar, ele, remetente, agora: () => agora, passantes };
}

describe('a rua que o amigo conta', () => {
  it('é a mesma dos dois lados, com atraso e perda, e pesa pouco', () => {
    const { viva: { transito }, la, conta, andar, agora, passantes, ele } = contada();
    andar(4);
    Object.assign(conta, { bytes: 0, pacotes: 0 });
    const erros: number[] = [];
    const saltos: number[] = [];
    const antes = new Map<unknown, { x: number; z: number }>();
    const [faltas, vistos] = [[] as number[], [] as number[]];
    andar(40, () => {
      const meios = [...la.carros.values()].filter((c) => !c.acabou).map((c) => {
        const { x, z, rumo } = c.em(agora());
        const a = antes.get(c);
        if (a) saltos.push(Math.hypot(x - a.x, z - a.z) / PASSO_RUA - Math.abs(c.v(agora())));
        antes.set(c, { x, z });
        return { x, z, rumo };
      });
      let falta = 0;
      let perto = 0;
      for (const m of transito.motoristas) {
        if (!transito.naRua(m) || Math.hypot(m.pose.x - ele.x, m.pose.z - ele.z) > 120) continue;
        perto++;
        const [, t] = m.eixos();
        const longe = Math.min(...meios.map((q) => Math.hypot(q.x - t.x, q.z - t.z)));
        if (longe > 6) falta++;
        else erros.push(longe);
      }
      faltas.push(falta);
      vistos.push(perto);
    });
    erros.sort((a, b) => a - b);
    saltos.sort((a, b) => a - b);
    const em = (l: number[], q: number) => l[Math.floor(l.length * q)]!;
    const media = (l: number[]) => l.reduce((a, b) => a + b, 0) / l.length;
    const kbps = conta.bytes / 40 / 1000;
    console.log(`carros perto ${media(vistos).toFixed(1)}, erro metade ${em(erros, 0.5).toFixed(2)} m, 95% ${em(erros, 0.95).toFixed(2)}, 99% ${em(erros, 0.99).toFixed(2)}; correção 99% ${em(saltos, 0.99).toFixed(2)} m/s; ${kbps.toFixed(2)} kB/s em ${(conta.pacotes / 40).toFixed(1)} pacotes/s, maior ${conta.maior} B; ${passantes.length} pessoas`);
    expect(media(vistos)).toBeGreaterThan(4);
    expect(em(erros, 0.5)).toBeLessThan(0.3);
    expect(em(erros, 0.95)).toBeLessThan(1.2);
    // um carro ou outro acabou de entrar na rua, e a notícia ainda vem vindo
    expect(media(faltas)).toBeLessThan(0.35);
    // a correção não vira arrancada
    expect(em(saltos, 0.99)).toBeLessThan(6);
    expect(kbps).toBeLessThan(6);
    // menos do que a sala aceita de cada um
    expect(conta.pacotes / 40).toBeLessThan(10);
  }, 30_000);

  it('acaba quando ele se cala, e na hora quando ele avisa que vai parar', () => {
    for (const avisa of [true, false]) {
      const { la, andar, remetente, agora } = contada({ perde: 0 });
      andar(3);
      const todos = [...la.carros.values(), ...la.gente.values()].filter((d) => !d.acabou);
      expect(todos.length).toBeGreaterThan(4);
      if (avisa) remetente.despedir(agora());
      andar(avisa ? 0.4 : 1, undefined, false);
      expect(todos.every((d) => d.acabou)).toBe(avisa);
      // parado, e não seguindo sozinho pela rua
      if (!avisa) {
        andar(0.8, undefined, false);
        const antes = [...la.carros.values()].map((c) => c.em(agora()));
        andar(0.5, undefined, false);
        expect([...la.carros.values()].every((c, i) => Math.hypot(c.em(agora()).x - antes[i]!.x, c.em(agora()).z - antes[i]!.z) < 0.05)).toBe(true);
      }
      andar(2.6, undefined, false);
      expect(todos.every((d) => d.acabou)).toBe(true);
      expect(la.simula(agora())).toBe(false);
    }
  }, 30_000);

  it('só vai o que está perto do amigo', () => {
    const { la, andar, conta } = contada({ perto: 330, perde: 0 });
    andar(4);
    expect(la.gente.size).toBe(0);
    expect(conta.bytes / 4).toBeLessThan(1500);
  });
});

describe('de quem é cada rua', () => {
  const FAIXA = { todos: 60, nenhum: 230 };
  it('perto, tudo é de quem chegou primeiro; longe, cada um tem a sua', () => {
    expect(quantoDele(10, FAIXA)).toBe(1);
    expect(quantoDele(300, FAIXA)).toBe(0);
    expect(deQuemEAntes([{ x: 0, z: 0 }], FAIXA)).toBe(0);
    expect(deQuemEAntes([{ x: 0, z: 0 }, { x: 20, z: 0 }, { x: 0, z: 20 }], FAIXA)).toBe(1);
    expect(deQuemEAntes([{ x: 0, z: 0 }, { x: 0, z: 400 }], FAIXA)).toBe(0);
  });
  it('em fila, quem está longe do primeiro não fica com a rua vazia por causa do segundo, que quase não põe nada nela', () => {
    const tres = deQuemEAntes([{ x: 0, z: 0 }, { x: 70, z: 0 }, { x: 240, z: 0 }], FAIXA);
    expect(tres).toBeLessThan(0.1);
  });
});
