import type { Andar, Planta } from './formato';

/** Altura do piso de cima e do forro de cima. */
const [CIMA, FORRO] = [2.8, 2.6];

const terreo: Andar = {
  y: 0,
  pe: FORRO,
  comodos: [
    { nome: 'varanda', area: [0.2, 0, 7, 1.3], parede: 'clara', forro: 'branca', aberto: true, lampada: [2, 0.65] },
    { nome: 'garagem', area: [3.8, 1.3, 7, 6.3], piso: 'porcelanatoClaro', parede: 'clara', forro: 'branca', aberto: true, lampada: [5.4, 3.6] },
    { nome: 'sala', area: [0.2, 1.5, 3.6, 6.3], piso: 'porcelanato', parede: 'branca', forro: 'branca', rodape: 'rodape', lampada: [1.9, 3.9] },
    { nome: 'cozinha', area: [0.2, 6.5, 4.3, 8.75], piso: 'porcelanato', parede: 'branca', forro: 'branca', rodape: 'rodape', lampada: [2, 7.8] },
    { nome: 'cozinha', area: [0.2, 8.75, 3.05, 11.4], piso: 'porcelanato', parede: 'branca', forro: 'branca', rodape: 'rodape', lampada: [1.7, 10] },
    { nome: 'escada', area: [4.3, 6.5, 7, 8.75], piso: 'porcelanato', parede: 'branca', rodape: 'rodape' },
    { nome: 'lavanderia', area: [3.2, 8.9, 5.3, 11.4], piso: 'porcelanato', parede: 'branca', barrado: { ate: 2.6, tinta: 'azulejo' }, forro: 'branca', lampada: [4.2, 10.1] },
    { nome: 'lavabo', area: [5.45, 8.9, 7, 11.4], piso: 'porcelanato', parede: 'branca', barrado: { ate: 1.2, tinta: 'azulejo' }, forro: 'branca', lampada: [6.2, 10.1] },
  ],
  paredes: [
    { linha: [0.1, 1.4, 7.1, 1.4], grossura: 0.2, vaos: [{ tipo: 'janela', de: 0.95, ate: 2.15, base: 1, topo: 2.1 }, { tipo: 'vazio', de: 3.8, ate: 7, topo: 2.35 }] },
    { linha: [0.1, 1.4, 0.1, 11.5], grossura: 0.2 },
    { linha: [7.1, 1.4, 7.1, 11.5], grossura: 0.2 },
    {
      linha: [0.1, 11.5, 7.1, 11.5], grossura: 0.2,
      vaos: [
        { tipo: 'janela', de: 0.75, ate: 1.95, base: 1.15, topo: 2.1 },
        { tipo: 'janela', de: 3.35, ate: 4.25, base: 1.2, topo: 2.1 },
        { tipo: 'porta', de: 4.42, ate: 5.2, topo: 2.1 },
        { tipo: 'basculante', de: 5.9, ate: 6.5, base: 1.6, topo: 2.1 },
      ],
    },
    { linha: [3.7, 1.4, 3.7, 6.4], grossura: 0.2, vaos: [{ tipo: 'porta', de: 2, ate: 2.85, topo: 2.1, tinta: 'imbuia' }] },
    { linha: [0.1, 6.4, 7.1, 6.4], grossura: 0.2, vaos: [{ tipo: 'vazio', de: 1.4, ate: 3.6, topo: 2.3 }, { tipo: 'porta', de: 3.9, ate: 4.7, topo: 2.1, tinta: 'imbuia' }] },
    { linha: [3.125, 8.825, 4.3, 8.825], grossura: 0.15, menos: 'ripado', vaos: [{ tipo: 'porta', de: 3.45, ate: 4.2, topo: 2.1 }] },
    { linha: [4.3, 8.825, 7.1, 8.825], grossura: 0.15 },
    { linha: [3.125, 8.825, 3.125, 11.5], grossura: 0.15, menos: 'ripado' },
    { linha: [5.375, 8.825, 5.375, 11.5], grossura: 0.15, vaos: [{ tipo: 'porta', de: 9.4, ate: 10.15, topo: 2.1 }] },
  ],
  moveis: [],
};

const cima: Andar = {
  y: CIMA,
  pe: FORRO,
  laje: 0.2,
  lajes: [[0.2, 0.05, 7, 1.3], [0, 1.3, 7.2, 6.5], [0, 6.5, 4.3, 8.75], [0, 8.75, 7.2, 11.6], [7, 6.5, 7.2, 8.75]],
  comodos: [
    { nome: 'sacada', area: [0.2, 0.1, 7, 1.3], piso: 'porcelanatoClaro', parede: 'clara', forro: 'branca', aberto: true, lampada: [5, 0.7] },
    { nome: 'quarto da frente', area: [0.2, 1.5, 3.2, 5.95], piso: 'porcelanato', parede: 'branca', forro: 'branca', rodape: 'rodape', lampada: [1.7, 3.7] },
    { nome: 'quarto do lado', area: [3.35, 1.5, 7, 6.3], piso: 'porcelanato', parede: 'branca', forro: 'branca', rodape: 'rodape', lampada: [5.2, 3.9] },
    { nome: 'corredor', area: [2.2, 6.1, 3.2, 6.5], piso: 'porcelanato', parede: 'branca', forro: 'branca', rodape: 'rodape' },
    { nome: 'corredor', area: [2.2, 6.5, 4.3, 8.75], piso: 'porcelanato', parede: 'branca', forro: 'branca', rodape: 'rodape', lampada: [3.3, 7.6] },
    { nome: 'escada', area: [4.3, 6.5, 7, 8.75], parede: 'branca', forro: 'branca', lampada: [5.4, 7.6] },
    { nome: 'banheiro da suíte', area: [0.2, 6.1, 2.05, 7.55], piso: 'porcelanato', parede: 'azulejo', forro: 'branca', lampada: [1.1, 6.8] },
    { nome: 'banheiro', area: [0.2, 7.7, 2.05, 11.4], piso: 'porcelanato', parede: 'azulejo', forro: 'branca', lampada: [1.1, 9.2] },
    { nome: 'quarto dos fundos', area: [2.2, 8.9, 7, 11.4], piso: 'porcelanato', parede: 'branca', forro: 'branca', rodape: 'rodape', lampada: [4.6, 10.1] },
  ],
  paredes: [
    { linha: [0.1, 1.4, 7.1, 1.4], grossura: 0.2, vaos: [{ tipo: 'correr', de: 0.9, ate: 2.5, topo: 2.15 }, { tipo: 'correr', de: 4.4, ate: 6, topo: 2.15 }] },
    { linha: [0.1, 1.4, 0.1, 11.5], grossura: 0.2 },
    { linha: [7.1, 1.4, 7.1, 11.5], grossura: 0.2 },
    { linha: [0.1, 11.5, 7.1, 11.5], grossura: 0.2, vaos: [{ tipo: 'basculante', de: 0.85, ate: 1.45, base: 1.6, topo: 2.1 }, { tipo: 'janela', de: 3.9, ate: 5.3, base: 1, topo: 2.1 }] },
    { linha: [3.275, 1.4, 3.275, 6.4], grossura: 0.15 },
    { linha: [0.1, 6.025, 3.275, 6.025], grossura: 0.15, vaos: [{ tipo: 'porta', de: 0.75, ate: 1.5, topo: 2.1 }, { tipo: 'porta', de: 2.3, ate: 3.1, topo: 2.1 }] },
    { linha: [3.275, 6.4, 7.1, 6.4], grossura: 0.2, vaos: [{ tipo: 'porta', de: 3.42, ate: 4.22, topo: 2.1 }] },
    { linha: [2.125, 6.025, 2.125, 11.5], grossura: 0.15, vaos: [{ tipo: 'porta', de: 7.85, ate: 8.6, topo: 2.1 }] },
    { linha: [0.1, 7.625, 2.125, 7.625], grossura: 0.15 },
    { linha: [2.125, 8.825, 7.1, 8.825], grossura: 0.15, vaos: [{ tipo: 'porta', de: 3, ate: 3.8, topo: 2.1 }] },
  ],
  moveis: [],
};

/**
 * O sobrado do personagem: geminado, com a garagem aberta embaixo do quarto, sacada na largura toda e pátio de blocos na frente.
 * É a casa em que todo mundo começa.
 */
export const sobrado: Planta = {
  lote: { frente: 7.2, fundo: 22 },
  casa: { x: 0, z: 5.6 },
  fora: 'clara',
  tintas: {
    clara: { camada: 'reboco', cor: '#d9d2c5', sujeira: 0.22 },
    branca: { camada: 'liso', cor: '#eeece6', aspereza: 0.9 },
    escura: { camada: 'reboco', cor: '#4c4e51', sujeira: 0.2 },
    telhado: { camada: 'fibrocimento', cor: '#b9b7b0', baixo: 'mofo', falha: 0.2 },
    porcelanato: { camada: 'liso', cor: '#9c9a95', aspereza: 0.34, relevo: { tipo: 'placas', lado: 0.8, junta: '#6f6d69' } },
    porcelanatoClaro: { camada: 'liso', cor: '#c9c1b4', aspereza: 0.28, relevo: { tipo: 'placas', lado: 0.6, junta: '#a39c90' } },
    rodape: { camada: 'liso', cor: '#7d7b76', aspereza: 0.4 },
    azulejo: { camada: 'liso', cor: '#efefec', aspereza: 0.22, relevo: { tipo: 'placas', lado: 0.6, junta: '#cfcfca' } },
    decorado: { camada: 'liso', cor: '#e6e6e4', aspereza: 0.25 },
    grafiteFosco: { camada: 'liso', cor: '#77746f', aspereza: 0.7, relevo: { tipo: 'placas', lado: 0.6, junta: '#605d59' } },
    ripado: { camada: 'madeira', cor: '#a87546', aspereza: 0.8, relevo: { tipo: 'ripado', passo: 0.05 } },
    imbuia: { camada: 'madeira', cor: '#5a2b1c', aspereza: 0.6 },
    cedro: { camada: 'madeira', cor: '#b5733f', aspereza: 0.55 },
    esquadria: { camada: 'liso', cor: '#eceeee', aspereza: 0.45 },
    ferroBranco: { camada: 'liso', cor: '#e9eae8', aspereza: 0.55, sujeira: 0.12 },
    muro: { camada: 'reboco', cor: '#cfc8bb', sujeira: 0.45, baixo: 'mofo', falha: 0.08 },
    bloco: { camada: 'cimentado', cor: '#8b8d92', relevo: { tipo: 'espinha', bloco: 0.13, tons: ['#8d9096', '#7d8087', '#9a9ca0', '#74777f'] } },
    cimento: { camada: 'cimentado', cor: '#c9c5bb', baixo: 'cimentadoVelho', falha: 0.3 },
    grama: { camada: 'grama', cor: '#ffffff', baixo: 'terra', falha: 0.15 },
    ferro: { camada: 'liso', cor: '#d9dbdb', aspereza: 0.4 },
  },
  andares: [terreo, cima],
  escadas: [
    { area: [4.3, 7.65, 6.05, 8.75], para: 'x+', y0: 0, y1: 1.4, degraus: 8, piso: 'porcelanato', corpo: 'branca', guarda: 'z-' },
    { area: [6.05, 6.5, 7, 8.75], para: 'x+', y0: 1.4, y1: 1.4, degraus: 0, piso: 'porcelanato', corpo: 'branca' },
    { area: [4.3, 6.5, 6.05, 7.6], para: 'x-', y0: 1.4, y1: CIMA, degraus: 8, piso: 'porcelanato', corpo: 'branca', guarda: 'z+' },
  ],
  blocos: [
    // a moldura escura: as duas abas, a viga da sacada, a testeira e a platibanda
    { caixa: [0, 0, 0, 0.2, 6.5, 1.3], tinta: 'escura' },
    { caixa: [7, 0, 0, 7.2, 6.5, 1.3], tinta: 'escura' },
    { caixa: [0.2, 2.52, 0, 7, 2.9, 0.1], tinta: 'escura' },
    { caixa: [0.2, 5.34, 0, 7, 6.5, 0.15], tinta: 'escura' },
    { caixa: [3.5, 5.16, 0.15, 3.68, 5.4, 1.3], tinta: 'escura' },
    { caixa: [0, 5.4, 1.3, 0.2, 6.2, 11.6], tinta: 'clara' },
    { caixa: [7, 5.4, 1.3, 7.2, 6.2, 11.6], tinta: 'clara' },
    { caixa: [0.2, 5.4, 11.4, 7, 6.2, 11.6], tinta: 'clara' },
    { caixa: [0.2, 5.42, 0.15, 7, 5.56, 11.4], tinta: 'telhado', nome: 'laje' },
  ],
  guardas: [
    { linha: [0.2, 0.05, 7, 0.05], y: 2.9, alto: 0.98, tipo: 'vidro', tinta: 'esquadria' },
    { linha: [4.3, 7.65, 4.3, 8.75], y: CIMA, alto: 0.95, tipo: 'ferro', tinta: 'ferro' },
  ],
  portao: { de: 4, ate: 7.05, alto: 2.2, abre: 'esquerda', desenho: 'barras', tinta: 'ferroBranco' },
  muros: [
    { linha: [0, 0.075, 4, 0.075], alto: 0.95, tinta: 'muro', gradil: { ate: 2.2, tinta: 'ferroBranco' } },
    { linha: [7.05, 0.075, 7.2, 0.075], alto: 2.2, tinta: 'muro' },
    { linha: [0.075, 0.15, 0.075, 5.6], alto: 2.2, tinta: 'muro' },
    { linha: [7.125, 0.15, 7.125, 5.6], alto: 2.2, tinta: 'muro' },
    { linha: [0.075, 17.2, 0.075, 22], alto: 2.2, tinta: 'muro' },
    { linha: [7.125, 17.2, 7.125, 22], alto: 2.2, tinta: 'muro' },
    { linha: [0, 21.925, 7.2, 21.925], alto: 2.2, tinta: 'muro' },
  ],
  quintal: [
    { area: [0, 0, 7.2, 6.9], tinta: 'bloco' },
    { area: [0, 17.2, 7.2, 18.8], tinta: 'cimento' },
    { area: [0, 18.8, 7.2, 22], tinta: 'grama' },
  ],
};
