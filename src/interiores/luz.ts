import { Matrix4, type Material, type MeshStandardMaterial, Vector4 } from 'three';
import { Vidro, porDentro } from '../casa/claridade';
import type { MateriaisMalha } from '../cenario/malha';
import { NORMAL_NO_MAPA, trocar } from '../cenario/superficie';
import { type LuzPronta, TABELAS } from './montar';

/*
 * A luz de dentro dos interiores da cidade: a mesma conta da casa do personagem, com as tabelas em tamanho fixo. Um programa só
 * da placa de vídeo serve a todos, e entrar noutra casa é só trocar os números.
 */

const VERTICE_PARS = /* glsl */ `
uniform mat4 paraLote;
varying vec3 vNoLote;
`;
const VERTICE = /* glsl */ `
vNoLote = (paraLote * modelMatrix * vec4(transformed, 1.0)).xyz;
`;
/** O pé dos móveis de cada andar fica cem metros à frente por metro de piso: serve a qualquer andar, e não só a dois. */
const DOIS_ANDARES = '(al.x > 1.0 ? 100.0 : 0.0)';

/** O quanto vale cada luz: a que está em todo canto, a das janelas, a da lâmpada, e o reflexo da janela no piso. */
const FORCA = [1.6, 7, 0.62, 5.5] as const;
/** Quem está na rua vê o cômodo mais escuro do que ele é: esta parte da luz. */
const DE_FORA = 0.5;

const vazio = (n: number): Vector4[] => Array.from({ length: n }, () => new Vector4());

export class LuzDeDentro {
  readonly paredes: Material;
  readonly tinta: Material;
  readonly vidro = new Vidro({ opaco: 0.32, brilho: 0.14 }, { opaco: 0.05, brilho: 0.02 }, '#16262e');
  private readonly paraLote = { value: new Matrix4() };
  /** x, y, z e o quanto cada uma está acesa, pelo número do cômodo. */
  readonly lampadas = { value: new Float32Array(TABELAS.salas * 4) };
  private readonly pupila = { value: DE_FORA };
  private readonly tabelas = {
    salas: { value: new Float32Array(TABELAS.salas * 4) }, alturas: { value: new Float32Array(TABELAS.salas * 4) },
    janelas: { value: new Float32Array(TABELAS.janelas * 4) }, pes: { value: new Float32Array(TABELAS.pes * 4) },
  };

  constructor(unicos: MateriaisMalha) {
    const medida = { salas: vazio(TABELAS.salas), alturas: [], janelas: vazio(TABELAS.janelas), pes: vazio(TABELAS.pes) };
    const uniformes = { paraLote: this.paraLote, lampadas: this.lampadas, forca: { value: new Vector4(...FORCA) }, pupila: this.pupila, carro: { value: new Vector4(0, -500, 0, 0) }, ...this.tabelas };
    const vestir = (de: Material): Material => {
      const m = de.clone() as MeshStandardMaterial;
      // quanto da luz dos postes chega aqui: nada entre quatro paredes
      m.defines = { ...m.defines, SOB_TETO: '( alturas[ salaAqui() ].z < -0.5 ? 1.0 : 0.3 * ( 1.0 - alturas[ salaAqui() ].w ) )' };
      m.onBeforeCompile = (s, r) => {
        de.onBeforeCompile(s, r);
        Object.assign(s.uniforms, uniformes);
        s.vertexShader = trocar(s.vertexShader, { 'void main() {': `${VERTICE_PARS}\nvoid main() {`, [NORMAL_NO_MAPA]: `${NORMAL_NO_MAPA}${VERTICE}` });
        s.fragmentShader = porDentro(s.fragmentShader, medida).replace(DOIS_ANDARES, 'al.x * 100.0');
      };
      m.customProgramCacheKey = () => 'interior';
      return m;
    };
    this.paredes = vestir(unicos.grosso);
    this.tinta = vestir(unicos.tinta);
  }

  /** Passa a ser a luz deste interior. `paraDentro` leva do mapa ao quadro da porta. */
  usar(l: LuzPronta, paraDentro: Matrix4): void {
    this.paraLote.value.copy(paraDentro);
    for (const k of ['salas', 'alturas', 'janelas', 'pes'] as const) this.tabelas[k].value.set(l[k]);
    this.lampadas.value.fill(0);
    for (const { sala, p } of l.lampadas) this.lampadas.value.set(p, sala * 4);
  }

  acender(sala: number, brilho: number): void {
    this.lampadas.value[sala * 4 + 3] = brilho;
  }

  /** A vista se acostuma em menos de um segundo a quem entra ou sai. */
  acostumar(dentro: boolean, dt: number): void {
    const { pupila } = this;
    pupila.value += ((dentro ? 1 : DE_FORA) - pupila.value) * Math.min(1, dt * 4);
  }
}
