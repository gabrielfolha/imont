import { DoubleSide, MeshStandardMaterial, type Texture, Vector2 } from 'three';
import { type Acabamento, acabamento } from './camadas';
import { desenhar } from './pintura';
import { concretoRanhurado, digitos, tampaDeFerro, terraBatida } from './pisos';
import { sorteio } from './ruido';

/** O mesmo acabamento para dentro de garagem, onde a luz do céu quase não chega. */
export const sombrio = (a: Acabamento): Acabamento => ({ ...a, luz: 0.3 });

/** Folhagem: um punhado de folhas com transparência recortada. */
function folhas(cores: string[], semente: number): Texture {
  return desenhar(256, 256, (c) => {
    const r = sorteio(semente);
    for (let i = 0; i < 150; i++) {
      const a = r() * Math.PI * 2;
      const d = Math.sqrt(r()) * 104;
      c.save();
      c.translate(128 + Math.cos(a) * d, 128 + Math.sin(a) * d);
      c.rotate(r() * Math.PI * 2);
      c.fillStyle = cores[Math.floor(r() * cores.length)]!;
      c.beginPath();
      c.ellipse(0, 0, 13 + r() * 8, 5 + r() * 4, 0, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }
  });
}

export type Materiais = ReturnType<typeof criarMateriais>;

/** O que é parede, piso e ferro é um acabamento do material único; o resto ainda tem textura própria. */
export function criarMateriais() {
  const folha = (cs: string[], s: number) =>
    new MeshStandardMaterial({ map: folhas(cs, s), alphaTest: 0.5, side: DoubleSide, roughness: 0.75 });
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
    tronco: acabamento('casca', '#c9bfb2'),
    troncoIpe: acabamento('casca', '#e0d6c8'),
    poste: acabamento('concreto', '#b9b5ab', { sujeira: 0.3 }),
    fio: acabamento('liso', '#17181a'),
    metalEscuro: acabamento('liso', '#2b2e30', { aspereza: 0.6 }),
    metalClaro: acabamento('liso', '#a9adaf', { aspereza: 0.5, metal: true }),
    branco: acabamento('liso', '#e9e4d8', { aspereza: 0.7 }),
    madeira: acabamento('madeira', '#9a6a44', { aspereza: 0.8 }),
    caixaDagua: acabamento('liso', '#3f6f9f', { aspereza: 0.65, sujeira: 0.3 }),
    vidro: new MeshStandardMaterial({ color: '#1c262c', roughness: 0.08, metalness: 0, envMapIntensity: 1.3 }),
    lampada: new MeshStandardMaterial({ color: '#ffffff', emissive: '#fff3dc', emissiveIntensity: 5 }),
    folhaVerde: folha(['#2f5122', '#3d6529', '#4b7a30', '#5c8b3a', '#345a2a'], 91),
    folhaClara: folha(['#4c7030', '#5f8638', '#739a45', '#46692c'], 92),
    folhaIpe: folha(['#f2b705', '#ffcf2b', '#e59d04', '#ffdc58'], 93),
    folhaPrimavera: folha(['#c2185b', '#d8347a', '#a3124b', '#e05a94', '#3f6a2c'], 94),
    petala: new MeshStandardMaterial({ map: folhas(['#f2b705', '#ffcf2b', '#e0a008'], 95), alphaTest: 0.5, roughness: 0.8, ...noChao(2) }),
    tampa: new MeshStandardMaterial({ map: tampaDeFerro(), roughness: 0.55, metalness: 0.45, ...noChao(2) }),
    terra: new MeshStandardMaterial({ map: terraBatida(), roughness: 1, transparent: true, depthWrite: false, ...noChao(2) }),
    /** Algarismos de 0 a 9 lado a lado, para os números das vagas. */
    numeros: new MeshStandardMaterial({ map: digitos(), transparent: true, depthWrite: false, roughness: 0.75, ...noChao(3) }),
    /** Concreto de rampa: pintado só quando um mapa precisa dele. */
    ranhurado: () => (ranhurado ??= new MeshStandardMaterial({ ...concretoRanhurado(), normalScale: new Vector2(1.2, 1.2) })),
  };
}
