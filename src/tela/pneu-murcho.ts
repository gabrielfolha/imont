import { Mesh, MeshStandardMaterial, SphereGeometry } from 'three';
import type { ModeloCarro } from '../carros';
import { efeitoPressao } from '../fisica/calibragem';
import type { Carro } from '../fisica/carro';
import { limitar } from '../fisica/matematica';

/** Acima desta parte da pressão certa o flanco ainda não abre. */
const ABRE = 0.82;

const bojos = new WeakMap<ModeloCarro, Mesh[]>();
let forma: SphereGeometry | null = null;
let borracha: MeshStandardMaterial | null = null;

/** Quatro bolas achatadas no pé dos pneus: não giram com a roda, só viram com ela. */
function criar(m: ModeloCarro): Mesh[] {
  forma ??= new SphereGeometry(1, 14, 8);
  borracha ??= new MeshStandardMaterial({ name: 'pneuMurcho', color: '#17181a', roughness: 0.95 });
  return [0, 1, 2, 3].map(() => {
    const b = new Mesh(forma!, borracha!);
    b.visible = false;
    m.grupo.add(b);
    return b;
  });
}

/** O pneu murcho abre para os lados onde pisa. A roda já desce sozinha, pela física. Depois de `posicionar`. */
export function murchar(m: ModeloCarro, { rodas, pressao, calibragem, ficha }: Carro): void {
  const relacoes = pressao.map((p, i) => p / calibragem[i < 2 ? 0 : 1]);
  let quatro = bojos.get(m);
  if (!quatro) {
    if (relacoes.every((r) => r >= ABRE)) return;
    bojos.set(m, (quatro = criar(m)));
  }
  const { de, dd, te, td } = m.rodas;
  [de, dd, te, td].forEach(({ position, rotation }, i) => {
    const b = quatro[i]!;
    const r = relacoes[i]!;
    b.visible = r < ABRE;
    if (!b.visible) return;
    const k = limitar((ABRE - r) / ABRE, 0, 1);
    const desceu = rodas[i]!.amassado * (1 - efeitoPressao(r).dureza);
    const alto = 0.03 + 0.035 * k;
    b.scale.set((ficha.larguraPneu / 2) * (1.06 + 0.4 * k), alto, 0.11 + 0.11 * k);
    b.position.set(position.x, position.y - ficha.raioRoda + desceu + alto * 0.8, position.z);
    b.rotation.y = rotation.y;
    b.updateMatrixWorld(true);
  });
}
