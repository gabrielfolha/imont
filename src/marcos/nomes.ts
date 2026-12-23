/** Todos os nomes daqui são inventados. Os de rua, praça e obra pública são os da cidade; o de comércio de verdade vem com os blocos. */
export const TIPOS = [
  'posto', 'mercado', 'padaria', 'farmacia', 'restaurante', 'lanchonete', 'banco', 'oficina', 'borracharia', 'roupa', 'moveis', 'concessionaria',
  'escola', 'ginasio', 'igreja', 'clinica', 'hospital', 'hotel', 'escritorios', 'apartamentos', 'galeria',
  'salao', 'papelaria', 'celulares', 'otica', 'loterica', 'bar', 'petshop', 'agropecuaria', 'materiais', 'academia',
  'estacionamento', 'outdoor',
  'mercearia', 'escritorio', 'lavacar', 'loja', 'vago', 'obra',
] as const;
export type TipoComercio = (typeof TIPOS)[number];

export const NOMES: Record<TipoComercio, readonly string[]> = {
  posto: ['Posto Última Gota', 'Posto Reserva Acesa', 'Auto Posto Pé na Tábua', 'Posto Só Mais Dez Reais', 'Posto Ré Engatada'],
  mercado: ['Supermercado Carrinho Torto', 'Mercado Esqueci o Leite', 'Supermercado Fila do Lado', 'Mercado Leva Mais Um', 'Super Sacola Furada'],
  padaria: ['Padaria Miolo Mole', 'Panificadora Só Mais Um', 'Padaria Cinco da Manhã', 'Padaria Pão na Chapa', 'Confeitaria Dieta Segunda'],
  farmacia: ['Farmácia Vai Passar', 'Drogaria Melhoras Aí', 'Farmácia Engole Seco', 'Drogaria Santo Alívio', 'Farmácia Dois Comprimidos'],
  restaurante: ['Restaurante Repete Sem Culpa', 'Cantina da Nona Braba', 'Buffet Prato Fundo', 'Churrascaria Fogo Baixo', 'Restaurante Arroz Soltinho'],
  lanchonete: ['Pastelaria Vento Quente', 'Lanches Tudo no Meio', 'Lanchonete Guardanapo Fino', 'Xis Mais um Pouco', 'Lanches Pingou na Camisa'],
  banco: ['Banco Porta Giratória', 'Banco Senha 847', 'Banco Volte Amanhã', 'Cooperativa Cofrinho'],
  oficina: ['Mecânica É Só um Barulhinho', 'Oficina Parafuso Sobrando', 'Auto Mecânica Fica Pronto Sexta', 'Oficina Já Que Abriu'],
  borracharia: ['Borracharia Prego Amigo', 'Borracharia Fura Fila', 'Pneus Roda Murcha', 'Borracharia Sai Rodando'],
  roupa: ['Modas Provador Três', 'Só Dando uma Olhadinha', 'Boutique Ficou Ótimo', 'Confecções Barra Feita', 'Loja Tem no Meu Número'],
  moveis: ['Móveis Falta um Parafuso', 'Lar Doze Prestações', 'Móveis Perna Bamba', 'Casa do Sofá Fundo', 'Colchões Só um Cochilo'],
  concessionaria: ['Seminovos Tia da Missa', 'Veículos Único Dono', 'Garagem Brilho no Capô', 'Automóveis Chute o Pneu'],
  escola: ['Escola Lápis Apontado', 'Colégio Recreio Longo', 'Escola Borracha Emprestada', 'Colégio Prova Surpresa', 'Escola Merenda Repetida'],
  ginasio: ['Ginásio Bola na Trave', 'Arena Canela Roxa', 'Ginásio Segundo Tempo', 'Arena Perna de Pau'],
  igreja: ['Capela do Bom Caminho', 'Comunidade Porta Aberta', 'Capela da Boa Viagem', 'Capela da Colina', 'Comunidade Boa Nova'],
  clinica: ['Clínica Respira Fundo', 'Clínica Diga 33', 'Consultórios Já Já Te Chamam', 'Odonto Abre Mais um Pouco'],
  hospital: ['Hospital Pronto Alívio', 'Hospital Boa Alta', 'Hospital Visita até as Oito', 'Hospital Canja Quente'],
  hotel: ['Hotel Só Mais Cinco Minutos', 'Hotel Travesseiro Alto', 'Hotel Sono Solto', 'Pousada Não Perturbe'],
  escritorios: ['Edifício Cafezinho', 'Centro Empresarial Segunda-Feira', 'Edifício Reunião Rápida', 'Edifício Ponto Batido', 'Centro Comercial Já Volto'],
  apartamentos: ['Residencial Vizinho de Cima', 'Edifício Elevador Social', 'Residencial Vista pro Muro', 'Edifício Interfone Mudo', 'Residencial Síndico Bravo', 'Edifício Sol da Tarde', 'Residencial Churrasqueira Reservada'],
  galeria: ['Galeria Atalho', 'Edifício Sobreloja', 'Galeria Passa por Dentro', 'Edifício Marquise', 'Galeria Volto em Cinco Minutos', 'Edifício Caixa de Correio', 'Edifício Dona da Esquina'],
  salao: ['Barbearia Só as Pontinhas', 'Salão Cortou Demais', 'Barbearia Risco Torto', 'Salão Escova no Vento', 'Barbearia Nuca Fria'],
  papelaria: ['Papelaria Caneta Emprestada', 'Papelaria É pra Amanhã', 'Livraria Só o Resumo', 'Papelaria Cola Seca'],
  celulares: ['Celulares Tela Trincada', 'Eletrônicos Um por Cento', 'Celulares Sem Sinal', 'Assistência Caiu na Água'],
  otica: ['Ótica Letra Miúda', 'Ótica Braço Curto', 'Relojoaria Cinco Atrasado', 'Ótica Cadê Meus Óculos'],
  loterica: ['Lotérica Quase Acertei', 'Lotérica Bolão da Firma', 'Lotérica Agora Vai', 'Lotérica Por um Número'],
  bar: ['Bar Só uma Saideira', 'Boteco Mesa Bamba', 'Bar Fiado Só Amanhã', 'Boteco Conta Dividida', 'Bar Truco Roubado'],
  petshop: ['Pet Shop Rabo Abanando', 'Banho e Tosa Fugiu Molhado', 'Pet Shop Latido Alto', 'Pet Shop Gato Desconfiado'],
  agropecuaria: ['Agropecuária Galo Atrasado', 'Agropecuária Porteira Aberta', 'Agropecuária Vaca Fujona', 'Selaria Cavalo Teimoso'],
  materiais: ['Materiais Faltou Cimento', 'Tintas Só uma Demão', 'Ferragens Prego Torto', 'Materiais Obra Sem Fim', 'Construção Puxadinho'],
  academia: ['Academia Começo na Segunda', 'Academia Só Mais Uma Série', 'Academia Braço Dolorido', 'Academia Esteira Vazia'],
  estacionamento: ['Cabe Mais Um Park', 'Cinco Minutinhos Park', 'Deixa a Chave Park', 'Vaga do Primo Park', 'Vira Tudo Park'],
  mercearia: ['Mercearia Caderninho', 'Mercearia Troco em Bala', 'Mercadinho Já Acabou', 'Mercearia Só Mais um Item'],
  escritorio: ['Contabilidade Fecha o Mês', 'Imobiliária Vista Parcial', 'Escritório Carimbo Seco', 'Despachante Falta um Papel'],
  lavacar: ['Lavacar Espuma Fina', 'Lavacar Choveu Ontem', 'Lavacar Brilho de Domingo', 'Lavacar Pingo de Cera'],
  loja: ['Loja Tem de Tudo', 'Variedades Achei', 'Loja um Pouco de Cada', 'Casa do Troço'],
  vago: ['PASSO O PONTO', 'SALA PARA ALUGAR', 'ALUGO ESTA SALA', 'PONTO COMERCIAL'],
  obra: ['Obra Fica Pronta em Março', 'Obra Falta a Laje', 'Obra Só o Reboco', 'Obra Mais Dois Pedreiros'],
  // propaganda pintada no muro: nomes das lojas daqui de cima
  outdoor: ['Móveis Falta um Parafuso', 'Farmácia Vai Passar', 'Supermercado Carrinho Torto', 'Celulares Tela Trincada', 'Materiais Obra Sem Fim', 'Academia Começo na Segunda', 'Ótica Letra Miúda', 'Banho e Tosa Fugiu Molhado'],
};

/**
 * O letreiro do lugar de verdade de que só se sabe o ramo. Nome inventado não vai em lugar de verdade. Vazio, a fachada fica sem
 * letreiro nenhum: "Loja", "Escritório" e "Residencial" sozinhos não se veem escritos em rua nenhuma.
 */
export const RAMOS: Record<TipoComercio, string> = {
  posto: 'Auto Posto', mercado: 'Supermercado', padaria: 'Padaria', farmacia: 'Farmácia', restaurante: 'Restaurante', lanchonete: 'Lanchonete', banco: 'Banco', oficina: 'Oficina Mecânica',
  borracharia: 'Borracharia', roupa: 'Roupas e Calçados', moveis: 'Móveis', concessionaria: 'Veículos', escola: 'Escola', ginasio: 'Ginásio', igreja: 'Igreja', clinica: 'Clínica', hospital: 'Hospital',
  hotel: 'Hotel', escritorios: '', apartamentos: '', galeria: '', salao: 'Cabeleireiro', papelaria: 'Papelaria', celulares: 'Celulares', otica: 'Ótica', loterica: 'Lotérica',
  bar: 'Bar', petshop: 'Pet Shop', agropecuaria: 'Agropecuária', materiais: 'Materiais de Construção', academia: 'Academia', estacionamento: 'Estacionamento', outdoor: '', mercearia: 'Mercearia',
  escritorio: '', lavacar: 'Lavacar', loja: '', vago: 'ALUGA-SE', obra: '',
};

/** Letreiros miúdos, que se repetem. */
export const AVISOS = [
  'ABERTO', 'ENTRADA', 'SAÍDA', 'CONVENIÊNCIA', 'TROCA DE ÓLEO', 'CALIBRADOR', 'AR E ÁGUA', 'LAVAGEM', 'GASOLINA', 'ADITIVADA', 'ETANOL', 'DIESEL', '6,19', '6,39', '4,29', '6,05', '5,98', '4,35',
  'PÃO QUENTE TODA HORA', 'BOLOS E SALGADOS', 'CAFÉ COLONIAL', 'MEDICAMENTOS E PERFUMARIA', 'ENTREGA GRÁTIS', '24 HORAS', 'BUFFET POR QUILO', 'MARMITEX', 'PASTEL E CALDO DE CANA', 'PROMOÇÃO', 'LIQUIDA TUDO',
  'CAIXA ELETRÔNICO', 'FREIOS', 'SUSPENSÃO', 'INJEÇÃO', 'ALINHAMENTO E BALANCEAMENTO', 'PNEUS', 'CLIENTES', 'EMERGÊNCIA', 'RECEPÇÃO', 'GARAGEM', 'ALUGA-SE', 'CARGA E DESCARGA', 'HORTIFRUTI', 'AÇOUGUE',
  'EMBARQUE', 'DESEMBARQUE', 'TÁXI', '1', '2', '3', '4', '5', '6', '7', '8',
  'EM 10X SEM JUROS', 'COMPRO, VENDO E TROCO', 'SEMINOVOS', 'CELULARES', 'CABELEIREIRO', 'ÓTICA', 'PAPELARIA', 'SORVETES', 'HOTEL', 'BUZINE',
  'CORTE E BARBA', 'XEROX E IMPRESSÃO', 'CONSERTO NA HORA', 'LENTES NA HORA', 'JOGOS E BOLÕES', 'PAGUE SUAS CONTAS AQUI', 'CERVEJA GELADA', 'SINUCA', 'BANHO E TOSA', 'RAÇÃO A GRANEL', 'CIMENTO, CAL E AREIA', 'TINTAS', 'MATRÍCULA GRÁTIS',
  'ESTACIONAMENTO', '1ª HORA 8,00', 'DÊ RÉ ATÉ ENCOSTAR', 'DEIXE A CHAVE', 'SÓ MAIS UM POUQUINHO', 'VOCÊ PASSOU DA ENTRADA', 'VIRE NA PRÓXIMA', 'LOGO ALI NA FRENTE',
  'EM OBRAS',
  // obras públicas
  'PREFEITURA MUNICIPAL DE PATO BRANCO', 'Parque do Alvorecer', 'TERMINAL RODOVIÁRIO', 'ESTÁDIO OS PIONEIROS',
] as const;
export type Aviso = (typeof AVISOS)[number];

/** Desenhos brancos que acompanham o nome. */
export const ICONES = ['pao', 'xicara', 'carrinho', 'cruz', 'cabide', 'sofa', 'chave', 'pneu', 'garfo', 'lanche', 'bomba', 'cifrao', 'carro', 'cama', 'coracao', 'dente', 'lapis', 'bola', 'livro', 'peixe', 'cadeirante', 'seta',
  'tesoura', 'celular', 'halter', 'copo', 'trevo', 'martelo', 'pata', 'oculos', 'espiga'] as const;
export type Icone = (typeof ICONES)[number];
