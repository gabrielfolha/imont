import { describe, expect, it } from 'vitest';
import { Ensaio, TOCADAS } from '../src/historia/ensaio';
import { FINAIS_GERADOS } from '../src/historia/falas/geradas';
import { Gerador, idGerada, numeroDe, receita } from '../src/historia/gerador';
import { MISSOES } from '../src/historia/missoes';
import { cidadeDaHistoria } from './apoio-historia';
import { conferir } from './conferir-missao';

/** Com as quinze escritas à mão, fecha a conta de cem. */
const QUANTAS = 100 - MISSOES.length;
const cidade = cidadeDaHistoria();
const gerador = new Gerador(cidade);

describe('missões por regra', () => {
  it('as 85 que completam cem saem com prova: o piloto calmo termina bem e o carro cabe na vaga', () => {
    const t0 = performance.now();
    const niveis: Record<number, number> = {};
    let [vagas, manobras, piorMs, refeitas] = [0, 0, 0, 0];
    for (let n = 1; n <= QUANTAS; n++) {
      const t = performance.now();
      const { missao, prova, tentativa } = gerador.gerar(n);
      piorMs = Math.max(piorMs, performance.now() - t);
      niveis[missao.dificuldade] = (niveis[missao.dificuldade] ?? 0) + 1;
      if (tentativa) refeitas++;
      expect(conferir(missao), missao.id).toEqual([]);
      expect(missao.finais[prova.final]!.nota, missao.id).toBeGreaterThanOrEqual(2);
      expect(prova.metros, missao.id).toBeGreaterThan(150);
      expect(prova.segundos, missao.id).toBeLessThan(600);
      if (prova.manobras !== null) {
        vagas++;
        manobras += prova.manobras;
      }
    }
    console.log(`${QUANTAS} geradas em ${(performance.now() - t0).toFixed(0)} ms (a pior em ${piorMs.toFixed(0)} ms), ${refeitas} sorteadas de novo; por dificuldade ${JSON.stringify(niveis)}; ${vagas} com vaga apertada, ${(manobras / vagas).toFixed(1)} trocas de sentido em média`);
    expect(Object.keys(niveis)).toHaveLength(5);
  });

  it('dirigir mal muda o final em todas', () => {
    for (let n = 1; n <= QUANTAS; n++) {
      const { missao } = gerador.gerar(n);
      const e = new Ensaio(cidade, () => missao, { tocada: TOCADAS.bruta, abastece: true, em: cidade.marco('restaurante') });
      expect(e.jogar(missao.id, 700)?.final.nota ?? 0, `${missao.id} ${missao.nome}`).toBeLessThanOrEqual(1);
    }
  });

  it('o mesmo número dá sempre a mesma missão, e outra cidade carregada igual também', () => {
    for (const n of [1, 13, 48, 85]) expect(new Gerador(cidade).gerar(n)).toEqual(gerador.gerar(n));
    expect(gerador.porId('g-13')!.id).toBe('g-13');
    for (const id of ['g-0', 'g-', 'g-1x', 'ovos-na-sacola', 'g--3']) expect(numeroDe(id)).toBeNull();
    expect(numeroDe(idGerada(7))).toBe(7);
  });

  it('vizinhas nunca repetem o tipo, o problema nem o temperamento, e a combinação demora a voltar', () => {
    const vistas = new Set<string>();
    for (let n = 1; n <= 315; n++) {
      const [a, b] = [receita(n), receita(n + 1)];
      expect(a.tipo).not.toBe(b.tipo);
      expect(a.problema).not.toBe(b.problema);
      expect(a.temperamento).not.toBe(b.temperamento);
      vistas.add(`${a.tipo} ${a.problema} ${a.temperamento}`);
    }
    expect(vistas.size).toBe(315);
  });

  it('a dificuldade sobe com respiros, e nunca passa de cinco', () => {
    const media = (de: number, ate: number) => Array.from({ length: ate - de }, (_, i) => receita(de + i).dificuldade).reduce<number>((s, v) => s + v, 0) / (ate - de);
    expect(media(1, 21)).toBeLessThan(media(40, 60));
    expect(media(40, 60)).toBeLessThan(media(90, 110));
    for (let n = 1; n < 400; n++) expect(receita(n).dificuldade).toBeLessThanOrEqual(5);
    expect(Object.values(FINAIS_GERADOS).every((l) => l.length > 0)).toBe(true);
  });
});
