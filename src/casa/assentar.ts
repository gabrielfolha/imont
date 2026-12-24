import type { Movel, Planta, Ret, Rumo } from './formato';

/** O que está a menos disto do fundo do lote (m) é o muro de lá, ou chega até ele. */
const ENCOSTA = 0.3;

/**
 * A planta nas coordenadas do lote do jogo: +X corre no sentido do trânsito, +Z entra no lote e a origem é o meio da frente.
 * Quem olha da rua tem o +X à esquerda, ao contrário da planta: a casa que não é espelhada é que vira aqui.
 * Num lote de outro comprimento a casa fica onde está, e o que encosta no muro do fundo vai com ele.
 */
export function assentar(p: Planta, espelhada = false, fundo = p.lote.fundo): Planta {
  const meia = p.lote.frente / 2;
  const noFundo = (z: number) => (z > p.lote.fundo - ENCOSTA ? z + fundo - p.lote.fundo : Math.min(z, fundo));
  const s = espelhada ? 1 : -1;
  const x = (v: number) => s * (v - meia);
  const ret = ([x0, z0, x1, z1]: Ret, dx: number, dz: number): Ret => {
    const [a, b] = [x(x0 + dx), x(x1 + dx)];
    return [Math.min(a, b), z0 + dz, Math.max(a, b), z1 + dz];
  };
  const { x: cx, z: cz } = p.casa;
  const daCasa = (r: Ret) => ret(r, cx, cz);
  const doLote = ([x0, z0, x1, z1]: Ret) => ret([x0, noFundo(z0), x1, noFundo(z1)], 0, 0);
  const rumo = (r: Rumo): Rumo => (s > 0 || r[0] === 'z' ? r : r === 'x+' ? 'x-' : 'x+');
  const movel = (m: Movel, dx: number, z: number): Movel => ({ ...m, x: x(m.x + dx), z, giro: (s < 0 && (m.giro ?? 0) % 2 ? 4 - m.giro! : (m.giro ?? 0)) as 0 | 1 | 2 | 3 });
  const faixa = <T extends { de: number; ate: number }>(v: T, dx: number): T => ({ ...v, de: Math.min(x(v.de + dx), x(v.ate + dx)), ate: Math.max(x(v.de + dx), x(v.ate + dx)) });
  return {
    ...p,
    lote: { ...p.lote, fundo },
    casa: { x: 0, z: 0 },
    andares: p.andares.map((a) => ({
      ...a,
      ...(a.lajes && { lajes: a.lajes.map(daCasa) }),
      comodos: a.comodos.map((c) => ({ ...c, area: daCasa(c.area), ...(c.lampada && { lampada: [x(c.lampada[0] + cx), c.lampada[1] + cz] as const }) })),
      paredes: a.paredes.map((w) => {
        const emX = w.linha[1] === w.linha[3];
        const { menos, mais, ...resto } = w;
        // virando a planta, o lado de x menor de uma parede que anda em z passa a ser o de x maior
        const [m, n] = s < 0 && !emX ? [mais, menos] : [menos, mais];
        return {
          ...resto, linha: daCasa(w.linha), ...(m && { menos: m }), ...(n && { mais: n }),
          ...(w.vaos && { vaos: w.vaos.map((v) => (emX ? faixa(v, cx) : { ...v, de: v.de + cz, ate: v.ate + cz })) }),
        };
      }),
      moveis: a.moveis.map((m) => movel(m, cx, m.z + cz)),
    })),
    escadas: p.escadas.map((e) => ({ ...e, area: daCasa(e.area), para: rumo(e.para), ...(e.guarda && { guarda: rumo(e.guarda) }) })),
    blocos: p.blocos.map((b) => {
      const [x0, y0, z0, x1, y1, z1] = b.caixa;
      const r = daCasa([x0, z0, x1, z1]);
      return { ...b, caixa: [r[0], y0, r[1], r[2], y1, r[3]] as const };
    }),
    guardas: p.guardas.map((g) => ({ ...g, linha: daCasa(g.linha) })),
    portao: { ...faixa(p.portao, 0), abre: s > 0 ? p.portao.abre : p.portao.abre === 'esquerda' ? 'direita' : 'esquerda' },
    muros: p.muros.map((m) => ({ ...m, linha: doLote(m.linha), ...(m.portinha && { portinha: faixa(m.portinha, 0) }) })),
    lanternas: p.lanternas.map(([a, y, z]) => [x(a), y, noFundo(z)] as const),
    quintal: p.quintal.map((q) => ({ ...q, area: doLote(q.area) })).filter(({ area: [, z0, , z1] }) => z1 > z0),
    enfeites: p.enfeites.map((m) => movel(m, 0, noFundo(m.z))),
  };
}
