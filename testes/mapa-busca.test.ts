import { afterEach, describe, expect, it, vi } from 'vitest';
import { Busca, letrasErradas, palavras, separarNumero } from '../src/historia/busca';
import type { RuaInteira } from '../src/historia/enderecos';
import { Guia } from '../src/historia/guia';
import { sorteio } from '../src/mapa/sorteio';
import { cidadeDaHistoria } from './apoio-historia';

const cidade = cidadeDaHistoria();
const { ruas, enderecos } = cidade;
// aqui vale só a regra dos metros; os números do cadastro têm o teste deles
enderecos.usar(null);
const todas = [...enderecos.nomes].flatMap((n) => enderecos.comNome(n));
const dentro = (r: RuaInteira, m: number) => r.quadras.some((q) => m >= Math.min(q.n0, q.n1) && m <= Math.max(q.n0, q.n1));

const busca = new Busca(enderecos);
const LUGARES = [
  { id: 'casa', nome: 'Casa', rotulo: 'Casa' }, { id: 'restaurante', nome: 'Restaurante Panela Torta', rotulo: 'Trabalho' }, { id: 'posto', nome: 'Posto Último Gole', rotulo: 'Posto' },
  { id: 'mercado', nome: 'Mercado Sacola Funda', rotulo: 'Mercado' }, { id: 'farmacia', nome: 'Farmácia Já Vai Passar', rotulo: 'Farmácia' }, { id: 'conhecido:praca', nome: 'Praça central', rotulo: 'Praça' },
];
/** O que aparece na lista: o nome da rua ou o lugar do jogo. */
const achar = (texto: string) => busca.procurar(texto, LUGARES).map((a) => ('lugar' in a ? a.lugar.id : a.rua.nome));
const primeira = (texto: string) => {
  const [a] = busca.procurar(texto, LUGARES);
  return a && 'rua' in a ? { nome: a.rua.nome, numero: a.numero } : null;
};

afterEach(() => vi.unstubAllGlobals());

describe('o que se escreve', () => {
  it('perde acento, maiúscula e pontuação, e as datas ficam por extenso', () => {
    expect(palavras('Praça São João')).toEqual(['praca', 'sao', 'joao']);
    expect(palavras('BR-158')).toEqual(['br', '158']);
    expect(palavras('Rua 7 de Setembro')).toEqual(palavras('rua sete de setembro'));
  });

  it.each(['Tupi 1200', 'Tupi, 1200', 'tupi nº 1200', 'TUPI  N 1200', 'tupi número 1200'])('%s tem o número 1200', (t) => {
    expect(separarNumero(t)).toEqual({ escritas: ['tupi'], numero: 1200 });
  });

  it('o número só é da casa no fim, e nunca sozinho', () => {
    expect(separarNumero('7 de setembro').numero).toBeNull();
    expect(separarNumero('7 de setembro 55')).toEqual({ escritas: ['sete', 'de', 'setembro'], numero: 55 });
    expect(separarNumero('158').numero).toBeNull();
  });

  it('conta letra trocada, faltando, sobrando e invertida', () => {
    expect(['tupy', 'tpi', 'tuppi', 'tuip'].map((t) => letrasErradas(t, 'tupi').inteira)).toEqual([1, 1, 1, 1]);
    expect(letrasErradas('tocan', 'tocantins')).toEqual({ comeco: 0, inteira: 4 });
  });
});

describe('a busca', () => {
  it.each(['tupi', 'av tupi', 'Avenida Tupi', 'av. tupi', 'TUPI', 'tupy'])('%s acha a Avenida Tupi primeiro', (t) => {
    expect(achar(t)[0]).toBe('Avenida Tupi');
  });

  it('por pedaço, sem acento, com letra errada e com o nome por extenso', () => {
    expect(achar('tocan')).toContain('Rua Tocantins');
    expect(achar('arariboia')[0]).toBe('Rua Araribóia');
    expect(achar('guarnai')[0]).toBe('Rua Guarani');
    // as duas ruas existem: a de nome igual ao que se escreveu vem na frente, e a outra logo depois
    expect([...new Set(achar('dr beltrao'))]).toEqual(['Rua Doutor Beltrão', 'Rua Doutor Francisco Beltrão']);
    expect(achar('sete de setembro')[0]).toBe('Rua 7 de Setembro');
    expect(achar('7 setembro')[0]).toBe('Rua 7 de Setembro');
  });

  it('separa o número da casa do número que é do nome', () => {
    expect(primeira('tupi 1200')).toEqual({ nome: 'Avenida Tupi', numero: 1200 });
    expect(primeira('10 de maio, 45')).toEqual({ nome: 'Rua 10 de Maio', numero: 45 });
    expect(primeira('br 158')).toEqual({ nome: 'Via Lateral BR-158', numero: null });
  });

  it('acha os lugares do jogo pelo nome, pelo que são e por como todo mundo chama', () => {
    expect(['trabalho', 'panela torta', 'gasolina', 'supermercado', 'farmacia', 'praça', 'casa'].map((t) => achar(t)[0])).toEqual(['restaurante', 'restaurante', 'posto', 'mercado', 'farmacia', 'conhecido:praca', 'casa']);
  });

  it('no máximo seis, e nenhum quando não há nada parecido', () => {
    for (const t of ['maria', 'jo', 'avenida', 'pioneiro', 'a b']) expect(achar(t).length).toBeLessThanOrEqual(6);
    expect(achar('avenida').length).toBeGreaterThan(3);
    for (const t of ['', ' ', 'x', 'rua', 'wsmf', 'xqzwk 40']) expect(achar(t)).toEqual([]);
  });

  it('toda rua se acha pelo próprio nome', () => {
    const perdidas = [...enderecos.nomes].filter((n) => !achar(n).includes(n));
    expect(perdidas).toEqual([]);
  }, 60_000);

  it('ruas de mesmo nome aparecem separadas, com o que só uma delas cruza', () => {
    const repetidos = [...enderecos.nomes].filter((n) => enderecos.comNome(n).length > 1);
    const claras = repetidos.filter((n) => new Set(enderecos.comNome(n).map((r) => enderecos.referencia(r, null))).size === enderecos.comNome(n).length);
    console.log(`${todas.length} ruas, ${repetidos.length} nomes repetidos, ${claras.length} separados pela esquina`);
    expect(repetidos.length).toBeGreaterThan(0);
    expect(claras.length).toBeGreaterThanOrEqual(repetidos.length * 0.7);
    for (const n of repetidos) expect(achar(n).filter((a) => a === n).length).toBeGreaterThan(1);
  });

  it('cabe entre uma letra e outra, e não grava nem escreve nada em lugar nenhum', () => {
    const proibido = new Proxy({}, { get: () => { throw new Error('a busca mexeu no que é gravado'); } });
    vi.stubGlobal('localStorage', proibido);
    vi.stubGlobal('sessionStorage', proibido);
    vi.stubGlobal('fetch', () => { throw new Error('a busca saiu da página'); });
    const fala = vi.spyOn(console, 'log');
    const frase = 'avenida tocantins 1240';
    const tempos = Array.from({ length: frase.length }, (_, k) => {
      const t = performance.now();
      achar(frase.slice(0, k + 1));
      return performance.now() - t;
    }).sort((a, b) => a - b);
    expect(fala).not.toHaveBeenCalled();
    fala.mockRestore();
    console.log(`por letra: ${tempos[tempos.length >> 1]!.toFixed(1)} ms no meio, ${tempos.at(-1)!.toFixed(1)} no pior`);
    expect(tempos[tempos.length >> 1]).toBeLessThan(16);
  });
});

describe('o número da casa', () => {
  it('ida e volta: o ponto de um número tem aquele número', () => {
    let [certos, total, pior] = [0, 0, 0];
    for (const r of todas) {
      for (let n = 1; n <= r.ultimo; n += Math.max(7, Math.floor(r.ultimo / 12))) {
        // no meio de um terreno ou de uma rodovia que corta a rua não há casa
        if (!dentro(r, n)) continue;
        const e = enderecos.numero(enderecos.ponto(r, n))!;
        expect(e.rua).toBe(r);
        total++;
        certos += Number(e.numero === n);
        pior = Math.max(pior, Math.abs(e.numero - n));
      }
    }
    console.log(`${certos} de ${total} números voltam iguais; o que mais mudou, ${pior}`);
    expect(certos / total).toBeGreaterThan(0.97);
    expect(pior).toBeLessThan(13);
  });

  it('de um ponto qualquer ao endereço e de volta, chega na frente do mesmo lugar', () => {
    const r = sorteio(77);
    const comNome = ruas.pecas.flatMap((p, i) => (p.via.nome && p.tamanho > 20 && ruas.ligadas.has(i) ? [i] : []));
    const longes = Array.from({ length: 500 }, () => {
      const peca = comNome[Math.floor(r() * comNome.length)]!;
      const { via, tamanho } = ruas.pecas[peca]!;
      const onde = { peca, s: r() * tamanho, fora: (r() < 0.5 ? 1 : -1) * via.g };
      const e = enderecos.numero(onde)!;
      const [a, b] = [ruas.ponto(onde), ruas.ponto(enderecos.ponto(e.rua, e.numero))];
      return Math.hypot(a.x - b.x, a.z - b.z);
    }).sort((a, b) => a - b);
    const perto = longes.filter((d) => d < 4).length / longes.length;
    console.log(`${(perto * 100).toFixed(1)}% voltam a menos de 4 m; no meio, ${longes[250]!.toFixed(1)} m`);
    expect(perto).toBeGreaterThan(0.85);
  });

  it('começa na ponta mais perto do centro, com os pares à direita de quem se afasta', () => {
    const compridas = todas.filter((r) => r.tipo === 'rua' && r.ultimo > 160);
    const doCentro = (r: RuaInteira, n: number) => { const p = ruas.ponto(enderecos.ponto(r, n)); return Math.hypot(p.x - ruas.meio.x, p.z - ruas.meio.z); };
    const certas = compridas.filter((r) => doCentro(r, 1) <= doCentro(r, r.ultimo) + 15);
    let [direita, vistas] = [0, 0];
    for (const r of compridas) {
      if (!dentro(r, 40) || !dentro(r, 50)) continue;
      const em = (n: number) => ruas.ponto(enderecos.ponto(r, n));
      const [par, adiante, impar] = [em(40), em(50), em(41)] as const;
      const [dx, dz] = [adiante.x - par.x, adiante.z - par.z];
      vistas++;
      // a esquerda de quem anda por (dx, dz) é (dz, -dx)
      direita += Number((impar.x - par.x) * dz - (impar.z - par.z) * dx > 0);
    }
    console.log(`${compridas.length} ruas compridas: ${certas.length} começam do lado do centro, ${direita} de ${vistas} com os pares à direita`);
    expect(certas.length / compridas.length).toBeGreaterThan(0.95);
    expect(direita / vistas).toBeGreaterThan(0.95);
  });

  it('na avenida de duas pistas, os pares ficam numa e os ímpares na outra', () => {
    const tupi = enderecos.comNome('Avenida Tupi')[0]!;
    let separadas = 0;
    for (let n = 100; n < tupi.ultimo - 100; n += 50) if (enderecos.ponto(tupi, n).peca !== enderecos.ponto(tupi, n + 1).peca) separadas++;
    console.log(`Avenida Tupi vai até o ${tupi.ultimo}; em ${separadas} alturas os dois lados são pistas diferentes`);
    expect(separadas).toBeGreaterThan(5);
  });

  it('um número grande demais vale o fim da rua, do mesmo lado', () => {
    const r = enderecos.comNome('Rua Guarani')[0]!;
    const e = enderecos.numero(enderecos.ponto(r, 99_998))!;
    expect(e.numero % 2).toBe(0);
    expect(Math.abs(e.numero - r.ultimo)).toBeLessThan(13);
  });

  it('marcar um endereço leva até ele, e o destino mostra a rua e o número', () => {
    const g = new Guia(cidade, () => cidade.casa(), () => []);
    const r = enderecos.comNome('Avenida Tupi')[0]!;
    const onde = enderecos.ponto(r, 1200);
    g.marcarNaRua(onde);
    expect(g.marcado!.nome).toMatch(/^Avenida Tupi, 1(19|20)\d$/);
    g.passo(0, { ...cidade.marco('restaurante') }, false, Infinity);
    const [fim, la] = [g.rota.at(-1)!, ruas.ponto(onde)];
    expect(Math.hypot(fim.x - la.x, fim.z - la.z)).toBeLessThan(16);
  });
});
