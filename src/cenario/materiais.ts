import { MeshStandardMaterial, Vector2 } from 'three';
import { type Acabamento, acabamento } from './camadas';
import { concretoRanhurado, digitos, tampaDeFerro, terraBatida } from './pisos';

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
    piso: acabamento('cimentado', '#d8d4cb', { baixo: 'cimentadoVelho', falha: 0.3 }),
    /** Piso de estacionamento a céu aberto e o de baixo da laje. */
    patio: acabamento('cimentado', '#f4efe4', { baixo: 'cimentadoVelho', falha: 0.35 }),
    poste: acabamento('concreto', '#b9b5ab', { sujeira: 0.3 }),
    fio: acabamento('liso', '#17181a'),
    metalEscuro: acabamento('liso', '#2b2e30', { aspereza: 0.6 }),
    metalClaro: acabamento('liso', '#a9adaf', { aspereza: 0.5, metal: true }),
    branco: acabamento('liso', '#e9e4d8', { aspereza: 0.7 }),
    madeira: acabamento('madeira', '#9a6a44', { aspereza: 0.8 }),
    caixaDagua: acabamento('liso', '#3f6f9f', { aspereza: 0.65, sujeira: 0.3 }),
    vidro: new MeshStandardMaterial({ color: '#1c262c', roughness: 0.08, metalness: 0, envMapIntensity: 1.3 }),
    lampada: new MeshStandardMaterial({ color: '#ffffff', emissive: '#fff3dc', emissiveIntensity: 5 }),
    tampa: new MeshStandardMaterial({ map: tampaDeFerro(), roughness: 0.55, metalness: 0.45, ...noChao(2) }),
    terra: new MeshStandardMaterial({ map: terraBatida(), roughness: 1, transparent: true, depthWrite: false, ...noChao(2) }),
    /** Algarismos de 0 a 9 lado a lado, para os números das vagas. */
    numeros: new MeshStandardMaterial({ map: digitos(), transparent: true, depthWrite: false, roughness: 0.75, ...noChao(3) }),
    /** Concreto de rampa: pintado só quando um mapa precisa dele. */
    ranhurado: () => (ranhurado ??= new MeshStandardMaterial({ ...concretoRanhurado(), normalScale: new Vector2(1.2, 1.2) })),
  };
}
