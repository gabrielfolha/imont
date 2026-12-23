import { Color, type DirectionalLight, type FogExp2, type HemisphereLight, type Mesh, type Object3D, type Scene, type ShaderMaterial, SpotLight } from 'three';

/** Quanto sobra de cada luz numa hora do dia. As cores multiplicam as do meio da tarde, que é como a cidade foi pintada. */
interface Hora {
  /** Minutos desde a meia-noite. */
  m: number;
  sol: number;
  corSol: string;
  ceu: string;
  /** A luz que vem de todo lado. */
  ambiente: number;
}

const HORAS: readonly Hora[] = [
  { m: 360, sol: 0.3, corSol: '#ffb27a', ceu: '#a58a8c', ambiente: 0.6 },
  { m: 540, sol: 0.92, corSol: '#fff4e4', ceu: '#ffffff', ambiente: 1 },
  { m: 960, sol: 1, corSol: '#ffffff', ceu: '#ffffff', ambiente: 1 },
  { m: 1070, sol: 0.9, corSol: '#ffd09a', ceu: '#f3dccb', ambiente: 0.9 },
  { m: 1140, sol: 0.5, corSol: '#ff9d62', ceu: '#a8808a', ambiente: 0.62 },
  { m: 1200, sol: 0.14, corSol: '#8ea6e6', ceu: '#2f3a63', ambiente: 0.34 },
  { m: 1290, sol: 0.1, corSol: '#8ea6e6', ceu: '#121a34', ambiente: 0.26 },
  { m: 1700, sol: 0.1, corSol: '#8ea6e6', ceu: '#121a34', ambiente: 0.26 },
];

export interface LuzDaHora {
  sol: number;
  corSol: Color;
  ceu: Color;
  ambiente: number;
}

export function luzDe(minuto: number): LuzDaHora {
  const i = Math.max(1, HORAS.findIndex((h) => h.m >= minuto));
  const [a, b] = [HORAS[i - 1]!, HORAS[i]!];
  const u = Math.min(1, Math.max(0, (minuto - a.m) / (b.m - a.m)));
  const entre = (p: number, q: number) => p + (q - p) * u;
  return { sol: entre(a.sol, b.sol), ambiente: entre(a.ambiente, b.ambiente), corSol: new Color(a.corSol).lerp(new Color(b.corSol), u), ceu: new Color(a.ceu).lerp(new Color(b.ceu), u) };
}

/** De quanta luz do dia para baixo o farol acende, e com quanta ele está cheio. */
const [ACENDE, CHEIO] = [0.95, 0.4];
/** Quanto do farol aparece nesta hora, de 0 a 1. */
export const farolDe = (l: LuzDaHora): number => Math.min(1, Math.max(0, (ACENDE - (l.sol + l.ambiente) / 2) / (ACENDE - CHEIO)));
/** Força do farol no chão, a altura da lâmpada e a que distância do carro o facho bate no chão, em metros. */
const [FAROL, LAMPADA, FACHO] = [40, 0.65, 15];

/** Escurece e tinge a cena conforme a hora, a partir de como ela foi montada. Só mexe em números: nenhum shader se refaz depois do primeiro quadro. */
export class LuzDoDia {
  private readonly tinta = { value: new Color(1, 1, 1) };
  private readonly base: { sol: number; corSol: Color; neblina: Color; ambiente: number };
  private readonly doCeu: { luz: HemisphereLight; forca: number }[];
  private antes = -1;
  /** Os dois faróis do carro em uso, num facho só. Existe desde o começo, apagado: uma luz a mais no meio do jogo refaria todos os shaders. */
  private readonly farol = new SpotLight('#ffe6bd', 0, 48, 0.52, 0.8, 1.2);

  constructor(private readonly cena: Scene, private readonly sol: DirectionalLight, ceu: Mesh) {
    this.base = { sol: sol.intensity, corSol: sol.color.clone(), neblina: (cena.fog as FogExp2).color.clone(), ambiente: cena.environmentIntensity };
    this.doCeu = cena.children.filter((o): o is HemisphereLight => 'isHemisphereLight' in o).map((luz) => ({ luz, forca: luz.intensity }));
    const m = ceu.material as ShaderMaterial;
    m.uniforms.tinta = this.tinta;
    m.fragmentShader = m.fragmentShader.replace('void main() {', 'uniform vec3 tinta;\nvoid main() {').replace('gl_FragColor = vec4(c, 1.0);', 'gl_FragColor = vec4(c * tinta, 1.0);');
    cena.add(this.farol, this.farol.target);
  }

  /** Depois que o carro em uso foi posto na cena. */
  seguir(carro: Object3D, comprimento: number): void {
    const { farol } = this;
    if (!farol.intensity) return;
    carro.localToWorld(farol.position.set(0, LAMPADA, comprimento / 2 - 0.1));
    carro.localToWorld(farol.target.position.set(0, 0, comprimento / 2 + FACHO));
    farol.target.updateMatrixWorld();
  }

  /** De minuto em minuto do jogo basta: a olho, a luz muda sem degrau. */
  mostrar(minuto: number): void {
    const agora = Math.round(minuto);
    if (agora === this.antes) return;
    this.antes = agora;
    const { base, cena, sol } = this;
    const l = luzDe(agora);
    sol.intensity = base.sol * l.sol;
    sol.color.copy(base.corSol).multiply(l.corSol);
    this.tinta.value.copy(l.ceu);
    (cena.fog as FogExp2).color.copy(base.neblina).multiply(l.ceu);
    cena.environmentIntensity = base.ambiente * l.ambiente;
    this.farol.intensity = FAROL * farolDe(l);
    for (const { luz, forca } of this.doCeu) luz.intensity = forca * l.ambiente;
  }
}
