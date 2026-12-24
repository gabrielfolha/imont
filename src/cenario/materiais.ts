import { MeshStandardMaterial, Vector2 } from 'three';
import { acenderDeNoite } from '../noite/acesos';
import { SALAO_APAGA, comSalao } from '../noite/salao';
import { type Acabamento, acabamento } from './camadas';
import { concretoRanhurado, tampaDeFerro, terraBatida } from './pisos';

/** O mesmo acabamento para dentro de garagem, onde a luz do céu quase não chega. */
export const sombrio = (a: Acabamento): Acabamento => ({ ...a, luz: 0.3 });

export type Materiais = ReturnType<typeof criarMateriais>;

/** O que é parede, piso e ferro é um acabamento do material único; o resto ainda tem textura própria. */
export function criarMateriais() {
  const noChao = (nivel: number) => ({ polygonOffset: true, polygonOffsetFactor: -nivel, polygonOffsetUnits: -nivel });
  let ranhurado: MeshStandardMaterial | undefined;
  return {
    parede: (cor: string) => acabamento('reboco', cor, { sujeira: 0.35, baixo: 'mofo', falha: 0.06 }),
    pastilha: (cor: string) => acabamento('pastilha', cor, { sujeira: 0.4 }),
    /** Cor lisa: ferro pintado, plástico, metal. */
    liso: (cor: string, aspereza = 0.7, metal = 0) => acabamento('liso', cor, { aspereza: aspereza * 1.15, metal: metal > 0.7 }),
    tinta: (cor: string) => acabamento('liso', cor, { baixo: 'asfalto', falha: 0.34, aspereza: 0.9, classe: 'tinta' }),
    cimento: acabamento('concreto', '#c9c6bd', { sujeira: 0.5, baixo: 'mofo', falha: 0.2 }),
    poste: acabamento('concreto', '#b9b5ab', { sujeira: 0.3 }),
    fio: acabamento('liso', '#17181a'),
    metalEscuro: acabamento('liso', '#2b2e30', { aspereza: 0.6 }),
    metalClaro: acabamento('liso', '#a9adaf', { aspereza: 0.5, metal: true }),
    branco: acabamento('liso', '#e9e4d8', { aspereza: 0.7 }),
    madeira: acabamento('madeira', '#9a6a44', { aspereza: 0.8 }),
    caixaDagua: acabamento('liso', '#3f6f9f', { aspereza: 0.65, sujeira: 0.3 }),
    /** Os vidros do restaurante: à noite, com o salão aberto, a luz de dentro aparece. */
    vidro: acenderDeNoite(comSalao(new MeshStandardMaterial({ color: '#1c262c', emissive: '#ffb765', emissiveIntensity: 0, roughness: 0.08, metalness: 0, envMapIntensity: 1.3 })), 1.35, 0, SALAO_APAGA),
    lampada: new MeshStandardMaterial({ color: '#ffffff', emissive: '#fff3dc', emissiveIntensity: 5 }),
    tampa: new MeshStandardMaterial({ map: tampaDeFerro(), roughness: 0.55, metalness: 0.45, ...noChao(2) }),
    terra: new MeshStandardMaterial({ map: terraBatida(), roughness: 1, transparent: true, depthWrite: false, ...noChao(2) }),
    /** Concreto de rampa, com a luz que chega em cada ponto: pintado só quando um mapa precisa dele. */
    ranhurado: () => (ranhurado ??= new MeshStandardMaterial({ ...concretoRanhurado(), normalScale: new Vector2(1.2, 1.2), vertexColors: true })),
  };
}
