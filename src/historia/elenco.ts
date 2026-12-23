/** Quem vive na história. Todos inventados. */
export interface Personagem {
  nome: string;
  /** Quem é, para a agenda do celular. */
  papel: string;
  /** Cor da bolinha no celular. */
  cor: string;
  /** Semente da aparência e roupa, para quem desenha gente (ramo pessoas). */
  semente: number;
}

export const ELENCO: Readonly<Record<string, Personagem>> = {
  nanda: { nome: 'Nanda', papel: 'sua irmã, estuda enfermagem e dá palpite', cor: '#c9789a', semente: 11 },
  vo: { nome: 'Vó Zefa', papel: 'sua avó, cozinha para um batalhão', cor: '#9a86c4', semente: 12 },
  ivo: { nome: 'Seu Ivo', papel: 'dono do restaurante, chefe e poeta', cor: '#c28a4a', semente: 13 },
  bira: { nome: 'Bira', papel: 'mecânico, amigo e gozador', cor: '#5f93b8', semente: 14 },
  marli: { nome: 'Marli', papel: 'confeiteira, não admite glacê torto', cor: '#d08d7c', semente: 15 },
  valmor: { nome: 'Doutor Valmor', papel: 'cliente do restaurante, ama o carro dele', cor: '#7d8f9c', semente: 16 },
  chamarrao: { nome: 'Chamarrão', papel: 'aplicativo de corrida', cor: '#4fd37a', semente: 17 },
  neide: { nome: 'Dona Neide', papel: 'vizinha, sabe de tudo', cor: '#a3a85c', semente: 18 },
  padeiro: { nome: 'Chico Padeiro', papel: 'dono da padaria no alto do morro', cor: '#b99a6b', semente: 19 },
  frentista: { nome: 'Frentista', papel: 'do posto', cor: '#c7643f', semente: 20 },
  borracheiro: { nome: 'Tio Remendo', papel: 'da borracharia', cor: '#6c7078', semente: 21 },
  lavador: { nome: 'Juca da Espuma', papel: 'do lava-carro', cor: '#58a8a4', semente: 22 },
  vizinho: { nome: 'Morador', papel: 'dono da garagem que você fechou', cor: '#8a8a8a', semente: 23 },
};
