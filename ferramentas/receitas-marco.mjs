const RUAS_PRACA = [
  { g: 3.75, p: [[69.87, -10.57], [71.3, 2.4], [78.66, 22.22], [108.83, 81.24], [126.9, 116.4], [138.57, 139.13], [148.72, 158.92], [146, 216]] },
  { g: 3.75, p: [[55.8, -11.2], [62.85, 3.94], [97.93, 72.97], [121.38, 119.61], [141.29, 159.22], [138.8, 203]] },
  { g: 3.75, p: [[240, 63], [200.3, 58.2], [176.3, 54.9], [158.5, 42.4], [161.5, 18.3], [164.9, -5.8], [166.6, -17.8]] },
  { g: 3.75, p: [[60, -23], [82, -33.7], [120, -40.9], [161, -39.9]] },
];

/** O que fotografar: cada cena ergue uma fila de comércios e olha dela de alguns pontos (x para a direita, z para a rua). */
export const RECEITAS = {
  lojas: [
    {
      lista: [
        { tipo: 'padaria', semente: 3, largura: 8, fundo: 12, recuo: 2 },
        { tipo: 'farmacia', semente: 2, largura: 9, fundo: 13, recuo: 2 },
        { tipo: 'roupa', semente: 5, largura: 7, fundo: 12, andares: 2, recuo: 2 },
        { tipo: 'lanchonete', semente: 4, largura: 6.5, fundo: 10, recuo: 2 },
      ],
      fotos: {
        'lojas-frente': { de: [15, 2.2, 17], para: [15, 2.3, 0], fov: 62 },
        'lojas-esquerda': { de: [-3, 1.7, 9], para: [12, 2.2, 1], fov: 55 },
        'lojas-perto': { de: [6, 1.65, 7], para: [5, 1.7, 0], fov: 55 },
      },
    },
  ],
  praca: [
    {
      marcos: ['praca', 'matriz'], centro: [160, 80], ruas: RUAS_PRACA, sombra: 150,
      fotos: {
        'praca-alto': { mapa: true, de: [62, 48, 150], para: [165, 4, 85], fov: 50 },
        'praca-matriz': { mapa: true, de: [128, 2, 92], para: [178, 11, 107], fov: 62 },
        'praca-letreiro': { mapa: true, de: [149, 1.7, 137], para: [168, 5, 116], fov: 60 },
        'praca-fonte': { mapa: true, de: [140, 1.8, 78], para: [124, 1.8, 58], fov: 60 },
        'matriz-perto': { mapa: true, de: [150, 1.8, 125], para: [185, 12, 105], fov: 62 },
        'matriz-torre': { mapa: true, de: [196, 1.8, 58], para: [218, 17, 100], fov: 62 },
        'matriz-sul': { mapa: true, de: [205, 2, 150], para: [205, 8, 110], fov: 62 },
        'praca-norte': { mapa: true, de: [150, 2.5, 50], para: [105, 2, 5], fov: 60 },
      },
    },
  ],
  cidade: [
    {
      blocos: true, perto: ['0_0', '0_-1', '-1_0', '1_0'], sombra: 130,
      fotos: {
        'cidade-praca-alto': { mapa: true, de: [55, 55, 165], para: [165, 2, 80], fov: 55 },
        'cidade-rua': { mapa: true, de: [126, 1.6, 126], para: [80, 3, 40], fov: 62 },
        'cidade-matriz': { mapa: true, de: [120, 1.7, 112], para: [185, 9, 105], fov: 62 },
        'cidade-alto': { mapa: true, de: [-90, 60, 120], para: [20, 2, -20], fov: 55 },
        'cidade-sul': { mapa: true, de: [190, 40, 210], para: [150, 2, 90], fov: 55 },
      },
    },
  ],
  terrenos: [
    {
      lista: [
        { tipo: 'estacionamento', semente: 1, largura: 20, fundo: 10, recuo: 0 },
        { tipo: 'outdoor', semente: 2, largura: 14, fundo: 10, recuo: 0 },
        { tipo: 'estacionamento', semente: 4, largura: 14, fundo: 10, recuo: 0 },
        { tipo: 'outdoor', semente: 5, largura: 8, fundo: 10, recuo: 0 },
        { tipo: 'estacionamento', semente: 7, largura: 22, fundo: 20, recuo: 0 },
      ],
      fotos: {
        'terrenos-a': { de: [10, 2.2, 15], para: [10, 2, 0], fov: 66 },
        'terrenos-b': { de: [30, 2.2, 14], para: [34, 2.4, 0], fov: 70 },
        'terrenos-c': { de: [71, 2.2, 15], para: [70, 2, 0], fov: 66 },
        'terrenos-alto': { de: [40, 22, 30], para: [40, 0, -6], fov: 75 },
        'terrenos-perto': { de: [2.5, 1.6, 6], para: [9, 1.5, -6], fov: 60 },
      },
    },
  ],
  posto: [
    {
      lista: [{ tipo: 'posto', semente: 1, largura: 26, fundo: 20, recuo: 3 }],
      fotos: {
        'posto-frente': { de: [0, 2.2, 15], para: [13, 2.8, -4], fov: 64 },
        'posto-perto': { de: [6, 1.65, 2.5], para: [13, 1.7, -7], fov: 58 },
        'posto-bomba': { de: [6.5, 1.6, -2.4], para: [9, 1.2, -6], fov: 50 },
      },
    },
  ],
  mercado: [
    {
      lista: [{ tipo: 'mercado', semente: 1, largura: 34, fundo: 30, recuo: 11 }], sombra: 60,
      fotos: {
        'mercado-frente': { de: [-6, 3, 30], para: [17, 3.2, 8], fov: 62 },
        'mercado-perto': { de: [24, 1.65, 11], para: [17, 2, 0], fov: 62 },
      },
    },
  ],
  galeria: [
    {
      lista: [
        { tipo: 'galeria', semente: 2, largura: 18, fundo: 18, andares: 4, recuo: 0 },
        { tipo: 'galeria', semente: 11, largura: 14, fundo: 16, andares: 3, recuo: 0 },
      ], sombra: 60,
      fotos: {
        'galeria-frente': { de: [16, 2.2, 24], para: [16, 5.5, 0], fov: 68 },
        'galeria-perto': { de: [-2, 1.65, 6], para: [11, 2.4, 0], fov: 62 },
      },
    },
  ],
  ladeira: [
    {
      queda: 0.1,
      lista: [
        { tipo: 'farmacia', semente: 7, largura: 9, fundo: 13, recuo: 1.5 },
        { tipo: 'padaria', semente: 9, largura: 9, fundo: 12, recuo: 1.5 },
        { tipo: 'galeria', semente: 3, largura: 16, fundo: 16, andares: 3, recuo: 1.5 },
      ], sombra: 60,
      fotos: {
        'ladeira': { de: [5, 2.3, 16], para: [16, 3.6, 0], fov: 66 },
        'ladeira-perto': { de: [11, 2.7, 6], para: [18, 3.2, 0], fov: 66 },
      },
    },
    {
      queda: -0.07,
      lista: [{ tipo: 'posto', semente: 4, largura: 30, fundo: 24, recuo: 2 }], sombra: 60,
      fotos: { 'ladeira-posto': { de: [-3, 3.4, 19], para: [15, 0.6, -6], fov: 62 } },
    },
  ],
  lojas2: [
    {
      lista: [
        { tipo: 'restaurante', semente: 1, largura: 9, fundo: 12, recuo: 2 },
        { tipo: 'banco', semente: 3, largura: 11, fundo: 14, recuo: 2 },
        { tipo: 'moveis', semente: 2, largura: 12, fundo: 16, andares: 2, recuo: 2 },
        { tipo: 'clinica', semente: 4, largura: 9, fundo: 12, recuo: 2 },
      ], sombra: 60,
      fotos: {
        'lojas2-a': { de: [9, 2.0, 14], para: [9, 2.6, 0], fov: 66 },
        'lojas2-b': { de: [30, 2.0, 14], para: [30, 2.6, 0], fov: 66 },
      },
    },
  ],
  lojas3: [
    {
      lista: [
        { tipo: 'salao', semente: 1, largura: 7, fundo: 12, recuo: 2 },
        { tipo: 'celulares', semente: 2, largura: 7, fundo: 12, recuo: 2 },
        { tipo: 'bar', semente: 3, largura: 9, fundo: 12, recuo: 2 },
        { tipo: 'otica', semente: 2, largura: 7, fundo: 12, andares: 2, recuo: 2 },
        { tipo: 'agropecuaria', semente: 1, largura: 11, fundo: 14, recuo: 2 },
        { tipo: 'petshop', semente: 4, largura: 8, fundo: 12, recuo: 2 },
        { tipo: 'materiais', semente: 3, largura: 12, fundo: 14, recuo: 2 },
        { tipo: 'papelaria', semente: 2, largura: 8, fundo: 12, recuo: 2 },
        { tipo: 'loterica', semente: 1, largura: 6, fundo: 10, recuo: 2 },
        { tipo: 'academia', semente: 2, largura: 13, fundo: 16, andares: 2, recuo: 2 },
      ], sombra: 120,
      fotos: {
        'lojas3-a': { de: [11, 2, 15], para: [11, 2.6, 0], fov: 66 },
        'lojas3-b': { de: [36, 2, 15], para: [36, 2.6, 0], fov: 66 },
        'lojas3-c': { de: [61, 2, 15], para: [61, 2.6, 0], fov: 66 },
        'lojas3-d': { de: [80, 2, 15], para: [80, 2.6, 0], fov: 66 },
      },
    },
  ],
  sobrados: [
    {
      lista: [
        { tipo: 'roupa', semente: 11, largura: 9, fundo: 12, andares: 2 },
        { tipo: 'papelaria', semente: 7, largura: 8, fundo: 12, andares: 2 },
        { tipo: 'moveis', semente: 9, largura: 12, fundo: 14, andares: 3 },
        { tipo: 'celulares', semente: 5, largura: 7, fundo: 12, andares: 2 },
        { tipo: 'galeria', semente: 6, largura: 16, fundo: 16, andares: 4 },
        { tipo: 'bar', semente: 8, largura: 8, fundo: 12, andares: 2 },
      ], sombra: 90,
      fotos: {
        'sobrados-a': { de: [16, 2, 16], para: [16, 4, 0], fov: 68 },
        'sobrados-b': { de: [46, 2, 16], para: [46, 4, 0], fov: 68 },
      },
    },
  ],
  carros: [
    {
      lista: [
        { tipo: 'oficina', semente: 2, largura: 15, fundo: 16, recuo: 6 },
        { tipo: 'borracharia', semente: 1, largura: 9, fundo: 9, recuo: 6 },
      ],
      fotos: {
        'oficina': { de: [3, 1.8, 14], para: [9, 2.4, 0], fov: 66 },
        'borracharia': { de: [24, 1.7, 11], para: [18.5, 1.9, 0], fov: 62 },
      },
    },
    {
      lista: [{ tipo: 'concessionaria', semente: 2, largura: 24, fundo: 18, recuo: 9 }], sombra: 60,
      fotos: { 'concessionaria': { de: [-3, 2.4, 22], para: [12, 2.8, 2], fov: 62 } },
    },
  ],
  publicos: [
    {
      lista: [{ tipo: 'escola', semente: 1, largura: 40, fundo: 18, andares: 2, recuo: 6 }], sombra: 70,
      fotos: { 'escola': { de: [2, 2.4, 24], para: [20, 3.4, 0], fov: 66 } },
    },
    {
      lista: [
        { tipo: 'igreja', semente: 1, largura: 11, fundo: 22, recuo: 4 },
        { tipo: 'igreja', semente: 6, largura: 12, fundo: 22, recuo: 4, vao: 6 },
      ], sombra: 60,
      fotos: { 'igreja': { de: [12, 1.8, 28], para: [12, 6, 0], fov: 62 } },
    },
    {
      lista: [{ tipo: 'ginasio', semente: 1, largura: 32, fundo: 40, recuo: 6 }], sombra: 80,
      fotos: { 'ginasio': { de: [-10, 3, 26], para: [14, 4, -6], fov: 62 } },
    },
    {
      lista: [{ tipo: 'hospital', semente: 2, largura: 44, fundo: 24, andares: 4, recuo: 10 }], sombra: 80,
      fotos: { 'hospital': { de: [4, 2.6, 38], para: [22, 6.5, 6], fov: 62 } },
    },
  ],
  predios: [
    {
      lista: [
        { tipo: 'hotel', semente: 2, largura: 16, fundo: 16, andares: 6 },
        { tipo: 'escritorios', semente: 3, largura: 16, fundo: 18, andares: 8 },
        { tipo: 'apartamentos', semente: 1, largura: 16, fundo: 20, andares: 10 },
      ], sombra: 100,
      fotos: {
        'predios': { de: [24, 6, 50], para: [24, 13, 0], fov: 60 },
        'predios-perto': { de: [40, 1.7, 14], para: [38, 4.5, 0], fov: 68 },
      },
    },
  ],
  rodoviaria: [
    {
      marcos: ['rodoviaria'], centro: [-774, -548], sombra: 120,
      ruas: [{ g: 3, p: [[-730.2, -535.7], [-751.3, -539.1], [-756.3, -538.3], [-778.6, -519.5], [-797.6, -500.8], [-809.5, -490.2]] }, { g: 4, p: [[-837.9, -524.8], [-752.6, -596.9], [-741.7, -606.1]] }, { g: 3.75, p: [[-691.3, -546.5], [-741.7, -606.1], [-775, -645.5]] }, { g: 3.75, p: [[-849.8, -540.6], [-809.5, -490.2], [-786.5, -465.6]] }],
      fotos: {
        'rodoviaria-frente': { mapa: true, de: [-722, 2.2, -512], para: [-775, 4.5, -538], fov: 62 },
        'rodoviaria-perto': { mapa: true, de: [-772, 1.7, -512], para: [-765, 3.2, -532], fov: 68 },
        'rodoviaria-onibus': { mapa: true, de: [-800, 1.8, -575], para: [-775, 3.4, -555], fov: 68 },
        'rodoviaria-alto': { mapa: true, de: [-735, 30, -480], para: [-775, 4, -548], fov: 55 },
      },
    },
  ],
  parque: [
    {
      marcos: ['parque'], centro: [-995, -2915], sombra: 260,
      ruas: [{ g: 3.5, p: [[-1036.9, -2806], [-1052.4, -2845.3], [-1117.7, -2937.7], [-1153.8, -2988.8], [-1195.9, -3049.3]] }],
      fotos: {
        'parque-alto': { mapa: true, de: [-1085, 26, -2890], para: [-985, 0, -2895], fov: 62 },
        'parque-lago': { mapa: true, de: [-1046, 1.8, -2925], para: [-1010, 2.2, -2890], fov: 66 },
        'parque-portico': { mapa: true, de: [-1128, 1.8, -2972], para: [-1103, 5, -2990], fov: 68 },
        'parque-lago-baixo': { mapa: true, de: [-925, 1.8, -2892], para: [-915, 1.5, -2840], fov: 66 },
      },
    },
  ],
  prefeitura: [
    {
      marcos: ['prefeitura'], centro: [5, 160], sombra: 90,
      ruas: [{ g: 3.75, p: [[-40, 32.7], [6.3, 124], [43.8, 201.4], [40, 230]] }, { g: 3.75, p: [[97.9, 73], [6.3, 124], [-53.6, 154.5]] }, { g: 3.75, p: [[-55, 191], [43.8, 201.4], [138, 215]] }],
      fotos: {
        'prefeitura-frente': { mapa: true, de: [36, 2, 148], para: [4, 5.5, 161], fov: 66 },
        'prefeitura-esquina': { mapa: true, de: [16, 2, 118], para: [2, 5, 155], fov: 62 },
      },
    },
  ],
  estadio: [
    {
      marcos: ['estadio'], centro: [-655, -1775], sombra: 180,
      fotos: {
        'estadio-campo': { mapa: true, de: [-625, 3, -1740], para: [-698, 7, -1790], fov: 60 },
        'estadio-arquibancada': { mapa: true, de: [-684, 2, -1748], para: [-702, 5.5, -1785], fov: 66 },
        'estadio-alto': { mapa: true, de: [-585, 42, -1700], para: [-670, 2, -1780], fov: 55 },
      },
    },
  ],
};
