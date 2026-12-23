import { geometriaDirecao } from '../src/fisica/direcao';
import type { CarroDaRua } from '../src/fisica/frota';
import type { Comando } from '../src/jogo/cambio';
import { type CarroDoTurno, carrosDaRua, comoObjeto } from '../src/jogo/turno/frota';
import { em, metros } from '../src/jogo/turno/caminho';
import { lugarNaFaixa } from '../src/jogo/turno/faixa';
import { PATIO, SAIDA, chegada, dentroDo, pelaRampa } from '../src/jogo/turno/lugar';
import { ateAFaixa, nascentes } from '../src/jogo/turno/rua';
import { type Sitio, noDesenho } from '../src/jogo/turno/sitio';
import type { MundoDoTurno } from '../src/jogo/turno/mundo';
import type { Pedido, Turno } from '../src/jogo/turno/turno';
import { NA_PITANGUEIRA, ehRestaurante } from '../src/lugares/restaurante/frente';
import { RAMPA } from '../src/lugares/restaurante/medidas';
import { VAGAS, centrado, vagaDe } from '../src/lugares/restaurante/vagas';
import { Mapa } from '../src/mapa/mapa';
import { type Objeto, assentar } from '../src/mapa/objetos';
import { NO_LUGAR } from '../src/mapa/pedaco';
import type { Pose } from '../src/mapa/vaga';
import { type Trecho, andar, recuar } from '../src/planejador/plano';
import { Colisao } from '../src/planejador/colisao';
import { type Parado, type Viagem, ir, quemMexer, raioDe } from '../src/planejador/vagas';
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
export function semRumo(sitio: Sitio): Viagem['mapa'] {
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

/** Quanto ar se quer em volta do carro e o mínimo com que ainda se anda, em metros. */
const [FOLGA, APERTADO] = [0.1, 0.02];

/** O lote visto de cima agora, para este carro: quem está parado, menos ele, e o que não é do turno. As contas são nas coordenadas do restaurante, onde quer que ele esteja. */
function planta(t: Turno, c: CarroDoTurno): { planta: Colisao } & Pick<Viagem, 'mapa' | 'parados' | 'soltos'> {
  const desenho = noDesenho();
  const parados: Parado[] = t.carros.filter((o) => o.pose && o !== c).map((o) => ({ id: o.id, objeto: comoObjeto(o, desenho) }));
  const soltos = [...estranhos, ...(t.sitio.frente === NA_PITANGUEIRA ? carrosDaRua(t.garagem, desenho) : [])];
  const mapa = semRumo(t.sitio);
  return { mapa, parados, soltos, planta: new Colisao(c.ficha, [...mapa.fixos, ...soltos, ...parados.map((p) => p.objeto)], mapa) };
}
const noEixo = (c: CarroDoTurno): Pose => ({ ...recuar(c.pose!, c.ficha.entreEixos / 2), ...(c.pose!.y !== undefined && { y: c.pose!.y }) });

/** O que o planejador sabe do turno agora: carros parados, menos o que vai andar. */
function viagem(t: Turno, c: CarroDoTurno, ate: Pose): Viagem & { de: Pose } {
  const { planta: p, ...lugar } = planta(t, c);
  // quem parou justo sai justo: a conta não pode pedir mais ar em volta do que ele tem onde está
  const sobra = p.folgaEm([noEixo(c)], FOLGA);
  const folga = sobra < FOLGA ? Math.max(APERTADO, sobra - 0.01) : FOLGA;
  return { ...lugar, ficha: c.ficha, de: c.pose!, ate, por: pelaRampa(c.pose!, ate), folga, limite: 120_000, pressa: 1.5 };
}

/** Quanto se anda (m) para desencostar, o menor primeiro; o volante reto ou virado para cada lado; e o ar que basta depois. */
const [UM_PALMO, VOLANTE, SOLTO] = [[0.3, -0.3, 0.6, -0.6, 1, -1, 1.6, -1.6], [0, 1, -1], 0.05] as const;
/**
 * Encostado em alguma coisa, de onde o carro está não há conta que feche: antes ele sai um palmo para o lado em que o ar em
 * volta só aumenta, como faria qualquer um. Nulo se não encosta em nada ou se não há para onde.
 */
export function desencostar(t: Turno, c: CarroDoTurno): Trecho | null {
  const { planta: p } = planta(t, c);
  const de = noEixo(c);
  /** Metros de ar em volta; negativo é o quanto a lata já entrou. */
  const ar = (q: Pose): number => {
    for (let f = SOLTO; f > -0.3; f -= 0.01) if (p.livre(p.pousar(q, de.y), f)) return f;
    return -0.3;
  };
  if (ar(de) >= 0) return null;
  for (const metros of UM_PALMO) for (const lado of VOLANTE) {
    const curva = (lado * 0.9) / raioDe(c.ficha);
    const n = Math.ceil(Math.abs(metros) / 0.1);
    const passos = Array.from({ length: n + 1 }, (_, i) => ar(andar(de, curva, (metros * i) / n)));
    if (passos.at(-1)! >= SOLTO - 0.005 && passos.every((f, i) => i === 0 || f >= passos[i - 1]! - 0.011)) return { curva, metros };
  }
  return null;
}

/** Dá para voltar estes metros de ré, em linha reta, sem encostar em ninguém? */
export function cabeRe(t: Turno, c: CarroDoTurno, metros: number): boolean {
  const { planta: p } = planta(t, c);
  const de = noEixo(c);
  return p.folgaEm(Array.from({ length: Math.ceil(metros / 0.2) }, (_, i) => p.pousar(recuar(de, (i + 1) * 0.2), de.y)), 0.1) >= 0.02;
}

/** Onde este carro para na frente da porta, ao lado dos que já estão lá. */
const naPorta = (t: Turno, c: CarroDoTurno): Pose =>
  chegada(c.ficha, [...estranhos.map(({ pos: [x, y, z] }) => ({ x, y, z, rumo: 0 })), ...t.carros.flatMap((o) => (o !== c && o.pose && o.pose.z < 0 ? [o.pose] : []))], t.sitio.frente);

/** O que ele faz agora: primeiro esvazia a faixa, do da frente para trás, e só então leva alguém à porta. */
export function proximo({ pedidos }: Turno): Pedido | null {
  return pedidos.find((p) => p.tipo === 'guardar') ?? pedidos[0] ?? null;
}

/** Quanto ele pensa em cada vaga antes de passar à seguinte: primeiro as fáceis, e só sem nenhuma dessas insiste. */
const INSISTE = [2_500, 12_000, 40_000];
/** Com esta sobra (m) ainda se entra devagar: vale mais que atravessar a rampa atrás de uma vaga folgada. */
const JUSTA = 0.12;
/**
 * Uma vaga vazia em que dá para entrar, de ré ou de frente, e o caminho até ela: antes as do andar em que o carro está e as
 * que não prendem ninguém. `preso` é o carro que se quer tirar, quando este só está na frente dele.
 */
function vagaPara(t: Turno, c: CarroDoTurno, folga = 0.1, preso: CarroDoTurno | null = null): { ate: Pose; trechos: Trecho[] } {
  const ocupadas = new Set(t.carros.filter((o) => o.pose).map((o) => t.onde(o)));
  // quem sai da frente do carro pedido não volta para a frente dele: já no corredor, a vaga de onde saiu também está livre
  const serve = (id: string) => !ocupadas.has(id) && !(preso && vagaDe(id).prende.includes(t.onde(preso)));
  const tranca = ({ id }: { id: string }) => Number(vagaDe(id).prende.some((o) => ocupadas.has(o)));
  const daqui = ({ vaga }: { vaga: Pose }) => Math.abs((vaga.y ?? 0) - (c.pose?.y ?? 0)) < 1.5;
  const lugares = (quais: typeof VAGAS) => quais.flatMap(({ vaga }) => [vaga, { ...vaga, rumo: vaga.rumo + Math.PI }].map((v) => centrado(v, c.ficha)));
  const livres = VAGAS.filter(({ id }) => serve(id)).sort((a, b) => tranca(a) - tranca(b));
  const [perto, longe] = [lugares(livres.filter(daqui)), lugares(livres.filter((v) => !daqui(v)))];
  const tentar = (onde: readonly Pose[], sobra: number, limite: number): { ate: Pose; trechos: Trecho[] } | null => {
    for (const ate of onde) {
      const v = viagem(t, c, ate);
      // subir a rampa de ré custa muita conta, e só vale quando mais nada serviu
      const trechos = ir({ ...v, limite, folga: sobra, por: v.por?.slice(0, limite < INSISTE.at(-1)! ? 1 : 2) });
      if (trechos) return { ate, trechos };
    }
    return null;
  };
  for (const limite of INSISTE) {
    const achou = tentar(perto, folga, limite) ?? (folga > JUSTA ? tentar(perto, JUSTA, limite) : null) ?? tentar(longe, folga, limite);
    if (achou) return achou;
  }
  const { x, z, y } = c.pose!;
  const naEntrada = t.carros.filter((o) => o !== c && o.pose && dentroDo(PATIO, o.pose.x, o.pose.z, 3) && !/^\d+$/.test(t.onde(o))).map((o) => `${o.id} em ${o.pose!.x.toFixed(1)}, ${o.pose!.z.toFixed(1)}`);
  throw new Error(`não coube em vaga nenhuma: ${c.id} (${c.ficha.id}) em ${x.toFixed(1)}, ${z.toFixed(1)}, ${(y ?? 0).toFixed(1)}; livres ${livres.map((v) => v.id).join(' ')}; soltos ${naEntrada.join('; ')}`);
}

export const guardar = (t: Turno, c: CarroDoTurno, folga?: number, preso?: CarroDoTurno | null): Trecho[] => vagaPara(t, c, folga, preso).trechos;

/** Quem está na frente deste carro e precisa sair antes, na ordem. Nulo: não há saída. */
export function naFrente(t: Turno, c: CarroDoTurno): string[] | null {
  const suspeitos = t.carros.filter((o) => o.pose && /^\d+$/.test(t.onde(o)) && vagaDe(t.onde(o)).prende.includes(t.onde(c))).map((o) => o.id);
  // sem ninguém na frente não há o que tirar: se não houver saída, `trazer` é que diz
  if (!suspeitos.length) return [];
  return quemMexer(viagem(t, c, naPorta(t, c)), suspeitos)?.mexer ?? null;
}

/** De frente para a rua, no portão de saída. */
const NA_SAIDA: Pose = { x: SAIDA.x, z: 2.6, rumo: Math.PI };
/**
 * Caminho deste carro até a porta, com `folga` metros entre a lata e o resto. Do pátio ele sai pelo portão de saída, no
 * sentido da rua; pelo de entrada, na cara de quem chega, só se não houver outro jeito.
 */
export function trazer(t: Turno, c: CarroDoTurno, folga?: number): Trecho[] {
  const v = { ...viagem(t, c, naPorta(t, c)), ...(folga !== undefined && { folga }) };
  const noPatio = dentroDo(PATIO, c.pose!.x, c.pose!.z) && c.pose!.z > NA_SAIDA.z + 1;
  const pelaSaida = noPatio ? ir({ ...v, por: (v.por?.length ? v.por : [[]]).map((fila) => [...fila, NA_SAIDA]) }) : null;
  const trechos = pelaSaida ?? ir(v);
  if (!trechos) throw new Error(`não há caminho até a porta para ${c.id} (${c.ficha.id}), de ${t.onde(c)}`);
  return trechos;
}

/** Onde quem chega agora para na faixa de entrega; nulo se ela está cheia. */
function naEntrega(t: Turno, { ficha }: CarroDoTurno): Pose | null {
  const { sitio } = t;
  const parados = t.carros.flatMap((c) => (c.pose ? [{ ficha: c.ficha, pose: c.pose }] : []));
  const lugar = lugarNaFaixa(ateAFaixa(sitio, nascentes(sitio)[0]!), ficha, parados, 0, sitio.frente);
  if (!lugar) return null;
  const s = metros(lugar.caminho);
  const { x, z, rumo } = em(lugar.caminho, s, s.at(-1)!);
  return { x: x + (Math.sin(rumo) * ficha.entreEixos) / 2, z: z + (Math.cos(rumo) * ficha.entreEixos) / 2, rumo };
}

/** Quanto leva cada viagem dele na conta de `provar`, em segundos. */
const VIAGEM = 50;

/**
 * O turno inteiro só no planejador, sem física: quem chega aparece parado na faixa, cada carro vai para a primeira vaga em
 * que cabe e volta para a porta quando o dono pede. Devolve quantas viagens foram, ou estoura dizendo onde não houve saída.
 */
export function provar(t: Turno): number {
  const mundo = { toques: 0 };
  let viagens = 0;
  const passar = (segundos: number): void => {
    for (let s = 0; s < segundos; s++) {
      t.passo(mundo, 1);
      for (const v of t.porVir) {
        const pose = naEntrega(t, v.carro);
        if (!pose) break;
        t.chegou(v);
        v.carro.pose = pose;
        t.largouAChave(v);
      }
      for (const v of t.visitas) if (v.fase === 'naPorta' && t.naPorta(v.carro)) {
        t.entregar(v, 40);
        t.pagar(v);
        t.foiEmbora(v);
      }
    }
  };
  while (!t.acabou) {
    if (t.tempo > 7200) throw new Error(`${t.escala.id}: o turno não acaba`);
    const pedido = proximo(t);
    if (!pedido) {
      passar(1);
      continue;
    }
    const { tipo, visita: v } = pedido;
    const { carro } = v;
    if (tipo === 'guardar') {
      carro.pose = vagaPara(t, carro).ate;
      v.guardado = true;
    } else {
      const mexer = naFrente(t, carro);
      if (!mexer) throw new Error(`${t.escala.id}: ${v.dono} não sai da vaga ${t.onde(carro)}`);
      for (const id of mexer) {
        const c = t.carro(id);
        c.pose = vagaPara(t, c, undefined, carro).ate;
        viagens++;
        passar(VIAGEM);
      }
      trazer(t, carro);
      carro.pose = naPorta(t, carro);
    }
    viagens++;
    passar(VIAGEM);
  }
  return viagens;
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
