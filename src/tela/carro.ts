import type { ModeloCarro } from '../carros';
import type { FotoCarro } from '../fisica/carro';
import type { Partida } from '../jogo/partida';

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
  m.grupo.updateMatrixWorld(true);
}

/** Acende e apaga as lanternas sem trocar de material. */
export function acenderLuzes(m: ModeloCarro, freio: boolean, re: boolean): void {
  m.luzes.freio.emissiveIntensity = freio ? 1.9 : 0.35;
  m.luzes.re.emissiveIntensity = re ? 2.5 : 0;
}

/** Ponteiros e marcha do painel de dentro do carro, nos carros que têm painel vivo. */
export function moverPainel(m: ModeloCarro, p: Partida): void {
  m.definirPainel?.({ velocidade: Math.abs(p.carro.velocidade) * 3.6, rpm: p.carro.trem.rpm, marcha: p.cambio.marcha });
}
