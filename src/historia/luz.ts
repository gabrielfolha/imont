import { Color, type DirectionalLight, type FogExp2, type HemisphereLight, type Mesh, type Object3D, type Scene, type ShaderMaterial, SpotLight, Vector3 } from 'three';
import { DIRECAO_SOL } from '../cenario/ceu';
import { AR_DA_NOITE, CEU_DA_NOITE, POENTE, doCeuDaNoite, fechouEm } from '../noite/ceu';
import { farolDoJogador } from '../noite/farol';

/** Quanto sobra de cada luz numa hora do dia. As cores multiplicam as do meio da tarde, que é como a cidade foi pintada. */
interface Hora {
  /** Minutos desde a meia-noite. */
  m: number;
  sol: number;
  corSol: string;
  ceu: string;
  /** A luz que vem de todo lado. */
  ambiente: number;
  /** De onde vem o sol, em graus: do norte para o leste, e acima do horizonte. */
  rumo: number;
  altura: number;
  /** Quanto o horizonte está dourado, de 0 a 1. */
  dourado: number;
}

const GRAU = Math.PI / 180;
/** A neblina da hora dourada. */
const DOURADA = new Color('#e2c3a0');
/** Quando o sol some. */
const POE = 1165;
const HORAS: readonly Hora[] = [
  { m: 360, sol: 0.3, corSol: '#ffb27a', ceu: '#a58a8c', ambiente: 0.6, rumo: 108, altura: 6, dourado: 1 },
  { m: 540, sol: 0.92, corSol: '#fff4e4', ceu: '#ffffff', ambiente: 1, rumo: 84, altura: 34, dourado: 0.2 },
  { m: 720, sol: 1, corSol: '#ffffff', ceu: '#ffffff', ambiente: 1, rumo: 30, altura: 62, dourado: 0 },
  { m: 960, sol: 1, corSol: '#ffffff', ceu: '#ffffff', ambiente: 1, rumo: -66, altura: 40, dourado: 0.15 },
  { m: 1070, sol: 0.9, corSol: '#ffd09a', ceu: '#f3dccb', ambiente: 0.9, rumo: -84, altura: 20, dourado: 0.8 },
  { m: 1110, sol: 0.64, corSol: '#ffb073', ceu: '#cfa79f', ambiente: 0.76, rumo: -92, altura: 11, dourado: 1 },
  // o sol se põe e, apagado, dá o lugar à lua: a sombra troca de lado sem ninguém ver
  { m: POE, sol: 0, corSol: '#ff8f55', ceu: '#6b5f7b', ambiente: 0.52, rumo: -100, altura: 2, dourado: 1 },
  { m: POE + 0.01, sol: 0, corSol: '#8ea6e6', ceu: '#6b5f7b', ambiente: 0.52, rumo: 40, altura: 40, dourado: 1 },
  { m: 1200, sol: 0.1, corSol: '#8ea6e6', ceu: '#2f3a63', ambiente: 0.36, rumo: 38, altura: 42, dourado: 0.4 },
  { m: 1290, sol: 0.1, corSol: '#8ea6e6', ceu: '#121a34', ambiente: 0.3, rumo: 30, altura: 46, dourado: 0 },
  { m: 1700, sol: 0.1, corSol: '#8ea6e6', ceu: '#121a34', ambiente: 0.3, rumo: -20, altura: 50, dourado: 0 },
];

export interface LuzDaHora {
  sol: number;
  corSol: Color;
  ceu: Color;
  ambiente: number;
  /** Do chão para o sol, ou para a lua. */
  direcao: Vector3;
  dourado: number;
}

export function luzDe(minuto: number): LuzDaHora {
  const i = Math.max(1, HORAS.findIndex((h) => h.m >= minuto));
  const [a, b] = [HORAS[i - 1]!, HORAS[i]!];
  const u = Math.min(1, Math.max(0, (minuto - a.m) / (b.m - a.m)));
  const entre = (p: number, q: number) => p + (q - p) * u;
  const [rumo, altura] = [entre(a.rumo, b.rumo) * GRAU, entre(a.altura, b.altura) * GRAU];
  return {
    sol: entre(a.sol, b.sol),
    ambiente: entre(a.ambiente, b.ambiente),
    corSol: new Color(a.corSol).lerp(new Color(b.corSol), u),
    ceu: new Color(a.ceu).lerp(new Color(b.ceu), u),
    direcao: new Vector3(Math.sin(rumo) * Math.cos(altura), Math.sin(altura), -Math.cos(rumo) * Math.cos(altura)),
    dourado: entre(a.dourado, b.dourado),
  };
}

/** Sol a pino clareia muito mais o chão que sol baixo. O olho se acostuma: a força cede quando ele sobe, e nunca passa disto quando desce. */
const [ACOSTUMA, BAIXO] = [0.7, 0.2];

/** De quanta luz do dia para baixo o farol acende, e com quanta ele está cheio. */
const [ACENDE, CHEIO] = [0.95, 0.4];
/** Quanto do farol aparece nesta hora, de 0 a 1. */
export const farolDe = (l: LuzDaHora): number => Math.min(1, Math.max(0, (ACENDE - (l.sol + l.ambiente) / 2) / (ACENDE - CHEIO)));
/** Força do farol, a altura da lâmpada e até onde ele chega, em metros. O desenho do facho, com os dois faróis e o corte da luz baixa, está em src/noite/farol.ts. */
const [FAROL, LAMPADA, ALCANCE] = [15, 0.66, 95];

/** Escurece e tinge a cena conforme a hora, a partir de como ela foi montada. Só mexe em números: nenhum shader se refaz depois do primeiro quadro. */
export class LuzDoDia {
  private readonly tinta = { value: new Color(1, 1, 1) };
  private readonly dourado = { value: 0 };
  private readonly base: { sol: number; corSol: Color; altura: number; neblina: Color; ambiente: number };
  private readonly doCeu: { luz: HemisphereLight; forca: number }[];
  private antes = -1;
  /** Quem mais acende quando escurece: recebe de 0 (dia claro) a 1 (noite), como o farol. */
  aoEscurecer: (quanto: number) => void = () => undefined;
  /** Os dois faróis do carro em uso, num facho só. Existe desde o começo, apagado: uma luz a mais no meio do jogo refaria todos os shaders. */
  private readonly farol = new SpotLight('#ffe9c9', 0, ALCANCE, 1.05, 0.25, 0.8);

  constructor(private readonly cena: Scene, private readonly sol: DirectionalLight, ceu: Mesh) {
    this.base = { sol: sol.intensity, corSol: sol.color.clone(), altura: DIRECAO_SOL.y, neblina: (cena.fog as FogExp2).color.clone(), ambiente: cena.environmentIntensity };
    this.doCeu = cena.children.filter((o): o is HemisphereLight => 'isHemisphereLight' in o).map((luz) => ({ luz, forca: luz.intensity }));
    const m = ceu.material as ShaderMaterial;
    m.uniforms.tinta = this.tinta;
    m.uniforms.dourado = this.dourado;
    Object.assign(m.uniforms, doCeuDaNoite);
    m.fragmentShader = m.fragmentShader
      .replace('void main() {', `uniform vec3 tinta;\nuniform float dourado;\n${CEU_DA_NOITE}\nvoid main() {`)
      .replace(/vec3 baixo = (.+);/, 'vec3 baixo = mix($1, vec3(1.02, 0.7, 0.44), dourado);')
      .replace('gl_FragColor = vec4(c, 1.0);', `${POENTE}\ngl_FragColor = vec4(fechou < 1.0 ? mix(c * tinta, fechou > 0.0 ? ceuDaNoite(d, sol, m) : vec3(0.0), fechou) : ceuDaNoite(d, sol, m), 1.0);`);
    cena.add(this.farol, this.farol.target);
  }

  /** Depois que o carro em uso foi posto na cena. */
  seguir(carro: Object3D, comprimento: number): void {
    const { farol } = this;
    if (!farol.intensity) return;
    carro.localToWorld(farol.position.set(0, LAMPADA, comprimento / 2 - 0.1));
    carro.localToWorld(farol.target.position.set(0, LAMPADA, comprimento / 2 + 10));
    farol.target.updateMatrixWorld();
  }

  /** Luz alta e luz baixa. Devolve o que dizer na tela. */
  trocarFacho(): string {
    if (!this.farol.intensity) return 'O farol acende sozinho quando escurece';
    farolDoJogador.alta = farolDoJogador.alta ? 0 : 1;
    return farolDoJogador.alta ? 'Luz alta' : 'Luz baixa';
  }

  /** De tanto em tanto basta: a olho, a luz muda e a sombra anda sem degrau. */
  mostrar(minuto: number): void {
    const agora = Math.round(minuto * 5) / 5;
    if (agora === this.antes) return;
    this.antes = agora;
    const { base, cena, sol } = this;
    const l = luzDe(agora);
    DIRECAO_SOL.copy(l.direcao);
    sol.intensity = base.sol * l.sol * (base.altura / Math.max(BAIXO, l.direcao.y)) ** ACOSTUMA;
    sol.color.copy(base.corSol).multiply(l.corSol);
    this.tinta.value.copy(l.ceu);
    this.dourado.value = l.dourado;
    const fechou = (doCeuDaNoite.fechou.value = fechouEm(agora));
    (cena.fog as FogExp2).color.copy(base.neblina).lerp(DOURADA, l.dourado).multiply(l.ceu).lerp(AR_DA_NOITE, fechou);
    cena.environmentIntensity = base.ambiente * l.ambiente;
    const escuro = farolDe(l);
    this.farol.intensity = FAROL * escuro;
    this.aoEscurecer(escuro);
    for (const { luz, forca } of this.doCeu) luz.intensity = forca * l.ambiente;
  }
}
