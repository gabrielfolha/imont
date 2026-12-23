/** Sorteio com semente: a rua sai igual toda vez. */
export function sorteio(semente: number): () => number {
  let s = semente >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Ruído suave que se repete a cada `periodo` células, em 0..1. */
export function ruidoRepetido(periodo: number, semente: number): (u: number, v: number) => number {
  const r = sorteio(semente);
  const grade = new Float32Array(periodo * periodo).map(() => r());
  const curva = (t: number) => t * t * (3 - 2 * t);
  return (u, v) => {
    const x = (u - Math.floor(u)) * periodo;
    const y = (v - Math.floor(v)) * periodo;
    const x0 = Math.floor(x) % periodo;
    const y0 = Math.floor(y) % periodo;
    const x1 = (x0 + 1) % periodo;
    const y1 = (y0 + 1) % periodo;
    const tx = curva(x - Math.floor(x));
    const ty = curva(y - Math.floor(y));
    const a = grade[y0 * periodo + x0]! * (1 - tx) + grade[y0 * periodo + x1]! * tx;
    const b = grade[y1 * periodo + x0]! * (1 - tx) + grade[y1 * periodo + x1]! * tx;
    return a * (1 - ty) + b * ty;
  };
}

/** Soma de oitavas do ruído repetido, em 0..1. */
export function nuvem(periodo: number, oitavas: number, semente: number): (u: number, v: number) => number {
  const camadas = Array.from({ length: oitavas }, (_, i) => ruidoRepetido(periodo << i, semente + i * 101));
  return (u, v) => {
    let soma = 0;
    let peso = 0;
    let forca = 1;
    for (const c of camadas) {
      soma += c(u, v) * forca;
      peso += forca;
      forca *= 0.5;
    }
    return soma / peso;
  };
}
