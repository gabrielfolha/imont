import type { V3 } from '../../fisica/matematica';
import type { DadosDoCorpo } from './dados';
import type { Mapa } from './molde';

/** Um ponto do mapa do corpo, para as contas de corte. */
export interface PontoDoMapa {
  p: V3;
  parte: number;
  s: number;
  volta: number;
}
/** Positivo do lado de dentro da peça, em metros até a beirada (mais ou menos). */
export type Linha = (q: PontoDoMapa) => number;

/**
 * Um pedaço da pele cortado por linhas, igual para todo mundo: cada ponto é uma mistura de até quatro pontos do corpo.
 * A roupa, a gola e o cinto nascem daqui e só depois se afastam da pele de cada pessoa.
 */
export interface Recorte {
  n: number;
  /** Quatro pontos do corpo e pesos por ponto. */
  de: Uint16Array;
  peso: Float32Array;
  faces: number[];
  /** Ponto no mapa do corpo. */
  mapa: PontoDoMapa[];
  /** Metros de cada ponto até cada linha de corte. */
  ate: Float32Array[];
  /** Ossos, pesos (somam 255) e luz do céu, já misturados: são iguais para todo mundo. */
  ossos: Uint8Array;
  pesos: Uint8Array;
  luz: Float32Array;
  /** Beiradas cortadas: qual linha cortou e os pontos em ordem, fechados ou não. */
  beiras: { linha: number; pontos: number[]; fechada: boolean }[];
}

interface Vertice {
  refs: [number, number][];
  f: number[];
}

/**
 * Corta as faces do nível pelas linhas. Sem linha nenhuma, devolve tudo que `cabe`.
 * As linhas de `partir` só dividem as faces, sem tirar nada: servem para mudar de pano numa costura.
 */
export function recortar(d: DadosDoCorpo, m: Mapa, nivel: number, cabe: (parte: number) => boolean, cortes: readonly Linha[], partir: readonly Linha[] = []): Recorte {
  const linhas = [...partir, ...cortes];
  const faces = d.niveis[nivel]!.faces;
  const ponto = (i: number): PontoDoMapa => ({ p: [m.p[i * 3]!, m.p[i * 3 + 1]!, m.p[i * 3 + 2]!], parte: m.parte[i]!, s: m.s[i]!, volta: m.volta[i]! });
  const lista: Vertice[] = [];
  const ja = new Map<number, number>();
  const pega = (i: number): number => {
    let q = ja.get(i);
    if (q === undefined) {
      const x = ponto(i);
      q = lista.push({ refs: [[i, 1]], f: linhas.map((l) => l(x)) }) - 1;
      ja.set(i, q);
    }
    return q;
  };
  let tris: number[][] = [];
  for (let t = 0; t < faces.length; t += 3) {
    const l = [faces[t]!, faces[t + 1]!, faces[t + 2]!];
    if (l.every((i) => cabe(m.parte[i]!))) tris.push(l.map(pega));
  }
  const corte: (Set<number> | null)[] = [];
  linhas.forEach((_, c) => {
    const novos = new Map<number, number>();
    const naLinha = new Set<number>();
    corte.push(naLinha);
    const cruza = (a: number, b: number): number => {
      const chave = a < b ? a * 65536 + b : b * 65536 + a;
      let q = novos.get(chave);
      if (q === undefined) {
        const [va, vb] = [lista[a]!, lista[b]!];
        const t = va.f[c]! / (va.f[c]! - vb.f[c]!);
        const soma = new Map<number, number>();
        for (const [i, w] of va.refs) soma.set(i, w * (1 - t));
        for (const [i, w] of vb.refs) soma.set(i, (soma.get(i) ?? 0) + w * t);
        const refs = [...soma].sort((x, y) => y[1] - x[1]).slice(0, 4);
        const total = refs.reduce((s, x) => s + x[1], 0);
        q = lista.push({ refs: refs.map(([i, w]) => [i, w / total]), f: va.f.map((x, k) => x + (vb.f[k]! - x) * t) }) - 1;
        lista[q]!.f[c] = 0;
        // o que já estava na beirada de outro corte continua nela
        for (let k = 0; k < c; k++) if (corte[k]!.has(a) && corte[k]!.has(b)) corte[k]!.add(q);
        novos.set(chave, q);
        naLinha.add(q);
      }
      return q;
    };
    const sai: number[][] = [];
    // o quadrilátero é partido pela diagonal mais curta no mapa
    const por = (poli: number[]) => {
      if (poli.length < 4) {
        sai.push(poli);
        return;
      }
      const dist = (x: number, y: number) => {
        const [u, v] = [misturaP(lista[x]!, m), misturaP(lista[y]!, m)];
        return Math.hypot(u[0] - v[0], u[1] - v[1], u[2] - v[2]);
      };
      if (dist(poli[0]!, poli[2]!) <= dist(poli[1]!, poli[3]!)) sai.push([poli[0]!, poli[1]!, poli[2]!], [poli[0]!, poli[2]!, poli[3]!]);
      else sai.push([poli[1]!, poli[2]!, poli[3]!], [poli[1]!, poli[3]!, poli[0]!]);
    };
    const guarda = c < partir.length;
    for (const t of tris) {
      const dentro = t.map((i) => lista[i]!.f[c]! > 0);
      if (dentro.every(Boolean)) sai.push(t);
      else if (!dentro.some(Boolean)) {
        if (guarda) sai.push(t);
      } else {
        const [poli, resto]: [number[], number[]] = [[], []];
        for (let k = 0; k < 3; k++) {
          const j = (k + 1) % 3;
          (dentro[k] ? poli : resto).push(t[k]!);
          if (dentro[k] !== dentro[j]) {
            const q = cruza(t[k]!, t[j]!);
            poli.push(q);
            resto.push(q);
          }
        }
        por(poli);
        if (guarda) por(resto);
      }
    }
    tris = sai;
  });

  // só os pontos que sobraram, em ordem
  const novo = new Map<number, number>();
  const quem: number[] = [];
  const faces2 = tris.flatMap((t) => t.map((i) => {
    let q = novo.get(i);
    if (q === undefined) {
      q = quem.push(i) - 1;
      novo.set(i, q);
    }
    return q;
  }));
  const n = quem.length;
  const de = new Uint16Array(n * 4);
  const peso = new Float32Array(n * 4);
  const [ossos, pesos, luz] = [new Uint8Array(n * 4), new Uint8Array(n * 4), new Float32Array(n)];
  const pontos = quem.map((v, i) => {
    const { refs } = lista[v]!;
    const soma = new Map<number, number>();
    refs.forEach(([q, w], k) => {
      de[i * 4 + k] = q;
      peso[i * 4 + k] = w;
      luz[i]! += d.luz[q]! * w;
      for (let b = 0; b < 4; b++) if (d.pesos[q * 4 + b]) soma.set(d.ossos[q * 4 + b]!, (soma.get(d.ossos[q * 4 + b]!) ?? 0) + d.pesos[q * 4 + b]! * w);
    });
    const l = [...soma].sort((x, y) => y[1] - x[1]).slice(0, 4);
    const total = l.reduce((s, x) => s + x[1], 0);
    let resto = 255;
    l.forEach(([b, w], k) => {
      const q = k === l.length - 1 ? resto : Math.min(resto, Math.round((w / total) * 255));
      ossos[i * 4 + k] = b;
      pesos[i * 4 + k] = q;
      resto -= q;
    });
    return misturar(refs, ponto);
  });
  const ate = cortes.map((_, c) => Float32Array.from(quem, (v) => lista[v]!.f[partir.length + c]!));
  const naBeira = corte.slice(partir.length).map((s) => new Set([...s!].flatMap((i) => (novo.has(i) ? [novo.get(i)!] : []))));
  return { n, de, peso, faces: faces2, mapa: pontos, ate, ossos, pesos, luz, beiras: beiradas(faces2, naBeira) };
}

/** Cada face vira quatro. As beiradas ficam no mesmo lugar, com o dobro de pontos. */
export function dividir(r: Recorte): Recorte {
  const pai: [number, number][] = Array.from({ length: r.n }, (_, i) => [i, i]);
  const meio = new Map<number, number>();
  const entre = (a: number, b: number): number => {
    const c = a < b ? a * 65536 + b : b * 65536 + a;
    let q = meio.get(c);
    if (q === undefined) {
      q = pai.push([a, b]) - 1;
      meio.set(c, q);
    }
    return q;
  };
  const faces: number[] = [];
  for (let t = 0; t < r.faces.length; t += 3) {
    const [a, b, c] = [r.faces[t]!, r.faces[t + 1]!, r.faces[t + 2]!];
    const [ab, bc, ca] = [entre(a, b), entre(b, c), entre(c, a)];
    faces.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
  }
  const n = pai.length;
  const quatro = (l: ArrayLike<number>, peso: ArrayLike<number>, i: number, total: number): [number, number][] => {
    const soma = new Map<number, number>();
    for (const v of pai[i]!) for (let k = v * 4; k < v * 4 + 4; k++) if (peso[k]) soma.set(l[k]!, (soma.get(l[k]!) ?? 0) + peso[k]! / 2);
    const q = [...soma].sort((x, y) => y[1] - x[1]).slice(0, 4);
    const s = q.reduce((t, x) => t + x[1], 0);
    return q.map(([j, w]) => [j, (w / s) * total]);
  };
  const novo: Recorte = { n, de: new Uint16Array(n * 4), peso: new Float32Array(n * 4), faces, mapa: [], ate: r.ate.map((f) => Float32Array.from(pai, ([a, b]) => (f[a]! + f[b]!) / 2)), ossos: new Uint8Array(n * 4), pesos: new Uint8Array(n * 4), luz: Float32Array.from(pai, ([a, b]) => (r.luz[a]! + r.luz[b]!) / 2), beiras: [] };
  for (let i = 0; i < n; i++) {
    quatro(r.de, r.peso, i, 1).forEach(([j, w], k) => {
      novo.de[i * 4 + k] = j;
      novo.peso[i * 4 + k] = w;
    });
    let resto = 255;
    quatro(r.ossos, r.pesos, i, 255).forEach(([j, w], k, l) => {
      const q = k === l.length - 1 ? resto : Math.min(resto, Math.round(w));
      novo.ossos[i * 4 + k] = j;
      novo.pesos[i * 4 + k] = q;
      resto -= q;
    });
    const [a, b] = [r.mapa[pai[i]![0]]!, r.mapa[pai[i]![1]]!];
    novo.mapa.push({ p: [0, 1, 2].map((k) => (a.p[k]! + b.p[k]!) / 2) as unknown as V3, parte: a.parte, s: (a.s + b.s) / 2, volta: a.volta });
  }
  novo.beiras = r.beiras.map((b) => {
    const pontos: number[] = [];
    b.pontos.forEach((i, k) => {
      pontos.push(i);
      const j = b.pontos[k + 1] ?? (b.fechada ? b.pontos[0]! : -1);
      if (j >= 0) pontos.push(entre(i, j));
    });
    return { ...b, pontos };
  });
  return novo;
}

const misturaP = (v: Vertice, m: Mapa): V3 => {
  const r: [number, number, number] = [0, 0, 0];
  for (const [i, w] of v.refs) for (let k = 0; k < 3; k++) r[k]! += m.p[i * 3 + k]! * w;
  return r;
};

function misturar(refs: readonly [number, number][], ponto: (i: number) => PontoDoMapa): PontoDoMapa {
  if (refs.length === 1) return ponto(refs[0]![0]);
  const q = refs.map(([i, w]) => [ponto(i), w] as const);
  const dono = q[0]![0];
  let [s, sen, cos, t] = [0, 0, 0, 0];
  const p: [number, number, number] = [0, 0, 0];
  for (const [x, w] of q) {
    for (let k = 0; k < 3; k++) p[k]! += x.p[k]! * w;
    // de partes diferentes o "ao longo" não se mistura
    if (x.parte !== dono.parte) continue;
    s += x.s * w;
    sen += Math.sin(x.volta) * w;
    cos += Math.cos(x.volta) * w;
    t += w;
  }
  return { p, parte: dono.parte, s: s / t, volta: Math.atan2(sen, cos) };
}

/** Junta as arestas de fora em voltas, separadas pela linha que as cortou. */
function beiradas(faces: readonly number[], cortes: readonly ReadonlySet<number>[]): Recorte['beiras'] {
  const conta = new Map<number, number>();
  const chave = (a: number, b: number) => a * 65536 + b;
  for (let t = 0; t < faces.length; t += 3) for (let k = 0; k < 3; k++) conta.set(chave(faces[t + k]!, faces[t + ((k + 1) % 3)]!), 1);
  const segue = cortes.map(() => new Map<number, number>());
  for (const c of conta.keys()) {
    const [a, b] = [Math.floor(c / 65536), c % 65536];
    if (conta.has(chave(b, a))) continue;
    const l = cortes.findIndex((s) => s.has(a) && s.has(b));
    if (l >= 0) segue[l]!.set(a, b);
  }
  const saida: Recorte['beiras'] = [];
  segue.forEach((prox, linha) => {
    const chega = new Set(prox.values());
    const usados = new Set<number>();
    const anda = (de: number) => {
      const pontos = [de];
      usados.add(de);
      let i = prox.get(de);
      while (i !== undefined && !usados.has(i)) {
        pontos.push(i);
        usados.add(i);
        i = prox.get(i);
      }
      if (pontos.length > 1) saida.push({ linha, pontos, fechada: i === de });
    };
    for (const a of prox.keys()) if (!chega.has(a) && !usados.has(a)) anda(a);
    for (const a of prox.keys()) if (!usados.has(a)) anda(a);
  });
  return saida;
}
