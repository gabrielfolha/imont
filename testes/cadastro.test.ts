import { describe, expect, it } from 'vitest';
import { TIPOS } from '../src/marcos';
import { lugarDoPredio, tipoDoPredio } from '../src/marcos/bloco';
import { letreiroDe } from '../src/marcos/letras';
import { NEUTRAS, marcaDe, semDesenho } from '../src/marcos/marca';
import { RAMOS } from '../src/marcos/nomes';
import { type Predio, lerBloco } from '../src/real/formato';

const { andaresDe, casar, repartir, tipoDoNome } = await import(new URL('../ferramentas/cidade/enderecos.mjs', import.meta.url).href);
const { letreiro } = await import(new URL('../ferramentas/cidade/letreiros.mjs', import.meta.url).href);
const { donoDe, noCampus, siglaDe } = await import(new URL('../ferramentas/cidade/donos.mjs', import.meta.url).href);
const { area, caixaDe, casco, cortarEm, tirarCaixa } = await import(new URL('../ferramentas/cidade/recorte.mjs', import.meta.url).href);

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
  it('duas palavras de ramo juntas não trocam o ramo', () => {
    expect(tipoDoNome(6, 'ZUMBALAIA AUTO CAMBIO')).toBe('oficina');
    expect(tipoDoNome(6, 'QUADRA DE ESPORTES')).toBe('ginasio');
    expect(tipoDoNome(5, 'FARMACIAS ZUMBALAIA')).toBe('farmacia');
    expect(tipoDoNome(6, 'CASA DE CAMBIO')).toBe('banco');
  });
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
  it('sobrenome solto, iniciais e palavra de cadastro não viram letreiro: fica o ramo', () => {
    for (const cru of ['FIM ADVOGADOS', 'CRUZ ADVOGADOS']) expect(de(6, cru).texto, cru).toBe('Advocacia');
    expect(de(6, 'TATTOO E BELTRANESKI').texto).toBe('Tattoo');
    expect(['comum', 'nada']).toContain(de(6, 'DEPOSITO').situacao);
    for (const cru of ['LOJA', 'COMERCIO', 'SERVICOS', 'SALA COMERCIAL', 'ESCRITORIO']) expect(de(6, cru).texto, cru).toBe('');
  });
  it('motel mostra só a palavra, e a loja de adulto fica sem letreiro', () => {
    for (const cru of ['MOTEL ZUMBALAIA', 'LAVANDERIA DO MOTEL']) expect(de(6, cru).texto, cru).toBe('Motel');
    for (const cru of ['ZUMBALAIA SEX SHOP', 'ROUPAS INTIMAS SEX SHOP']) expect(de(6, cru), cru).toMatchObject({ situacao: 'comum', texto: '' });
  });
  it('de quem não se sabe o ramo a fachada fica sem letreiro: ninguém pinta "Loja" na parede', () => {
    for (const t of Object.values(RAMOS)) expect(t).not.toMatch(/^(loja|com[ée]rcio|servi[çc]os|escrit[óo]rio|residencial)$/i);
    expect([RAMOS.loja, RAMOS.escritorio, RAMOS.apartamentos]).toEqual(['', '', '']);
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
  it('o prédio que o mapa diz ser um mercado é um mercado só, e quem mais tem endereço ali procura lugar na rua', () => {
    const { noContorno, semContorno } = rodar([...por([comercio('mercado', 'Mercado Zumbalaia')], 50, 100), ...por([comercio('otica')], 75, 120)], [{ ...caixa(30, 90, 40), dono: { tipo: 'mercado', inteiro: 1 } }]);
    expect(noContorno.get(0)).toMatchObject({ partes: null, janela: { tipo: 'mercado', nome: 'Mercado Zumbalaia' } });
    expect(semContorno.map((j) => j.tipo)).toEqual(['otica']);
  });
  it('na mancha que junta a quadra, o hospital que o mapa mostra fica onde está o ponto, com a maior frente', () => {
    const quadra = caixa(0, 100, 50);
    const lojas = [10, 25, 40, 60, 75].flatMap((x, i) => por([comercio('otica')], x, 100 + i * 20));
    const { noContorno } = rodar([...lojas, ...por([{ ...comercio('hospital', 'Hospital Zumbalaia'), mapa: [85, 20] }], 30, 118)], [quadra]);
    const hospital = noContorno.get(0)!.partes!.find((q) => q.tipo === 'hospital')!;
    const xs = hospital.pts.map((q) => q[0]!);
    expect(Math.min(...xs)).toBeLessThan(85);
    expect(Math.max(...xs)).toBeGreaterThan(85);
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(20);
    // na quadra de duas ruas ele corta primeiro, mesmo que a outra tenha mais lojas
    const outra = { ...rua, nome: 'Rua de Trás', p: [[0, 64], [200, 64]] };
    const deTras = [10, 25, 40, 55, 70, 85].flatMap((x, i) => por([comercio('otica')], x, 100 + i * 20).map((r) => ({ ...r, z: 59, rua: 'TRAS', face: 'b' })));
    const registros = [...deTras, ...por([{ ...comercio('hospital', 'Hospital Zumbalaia'), mapa: [85, 20] }], 30, 118)];
    casar(registros, [rua, outra], [quadra]);
    const partes = repartir(registros, [rua, outra], [quadra]).noContorno.get(0)!.partes! as { tipo?: string; pts: number[][] }[];
    expect(area(partes.find((q) => q.tipo === 'hospital')!.pts)).toBeGreaterThan(800);
  });
  it('a loja de dentro do shopping não vai parar na calçada, e o bloco da escola sem endereço continua escola, sem letreiro', () => {
    const shopping = rodar([...por([comercio('otica')], 40, 100), ...por([comercio('roupa')], 80, 120)], [{ ...caixa(30, 90, 40), dono: { tipo: 'mercado', inteiro: 1, engole: 1 } }]);
    expect(shopping.semContorno).toHaveLength(0);
    const { noContorno } = rodar([], [{ ...caixa(30, 90, 40), dono: { tipo: 'escola', inteiro: 1, mudo: 1 } }]);
    expect(noContorno.get(0)!.janela).toMatchObject({ tipo: 'escola', nome: null });
  });
  it('onde só há moradia não nasce loja, e a posição dela não sai', () => {
    const { noContorno, semContorno } = rodar(por([apto(NaN, { apto: false })], 50, 100), [caixa(40, 52)]);
    expect(noContorno.get(0)).toMatchObject({ janela: null, partes: null });
    expect(rodar(por([apto(NaN, { apto: false })], 50, 100), []).semContorno).toHaveLength(0);
    expect(semContorno).toHaveLength(0);
  });
});

describe('o que o mapa diz do prédio', () => {
  it('o tipo sai da etiqueta, e o prédio grande de um dono só não se reparte', () => {
    expect(donoDe({ building: 'yes', shop: 'supermarket' }, 900)).toEqual({ tipo: 'mercado', inteiro: 1 });
    expect(donoDe({ building: 'yes', amenity: 'place_of_worship' }, 900)).toMatchObject({ tipo: 'igreja', inteiro: 1 });
    expect(donoDe({ building: 'yes', shop: 'furniture' }, 900)).toEqual({ tipo: 'moveis' });
    expect(donoDe({ building: 'yes', leisure: 'sports_hall' }, 900).tipo).toBe('ginasio');
    expect(donoDe({ building: 'yes', leisure: 'sports_hall' }, 90).tipo).toBe('comum');
    expect(donoDe({ building: 'yes' }, 900)).toBeNull();
  });
  it('o bloco da universidade leva a sigla dela, e só perto dela', () => {
    const campi = [{ x: 0, z: 0, sigla: siglaDe({ amenity: 'university', name: 'UTESTE - Universidade de Teste' }) }];
    expect(noCampus({ name: 'Bloco C' }, 90, 10, campi)).toMatchObject({ tipo: 'escola', nome: 'UTESTE Bloco C' });
    expect(noCampus({ name: 'Bloco C' }, 900, 10, campi)).toBeNull();
    expect(noCampus({ name: 'Residencial C' }, 90, 10, campi)).toBeNull();
  });
});

describe('recortar um contorno', () => {
  const quadra = [[0, 0], [40, 0], [40, 40], [0, 40]];
  // um U aberto para cima: a reta z = 20 corta os dois braços
  const u = [[0, 0], [30, 0], [30, 30], [20, 30], [20, 10], [10, 10], [10, 30], [0, 30]];
  it('pela reta, a reentrância dá dois pedaços inteiros e nada se perde', () => {
    const cima = cortarEm(u, 0, 20, 0, 1) as number[][][];
    expect(cima.map((p) => area(p))).toEqual([100, 100]);
    expect(area(cortarEm(u, 0, 20, 0, -1)[0])).toBeCloseTo(area(u) - 200, 6);
    expect(cortarEm(quadra, 50, 0, 1, 0)).toEqual([]);
  });
  it('dois pedaços encostados voltam a ser um prédio só, no sentido dos outros', () => {
    const [a, b] = [[[0, 0], [0, 14], [8, 14], [8, 0]], [[8, 0], [8, 14], [20, 14], [20, 0]]];
    const junto = casco([...a, ...b]) as number[][];
    expect(junto).toHaveLength(4);
    expect(area(junto)).toBeCloseTo(280, 6);
    expect(junto.reduce((s, p, i) => s + p[0]! * junto[(i + 1) % 4]![1]! - junto[(i + 1) % 4]![0]! * p[1]!, 0)).toBeLessThan(0);
  });
  it('tirar o prédio do meio deixa o resto da quadra', () => {
    const casa = [[10, 10], [20, 10], [20, 20], [10, 20]];
    const sobra = tirarCaixa(quadra, caixaDe(casa), 0) as number[][][];
    expect(sobra.reduce((s, p) => s + area(p), 0)).toBeCloseTo(1500, 6);
    expect(tirarCaixa(quadra, caixaDe(casa.map(([x, z]) => [x! + 90, z!])), 0)).toEqual([quadra]);
  });
});

describe('a cor do letreiro', () => {
  const verde = ['#1d7a4f', '#ffffff', '#e8ece9'] as const;
  const luz = (c: string) => [1, 3, 5].reduce((s, i) => s + parseInt(c.slice(i, i + 2), 16), 0) / 3;
  it('banco, posto, operadora e hospital com nome de verdade ficam em grafite com letra clara, sem desenho', () => {
    for (const tipo of ['banco', 'posto', 'loterica', 'celulares', 'hospital'] as const) for (const sorte of [0, 0.5, 0.99]) {
      const [fundo, letra] = marcaDe(tipo, 'Zumbalaia', verde, sorte);
      expect(luz(fundo)).toBeLessThan(80);
      expect(luz(letra)).toBeGreaterThan(200);
      expect(semDesenho(tipo, 'Zumbalaia')).toBe(true);
    }
  });
  it('ramo de rede com nome de verdade só tira de cor neutra; o inventado e a palavra do ramo ficam com a sorteada', () => {
    for (const tipo of ['farmacia', 'mercado', 'moveis', 'otica', 'escola'] as const) for (let k = 0; k < 10; k++) expect(NEUTRAS).toContain(marcaDe(tipo, 'Zumbalaia', verde, k / 10));
    expect(marcaDe('banco', undefined, verde, 0)).toBe(verde);
    expect(marcaDe('farmacia', RAMOS.farmacia, verde, 0)).toBe(verde);
    expect(semDesenho('banco', undefined)).toBe(false);
    // neutra é cinza ou areia: nenhuma com cor que se diga o nome
    for (const [fundo] of NEUTRAS) { const v = [1, 3, 5].map((i) => parseInt(fundo.slice(i, i + 2), 16)); expect(Math.max(...v) - Math.min(...v)).toBeLessThan(30); }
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
    // no bloco do cadastro o prédio é de verdade: sem ramo conhecido, nome inventado não entra
    const [, , casaReal] = lerBloco({ ...cru, cad: 1 }, 200).predios;
    expect(casaReal).toMatchObject({ nome: '' });
  });
  it('o terreno do miolo fica como está, sem loja inventada', () => {
    const lote = (x: number, s: number): object => ({ p: [x, 0, x + 1000, 0, x + 1000, -1400, x, -1400], f: 0, y: 0, u: 'terreno', a: 1, s, r: 1 });
    const cru = { i: 0, j: 0, nomes: [], vias: [], cruzamentos: [], arvores: [], predios: Array.from({ length: 12 }, (_, k) => lote(k * 1000, k * 977)) };
    expect(lerBloco({ ...cru, cad: 1 }, 200).predios.every((p) => p.uso === 'terreno')).toBe(true);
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
