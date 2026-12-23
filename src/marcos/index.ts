/*
 * Comércios por tipo e pontos conhecidos da cidade.
 * Quem junta: 1) usa `chaoComMarcos` no lugar da altura do mapa, no chão, na física e aqui; 2) não ergue prédio com o meio
 * dentro de algum `ocupa`, nem pinta grama ou calçada dentro de `pisos`; 3) ergue numa `Malha` e num `Colados`
 * e monta os dois; 4) dá à física `paredes` e `solidos`; 5) chama `anoitecer` dos materiais quando escurece.
 */
import type { Malha } from '../cenario/malha';
import type { Colados } from './colados';
import { borracharia, concessionaria, oficina } from './comercios/carros';
import { escola, ginasio, hospital, igreja } from './comercios/institucionais';
import { ESTILOS, lojaDeRua } from './comercios/lojas';
import { mercado } from './comercios/mercado';
import { posto } from './comercios/posto';
import { PREDIOS, edificio } from './comercios/predio';
import { estadio } from './conhecidos/estadio';
import { matriz } from './conhecidos/matriz';
import type { Chao, Marco } from './conhecidos/marco';
import { parque } from './conhecidos/parque';
import { praca } from './conhecidos/praca';
import { prefeitura } from './conhecidos/prefeitura';
import { rodoviaria } from './conhecidos/rodoviaria';
import type { TipoComercio } from './nomes';
import { abrirObra } from './obra';
import type { Obra } from './pecas';
import type { Erguido, Lugar } from './tipos';

export { Colados, type MateriaisColados } from './colados';
export { type MateriaisMarcos, criarMateriaisMarcos } from './materiais';
export { TIPOS } from './nomes';
export { tipoDoMapa } from './ramo';
export type { Erguido, Lugar, Parada, Solido, TipoComercio, VagaFrente } from './tipos';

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
  ...Object.fromEntries(Object.entries(ESTILOS).map(([k, e]) => [k, (o: Obra) => lojaDeRua(o, e)])),
  ...Object.fromEntries(Object.entries(PREDIOS).map(([k, p]) => [k, (o: Obra) => edificio(o, p)])),
} as Record<TipoComercio, (o: Obra) => void>;

/**
 * Ergue um comércio inteiro em `m` (paredes e peças) e `x` (letreiros e vitrines). A mesma semente dá sempre o mesmo prédio.
 * Com `m.simples` ligado sai a versão de longe.
 */
export function erguerComercio(m: Malha, x: Colados, lugar: Lugar): Erguido {
  return abrirObra(m, x, lugar, FABRICAS[lugar.tipo]);
}

export type { Chao, Marco, Obrado } from './conhecidos/marco';

/** Pontos conhecidos da cidade, cada um no seu lugar do mapa. */
export const MARCOS: readonly Marco[] = [praca, matriz, prefeitura, rodoviaria, parque, estadio];

/** Terreno do mapa com os acertos que os pontos conhecidos pedem. Use em tudo: chão, física e `erguer`. */
export const chaoComMarcos = (base: Chao): Chao => {
  const acertos = MARCOS.filter((k) => k.relevo);
  return (x, z) => acertos.reduce((h, k) => (Math.hypot(x - k.centro[0], z - k.centro[1]) < k.raio ? k.relevo!(x, z, h) : h), base(x, z));
};
