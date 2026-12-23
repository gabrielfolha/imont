import {
  AddEquation, BufferAttribute, type BufferGeometry, Camera, Color, CustomBlending, DoubleSide, ExternalTexture, HalfFloatType, InstancedBufferGeometry, LinearFilter, Matrix4, Mesh, NoBlending, OneFactor, Scene, ShaderChunk,
  ShaderLib, ShaderMaterial, Vector4, type WebGLRenderer, WebGLRenderTarget,
} from 'three';
import { FACHO, farolDoJogador } from './farol';

/*
 * A luz da rua à noite. São uns 400 postes em volta de quem joga, mais os faróis do trânsito e as vitrines: como luzes do
 * Three.js cada uma seria calculada em cada ponto da tela. Aqui elas são somadas numa fotografia vista de cima, de 2304 x 768
 * pontos, que anda com a câmera, e cada material lê dela três vezes e calcula uma luz só, com a direção média do que chega ali.
 * O preço não depende de quantas há, e de dia é um teste num número.
 */

/** Pontos de cada um dos três quadros, e quantos metros eles cobrem: os dos postes e o do que ilumina rente ao chão. */
const LADO = 768;
export const COBRE = { postes: 896, rente: 192 };
/** De quantos em quantos metros a janela dos postes anda: entre um passo e outro o quadro deles não é refeito. */
const PASSO = 32;

/** As cores no espaço da luz. LED de 4000 K puxado para o quente, e vapor de sódio. */
export const COR_DO_POSTE = { led: new Color(1, 0.81, 0.58), sodio: new Color(1, 0.47, 0.12) };
const glsl = ({ r, g, b }: Color) => `vec3( ${[r, g, b].map((v) => v.toFixed(4)).join(', ')} )`;

/** Um valor que todos os materiais dividem: o Three copia o que há na biblioteca dele, e a cópia tem de ser o próprio. */
const deTodos = <T extends object>(o: T): T => Object.assign(o, { clone: () => o });

const textura = deTodos(new ExternalTexture());
/** x: quanto da noite já chegou; y: quanto da luz da rua se espalha para onde ela não bate; z: a altura zero da janela dos postes; w: a da rente. */
const liga = deTodos(new Vector4());
/** Meio da janela no mapa (x, z) e 1 / metros dela. Em w, na dos postes, quanto da luz alta do farol de quem joga está ligada. */
const janela = deTodos(new Vector4());
const janelaRente = deTodos(new Vector4());
/** O que a noite faz com a luz e o reflexo do céu, que foram feitos para o dia. */
const doCeu = deTodos(new Color(1, 1, 1));
/** De um ponto da cidade para a caixa da cabine de quem está sentado ao volante, que vai de -1 a 1. Sem ninguém dentro, nada cai nela. */
const cabine = deTodos(new Matrix4());
const NINGUEM = new Matrix4().makeScale(0, 0, 0).setPosition(2, 2, 2);
cabine.copy(NINGUEM);
/** O quanto a luz da rua, e a do céu, entram na cabine: o teto e as portas tapam quase tudo. */
const NA_CABINE = { rua: 0.1, ceu: 0.42 };
/** Quanto o reflexo do céu da noite é mais escuro que a luz que vem dele. */
const REFLEXO = 0.55;

/** Quantas vezes mais luz que no chão chega, no máximo, ao que fica alto e perto da lâmpada: copa de árvore, fio, fachada. */
const COPA = 2.4;

const PARS = /* glsl */ `
uniform sampler2D ntMapa;
uniform vec4 ntLiga;
uniform vec4 ntJanela;
uniform vec4 ntRente;
uniform vec3 ntCeu;
uniform mat4 ntCabine;
${FACHO}`;

const LUZ = /* glsl */ `
#if defined( RE_Direct ) && defined( RE_IndirectDiffuse )
if ( ntLiga.x > 0.0 ) {
	vec3 ntOnde = cameraPosition - vViewPosition * mat3( viewMatrix );
	vec3 ntCaixa = ( ntCabine * vec4( ntOnde, 1.0 ) ).xyz;
	bool ntNaCabine = max( abs( ntCaixa.x ), max( abs( ntCaixa.y ), abs( ntCaixa.z ) ) ) < 1.0;
	vec3 ntDoCeu = ntNaCabine ? ntCeu * ${NA_CABINE.ceu.toFixed(2)} : ntCeu;
	irradiance *= ntDoCeu;
	// o painel aceso clareia de leve o que está perto dele
	if ( ntNaCabine ) irradiance += vec3( 0.22, 0.17, 0.12 ) * ntLiga.x * smoothstep( -0.3, 0.8, ntCaixa.z );
	#if defined( RE_IndirectSpecular )
		ntDoCeu *= mix( 1.0, ${REFLEXO.toFixed(2)}, ntLiga.x );
		radiance *= ntDoCeu;
		clearcoatRadiance *= ntDoCeu;
	#endif
	#ifdef SOB_TETO
		float ntChega = ntLiga.x * SOB_TETO;
	#else
		float ntChega = ntLiga.x;
	#endif
	if ( ntNaCabine ) ntChega *= ${NA_CABINE.rua.toFixed(2)};
	vec2 ntUv = ( ntOnde.xz - ntJanela.xy ) * ntJanela.z + 0.5;
	vec2 ntBeira = abs( ntUv - 0.5 );
	float ntDentro = 1.0 - smoothstep( 0.42, 0.495, max( ntBeira.x, ntBeira.y ) );
	if ( ntDentro > 0.0 ) {
		vec4 ntA = textureLod( ntMapa, vec2( ntUv.x / 3.0, ntUv.y ), 0.0 );
		float ntE = ntA.z + ntA.w;
		if ( ntE > 0.004 ) {
			float ntY = textureLod( ntMapa, vec2( ( ntUv.x + 1.0 ) / 3.0, ntUv.y ), 0.0 ).x / ntE + ntLiga.z;
			vec3 ntAte = vec3( ntA.x / ntE, ntY - ntOnde.y, ntA.y / ntE );
			// da luz que chega no chão para a que sai do poste, e dela para este ponto, que pode estar numa parede
			float ntChao = sqrt( ntAte.x * ntAte.x + ntAte.z * ntAte.z + ${(6.5 * 6.5).toFixed(2)} );
			float ntD2 = max( dot( ntAte, ntAte ), 2.0 );
			vec3 ntCor = ( ntA.z * ${glsl(COR_DO_POSTE.led)} + ntA.w * ${glsl(COR_DO_POSTE.sodio)} ) * ntDentro * ntChega;
			// a luminária só ilumina para baixo
			ntCor *= smoothstep( -0.1, 1.8, ntAte.y );
			irradiance += ntCor * ntLiga.y;
			IncidentLight ntLuz;
			ntLuz.color = ntCor * min( ntChao * ntChao * ntChao / ( ${(6.5).toFixed(1)} * ntD2 ), ${COPA.toFixed(1)} );
			ntLuz.direction = normalize( ( viewMatrix * vec4( ntAte, 0.0 ) ).xyz );
			ntLuz.visible = true;
			RE_Direct( ntLuz, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
		}
	}
	ntUv = ( ntOnde.xz - ntRente.xy ) * ntRente.z + 0.5;
	ntBeira = abs( ntUv - 0.5 );
	if ( max( ntBeira.x, ntBeira.y ) < 0.498 ) {
		vec4 ntB = textureLod( ntMapa, vec2( ( ntUv.x + 2.0 ) / 3.0, ntUv.y ), 0.0 );
		float ntS = ntB.r + ntB.g + ntB.b;
		if ( ntS > 0.004 ) {
			float ntAlto = ntOnde.y - ntB.a / ntS - ntLiga.w;
			irradiance += ntB.rgb * ( ntChega * ( 1.0 - smoothstep( 0.8, 2.6, ntAlto ) ) * smoothstep( -3.0, -1.0, ntAlto ) );
		}
	}
}
#endif
`;

/** O farol de quem joga ganha o desenho dele. Apagado, nem entra na conta: de dia não custa. */
function desenharFarol(trecho: string): string {
  const inicio = trecho.indexOf('NUM_SPOT_LIGHTS > 0 ) && defined( RE_Direct )');
  const i = trecho.indexOf('RE_Direct( directLight', inicio);
  if (inicio < 0 || i < 0) throw new Error('shader do farol mudou');
  const fim = trecho.indexOf(';', i) + 1;
  return `${trecho.slice(0, i)}if ( directLight.visible ) {
			directLight.color *= ntFacho( directLight.direction, spotLight.direction, length( spotLight.position - geometryPosition ), geometryNormal );
			directLight.direction = normalize( directLight.direction + viewMatrix[ 1 ].xyz * SOBE * ntNoChao( geometryNormal ) );
			${trecho.slice(i, fim)}
		}${trecho.slice(fim)}`;
}

/** Ensina a todos os materiais que o Three compilar daqui em diante a ler a luz da rua. Chame antes de criar o primeiro. */
export function ensinarNoite(): void {
  if (ShaderChunk.lights_pars_begin.includes('ntMapa')) return;
  ShaderChunk.lights_pars_begin += PARS;
  ShaderChunk.lights_fragment_maps += LUZ;
  ShaderChunk.lights_fragment_begin = desenharFarol(ShaderChunk.lights_fragment_begin);
  const seus = { ntMapa: { value: textura }, ntLiga: { value: liga }, ntJanela: { value: janela }, ntRente: { value: janelaRente }, ntCeu: { value: doCeu }, ntCabine: { value: cabine } };
  for (const nome of ['physical', 'lambert'] as const) Object.assign(ShaderLib[nome]!.uniforms, seus);
}

/** Soma no quadro, em vez de cobrir. */
const SOMA = { blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneFactor, blendSrcAlpha: OneFactor, blendDstAlpha: OneFactor, depthTest: false, depthWrite: false, side: DoubleSide } as const;

/** Um quadrado de -1 a 1, repetido para cada luz. */
export function quadrado(): InstancedBufferGeometry {
  const g = new InstancedBufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.instanceCount = 0;
  return g;
}

/** Dos atributos de um poste: onde está a lâmpada, para que lado ficam as casas e a hora, o tipo, a força e o esquentar dela. */
export const ATRIBUTOS_DO_POSTE = /* glsl */ `
attribute vec3 onde;
attribute vec2 casas;
attribute vec4 aceso;
uniform float minuto;
float quantoAceso() { return aceso.z * clamp( ( minuto - aceso.x ) / aceso.w, 0.0, 1.0 ); }
`;

/** Metros que o quadrado de cada poste cobre: ao longo da rua, e através dela para os dois lados. */
const ALCANCE = { rua: 27, frente: 24, casas: 13 };
/** Luz no chão embaixo da lâmpada. */
const FORCA = 4.8;

const material = (vertexShader: string, fragmentShader: string, uniforms: ShaderMaterial['uniforms'] = {}) => new ShaderMaterial({ vertexShader, fragmentShader, uniforms, ...SOMA });
const zerador = () => {
  const m = new Mesh(quadrado(), new ShaderMaterial({ vertexShader: 'void main() { gl_Position = vec4( position.xy, 0.0, 1.0 ); }', fragmentShader: 'void main() { gl_FragColor = vec4( 0.0 ); }', blending: NoBlending, depthTest: false, depthWrite: false }));
  (m.geometry as InstancedBufferGeometry).instanceCount = 1;
  m.renderOrder = -1;
  m.frustumCulled = false;
  return m;
};

/** O que ilumina rente ao chão, em cada quadrado: o meio, com quanto o chão sobe por metro para a frente; para onde aponta, metade do comprido e do largo; a cor e a forma. */
export const ATRIBUTOS_RENTE = { meio: 4, eixo: 4, brilho: 4 } as const;

/** A fotografia da luz vista de cima. */
export class MapaDeLuz {
  private readonly alvo = new WebGLRenderTarget(LADO * 3, LADO, { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false, stencilBuffer: false, generateMipmaps: false });
  private readonly camera = new Camera();
  private readonly dosPostes = new Scene();
  private readonly rente = new Scene();
  private readonly parte = { value: 0 };
  private readonly minuto = { value: 0 };
  private centro = { x: Infinity, z: 0 };
  /** O quadro dos postes precisa ser refeito. */
  sujo = true;

  constructor(postes: InstancedBufferGeometry) {
    const janelaDela = { value: janela };
    const poste = material(/* glsl */ `
      ${ATRIBUTOS_DO_POSTE}
      uniform vec4 janela;
      varying vec2 vMetros;
      varying float vForca;
      varying float vAltura;
      varying vec2 vAte;
      varying float vSodio;
      void main() {
        vForca = quantoAceso();
        vMetros = vec2( position.x * ${ALCANCE.rua.toFixed(1)}, position.y > 0.0 ? ${ALCANCE.frente.toFixed(1)} : -${ALCANCE.casas.toFixed(1)} );
        vec2 anda = vec2( casas.y, -casas.x ) * vMetros.x - casas * vMetros.y;
        vAte = -anda;
        vAltura = onde.y;
        vSodio = aceso.y;
        gl_Position = vForca > 0.0 ? vec4( ( onde.xz + anda - janela.xy ) * janela.z * 2.0, 0.0, 1.0 ) : vec4( 2.0, 2.0, 2.0, 1.0 );
      }`, /* glsl */ `
      uniform float parte;
      uniform vec4 liga;
      varying vec2 vMetros;
      varying float vForca;
      varying float vAltura;
      varying vec2 vAte;
      varying float vSodio;
      void main() {
        // a luminária joga a luz ao longo da rua e para a frente; para as casas, pouco. A de sódio é mais redonda
        vec2 m = vMetros / vec2( mix( 1.3, 1.12, vSodio ), vMetros.y > 0.0 ? 1.2 : 0.75 );
        float d = 1.0 + dot( m, m ) / ${(6.5 * 6.5).toFixed(2)};
        float beira = smoothstep( 1.0, 0.55, abs( vMetros.x ) / ${ALCANCE.rua.toFixed(1)} ) * smoothstep( 1.0, 0.5, vMetros.y > 0.0 ? vMetros.y / ${ALCANCE.frente.toFixed(1)} : -vMetros.y / ${ALCANCE.casas.toFixed(1)} );
        // cai depressa: uma poça embaixo de cada poste, e escuro entre um e outro
        float e = ${FORCA.toFixed(2)} * vForca * beira / ( d * d );
        gl_FragColor = parte < 0.5 ? vec4( vAte * e, e * ( 1.0 - vSodio ), e * vSodio ) : vec4( ( vAltura - liga.z ) * e, 0.0, 0.0, 0.0 );
      }`, { janela: janelaDela, parte: this.parte, minuto: this.minuto, liga: { value: liga } });
    this.dosPostes.add(zerador(), this.solto(postes, poste));
    this.rente.add(zerador());
  }

  private solto(g: BufferGeometry, m: ShaderMaterial): Mesh {
    const o = new Mesh(g, m);
    o.frustumCulled = false;
    return o;
  }

  /** Mais luzes rentes ao chão, com os atributos de `ATRIBUTOS_RENTE`. */
  porRente(g: InstancedBufferGeometry): void {
    this.rente.add(this.solto(g, material(/* glsl */ `
      attribute vec4 meio;
      attribute vec4 eixo;
      attribute vec4 brilho;
      uniform vec4 janela;
      varying vec2 vP;
      varying vec4 vBrilho;
      varying float vAltura;
      void main() {
        vP = position.xy;
        vBrilho = brilho;
        vAltura = meio.y + meio.w * position.y * eixo.z;
        vec2 p = meio.xz + eixo.xy * position.y * eixo.z + vec2( eixo.y, -eixo.x ) * position.x * eixo.w;
        gl_Position = dot( brilho.rgb, vec3( 1.0 ) ) > 0.0 ? vec4( ( p - janela.xy ) * janela.z * 2.0, 0.0, 1.0 ) : vec4( 2.0, 2.0, 2.0, 1.0 );
      }`, /* glsl */ `
      uniform vec4 liga;
      varying vec2 vP;
      varying vec4 vBrilho;
      varying float vAltura;
      void main() {
        float e;
        if ( vBrilho.a > 0.5 ) {
          // facho de dois faróis: nasce estreito no para-choque, abre para a frente e morre longe
          float longe = vP.y * 0.5 + 0.5;
          float largo = abs( vP.x ) / ( 0.24 + 0.76 * longe );
          float dois = 0.72 + 0.28 * smoothstep( 0.0, 0.16, abs( largo - 0.42 * ( 1.0 - longe ) ) ) ;
          e = smoothstep( 1.0, 0.25, largo ) * smoothstep( 0.0, 0.10, longe ) * pow( 1.0 - longe, 1.4 ) * 1.9 * dois;
        } else {
          float r = dot( vP, vP );
          e = r < 1.0 ? ( 1.0 - r ) * ( 1.0 - r ) : 0.0;
        }
        vec3 c = vBrilho.rgb * e;
        gl_FragColor = vec4( c, ( c.r + c.g + c.b ) * ( vAltura - liga.w ) );
      }`, { janela: { value: janelaRente }, liga: { value: liga } })));
  }

  /** Uma vez por quadro, antes de desenhar a rua. (x, y, z) é a câmera. Devolve quantos quadros refez. */
  fotografar(r: WebGLRenderer, x: number, y: number, z: number, minuto: number): number {
    const { alvo } = this;
    if (!textura.sourceTexture) {
      r.initRenderTarget(alvo);
      textura.sourceTexture = (r.properties.get(alvo.texture) as { __webglTexture: WebGLTexture }).__webglTexture;
    }
    const [cx, cz] = [Math.round(x / PASSO) * PASSO, Math.round(z / PASSO) * PASSO];
    if (cx !== this.centro.x || cz !== this.centro.z) {
      this.centro = { x: cx, z: cz };
      [janela.x, janela.y, janela.z] = [cx, cz, 1 / COBRE.postes];
      liga.z = Math.round(y);
      this.sujo = true;
    }
    // a janela rente anda de ponto em ponto, para a luz não tremer
    const ponto = COBRE.rente / LADO;
    janelaRente.set(Math.round(x / ponto) * ponto, Math.round(z / ponto) * ponto, 1 / COBRE.rente, 0);
    liga.w = Math.round(y);
    janela.w = farolDoJogador.alta;
    this.minuto.value = minuto;
    const [antes, limpava] = [r.getRenderTarget(), r.autoClear];
    r.autoClear = false;
    const quadro = (n: number, cena: Scene) => {
      alvo.viewport.set(LADO * n, 0, LADO, LADO);
      alvo.scissor.copy(alvo.viewport);
      alvo.scissorTest = true;
      r.setRenderTarget(alvo);
      r.render(cena, this.camera);
    };
    const refez = this.sujo ? 3 : 1;
    if (this.sujo) {
      this.sujo = false;
      this.parte.value = 0;
      quadro(0, this.dosPostes);
      this.parte.value = 1;
      quadro(1, this.dosPostes);
    }
    quadro(2, this.rente);
    r.autoClear = limpava;
    r.setRenderTarget(antes);
    return refez;
  }

  /** De 0 (dia: nenhum material faz conta nenhuma) a 1. `espalha` é a parte da luz da rua que chega de volta por todo lado. */
  static ligar(quanto: number, espalha = 0): void {
    liga.x = quanto;
    liga.y = espalha;
  }

  static readonly ceu = doCeu;

  /** De quem é a cabine em que a câmera está: `paraCaixa` leva um ponto da cidade à caixa dela, de -1 a 1. Nulo, ninguém está dentro. */
  static sentar(paraCaixa: Matrix4 | null): void {
    cabine.copy(paraCaixa ?? NINGUEM);
  }

  /** Para os testes: os materiais leem estes. */
  static readonly valores = { liga, janela, janelaRente, textura };
}
