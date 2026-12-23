import { DoubleSide, MeshStandardMaterial, type Texture } from 'three';
import { desenhar } from './pintura';
import { sorteio } from './ruido';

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

/** O que ainda não mora no material único: folhas, ferragens e lâmpadas. */
export function criarMateriais() {
  const lisos = new Map<string, MeshStandardMaterial>();
  const liso = (color: string, roughness = 0.7, metalness = 0) => {
    const chave = `${color}|${roughness}|${metalness}`;
    let mat = lisos.get(chave);
    if (!mat) lisos.set(chave, (mat = new MeshStandardMaterial({ color, roughness, metalness })));
    return mat;
  };
  const folha = (cs: string[], s: number) =>
    new MeshStandardMaterial({ map: folhas(cs, s), alphaTest: 0.5, side: DoubleSide, roughness: 0.75 });
  return {
    folhaVerde: folha(['#2f5122', '#3d6529', '#4b7a30', '#5c8b3a', '#345a2a'], 91),
    folhaClara: folha(['#4c7030', '#5f8638', '#739a45', '#46692c'], 92),
    folhaIpe: folha(['#f2b705', '#ffcf2b', '#e59d04', '#ffdc58'], 93),
    folhaPrimavera: folha(['#c2185b', '#d8347a', '#a3124b', '#e05a94', '#3f6a2c'], 94),
    tronco: liso('#5a4a3b', 0.95),
    troncoIpe: liso('#6d5f50', 0.95),
    poste: liso('#8f8b84', 0.9),
    fio: liso('#17181a', 0.8),
    metalEscuro: liso('#24272a', 0.5, 0.6),
    metalClaro: liso('#a9adaf', 0.42, 0.75),
    branco: liso('#e9e4d8', 0.6),
    lampada: new MeshStandardMaterial({ color: '#ffffff', emissive: '#fff3dc', emissiveIntensity: 5 }),
    liso,
  };
}
