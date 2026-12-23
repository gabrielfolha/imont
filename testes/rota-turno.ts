import { geometriaDirecao } from '../src/fisica/direcao';
import type { CarroDaRua } from '../src/fisica/frota';
import type { Comando } from '../src/jogo/cambio';
import { type CarroDoTurno, carrosDaRua, comoObjeto } from '../src/jogo/turno/frota';
import { PATIO, chegada, dentroDo, pelaRampa } from '../src/jogo/turno/lugar';
import { type Sitio, noDesenho } from '../src/jogo/turno/sitio';
import type { MundoDoTurno } from '../src/jogo/turno/mundo';
import type { Turno } from '../src/jogo/turno/turno';
import { NA_PITANGUEIRA, ehRestaurante } from '../src/lugares/restaurante/frente';
import { RAMPA } from '../src/lugares/restaurante/medidas';
import { VAGAS, centrado, vagaDe } from '../src/lugares/restaurante/vagas';
import { Mapa } from '../src/mapa/mapa';
import { type Objeto, assentar } from '../src/mapa/objetos';
import { NO_LUGAR } from '../src/mapa/pedaco';
import type { Pose } from '../src/mapa/vaga';
import { type Trecho, recuar } from '../src/planejador/plano';
import { type Parado, type Viagem, ir, quemMexer } from '../src/planejador/vagas';
import { Piloto, seguir } from './piloto';

/** Pergunta uma vez só por quadradinho de `lado` metros: a cidade procura a rua mais perto a cada resposta, e o planejador pergunta milhões de vezes. */
function deCor<T>(lado: number, responder: (x: number, z: number) => T): (x: number, z: number) => T {
  const sabe = new Map<number, T>();
  return (x, z) => {
    const [i, j] = [Math.round(x / lado), Math.round(z / lado)];
    const k = (i + 32768) * 65536 + j + 32768;
    let r = sabe.get(k);
    if (r === undefined) sabe.set(k, (r = responder(i * lado, j * lado)));
    return r;
  };
}

/** O lote sem rumo nem altura, com a calçada e a rua que há diante dele: na cidade elas não são as do desenho. */
const lotes = new WeakMap<Sitio, Viagem['mapa']>();
function semRumo(sitio: Sitio): Viagem['mapa'] {
  if (sitio.frente === NA_PITANGUEIRA) return noDesenho().mapa;
  let m = lotes.get(sitio);
  if (!m) {
    const pedaco = sitio.mapa.pecas.map((p) => p.pedaco).find(ehRestaurante)!;
    const lote = new Mapa('lote', '', [{ pedaco, lugar: NO_LUGAR }]);
    const rua = { altura: deCor(0.25, (x, z) => sitio.noChao({ x, z, rumo: 0 })[1] - sitio.lugar.y), rodavel: deCor(0.03, (x, z) => sitio.rodavel(x, z)) };
    const dentro = (x: number, z: number) => dentroDo(PATIO, x, z);
    lotes.set(sitio, (m = { fixos: lote.fixos, altura: (x, z, y) => (dentro(x, z) ? lote.altura(x, z, y) : rua.altura(x, z)), rodavel: (x, z, y) => (dentro(x, z) ? lote.rodavel(x, z, y) : rua.rodavel(x, z)) }));
  }
  return m;
}

/** Os carros que não são do turno, parados no caminho. */
let estranhos: Objeto[] = [];
export function verEstranhos(t: Turno, carros: readonly CarroDaRua[]): void {
  const { altura } = semRumo(t.sitio);
  estranhos = carros.filter((c) => !t.carros.some((o) => o.placa === c.identidade.placa)).map((c) => {
    const { x, z, rumo } = t.sitio.poseDe(c);
    return { nome: 'carro', forma: c.objeto.forma, ...assentar(c.carro.ficha, x, z, rumo, altura) };
  });
}

/** O que o planejador sabe do turno agora: carros parados, menos o que vai andar. As contas são nas coordenadas do restaurante, onde quer que ele esteja. */
function viagem(t: Turno, c: CarroDoTurno, ate: Pose): Viagem & { de: Pose } {
  const desenho = noDesenho();
  const parados: Parado[] = t.carros.filter((o) => o.pose && o !== c).map((o) => ({ id: o.id, objeto: comoObjeto(o, desenho) }));
  const soltos = [...estranhos, ...(t.sitio.frente === NA_PITANGUEIRA ? carrosDaRua(t.garagem, desenho) : [])];
  return { mapa: semRumo(t.sitio), ficha: c.ficha, de: c.pose!, ate, por: pelaRampa(c.pose!, ate), parados, soltos, limite: 120_000, pressa: 1.5 };
}

/** Onde o carro do cliente para na frente da porta. */
const naPorta = (t: Turno): Pose => chegada(t.cliente.ficha, estranhos.map(({ pos: [x, y, z] }) => ({ x, y, z, rumo: 0 })), t.sitio.frente);

/** Quanto ele pensa em cada vaga antes de passar à seguinte: primeiro as fáceis, e só sem nenhuma dessas insiste. */
const INSISTE = [2_500, 12_000, 40_000];
/** Com esta sobra (m) ainda se entra devagar: vale mais que atravessar a rampa atrás de uma vaga folgada. */
const JUSTA = 0.12;
/** Uma vaga vazia em que dá para entrar, de ré ou de frente, e o caminho até ela: antes as do andar em que o carro está. */
function vagaPara(t: Turno, c: CarroDoTurno, folga = 0.1): { ate: Pose; trechos: Trecho[] } {
  const ocupadas = new Set(t.carros.filter((o) => o.pose).map((o) => t.onde(o)));
  // quem sai da frente do carro pedido não volta para a frente dele: já no corredor, a vaga de onde saiu também está livre
  const preso = t.pedido.tipo === 'buscar' && c !== t.cliente ? t.onde(t.cliente) : null;
  const serve = (id: string) => !ocupadas.has(id) && !(preso !== null && vagaDe(id).prende.includes(preso));
  const daqui = ({ vaga }: { vaga: Pose }) => Math.abs((vaga.y ?? 0) - (c.pose?.y ?? 0)) < 1.5;
  const lugares = (quais: typeof VAGAS) => quais.flatMap(({ vaga }) => [vaga, { ...vaga, rumo: vaga.rumo + Math.PI }].map((v) => centrado(v, c.ficha)));
  const livres = VAGAS.filter(({ id }) => serve(id));
  const [perto, longe] = [lugares(livres.filter(daqui)), lugares(livres.filter((v) => !daqui(v)))];
  const tentar = (onde: readonly Pose[], sobra: number, limite: number): { ate: Pose; trechos: Trecho[] } | null => {
    for (const ate of onde) {
      const trechos = ir({ ...viagem(t, c, ate), limite, folga: sobra });
      if (trechos) return { ate, trechos };
    }
    return null;
  };
  for (const limite of INSISTE) {
    const achou = tentar(perto, folga, limite) ?? (folga > JUSTA ? tentar(perto, JUSTA, limite) : null) ?? tentar(longe, folga, limite);
    if (achou) return achou;
  }
  throw new Error('não coube em vaga nenhuma');
}

export const guardar = (t: Turno, c: CarroDoTurno, folga?: number): Trecho[] => vagaPara(t, c, folga).trechos;

/** Quem está na frente do carro do cliente e precisa sair antes, na ordem. Nulo: não há saída. */
export function naFrente(t: Turno): string[] | null {
  const { cliente } = t;
  const suspeitos = t.carros.filter((o) => o.pose && /^\d+$/.test(t.onde(o)) && vagaDe(t.onde(o)).prende.includes(t.onde(cliente))).map((o) => o.id);
  return quemMexer(viagem(t, cliente, naPorta(t)), suspeitos)?.mexer ?? null;
}

/** Caminho do carro do cliente até a porta, com `folga` metros entre a lata e o resto. */
export function trazer(t: Turno, folga?: number): Trecho[] {
  const { cliente } = t;
  const trechos = ir({ ...viagem(t, cliente, naPorta(t)), ...(folga !== undefined && { folga }) });
  if (!trechos) throw new Error('não há caminho até a porta');
  return trechos;
}

/**
 * O turno inteiro só no planejador, sem física: cada carro vai para a primeira vaga em que cabe e volta para a porta.
 * Devolve quantas viagens foram, ou estoura dizendo onde não houve saída.
 */
export function provar(t: Turno): number {
  let viagens = 0;
  for (;;) {
    const { pedido, cliente } = t;
    if (pedido.tipo === 'buscar') {
      const mexer = naFrente(t);
      if (!mexer) throw new Error(`${t.escala.id}: ${cliente.dono} não sai da vaga ${t.onde(cliente)}`);
      for (const id of mexer) {
        const c = t.carro(id);
        c.pose = vagaPara(t, c).ate;
        viagens++;
      }
      trazer(t);
    } else cliente.pose = vagaPara(t, cliente).ate;
    viagens++;
    t.resolvido = true;
    if (t.acabou) return viagens;
    t.chamar();
  }
}

/** Alguém que segue o caminho com os comandos do jogador; `pronto` é o carro parado no fim dele. */
export function motorista(t: Turno, c: CarroDoTurno, trechos: readonly Trecho[], dt: number): { readonly pronto: boolean; comando(p: Pick<MundoDoTurno, 'dele'>): Comando } {
  const { entreEixos: l } = c.ficha;
  const eixo = recuar(c.pose!, l / 2);
  const naLadeira = (v: { x: number; z: number }) => v.z > RAMPA.z0 - 0.5 && v.x > RAMPA.x1 - 1.5 && v.x < RAMPA.x0 + 2;
  const piloto = new Piloto((x) => seguir(x, eixo, trechos, l, geometriaDirecao(c.ficha).estercoMaximo, naLadeira), dt);
  return {
    get pronto() {
      return piloto.pronto;
    },
    comando(p) {
      return piloto.comando({ ...recuar(t.sitio.poseDe(p.dele), l / 2), velocidade: p.dele.carro.velocidade });
    },
  };
}
