import { describe, expect, it } from 'vitest';
import { hatch91 as ficha } from '../src/carros';
import type { FotoCarro } from '../src/fisica/carro';
import { geometriaDirecao } from '../src/fisica/direcao';
import { meiaLargura, pontas } from '../src/fisica/forma';
import { Sonda } from '../src/jogo/arredores';
import { type Objeto, SEM_GIRO } from '../src/mapa/objetos';
import { RUA } from '../src/mapa/rua';
import { mapaDe } from '../src/lugares/mapas';

const { frente, traseira } = pontas(ficha);
/** O mais largo que a lataria tem de frente para um muro de 1 m no meio do carro. */
const lado = Math.max(...[-0.5, 0, 0.5].map((z) => meiaLargura(ficha, z)));
const caixa = (x: number, z: number, mx = 0.5, mz = 0.5): Objeto => ({ nome: 'muro', forma: { tipo: 'caixa', meia: [mx, 1, mz] }, pos: [x, 1, z], rot: SEM_GIRO });
const em = (x: number, z: number, rumo = 0) => ({ pos: [x, 0, z], rot: [0, Math.sin(rumo / 2), 0, Math.cos(rumo / 2)], rodas: [] }) as unknown as FotoCarro;

describe('sonda: o espaço em volta do carro', () => {
  it('mede o vão de cada lado, também com o carro virado', () => {
    const s = new Sonda([caixa(0, frente + 1.2 + 0.5), caixa(0, traseira - 0.4 - 0.5), caixa(lado + 0.25 + 0.5, 0)], ficha, () => 0);
    const a = s.medir(em(0, 0));
    expect(a.vaos.frente!.distancia).toBeCloseTo(1.2, 3);
    expect(a.vaos.tras!.distancia).toBeCloseTo(0.4, 3);
    expect(a.vaos.esquerda!.distancia).toBeCloseTo(0.25, 3);
    expect(a.vaos.direita).toBeNull();
    // de costas para a mesma cena, tudo troca de lado
    const b = s.medir(em(0, 0, Math.PI));
    expect(b.vaos.direita!.distancia).toBeCloseTo(0.25, 3);
    expect(b.vaos.frente!.distancia).toBeCloseTo(0.4 - traseira - frente, 3);
  });

  it('acha a guia pelo degrau do chão e não confunde com a ladeira nem com a guia rebaixada', () => {
    const s = new Sonda([], ficha, mapaDe('jabuticabas').altura);
    const pneu = (ficha.bitolaTraseira + ficha.larguraPneu) / 2;
    expect(s.medir(em(-RUA.meiaLargura + 0.3 + pneu, 8)).guia.direita!).toBeCloseTo(0.3, 1);
    expect(s.medir(em(-RUA.meiaLargura + 0.3 + pneu, 55)).guia.direita!).toBeCloseTo(0.3, 1);
    expect(s.medir(em(-RUA.meiaLargura + 0.3 + pneu, 8)).guia.esquerda).toBeNull();
    expect(s.medir(em(0, 50, 0.7)).guia).toEqual({ esquerda: null, direita: null });
    expect(s.medir(em(-RUA.meiaLargura + 0.3 + pneu, -14)).guia.direita).toBeNull();
  });

  it('prevê o arco do volante e quanto falta para bater', () => {
    const s = new Sonda([caixa(0, traseira - 1 - 0.5, 3)], ficha, () => 0);
    const a = s.medir(em(0, 0));
    expect(s.ateBater(a, -1, 0)!).toBeCloseTo(1, 1);
    expect(s.ateBater(a, 1, 0)).toBeNull();
    // um quarto de volta para a esquerda: o eixo de trás vai parar a um raio de distância
    const raio = geometriaDirecao(ficha).raioMinimo;
    const p = s.pose((raio * Math.PI) / 2, 1);
    expect(p.x).toBeCloseTo(raio, 3);
    expect(p.z).toBeCloseTo(raio - ficha.entreEixos / 2, 3);
    // de ré com o volante para a direita, a traseira vai para a direita e a frente abre para a esquerda
    const re = s.pose(-1, -1);
    expect(s.levar(re, [0, traseira])[0]).toBeLessThan(0);
    expect(s.levar(re, [0, frente])[0]).toBeGreaterThan(0);
  });
});
