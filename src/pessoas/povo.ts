import { type Aparencia, type Idade, UNIFORMES, sortearAparencia } from './aparencia';

/** Em que lugar da lista começa cada grupo que divide a calçada: quem vem de carro, quem espera o ônibus e quem passa. */
export const NA_LISTA = { volante: 0, onibus: 10, rua: 16 } as const;

/** Idade e corpo dão a volta em ritmos diferentes, para toda combinação aparecer. Um em cada cinco é idoso. */
const IDADES: readonly Idade[] = ['adulto', 'jovem', 'adulto', 'idoso', 'jovem'];
const CORPOS = ['comum', 'cheio', 'magro', 'comum'] as const;
/** De quantos em quantos se vê alguém de boné ou chapéu. */
const DE_CHAPEU = { m: 4, f: 9 } as const;
/** Tantas sementes sem achar quem sirva, e o corpo pode ser qualquer um; no fim, já se pode repetir. */
const PACIENCIA = { corpo: 700, tudo: 8000 } as const;

const corpo = ({ peso }: Aparencia): (typeof CORPOS)[number] => (peso < -0.1 ? 'magro' : peso > 0.4 ? 'cheio' : 'comum');

/** Tons que de longe não se separam contam como o mesmo. */
const TOM: Readonly<Record<string, string>> = {
  '#17110e': 'escuro', '#1f1511': 'escuro', '#2b1b13': 'escuro', '#3b2416': 'castanho', '#54351f': 'castanho', '#684a30': 'claro', '#9a7f58': 'claro',
  '#6f6a66': 'cinza', '#8d8a86': 'cinza', '#b9b6b0': 'branco', '#dcd9d2': 'branco', '#3d3f44': '#26272a',
};
const tom = (cor: string): string => TOM[cor] ?? cor;

/** O que se reconhece da cabeça a alguns metros: o chapéu ou, sem ele, se é homem ou mulher, corte, tom do cabelo e barba. De longe, careca e cabelo raspado são a mesma coisa. */
export function cabecaDe(a: Aparencia): string {
  if (a.chapeu !== 'nenhum') return `${a.chapeu} ${tom(a.corChapeu)}`;
  if (a.cabelo === 'careca' || a.cabelo === 'raspado') return 'careca';
  const barba = a.barba === 'rala' ? 'nenhuma' : a.barba;
  return `${a.silhueta} ${a.cabelo} ${tom(a.corCabelo)} ${barba}`;
}

/** O que se reconhece da roupa: o desenho, seja de que cor for, ou, na lisa, o conjunto de cima e de baixo. */
export function roupaDe(a: Aparencia): string {
  if (a.estampa === 'peito' || a.estampa === 'time') return `${a.estampa} ${a.desenho}`;
  if (a.estampa !== 'lisa') return `${a.estampa} ${a.corCima}`;
  return `${a.cima} ${tom(a.corCima)} ${a.baixo} ${tom(a.corBaixo)}`;
}

const lista: Aparencia[] = [];
const marcas = (a: Aparencia): string[] => [cabecaDe(a), roupaDe(a)];
const vistos = new Set(Object.values(UNIFORMES).flatMap(marcas));
let semente = 0;

function proximo(): Aparencia {
  const silhueta = lista.length % 2 ? 'm' : 'f';
  const n = lista.length >> 1;
  const deChapeu = n % DE_CHAPEU[silhueta] === 1;
  for (let k = 0; ; k++) {
    const a = sortearAparencia(++semente);
    if (a.silhueta !== silhueta || a.idade !== IDADES[n % IDADES.length] || (a.chapeu !== 'nenhum') !== deChapeu) continue;
    if (k < PACIENCIA.corpo && corpo(a) !== CORPOS[n % CORPOS.length]) continue;
    if (k < PACIENCIA.tudo && marcas(a).some((m) => vistos.has(m))) continue;
    for (const m of marcas(a)) vistos.add(m);
    return a;
  }
}

/** Quem divide a calçada, sempre os mesmos: metade mulheres, idade e corpo variados, e ninguém repete a cabeça nem a estampa de outro. */
export function doPovo(n: number): Aparencia {
  while (lista.length <= n) lista.push(proximo());
  return lista[n]!;
}
