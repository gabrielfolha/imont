import { BoxGeometry, CanvasTexture, CylinderGeometry, Group, Mesh, MeshStandardMaterial, SRGBColorSpace, type Scene } from 'three';
import type { CidadeDaHistoria } from './lugares';
import type { TipoMarco } from './tipos';

const CORES: Record<TipoMarco, readonly [fundo: string, letra: string]> = {
  mercado: ['#c23a2f', '#fff6e8'], posto: ['#1f7a4a', '#ffe9a8'], padaria: ['#b9773a', '#fff4df'], farmacia: ['#2b5fa8', '#f4f8ff'], lavagem: ['#1f8f9c', '#eefcff'], borracharia: ['#2a2d33', '#f4b223'],
  confeitaria: ['#c96a86', '#fff3f6'], restaurante: ['#7c2a22', '#ffe6b8'], banco: ['#28404f', '#e9f0f2'], escola: ['#d9a12b', '#2a2118'], hospital: ['#f1f3f2', '#b3261e'], salao: ['#5b3b76', '#ffe9ff'],
};
const [LARGURA, ALTURA] = [1.5, 0.72];
/** Só há placa perto do carro, em metros. */
const PERTO = 170;

/**
 * Substituto do ramo marcos: uma placa na calçada com o nome inventado do lugar, para se achar o posto e o mercado olhando a rua.
 * Quando os comércios de verdade chegarem, é só não criar isto.
 */
export class Placas {
  private readonly postas = new Set<number>();

  constructor(private readonly cena: Scene, private readonly cidade: CidadeDaHistoria, private readonly chaoDaRua: (x: number, z: number) => number | null) {}

  atualizar(x: number, z: number): void {
    this.cidade.marcos.forEach((m, i) => {
      if (this.postas.has(i) || Math.hypot(m.x - x, m.z - z) > PERTO) return;
      const l = this.cidade.marco(m.tipo);
      const [s, c] = [Math.sin(l.rumo), Math.cos(l.rumo)];
      // quem espera na porta não fica atrás dela; e onde a frente é toda entrada de carro, ela vai para o lado de onde se encosta
      const ate = (l.x - l.porta.x) * s + (l.z - l.porta.z) * c;
      const ao = Math.abs(ate) < 3 ? -2.4 : ate;
      const [px, pz] = [l.porta.x + s * ao, l.porta.z + c * ao];
      const y = this.chaoDaRua(px, pz);
      if (y === null) return;
      this.postas.add(i);
      const placa = montar(m.nome, CORES[m.tipo]);
      placa.position.set(px, y, pz);
      placa.rotation.y = l.rumo;
      placa.updateMatrixWorld(true);
      this.cena.add(placa);
    });
  }
}

function montar(nome: string, [fundo, letra]: readonly [string, string]): Group {
  const grupo = new Group();
  const poste = new Mesh(new CylinderGeometry(0.035, 0.035, 2.5, 8), new MeshStandardMaterial({ color: '#5b6166', roughness: 0.6, metalness: 0.5 }));
  poste.position.y = 1.25;
  const lado = new MeshStandardMaterial({ color: fundo, roughness: 0.7 });
  const cara = new MeshStandardMaterial({ map: escrever(nome, fundo, letra), roughness: 0.6 });
  // a face olha para quem vem pela rua, dos dois sentidos
  const chapa = new Mesh(new BoxGeometry(LARGURA, ALTURA, 0.06), [lado, lado, lado, lado, cara, cara]);
  chapa.position.y = 2.5 + ALTURA / 2 - 0.1;
  grupo.add(poste, chapa);
  grupo.traverse((o) => (o.castShadow = o.receiveShadow = true));
  return grupo;
}

function escrever(nome: string, fundo: string, letra: string): CanvasTexture {
  const c = document.createElement('canvas');
  [c.width, c.height] = [512, 246];
  const g = c.getContext('2d')!;
  g.fillStyle = fundo;
  g.fillRect(0, 0, c.width, c.height);
  g.strokeStyle = letra;
  g.lineWidth = 6;
  g.strokeRect(14, 14, c.width - 28, c.height - 28);
  g.fillStyle = letra;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const [primeira, ...resto] = nome.split(' ');
  const cabe = (t: string, tamanho: number) => {
    do g.font = `700 ${tamanho}px system-ui, sans-serif`;
    while (g.measureText(t).width > c.width - 60 && (tamanho -= 4) > 20);
  };
  cabe(primeira!, 54);
  g.fillText(primeira!, c.width / 2, 74);
  cabe(resto.join(' '), 84);
  g.fillText(resto.join(' '), c.width / 2, 162);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
