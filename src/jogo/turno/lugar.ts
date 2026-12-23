import type { FichaCarro } from '../../carros';
import { contorno, pontas } from '../../fisica/forma';
import { type Frente, NA_PITANGUEIRA } from '../../lugares/restaurante/frente';
import { ANDAR, LOTE, PORTA, PORTA_DO_PATIO, PORTOES, QUADRO, RAMPA, SALAO } from '../../lugares/restaurante/medidas';
import { alturaRampa } from '../../lugares/restaurante/pedaco';
import { VAGAS, type VagaMarcada } from '../../lugares/restaurante/vagas';
import type { Vaga as Retangulo } from '../../mapa/missoes';
import { type Pose, visto } from '../../mapa/vaga';
import { noMapa } from '../arredores';

/** Trecho da rua, junto à calçada do restaurante, onde o cliente entra e sai do carro. */
export const embarque = ({ guia }: Frente): Retangulo => ({ x0: PORTA.x - 6.6, x1: PORTA.x + 6, z0: -guia - 3.6, z1: 0.8 - guia });
export const PATIO: Retangulo = { x0: LOTE.x0, x1: LOTE.x1, z0: LOTE.z0, z1: LOTE.z1 };
/** Onde se entrega um carro na frente da porta, na ordem em que se tenta. */
const CHEGADAS = [PORTA.x, PORTA.x - 6.4, PORTA.x + 5.4];

export const dentroDo = (r: Retangulo, x: number, z: number, folga = 0) => x > r.x0 - folga && x < r.x1 + folga && z > r.z0 - folga && z < r.z1 + folga;
export const noAlto = (y: number | undefined): boolean => (y ?? 0) > ANDAR.y - 0.5;

export const cantosDo = (f: FichaCarro, p: Pose) => noMapa(contorno(f), p.x, p.z, p.rumo);
export const inteiroNoPatio = (f: FichaCarro, p: Pose): boolean => cantosDo(f, p).every(([x, z]) => dentroDo(PATIO, x, z, 0.05));
export const naRampa = (p: Pose): boolean => p.z > RAMPA.z0 && p.x > RAMPA.x1 - 1 && p.x < RAMPA.x0 + 2 && (p.y ?? 0) < ANDAR.y + 0.2 && !(p.x > RAMPA.boca && noAlto(p.y));
export const noEmbarque = (p: Pose, frente: Frente): boolean => dentroDo(embarque(frente), p.x, p.z);
/** Metros de rua entre a lataria e a guia do restaurante. */
export const daGuia = (f: FichaCarro, p: Pose, { guia }: Frente): number => -guia - Math.max(...cantosDo(f, p).map(([, z]) => z));

/** A vaga em que o carro ficou, se ficou em alguma. */
export function vagaEm(f: FichaCarro, p: Pose): VagaMarcada | null {
  const { frente, traseira } = pontas(f);
  const d = (frente + traseira) / 2;
  const [x, z] = [p.x + Math.sin(p.rumo) * d, p.z + Math.cos(p.rumo) * d];
  return VAGAS.find(({ vaga }) => {
    if (noAlto(vaga.y) !== noAlto(p.y)) return false;
    const v = visto(vaga, x, z);
    return Math.abs(v.frente) < vaga.comprimento * 0.3 && Math.abs(v.esquerda) < vaga.largura * 0.36;
  }) ?? null;
}

/** As vagas sem carro nenhum, nem torto: `carros` são os meios de cada um, no restaurante. */
export const vagasLivres = (carros: readonly Pose[]): VagaMarcada[] =>
  VAGAS.filter(({ vaga }) => !carros.some((p) => {
    if (noAlto(vaga.y) !== noAlto(p.y)) return false;
    const v = visto(vaga, p.x, p.z);
    return Math.abs(v.frente) < vaga.comprimento / 2 && Math.abs(v.esquerda) < vaga.largura / 2;
  }));

/** Como o quadro de chaves diz onde o carro está. */
export function ondeEsta(f: FichaCarro, p: Pose): string {
  const v = vagaEm(f, p);
  if (v) return v.id;
  if (!dentroDo(PATIO, p.x, p.z)) return 'rua';
  return noAlto(p.y) ? 'solto em cima' : 'solto embaixo';
}

/** O primeiro lugar livre na frente da porta, encostado na guia, para um carro que vai ser entregue. */
export function chegada(f: FichaCarro, outros: readonly Pose[], { guia }: Frente = NA_PITANGUEIRA): Pose {
  const z = -guia - 0.35 - f.largura / 2;
  const x = CHEGADAS.find((c) => outros.every((o) => (o.y ?? 0) > 1 || Math.hypot(o.x - c, o.z - z) > 5.6)) ?? CHEGADAS.at(-1)!;
  return { x, z, rumo: Math.PI / 2 };
}

/** O quadro de chaves fica na calçada, ao lado da porta. Daqui o manobrista vê o cliente e a rua. */
export const NO_QUADRO: Pose = { x: QUADRO.x, z: -1.3, rumo: -Math.PI / 2 - 0.2 };
/** Onde ele recebe quem chega: do lado de dentro do portão, na beira da faixa de entrega, de frente para a rua. */
export const RECEBENDO: Pose = { x: 10.9, z: 6.4, rumo: Math.PI + 0.3 };
/** Quem está a pé aqui alcança as chaves. */
export const pertoDoQuadro = (x: number, z: number): boolean => Math.hypot(x - NO_QUADRO.x, z - NO_QUADRO.z) < 1.4;
/** Onde cada um espera na calçada, contado do meio da porta: perto dela, sem ficar na frente de quem sai. */
const ESPERAM = [1.3, -1.4, 2.4, -2.5, -3.6, 3.4];
/** Por onde os clientes entram e saem, e onde esperam o carro. Quem chega entra pela porta do pátio; quem vai embora sai pela da frente. */
export const fachada = ({ guia }: Frente) => ({
  dentro: [PORTA.x, 0.9], fora: [PORTA.x, -0.75], rumo: Math.PI,
  esperas: ESPERAM.map((d) => [PORTA.x + d, 0.7 - guia] as const),
  doPatio: { dentro: [SALAO.x1 - 0.9, PORTA_DO_PATIO.z], fora: [SALAO.x1 + 0.6, PORTA_DO_PATIO.z] },
}) as const;
/** O corredor entre a faixa de entrega e as vagas A, por trás de quem está nela e o canto do salão. */
const [CORREDOR, POR_TRAS, NO_CANTO, NA_PAREDE] = [10.75, 13.6, 13.1, 6.36];
/**
 * Por onde vai a pé até a porta de lado do salão quem parou longe dela, e o ponto em frente a ela não vem. Vazio para quem
 * está na faixa. Com um carro parado diante da porta (`tapada`), dá a volta por trás da fila.
 */
export function ateAPorta(x: number, z: number, tapada: boolean): (readonly [number, number])[] {
  const volta = [[NA_PAREDE - 0.25, NO_CANTO], [NA_PAREDE, 10.4]] as const;
  if (x < SALAO.x1 && z > SALAO.z1) return [[x, 14.2], ...volta];
  if (x < CORREDOR + 0.8) return [];
  if (!tapada && z < POR_TRAS) return [[CORREDOR, z], [CORREDOR, PORTA_DO_PATIO.z]];
  return [[CORREDOR, z], [CORREDOR - 0.1, POR_TRAS], ...volta];
}
/** A calçada em frente à porta. */
export const PORTA_DA_CASA: Pose = { x: PORTA.x, z: -1.2, rumo: Math.PI };
export const ENTRADA: Pose = { x: (PORTOES.entrada.x0 + PORTOES.entrada.x1) / 2, z: 1.6, rumo: 0 };
export const SAIDA: Pose = { x: (PORTOES.saida.x0 + PORTOES.saida.x1) / 2, z: 1.6, rumo: 0 };
/** O corredor do andar de cima, em frente à chegada da rampa e na outra ponta. */
export const ALTO: Pose = { x: -13.2, z: 18, rumo: 0, y: ANDAR.y };

const MEIO_DA_RAMPA = { x: -2, z: (RAMPA.z0 + RAMPA.z1) / 2 };
/** O corredor do portão de entrada, que dá no pé da rampa. */
const ANTES_DA_RAMPA = { x: ENTRADA.x, z: 14 };
/** Por onde passa quem troca de andar, de frente e de ré: o corredor da entrada e o meio da rampa. Vazio para quem fica no mesmo. */
export function pelaRampa(de: Pose, ate: Pose): Pose[][] {
  if (noAlto(de.y) === noAlto(ate.y)) return [];
  const y = alturaRampa(MEIO_DA_RAMPA.x);
  const [subindo, descendo] = [-Math.PI / 2, Math.PI / 2].map((rumo) => [{ ...ANTES_DA_RAMPA, rumo: rumo + Math.PI / 2 }, { ...MEIO_DA_RAMPA, y, rumo }]) as [Pose[], Pose[]];
  return noAlto(ate.y) ? [subindo, descendo] : [descendo.reverse(), subindo.reverse()];
}
