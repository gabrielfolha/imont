import { describe, expect, it } from 'vitest';
import { cadernoNovo, lerCaderno, limparCaderno, relacao, salvarCaderno } from '../src/historia/caderno';
import { ELENCO } from '../src/historia/elenco';
import { Ensaio, TOCADAS } from '../src/historia/ensaio';
import { FALAS, falar } from '../src/historia/falas';
import { MISSOES } from '../src/historia/missoes';
import { COMUM } from '../src/historia/missoes/vida';
import { Motor } from '../src/historia/motor';
import { avaliarParada } from '../src/historia/parada';
import { estrelas } from '../src/historia/passageiro';
import { type Acontecimento, type Condicao, type Efeito, type Leitura, MUNDO_VAZIO, type Missao, type Temperamento } from '../src/historia/tipos';
import { cidadeDaHistoria, missaoDe } from './apoio-historia';
import { lerCidade } from './apoio-real';

const cidade = cidadeDaHistoria();
const { ruas } = cidade;

const leitura = (l: Partial<Leitura>): Leitura => ({
  dt: 0.1, x: 0, y: 0, z: 0, rumo: 0, velocidade: 0, acelerador: 0, marcha: 'D', freioMao: false, toques: 0, pancada: 0, pulo: 0, pe: null, carro: 'meu', carros: {}, pressao: [1, 1, 1, 1], ...l,
});

describe('malha de ruas', () => {
  it('de qualquer lugar ligado se chega a qualquer outro sem contramão', () => {
    const ligadas = [...ruas.ligadas];
    expect(ligadas.length).toBeGreaterThan(60);
    let maior = 0;
    for (let k = 0; k < 400; k++) {
      const [a, b] = [ligadas[(k * 37) % ligadas.length]!, ligadas[(k * 53 + 11) % ligadas.length]!];
      const r = ruas.rota({ peca: a, s: ruas.pecas[a]!.tamanho * 0.4, fora: 0 }, { peca: b, s: ruas.pecas[b]!.tamanho * 0.6, fora: 0 });
      expect(r).not.toBeNull();
      for (const p of r!.pecas) if (ruas.via(p.peca).maoUnica) expect(p.sentido).toBe(1);
      maior = Math.max(maior, r!.metros);
      const p = ruas.pontos(r!, 1);
      // a linha não pula de uma rua para a outra
      for (let i = 1; i < p.length; i++) expect(Math.hypot(p[i]!.x - p[i - 1]!.x, p[i]!.z - p[i - 1]!.z)).toBeLessThan(2.6);
    }
    console.log(`${ligadas.length} de ${ruas.pecas.length} pedaços de rua ligados; o caminho mais longo tem ${maior.toFixed(0)} m`);
  });

  it('todo lugar de encostar está junto à guia, na mão certa e fora de garagem e faixa', () => {
    const casa = cidade.casa();
    for (const l of [casa, ...cidade.marcos.map((m) => cidade.marco(m.tipo)), cidade.ladeira().pe, cidade.ladeira().alto]) {
      const p = avaliarParada(ruas, l.x, l.z, l.rumo, { largura: 1.75, comprimento: 4.2 });
      expect([...p]).toEqual(['guia']);
    }
  });

  it('a casa do personagem é um lote inventado, igual para todo mundo', () => {
    expect(cidade.casa()).toEqual(cidade.casa());
    const { porta } = cidade.casa();
    const lotes = [...lerCidade().blocos.values()].flatMap((b) => b.predios).filter((p) => p.porRegra).map((p) => cidade.frente(p));
    expect(lotes.some((l) => l && l.porta.x === porta.x && l.porta.z === porta.z)).toBe(true);
    expect(cidade.marcos.every((m) => Math.hypot(m.x - porta.x, m.z - porta.z) > 25)).toBe(true);
  });

  it('percebe os jeitos de parar errado', () => {
    const l = cidade.marco('banco');
    const na = (frente: number, fora: number, giro = 0) => {
      const [s, c] = [Math.sin(l.rumo), Math.cos(l.rumo)];
      const d = Math.hypot(l.porta.x - l.x, l.porta.z - l.z);
      const [fx, fz] = [(l.porta.x - l.x) / d, (l.porta.z - l.z) / d];
      return avaliarParada(ruas, l.x + s * frente + fx * fora, l.z + c * frente + fz * fora, l.rumo + giro, { largura: 1.75, comprimento: 4.2 });
    };
    expect(na(0, 0).has('guia')).toBe(true);
    expect(na(0, 1.1).has('calcada')).toBe(true);
    expect(na(0, -1.6).has('meio')).toBe(true);
    expect(na(0, 0, 0.6).has('torto')).toBe(true);
    expect(na(0, 0, Math.PI).has('contramao')).toBe(true);
  });
});

const TESTE: Missao = {
  id: 'teste', nome: 'Teste', de: 'nanda', convite: '', dificuldade: 1, lugares: { banco: { marco: 'banco' } }, coisas: { bolo: 'bolo' }, pessoas: { nanda: {} }, comeca: 'a',
  cenas: {
    a: {
      assunto: 'A', entra: [{ destino: 'banco' }, { pergunta: 'Vai?', de: 'nanda', prazo: 10, senao: 'nao', opcoes: [{ id: 'sim', texto: 'Vou', faz: [{ relacao: 'nanda', soma: 7 }, { poe: 'bolo' }] }, { id: 'nao', texto: 'Não', faz: [{ relacao: 'nanda', soma: -7 }] }] }],
      acontece: [
        { quando: { e: [{ marca: 'escolheu:sim' }, { passou: 3 }] }, faz: [{ cena: 'b' }] },
        { quando: { marca: 'escolheu:nao' }, faz: [{ fim: 'ruim' }] },
      ],
    },
    b: { assunto: 'B', acontece: [{ quando: { passou: 5 }, faz: [{ dinheiro: 30, por: 'Teste' }, { fim: 'bom' }] }] },
  },
  finais: { bom: { titulo: 'Bom', texto: '{total:bolo}', nota: 3, relacao: { nanda: 5 }, lembra: 'foi-bom' }, ruim: { titulo: 'Ruim', texto: '', nota: 0 } },
};
const comTeste = (id: string) => (id === 'teste' ? TESTE : missaoDe(id));

describe('motor de missões', () => {
  const novo = (caderno = cadernoNovo()) => new Motor(caderno, cidade, MUNDO_VAZIO, comTeste);
  const andar = (m: Motor, segundos: number, l: Partial<Leitura> = {}) => {
    for (let t = 0; t < segundos; t += 0.1) m.passo(leitura({ x: m.caderno.casa!.x, z: m.caderno.casa!.z, ...l }));
  };

  it('a escolha muda o caminho, o dinheiro e a relação, e o final fica anotado', () => {
    const m = novo();
    m.comecar('teste');
    andar(m, 1);
    m.responder('sim');
    andar(m, 10);
    expect(m.caderno.feitas.teste).toMatchObject({ final: 'bom', nota: 3, vezes: 1 });
    expect(relacao(m.caderno, 'nanda')).toBe(62);
    expect(m.caderno.dinheiro).toBe(90);
    expect(m.caderno.marcas['foi-bom']).toBe(1);
    expect(m.emMissao).toBe(false);
  });

  it('quem não responde no prazo fica com a resposta que o tempo escolhe', () => {
    const m = novo();
    m.comecar('teste');
    andar(m, 11);
    expect(m.caderno.feitas.teste!.final).toBe('ruim');
    expect(relacao(m.caderno, 'nanda')).toBe(43);
  });

  it('larga no meio, faz outra, retoma de onde parou e sobrevive a fechar o navegador', () => {
    const m = novo();
    m.comecar('teste');
    andar(m, 1);
    m.responder('sim');
    andar(m, 5);
    expect(m.ativa!.cena).toBe('b');
    m.comecar('ovos-na-sacola');
    expect(m.caderno.paradas.map((p) => p.missao)).toEqual(['teste']);
    const guarda = new Map<string, string>();
    const local = { getItem: (k: string) => guarda.get(k) ?? null, setItem: (k: string, v: string) => void guarda.set(k, v) };
    salvarCaderno(m.caderno, local);
    const depois = novo(lerCaderno(local));
    expect(depois.ativa!.missao).toBe('ovos-na-sacola');
    depois.retomar('teste');
    expect(depois.ativa!.cena).toBe('b');
    expect(depois.ativa!.coisas.bolo!.abordo).toBe(true);
    andar(depois, 6);
    expect(depois.caderno.feitas.teste!.final).toBe('bom');
    // a outra continua guardada, à espera
    expect(depois.caderno.paradas.map((p) => p.missao)).toEqual(['ovos-na-sacola']);
  });

  it('progresso estragado ou de outra versão não quebra o jogo', () => {
    for (const lixo of [null, 3, 'oi', [], { v: 9 }, { v: 1, dinheiro: 'muito', ativa: { missao: 4 }, paradas: [null, {}], pressao: 'x', casa: { x: 'a' }, recados: [1, null] }]) {
      const c = limparCaderno(lixo);
      expect(Number.isFinite(c.dinheiro)).toBe(true);
      expect(() => andar(novo(c), 1)).not.toThrow();
    }
    const sumiu = cadernoNovo();
    const m = novo(sumiu);
    m.comecar('teste');
    const semEla = new Motor(limparCaderno(JSON.parse(JSON.stringify(m.caderno))), cidade, MUNDO_VAZIO, () => null);
    expect(semEla.emMissao).toBe(false);
  });

  it('carro parado de qualquer jeito irrita o vizinho, e carro bem parado não', () => {
    const l = cidade.marco('banco');
    const ouvir = (x: number, z: number) => {
      const ditas: string[] = [];
      const m = novo();
      m.ouvintes = { ...m.ouvintes, falou: (quem) => void ditas.push(quem) };
      andar(m, 40, { x, z, rumo: l.rumo });
      return ditas;
    };
    expect(ouvir(l.x, l.z)).toEqual([]);
    expect(ouvir(l.x + (l.porta.x - l.x) * 0.5, l.z + (l.porta.z - l.z) * 0.5)).toContain('vizinho');
  });

  it('carona vem a pé até onde o carro parou e desce perto do lugar', () => {
    const e = new Ensaio(cidade, missaoDe);
    e.motor.comecar('ovos-na-sacola');
    const mercado = e.motor.destinos[0]!;
    // para uns 20 m adiante de onde ela está
    e.ir({ ...mercado, x: mercado.x + Math.sin(mercado.rumo) * 20, z: mercado.z + Math.cos(mercado.rumo) * 20 });
    expect(e.motor.ativa!.pessoas.nanda!.onde).not.toBe('abordo');
    expect(e.esperar(() => e.motor.ativa!.pessoas.nanda!.onde === 'abordo', 25)).toBe(true);
    expect(e.motor.ativa!.pessoas.nanda!.andou).toBeGreaterThan(8);
    expect(e.motor.ativa!.coisas.ovos!.abordo).toBe(true);
    expect(e.peso).toBeGreaterThan(60);
  });

  it('sem combustível o carro para, o Bira socorre e o jogo segue', () => {
    const e = new Ensaio(cidade, missaoDe);
    e.motor.caderno.tanque = 0.15;
    const l = cidade.marco('salao');
    e.ir(l);
    expect(e.motor.caderno.tanque).toBeGreaterThan(5);
    expect(e.motor.caderno.extrato.some((x) => x.por.includes('Bira'))).toBe(true);
    expect(e.ligado).toBe(true);
  });
});

/** Todas as listas de efeitos e condições de uma missão, em qualquer profundidade. */
function varrer(m: Missao): { efeitos: Efeito[]; condicoes: Condicao[] } {
  const efeitos: Efeito[] = [];
  const condicoes: Condicao[] = [];
  const cond = (c: Condicao): void => {
    condicoes.push(c);
    if ('e' in c) c.e.forEach(cond);
    else if ('ou' in c) c.ou.forEach(cond);
    else if ('nao' in c) cond(c.nao);
  };
  const faz = (l: readonly Efeito[]): void => l.forEach((e) => {
    efeitos.push(e);
    if ('pergunta' in e) e.opcoes.forEach((o) => faz(o.faz ?? []));
    if ('julga' in e) e.julga.forEach((j) => (j.quando && cond(j.quando), faz(j.faz)));
  });
  const ac = (l: readonly Acontecimento[]) => l.forEach((a) => (cond(a.quando), faz(a.faz)));
  for (const c of Object.values(m.cenas)) {
    faz(c.entra ?? []);
    ac(c.acontece);
  }
  ac(m.sempre ?? []);
  return { efeitos, condicoes };
}

/** Confere que tudo que uma missão cita existe. Devolve o que não existe. */
export function conferir(m: Missao): string[] {
  const erros: string[] = [];
  const { efeitos, condicoes } = varrer(m);
  const lugares = new Set([...Object.keys(m.lugares), ...Object.keys(COMUM.lugares)]);
  const quem = (id: string) => id in ELENCO || !!m.pessoas?.[id]?.nome || erros.push(`pessoa ${id}`);
  const lugar = (id: string) => lugares.has(id) || erros.push(`lugar ${id}`);
  const coisa = (id: string) => id in (m.coisas ?? {}) || erros.push(`coisa ${id}`);
  const carro = (id: string) => id === 'meu' || id in (m.carros ?? {}) || erros.push(`carro ${id}`);
  const texto = (t: string) => {
    if (t.startsWith('@') && !falar.tem(t.slice(1))) erros.push(`fala ${t}`);
    for (const [, tipo, id] of t.matchAll(/\{(\w+)(?::([\w-]+))?\}/g)) {
      if (tipo === 'rua' || tipo === 'lugar') id && lugar(id);
      else if (tipo === 'nome') quem(id!);
      else if (['conta', 'perdeu', 'total'].includes(tipo!)) coisa(id!);
      else if (!['tarifa', 'estrelas', 'batidas', 'minutos', 'saldo'].includes(tipo!)) erros.push(`marcador {${tipo}}`);
    }
  };
  quem(m.de);
  texto(m.convite);
  if (!m.cenas[m.comeca]) erros.push(`cena ${m.comeca}`);
  for (const c of Object.values(m.cenas)) texto(c.assunto);
  for (const f of Object.values(m.finais)) {
    texto(f.texto);
    Object.keys(f.relacao ?? {}).forEach((q) => q in ELENCO || erros.push(`relação com ${q}`));
  }
  for (const e of efeitos) {
    if ('diz' in e) (quem(e.diz), texto(e.fala));
    if ('recado' in e) (quem(e.de), texto(e.recado));
    if ('pergunta' in e) (quem(e.de), texto(e.pergunta), e.senao && !e.opcoes.some((o) => o.id === e.senao) && erros.push(`opção ${e.senao}`));
    if ('cena' in e && !m.cenas[e.cena]) erros.push(`cena ${e.cena}`);
    if ('destino' in e) (typeof e.destino === 'string' ? [e.destino] : e.destino).forEach(lugar);
    if ('espera' in e) (quem(e.espera), lugar(e.em), e.com?.forEach(coisa));
    if ('desce' in e) (quem(e.desce), lugar(e.em));
    if ('poe' in e) coisa(e.poe);
    if ('tira' in e) coisa(e.tira);
    if ('gasta' in e) coisa(e.gasta);
    if ('poeCarro' in e) (carro(e.poeCarro), lugar(e.em));
    if ('tiraCarro' in e) carro(e.tiraCarro);
    if ('relacao' in e && !(e.relacao in ELENCO)) erros.push(`relação com ${e.relacao}`);
    if ('fim' in e && !m.finais[e.fim]) erros.push(`final ${e.fim}`);
  }
  const fins = new Set(efeitos.flatMap((e) => ('fim' in e ? [e.fim] : [])));
  for (const f of Object.keys(m.finais)) if (!fins.has(f)) erros.push(`final ${f} nunca acontece`);
  const feitas = new Set(efeitos.flatMap((e) => ('marca' in e ? [e.marca] : 'pergunta' in e ? e.opcoes.map((o) => `escolheu:${o.id}`) : 'espera' in e ? [`entrou:${e.espera}`] : 'desce' in e ? [`desceu:${e.desce}`, `longe:${e.desce}`] : 'paga' in e ? ['estrelas'] : [])));
  for (const a of COMUM.sempre) for (const e of a.faz) if ('marca' in e) feitas.add(e.marca);
  for (const c of ['abasteceu', 'calibrou', 'escolheu:cheio', 'escolheu:vinte', 'escolheu:certo', 'escolheu:duro']) feitas.add(c);
  for (const c of condicoes) {
    if ('carro' in c) (carro(c.carro), lugar('perto' in c ? c.perto : c.longe));
    else if ('perto' in c) lugar(c.perto);
    else if ('longe' in c) lugar(c.longe);
    if ('aPePerto' in c) lugar(c.aPePerto);
    if ('coisa' in c) coisa(c.coisa);
    if ('volante' in c) carro(c.volante);
    if ('humor' in c) quem(c.humor);
    if ('marca' in c && !c.marca.startsWith('global:') && !feitas.has(c.marca)) erros.push(`marca ${c.marca} que ninguém faz`);
  }
  return erros;
}

describe('os dados das missões', () => {
  it('são quinze, cada uma com começo, vários finais e nada que não exista', () => {
    expect(MISSOES).toHaveLength(15);
    expect(new Set(MISSOES.map((m) => m.id)).size).toBe(15);
    for (const m of MISSOES) {
      expect(conferir(m), m.id).toEqual([]);
      expect(Object.keys(m.finais).length, m.id).toBeGreaterThanOrEqual(3);
      expect(Object.values(m.finais).some((f) => f.nota === 3), m.id).toBe(true);
      expect(Object.values(m.finais).some((f) => f.nota === 0), m.id).toBe(true);
      for (const f of m.pede?.feitas ?? []) expect(missaoDe(f), `${m.id} pede ${f}`).not.toBeNull();
    }
  });

  it('todas se abrem jogando: nenhuma fica trancada para sempre', () => {
    const m = new Motor(cadernoNovo(), cidade, MUNDO_VAZIO, missaoDe);
    const feitas: string[] = [];
    for (let l = m.disponiveis(MISSOES); l.length; l = m.disponiveis(MISSOES)) for (const x of l) {
      m.caderno.feitas[x.id] = { final: '', nota: 0, vezes: 1 };
      feitas.push(x.id);
    }
    expect(feitas).toHaveLength(15);
  });

  it('cada condição de passageiro tem fala', () => {
    const jeitos: Temperamento[] = ['apressado', 'medroso', 'falante', 'sonolento', 'desconfiado', 'enjoado', 'entendido', 'calado', 'gente-boa'];
    for (const t of jeitos) expect(falar.tem(`corrida.${t}.oi`), t).toBe(true);
    for (const r of ['susto', 'batida', 'rapido', 'devagar', 'desvio', 'enjoo', 'acordou', 'conversa', 'celular']) expect(falar.tem(`corrida.${r}`), r).toBe(true);
    for (const k of ['embarque.fugiu', 'embarque.andar', 'embarque.longe', 'embarque.torto', 'desembarque.longe', 'desembarque.meio']) expect(falar.tem(k), k).toBe(true);
  });

  it('as falas são curtas, não se repetem e não emendam a mesma', () => {
    const todas = Object.values(FALAS).flat();
    console.log(`${Object.keys(FALAS).length} situações, ${todas.length} falas`);
    expect(todas.length).toBeGreaterThan(200);
    expect(new Set(todas).size).toBe(todas.length);
    for (const f of todas) expect(f.length, f).toBeLessThan(110);
    const usadas: Record<string, number[]> = {};
    let antes = '';
    for (let i = 0; i < 40; i++) {
      const f = falar('corrida.susto', usadas);
      expect(f).not.toBe(antes);
      antes = f;
    }
  });

  it('a nota da corrida cai com o humor', () => {
    expect([1, 0.7, 0.45, 0.2, 0].map(estrelas)).toEqual([5, 4, 3, 2, 1]);
    expect(TOCADAS.bruta.freia).toBeGreaterThan(TOCADAS.calma.freia);
  });
});
