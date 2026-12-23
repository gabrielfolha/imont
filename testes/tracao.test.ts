import { beforeAll, describe, expect, it } from 'vitest';
import { type FichaCarro, hatch91 } from '../src/carros';
import { geometriaDirecao } from '../src/fisica/direcao';
import type { Jolt } from '../src/fisica/jolt';
import { rumoDe } from '../src/fisica/matematica';
import { Ensaio, jolt, planoInclinado } from './apoio';

let J: Jolt;
beforeAll(async () => void (J = await jolt()));

const traseira: FichaCarro = { ...hatch91, tracao: 'traseira' };
const giroSobrando = (e: Ensaio, i: number) => Math.abs(e.carro.rodas[i]!.omega) * hatch91.raioRoda - Math.abs(e.carro.velocidade);

describe('tração', () => {
  it.each([[hatch91, 0, 2], [traseira, 2, 0]] as const)('a força vai só para as rodas motrizes (%#)', (ficha, motriz, livre) => {
    // na lama a roda que recebe motor patina; a outra só acompanha o chão
    const e = new Ensaio(J, planoInclinado(0), [], undefined, undefined, ficha);
    e.carro.pisoEm = () => 'lama';
    e.rodar(0.8, { marcha: 'D', acelerador: 1 });
    expect(giroSobrando(e, motriz)).toBeGreaterThan(1.5);
    expect(Math.abs(giroSobrando(e, livre))).toBeLessThan(0.1);
    e.fim();
  });

  it('subida escorregadia: a traseira empurra com peso em cima, a dianteira patina e fica', () => {
    const sobe = (ficha: FichaCarro) => {
      const e = Ensaio.naLadeira(J, 0.18, ficha);
      e.carro.pisoEm = () => 'pedra';
      e.carro.molhadoEm = () => 1;
      e.rodar(1, { marcha: 'D', freio: 1 });
      const z = e.carro.foto().pos[2];
      e.rodar(4, { freio: 0, acelerador: 0.55 });
      const andou = e.carro.foto().pos[2] - z;
      e.fim();
      return andou;
    };
    // mesmo carro com o peso atrás, como nos de motor traseiro
    const atras: FichaCarro = { ...traseira, pesoDianteiro: 0.4 };
    const [d, t] = [sobe(hatch91), sobe(atras)];
    console.log(`subida de 18% na pedra molhada em 4 s: dianteira ${d.toFixed(2)} m, traseira com peso atrás ${t.toFixed(2)} m`);
    expect(t).toBeGreaterThan(d + 0.5);
  });

  it('arrancada com volante virado: a traseira gira mais o carro, a dianteira abre a curva', () => {
    const virou = (ficha: FichaCarro) => {
      const e = new Ensaio(J, planoInclinado(0), [], undefined, undefined, ficha);
      e.carro.pisoEm = () => 'terra';
      e.rodar(0.5, { marcha: 'P', volante: 0.7 });
      let total = 0;
      let antes = rumoDe(e.carro.foto().rot);
      let metros = 0;
      e.rodar(3, { marcha: 'D', acelerador: 1 }, () => {
        const r = rumoDe(e.carro.foto().rot);
        total += Math.atan2(Math.sin(r - antes), Math.cos(r - antes));
        antes = r;
        metros += Math.abs(e.carro.velocidade) / 240;
      });
      e.fim();
      return (total * 180) / Math.PI / metros;
    };
    const [d, t] = [virou(hatch91), virou(traseira)];
    // quanto o carro viraria por metro se os pneus não escorregassem nada
    const ideal = (Math.tan(0.7 * geometriaDirecao(hatch91).estercoMaximo) / hatch91.entreEixos) * (180 / Math.PI);
    console.log(`arrancada virada: dianteira ${d.toFixed(1)}, sem escorregar ${ideal.toFixed(1)}, traseira ${t.toFixed(1)} graus/m`);
    expect(d).toBeLessThan(ideal * 0.97);
    expect(t).toBeGreaterThan(ideal);
  });
});

describe('frear na curva', () => {
  /** Raio da trajetória e peso na dianteira logo depois de pisar, a 33 km/h com meio volante. */
  const frearVirando = (freio: number) => {
    const e = new Ensaio(J, planoInclinado(0));
    e.rodar(0.5, { marcha: 'D' });
    while (e.carro.velocidade < 33 / 3.6) e.rodar(1 / 240, { acelerador: 0.8 });
    e.rodar(0.6, { acelerador: 0.25, volante: 0.35 });
    e.rodar(0.15, { freio, acelerador: 0.25 * Number(freio === 0) });
    const sentido = () => Math.atan2(e.carro.corpo.GetLinearVelocity().GetX(), e.carro.corpo.GetLinearVelocity().GetZ());
    const s0 = sentido();
    let metros = 0;
    let peso = 0;
    e.rodar(0.3, {}, () => {
      metros += e.carro.velocidade / 240;
      peso = Math.max(peso, (e.carro.rodas[0]!.carga + e.carro.rodas[1]!.carga) / (hatch91.massa * 9.81));
    });
    const giro = Math.abs(e.carro.corpo.GetAngularVelocity().GetY());
    e.fim();
    return { raio: metros / (sentido() - s0), peso, giro };
  };

  it('peso vai para a frente, freada leve não abre, exagero abre a curva sem rodar', () => {
    const [nada, leve, fundo] = [frearVirando(0), frearVirando(0.35), frearVirando(1)];
    console.log(`curva a 33 km/h: raio sem freio ${nada.raio.toFixed(1)} m, leve ${leve.raio.toFixed(1)} m, pé no fundo ${fundo.raio.toFixed(1)} m; peso na frente ${(nada.peso * 100).toFixed(0)}% / ${(leve.peso * 100).toFixed(0)}% / ${(fundo.peso * 100).toFixed(0)}%`);
    expect(leve.peso).toBeGreaterThan(nada.peso + 0.04);
    expect(fundo.peso).toBeGreaterThan(leve.peso + 0.08);
    expect(leve.raio).toBeLessThan(nada.raio * 1.1);
    expect(fundo.raio).toBeGreaterThan(nada.raio * 1.5);
    expect(fundo.giro).toBeLessThan(1);
  });
});
