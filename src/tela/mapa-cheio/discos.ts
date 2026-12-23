/** Um disco do mapa, em pontos de tela. */
export interface Disco {
  x: number;
  y: number;
  raio: number;
}

/** Entre a beira de dois discos, em pontos. */
const VAO = 3;
/** De quanto em quanto se gira em volta de quem está no caminho até achar lugar, em radianos. */
const GIRO = Math.PI / 8;
/** Dois lugares a menos disto um do outro são o mesmo ponto: não há para que lado ir. */
const MESMO_PONTO = 1;
/** Para onde vai quem está no mesmo ponto que outro: a direita, um pouco para baixo. */
const DE_PRAXE = 0.35;

const cobre = (a: Disco, b: Disco) => Math.hypot(a.x - b.x, a.y - b.y) < a.raio + b.raio + VAO - 0.01;

/**
 * Afasta os discos que se cobrem, cada um para o lado em que já estava. Quem vem primeiro na lista não sai do lugar; quem
 * não acha espaço em volta dele fica onde estava. A resposta vem na mesma ordem.
 */
export function espalhar(discos: readonly Disco[]): Disco[] {
  const postos: Disco[] = [];
  for (const d of discos) postos.push(encaixar(d, postos));
  return postos;
}

function encaixar(d: Disco, postos: readonly Disco[]): Disco {
  const tapa = postos.find((p) => cobre(p, d));
  if (!tapa) return d;
  const [dx, dy] = [d.x - tapa.x, d.y - tapa.y];
  const lado = Math.hypot(dx, dy) < MESMO_PONTO ? DE_PRAXE : Math.atan2(dy, dx);
  // em volta de cada vizinho que já está posto, do que ele encosta para os outros
  for (const p of [tapa, ...postos.filter((q) => q !== tapa && Math.hypot(q.x - tapa.x, q.y - tapa.y) < 90)]) {
    for (let i = 0; i <= Math.PI / GIRO; i++) {
      for (const giro of i ? [i, -i] : [0]) {
        const a = lado + giro * GIRO;
        const novo = { x: p.x + Math.cos(a) * (p.raio + d.raio + VAO), y: p.y + Math.sin(a) * (p.raio + d.raio + VAO), raio: d.raio };
        if (!postos.some((q) => cobre(q, novo))) return novo;
      }
    }
  }
  return d;
}
