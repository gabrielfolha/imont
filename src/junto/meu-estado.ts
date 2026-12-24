import type { Carro } from '../fisica/carro';
import { type V3, cruz, soma, sub } from '../fisica/matematica';
import type { Setas } from '../jogo/setas';
import type { APe } from '../pessoas/a-pe';
import type { Passeio } from '../real/passeio';
import { type EstadoDaPessoa, type EstadoDoCarro, LUZ } from './mensagens';

const v3 = (v: { GetX(): number; GetY(): number; GetZ(): number }): V3 => [v.GetX(), v.GetY(), v.GetZ()];

function luzesDe(carro: Carro, setas: Setas, re: boolean, dirigindo: boolean, farolAlto: boolean): number {
  const { freio, freioMao, marcha } = carro.pedais;
  const bits: [boolean, number][] = [
    [dirigindo, LUZ.dirigindo], [dirigindo && freio > 0.03, LUZ.freio], [dirigindo && re, LUZ.re], [setas.luz('esquerda'), LUZ.acesaE], [setas.luz('direita'), LUZ.acesaD],
    [setas.indica('esquerda'), LUZ.ladoE], [setas.indica('direita'), LUZ.ladoD], [farolAlto, LUZ.farolAlto], [dirigindo && carro.ligado, LUZ.ligado], [freio > 0.2 || freioMao > 0.4 || marcha === 'P', LUZ.preso],
  ];
  return bits.reduce((s, [sim, bit]) => s | (sim ? bit : 0), 0);
}

/** O carro em que estou, ou de que acabei de sair, como os outros precisam dele. Com o jogo em pausa ele está parado. */
export function meuCarro(p: Pick<Passeio, 'carro' | 'setas' | 'cambio' | 'foto' | 'dirigindo'>, t: number, andando = true, farolAlto = false): EstadoDoCarro {
  const { carro, setas } = p;
  const { pos, rot, rodas } = p.foto();
  const { corpo } = carro;
  const giro = v3(corpo.GetAngularVelocity());
  // a velocidade do meio do entre-eixos, e não a do centro de massa
  const vel = soma(v3(corpo.GetLinearVelocity()), cruz(giro, sub(v3(corpo.GetPosition()), v3(corpo.GetCenterOfMassPosition()))));
  const [de, dd, te, td] = carro.rodas as unknown as readonly { omega: number }[];
  const nada: V3 = [0, 0, 0];
  return {
    tipo: 'carro', t, pos, rot, vel: andando ? vel : nada, giro: andando ? giro : nada,
    volante: carro.pedais.volante, rodas: andando ? [(de!.omega + dd!.omega) / 2, (te!.omega + td!.omega) / 2] : [0, 0],
    subidas: [rodas[0].subida, rodas[1].subida, rodas[2].subida, rodas[3].subida],
    luzes: luzesDe(carro, setas, p.cambio.marcha === 'R', p.dirigindo, farolAlto), rpm: p.dirigindo && carro.ligado ? carro.trem.rpm : 0,
  };
}

/** O que o meu corpo faz agora, a pé ou passando pela porta. `carona` é o número de quem me leva, `olhar` para onde a câmera aponta, e `noPredio` se passei por uma porta. */
export function euMesmo({ quem }: Pick<APe, 'quem'>, t: number, andando = true, carona: number | null = null, olhar: number | null = null, noPredio = false): EstadoDaPessoa {
  const { x, y, z, rumo, vx, vz } = quem.andante.corpo;
  const { modo } = quem;
  return {
    tipo: 'pessoa', t, pos: [x, y, z], rumo: Math.atan2(Math.sin(rumo), Math.cos(rumo)), vx: andando ? vx : 0, vz: andando ? vz : 0,
    modo: modo === 'indo' ? 'aPe' : modo, porta: quem.porta.passandoPor ?? quem.porta.banco, carona, olhar, noPredio,
    olha: quem.animador.encara?.h ?? 0, abre: quem.animador.fazendo === 'porta',
  };
}
