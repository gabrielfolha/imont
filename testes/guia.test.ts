import { beforeAll, describe, expect, it } from 'vitest';
import { carros } from '../src/carros';
import type { Jolt } from '../src/fisica/jolt';
import { DT, NADA, dirigir, jolt, novaPartida } from './apoio';

let J: Jolt;
beforeAll(async () => void (J = await jolt()));

/** Dirige com o piloto e anota a sequência de instruções que o jogador veria. */
function sequencia(ficha: (typeof carros)[number]['ficha'], missao: number) {
  const p = novaPartida(J, ficha);
  const vistas: { etapa: number; texto: string }[] = [];
  dirigir(p, missao, 120, () => {
    if (p.resultado) return;
    const { etapa } = p.instrucao;
    const texto = p.instrucao.texto.replace(/\d+(,\d)? (c?m)$/, 'tanto');
    if (vistas.at(-1)?.texto !== texto) vistas.push({ etapa, texto });
  });
  p.destruir();
  return vistas;
}

describe.each(carros.map((c) => [c.ficha.id, c.ficha] as const))('guia por etapas, %s', (id, ficha) => {
  it.each([0, 1, 2])('missão %i: segue a ordem da manobra e termina no freio de mão', (i) => {
    const v = sequencia(ficha, i);
    console.log(`${id} ${i}\n  ${v.map((x) => `${x.etapa} ${x.texto}`).join('\n  ')}`);
    expect(v[0]!.etapa).toBe(1);
    expect(v.at(-1)!.texto).toContain('freio de mão');
    // quem dirige certo nunca vê a etapa voltar nem ouve que errou
    expect(v.every((x, k) => k === 0 || x.etapa >= v[k - 1]!.etapa)).toBe(true);
    expect(v.filter((x) => /Passou|errado|demais|Ainda não/.test(x.texto))).toEqual([]);
    expect(v.length).toBeLessThan(16);
  });
});

describe('guia quando o jogador erra', () => {
  it('ré cedo demais pede para seguir; vaga torta diz quanto falta', async () => {
    const p = novaPartida(J);
    p.cambio.alternarRe(0);
    for (let t = 0; t < 0.4; t += DT) p.avancar(DT, () => ({ ...NADA, tras: 0.3 }));
    expect(p.instrucao.texto).toContain('mais para a frente');
    const { vaga } = p.missao;
    const f = p.carro.foto();
    const a = 0.17;
    // mais à frente que isto o bico entra no carro vizinho, e a batida gira os dois
    p.carro.colocar([vaga.x0 + 1.2, f.pos[1], (vaga.z0 + vaga.z1) / 2 + 0.55], [0, Math.sin(a / 2), 0, Math.cos(a / 2)]);
    for (let t = 0; t < 0.1; t += DT) p.avancar(DT, () => NADA);
    expect(`${p.instrucao.texto} ${p.instrucao.nota}`).toMatch(/\d+ cm para o meio-fio.*Torto \d+°/);
    p.destruir();
  });
});
