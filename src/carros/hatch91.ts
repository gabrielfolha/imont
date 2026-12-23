/** Hatch popular quadrado do começo dos anos 90: duas portas, traseira inclinada. */
import { Euler, Matrix4 } from 'three';
import { Malha, limitar, misturar, suave } from './comum/malha';
import type { P3 } from './comum/malha';
import { T, TOTAL_TINTAS } from './comum/materiais';
import { apontarEspelho, montar } from './comum/montagem';
import type { PoseEspelho, Projeto } from './comum/montagem';
import { base, criarPecas } from './comum/pecas';
import { hatch91 as padrao } from './fichas';
import { construirCarroceria } from './hatch91/carroceria';
import { conchaInterna, construirDetalhes, espelhoExterno } from './hatch91/detalhes';
import { construirInterior, construirVolante, EIXO_VOLANTE, INCLINACAO_VOLANTE, painelVivo } from './hatch91/interior';
import type { FabricaCarro, FichaCarro } from './tipos';

const OLHO: P3 = [0.36, 1.145, -0.16];

/** A forma foi desenhada nas medidas da ficha padrão; outra ficha estica por trechos. */
function ajustar(f: FichaCarro): ((p: P3) => P3) | undefined {
  const d = padrao;
  const balT = (x: FichaCarro) => x.comprimento - x.entreEixos - x.balancoDianteiro;
  const igual = f.comprimento === d.comprimento && f.entreEixos === d.entreEixos && f.balancoDianteiro === d.balancoDianteiro && f.largura === d.largura && f.altura === d.altura;
  if (igual) return undefined;
  const [kx, ky] = [f.largura / d.largura, f.altura / d.altura];
  const [e, ed] = [f.entreEixos / 2, d.entreEixos / 2];
  return ([x, y, z]) => {
    const zz = z > ed ? e + ((z - ed) * f.balancoDianteiro) / d.balancoDianteiro : z < -ed ? -e + ((z + ed) * balT(f)) / balT(d) : (z * e) / ed;
    return [x * kx, y * ky, zz];
  };
}

function projetar(ficha: FichaCarro, completo: boolean): Projeto {
  const pecas = criarPecas(!completo);
  // oclusão: o que está perto do chão ou virado para baixo recebe menos céu
  const chao = (p: P3, n: P3) => misturar(0.45, 1, suave((p[1] - 0.1) / 0.55)) * misturar(1, 0.4, limitar(-n[1]));
  pecas.pintura.aoDe = chao;

  const espelho = (x: number, lado: number): PoseEspelho => {
    const centro: P3 = [x, 0.952, 0.4];
    return { centro, normal: apontarEspelho(centro, OLHO, 0.05 * lado, 0.02), largura: 0.158, altura: 0.098, raio: 0.018 };
  };
  const ci: P3 = [0, 1.212, 0.222];
  const espelhos = {
    esquerdo: espelho(0.876, 1),
    direito: espelho(-0.876, -1),
    interno: { centro: ci, normal: apontarEspelho(ci, OLHO, 0, 0.05), largura: 0.235, altura: 0.062, raio: 0.02 },
  };

  construirCarroceria(pecas);
  construirDetalhes(pecas);
  construirInterior(pecas, completo);
  espelhoExterno(pecas.paleta, 1, espelhos.esquerdo);
  espelhoExterno(pecas.paleta, -1, espelhos.direito);
  conchaInterna(pecas.paleta, espelhos.interno);

  const volante = new Malha('paleta', TOTAL_TINTAS);
  if (completo) construirVolante(volante);
  else {
    // carro de cenário: volante e vidros dos espelhos entram na malha geral
    const m = new Matrix4().makeRotationFromEuler(new Euler(INCLINACAO_VOLANTE, 0, 0)).setPosition(...(EIXO_VOLANTE as [number, number, number]));
    pecas.paleta.com(m, () => construirVolante(pecas.paleta));
    pecas.paleta.tinta(T.cromado, 0.9);
    for (const e of Object.values(espelhos)) pecas.paleta.com(base(e.centro, e.normal), () => pecas.paleta.retangulo([0, 0, 0], e.largura * 0.97, e.altura * 0.94, [0, 0, 0]));
  }
  return {
    pecas,
    volante: completo ? volante : null,
    eixoVolante: EIXO_VOLANTE,
    inclinacaoVolante: INCLINACAO_VOLANTE,
    espelhos,
    olho: OLHO,
    cor: '#a3211c',
    acabamento: 'solido',
    alvoParado: 9300,
    roda: 'aco-calota',
    ajuste: ajustar(ficha),
    painel: painelVivo,
  };
}

const chave = (f: FichaCarro) => [f.comprimento, f.largura, f.altura, f.entreEixos, f.balancoDianteiro].join();

export const criarHatch91: FabricaCarro = (ficha) => montar(ficha, `hatch91|${chave(ficha)}`, () => projetar(ficha, true));

/** Versão para carro parado no cenário: sem miudezas de cabine, volante e espelhos assados. */
export const criarHatch91Estacionado: FabricaCarro = (ficha) => montar(ficha, `hatch91-parado|${chave(ficha)}`, () => projetar(ficha, false), true);
