import { describe, expect, it } from 'vitest';
import { TIPOS } from '../src/marcos';
import { lugarDoPredio, tipoDoPredio } from '../src/marcos/bloco';
import { letreiroDe } from '../src/marcos/letras';
import { RAMOS } from '../src/marcos/nomes';
import { type Predio, lerBloco } from '../src/real/formato';

const { andaresDe, casar, repartir, tipoDoNome } = await import(new URL('../ferramentas/cidade/enderecos.mjs', import.meta.url).href);
const { letreiro } = await import(new URL('../ferramentas/cidade/letreiros.mjs', import.meta.url).href);

/** Todos os endereços, ruas e nomes daqui são inventados. */
const apto = (porta: number, muda = {}) => ({ especie: 1, apto: true, porta, andar: NaN, bloco: '', sala: false, tipo: '', nome: '', real: 0, ...muda });
const comercio = (tipo: string, nome = '', muda = {}) => ({ especie: 6, apto: false, porta: NaN, andar: NaN, bloco: '', sala: false, tipo, nome, real: nome ? 1 : 0, ...muda });
const torre = (andares: number, portas = 4) => Array.from({ length: andares * portas }, (_, i) => apto((Math.floor(i / portas) + 1) * 100 + (i % portas) + 1));

describe('quantos andares tem um prédio de apartamentos', () => {
  it('sai do número da porta, com o térreo do prédio de elevador', () => {
    expect(andaresDe(torre(12))).toBe(13);
    expect(andaresDe(torre(3))).toBe(3);
    expect(andaresDe(torre(3), true)).toBe(4);
  });
  it('um número solto e alto demais não vira torre', () => {
    expect(andaresDe([...torre(4), apto(2801)])).toBe(4);
  });
  it('sem número de andar, conta quatro portas por andar', () => {
    expect(andaresDe(Array.from({ length: 6 }, (_, i) => apto(i + 1)))).toBe(2);
    expect(andaresDe(Array.from({ length: 12 }, (_, i) => apto(i + 1)))).toBe(3);
  });
});

describe('o que vai escrito na fachada', () => {
  const de = (especie: number, cru: string) => { const tipo = tipoDoNome(especie, cru); return { tipo, ...letreiro(cru, tipo, especie === 8) }; };
  it('o nome da loja sai em grafia normal, com acento', () => {
    expect(de(6, 'PADARIA SAO JOAO')).toEqual({ tipo: 'padaria', situacao: 'nome', texto: 'Padaria São João' });
    expect(de(6, 'FARMACIA ZUMBALAIA').texto).toBe('Farmácia Zumbalaia');
  });
  it('nome de gente não sai: fica a especialidade ou o ramo', () => {
    for (const cru of ['DR FULANO BELTRANO DE TAL', 'ADVOCACIA MARIA SILVA', 'CONSULTORIO JOAO DA SILVA', 'DENTISTA ANA SOUZA', 'JOSE PEREIRA']) {
      const { situacao, texto } = de(6, cru);
      expect(situacao, cru).not.toBe('nome');
      expect(texto, cru).not.toMatch(/fulano|beltrano|maria|silva|jo[aã]o|ana|souza|jos[eé]|pereira/i);
    }
  });
  it('escola de criança fica só com o que ela é', () => {
    expect(de(4, 'CMEI NUVEM DE TESTE')).toMatchObject({ situacao: 'ramo', texto: 'CMEI' });
    expect(de(4, 'CRECHE MUNICIPAL NUVEM').texto).toBe('Creche');
    expect(de(4, 'ESCOLA INFANTIL NUVEM').texto).toBe('Escola Infantil');
    expect(de(4, 'ESCOLA MUNICIPAL NUVEM').texto).toBe('Escola Municipal');
    expect(de(4, 'COLEGIO NUVEM').texto).toBe('Colégio');
  });
  it('o que não se expõe vira prédio comum, a sala vazia se aluga e a lavoura não é loja', () => {
    for (const cru of ['CLINICA DE PSICOLOGIA VIVER', 'ABRIGO MUNICIPAL', 'DELEGACIA DE POLICIA', 'CONSELHO TUTELAR', 'PRESIDIO', 'SECRETARIA DE ASSISTENCIA SOCIAL', 'CAPS NUVEM', 'CENTRO DE CONVIVENCIA DO IDOSO', 'ESPACO TERAPEUTICO NUVEM']) expect(['comum', 'nada'], cru).toContain(de(6, cru).situacao);
    expect(de(6, 'SALA VAGA').situacao).toBe('vago');
    for (const cru of ['SOJA', 'AVIARIO', 'LEITE']) expect(de(6, cru).situacao).toBe('nada');
  });
});

describe('o endereço no lugar dele', () => {
  // uma rua reta de 200 m para o leste, com 8 m de pista e 2 m de calçada
  const rua = { nome: 'Rua das Provas', tipo: 'rua', g: 4, cE: 2, cD: 2, p: [[0, 0], [200, 0]], s: [0, 200] };
  const por = (l: object[], x: number, numero: number) => l.map((r) => ({ x, z: 5, medido: true, rua: 'PROVAS', numero, face: 'a', ...r }));
  const caixa = (x0: number, x1: number, fundo = 14) => ({ pts: [[x0, 7], [x0, 7 + fundo], [x1, 7 + fundo], [x1, 7]], frente: 3, via: 0 });
  const rodar = (registros: object[], predios: object[]) => {
    casar(registros, [rua], predios);
    return repartir(registros, [rua], predios) as { noContorno: Map<number, { janela: { tipo: string; andares: number; nome: string; terreo: [string, string, number][] } | null; partes: { tipo?: string; pts: number[][] }[] | null }>; semContorno: { tipo: string; andares: number; s: number; alto?: number }[] };
  };

  it('a torre fica no contorno dela, com a loja no térreo', () => {
    const { noContorno, semContorno } = rodar(por([...torre(10), comercio('farmacia', 'Farmácia Zumbalaia')], 50, 100), [caixa(40, 58, 18)]);
    expect(noContorno.get(0)!.janela).toMatchObject({ tipo: 'apartamentos', andares: 11, terreo: [['farmacia', 'Farmácia Zumbalaia', 1]] });
    expect(semContorno).toHaveLength(0);
  });
  it('sem contorno, a torre e a loja sobram para a beira da rua, no lugar do número', () => {
    const { semContorno } = rodar([...por(torre(8), 50, 100), ...por([comercio('padaria')], 90, 140)], []);
    expect(semContorno.map((j) => [j.tipo, j.alto ?? 0, Math.round(j.s)])).toEqual([['apartamentos', 1, 50], ['padaria', 0, 90]]);
  });
  it('a mancha que junta três lojas é cortada na ordem da calçada', () => {
    const { noContorno } = rodar([...por([comercio('bar')], 45, 100), ...por([comercio('otica')], 55, 110), ...por([comercio('roupa')], 65, 120)], [caixa(40, 70)]);
    expect(noContorno.get(0)!.partes!.map((q) => q.tipo)).toEqual(['bar', 'otica', 'roupa']);
  });
  it('onde só há moradia não nasce loja, e a posição dela não sai', () => {
    const { noContorno, semContorno } = rodar(por([apto(NaN, { apto: false })], 50, 100), [caixa(40, 52)]);
    expect(noContorno.get(0)).toMatchObject({ janela: null, partes: null });
    expect(rodar(por([apto(NaN, { apto: false })], 50, 100), []).semContorno).toHaveLength(0);
    expect(semContorno).toHaveLength(0);
  });
});

describe('do bloco para a rua', () => {
  const predio = (muda: Partial<Predio>): Predio => ({ contorno: [[0, 0], [12, 0], [12, -14], [0, -14]], frente: 0, yFrente: 0, uso: 'comercio', andares: 1, semente: 5, porRegra: false, ...muda });
  it('o ramo conhecido vale, e o que não cabe troca de feitio sem perder o nome', () => {
    expect(tipoDoPredio(predio({ comercio: 'otica', nome: 'Ótica Teste' }))).toBe('otica');
    const apertado = predio({ comercio: 'mercado', nome: 'Mercado Teste' });
    expect(tipoDoPredio(apertado)).toBe('mercearia');
    expect(lugarDoPredio(apertado, 'mercearia', () => 0).nome).toBe('Mercado Teste');
    expect(tipoDoPredio(predio({ comercio: 'galpao' }))).toBeNull();
    expect(tipoDoPredio(predio({ comercio: 'apartamentos', andares: 9 }))).toBe('apartamentos');
    expect(tipoDoPredio(predio({ uso: 'obra', andares: 3 }))).toBe('obra');
  });
  it('o bloco traz ramo, letreiro e lojas do térreo; sem letreiro vale a palavra do ramo', () => {
    const cru = { i: 90, j: 90, nomes: [], vias: [], cruzamentos: [], arvores: [], predios: [
      { p: [0, 0, 1200, 0, 1200, -1400, 0, -1400], f: 0, y: 0, u: 'loja', a: 1, s: 1, c: 'otica' },
      { p: [0, 0, 1200, 0, 1200, -1400, 0, -1400], f: 0, y: 0, u: 'predio', a: 7, s: 2, c: 'apartamentos', t: ['bar', 'loja:Casa: a Prova'] },
      { p: [0, 0, 1200, 0, 1200, -1400, 0, -1400], f: 0, y: 0, u: 'casa', a: 1, s: 3 },
    ] };
    const [otica, torre7, casa] = lerBloco(cru, 200).predios;
    expect(otica).toMatchObject({ comercio: 'otica', nome: RAMOS.otica, terreo: [] });
    expect(torre7!.terreo).toEqual([{ tipo: 'bar', nome: 'Bar' }, { tipo: 'loja', nome: 'Casa: a Prova' }]);
    expect(casa!.comercio).toBeUndefined();
  });
  it('no bloco do cadastro o terreno do miolo fica como está, sem loja inventada', () => {
    const lote = (x: number, s: number): object => ({ p: [x, 0, x + 1000, 0, x + 1000, -1400, x, -1400], f: 0, y: 0, u: 'terreno', a: 1, s, r: 1 });
    const cru = { i: 0, j: 0, nomes: [], vias: [], cruzamentos: [], arvores: [], predios: Array.from({ length: 12 }, (_, k) => lote(k * 1000, k * 977)) };
    expect(lerBloco({ ...cru, cad: 1 }, 200).predios.every((p) => p.uso === 'terreno')).toBe(true);
    expect(lerBloco(cru, 200).predios.some((p) => p.uso === 'loja')).toBe(true);
  });

  it('qualquer nome se escreve com as letras avulsas da folha', () => {
    for (const texto of ['Panificadora Coração & Pão', 'Xis 24 Horas', 'ÓTICA ÍRIS']) {
      const { pedacos, razao } = letreiroDe(texto);
      expect(pedacos).toHaveLength(texto.replace(/ /g, '').length);
      expect(pedacos.at(-1)!.x1).toBeLessThan(razao + 0.2);
      for (const { r, x0, x1 } of pedacos) {
        expect(x1).toBeGreaterThan(x0);
        for (const v of [r.u0, r.u1, r.v0, r.v1]) expect(v >= 0 && v <= 1).toBe(true);
      }
    }
    expect(letreiroDe('ABERTO').pedacos).toHaveLength(1);
    expect(TIPOS.every((t) => t in RAMOS)).toBe(true);
  });
});
