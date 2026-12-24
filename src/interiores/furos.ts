import { type InstancedMesh, type Material, Matrix4, type Mesh } from 'three';
import { TABELAS } from './montar';
import type { Miolo } from './planta';

/*
 * O prédio da rua é cheio: chão, vitrine de mentira, porta desenhada. Onde há um interior montado, estes materiais deixam de
 * pintar o que cai dentro dele, e só nas malhas que encostam nele. O prédio continua o mesmo, e volta a ser cheio num quadro.
 */

const N = TABELAS.furos;

export class Furos {
  private readonly paraDentro = { value: new Matrix4() };
  private readonly caixas = { value: new Float32Array(N * 2 * 3) };
  private readonly quantos = { value: 0 };
  private readonly furados = new Map<Material, Material>();
  private readonly trocadas = new Map<Mesh, Material>();

  constructor(inteiros: Iterable<Material>) {
    for (const m of inteiros) if (!this.furados.has(m)) this.furados.set(m, this.furar(m));
  }

  /** Cada material inteiro e o furado dele, para a placa de vídeo conhecer antes da hora. */
  get pares(): Iterable<[Material, Material]> {
    return this.furados;
  }

  private furar(de: Material): Material {
    const m = de.clone();
    m.onBeforeCompile = (s, r) => {
      de.onBeforeCompile(s, r);
      Object.assign(s.uniforms, { furoDe: this.paraDentro, furos: this.caixas, quantosFuros: this.quantos });
      s.vertexShader = s.vertexShader.replace('void main() {', 'uniform mat4 furoDe;\nvarying vec3 vFuro;\nvoid main() {')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvFuro = (furoDe * modelMatrix * vec4(transformed, 1.0)).xyz;');
      s.fragmentShader = s.fragmentShader.replace('void main() {', /* glsl */ `uniform vec3 furos[${N * 2}];
uniform int quantosFuros;
varying vec3 vFuro;
void main() {
  for (int i = 0; i < ${N}; i++) {
    if (i >= quantosFuros) break;
    if (all(greaterThan(vFuro, furos[2 * i])) && all(lessThan(vFuro, furos[2 * i + 1]))) discard;
  }`);
    };
    const chave = de.customProgramCacheKey();
    m.customProgramCacheKey = () => `${chave} furado`;
    return m;
  }

  /** Onde não se pinta, no quadro de quem está montado. */
  abrir(caixas: readonly Miolo[], paraDentro: Matrix4): void {
    this.paraDentro.value.copy(paraDentro);
    this.quantos.value = Math.min(N, caixas.length);
    caixas.slice(0, N).forEach((c, i) => this.caixas.value.set(c, i * 6));
  }

  /** Estas malhas, e só elas, passam a ter os furos. */
  vestir(malhas: Iterable<Mesh>): void {
    for (const m of malhas) {
      if (this.trocadas.has(m) || (m as InstancedMesh).isInstancedMesh) continue;
      const furado = this.furados.get(m.material as Material);
      if (!furado) continue;
      this.trocadas.set(m, m.material as Material);
      m.material = furado;
    }
  }

  despir(): void {
    for (const [m, de] of this.trocadas) m.material = de;
    this.trocadas.clear();
    this.quantos.value = 0;
  }
}
