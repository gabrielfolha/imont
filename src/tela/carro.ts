import type { FichaCarro, ModeloCarro } from '../carros';
import { dobrarEspelhos } from '../carros/comum/espelhos';
import type { FotoCarro } from '../fisica/carro';
import type { Partida } from '../jogo/partida';
import type { LuzDosCarros } from '../noite/carros';
import { relogio } from '../noite/relogio';
import { contatoDe } from './contato';
import { Halos } from './halos';

/** Brilho da lâmpada da seta. Acima disto o tom do filme lava o âmbar para branco. */
const SETA = 2.6;
const halos = new WeakMap<ModeloCarro, Halos>();

/** Coloca o modelo na posição que a física calculou. `volante` em radianos, positivo para a esquerda. */
export function posicionar(m: ModeloCarro, f: FotoCarro, volante: number): void {
  m.grupo.position.fromArray(f.pos);
  m.grupo.quaternion.fromArray(f.rot);
  const { de, dd, te, td } = m.rodas;
  [de, dd, te, td].forEach((roda, i) => {
    const r = f.rodas[i]!;
    roda.position.fromArray(r.centro);
    roda.rotation.set(r.giro, r.esterco, 0, 'YXZ');
  });
  m.volante.rotation.z = -volante;
  dobrarEspelhos(m, f.espelhos);
  const y = (i: number) => f.rodas[i]!.centro[1];
  contatoDe(m.grupo)?.assentar([y(0), y(1), y(2), y(3)]);
  m.grupo.updateMatrixWorld(true);
}

/** Acende e apaga as lanternas sem trocar de material. */
export function acenderLuzes(m: ModeloCarro, p: Partida, dt: number): void {
  const { luzes } = m;
  const noite = p.dirigindo ? relogio.noite.value : 0;
  luzes.freio.emissiveIntensity = p.pedais.freio.valor > 0.03 ? 1.9 : p.dirigindo ? 0.35 + 0.45 * noite : 0;
  luzes.farol.emissiveIntensity = 3 * noite;
  luzes.re.emissiveIntensity = p.cambio.marcha === 'R' ? 2.5 : 0;
  // lâmpada de filamento: não acende nem apaga de estalo
  const k = 1 - Math.exp(-dt / 0.03);
  for (const [luz, lado] of [[luzes.setaEsquerda, 'esquerda'], [luzes.setaDireita, 'direita']] as const) {
    luz.emissiveIntensity += ((p.setas.luz(lado) ? SETA : 0) - luz.emissiveIntensity) * k;
  }
  let h = halos.get(m);
  if (!h) halos.set(m, (h = new Halos(m, SETA)));
  h.atualizar();
}

/** A luz que o carro de quem joga joga na rua à noite. O facho da frente é um farol de verdade, em src/historia/luz.ts. */
export function acenderRua(m: ModeloCarro, ficha: FichaCarro, rua: LuzDosCarros): void {
  const farol = m.luzes.farol.emissiveIntensity / 3;
  if (farol <= 0) return;
  rua.por(m.grupo.position, m.grupo.quaternion, ficha, { facho: 0, farol, freio: farol * Math.min(1, m.luzes.freio.emissiveIntensity / 1.9), re: farol * Math.min(1, m.luzes.re.emissiveIntensity / 2.5) });
}

/** Ponteiros e marcha do painel de dentro do carro, nos carros que têm painel vivo. */
export function moverPainel(m: ModeloCarro, p: Partida): void {
  const { carro } = p;
  m.definirPainel?.({ velocidade: Math.abs(carro.velocidade) * 3.6, rpm: p.dirigindo && carro.ligado ? carro.trem.rpm : 0, marcha: p.cambio.marcha, combustivel: carro.nivel });
}
