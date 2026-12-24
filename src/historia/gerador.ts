import { carros } from '../carros';
import type { Objeto } from '../mapa/objetos';
import { sorteio } from '../mapa/sorteio';
import type { Pose } from '../mapa/vaga';
import { buscar } from '../planejador/busca';
import { Colisao } from '../planejador/colisao';
import { contarManobras, recuar } from '../planejador/plano';
import { raioDe } from '../planejador/vagas';
import { cadernoNovo } from './caderno';
import { ELENCO } from './elenco';
import { Ensaio, TOCADAS } from './ensaio';
import { CHEGOU, CONVITES, DA_COISA, DO_DONO, FINAIS_GERADOS, MUDOU, MURCHO, NA_RESERVA, NOMES, PASSADINHA, PASSADINHA_LONGE, PEGUEI, PRESSA, TITULOS, VOLTEI, VOLTEI_LONGE } from './falas/geradas';
import type { CidadeDaHistoria } from './lugares';
import { cansaDeEsperar, corrida, porEstado } from './missoes/moldes';
import type { Acontecimento, CarroDaMissao, Cena, Efeito, Final, Lugar, Missao, RegraLugar, Temperamento, TipoCoisa, TipoMarco } from './tipos';

/*
 * Missões por regra: o número dela decide tudo (o que é, quem pede, por onde, o que dá errado no caminho).
 * O mesmo número dá sempre a mesma missão na mesma cidade, e nenhuma sai sem que o piloto de ensaio a complete
 * e o planejador ache a manobra da vaga.
 */

export type TipoGerado = 'corrida' | 'entrega' | 'carona' | 'cliente' | 'dupla';
export type Problema = 'nada' | 'tanque' | 'pneu' | 'mudou' | 'pressa' | 'parada' | 'fragil';
type Nivel = Missao['dificuldade'];

export interface Receita {
  n: number;
  tipo: TipoGerado;
  problema: Problema;
  temperamento: Temperamento;
  dificuldade: Nivel;
}

export interface Prova {
  final: string;
  segundos: number;
  metros: number;
  /** Trocas de marcha que o planejador precisou para entrar na vaga; nulo quando a missão não tem vaga apertada. */
  manobras: number | null;
}

const TIPOS: readonly TipoGerado[] = ['corrida', 'entrega', 'cliente', 'carona', 'dupla'];
const PROBLEMAS: readonly Problema[] = ['nada', 'mudou', 'tanque', 'fragil', 'parada', 'pressa', 'pneu'];
const JEITOS: readonly Temperamento[] = ['falante', 'apressado', 'medroso', 'gente-boa', 'desconfiado', 'enjoado', 'calado', 'entendido', 'sonolento'];
/** Sobe com altos e baixos: depois de uma difícil vem uma para respirar. */
const RITMO: readonly Nivel[] = [1, 2, 1, 3, 2, 1, 3, 2, 4, 2];

/** Distância, folga de tempo (em vezes o previsto) e o vão que sobra na vaga, por dificuldade. */
const NIVEIS: Record<Nivel, { metros: readonly [number, number]; tempo: number; vao: number }> = {
  1: { metros: [220, 520], tempo: 3.4, vao: 3 },
  2: { metros: [320, 760], tempo: 2.9, vao: 2.4 },
  3: { metros: [450, 950], tempo: 2.5, vao: 1.9 },
  4: { metros: [600, 1200], tempo: 2.2, vao: 1.5 },
  5: { metros: [750, 1500], tempo: 1.9, vao: 1.2 },
};

const COISAS: Record<Nivel, readonly TipoCoisa[]> = {
  1: ['compras', 'gaita', 'planta', 'documento'],
  2: ['televisao', 'pinhao', 'planta', 'gaita', 'compras'],
  3: ['pinhao', 'ovos', 'louca', 'televisao'],
  4: ['bolo', 'louca', 'panela', 'ovos'],
  5: ['aquario', 'bolo', 'panela'],
};
const SAIDAS: readonly TipoMarco[] = ['mercado', 'padaria', 'farmacia', 'confeitaria', 'salao', 'hospital', 'banco', 'restaurante'];
const PARADAS: readonly TipoMarco[] = ['padaria', 'farmacia', 'mercado'];
const AMIGOS = ['nanda', 'vo', 'neide', 'bira', 'marli', 'padeiro'] as const;
const CORES = ['#7a2f2b', '#2d4a63', '#d9d5ca', '#3b4a35', '#8a8d90', '#a8762c', '#1f2226', '#5b3a57'] as const;
const DONO_DE = 'Um vizinho da rua';

/** Bem espalhado para números seguidos. */
const espalhar = (n: number, k: number): number => {
  let h = Math.imul(n * 2 + 1, 0x9e3779b1) ^ Math.imul(k + 7, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 15), 0xc2b2ae35);
  return (h ^ (h >>> 13)) >>> 0;
};

/**
 * O que a missão `n` é. Tipo, problema e temperamento andam em rodas de 5, 7 e 9 passos: vizinhas nunca têm o mesmo tipo nem o
 * mesmo problema, e a combinação inteira só volta depois de 315.
 */
export function receita(n: number): Receita {
  const i = n - 1;
  const base = RITMO[i % RITMO.length]! + Math.floor(i / 25);
  return { n, tipo: TIPOS[i % 5]!, problema: PROBLEMAS[(i * 3) % 7]!, temperamento: JEITOS[(i * 2) % 9]!, dificuldade: Math.min(5, base) as Nivel };
}

export const idGerada = (n: number): string => `g-${n}`;
export const numeroDe = (id: string): number | null => (/^g-[1-9]\d*$/.test(id) ? Number(id.slice(2)) : null);

export class Gerador {
  private readonly prontas = new Map<number, { missao: Missao; prova: Prova; tentativa: number }>();

  constructor(private readonly cidade: CidadeDaHistoria) {}

  /** A missão de um id `g-N`, ou nulo se o id não é de missão gerada. */
  porId(id: string): Missao | null {
    const n = numeroDe(id);
    return n === null ? null : this.gerar(n).missao;
  }

  /** Monta, ensaia e, se não provar que dá certo, sorteia de novo o lugar e os detalhes. */
  gerar(n: number): { missao: Missao; prova: Prova; tentativa: number } {
    const pronta = this.prontas.get(n);
    if (pronta) return pronta;
    const r = receita(n);
    for (let tentativa = 0; tentativa < 12; tentativa++) {
      const missao = this.montar(r, espalhar(n, tentativa));
      const prova = this.provar(missao);
      if (!prova) continue;
      const v = { missao, prova, tentativa };
      this.prontas.set(n, v);
      return v;
    }
    throw new Error(`A missão ${n} (${r.tipo}, ${r.problema}) não tem saída neste mapa`);
  }

  /** Saindo do trabalho e dirigindo com calma tem de sair um final bom, e a vaga tem de caber o carro com manobra de verdade. */
  provar(m: Missao): Prova | null {
    const caderno = cadernoNovo();
    const e = new Ensaio(this.cidade, (id) => (id === m.id ? m : null), { caderno, tocada: TOCADAS.calma, abastece: true, em: this.cidade.marco('restaurante') });
    // nenhuma passa de dez minutos: a que passar é sorteada de novo
    const f = e.jogar(m.id, 600);
    if (!f || f.final.nota < 2) return null;
    const onde = m.carros?.cliente && this.cidade.resolver(m.lugares, m.semente!, caderno.casa!);
    const vaga = onde && (onde.outro ?? onde.destino);
    const manobras = vaga ? manobrasNaVaga(m, vaga) : null;
    return manobras === Infinity ? null : { final: f.id, segundos: e.tempo, metros: e.metros, manobras };
  }

  private montar(rec: Receita, semente: number): Missao {
    const r = sorteio(semente);
    const um = <T>(l: readonly T[]): T => l[Math.floor(r() * l.length)]!;
    const nivel = NIVEIS[rec.dificuldade];
    const contexto: Contexto = { rec, r, um, nivel, quem: um(NOMES), problema: rec.problema, saida: um(SAIDAS), coisa: um(COISAS[rec.dificuldade]) };
    const m = { corrida: umaCorrida, entrega: umaEntrega, carona: umaCarona, cliente: umCliente, dupla: umaDupla }[rec.tipo](contexto);
    return { ...comProblema(m, contexto), id: idGerada(rec.n), dificuldade: rec.dificuldade, semente };
  }
}

interface Contexto {
  rec: Receita;
  r: () => number;
  um: <T>(l: readonly T[]) => T;
  nivel: (typeof NIVEIS)[Nivel];
  quem: string;
  problema: Problema;
  saida: TipoMarco;
  coisa: TipoCoisa;
}

const maiuscula = (t: string) => t[0]!.toUpperCase() + t.slice(1);

function textos(c: Contexto, tipo: TipoGerado, troca: Readonly<Record<string, string>>): { nome: string; convite: string } {
  const por = (t: string) => maiuscula(t.replace(/\{(\w+)\}/g, (_, k: string) => troca[k] ?? ''));
  return { nome: por(c.um(TITULOS[tipo]!)), convite: por(c.um(CONVITES[tipo]!)) };
}

const final = (c: Contexto, qual: keyof typeof FINAIS_GERADOS, nota: Final['nota'], dinheiro: number, relacao?: Final['relacao']): Final => {
  const [titulo, texto] = c.um(FINAIS_GERADOS[qual]);
  return { titulo, texto, nota, dinheiro, ...(relacao && { relacao }) };
};

/** Quanto vale: anda com a dificuldade e o que atrapalha. */
const preco = (c: Contexto, base: number) => Math.round(base + c.rec.dificuldade * 5 + (c.problema === 'nada' ? 0 : 4) + c.r() * 4);

function umaCorrida(c: Contexto): Missao {
  const leva = c.problema === 'fragil';
  return corrida({
    id: '', ...textos(c, 'corrida', { quem: c.quem }), dificuldade: 1, tarifa: preco(c, 8),
    passageiro: { nome: c.quem, temperamento: c.rec.temperamento, humor: 0.86 }, origem: { marco: c.saida }, destino: { de: 'origem', metros: c.nivel.metros },
    ...(leva && { coisas: { carga: c.coisa }, com: ['carga'], sempre: [{ quando: { coisa: 'carga', max: 0.9 }, faz: [{ diz: 'passageiro', fala: `Cuidado com ${doPassageiro(c.coisa)}!` }, { humor: 'passageiro', soma: -0.1 }] }] }),
  });
}

const doPassageiro = (t: TipoCoisa): string => (DA_COISA[t] ?? 'a sacola').replace(/^um /, 'o meu ').replace(/^uma /, 'a minha ').replace(/^as? /, 'a minha ');

/** Pegar uma coisa e levar inteira, a tempo. */
function umaEntrega(c: Contexto): Missao {
  const coisa = c.problema === 'fragil' ? c.um(COISAS[Math.min(5, c.rec.dificuldade + 1) as Nivel]) : c.coisa;
  const v = preco(c, 14);
  return {
    id: '', ...textos(c, 'entrega', { quem: c.quem, coisa: DA_COISA[coisa]! }), de: 'remetente', dificuldade: 1,
    lugares: { origem: { marco: c.saida }, destino: { de: 'origem', metros: c.nivel.metros } }, coisas: { carga: coisa },
    pessoas: { remetente: { nome: c.quem }, recebe: { nome: c.um(NOMES) } },
    comeca: 'pegar',
    cenas: {
      pegar: {
        assunto: `${maiuscula(DA_COISA[coisa]!)} espera em {lugar:origem}`, entra: [{ destino: 'origem' }],
        acontece: [
          { quando: { e: [{ perto: 'origem', raio: 28 }, { parado: 2 }] }, faz: [{ poe: 'carga' }, { diz: 'remetente', fala: c.um(PEGUEI) }, { cena: 'viagem' }] },
          ...cansaDeEsperar('remetente', 240, 480, { fim: 'demorou' }),
        ],
      },
      viagem: {
        assunto: 'Entregar para {nome:recebe} na {rua:destino}', entra: [{ destino: 'destino' }],
        acontece: [{ quando: { ou: [{ aPePerto: 'destino', raio: 8 }, { e: [{ perto: 'destino', raio: 28 }, { parado: 3 }] }] }, faz: [entregou(c, 'carga', 'recebe', '')] }],
      },
    },
    sempre: [{ quando: { atrasou: c.nivel.tempo }, faz: [{ marca: 'tarde' }] }],
    finais: {
      inteira: final(c, 'inteira', 3, v), arranhada: final(c, 'arranhada', 1, Math.round(v * 0.4)), acabou: final(c, 'acabou', 0, 0), tarde: final(c, 'tarde', 1, Math.round(v * 0.5)),
      demorou: { titulo: 'Desistiu de esperar', texto: 'Levou a pé, equilibrando.', nota: 0 },
    },
  };
}

const entregou = (c: Contexto, coisa: string, quem: string, prefixo: string): Efeito => porEstado(coisa, [
  [0.9, [{ julga: [{ quando: { marca: 'tarde' }, faz: [{ diz: quem, fala: c.um(CHEGOU.tarde) }, { fim: `${prefixo}tarde` }] }, { faz: [{ diz: quem, fala: c.um(CHEGOU.inteira) }, { fim: `${prefixo}inteira` }] }] }]],
  [0.35, [{ diz: quem, fala: c.um(CHEGOU.arranhada) }, { fim: `${prefixo}arranhada` }]],
  [0, [{ diz: quem, fala: c.um(CHEGOU.acabou) }, { fim: `${prefixo}acabou` }]],
]);

/** Alguém do elenco pede carona: não paga, mas lembra. */
function umaCarona(c: Contexto): Missao {
  const id = c.um(AMIGOS);
  const { nome } = ELENCO[id]!;
  const leva = c.problema === 'fragil';
  return {
    id: '', ...textos(c, 'carona', { quem: nome }), de: id, dificuldade: 1,
    lugares: { origem: { marco: c.saida }, destino: { de: 'origem', metros: c.nivel.metros } }, ...(leva && { coisas: { carga: c.coisa } }),
    pessoas: { [id]: { temperamento: c.rec.temperamento, humor: 0.86 } },
    comeca: 'buscar',
    cenas: {
      buscar: {
        assunto: `${nome} espera em {lugar:origem}`, entra: [{ destino: 'origem' }, { espera: id, em: 'origem', ...(leva && { com: ['carga'] }) }],
        acontece: [{ quando: { marca: `entrou:${id}` }, faz: [{ diz: id, fala: `@corrida.${c.rec.temperamento}.oi` }, { cena: 'viagem' }] }, ...cansaDeEsperar(id, 170, 360, { fim: 'demorou' })],
      },
      viagem: {
        assunto: `Levar ${nome} até a {rua:destino}`, entra: [{ destino: 'destino' }, { desce: id, em: 'destino' }],
        acontece: [
          {
            quando: { marca: `desceu:${id}` },
            faz: [{ julga: [
              ...(leva ? [{ quando: { coisa: 'carga', max: 0.6 }, faz: [{ diz: id, fala: c.um(CHEGOU.acabou) }, { fim: 'acabou' }] }] : []),
              { quando: { humor: id, min: 0.6 }, faz: [{ diz: id, fala: '@corrida.fim.5' }, { fim: 'amigo' }] },
              { quando: { humor: id, min: 0.3 }, faz: [{ diz: id, fala: '@corrida.fim.3' }, { fim: 'chegou' }] },
              { faz: [{ diz: id, fala: '@corrida.fim.1' }, { fim: 'nunca-mais' }] },
            ] }],
          },
        ],
      },
    },
    finais: {
      amigo: { titulo: 'Amigo é para isso', texto: `${nome} vai lembrar desta. E pedir a próxima.`, nota: 3, relacao: { [id]: 6 } },
      chegou: { titulo: 'Carona dada', texto: `${nome} chegou. Com algumas observações.`, nota: 2, relacao: { [id]: 2 } },
      ...(leva && { acabou: final(c, 'acabou', 0, 0, { [id]: -5 }) }),
      'nunca-mais': { titulo: 'Da próxima, a pé', texto: `${nome} descobriu que gosta de caminhar.`, nota: 0, relacao: { [id]: -6 } },
      demorou: { titulo: 'Foi embora', texto: `${nome} arrumou outra carona. Num trator.`, nota: 0, relacao: { [id]: -4 } },
    },
  };
}

/** Carro de um cliente: buscar onde ele está e deixar numa vaga entre dois carros, sem risco. */
function umCliente(c: Contexto): Missao {
  const { ficha } = c.um(carros);
  const cor = c.um(CORES);
  const v = preco(c, 18);
  const leva = c.problema === 'fragil';
  const passo = ficha.comprimento + c.nivel.vao / 2;
  const vizinho = (lado: 1 | -1): CarroDaMissao => ({ dono: DONO_DE, modelo: ficha.id, cor: c.um(CORES), desvio: [lado * passo, 0] });
  const naVaga: Acontecimento['quando'] = { e: [{ carro: 'cliente', perto: 'destino', raio: 26 }, { ou: [{ aPe: true }, { parado: 4 }] }] };
  return {
    id: '', ...textos(c, 'cliente', { quem: c.quem, carro: 'carro' }), de: 'ivo', dificuldade: 1,
    lugares: { origem: { marco: c.saida }, destino: { de: 'origem', metros: c.nivel.metros } }, pessoas: { dono: { nome: c.quem } }, ...(leva && { coisas: { carga: c.coisa } }),
    carros: { cliente: { dono: c.quem, modelo: ficha.id, cor }, frente: vizinho(1), atras: vizinho(-1) },
    comeca: 'pegar',
    cenas: {
      pegar: {
        assunto: `O carro de ${c.quem} está em {lugar:origem}`, entra: [{ destino: 'origem' }, { poeCarro: 'cliente', em: 'origem' }],
        acontece: [
          { quando: { volante: 'cliente' }, faz: [...(leva ? [{ poe: 'carga' } as const, { de: 'dono', recado: `Esqueci de avisar: tem ${DA_COISA[c.coisa]!} no porta-malas.` } as const] : []), { cena: 'viagem' }] },
          ...cansaDeEsperar('dono', 260, 520, { fim: 'demorou' }),
        ],
      },
      viagem: {
        assunto: `Deixar o carro de ${c.quem} na vaga da {rua:destino}`, entra: [{ destino: 'destino' }, { poeCarro: 'frente', em: 'destino' }, { poeCarro: 'atras', em: 'destino' }],
        acontece: [
          {
            quando: naVaga,
            faz: [{ julga: [
              { quando: { bateu: 1 }, faz: [{ diz: 'dono', fala: c.um(DO_DONO.riscado) }, { fim: 'riscado' }] },
              ...(leva ? [{ quando: { coisa: 'carga', max: 0.6 }, faz: [{ diz: 'dono', fala: c.um(CHEGOU.acabou) }, { fim: 'acabou' }] }] : []),
              { quando: { ou: [{ carro: 'cliente', longe: 'destino', raio: 3.4 }, { nao: { parou: 'guia' } }] }, faz: [{ diz: 'dono', fala: c.um(DO_DONO.torto) }, { fim: 'torto' }] },
              { quando: { marca: 'tarde' }, faz: [{ diz: 'dono', fala: c.um(DO_DONO.tarde) }, { fim: 'tarde' }] },
              { faz: [{ diz: 'dono', fala: c.um(DO_DONO.limpo) }, { fim: 'limpo' }] },
            ] }],
          },
        ],
      },
    },
    sempre: [{ quando: { atrasou: c.nivel.tempo }, faz: [{ marca: 'tarde' }] }],
    finais: {
      limpo: final(c, 'limpo', 3, v, { ivo: 3 }), torto: final(c, 'torto', 1, Math.round(v * 0.5)), riscado: final(c, 'riscado', 0, -10, { ivo: -4 }), tarde: final(c, 'tarde', 1, Math.round(v * 0.5)),
      ...(leva && { acabou: final(c, 'acabou', 0, 0, { ivo: -3 }) }),
      demorou: { titulo: 'O dono veio buscar', texto: 'De táxi, com a chave reserva e sem sorriso.', nota: 0, relacao: { ivo: -4 } },
    },
  };
}

/** Uma coisa para cada endereço, na ordem que o jogador quiser. */
function umaDupla(c: Contexto): Missao {
  const outra = c.um(COISAS[Math.max(1, c.rec.dificuldade - 1) as Nivel]);
  const v = preco(c, 18);
  const [a, b] = [c.quem, c.um(NOMES)];
  const deixou = (coisa: string, lugar: string, quem: string): Acontecimento => ({
    quando: { e: [{ abordo: coisa }, { ou: [{ aPePerto: lugar, raio: 8 }, { e: [{ perto: lugar, raio: 26 }, { parado: 3 }] }] }] },
    faz: [
      { tira: coisa },
      porEstado(coisa, [[0.85, [{ marca: 'boas' }, { diz: quem, fala: c.um(CHEGOU.inteira) }]], [0.35, [{ diz: quem, fala: c.um(CHEGOU.arranhada) }]], [0, [{ marca: 'ruins' }, { diz: quem, fala: c.um(CHEGOU.acabou) }]]]),
      { marca: 'deixou' },
      { julga: [
        { quando: { marca: 'deixou', min: 2 }, faz: [{ julga: [
          { quando: { marca: 'ruins', min: 1 }, faz: [{ fim: 'acabou' }] },
          { quando: { nao: { marca: 'boas', min: 2 } }, faz: [{ fim: 'arranhada' }] },
          { quando: { marca: 'tarde' }, faz: [{ fim: 'tarde' }] },
          { faz: [{ fim: 'inteira' }] },
        ] }] },
        { faz: [{ destino: lugar === 'destino' ? 'segundo' : 'destino' }] },
      ] },
    ],
  });
  return {
    id: '', ...textos(c, 'dupla', { quem: a }), de: 'remetente', dificuldade: 1,
    lugares: { origem: { marco: c.saida }, destino: { de: 'origem', metros: c.nivel.metros }, segundo: { de: 'origem', metros: c.nivel.metros } }, coisas: { carga: c.coisa, outra },
    pessoas: { remetente: { nome: c.um(NOMES) }, primeira: { nome: a }, segunda: { nome: b } },
    comeca: 'pegar',
    cenas: {
      pegar: {
        assunto: 'Duas entregas esperam em {lugar:origem}', entra: [{ destino: 'origem' }],
        acontece: [
          { quando: { e: [{ perto: 'origem', raio: 28 }, { parado: 2 }] }, faz: [{ poe: 'carga' }, { poe: 'outra' }, { diz: 'remetente', fala: c.um(PEGUEI) }, { cena: 'viagem' }] },
          ...cansaDeEsperar('remetente', 240, 480, { fim: 'demorou' }),
        ],
      },
      viagem: {
        assunto: `${maiuscula(DA_COISA[c.coisa]!)} na {rua:destino} e ${DA_COISA[outra]!} na {rua:segundo}`, entra: [{ destino: ['destino', 'segundo'] }],
        acontece: [deixou('carga', 'destino', 'primeira'), deixou('outra', 'segundo', 'segunda')],
      },
    },
    sempre: [{ quando: { atrasou: c.nivel.tempo }, faz: [{ marca: 'tarde' }] }],
    finais: {
      inteira: final(c, 'inteira', 3, v), arranhada: final(c, 'arranhada', 1, Math.round(v * 0.5)), acabou: final(c, 'acabou', 0, 0), tarde: final(c, 'tarde', 1, Math.round(v * 0.5)),
      demorou: { titulo: 'Desistiu de esperar', texto: 'Mandou por outro. O outro também não chegou.', nota: 0 },
    },
  };
}

/** Quem fala na viagem: o passageiro, se há um; senão quem mandou. */
const vozDe = (m: Missao): string => Object.keys(m.pessoas ?? {}).find((p) => p !== 'recebe' && p !== 'primeira' && p !== 'segunda') ?? m.de;

/** Põe no caminho o que atrapalha. O frágil já saiu na escolha da coisa. */
function comProblema(m: Missao, c: Contexto): Missao {
  const voz = vozDe(m);
  const { tipo, problema: p } = c.rec;
  const aBordo = tipo === 'corrida' || tipo === 'carona';
  const viagem = m.cenas.viagem!;
  const primeira = m.cenas[m.comeca]!;
  const noComeco = (faz: readonly Efeito[]): Missao => ({ ...m, cenas: { ...m.cenas, [m.comeca]: { ...primeira, entra: [...(primeira.entra ?? []), ...faz] } } });
  const naViagem = (a: readonly Acontecimento[], lugares: Readonly<Record<string, RegraLugar>> = {}, cenas: Readonly<Record<string, Cena>> = {}): Missao => ({ ...m, lugares: { ...m.lugares, ...lugares }, cenas: { ...m.cenas, viagem: { ...viagem, acontece: [...viagem.acontece, ...a] }, ...cenas } });
  if (p === 'tanque') return noComeco([{ tanquePara: '_posto', folga: 1.9 }, { de: 'bira', recado: c.um(NA_RESERVA) }]);
  if (p === 'pneu') return noComeco([{ pneu: c.um(['de', 'dd', 'te', 'td'] as const), em: 0.42 + c.r() * 0.2 }, { de: 'borracheiro', recado: c.um(MURCHO) }]);
  if (p === 'pressa') {
    const tarde: Efeito[] = [{ marca: 'tarde' }, ...(aBordo ? [{ humor: voz, soma: -0.3 }] : [])];
    return naViagem([{ quando: { passou: 5 }, faz: [{ de: voz, recado: c.um(PRESSA) }] }, { quando: { atrasou: Math.max(1.7, c.nivel.tempo * 0.75) }, faz: tarde }]);
  }
  if (p === 'mudou') {
    const vaga: Efeito[] = tipo === 'cliente' ? [{ poeCarro: 'frente', em: 'destino' }, { poeCarro: 'atras', em: 'destino' }] : [];
    // na saída, antes de dar para ter chegado
    return naViagem([{ quando: { passou: 10 }, faz: [{ de: voz, recado: c.um(MUDOU) }, { troca: 'destino', por: 'outro' }, ...vaga] }], { outro: { de: 'origem', metros: c.nivel.metros } });
  }
  if (p === 'parada') {
    const [pede, volta] = [c.um(aBordo ? PASSADINHA : PASSADINHA_LONGE), c.um(aBordo ? VOLTEI : VOLTEI_LONGE)];
    return naViagem(
      [{ quando: { e: [{ passou: 9 }, { nao: { marca: 'parou-la' } }] }, faz: [{ de: voz, recado: pede }, { cena: 'parada' }] }],
      { parada: { marco: c.um(PARADAS.filter((v) => v !== c.saida)) } },
      { parada: { assunto: 'Uma passada em {lugar:parada}', entra: [{ destino: 'parada' }], acontece: [
        { quando: { e: [{ perto: 'parada', raio: 32 }, { parado: 6 }] }, faz: [{ marca: 'parou-la' }, { humor: voz, soma: 0.08 }, { de: voz, recado: volta }, { cena: 'viagem' }] },
        { quando: { passou: 240 }, faz: [{ marca: 'parou-la' }, { de: voz, recado: 'Deixa pra lá. Já fechou.' }, { cena: 'viagem' }] },
      ] } },
    );
  }
  return m;
}

const PLANO = { altura: () => 0, rodavel: () => true };

/** Quantas trocas de sentido o planejador precisa para entrar na vaga do cliente; infinito se não cabe. */
export function manobrasNaVaga(m: Missao, vaga: Lugar): number {
  const carro = m.carros!.cliente!;
  const ficha = carros.find((v) => v.ficha.id === carro.modelo)!.ficha;
  // a conta é feita no lugar da vaga girado para a origem: rua reta, guia do lado e um carro em cada ponta
  const [s, k] = [Math.sin(vaga.rumo), Math.cos(vaga.rumo)];
  const paraFora = (vaga.porta.x - vaga.x) * k - (vaga.porta.z - vaga.z) * s;
  const lado = paraFora >= 0 ? 1 : -1;
  const parado = ([frente, esquerda]: readonly [number, number, number?]): Objeto => ({ nome: 'carro', forma: { tipo: 'carro', ficha, cor: '' }, pos: [esquerda, 0, frente], rot: [0, 0, 0, 1] });
  const guia: Objeto = { nome: 'muro', forma: { tipo: 'caixa', meia: [0.2, 0.5, 20] }, pos: [lado * (ficha.largura / 2 + 0.55), 0.5, 0], rot: [0, 0, 0, 1] };
  const planta = new Colisao(ficha, [parado(m.carros!.frente!.desvio!), parado(m.carros!.atras!.desvio!), guia], PLANO);
  const eixo = (p: Pose): Pose => recuar(p, ficha.entreEixos / 2);
  const inicio = eixo({ x: -lado * 2.7, z: -9, rumo: 0 });
  const fim = eixo({ x: 0, z: 0, rumo: 0 });
  const t = buscar({ planta, inicio, fim, raio: raioDe(ficha), folga: 0.1 });
  return t ? contarManobras(t) : Infinity;
}
