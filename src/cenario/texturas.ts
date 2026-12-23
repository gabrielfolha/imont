import { Color, DataArrayTexture, LinearFilter, LinearMipmapLinearFilter, RGBAFormat, RepeatWrapping, SRGBColorSpace, Texture, Vector3, type WebGLRenderer } from 'three';
import { CAMADAS, type Camada } from './camadas';

/** Tom de cada camada até a imagem chegar, na ordem delas. */
export const PROVISORIO = ['#eee', '#ddd', '#777a6c', '#a8573a', '#74442f', '#b0afa4', '#cfcdc0', '#7c4a36', '#767271', '#cacaca', '#666', '#565650', '#7d7667', '#6b645d', '#7f7a70', '#78736a', '#77777a', '#62635f', '#66605a', '#797832', '#624534', '#5c574d', '#5e574c', '#c8c8c8', '#9e9e9e'];

/** O que mais se vê do volante no começo vem na frente da fila, e as folhas logo depois: sem a imagem não há copa. */
const ANTES: readonly Camada[] = ['asfalto', 'asfaltoVelho', 'petitPave', 'cimentado', 'reboco'];

const LADO_COR = 1024;
const LADO_NORMAL = 512;
/** Com o jogo aberto, refazer as versões reduzidas de uma pilha inteira a cada imagem daria tranco: no máximo uma vez neste tempo, em ms. */
const RESPIRO = 400;

export interface Texturas {
  cores: DataArrayTexture;
  normais: DataArrayTexture;
  manchas: Texture;
  /** Trinca fina, trinca comprida e óleo (ferramentas/assar-marcas.mjs). Chega por último: sem ela só falta o desgaste. */
  marcas: Texture;
  /** Galhos, flores e capim recortados. */
  folhas: Texture;
}

/** O que está baixando ou acabou de chegar: na cidade, a mesma foto serve ao chão e às construções, e vem uma vez só. */
const vindo = new Map<string, Promise<Blob>>();

async function baixar(nome: string): Promise<Blob> {
  // o carro e o resto do jogo passam na frente
  const r = await fetch(`${import.meta.env.BASE_URL}texturas/${nome}.webp`, { priority: 'low' });
  if (!r.ok) throw new Error(`textura ${nome}: ${r.status}`);
  return r.blob();
}

/** Uma foto da pasta de texturas, já de cabeça para baixo como a placa quer. */
export async function imagem(nome: string): Promise<ImageBitmap> {
  let foto = vindo.get(nome);
  if (!foto) {
    vindo.set(nome, (foto = baixar(nome)));
    const esquecer = () => setTimeout(() => vindo.delete(nome), 3000);
    foto.then(esquecer, esquecer);
  }
  return createImageBitmap(await foto, { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
}

function pilha(lado: number, srgb: boolean): DataArrayTexture {
  const t = new DataArrayTexture(null, lado, lado, CAMADAS.length);
  t.format = RGBAFormat;
  if (srgb) t.colorSpace = SRGBColorSpace;
  t.wrapS = t.wrapT = RepeatWrapping;
  t.magFilter = LinearFilter;
  t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = srgb ? 4 : 2;
  // só reserva a memória: as camadas entram uma a uma, direto da imagem para a placa
  t.source.dataReady = false;
  t.needsUpdate = true;
  return t;
}

export const pintada = (lado: number, tom: string): ImageBitmap => {
  const c = new OffscreenCanvas(lado, lado);
  const g = c.getContext('2d')!;
  g.fillStyle = tom;
  g.fillRect(0, 0, lado, lado);
  return c.transferToImageBitmap();
};

/** Pinta camadas inteiras de um tom só, dentro da própria placa: mandar as imagens lisas, uma a uma, custava cinco megabytes por camada. */
function tingir(r: WebGLRenderer, t: DataArrayTexture, camadas: readonly number[], tom: (i: number) => readonly number[]): void {
  if (!camadas.length) return;
  const gl = r.getContext() as WebGL2RenderingContext;
  const { __webglTexture: naPlaca } = r.properties.get(t) as { __webglTexture: WebGLTexture };
  const tela = gl.createFramebuffer();
  const { state } = r;
  state.bindFramebuffer(gl.FRAMEBUFFER, tela);
  state.setScissorTest(false);
  state.buffers.color.setMask(true);
  for (const i of camadas) {
    gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, naPlaca, 0, i);
    gl.clearBufferfv(gl.COLOR, 0, [...tom(i), 1]);
  }
  state.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.deleteFramebuffer(tela);
  state.bindTexture(gl.TEXTURE_2D_ARRAY, naPlaca);
  gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
}

const solta = (srgb: boolean): Texture => {
  const t = new Texture();
  t.wrapS = t.wrapT = RepeatWrapping;
  t.flipY = false;
  if (srgb) t.colorSpace = SRGBColorSpace;
  return t;
};

/**
 * Baixa tudo em paralelo e espera no máximo `paciencia` segundos, o bastante para quem já visitou o jogo ou tem
 * internet rápida. Nas outras vezes o jogo abre com cores lisas e as imagens entram conforme chegam. `avisar` recebe quanto já chegou, de 0 a 1.
 * `enquanto` é o que dá para fazer durante a espera, com as pilhas ainda vazias.
 */
export async function carregarTexturas(r: WebGLRenderer, avisar: (parte: number) => void, paciencia = 0.6, enquanto?: (t: Texturas) => Promise<void>): Promise<Texturas> {
  const cores = pilha(LADO_COR, true);
  const normais = pilha(LADO_NORMAL, false);
  const manchas = solta(false);
  const marcas = solta(false);
  const folhas = solta(true);
  folhas.anisotropy = 2;
  // rente ao chão, sem isto a mancha do gramado e a trinca do asfalto borram em listra
  manchas.anisotropy = 2;
  marcas.anisotropy = 4;
  for (const t of [cores, normais]) {
    r.initTexture(t);
    t.mipmapsAutoUpdate = false;
  }
  const por = (t: DataArrayTexture, i: number, img: ImageBitmap) => {
    const origem = new Texture(img);
    origem.flipY = false;
    r.copyTextureToTexture(origem, t, null, new Vector3(0, 0, i));
    img.close();
  };
  let abriu = false;
  let prontas = 0;
  const total = CAMADAS.length * 2 + 3;
  const faltam = new Set<string>();
  const ultima = new Map<DataArrayTexture, number>();
  /** As versões reduzidas saem de uma vez, quando todas as camadas daquela pilha chegaram, ou de tempo em tempo depois da abertura. */
  const reduzida = new Map<DataArrayTexture, number>();
  const reduzir = (t: DataArrayTexture, i: number, img: ImageBitmap) => {
    const agora = performance.now();
    t.mipmapsAutoUpdate = ultima.get(t) === 1 || (abriu && agora - (reduzida.get(t) ?? 0) > RESPIRO);
    if (t.mipmapsAutoUpdate) reduzida.set(t, agora);
    ultima.set(t, (ultima.get(t) ?? CAMADAS.length) - 1);
    por(t, i, img);
  };
  const chegar = async (nome: string, usar: (img: ImageBitmap) => void) => {
    faltam.add(nome);
    try {
      usar(await imagem(nome));
      faltam.delete(nome);
    } catch (e) {
      console.warn(e);
    }
    avisar(++prontas / total);
  };
  for (const t of [cores, normais]) ultima.set(t, CAMADAS.length);
  const simples = (t: Texture) => (img: ImageBitmap) => {
    // a placa reserva o tamanho na primeira imagem: a de verdade é maior que a provisória
    t.dispose();
    t.image = img;
    t.needsUpdate = true;
  };
  const camada = (n: Camada) => chegar(`c-${n}`, (img) => reduzir(cores, CAMADAS.indexOf(n), img));
  const todas = Promise.all([
    ...ANTES.map(camada),
    chegar('folhas', simples(folhas)),
    ...CAMADAS.filter((n) => !ANTES.includes(n)).map(camada),
    chegar('manchas', simples(manchas)),
    ...CAMADAS.map((n, i) => chegar(`n-${n}`, (img) => reduzir(normais, i, img))),
    chegar('marcas', simples(marcas)),
  ]);
  const limite = new Promise((ok) => setTimeout(ok, paciencia * 1000));
  await enquanto?.({ cores, normais, manchas, marcas, folhas });
  await Promise.race([todas, limite]);
  if (faltam.size) {
    const semImagem = (p: 'c' | 'n') => CAMADAS.flatMap((n, i) => (faltam.has(`${p}-${n}`) ? [i] : []));
    tingir(r, cores, semImagem('c'), (i) => new Color(PROVISORIO[i]).toArray());
    tingir(r, normais, semImagem('n'), () => [128 / 255, 128 / 255, 225 / 255]);
    for (const [n, t, tom] of [['manchas', manchas, 'rgb(0,0,128)'], ['marcas', marcas, 'rgb(0,0,0)'], ['folhas', folhas, 'rgba(62,92,38,0)']] as const) if (faltam.has(n)) simples(t)(pintada(16, tom));
    abriu = true;
  }
  return { cores, normais, manchas, marcas, folhas };
}
