import { DoubleSide, MeshPhysicalMaterial, MeshStandardMaterial, type Texture, Vector2 } from 'three';
import { concretoRanhurado, digitos, tampaDeFerro, terraBatida } from './pisos';
import { type Amostra, type Trio, desenhar, pintarLadrilho } from './pintura';
import { nuvem, ruidoRepetido, sorteio } from './ruido';

const mistura = (a: number, b: number, t: number) => a + (b - a) * t;
const degrau = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const cinza = (v: number, quente = 0): [number, number, number] => [v + quente, v, v - quente];

/** Pontos sorteados numa grade, com distância ao mais perto e ao segundo: serve para brita e pedrinhas. */
function celulas(n: number, semente: number, tremor: number) {
  const r = sorteio(semente);
  const px = new Float32Array(n * n).map(() => 0.5 + (r() - 0.5) * tremor);
  const py = new Float32Array(n * n).map(() => 0.5 + (r() - 0.5) * tremor);
  const tom = new Float32Array(n * n).map(() => r());
  return (u: number, v: number) => {
    const x = u * n;
    const y = v * n;
    const cx = Math.floor(x);
    const cy = Math.floor(y);
    let d1 = 9;
    let d2 = 9;
    let dono = 0;
    for (let j = -1; j <= 1; j++) {
      for (let i = -1; i <= 1; i++) {
        const k = ((cy + j + n) % n) * n + ((cx + i + n) % n);
        const d = Math.hypot(cx + i + px[k]! - x, cy + j + py[k]! - y);
        if (d < d1) {
          d2 = d1;
          d1 = d;
          dono = k;
        } else if (d < d2) d2 = d;
      }
    }
    return { d1, d2, dono, tom: tom[dono]!, cu: ((dono % n) + px[dono]!) / n, cv: (Math.floor(dono / n) + py[dono]!) / n };
  };
}

/** Ladrilho de 4 m. */
function asfalto(claro: number): Trio {
  const brita = celulas(190, 11, 0.9);
  const mancha = nuvem(3, 4, 5);
  const fino = ruidoRepetido(256, 9);
  const trinca = nuvem(5, 3, 77);
  return pintarLadrilho(1024, 0.0016, (u, v): Amostra => {
    const b = brita(u, v);
    const m = mancha(u, v);
    const racha = (1 - degrau(0.0, 0.005, Math.abs(trinca(u, v) - 0.5))) * degrau(0.5, 0.6, m);
    const pedra = 1 - degrau(0.25, 0.55, b.d1);
    const tom = claro + (b.tom - 0.5) * 0.1 * pedra + (m - 0.5) * 0.09 + (fino(u, v) - 0.5) * 0.05 - racha * 0.055;
    return { cor: cinza(tom, 0.006), altura: pedra * 0.6 + fino(u, v) * 0.25 - racha * 1.2, aspereza: 0.86 + (m - 0.5) * 0.16 };
  });
}

/** Ladrilho de 2 m, com junta a cada metro. */
function concreto(claro: number, juntas: boolean): Trio {
  const mancha = nuvem(4, 5, 21);
  const fino = ruidoRepetido(200, 23);
  return pintarLadrilho(512, 0.0025, (u, v) => {
    const m = mancha(u, v);
    const j = juntas ? 1 - degrau(0.002, 0.007, Math.min(Math.abs((v * 2) % 1), 1 - ((v * 2) % 1)) / 2) : 0;
    const tom = claro + (m - 0.5) * 0.2 + (fino(u, v) - 0.5) * 0.06 - j * 0.2;
    return { cor: cinza(tom, 0.012), altura: m * 0.4 + fino(u, v) * 0.2 - j, aspereza: 0.88 };
  });
}

/** Guia caiada: cal branca gasta sobre concreto. Ladrilho de 2 m ao longo da rua. */
function guiaPintada(): Trio {
  const mancha = nuvem(6, 5, 31);
  const fino = ruidoRepetido(200, 33);
  return pintarLadrilho(512, 0.003, (u, v) => {
    const gasto = degrau(0.5, 0.66, mancha(u, v) * 0.75 + fino(u, v) * 0.25);
    const j = 1 - degrau(0.002, 0.008, Math.min((v * 2) % 1, 1 - ((v * 2) % 1)) / 2);
    const f = (fino(u, v) - 0.5) * 0.07;
    const cal = 0.79 + f;
    const base = 0.45 + f;
    const t = mistura(cal, base, gasto) - j * 0.3;
    return { cor: [t + 0.012, t, t - 0.025], altura: (1 - gasto) * 0.3 + fino(u, v) * 0.3 - j, aspereza: 0.9 };
  });
}

/** Pedra portuguesa em ondas, pretas e brancas. Ladrilho de 2,4 m. */
function pedraPortuguesa(): Trio {
  const pedras = celulas(46, 41, 0.62);
  const sujeira = nuvem(3, 4, 43);
  return pintarLadrilho(1024, 0.004, (u, v) => {
    const p = pedras(u, v);
    // a cor é decidida no centro de cada pedra, por isso a onda sai "serrilhada" como na rua
    const fase = p.cu * 2 + 0.2 * Math.sin(p.cv * Math.PI * 2);
    const preta = ((fase % 1) + 1) % 1 < 0.46;
    const borda = degrau(0.02, 0.17, p.d2 - p.d1);
    const s = sujeira(u, v);
    const tom = preta ? 0.17 + p.tom * 0.07 : 0.66 + p.tom * 0.13;
    const t = mistura(0.33, tom, borda) * (0.86 + (s - 0.5) * 0.35 + 0.05);
    return { cor: preta ? [t, t, t * 1.03] : [t * 1.02, t * 0.985, t * 0.92], altura: borda * (0.75 + p.tom * 0.25), aspereza: mistura(0.95, preta ? 0.55 : 0.66, borda) };
  });
}

/** Reboco pintado com escorrido e barra de umidade. 3 m de largura por 3 m de altura. A cor vem do material. */
function reboco(): Trio {
  const mancha = nuvem(4, 5, 51);
  const fino = ruidoRepetido(180, 53);
  const escorrido = ruidoRepetido(48, 57);
  return pintarLadrilho(512, 0.0022, (u, v) => {
    const m = mancha(u, v);
    const baixo = 1 - degrau(0.0, 0.2 + m * 0.12, v);
    const risco = degrau(0.6, 0.95, escorrido(u, 0.3)) * degrau(0.35, 1, v) * 0.16;
    const t = 0.93 + (m - 0.5) * 0.13 + (fino(u, v) - 0.5) * 0.05 - baixo * 0.27 - risco;
    return { cor: [t, t * (1 - baixo * 0.03), t * (1 - baixo * 0.07)], altura: fino(u, v) * 0.6 + m * 0.6, aspereza: 0.92 };
  });
}

/** Telha de barro em fiadas. Ladrilho de 1,2 m. */
function telha(): Trio {
  const mancha = nuvem(4, 4, 61);
  const r = sorteio(63);
  const tons = Array.from({ length: 64 }, () => r());
  return pintarLadrilho(256, 0.03, (u, v) => {
    const cu = Math.floor(u * 8);
    const cv = Math.floor(v * 4);
    const onda = Math.abs(Math.sin(u * 8 * Math.PI));
    const fiada = (v * 4) % 1;
    const tom = tons[(cu % 8) + (cv % 4) * 8]!;
    const escuro = degrau(0.55, 0.95, mancha(u, v)) * 0.25;
    const sombra = 1 - (fiada < 0.08 ? 0.35 : 0) - (1 - onda) * 0.35;
    const k = (0.82 + tom * 0.3 - escuro) * sombra;
    return { cor: [0.66 * k, 0.335 * k, 0.21 * k], altura: onda * 0.8 + fiada * 0.3, aspereza: 0.9 };
  });
}

/** Pastilha de fachada, daquelas de prédio dos anos 70. Ladrilho de 0,6 m; a cor vem do material. */
function pastilha(): Trio {
  const r = sorteio(67);
  const tons = Array.from({ length: 24 * 24 }, () => r());
  return pintarLadrilho(256, 0.006, (u, v) => {
    const fu = (u * 24) % 1;
    const fv = (v * 24) % 1;
    const junta = Math.min(fu, 1 - fu, fv, 1 - fv) < 0.09;
    const t = junta ? 0.72 : 0.78 + tons[Math.floor(v * 24) * 24 + Math.floor(u * 24)]! * 0.22;
    return { cor: [t, t, t], altura: junta ? 0 : 1, aspereza: junta ? 0.9 : 0.32 };
  });
}

/** Cobogó: elemento vazado de 25 cm. */
function cobogo(): Texture {
  return desenhar(128, 128, (c) => {
    c.fillStyle = '#d8cbb4';
    c.fillRect(0, 0, 128, 128);
    c.globalCompositeOperation = 'destination-out';
    for (const [x, y] of [[36, 36], [92, 36], [36, 92], [92, 92]] as const) {
      c.beginPath();
      c.ellipse(x, y, 21, 21, 0, 0, Math.PI * 2);
      c.fill();
    }
  }, true);
}

/** Folhagem: um punhado de folhas com transparência recortada. */
function folhas(cores: string[], semente: number): Texture {
  return desenhar(256, 256, (c) => {
    const r = sorteio(semente);
    for (let i = 0; i < 150; i++) {
      const a = r() * Math.PI * 2;
      const d = Math.sqrt(r()) * 104;
      c.save();
      c.translate(128 + Math.cos(a) * d, 128 + Math.sin(a) * d);
      c.rotate(r() * Math.PI * 2);
      c.fillStyle = cores[Math.floor(r() * cores.length)]!;
      c.beginPath();
      c.ellipse(0, 0, 13 + r() * 8, 5 + r() * 4, 0, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }
  });
}

/** Tinta de rua gasta, branca; a cor vem do material. */
function tintaGasta(): Texture {
  const mancha = nuvem(8, 4, 71);
  const fino = ruidoRepetido(128, 73);
  return desenhar(256, 256, (c) => {
    const img = c.createImageData(256, 256);
    for (let i = 0; i < 256 * 256; i++) {
      const u = (i % 256) / 256;
      const v = Math.floor(i / 256) / 256;
      const a = 1 - degrau(0.5, 0.72, mancha(u, v) * 0.6 + fino(u, v) * 0.4);
      img.data.set([255, 255, 255, 60 + a * 185], i * 4);
    }
    c.putImageData(img, 0, 0);
  }, true);
}

/** Fachada distante: janelas em grade, algumas acesas. */
function janelasLonge(): Texture {
  return desenhar(256, 256, (c) => {
    const r = sorteio(81);
    c.fillStyle = '#cfc6b8';
    c.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        c.fillStyle = r() < 0.12 ? '#ffd48a' : r() < 0.4 ? '#5b6470' : '#707a86';
        c.fillRect(x * 32 + 7, y * 32 + 8, 18, 14);
      }
    }
  }, true);
}

export type Materiais = Awaited<ReturnType<typeof criarMateriais>>;

/** Pinta as texturas uma a uma: `pausa` recebe quanto já foi (0 a 1) e deixa a tela respirar entre elas. */
export async function criarMateriais(pausa: (parte: number) => Promise<void>) {
  const TOTAL = 10;
  let feitas = 0;
  const pintar = async (f: () => Trio): Promise<Trio> => {
    const t = f();
    await pausa(++feitas / TOTAL);
    return t;
  };
  const doTrio = (t: Trio, relevo = 1, extra: ConstructorParameters<typeof MeshStandardMaterial>[0] = {}) =>
    new MeshStandardMaterial({ ...t, normalScale: new Vector2(relevo, relevo), metalness: 0, ...extra });
  const paredes = await pintar(reboco);
  const pista = await pintar(() => asfalto(0.33));
  const ladrilhoPastilha = await pintar(pastilha);
  const sarjeta = await pintar(() => concreto(0.5, true));
  const guia = await pintar(guiaPintada);
  const pedras = await pintar(pedraPortuguesa);
  const contrapiso = await pintar(() => concreto(0.42, false));
  const cimento = await pintar(() => concreto(0.6, false));
  const barro = await pintar(telha);
  const ranhurado = await pintar(concretoRanhurado);
  const gasta = tintaGasta();
  const lisos = new Map<string, MeshStandardMaterial>();
  const liso = (color: string, roughness = 0.7, metalness = 0) => {
    const chave = `${color}|${roughness}|${metalness}`;
    let mat = lisos.get(chave);
    if (!mat) lisos.set(chave, (mat = new MeshStandardMaterial({ color, roughness, metalness })));
    return mat;
  };
  /** Um material por cor, feito na primeira vez: trocar de mapa não cria outros. */
  const porCor = (criar: (cor: string) => MeshStandardMaterial) => {
    const prontos = new Map<string, MeshStandardMaterial>();
    return (cor: string) => {
      let mat = prontos.get(cor);
      if (!mat) prontos.set(cor, (mat = criar(cor)));
      return mat;
    };
  };
  const folha = (cs: string[], s: number) =>
    new MeshStandardMaterial({ map: folhas(cs, s), alphaTest: 0.5, side: DoubleSide, roughness: 0.75 });
  return {
    asfalto: doTrio(pista, 0.5),
    remendo: doTrio(pista, 0.6, { color: '#b3afaa', polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
    sarjeta: doTrio(sarjeta),
    guia: doTrio(guia),
    calcada: doTrio(pedras, 1.1),
    piso: doTrio(contrapiso),
    cimento: doTrio(cimento),
    telha: doTrio(barro, 1.4),
    /** Piso de estacionamento a céu aberto e o de baixo da laje. */
    patio: doTrio(contrapiso, 1, { color: '#e4ddd0' }),
    ranhurado: doTrio(ranhurado, 1.2),
    tampa: new MeshStandardMaterial({ map: tampaDeFerro(), roughness: 0.55, metalness: 0.45, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    terra: new MeshStandardMaterial({ map: terraBatida(), roughness: 1, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    /** Algarismos de 0 a 9 lado a lado, para os números das vagas. */
    numeros: new MeshStandardMaterial({ map: digitos(), transparent: true, depthWrite: false, roughness: 0.75, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }),
    /** Parede rebocada na cor pedida. */
    parede: porCor((color) => doTrio(paredes, 1, { color })),
    pastilha: porCor((color) => doTrio(ladrilhoPastilha, 0.7, { color })),
    cobogo: new MeshStandardMaterial({ map: cobogo(), alphaTest: 0.5, side: DoubleSide, roughness: 0.9 }),
    folhaVerde: folha(['#2f5122', '#3d6529', '#4b7a30', '#5c8b3a', '#345a2a'], 91),
    folhaClara: folha(['#4c7030', '#5f8638', '#739a45', '#46692c'], 92),
    folhaIpe: folha(['#f2b705', '#ffcf2b', '#e59d04', '#ffdc58'], 93),
    folhaPrimavera: folha(['#c2185b', '#d8347a', '#a3124b', '#e05a94', '#3f6a2c'], 94),
    petala: new MeshStandardMaterial({ map: folhas(['#f2b705', '#ffcf2b', '#e0a008'], 95), alphaTest: 0.5, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2 }),
    tronco: liso('#5a4a3b', 0.95),
    troncoIpe: liso('#6d5f50', 0.95),
    tinta: porCor((color) => new MeshStandardMaterial({ color, map: gasta, transparent: true, depthWrite: false, roughness: 0.75, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })),
    poste: liso('#8f8b84', 0.9),
    fio: liso('#17181a', 0.8),
    metalEscuro: liso('#24272a', 0.5, 0.6),
    metalClaro: liso('#a9adaf', 0.42, 0.75),
    ferrugem: liso('#4b3a30', 0.85, 0.3),
    branco: liso('#e9e4d8', 0.6),
    madeira: liso('#6b4226', 0.6),
    caixaDagua: liso('#2f6fb3', 0.55),
    vidro: new MeshPhysicalMaterial({ color: '#1c262c', roughness: 0.08, metalness: 0, envMapIntensity: 1.3 }),
    longe: new MeshStandardMaterial({ map: janelasLonge(), roughness: 0.9 }),
    lampada: new MeshStandardMaterial({ color: '#ffffff', emissive: '#fff3dc', emissiveIntensity: 5 }),
    liso,
    /** Luz do céu, para quem precisa dela em outra força. */
    ambiente: null as Texture | null,
  };
}
