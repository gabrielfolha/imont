import { type FichaCarro, hatch91, lumiar4 } from '../carros';
import { pontas } from '../fisica/forma';
import type { Mapa } from './mapa';
import type { Missao } from './missoes';
import { type Objeto, assentar } from './objetos';
import { GARAGEM, RUA } from './rua';

/** Pneus a 20 cm da guia. */
const xEstacionado = (f: FichaCarro) => RUA.meiaLargura - 0.2 - (f.bitolaTraseira + f.larguraPneu) / 2;

/** Carros parados na rua de bairro: os que fecham as vagas acompanham o tamanho delas; os outros dão vida à rua. */
export function estacionados(missoes: readonly Missao[], altura: Mapa['altura']): Objeto[] {
  const saida: Objeto[] = [];
  const carro = (x: number, z: number, rumo: number, cor: string, ficha = hatch91) => {
    const { pos, rot } = assentar(ficha, x, z, rumo, altura);
    saida.push({ nome: 'carro', forma: { tipo: 'carro', ficha, cor }, pos, rot });
  };
  const { frente, traseira } = pontas(hatch91);
  const [X_ESTACIONADO, X_LUMIAR] = [xEstacionado(hatch91), xEstacionado(lumiar4)];
  const [baliza, , ladeira] = missoes.map((m) => m.vaga) as [Missao['vaga'], Missao['vaga'], Missao['vaga']];
  carro(-X_ESTACIONADO, baliza.z0 - frente, 0, '#b79a63');
  carro(-X_ESTACIONADO - 0.03, baliza.z1 - traseira, 0, '#e4e1d8');
  carro(-X_ESTACIONADO + 0.04, baliza.z1 - traseira + 5.1, 0, '#23466b');
  carro(X_ESTACIONADO, 8.4, Math.PI, '#4d5a4a');
  carro(X_LUMIAR, -4.8, Math.PI, '#b4b8ba', lumiar4);
  carro(-X_ESTACIONADO, ladeira.z0 - frente - 0.4, 0, '#8a8f94');
  carro(X_ESTACIONADO, 47, Math.PI, '#94302a');
  // vizinho de vaga na garagem
  carro(-14.95, GARAGEM.z - 3.05, Math.PI / 2, '#2e5d57');
  return saida;
}
