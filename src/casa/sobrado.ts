import type { Andar, Planta } from './formato';

/** Altura do piso de cima e do forro de cima. */
const [CIMA, FORRO] = [2.8, 2.6];

const terreo: Andar = {
  y: 0,
  pe: FORRO,
  comodos: [
    { nome: 'varanda', area: [0.2, 0, 7, 1.3], parede: 'clara', forro: 'branca', aberto: true, junto: 'frente', acesa: true, lampada: [2, 0.65] },
    { nome: 'garagem', area: [3.8, 1.3, 7, 6.3], piso: 'porcelanatoClaro', parede: 'clara', forro: 'branca', aberto: true, junto: 'frente', acesa: true, lampada: [5.4, 3.6] },
    { nome: 'sala', area: [0.2, 1.5, 3.6, 6.3], piso: 'porcelanato', parede: 'branca', forro: 'branca', rodape: 'rodape', junto: 'baixo', acesa: true, lampada: [1.9, 3.9] },
    { nome: 'cozinha', area: [0.2, 6.5, 4.3, 8.75], piso: 'porcelanato', parede: 'branca', forro: 'branca', rodape: 'rodape', junto: 'baixo', lampada: [2, 7.8] },
    { nome: 'cozinha', area: [0.2, 8.75, 3.05, 11.4], piso: 'porcelanato', parede: 'branca', forro: 'branca', rodape: 'rodape', junto: 'baixo', lampada: [1.7, 10] },
    { nome: 'escada', area: [4.3, 6.5, 7, 8.75], piso: 'porcelanato', parede: 'branca', rodape: 'rodape', junto: 'cima' },
    { nome: 'lavanderia', area: [3.2, 8.9, 5.3, 11.4], piso: 'porcelanato', parede: 'branca', barrado: { ate: 2.6, tinta: 'azulejo' }, forro: 'branca', lampada: [4.2, 10.1] },
    { nome: 'lavabo', area: [5.45, 8.9, 7, 11.4], piso: 'porcelanato', parede: 'branca', barrado: { ate: 1.2, tinta: 'azulejo' }, forro: 'branca', lampada: [6.2, 10.1] },
  ],
  paredes: [
    { linha: [0.1, 1.4, 7.1, 1.4], grossura: 0.2, vaos: [{ tipo: 'janela', de: 0.95, ate: 2.15, base: 1, topo: 2.1 }, { tipo: 'vazio', de: 3.8, ate: 7, topo: 2.35 }] },
    { linha: [0.1, 1.4, 0.1, 11.5], grossura: 0.2 },
    { linha: [7.1, 1.4, 7.1, 11.5], grossura: 0.2 },
    { linha: [0.1, 11.5, 3.125, 11.5], grossura: 0.2, menos: 'grafiteFosco', vaos: [{ tipo: 'janela', de: 0.75, ate: 1.95, base: 1.15, topo: 2.1 }] },
    {
      linha: [3.125, 11.5, 7.1, 11.5], grossura: 0.2,
      vaos: [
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
  moveis: [
    // sala
    { tipo: 'painelTv', x: 0.41, z: 3.5, giro: 1 },
    { tipo: 'sofa', x: 3.13, z: 4.5, giro: 3, l: 2 },
    { tipo: 'mesinha', x: 1.65, z: 4.4, giro: 1 },
    { tipo: 'tapete', x: 1.85, z: 4.4, giro: 1, l: 2.4, f: 1.7 },
    { tipo: 'cortina', x: 1.55, z: 1.58, giro: 2, l: 1.7, a: 2.25 },
    { tipo: 'quadro', x: 3.583, z: 4.5, giro: 3, l: 0.95, a: 0.6 },
    { tipo: 'arCondicionado', x: 2.85, z: 1.61, giro: 2 },
    { tipo: 'planta', x: 0.55, z: 5.85 },
    // cozinha em L, com a geladeira na ponta
    { tipo: 'geladeira', x: 0.56, z: 7.55, giro: 1 },
    { tipo: 'balcao', x: 0.5, z: 9.7, giro: 1, l: 3.4 },
    { tipo: 'balcao', x: 1.25, z: 11.1, l: 0.9 },
    { tipo: 'gaveteiro', x: 1.925, z: 11.1 },
    { tipo: 'cuba', x: 1.25, z: 11.1 },
    { tipo: 'cooktop', x: 0.5, z: 9.7, giro: 1 },
    { tipo: 'coifa', x: 0.43, z: 9.7, giro: 1, y: 1.64 },
    { tipo: 'azulejoDecorado', x: 0.207, z: 9.95, giro: 1, l: 2.9, y: 0.98, a: 0.6 },
    { tipo: 'aereo', x: 0.37, z: 8.25, giro: 1, l: 0.5, a: 0.86, y: 1.45 },
    { tipo: 'aereoComNicho', x: 0.37, z: 8.9, giro: 1, l: 0.8 },
    { tipo: 'aereo', x: 0.37, z: 9.7, giro: 1, l: 0.8, a: 0.54, y: 1.77 },
    { tipo: 'aereo', x: 0.37, z: 10.75, giro: 1, l: 1.3, a: 0.76 },
    { tipo: 'churrasqueira', x: 2.62, z: 11.37 },
    { tipo: 'mesaJantar', x: 1.87, z: 7.6, giro: 1 },
    // lavanderia, lavabo e o varal lá fora
    { tipo: 'tanque', x: 3.5, z: 11.15 },
    { tipo: 'lavadora', x: 4.08, z: 11.1 },
    { tipo: 'aereo', x: 5.13, z: 10.6, giro: 3, l: 1.2 },
    { tipo: 'vasoSanitario', x: 6.2, z: 11.07 },
    { tipo: 'bancada', x: 6.79, z: 9.6, giro: 3, l: 0.8, f: 0.42 },
    { tipo: 'espelho', x: 6.95, z: 9.6, giro: 3, l: 0.7 },
    { tipo: 'varal', x: 2.4, z: 12.25, l: 3 },
  ],
};

const cima: Andar = {
  y: CIMA,
  pe: FORRO,
  laje: 0.2,
  lajes: [[0.2, 0.05, 7, 1.3], [0, 1.3, 7.2, 6.5], [0, 6.5, 4.3, 8.75], [0, 8.75, 7.2, 11.6], [7, 6.5, 7.2, 8.75]],
  comodos: [
    { nome: 'sacada', area: [0.2, 0.1, 7, 1.3], piso: 'porcelanatoClaro', parede: 'clara', forro: 'branca', aberto: true, acesa: true, lampada: [5, 0.7] },
    { nome: 'quarto da frente', area: [0.2, 1.5, 3.2, 5.95], piso: 'porcelanato', parede: 'branca', forro: 'branca', rodape: 'rodape', lampada: [1.7, 3.7] },
    { nome: 'quarto do lado', area: [3.35, 1.5, 7, 6.3], piso: 'porcelanato', parede: 'branca', forro: 'branca', rodape: 'rodape', lampada: [5.2, 3.9] },
    { nome: 'corredor', area: [2.2, 6.1, 3.2, 6.5], piso: 'porcelanato', parede: 'branca', forro: 'branca', rodape: 'rodape', junto: 'cima' },
    { nome: 'corredor', area: [2.2, 6.5, 4.3, 8.75], piso: 'porcelanato', parede: 'branca', forro: 'branca', rodape: 'rodape', junto: 'cima', lampada: [3.3, 7.6] },
    { nome: 'escada', area: [4.3, 6.5, 7, 8.75], parede: 'branca', forro: 'branca', junto: 'cima', acesa: true, lampada: [5.4, 7.6] },
    { nome: 'banheiro da suíte', area: [0.2, 6.1, 2.05, 7.55], piso: 'porcelanato', parede: 'azulejo', forro: 'branca', lampada: [1.1, 6.8] },
    { nome: 'banheiro', area: [0.2, 7.7, 2.05, 11.4], piso: 'porcelanato', parede: 'azulejo', forro: 'branca', lampada: [1.1, 9.2] },
    { nome: 'quarto dos fundos', area: [2.2, 8.9, 7, 11.4], piso: 'porcelanato', parede: 'branca', forro: 'branca', rodape: 'rodape', lampada: [4.6, 10.1] },
  ],
  paredes: [
    { linha: [0.1, 1.4, 7.1, 1.4], grossura: 0.2, vaos: [{ tipo: 'correr', de: 0.9, ate: 2.5, topo: 2.15 }, { tipo: 'correr', de: 4.4, ate: 6, topo: 2.15 }] },
    { linha: [0.1, 1.4, 0.1, 11.5], grossura: 0.2 },
    { linha: [7.1, 1.4, 7.1, 11.5], grossura: 0.2 },
    { linha: [0.1, 11.5, 2.125, 11.5], grossura: 0.2, menos: 'grafiteFosco', vaos: [{ tipo: 'basculante', de: 0.85, ate: 1.45, base: 1.6, topo: 2.1 }] },
    { linha: [2.125, 11.5, 7.1, 11.5], grossura: 0.2, vaos: [{ tipo: 'janela', de: 3.9, ate: 5.3, base: 1, topo: 2.1 }] },
    { linha: [3.275, 1.4, 3.275, 6.4], grossura: 0.15 },
    { linha: [0.1, 6.025, 3.275, 6.025], grossura: 0.15, vaos: [{ tipo: 'porta', de: 0.75, ate: 1.5, topo: 2.1 }, { tipo: 'porta', de: 2.3, ate: 3.1, topo: 2.1 }] },
    { linha: [3.275, 6.4, 7.1, 6.4], grossura: 0.2, vaos: [{ tipo: 'porta', de: 3.42, ate: 4.22, topo: 2.1 }] },
    { linha: [2.125, 6.025, 2.125, 11.5], grossura: 0.15, vaos: [{ tipo: 'porta', de: 7.85, ate: 8.6, topo: 2.1 }] },
    { linha: [0.1, 7.625, 2.125, 7.625], grossura: 0.15 },
    { linha: [2.125, 8.825, 7.1, 8.825], grossura: 0.15, vaos: [{ tipo: 'porta', de: 3, ate: 3.8, topo: 2.1 }] },
  ],
  moveis: [
    // o quarto dele: é nesta cama que se dorme
    { tipo: 'camaCasal', x: 1.225, z: 3.4, giro: 1 },
    { tipo: 'criado', x: 0.4, z: 2.35, giro: 1 },
    { tipo: 'criado', x: 0.4, z: 4.45, giro: 1 },
    { tipo: 'guardaRoupa', x: 0.475, z: 5.32, giro: 1, l: 1.15, f: 0.55 },
    { tipo: 'cortina', x: 1.7, z: 1.58, giro: 2, l: 2.1, a: 2.35 },
    { tipo: 'quadro', x: 0.217, z: 3.4, giro: 1, l: 1.1, a: 0.5, y: 1.4 },
    { tipo: 'quadro', x: 3.183, z: 3.4, giro: 3 },
    { tipo: 'arCondicionado', x: 3.09, z: 4.7, giro: 3 },
    { tipo: 'box', x: 0.55, z: 6.825, giro: 1, l: 1.45, f: 0.7 },
    { tipo: 'vasoSanitario', x: 1.25, z: 7.22 },
    { tipo: 'bancada', x: 1.84, z: 7.22, giro: 3, l: 0.62, f: 0.42 },
    { tipo: 'espelho', x: 2, z: 7.22, giro: 3, l: 0.55 },
    // quarto do lado: escritório e visita
    { tipo: 'camaSolteiro', x: 6.01, z: 5.75, giro: 3 },
    { tipo: 'guardaRoupa', x: 6.7, z: 3.55, giro: 3, l: 1.7 },
    { tipo: 'escrivaninha', x: 3.63, z: 3.2, giro: 1 },
    { tipo: 'estante', x: 3.5, z: 4.6, giro: 1 },
    { tipo: 'cortina', x: 5.2, z: 1.58, giro: 2, l: 2.1, a: 2.35 },
    { tipo: 'tapete', x: 5.1, z: 3.7, giro: 1 },
    // banheiro comprido: bancada, vaso e o chuveiro no fundo
    { tipo: 'bancada', x: 0.44, z: 8.5, giro: 1, l: 1.2 },
    { tipo: 'espelho', x: 0.25, z: 8.5, giro: 1, l: 1.15 },
    { tipo: 'vasoSanitario', x: 0.53, z: 9.6, giro: 1 },
    { tipo: 'box', x: 1.125, z: 10.95 },
    { tipo: 'nicho', x: 1.3, z: 11.385, y: 1.05 },
    { tipo: 'toalheiro', x: 2.02, z: 9.7, giro: 3 },
    // quarto dos fundos
    { tipo: 'camaSolteiro', x: 6.01, z: 10.9, giro: 3 },
    { tipo: 'guardaRoupa', x: 5.6, z: 9.2, giro: 2, l: 1.8 },
    { tipo: 'comoda', x: 2.44, z: 10.4, giro: 1 },
    { tipo: 'cortina', x: 4.6, z: 11.32, l: 1.9, a: 2.25 },
    // corredor e sacada
    { tipo: 'quadro', x: 2.217, z: 7.1, giro: 1, l: 0.5, a: 0.7 },
    { tipo: 'espreguicadeira', x: 6.3, z: 0.75 },
    { tipo: 'planta', x: 0.5, z: 0.95, a: 0.9 },
  ],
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
    // pintada há pouco: com qualquer sujeira a parede da rua ganha escorrido de chuva e lasca
    clara: { camada: 'liso', cor: '#f3ecdd', aspereza: 0.9 },
    branca: { camada: 'liso', cor: '#f4f3ee', aspereza: 0.9 },
    escura: { camada: 'reboco', cor: '#4c4e51' },
    telhado: { camada: 'fibrocimento', cor: '#b9b7b0', baixo: 'mofo', falha: 0.2 },
    porcelanato: { camada: 'liso', cor: '#a29f98', aspereza: 0.16, relevo: { tipo: 'placas', lado: 0.8, junta: '#7c7973' } },
    porcelanatoClaro: { camada: 'liso', cor: '#d3cabb', aspereza: 0.14, relevo: { tipo: 'placas', lado: 0.6, junta: '#aba395' } },
    rodape: { camada: 'liso', cor: '#7d7b76', aspereza: 0.4 },
    azulejo: { camada: 'liso', cor: '#efefec', aspereza: 0.22, relevo: { tipo: 'placas', lado: 0.6, junta: '#cfcfca' } },
    decorado: { camada: 'liso', cor: '#e6e6e4', aspereza: 0.25 },
    grafiteFosco: { camada: 'liso', cor: '#77746f', aspereza: 0.7, relevo: { tipo: 'placas', lado: 0.6, junta: '#605d59' } },
    ripado: { camada: 'madeira', cor: '#80563a', aspereza: 0.8, relevo: { tipo: 'ripado', passo: 0.05 } },
    imbuia: { camada: 'madeira', cor: '#6b2a1a', aspereza: 0.6 },
    cedro: { camada: 'madeira', cor: '#bb7f4c', aspereza: 0.55 },
    esquadria: { camada: 'liso', cor: '#eceeee', aspereza: 0.45 },
    ferroBranco: { camada: 'liso', cor: '#e9eae8', aspereza: 0.55 },
    muro: { camada: 'reboco', cor: '#cfc8bb', sujeira: 0.25, baixo: 'mofo', falha: 0.08 },
    bloco: { camada: 'reboco', cor: '#85868a', relevo: { tipo: 'espinha', bloco: 0.1, junta: '#626366', tons: ['#acadaf', '#a2a4a7', '#bab9b6', '#7d7f84', '#a7a8aa'] } },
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
  // uma de cada lado da frente, na ponta dos muros de divisa: a da direita é a do portão
  lanternas: [[0.075, 2.24, 0.24], [7.125, 2.24, 0.075]],
  quintal: [
    { area: [0, 0, 7.2, 6.9], tinta: 'bloco' },
    { area: [0, 17.2, 7.2, 18.8], tinta: 'cimento' },
    { area: [0, 18.8, 7.2, 22], tinta: 'grama' },
  ],
  enfeites: [
    // no muro da frente e no pilar do portão
    { tipo: 'medidor', x: 2.9, z: -0.03, y: 0.25 },
    { tipo: 'correio', x: 3.6, z: -0.04, y: 0.45 },
    { tipo: 'interfone', x: 7.125, z: -0.012, y: 1.25 },
    // pátio e garagem
    { tipo: 'mangueira', x: 6.99, z: 3.9, giro: 3, y: 0.85 },
    { tipo: 'tapete', x: 4.12, z: 8.02, giro: 1, l: 0.7, f: 0.45, tinta: 'escura' },
    { tipo: 'prateleira', x: 6, z: 11.73 },
    { tipo: 'bicicleta', x: 6.9, z: 10.75, giro: 3, y: 1.15 },
    // atrás e em cima
    { tipo: 'condensadora', x: 5.9, z: 17.42, giro: 2, y: 2.75 },
    { tipo: 'caixaDagua', x: 5.2, z: 15.2, y: 5.56 },
  ],
};
