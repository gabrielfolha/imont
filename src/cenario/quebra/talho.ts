import { BufferAttribute, BufferGeometry, Vector3 } from 'three';
import { type V3, cruz, unitario } from '../../fisica/matematica';

/** Vértice solto: todos os atributos dele em fila, com a posição primeiro. */
type Vertice = number[];
interface Molde {
  nomes: string[];
  tamanhos: number[];
}

const abrir = (g: BufferGeometry): Molde & { vertices: Vertice[] } => {
  const nomes = ['position', ...Object.keys(g.attributes).filter((n) => n !== 'position')];
  const atributos = nomes.map((n) => g.attributes[n] as BufferAttribute);
  const vertices = Array.from({ length: atributos[0]!.count }, (_, i) => atributos.flatMap((a) => Array.from({ length: a.itemSize }, (_x, k) => a.getComponent(i, k))));
  return { nomes, tamanhos: atributos.map((a) => a.itemSize), vertices };
};

const fechar = ({ nomes, tamanhos }: Molde, vertices: readonly Vertice[]): BufferGeometry => {
  const g = new BufferGeometry();
  let salto = 0;
  nomes.forEach((nome, k) => {
    const n = tamanhos[k]!;
    const dados = new Float32Array(vertices.length * n);
    vertices.forEach((v, i) => {
      for (let c = 0; c < n; c++) dados[i * n + c] = v[salto + c]!;
    });
    g.setAttribute(nome, new BufferAttribute(dados, n));
    salto += n;
  });
  return g;
};

const meio = (a: Vertice, b: Vertice, t: number): Vertice => a.map((v, i) => v + (b[i]! - v) * t);

/** Separa os triângulos em cima e embaixo da altura `y`, partindo os que atravessam. `borda` são os pontos do corte. */
function separar(vertices: readonly Vertice[], y: number): { cima: Vertice[]; baixo: Vertice[]; borda: [Vertice, Vertice][] } {
  const cima: Vertice[] = [];
  const baixo: Vertice[] = [];
  const borda: [Vertice, Vertice][] = [];
  for (let i = 0; i < vertices.length; i += 3) {
    const t = [vertices[i]!, vertices[i + 1]!, vertices[i + 2]!];
    const acima = t.map((v) => v[1]! >= y);
    const quantos = acima.filter(Boolean).length;
    if (quantos === 3) cima.push(...t);
    else if (quantos === 0) baixo.push(...t);
    else {
      // gira até o vértice sozinho do lado dele ser o primeiro
      const so = acima.findIndex((a) => a === (quantos === 1));
      const [a, b, c] = [t[so]!, t[(so + 1) % 3]!, t[(so + 2) % 3]!];
      const ab = meio(a, b, (y - a[1]!) / (b[1]! - a[1]!));
      const ac = meio(a, c, (y - a[1]!) / (c[1]! - a[1]!));
      const [sozinho, par] = quantos === 1 ? [cima, baixo] : [baixo, cima];
      sozinho.push(a, ab, ac);
      par.push(ab, b, c, ab, c, ac);
      borda.push([ab, ac]);
    }
  }
  return { cima, baixo, borda };
}

export interface Talho {
  cima: BufferGeometry | null;
  baixo: BufferGeometry | null;
  /** Meio e raio do buraco que o corte deixou; nulo se nada foi cortado. */
  corte: { x: number; z: number; raio: number } | null;
}

/** Corta a peça na altura `y`. */
export function cortar(g: BufferGeometry, y: number): Talho {
  const { vertices, ...molde } = abrir(g);
  const { cima, baixo, borda } = separar(vertices, y);
  const pontos = borda.flat();
  let corte: Talho['corte'] = null;
  if (pontos.length > 0) {
    const [x, z] = [0, 2].map((k) => pontos.reduce((s, p) => s + p[k]!, 0) / pontos.length) as [number, number];
    corte = { x, z, raio: Math.max(...pontos.map((p) => Math.hypot(p[0]! - x, p[2]! - z))) };
  }
  return { cima: cima.length > 0 ? fechar(molde, cima) : null, baixo: baixo.length > 0 ? fechar(molde, baixo) : null, corte };
}

/** Abre a peça em cada altura, sem separar, para ela poder dobrar ali. */
export function vincar(g: BufferGeometry, alturas: readonly number[]): BufferGeometry {
  let { vertices } = abrir(g);
  for (const y of alturas) {
    const { cima, baixo } = separar(vertices, y);
    vertices = [...baixo, ...cima];
  }
  return fechar(abrir(g), vertices);
}

/**
 * Dobra a peça `angulo` radianos para o lado `para`, em curva entre as alturas `de` e `ate`. Escreve em `g` a partir
 * de `reta`, que é a mesma peça antes de dobrar.
 */
export function dobrar(g: BufferGeometry, reta: BufferGeometry, para: readonly [number, number], angulo: number, de: number, ate: number): void {
  const [px, pz] = para;
  const curva = Math.max(1e-4, angulo) / (ate - de);
  const p0 = reta.attributes.position as BufferAttribute;
  const n0 = reta.attributes.normal as BufferAttribute;
  const p = g.attributes.position as BufferAttribute;
  const n = g.attributes.normal as BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p0.getX(i), p0.getY(i), p0.getZ(i)];
    const na = curva * Math.min(Math.max(0, y - de), ate - de);
    const [s, c] = [Math.sin(na), Math.cos(na)];
    const resto = Math.max(0, y - ate);
    const frente = x * px + z * pz;
    const [lx, lz] = [x - frente * px, z - frente * pz];
    // a linha do meio segue um arco; cada fatia horizontal gira junto com ela
    const anda = (1 - c) / curva + resto * s + frente * c;
    const altura = Math.min(y, de) + s / curva + resto * c - frente * s;
    p.setXYZ(i, lx + anda * px, y <= de ? y : altura, lz + anda * pz);
    const [nx, ny, nz] = [n0.getX(i), n0.getY(i), n0.getZ(i)];
    const nf = nx * px + nz * pz;
    const novo = nf * c + ny * s;
    n.setXYZ(i, nx + (novo - nf) * px, ny * c - nf * s, nz + (novo - nf) * pz);
  }
  p.needsUpdate = n.needsUpdate = true;
}

/**
 * Parte ao meio, várias vezes, os lados compridos perto da batida: chapa lisa não tem onde amassar. Tudo em listas
 * de números, sem criar objeto, porque roda no quadro da batida.
 */
function refinar(g: BufferGeometry, centro: V3, raio: number, maximo: number): BufferGeometry {
  const nomes = ['position', ...Object.keys(g.attributes).filter((n) => n !== 'position')];
  const atributos = nomes.map((n) => g.attributes[n] as BufferAttribute);
  const salto = atributos.reduce((s, a) => s + a.itemSize, 0);
  const T = salto * 3;
  const VOLTAS = 9;
  const pilha = new Float64Array(T * (VOLTAS + 2));
  const niveis = new Uint8Array(VOLTAS + 2);
  let saida = new Float32Array(T * 4096);
  let feitos = 0;
  const lado = (a: number, b: number) => Math.hypot(pilha[a]! - pilha[b]!, pilha[a + 1]! - pilha[b + 1]!, pilha[a + 2]! - pilha[b + 2]!);
  const longe = (a: number) => Math.hypot(pilha[a]! - centro[0], pilha[a + 1]! - centro[1], pilha[a + 2]! - centro[2]);
  const triangulo = new Float64Array(T);
  for (let t = 0; t < atributos[0]!.count; t += 3) {
    let n = 0;
    for (let v = 0; v < 3; v++) for (const a of atributos) for (let c = 0; c < a.itemSize; c++) pilha[n++] = a.getComponent(t + v, c);
    niveis[0] = 0;
    for (let alto = 1; alto > 0; ) {
      const de = (alto - 1) * T;
      const pontas = [de, de + salto, de + 2 * salto];
      const lados = [lado(pontas[0]!, pontas[1]!), lado(pontas[1]!, pontas[2]!), lado(pontas[2]!, pontas[0]!)];
      const maior = Math.max(...lados);
      if (maior < maximo || niveis[alto - 1] === VOLTAS || Math.min(longe(pontas[0]!), longe(pontas[1]!), longe(pontas[2]!)) >= raio + maior) {
        if ((feitos + 1) * T > saida.length) {
          const mais = new Float32Array(saida.length * 2);
          mais.set(saida);
          saida = mais;
        }
        saida.set(pilha.subarray(de, de + T), feitos++ * T);
        alto--;
        continue;
      }
      // a e b são as pontas do lado comprido; cada metade fica com uma delas, com o meio e com c
      triangulo.set(pilha.subarray(de, de + T));
      const k = lados.indexOf(maior);
      const [a, b, c] = [k * salto, ((k + 1) % 3) * salto, ((k + 2) % 3) * salto];
      for (let e = 0; e < salto; e++) {
        const m = (triangulo[a + e]! + triangulo[b + e]!) / 2;
        pilha[de + e] = triangulo[a + e]!;
        pilha[de + salto + e] = pilha[de + T + e] = m;
        pilha[de + 2 * salto + e] = pilha[de + T + 2 * salto + e] = triangulo[c + e]!;
        pilha[de + T + salto + e] = triangulo[b + e]!;
      }
      niveis[alto] = ++niveis[alto - 1]!;
      alto++;
    }
  }
  const nova = new BufferGeometry();
  let em = 0;
  atributos.forEach((a, k) => {
    const dados = new Float32Array(feitos * 3 * a.itemSize);
    for (let v = 0; v < feitos * 3; v++) for (let c = 0; c < a.itemSize; c++) dados[v * a.itemSize + c] = saida[v * salto + em + c]!;
    nova.setAttribute(nomes[k]!, new BufferAttribute(dados, a.itemSize));
    em += a.itemSize;
  });
  return nova;
}

/**
 * Amassa a peça em volta de `centro`, para o lado `para`: o miolo afunda até `fundo` metros e em volta dele a chapa
 * estufa para fora até `borda`, com dobras que saem da batida como raios. Devolve uma peça nova, mais dividida.
 */
export function amassar(g: BufferGeometry, centro: V3, para: V3, { fundo, borda }: { fundo: number; borda: number }, raio: number): BufferGeometry {
  const nova = refinar(g, centro, raio, raio / 3);
  const u = unitario(cruz(Math.abs(para[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], para));
  const w = cruz(para, u);
  const [cx, cy, cz] = centro;
  const quanto = (x: number, y: number, z: number): number => {
    const [dx, dy, dz] = [(x - cx) / raio, (y - cy) / raio, (z - cz) / raio];
    const d2 = dx * dx + dy * dy + dz * dz;
    if (d2 > 6) return 0;
    const dobra = 1 - 2 * Math.abs(Math.sin(Math.atan2(dx * w[0] + dy * w[1] + dz * w[2], dx * u[0] + dy * u[1] + dz * u[2]) * 2.5 + 0.7));
    const e = Math.exp(-d2);
    return fundo * e * (1 + 0.3 * dobra * Math.min(1, d2)) - borda * d2 * Math.E * e * (0.55 + 0.45 * dobra);
  };
  const p = (nova.attributes.position as BufferAttribute).array;
  const n = (nova.attributes.normal as BufferAttribute).array;
  const E = 0.004;
  for (let i = 0; i < p.length; i += 3) {
    const [x, y, z] = [p[i]!, p[i + 1]!, p[i + 2]!];
    const k = quanto(x, y, z);
    if (k === 0) continue;
    // a luz acompanha a chapa torta: a normal gira com a inclinação do amassado naquele ponto
    const [sx, sy, sz] = [(quanto(x + E, y, z) - k) / E, (quanto(x, y + E, z) - k) / E, (quanto(x, y, z + E) - k) / E];
    const f = (n[i]! * para[0] + n[i + 1]! * para[1] + n[i + 2]! * para[2]) / Math.max(0.2, 1 + para[0] * sx + para[1] * sy + para[2] * sz);
    const [nx, ny, nz] = [n[i]! - sx * f, n[i + 1]! - sy * f, n[i + 2]! - sz * f];
    const t = Math.hypot(nx, ny, nz) || 1;
    n[i] = nx / t;
    n[i + 1] = ny / t;
    n[i + 2] = nz / t;
    p[i] = x + para[0] * k;
    p[i + 1] = y + para[1] * k;
    p[i + 2] = z + para[2] * k;
  }
  return nova;
}

/** Fecha o corte com lascas em pé: miolo claro de madeira partida, ou concreto quebrado se `alto` é pequeno. */
export function farpas({ x, z, raio }: NonNullable<Talho['corte']>, y: number, alto: number, cima: boolean, r: () => number): BufferGeometry {
  const pontos: number[] = [];
  const sinal = cima ? 1 : -1;
  const LADOS = 14;
  const ANEIS = 3;
  const altura = Array.from({ length: ANEIS }, () => Array.from({ length: LADOS }, () => r() ** 2 * alto * sinal));
  const ponto = (anel: number, k: number): V3 => {
    if (anel === 0) return [x, y + altura[0]![0]!, z];
    const a = ((k % LADOS) / LADOS) * Math.PI * 2 + anel * 0.2;
    const d = (raio * anel) / ANEIS;
    return [x + Math.cos(a) * d, y + (anel === ANEIS ? 0 : altura[anel]![k % LADOS]!), z + Math.sin(a) * d];
  };
  const face = (a: V3, b: V3, c: V3) => pontos.push(...a, ...(cima ? [...c, ...b] : [...b, ...c]));
  for (let k = 0; k < LADOS; k++) {
    face(ponto(0, 0), ponto(1, k), ponto(1, k + 1));
    for (let n = 1; n < ANEIS; n++) {
      face(ponto(n, k), ponto(n + 1, k), ponto(n + 1, k + 1));
      face(ponto(n, k), ponto(n + 1, k + 1), ponto(n, k + 1));
    }
  }
  // lascas compridas na beirada, do lado em que a casca rasgou
  for (let k = 0; k < 11; k++) {
    const a = r() * Math.PI * 2;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const d = raio * (0.55 + r() * 0.4);
    const l = raio * (0.12 + r() * 0.14);
    const h = alto * (0.25 + r() ** 2 * 1.5) * sinal;
    const base = new Vector3(x + c * d, y, z + s * d);
    const topo: V3 = [base.x + c * l * 0.6, y + h, base.z + s * l * 0.6];
    const e: V3 = [base.x - s * l, y - 0.01 * sinal, base.z + c * l];
    const f: V3 = [base.x + s * l, y - 0.01 * sinal, base.z - c * l];
    const g: V3 = [base.x - c * l, y - 0.01 * sinal, base.z - s * l];
    for (const [p, q] of [[e, f], [f, g], [g, e]] as const) face(topo, p, q);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pontos), 3));
  g.computeVertexNormals();
  return g;
}
