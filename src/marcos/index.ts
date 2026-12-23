/*
 * Comércios por tipo e pontos conhecidos da cidade.
 * Quem gera a cidade por blocos usa src/marcos/bloco.ts, que já aplica os passos abaixo. À mão: 1) use `chaoComMarcos` no lugar
 * da altura do mapa, no chão, na física e aqui; 2) não erga prédio com o meio dentro de algum `ocupa`, nem pinte grama ou
 * calçada dentro de `pisos`; 3) erga numa `Malha` e num `Colados` e monte os dois; 4) dê à física `paredes`, `corpo` e `solidos`;
 * 5) a hora de acender e de apagar vem de src/noite/relogio.ts.
 */
import type { Malha } from '../cenario/malha';
import { apagaEm } from '../noite/horarios';
import { sorteDoLugar } from '../noite/poste-aceso';
import type { Colados } from './colados';
import { borracharia, concessionaria, oficina } from './comercios/carros';
import { DO_CADASTRO, obra, vago } from './comercios/cadastro';
import { escola, ginasio, hospital, igreja } from './comercios/institucionais';
import { ESTILOS, type EstiloLoja, lojaDeRua } from './comercios/lojas';
import { mercado } from './comercios/mercado';
import { posto } from './comercios/posto';
import { PREDIOS, edificio } from './comercios/predio';
import { estacionamento, outdoor } from './comercios/terrenos';
import { estadio } from './conhecidos/estadio';
import { jardim } from './conhecidos/jardim';
import { matriz } from './conhecidos/matriz';
import type { Chao, Marco } from './conhecidos/marco';
import { mausoleu } from './conhecidos/mausoleu';
import { parque } from './conhecidos/parque';
import { portico } from './conhecidos/portico';
import { parquinho } from './conhecidos/parquinho';
import { praca } from './conhecidos/praca';
import { prefeitura } from './conhecidos/prefeitura';
import { rodoviaria } from './conhecidos/rodoviaria';
import { torreAzul, torreSalmao, torreVermelha } from './conhecidos/torres';
import type { TipoComercio } from './nomes';
import { abrirObra } from './obra';
import type { Obra } from './pecas';
import type { Erguido, Lugar } from './tipos';

export { Colados, type MateriaisColados } from './colados';
export { type MateriaisMarcos, criarMateriaisMarcos } from './materiais';
export { TIPOS } from './nomes';
export { tipoDoMapa } from './ramo';
export type { CoisaLeve, Erguido, Lugar, Parada, Solido, TipoComercio, VagaFrente } from './tipos';

const FABRICAS = {
  posto,
  mercado,
  oficina,
  borracharia,
  concessionaria,
  escola,
  ginasio,
  igreja,
  hospital,
  estacionamento,
  outdoor,
  vago,
  obra,
  ...Object.fromEntries(Object.entries<EstiloLoja>({ ...ESTILOS, ...DO_CADASTRO }).map(([k, e]) => [k, (o: Obra) => lojaDeRua(o, e)])),
  ...Object.fromEntries(Object.entries(PREDIOS).map(([k, p]) => [k, (o: Obra) => edificio(o, p)])),
} as Record<TipoComercio, (o: Obra) => void>;

/**
 * Ergue um comércio inteiro em `m` (paredes e peças) e `x` (letreiros e vitrines). A mesma semente dá sempre o mesmo prédio.
 * Com `m.simples` ligado sai a versão de longe.
 */
export function erguerComercio(m: Malha, x: Colados, lugar: Lugar): Erguido {
  return x.aberto(apagaEm(lugar.tipo, sorteDoLugar(lugar.semente, lugar.andares)), () => abrirObra(m, x, lugar, FABRICAS[lugar.tipo]));
}

export type { Chao, Marco, Obrado, PontoDeGente } from './conhecidos/marco';

/** Pontos conhecidos da cidade, cada um no seu lugar do mapa. */
export const MARCOS: readonly Marco[] = [praca, parquinho, jardim, mausoleu, matriz, torreAzul, torreVermelha, torreSalmao, prefeitura, rodoviaria, parque, portico, estadio];

const ACERTOS = MARCOS.filter((k) => k.relevo);
/** Altura do terreno corrigida pelos pontos conhecidos: margem de lago, campo plano. Longe deles devolve a mesma. */
export const acertoDosMarcos = (x: number, z: number, altura: number): number =>
  ACERTOS.reduce((h, k) => (Math.hypot(x - k.centro[0], z - k.centro[1]) < k.raio ? k.relevo!(x, z, h) : h), altura);

/** Terreno do mapa com os acertos que os pontos conhecidos pedem. Use em tudo: chão, física e `erguer`. */
export const chaoComMarcos = (base: Chao): Chao => (x, z) => acertoDosMarcos(x, z, base(x, z));
