import { expect, it } from 'vitest';
import { catalogo } from '../src/garagem/catalogo';
import { comoObjeto } from '../src/jogo/turno/frota';
import { RAMPA } from '../src/lugares/restaurante/medidas';
import { limitar } from '../src/fisica/matematica';
import { NADA } from './apoio';
import { restauranteDeVerdade, sitio } from './apoio-lote';

const QUADRO = 1 / 60;
/** Passo de quem sobe com calma, em m/s, e o máximo que ele pisa. */
const [CALMA, PE] = [1.1, 0.9];
const NO_MEIO = (RAMPA.z0 + RAMPA.z1) / 2;

it('todo carro do jogo sobe a rampa do pátio na cidade, com calma e sem encostar em nada', async () => {
  const p = await restauranteDeVerdade();
  const [dele] = p.frota.carros;
  try {
    for (const { ficha } of catalogo) {
      const c = p.chegar(comoObjeto({ id: ficha.id, ficha, cor: { nome: 'branco', cor: '#ffffff' }, dono: 'Teste', placa: 'AAA1A11', pose: { x: 9.6, z: NO_MEIO, rumo: -Math.PI / 2 } }, sitio), { freioMao: 1 });
      p.escolher(c);
      p.assumir();
      let [pe, t, toques] = [0, 0, 0];
      for (; t < 30 && sitio.poseDe(c).x > RAMPA.x1 + 1; t += QUADRO) {
        const { z, rumo } = sitio.poseDe(c);
        const erro = CALMA - p.carro.velocidade;
        pe = limitar(pe + erro * 0.9 * QUADRO, -0.7, PE);
        const pedido = t < 0.3 ? 0 : Math.min(PE, pe + erro * 0.7 + 0.06);
        const volante = limitar((NO_MEIO - z) * 0.6 - Math.cos(rumo) * 1.5, -0.5, 0.5);
        p.avancar(QUADRO, () => ({ ...NADA, frente: Math.max(0, pedido), tras: Math.max(0, -pedido), volante, emJogo: true }));
        toques += p.mundo.encostos.length;
      }
      expect(t, `${ficha.id} parou em ${sitio.poseDe(c).x.toFixed(1)}`).toBeLessThan(25);
      expect(toques, ficha.id).toBe(0);
      p.largar();
      p.escolher(dele!);
      p.tirar(c);
    }
  } finally {
    p.destruir();
  }
});
