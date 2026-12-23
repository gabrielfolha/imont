import { expect, it } from 'vitest';
import { type FichaCarro, hatch91, lumiar4 } from '../src/carros';
import { catalogo } from '../src/garagem/catalogo';
import { girar } from '../src/fisica/matematica';
import { noDesenho } from '../src/jogo/turno/sitio';
import { BARRA, BATE_RODAS } from '../src/lugares/restaurante/moveis';
import { centrado, vagaDe } from '../src/lugares/restaurante/vagas';
import { Mapa } from '../src/mapa/mapa';
import { assentar } from '../src/mapa/objetos';
import { noMapa, visto } from '../src/mapa/vaga';
import { Ensaio, jolt } from './apoio';

/** Só para medir: até onde o carro vai de ré, em marcha lenta, com a barra de cada altura e saindo de cada distância do meio da vaga. */
it('bate-rodas: até onde o carro solto de ré vai com cada barra', async () => {
  const J = await jolt();
  const { vaga } = vagaDe('19');
  const b = BATE_RODAS.find((v) => v.y === 0 && Math.hypot(v.x - vaga.x, v.z - vaga.z) < 2.2 && v.z > vaga.z)!;
  const cerrado: FichaCarro = catalogo.find((c) => c.id === 'cerrado')!.ficha;
  for (const alto of [0.09, 0.1, 0.11, 0.12, 0.13, 0.14]) {
    Object.assign(BARRA, { alto });
    // mapa novo: as malhas de um mapa se fazem uma vez só
    const { mapa: m } = noDesenho();
    const mapa = new Mapa('restaurante', '', m.pecas, m.fechos);
    for (const sai of [0.15, 0.4, 0.8, 1.5]) for (const f of [hatch91, lumiar4, cerrado]) {
      const [x, z] = noMapa(centrado(vaga, f), sai, 0);
      const { pos, rot } = assentar(f, x, z, vaga.rumo, (a, c) => mapa.altura(a, c, 0));
      const e = new Ensaio(J, [...mapa.malhas()], [...mapa.fixos], pos, rot, f);
      const eixo = () => {
        const t = e.carro.foto();
        const c = girar(t.rot, t.rodas[2]!.centro);
        return visto({ x: b.x, z: b.z, rumo: vaga.rumo }, t.pos[0] + c[0], t.pos[2] + c[2]).frente;
      };
      e.rodar(0.5, { marcha: 'P', freioMao: 1 });
      let v = 0;
      e.rodar(6, { marcha: 'R', freioMao: 0 }, () => (v = Math.max(v, eixo() > 0.3 ? Math.abs(e.carro.velocidade) : 0)));
      console.log(`BARRA ${f.id} alto ${alto} sai ${sai}: chega a ${v.toFixed(2)} m/s, eixo a ${eixo().toFixed(3)} m, ${eixo() < 0 ? 'PASSOU' : 'parou'}, toques ${e.toques}`);
      e.fim();
    }
  }
  expect(true).toBe(true);
}, 240_000);
