import type { Tinta } from '../casa/formato';
import type { Tema, Sorte } from './tracado';

/*
 * O gosto e o bolso de cada casa: piso, azulejo, cor de parede e a madeira dos móveis. Sai da semente do prédio e do tamanho
 * dele, e é inventado: não diz nada de quem mora ali.
 */

export interface Estilo {
  /** 0 é a casa simples, 1 a do meio, 2 a caprichada. */
  classe: 0 | 1 | 2;
  velha: boolean;
  tintas: Record<string, Tinta>;
  /** As cores de parede de quarto, uma para cada. */
  paredes: readonly string[];
}

const um = <T>(r: Sorte, l: readonly T[]): T => l[Math.floor(r() * l.length)]!;
const placas = (cor: string, junta: string, lado: number, aspereza = 0.25): Tinta => ({ camada: 'liso', cor, aspereza, relevo: { tipo: 'placas', lado, junta } });

const CERAMICA = [['#cbb997', '#9c8d70'], ['#b9b2a4', '#8d877a'], ['#c9a987', '#9a7d5e'], ['#a8b0ab', '#7d8580'], ['#d5cdbd', '#a49c8b']] as const;
const PORCELANATO = [['#a29f98', '#7c7973'], ['#d3cabb', '#aba395'], ['#c4c3bf', '#99978f'], ['#8f8a83', '#6d6963']] as const;
const VIVAS = ['#a9c9c4', '#e3c98f', '#cfdba9', '#e0b7a1', '#a8bfd6', '#d8b9cc', '#e8d9a0'];
const MANSAS = ['#ece4d2', '#e6e8e1', '#efe6da', '#dfe3dd', '#e9dccb'];
const AZULEJOS = [['#e9ece8', '#bfc3bd'], ['#bcd6de', '#8fabb4'], ['#ecd9c6', '#bfa88f'], ['#c9dcc3', '#9ab093'], ['#f0e3a8', '#c4b678']] as const;
const MADEIRAS = ['#6b4329', '#8a5a34', '#4f3222', '#b98a56', '#a0683c'];

export function estiloDe(r: Sorte, tema: Tema, area: number, andares: number, ferragem: string): Estilo {
  const bolso = r() + (area - 70) / 220 + (andares > 1 ? 0.18 : 0);
  const classe = bolso < 0.42 ? 0 : bolso < 0.95 ? 1 : 2;
  const velha = r() < (classe === 2 ? 0.25 : 0.5);
  const [az, junta] = velha || classe === 0 ? um(r, AZULEJOS) : AZULEJOS[0];
  const pintura = (cor: string): Tinta => ({ camada: classe === 0 || velha ? 'reboco' : 'liso', cor, aspereza: 0.9, ...(classe === 0 && { sujeira: 0.12 }) });
  const madeira = um(r, classe === 2 && !velha ? MADEIRAS.slice(0, 3) : MADEIRAS);
  const [porcelanato, ceramica] = [um(r, PORCELANATO), um(r, CERAMICA)];
  const seco: Tinta = classe === 2 ? (velha ? placas(madeira, '#3c281a', 0.3, 0.45) : placas(porcelanato[0], porcelanato[1], 0.8, 0.15))
    : classe === 1 ? (velha && r() < 0.6 ? { camada: 'madeira', cor: '#a8713f', aspereza: 0.5, relevo: { tipo: 'placas', lado: 0.42, junta: '#5d3b20' } } : placas(ceramica[0], ceramica[1], 0.45))
      // vermelhão encerado ou cimento queimado
      : r() < 0.45 ? { camada: 'cimentado', cor: '#b0503d', aspereza: 0.55 } : r() < 0.4 ? { camada: 'cimentado', cor: '#b9b5ab', aspereza: 0.7 } : placas(ceramica[0], ceramica[1], 0.33);
  const cores = classe === 0 ? VIVAS : classe === 1 ? [...VIVAS.slice(0, 5), ...MANSAS] : MANSAS;
  const sala = classe === 2 ? um(r, MANSAS) : r() < 0.45 ? um(r, VIVAS) : um(r, MANSAS);
  const tijolo: Tinta = { camada: 'tijolo', cor: '#ffffff' };
  const [obra, galpao] = [tema === 'obra', tema === 'galpao'];
  const loja = r();
  return {
    classe, velha,
    paredes: ['quarto1', 'quarto2', 'quarto3'],
    tintas: {
      sala: obra ? tijolo : galpao ? { camada: 'reboco', cor: '#c8c6bd', sujeira: 0.3 } : pintura(tema === 'moradia' ? sala : tema === 'nave' ? '#efe8d8' : um(r, ['#eceae4', '#e6ddca', '#dfe5e6', '#e9e2d0'])),
      quarto1: pintura(um(r, cores)), quarto2: pintura(um(r, cores)), quarto3: pintura(um(r, cores)),
      forro: obra || galpao ? { camada: 'concreto', cor: '#b9b6ae' } : velha && classe < 2 && r() < 0.35 ? { camada: 'madeira', cor: '#c49a66', aspereza: 0.7, relevo: { tipo: 'ripado', passo: 0.1 } } : { camada: 'liso', cor: '#f2f1ec', aspereza: 0.9 },
      seco: obra ? { camada: 'cimentadoVelho', cor: '#bdb8ac' } : galpao ? { camada: 'cimentado', cor: '#a9a69e', aspereza: 0.8 } : tema === 'loja' ? (loja < 0.6 ? placas(ceramica[0], ceramica[1], 0.6, 0.2) : { camada: 'liso', cor: '#b8b2a6', aspereza: 0.35 }) : tema === 'nave' ? { camada: 'ladrilho', cor: '#d9cdbb' } : seco,
      molhado: obra ? { camada: 'cimentadoVelho', cor: '#bdb8ac' } : classe === 2 && !velha ? placas(porcelanato[0], porcelanato[1], 0.6, 0.18) : velha && r() < 0.6 ? { camada: 'ladrilho', cor: um(r, ['#e2d6c2', '#c8d2cc', '#d8c0ac']) } : placas(ceramica[0], ceramica[1], 0.33),
      azulejo: obra ? tijolo : placas(az, junta, classe === 2 ? 0.6 : 0.3, 0.2),
      rodape: { camada: 'liso', cor: classe === 2 ? '#e8e6df' : ceramica[1], aspereza: 0.4 },
      cedro: classe === 0 && r() < 0.5 ? { camada: 'liso', cor: um(r, ['#e6e2d6', '#7a9a92', '#8b6b4a']), aspereza: 0.6 } : { camada: 'madeira', cor: madeira, aspereza: 0.55 },
      movel: classe === 0 && r() < 0.4 ? { camada: 'liso', cor: '#e8e4da', aspereza: 0.5 } : { camada: 'madeira', cor: um(r, MADEIRAS), aspereza: 0.6 },
      armario: r() < 0.5 ? { camada: 'liso', cor: um(r, classe === 2 ? ['#dcdad4', '#6d7672', '#c9c2b4'] : ['#ecebe6', '#d9c7a3', '#b8c9c4']), aspereza: 0.4 } : { camada: 'madeira', cor: madeira, aspereza: 0.55 },
      sofa: { camada: 'liso', cor: um(r, ['#6e5b4a', '#5c6b73', '#7a3f35', '#8a8478', '#3f4f45', '#a08a6c']), aspereza: 1.5 },
      pano: { camada: 'liso', cor: um(r, ['#c9694a', '#4d7ea8', '#d9b34a', '#7fa36b', '#b55a78', '#e5dcc6']), aspereza: 1.5 },
      esquadria: { camada: 'liso', cor: ferragem, aspereza: 0.45 },
      ferro: { camada: 'liso', cor: classe === 2 ? '#d9dbdb' : '#3f4346', aspereza: 0.5 },
      degrau: obra ? { camada: 'concreto', cor: '#b9b6ae' } : seco.relevo ? { ...seco, relevo: undefined } as Tinta : seco,
      fora: { camada: 'reboco', cor: '#cfc8bb' },
    },
  };
}
