import type { CarroDoTurno } from '../src/jogo/turno/frota';
import type { Plantao } from '../src/jogo/turno/plantao';
import type { Visita } from '../src/jogo/turno/visita';
import { ANDAR } from '../src/lugares/restaurante/medidas';
import type { Objeto } from '../src/mapa/objetos';
import { type Pose, noMapa } from '../src/mapa/vaga';
import { type Forma2, distancia, formaDoCarro, vistoDeCima } from '../src/pessoas/mente/plano';
import { type Trecho, andar, recuar } from '../src/planejador/plano';
import { cabeRe, desencostar, guardar, naFrente, proximo, semRumo, trazer, verEstranhos } from './rota-turno';

/*
 * Quem faz o turno no lugar de uma pessoa: diz em que carro entrar agora, onde ficar de pé ao lado dele e por onde levá-lo.
 * As ferramentas empacotam este arquivo e o levam para dentro da página (ferramentas/roteiros-turno.mjs).
 */
export { Olhos } from './olhos';
export { motorista } from './rota-turno';

/** Uma viagem: guardar quem ficou na faixa, levar um carro ao dono ou tirar da frente o que o prende. */
export interface Servico {
  tipo: 'guardar' | 'buscar' | 'tirar';
  /** O carro em que ele entra agora. */
  carro: CarroDoTurno;
  /** Por causa de quem. */
  de: Visita;
}

/** O que fazer agora; nulo enquanto todos jantam e ninguém chega. */
export function servico({ turno, partida }: Plantao): Servico | null {
  verEstranhos(turno, partida.frota.carros);
  const p = proximo(turno);
  if (!p) return null;
  const { tipo, visita: de } = p;
  const [preso] = tipo === 'buscar' ? (naFrente(turno, de.carro) ?? []) : [];
  return preso ? { tipo: 'tirar', carro: turno.carro(preso), de } : { tipo, carro: de.carro, de };
}

/** O caminho do carro em que ele está, de onde quer que o tenha largado, para fazer este serviço. */
export function caminhoDo({ turno, partida }: Plantao, { tipo, carro, de }: Servico): Trecho[] {
  verEstranhos(turno, partida.frota.carros);
  const aqui = (carro.pose = turno.sitio.poseDe(partida.dele));
  const pensar = () => (tipo === 'buscar' ? trazer(turno, carro) : guardar(turno, carro, undefined, tipo === 'tirar' ? de.carro : null));
  const solta = desencostar(turno, carro);
  if (!solta) return pensar();
  const meio = carro.ficha.entreEixos / 2;
  carro.pose = { ...aqui, ...recuar(andar(recuar(aqui, meio), solta.curva, solta.metros), -meio) };
  try {
    return [solta, ...pensar()];
  } finally {
    carro.pose = aqui;
  }
}

/** Com o carro em que ele está, dá para voltar estes metros de ré sem encostar em ninguém? */
export function podeVoltar({ turno, partida }: Plantao, { carro }: Servico, metros: number): boolean {
  verEstranhos(turno, partida.frota.carros);
  carro.pose = turno.sitio.poseDe(partida.dele);
  return cabeRe(turno, carro, metros);
}

/** Entre quem está de pé e a lata deste carro, e o que ele precisa de folga para não ficar dentro de outra coisa, em metros. */
const [AO_LADO, CORPO] = [0.55, 0.34];

/** Onde ficar de pé para entrar neste carro, em coordenadas do mundo e virado para ele: a porta do motorista, se couber alguém ali. */
export function aPeDo({ turno, partida }: Plantao, c: CarroDoTurno): Pose {
  const { sitio } = turno;
  const p = c.pose!;
  const y = p.y ?? 0;
  const noNivel = (de: number, ate: number) => de < y + 1.7 && ate > y + 0.36;
  const parede = ({ nome, forma, pos: [, meio] }: Objeto) => {
    const m = forma.tipo === 'caixa' ? forma.meia[1] : forma.tipo === 'cilindro' ? forma.altura / 2 : 0;
    return nome !== 'laje' && noNivel(meio - m, meio + m);
  };
  const outros = partida.frota.carros.filter((o) => o.identidade.placa !== c.placa).map((o) => [o, sitio.poseDe(o)] as const);
  const formas: Forma2[] = [
    ...semRumo(sitio).fixos.filter(parede).map(vistoDeCima),
    ...outros.filter(([o, q]) => noNivel(q.y ?? 0, (q.y ?? 0) + o.carro.ficha.altura)).map(([o, q]) => formaDoCarro(o.carro.ficha, q.x, q.z, q.rumo)),
  ];
  const { hx, hz } = formaDoCarro(c.ficha, p.x, p.z, p.rumo);
  const [lado, ponta] = [hx + AO_LADO, hz + AO_LADO];
  const lugares = ([[0.3, lado], [0.3, -lado], [-0.6, lado], [-0.6, -lado], [ponta, 0], [-ponta, 0], [ponta, 0.6], [-ponta, 0.6]] as const).map(([frente, esquerda]) => {
    const [x, z] = noMapa(p, frente, esquerda);
    return { x, z, livre: Math.min(9, ...formas.map((f) => distancia(f, x, z).d)) };
  });
  // apertado por todos os lados, o menos apertado: de lá ele entra pela janela
  const { x, z } = lugares.find((l) => l.livre > CORPO) ?? lugares.sort((a, b) => b.livre - a.livre)[0]!;
  return sitio.levar({ x, z, y: y > ANDAR.y / 2 ? y : 0, rumo: Math.atan2(p.x - x, p.z - z) });
}
