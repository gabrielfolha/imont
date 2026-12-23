import { type Quat, rumoDe } from '../fisica/matematica';
import { type ConsultaCidade, dentroDoContorno } from './consulta';

/*
 * Ao abrir o jogo, o lugar salvo do carro (ou do personagem a pé) pode ter ficado dentro de uma parede: a cidade mudou
 * de forma desde a última vez. Nascer preso é pior do que nascer uns metros adiante: aqui se confere o lugar e, só se
 * ele prender, procura-se o lugar livre mais perto. Estacionar na calçada, no posto ou numa vaga é direito do jogador.
 * Conta pura, sem tela nem física: serve em teste.
 */

/** Um carro parado na rua: onde está e para onde olha. */
export interface CarroNoLugar {
  x: number;
  z: number;
  rumo: number;
}

export interface Lugar {
  x: number;
  z: number;
  rumo: number;
  /** O lugar pedido estava ocupado e este é outro. */
  mudou: boolean;
}

/**
 * Os pontos do carro que têm de estar no asfalto, do meio para a frente e para o lado, em metros. Menores que o carro
 * de propósito: quem estacionou rente à guia fica com a roda a um palmo dela, e não pode ser tirado dali por isso.
 */
const MEIO = { frente: 1.8, lado: 0.6 };
/** Até onde se procura, e de quanto em quanto. */
const [ALCANCE, PASSO] = [70, 2.5];

/** Do objeto parado da cidade (posição e giro) para o que esta conta usa. */
export const carroNoLugar = (o: { pos: readonly [number, number, number]; rot: Quat }): CarroNoLugar => ({ x: o.pos[0], z: o.pos[2], rumo: rumoDe(o.rot) });

/** Três rodelas ao longo do carro: bastam para saber se dois se tocam. */
const rodelas = (c: CarroNoLugar): [number, number][] => [-1.4, 0, 1.4].map((d): [number, number] => [c.x + Math.sin(c.rumo) * d, c.z + Math.cos(c.rumo) * d]);

/** Dentro de um lote reservado (restaurante, casa), com folga: ali quem sabe o que cabe é o próprio lote. */
function noLote(mapas: ConsultaCidade, x: number, z: number): boolean {
  for (const l of Object.values(mapas.lotes)) {
    if (!l) continue;
    const [sen, cos] = [Math.sin(l.rumo), Math.cos(l.rumo)];
    const [u, v] = [(x - l.x) * cos - (z - l.z) * sen, (x - l.x) * sen + (z - l.z) * cos];
    if (Math.abs(u) < l.frente / 2 + 2 && v > -3 && v < l.fundo + 2) return true;
  }
  return false;
}

const emPredio = (mapas: ConsultaCidade, x: number, z: number): boolean => mapas.prediosPerto(x, z, 1).some((p) => dentroDoContorno(x, z, p.contorno));

/** O carro cabe ali? O miolo dele em cima do asfalto e fora de prédio, e a lataria sem tocar carro parado. */
export function carroCabe(mapas: ConsultaCidade, parados: readonly CarroNoLugar[], c: CarroNoLugar): boolean {
  const [fx, fz] = [Math.sin(c.rumo), Math.cos(c.rumo)];
  for (const [a, b] of [[0, 0], [1, 1], [1, -1], [-1, 1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
    // a esquerda de quem olha em (fx, fz) é (fz, -fx)
    const [x, z] = [c.x + fx * a * MEIO.frente + fz * b * MEIO.lado, c.z + fz * a * MEIO.frente - fx * b * MEIO.lado];
    if (mapas.ruaPerto(x, z)?.onde !== 'pista' || emPredio(mapas, x, z)) return false;
  }
  const minhas = rodelas(c);
  for (const o of parados) {
    if (Math.hypot(o.x - c.x, o.z - c.z) > 7) continue;
    for (const [px, pz] of rodelas(o)) if (minhas.some(([x, z]) => Math.hypot(x - px, z - pz) < 2.05)) return false;
  }
  return true;
}

/**
 * Onde pôr o carro ao abrir. É um jogo de estacionar: o jogador para onde quiser (calçada, frente de garagem, posto,
 * pátio, grama, a vaga de um carro parado, que então não nasce) e reabre com o carro exatamente ali, no mesmo ângulo.
 * O lugar salvo só não vale quando o carro ficaria preso, com o miolo dele dentro do contorno de um prédio ou de um
 * terreno murado (a cidade mudou de forma). Só aí se procura a faixa livre mais perto. Dentro de um lote reservado
 * nada muda. Os carros parados só contam para escolher o lugar novo, nunca para condenar o salvo.
 */
export function lugarDoCarro(mapas: ConsultaCidade, parados: readonly CarroNoLugar[], quer: CarroNoLugar): Lugar {
  if (noLote(mapas, quer.x, quer.z) || !rodelas(quer).some(([x, z]) => emPredio(mapas, x, z))) return { ...quer, mudou: false };
  return lugarNovoDoCarro(mapas, parados, quer) ?? { ...quer, mudou: false };
}

/**
 * O ponto de faixa livre mais perto de `quer`, já virado no sentido em que se anda ali: em cima do asfalto, fora de
 * prédio e sem tocar carro parado. Nulo se não há nenhum a até 70 m. Serve também quando o lugar salvo não tem chão.
 */
export function lugarNovoDoCarro(mapas: ConsultaCidade, parados: readonly CarroNoLugar[], quer: CarroNoLugar): Lugar | null {
  let melhor: (CarroNoLugar & { longe: number }) | null = null;
  for (let dz = -ALCANCE; dz <= ALCANCE; dz += PASSO) {
    for (let dx = -ALCANCE; dx <= ALCANCE; dx += PASSO) {
      const longe = Math.hypot(dx, dz);
      if (longe > ALCANCE || (melhor && longe >= melhor.longe + 8)) continue;
      const r = mapas.ruaPerto(quer.x + dx, quer.z + dz, (v) => v.tipo !== 'servico');
      if (!r || r.distancia > PASSO) continue;
      const via = r.via;
      // longe das pontas da peça: perto do cruzamento a forma é a que mais muda
      if (r.s < via.estacoes[0]!.s + 6 || r.s > via.estacoes.at(-1)!.s - 6) continue;
      // no meio da faixa da direita de quem segue as estações; se ali não cabe (rua estreita com carro parado dos dois
      // lados), mais para o meio, até o eixo; na mão única, o meio da pista
      const faixa = via.maoUnica ? 0 : Math.min(via.g - 1.3, 1.7);
      for (const fora of faixa > 0 ? [faixa, faixa / 2, 0] : [0]) {
        const lugar = { x: r.x - Math.cos(r.rumo) * fora, z: r.z + Math.sin(r.rumo) * fora, rumo: r.rumo };
        const d = Math.hypot(lugar.x - quer.x, lugar.z - quer.z);
        if (melhor && d >= melhor.longe) break;
        if (!carroCabe(mapas, parados, lugar)) continue;
        melhor = { ...lugar, longe: d };
        break;
      }
    }
  }
  return melhor ? { x: melhor.x, z: melhor.z, rumo: melhor.rumo, mudou: true } : null;
}

/**
 * Onde pôr o personagem a pé ao abrir: o lugar salvo, se não caiu dentro de um prédio nem em cima de um carro parado;
 * senão, o ponto livre mais perto, em volta. Dentro de um lote reservado nada muda.
 */
export function lugarDaPessoa(mapas: ConsultaCidade, parados: readonly CarroNoLugar[], quer: CarroNoLugar): Lugar {
  if (noLote(mapas, quer.x, quer.z)) return { ...quer, mudou: false };
  const livre = (x: number, z: number) => !emPredio(mapas, x, z) && !parados.some((o) => Math.hypot(o.x - x, o.z - z) < 6 && rodelas(o).some(([px, pz]) => Math.hypot(px - x, pz - z) < 1.5));
  if (livre(quer.x, quer.z)) return { ...quer, mudou: false };
  for (let raio = 0.75; raio <= 20; raio += 0.75) {
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2;
      const [x, z] = [quer.x + Math.sin(a) * raio, quer.z + Math.cos(a) * raio];
      // de pé no chão de rua ou de calçada, não no meio de um quintal murado
      if (livre(x, z) && mapas.ruaPerto(x, z)?.onde !== 'fora' && mapas.ruaPerto(x, z) !== null) return { x, z, rumo: quer.rumo, mudou: true };
    }
  }
  return { ...quer, mudou: false };
}
