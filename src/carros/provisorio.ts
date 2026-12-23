import { BoxGeometry, CylinderGeometry, Group, Mesh, MeshStandardMaterial, PlaneGeometry, TorusGeometry, Vector3 } from 'three';
import type { FabricaCarro } from './tipos';

/** Carro cinza de caixas, só para a física e o jogo não esperarem o modelo. */
export const criarCarroProvisorio: FabricaCarro = (f) => {
  const grupo = new Group();
  const pintura = new MeshStandardMaterial({ color: '#8d9396', roughness: 0.5 });
  const preto = new MeshStandardMaterial({ color: '#1b1d1f', roughness: 0.9 });
  const luz = (c: string) => new MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0 });
  const zCentro = f.entreEixos / 2 + f.balancoDianteiro - f.comprimento / 2;
  const caixa = (l: number, a: number, c: number, y: number, z: number, m = pintura) => {
    const o = new Mesh(new BoxGeometry(l, a, c), m);
    o.position.set(0, y, z);
    o.castShadow = o.receiveShadow = true;
    grupo.add(o);
    return o;
  };
  const cintura = 0.82;
  caixa(f.largura, cintura - f.vaoLivre, f.comprimento, (cintura + f.vaoLivre) / 2, zCentro);

  const roda = (x: number, z: number) => {
    const g = new Group();
    const p = new Mesh(new CylinderGeometry(f.raioRoda, f.raioRoda, f.larguraPneu, 28), preto);
    p.rotation.z = Math.PI / 2;
    p.castShadow = true;
    g.add(p);
    g.position.set(x, f.raioRoda, z);
    grupo.add(g);
    return g;
  };
  const zd = f.entreEixos / 2;
  const espelho = (l: number, a: number, x: number, y: number, z: number) => {
    const m = new Mesh(new PlaneGeometry(l, a), new MeshStandardMaterial({ color: '#99a' }));
    m.position.set(x, y, z);
    m.rotation.y = Math.PI;
    grupo.add(m);
    return m;
  };
  const volante = new Group();
  volante.add(new Mesh(new TorusGeometry(0.18, 0.014, 10, 32), preto));
  volante.position.set(0.36, 0.86, 0.42);
  volante.rotation.x = 0.4;
  grupo.add(volante);

  return {
    grupo,
    rodas: {
      de: roda(f.bitolaDianteira / 2, zd),
      dd: roda(-f.bitolaDianteira / 2, zd),
      te: roda(f.bitolaTraseira / 2, -zd),
      td: roda(-f.bitolaTraseira / 2, -zd),
    },
    volante,
    retrovisores: {
      esquerdo: espelho(0.17, 0.11, 0.9, 0.95, 0.62),
      direito: espelho(0.17, 0.11, -0.9, 0.95, 0.62),
      interno: espelho(0.22, 0.06, 0, 1.2, 0.4),
    },
    luzes: {
      freio: luz('#ff2010'), re: luz('#ffffff'), farol: luz('#fff3cf'),
      setaEsquerda: luz('#ff9a1f'), setaDireita: luz('#ff9a1f'),
    },
    olhoMotorista: new Vector3(0.36, 1.12, -0.02),
    definirCor: (c) => void pintura.color.set(c),
    definirRoda: () => undefined,
  };
};
