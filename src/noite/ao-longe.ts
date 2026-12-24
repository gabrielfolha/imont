import { AdditiveBlending, BufferAttribute, BufferGeometry, Points, ShaderMaterial } from 'three';
import type { Estacao, PecaVia } from '../real/formato';
import { COR_DO_POSTE } from './mapa-de-luz';
import { acendeEm, luzDaVia, sorteDoLugar } from './poste-aceso';

/** Metros entre um ponto de luz e o outro, na mesma rua, e a altura deles. */
const [PASSO, ALTO] = [34, 7];
/** Quantos cabem: a cidade inteira tem uns 13 mil. */
const CABEM = 18000;
/** De perto quem brilha é o poste de verdade: os pontos aparecem entre estas distâncias da câmera, em metros. */
const [SURGE, INTEIRO] = [470, 620];

const minuto = { value: 0 };

/** As ruas que ficam além dos blocos desenhados, vistas pelas luzes dos postes delas: a cidade acesa até o último morro. */
export class LuzesAoLonge {
  private readonly geo = new BufferGeometry();
  readonly pontos: Points;
  private n = 0;

  constructor() {
    this.geo.setAttribute('position', new BufferAttribute(new Float32Array(CABEM * 3), 3));
    this.geo.setAttribute('aceso', new BufferAttribute(new Float32Array(CABEM * 2), 2));
    this.geo.setDrawRange(0, 0);
    const cor = (c: { r: number; g: number; b: number }) => `vec3(${c.r.toFixed(3)}, ${c.g.toFixed(3)}, ${c.b.toFixed(3)})`;
    this.pontos = new Points(this.geo, new ShaderMaterial({
      uniforms: { minuto }, blending: AdditiveBlending, transparent: true, depthWrite: false,
      vertexShader: /* glsl */ `
        attribute vec2 aceso;
        uniform float minuto;
        varying vec3 vCor;
        void main() {
          vec4 p = viewMatrix * vec4(position, 1.0);
          float longe = length(p.xyz);
          float q = step(aceso.x, minuto) * smoothstep(${SURGE.toFixed(1)}, ${INTEIRO.toFixed(1)}, longe);
          // longe a luz perde força devagar: o ar da serra é limpo
          vCor = mix(${cor(COR_DO_POSTE.led)}, ${cor(COR_DO_POSTE.sodio)}, aceso.y) * q * (0.22 + 0.75 * exp(-longe / 1500.0));
          gl_Position = q > 0.0 ? projectionMatrix * p : vec4(2.0, 2.0, 2.0, 1.0);
          // o tamanho acompanha a tela: 1,6 ponto numa de 900 linhas, por 1 de densidade
          gl_PointSize = clamp(2600.0 / longe, 1.7, 3.6) * DENSIDADE;
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vCor;
        void main() {
          vec2 p = gl_PointCoord * 2.0 - 1.0;
          gl_FragColor = vec4(vCor * smoothstep(1.0, 0.25, dot(p, p)), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      defines: { DENSIDADE: Math.min(2, globalThis.devicePixelRatio ?? 1).toFixed(2) },
    }));
    this.pontos.frustumCulled = false;
    this.pontos.matrixAutoUpdate = false;
    this.pontos.renderOrder = 19;
  }

  /** As ruas da cidade toda, com a altura em cada estação. Uma vez só. */
  *espalhar(vias: readonly Pick<PecaVia, 'tipo' | 'estacoes' | 'trecho' | 'piso' | 'g'>[]): Generator<void> {
    const [pos, ace] = [this.geo.attributes['position']!, this.geo.attributes['aceso']!] as [BufferAttribute, BufferAttribute];
    let feitas = 0;
    for (const v of vias) {
      if (++feitas % 400 === 0) yield;
      if (v.tipo === 'rodovia' || v.tipo === 'servico') continue;
      const e = v.estacoes;
      const [a, b] = [e[0]!, e.at(-1)!];
      const central = Math.hypot(a.x, a.z) < 700;
      const luz = luzDaVia(v, v.trecho, central);
      let k = 1;
      for (let s = a.s + 8 + 12 * sorteDoLugar(a.x, a.z); s < b.s && this.n < CABEM; s += PASSO) {
        while (k < e.length - 1 && e[k]!.s < s) k++;
        const [p, q] = [e[k - 1]!, e[k]!] as [Estacao, Estacao];
        const t = Math.min(1, Math.max(0, (s - p.s) / (q.s - p.s || 1)));
        const { as, forca } = acendeEm(p.x + s, p.z, luz, v.tipo === 'avenida');
        if (!forca) continue;
        const lado = v.g + 0.5;
        pos.setXYZ(this.n, p.x + (q.x - p.x) * t + Math.cos(p.rumo) * lado, p.y + (q.y - p.y) * t + ALTO, p.z + (q.z - p.z) * t - Math.sin(p.rumo) * lado);
        ace.setXY(this.n, as, luz === 'sodio' ? 1 : 0);
        this.n++;
      }
    }
    pos.needsUpdate = ace.needsUpdate = true;
    this.geo.setDrawRange(0, this.n);
  }

  get quantos(): number {
    return this.n;
  }

  mostrar(sim: boolean, agora: number): void {
    this.pontos.visible = sim;
    minuto.value = agora;
  }
}
