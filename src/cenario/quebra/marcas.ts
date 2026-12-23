import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Mesh, MeshStandardMaterial } from 'three';
import { type V3, cruz, soma, somaVezes, unitario, vezes } from '../../fisica/matematica';
import { desenhar } from '../pintura';
import { sorteio } from '../ruido';

const MAXIMO = 40;
/** Desenhos diferentes na mesma textura, em fila. */
const VARIACOES = 4;

/** Reboco arrancado: miolo de tijolo e massa crua, borda quebrada e risco de tinta escura do para-choque. */
function texturaDeReboco() {
  const L = 256;
  return desenhar(L * VARIACOES, L, (c) => {
    const r = sorteio(1207);
    c.clearRect(0, 0, L * VARIACOES, L);
    for (let n = 0; n < VARIACOES; n++) {
      const [mx, my] = [L * (n + 0.5), L / 2];
      const mancha = (raio: number, achata: number, tremor: number, semente: number) => {
        c.beginPath();
        for (let k = 0; k <= 46; k++) {
          const a = (k / 46) * Math.PI * 2;
          const d = raio * (1 + tremor * (Math.sin(a * 3 + semente) * 0.5 + Math.sin(a * 7 + semente * 2) * 0.35 + (r() - 0.5) * 0.7));
          c.lineTo(mx + Math.cos(a) * d, my + Math.sin(a) * d * achata);
        }
        c.closePath();
      };
      const f = r() * 6;
      // pó e tinta raspada em volta
      for (let k = 0; k < 26; k++) {
        c.strokeStyle = `rgba(${k % 3 ? '40,38,36' : '214,206,192'},${0.1 + r() * 0.24})`;
        c.lineWidth = 1 + r() * 3;
        const y = my + (r() - 0.5) * L * 0.5;
        const x = mx + (r() - 0.5) * L * 0.3;
        c.beginPath();
        c.moveTo(x - L * (0.1 + r() * 0.24), y);
        c.lineTo(x + L * (0.1 + r() * 0.24), y + (r() - 0.5) * 10);
        c.stroke();
      }
      c.fillStyle = '#b9ab97';
      mancha(L * 0.33, 0.66, 0.24, f);
      c.fill();
      c.fillStyle = '#8f8375';
      mancha(L * 0.29, 0.62, 0.28, f);
      c.fill();
      c.save();
      c.clip();
      // no fundo do buraco aparece o tijolo
      for (let y = 0; y < 8; y++) {
        for (let x = -1; x < 6; x++) {
          if (r() < 0.25) continue;
          c.fillStyle = ['#9c4f33', '#a85c3c', '#8c452d'][Math.floor(r() * 3)]!;
          c.fillRect(mx - L / 2 + x * 52 + (y % 2) * 26, y * 32 + 2, 46, 26);
        }
      }
      c.fillStyle = 'rgba(60,50,42,.28)';
      for (let k = 0; k < 160; k++) c.fillRect(mx + (r() - 0.5) * L * 0.8, my + (r() - 0.5) * L * 0.6, 1 + r() * 4, 1 + r() * 4);
      c.restore();
      // sombra de cima dá a fundura
      c.strokeStyle = 'rgba(40,32,26,.6)';
      c.lineWidth = 4;
      c.beginPath();
      c.ellipse(mx, my + 5, L * 0.28, L * 0.175, 0, Math.PI * 1.1, Math.PI * 1.9);
      c.stroke();
      // rachas saindo do buraco
      c.strokeStyle = 'rgba(48,42,36,.75)';
      for (let k = 0; k < 6; k++) {
        const a = r() * Math.PI * 2;
        let [x, y] = [mx + Math.cos(a) * L * 0.26, my + Math.sin(a) * L * 0.17];
        c.lineWidth = 2.2;
        c.beginPath();
        c.moveTo(x, y);
        for (let e = 0; e < 5; e++) {
          x += Math.cos(a + (r() - 0.5) * 1.6) * 13;
          y += Math.sin(a + (r() - 0.5) * 1.6) * 13;
          c.lineTo(x, y);
        }
        c.stroke();
      }
    }
  });
}

/** Marcas de batida em muro, parede e pilar, numa malha só. Passou de quarenta, a mais velha dá lugar. */
export class Marcas {
  readonly malha: Mesh;
  private readonly pos = new BufferAttribute(new Float32Array(MAXIMO * 12), 3).setUsage(DynamicDrawUsage);
  private readonly normal = new BufferAttribute(new Float32Array(MAXIMO * 12), 3).setUsage(DynamicDrawUsage);
  private readonly uv = new BufferAttribute(new Float32Array(MAXIMO * 8), 2).setUsage(DynamicDrawUsage);
  private feitas = 0;

  constructor() {
    const g = new BufferGeometry();
    g.setAttribute('position', this.pos);
    g.setAttribute('normal', this.normal);
    g.setAttribute('uv', this.uv);
    g.setIndex(Array.from({ length: MAXIMO }, (_, i) => [0, 1, 2, 0, 2, 3].map((k) => i * 4 + k)).flat());
    g.setDrawRange(0, 0);
    this.malha = new Mesh(g, new MeshStandardMaterial({ map: texturaDeReboco(), transparent: true, depthWrite: false, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
    this.malha.frustumCulled = false;
    this.malha.receiveShadow = true;
    this.malha.visible = false;
  }

  /** Marca em `onde`, numa parede que olha para `fora`, com `largura` e `altura` em metros. */
  por(onde: V3, fora: V3, largura: number, altura: number): void {
    const i = this.feitas++ % MAXIMO;
    const lado = unitario(cruz([0, 1, 0], fora));
    const cima = cruz(fora, lado);
    const meio = somaVezes(onde, fora, 0.02);
    const variacao = Math.floor(Math.random() * VARIACOES);
    const vira = Math.random() < 0.5 ? 1 : -1;
    ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).forEach(([a, b], k) => {
      const p = soma(meio, soma(vezes(lado, (a * largura) / 2), vezes(cima, (b * altura) / 2)));
      this.pos.setXYZ(i * 4 + k, ...p);
      this.normal.setXYZ(i * 4 + k, ...fora);
      this.uv.setXY(i * 4 + k, (variacao + 0.5 + (a * vira) / 2) / VARIACOES, (b + 1) / 2);
    });
    this.pos.needsUpdate = this.normal.needsUpdate = this.uv.needsUpdate = true;
    this.mostrar();
  }

  limpar(): void {
    this.feitas = 0;
    this.mostrar();
  }

  private mostrar(): void {
    const n = Math.min(this.feitas, MAXIMO);
    this.malha.visible = n > 0;
    this.malha.geometry.setDrawRange(0, n * 6);
  }
}
