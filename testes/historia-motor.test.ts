import { describe, expect, it } from 'vitest';
import { cadernoNovo, lerCaderno, limparCaderno, relacao, salvarCaderno } from '../src/historia/caderno';
import { acabarTurno, comecarTurno, dormir } from '../src/historia/dia';
import { Ensaio, TOCADAS } from '../src/historia/ensaio';
import { FALAS, falar } from '../src/historia/falas';
import { MISSOES } from '../src/historia/missoes';
import { Motor } from '../src/historia/motor';
import { avaliarParada } from '../src/historia/parada';
import { estrelas } from '../src/historia/passageiro';
import { type Leitura, MUNDO_VAZIO, type Missao, type Temperamento } from '../src/historia/tipos';
import { carrosParados } from '../src/real/parados';
import { cidadeDaHistoria, missaoDe } from './apoio-historia';
import { lerCidade } from './apoio-real';
import { conferir } from './conferir-missao';

const cidade = cidadeDaHistoria();
const { ruas } = cidade;

const leitura = (l: Partial<Leitura>): Leitura => ({
  dt: 0.1, x: 0, y: 0, z: 0, rumo: 0, velocidade: 0, acelerador: 0, marcha: 'D', freioMao: false, toques: 0, pancada: 0, pulo: 0, pe: null, carro: 'meu', carros: {}, tanque: 20, pressao: [1, 1, 1, 1], ...l,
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
  }, 20_000);

  it('todo lugar de encostar está junto à guia, na mão certa e fora de garagem e faixa', () => {
    const casa = cidade.casa();
    for (const l of [casa, ...cidade.marcos.map((m) => cidade.marco(m.tipo)), cidade.ladeira().pe, cidade.ladeira().alto]) {
      const p = avaliarParada(ruas, l.x, l.z, l.rumo, { largura: 1.75, comprimento: 4.2 });
      expect([...p]).toEqual(['guia']);
    }
  });

  it('onde a história manda parar não há carro que a cidade já deixou ali, se a quadra tem vaga', () => {
    const carros = ruas.pecas.flatMap(({ via, medida = [via] }) => medida.flatMap((v) => carrosParados(v)));
    expect(carros.length).toBeGreaterThan(50);
    const livre = (l: { x: number; z: number }) => carros.every((c) => Math.hypot(c.x - l.x, c.z - l.z) > 4.6);
    expect(livre(cidade.casa())).toBe(true);
    const lugares = [...cidade.marcos.map((m) => cidade.marco(m.tipo)), ...cidade.moradiasPerto(0, 0, 250)];
    const cheios = lugares.filter((l) => !livre(l)).length;
    console.log(`${lugares.length} lugares de parar, ${cheios} em quadra sem vaga nenhuma`);
    expect(cheios / lugares.length).toBeLessThan(0.1);
  });

  it('a casa do personagem é um lote inventado, igual para todo mundo', () => {
    expect(cidade.casa()).toEqual(cidade.casa());
    const { x, z, porta } = cidade.casa();
    const lote = lerCidade().indice.lotes!.casa!;
    expect(Math.hypot(porta.x - lote.x, porta.z - lote.z)).toBeCloseTo(0.6, 3);
    expect(Math.hypot(x - porta.x, z - porta.z)).toBeLessThan(16);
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
    expect(m.caderno.dinheiro).toBe(cadernoNovo().dinheiro + 30);
    expect(m.caderno.marcas['foi-bom']).toBe(1);
    expect(m.emMissao).toBe(false);
  });

  it('sabe que carro a cena espera que ele pegue', () => {
    const m = novo();
    m.comecar('brilho-de-noivo');
    expect(m.carroEsperado).toBe('doutor');
    andar(m, 1, { carro: 'doutor' });
    expect(m.ativa!.cena).toBe('lavar');
    expect(m.carroEsperado).toBeNull();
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
    // para uns 20 m adiante de onde ela está, que é na porta: a vaga já fica para um lado dela, por causa da entrada de carros
    const [s, c] = [Math.sin(mercado.rumo), Math.cos(mercado.rumo)];
    const daPorta = (mercado.x - mercado.porta.x) * s + (mercado.z - mercado.porta.z) * c;
    const mais = (daPorta < 0 ? -20 : 20) - daPorta;
    e.ir({ ...mercado, x: mercado.x + s * mais, z: mercado.z + c * mais });
    expect(e.motor.ativa!.pessoas.nanda!.onde).not.toBe('abordo');
    expect(e.esperar(() => e.motor.ativa!.pessoas.nanda!.onde === 'abordo', 25)).toBe(true);
    expect(e.motor.ativa!.pessoas.nanda!.andou).toBeGreaterThan(8);
    expect(e.motor.ativa!.coisas.ovos!.abordo).toBe(true);
    expect(e.peso).toBeGreaterThan(60);
  });

  it('sem combustível o carro para, o Bira socorre e o jogo segue', () => {
    const e = new Ensaio(cidade, missaoDe);
    e.tanque = 0.15;
    const l = cidade.marco('salao');
    expect(e.ir(l)).toBe(true);
    // um socorro só dá para chegar ao outro lado do centro
    expect(e.motor.caderno.extrato.filter((x) => x.por.includes('Bira'))).toHaveLength(1);
    expect(e.tanque).toBeGreaterThan(0);
    expect(e.ligado).toBe(true);
  });
});

describe('os dados das missões', () => {
  it('são dezessete, cada uma com começo, vários finais e nada que não exista', () => {
    expect(MISSOES).toHaveLength(17);
    expect(new Set(MISSOES.map((m) => m.id)).size).toBe(17);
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
    const semana = (dias: number, trabalha: boolean): void => {
      for (let n = 0; n < dias; n++) {
        for (let l = m.disponiveis(MISSOES); l.length; l = m.disponiveis(MISSOES)) for (const x of l) {
          m.caderno.feitas[x.id] = { final: '', nota: 0, vezes: 1 };
          feitas.push(x.id);
        }
        if (trabalha && comecarTurno(m.caderno.dia)) acabarTurno(m.caderno.dia, { gorjeta: 0, humor: 0.5, estrelas: 1, toques: 0, servicos: 1 });
        dormir(m.caderno.dia);
      }
    };
    // quem falta todo dia só não recebe a marmita que sobrou do turno
    semana(7, false);
    expect(MISSOES.filter((x) => !feitas.includes(x.id)).map((x) => x.id)).toEqual(['marmita-que-sobrou']);
    semana(2, true);
    expect(feitas).toHaveLength(17);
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
