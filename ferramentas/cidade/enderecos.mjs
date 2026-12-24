// O que o Cadastro Nacional de Endereços do Censo 2022 (IBGE, público) diz sobre cada prédio da cidade: quantos andares, que
// tipo de comércio e o que estava em obra. Usado por preparar.mjs quando a variável IMONT_CADASTRO aponta o .csv do município,
// que fica FORA do repositório. Sem o arquivo a cidade sai só com os contornos, como antes.
//
// O que chega ao jogo é o contorno, os andares, o tipo do comércio, a obra e o letreiro. O nome de um estabelecimento passa antes
// por letreiros.mjs, que barra nome de gente e o que não se expõe. Endereço em que também há moradia nunca leva nome, e o de
// moradia só serve para NÃO pôr loja onde é casa: a posição dele não vira prédio nem sai em arquivo nenhum.
import { readFileSync } from 'node:fs';
import { corrigir, letreiro, marcante, semAcento } from './letreiros.mjs';
import { projetar } from './lugar.mjs';
import { area, cortar, dentro, finura, limpar } from './recorte.mjs';

// ───────────────────────────── ler ─────────────────────────────

const TITULOS = new Set(['RUA', 'AVENIDA', 'TRAVESSA', 'RODOVIA', 'ALAMEDA', 'ESTRADA', 'LINHA', 'BECO', 'VIA', 'PRACA', 'ACESSO', 'SERVIDAO', 'MARGINAL', 'CONTORNO', 'R', 'AV']);
const MIUDAS = new Set(['DE', 'DA', 'DO', 'DAS', 'DOS', 'E', 'A', 'O']);
/** O nome de uma rua sem acento, sem o tipo e sem as palavras miúdas, para casar o do cadastro com o do mapa. */
export function chaveDaRua(nome) {
  const w = (semAcento(nome).match(/[A-Z0-9]+/g) ?? []).filter((p) => !MIUDAS.has(p));
  return (TITULOS.has(w[0]) ? w.slice(1) : w).join(' ');
}

/** Do nome para o tipo, na ordem: vale a primeira regra que serve. Só palavras de ramo, nenhum nome próprio. */
const RAMOS = [
  ['nada', /\b(CEMITERIO|ANTENA|TORRE D[AE]|RADIO BASE|ILUMINACAO PUBLICA|ATERRO|PRACA D[AEO]|CANIL|RESERVATORIO|SUBESTACAO|CAIXA D ?AGUA|CHACARA|TERRENO|LOTE)\b/],
  ['farmacia', /\b(FARMACIAS?|DROGARIAS?)\b/],
  ['petshop', /\b(PET|PETSHOP|VETERINARI[AO]|BANHO E TOSA|AQUARIO\w*)\b/],
  // o que duas palavras de ramo juntas confundem
  ['igreja', /^(IGREJA|CAPELA|PAROQUIA|SANTUARIO)\b/],
  ['ginasio', /\b(GINASIO|POLIESPORTIVO|CENTRO ESPORTIVO|QUADRA (DE ESPORTES?|ESPORTIVA|POLIESPORTIVA))\b/],
  ['escola', /\b(EDUCACAO|ENSINO|VESTIBULAR)\b/],
  ['estacionamento', /^ESTACIONAMENTO\b/],
  ['oficina', /\b(AUTO ?CAMBIO|CAMBIO AUTOMATICO|AUTO ?PECAS|PECAS E ACESSORIOS|RADIADORES|AUTO ELETRICA|CARBURADOR|POSTO DE MOLAS|CHAPEA\w+)\b/],
  ['moveis', /\b(MERCADO MOVEIS|LOJA DE MOVEIS)\b/],
  ['escritorio', /\b(IMOVEIS|IMOBILIARI[AO]|AUTO ?ESCOLA)\b/],
  ['lavacar', /^(?!.*AUTO POSTO).*\b(LAVAGEM|LAVA ?CAR)\b/],
  ['posto', /\b(AUTO POSTO|COMBUSTIVE\w+|GASOLINA)\b|^POSTO (?!DE SAUDE|POLICIAL|DE ATEND|D[EO] IBGE)/],
  ['borracharia', /\b(BORRACHARIA|BORRACHEIRO|PNEUS?|RECAPAGE\w+|VULCANIZ\w+)\b/],
  ['lavacar', /\b(LAVA ?CAR|LAVACAO|LAVA ?JATO|LAVAGEM|LAVA RAPIDO|LAVADOR|ESTETICA AUTO\w*)\b/],
  ['padaria', /\b(PADARIA|PANIFICA\w+|CONFEITARIA|DOCERIA|DOCES|BOLOS?|PAES|CUCAS?)\b/],
  ['mercado', /\b(SUPERMERCADO|HIPERMERCADO|ATACAD\w+)\b/],
  ['mercearia', /\b(MERCADO|MERCADINHO|MINIMERCADO|MERCEARIA|ARMAZEM|CONVENIENCIA|ACOUGUE|CASA DE CARNES?|CARNES|FRUTEIRA|HORTI\w*|VERDURAS?|QUITANDA|PEIXARIA|FRIOS|QUEIJOS?|PRODUTOS COLONIAIS|EMPORIO|FRUTAS|EMBUTIDOS|ALIMENTOS)\b/],
  ['restaurante', /\b(RESTAURANTE|CHURRASCARIA|PIZZARIA|PIZZA|CANTINA|BUFFET|BUFE|GALETERIA|SUSHI|COSTELARIA|MARMITA\w*|MARMITEX|REFEICOES|TEMAKERIA|ESPETINHO\w*|ASSADOS|COZINHA)\b/],
  ['bar', /\b(BAR|BOTECO|BUTECO|CHOPERIA|PUB|CERVEJARIA|BEBIDAS|TABACARIA|BOCHA|SINUCA|LOUNGE|ADEGA|CHOPP|BEER)\b/],
  ['lanchonete', /\b(LANCHONETE|LANCHES?|LANCHERIA|PASTELARIA|PASTEIS|PASTEL|SORVETE\w*|HAMBURGU?ER\w*|BURGER|CAFE|CAFETERIA|ACAI|SALGADOS|CREPE\w*|CHURROS|GELAT\w+|HOT DOG|CACHORRO QUENTE|XIS|FOOD\w*|TAPIOCARIA|DELIVERY)\b/],
  ['salao', /\b(SALAO DE BELEZA|SALAO|CABELE\w+|BARBEARIA|BARBEIRO|BARBER|BARBERSHOP|HAIR|BELEZA|ESTETICA|MANICURE|SOBRANCELHAS?|DEPILACAO|UNHAS|NAILS?|MAQUIAGEM|COIFFEUR|TATTOO|TATUAGE\w+|SPA|CILIOS|ESMALTERIA|LASER)\b/],
  ['academia', /\b(ACADEMIA|PILATES|CROSSFIT|FITNESS|JIU|MUAY|KARATE|TAEKWONDO|DANCA|BALLET|BALE|YOGA|GYM|FUNCIONAL|NATACAO|PERSONAL|BEACH)\b/],
  ['clinica', /\b(CLINICA|ODONTO\w*|DENTISTA|DENTARI[AO]|DENTAL|CONSULTORIO|MEDIC[AO]S?|FISIOTERAPIA|PSICO\w+|LABORATORIO|PROTESE|NUTRI\w+|FONOAUDIO\w+|ACUPUNTURA|MASSO\w+|MASSAGE\w+|SAUDE|TERAPI\w+|RADIOLOG\w+|QUIROPRA\w+|PODOLOG\w+)\b/],
  ['otica', /\b(OP?TICAS?|RELOJOARIA|RELOJOEIRO|JOALHERIA|JOIAS|OCULOS)\b/],
  ['loterica', /\b(LOTERICA|LOTERIAS?)\b/],
  ['banco', /\b(BANCO|SICOOB|SICREDI|CRESOL|BRADESCO|ITAU|SANTANDER|CAIXA ECONOMICA|COOPERATIVA DE CREDITO|CREDITO|FINANCEIRA|EMPRESTIMOS?|CAMBIO)\b/],
  ['celulares', /\b(CELULAR\w*|INFORMATICA|COMPUTADORES|ELETRONICA|ELETRONICOS|ASSISTENCIA TECNICA|TELEFONIA|SMARTPHONE|GAMES?|TELECOM\w*|INTERNET|PROVEDOR|REFRIGERACAO|ELETRODOMESTICOS|CONSERTO DE|CELL|PHONE|TECH|CHAVEIRO)\b/],
  ['papelaria', /\b(PAPELARIA|LIVRARIA|XEROX|COPIADORA|GRAFICA|IMPRESS\w+|BRINQUEDOS|PRESENTES|UTILIDADES|VARIEDADES|BAZAR|FLORICULTURA|FLORES|FESTAS?|ARTESANATO|EMBALAGENS|AVIAMENTOS|ARMARINHOS?|COMUNICACAO VISUAL|SERIGRAFIA|CARIMBOS|FOTO\w*|DECORACOES|COSMETICOS?|PERFUM\w+|MAGAZINE|BIJU\w+|BIJOU\w+|ARTES?|LIMPEZA)\b/],
  ['materiais', /\b(MATERIA(L|IS)|TINTAS?|FERRAGE\w+|FERRAMENTAS|ELETRICA|ELETRIC[AO]S|HIDRAULICA|PISOS|REVESTIMENTOS?|CERAMICAS?|MADEI?R\w+|VIDRACARIA|VIDROS?|MARMORARIA|MARMORES?|GRANITOS?|ESQUADRIAS?|ACABAMENTOS|PARAFUSOS|GESSO|TELHAS|CONCRETO|CIMENTO|ARTEFATOS|SOLAR|TOLDOS|ILUMINACAO|IMPERMEAB\w+|BOMBAS|EXTINTORES)\b/],
  ['agropecuaria', /\b(AGRO\w*|SELARIA|VETERINARIOS|RACOES|RACAO|SEMENTES?|CEREAIS|GRAOS|TRATORES|IMPLEMENTOS|IRRIGACAO|FERTILIZANTES|JARDINAGEM|PLANTAS|VIVEIRO)\b/],
  ['roupa', /\b(ROUPAS?|MODAS?|CONFECCAO|CONFECCOES|BOUTIQUE|CALCADOS?|SAPAT\w+|VESTUARIO|VESTIDOS?|VESTIR|BRECHO|MALHAS|MALHARIA|TECIDOS|LINGERIE|JEANS|ENXOVA\w+|NOIVAS|ALFAIAT\w+|COSTURA\w*|UNIFORMES|BABY|KIDS|INFANTIL|FASHION|STORE|TRAJES|ESPORTES|SPORTS?|BOLSAS|COUROS?|SEMI ?JOIAS|LAVANDERIA|ACESSORIOS)\b/],
  ['moveis', /\b(MOVEIS|MOVELARIA|ESTOFAD\w+|ESTOFARIA|COLCHOES|COLCHAO|SOFAS|PLANEJADOS|DECORACAO|CORTINAS|PERSIANAS|TAPETES|TAPECARIA|INTERIORES|ELETROMOVEIS|ELETRO)\b/],
  ['concessionaria', /\b(VEICULOS|SEMINOVOS|AUTOMOVEIS|CONCESSIONARIA|REVENDA|MULTIMARCAS|MOTOCICLETAS|CAMINHOES)\b/],
  ['oficina', /\b(MECANICA|MECANICO|OFICINA|AUTO|CHAPEACAO|FUNILARIA|LATARIA|PINTURA|AUTOCENTER|RETIFICA|MOTOS?|PECAS|AUTOPECAS|ESCAPAMENTOS?|RADIADORES|BATERIAS?|INJECAO|FREIOS|MOLAS|SUSPENSAO|GEOMETRIA|ALINHAMENTO|TORNEARIA|TORNO|BICICLETA\w*|BIKE|CAR|MARTELINHO|DIESEL|HIDRAULICOS|GUINCHO|VISTORIA\w*|DESMANCHE|AUTOMOTIV\w+|INSULFILM|MOTORES)\b/],
  ['hotel', /\b(HOTEL|POUSADA|HOSTEL|MOTEL|PENSAO|HOSPEDARIA|PENSIONATO)\b/],
  ['estacionamento', /\b(ESTACIONAMENTO|PARKING)\b/],
  ['ginasio', /\b(GINASIO|QUADRA|ARENA|SOCIETY|ESPORTIVO|CAMPO|CLUBE|CTG|SALAO COMUNITARIO|CENTRO COMUNITARIO|CANCHA|PISCINA)\b/],
  ['igreja', /\b(IGREJA|CAPELA|TEMPLO|CONGREGACAO|CENTRO ESPIRITA)\b/],
  ['escola', /\b(ESCOLA|COLEGIO|CRECHE|FACULDADE|UNIVERSIDADE|AUTO ?ESCOLA|CURSOS?|IDIOMAS|INGLES|ENSINO|EDUCACA\w+|MUSICA)\b/],
  ['escritorio', /\b(ESCRITORIO|ADVO[CG]ACIA|ADVOGAD\w+|CONTABIL\w*|CONTADOR\w*|IMOVEIS|IMOBILIARI[AO]|ENGENHARIA|ARQUITET\w+|SEGUROS?|CONSORCIOS?|CORRETORA|DESPACHANTE|TOPOGRAFIA|CONSULTORIA|ASSESSORIA|CONSTRUTORA|INCORPORADORA|EMPREENDIMENTOS|SINDICATO|ASSOCIACAO|CARTORIO|TABELIONATO|AGENCIA|TURISMO|VIAGENS|PUBLICIDADE|MARKETING|DESIGN|PROJETOS|ADMINISTRA\w+|SECRETARIA|PREFEITURA|CONSELHO|CAMARA|FORUM|JUSTICA|DELEGACIA|POLICIA|CORREIOS|RADIO|JORNAL|SISTEMAS|SOFTWARE|TECNOLOGIA|REPRESENTAC\w+|SEGURANCA|MONITORAMENTO|ALARMES|COOPERATIVA|INSTITUTO|FUNDACAO|PARTIDO|DEPARTAMENTO|SERVICOS?|SOLUCOES|RECURSOS HUMANOS|FUNERARIA|COWORKING|SALAS? COMERCIA(L|IS))\b/],
  ['galpao', /\b(INDUSTRIA\w*|FABRICA\w*|METALURGICA|DEPOSITO|BARRACAO|PAVILHAO|GALPAO|TRANSPORT\w+|LOGISTICA|CARGAS|DISTRIBUI\w+|SERRALHERIA|MARCENARIA|USINAGEM|FERRO VELHO|RECICLA\w+|SUCATAS?|ENTULHOS|GARAGE(M|NS)|ALUMINIO|INOX|PLASTICOS|LATICINIOS?|FRIGORIFICO|ESTUFA|AVIARIO|GAS|MINERADORA|SOLDAS?|CALHAS|FUNDICAO|CARROCERIAS|ESTRUTURAS|EQUIPAMENTOS|MAQUINAS|LOCACAO|LOCADORA|ATELIER?|TERRAPLENAGEM)\b/],
];
/** O tipo do estabelecimento; 'loja' quando o nome não diz o ramo, e 'nada' quando não há fachada ali. */
export function tipoDoNome(especie, nome) {
  const n = semAcento(nome);
  if (especie === 8) return 'igreja';
  if (especie === 4) return /\b(AUTO ?ESCOLA|IDIOMAS|INGLES|MUSICA|CURSOS?|CURSINHO|DANCA|INFORMATICA|TREINAMENTOS?)\b/.test(n) ? 'escritorio' : 'escola';
  if (especie === 5) return /\bHOSPITAL\b/.test(n) ? 'hospital' : /\b(FARMACIAS?|DROGARIAS?)\b/.test(n) ? 'farmacia' : /\bVETERIN/.test(n) ? 'petshop' : 'clinica';
  const t = RAMOS.find(([, r]) => r.test(n))?.[0] ?? 'loja';
  // escola mesmo o cadastro marca como estabelecimento de ensino; o resto é sala de curso. Motel e pensão não têm cara de hotel
  return t === 'escola' && !/\b(MUNICIPAL|COLEGIO|CMEI|CRECHE)\b/.test(n) ? 'escritorio' : t === 'hotel' && !/\b(HOTEL|HOSTEL|POUSADA)\b/.test(n) ? 'comum' : t;
}

class Grade {
  constructor(lado) { this.lado = lado; this.casas = new Map(); }
  por(o, x0, z0, x1, z1) {
    for (let j = Math.floor(z0 / this.lado); j <= Math.floor(z1 / this.lado); j++) for (let i = Math.floor(x0 / this.lado); i <= Math.floor(x1 / this.lado); i++) {
      const k = i * 100003 + j;
      const l = this.casas.get(k);
      if (l) l.push(o); else this.casas.set(k, [o]);
    }
  }
  em(x, z) { return this.casas.get(Math.floor(x / this.lado) * 100003 + Math.floor(z / this.lado)) ?? []; }
}

const primeiroNumero = (s) => Number(/\d+/.exec(s ?? '')?.[0] ?? NaN);

/** Prédio de apartamentos com loja embaixo também é endereço de moradia: só com isto ligado a loja dele leva nome. */
const NOME_EMBAIXO_DE_APARTAMENTO = false;

/**
 * O que é e o que tem escrito um estabelecimento: `tipo` ('comum' é prédio sem letreiro, 'vago' sala fechada, 'nada' nem fachada),
 * `nome` (o texto da fachada, ou '' para a palavra de sempre do tipo) e `real` quando esse texto é o nome do lugar.
 */
export function comercioDe(especie, cru, doMapa = null) {
  const nome = corrigir(cru);
  const tipo = doMapa ?? tipoDoNome(especie, nome);
  if (tipo === 'nada' || tipo === 'comum') return { tipo, nome: '', real: 0 };
  const { situacao, texto } = letreiro(nome, tipo, especie === 8);
  if (situacao === 'vago' || situacao === 'comum' || situacao === 'nada') return { tipo: situacao, nome: '', real: 0 };
  return { tipo, nome: texto, real: situacao === 'nome' ? 1 : 0, palavras: nome.split(' ').filter(marcante) };
}

/** Até onde (m) um ponto do mapa e um do cadastro com uma palavra marcante em comum são o mesmo lugar: a escola tem o ponto no meio do terreno. */
const MESMO = { escola: 130, hospital: 130, igreja: 80, ginasio: 130, mercado: 90, posto: 80 };
/** Do mesmo ramo e a esta distância (m), também. */
const COLADO = 22;

/**
 * Os lugares com nome do OpenStreetMap entram na mesma lista. O mapa é mais novo que o Censo: onde os dois falam do mesmo lugar, vale
 * o nome e o ramo do mapa; o que só o mapa tem abriu depois de 2022. `pontos`: { x, z, tipo, nome, rua, numero, contorno? }, com o
 * índice do contorno quando é o próprio prédio que tem nome no mapa.
 */
function comMapa(registros, pontos) {
  const comercios = new Grade(130);
  const doNumero = new Map();
  for (const r of registros) {
    if (r.especie < 4 || r.especie === 7) continue;
    comercios.por(r, r.x - 130, r.z - 130, r.x + 130, r.z + 130);
    const k = `${r.rua}|${r.numero}`;
    if (r.numero > 0) (doNumero.get(k) ?? doNumero.set(k, []).get(k)).push(r);
  }
  const conta = { trocados: 0, novos: 0 };
  pontos.forEach((p, i) => {
    const c = comercioDe(p.tipo === 'igreja' ? 8 : 6, p.nome, p.tipo);
    if (c.tipo === 'nada') return;
    const rua = chaveDaRua(p.rua ?? '');
    const nota = (r) => {
      const d = Math.hypot(r.x - p.x, r.z - p.z);
      if (r.palavras?.some((w) => c.palavras?.includes(w)) && d < (MESMO[p.tipo] ?? 60)) return d;
      return r.tipo === c.tipo && d < COLADO ? 60 + d : Infinity;
    };
    const onde = { mapa: [p.x, p.z], ...(p.contorno !== undefined && { noContorno: p.contorno }) };
    const noNumero = doNumero.get(`${rua}|${p.numero}`);
    const perto = [...new Set(comercios.em(p.x, p.z))].sort((a, b) => nota(a) - nota(b))[0];
    const mesmo = perto && nota(perto) < Infinity ? perto : noNumero?.length === 1 ? noNumero[0] : null;
    if (mesmo) {
      conta.trocados++;
      // só quando nem o nome que o mapa dá diz o ramo
      const vago = (c.tipo === 'loja' || (c.tipo === 'escritorio' && tipoDoNome(6, corrigir(p.nome)) === 'loja')) && mesmo.tipo !== 'loja' && mesmo.tipo !== 'vago';
      return void Object.assign(mesmo, c, vago && { tipo: mesmo.tipo }, onde);
    }
    conta.novos++;
    registros.push({ x: p.x, z: p.z, especie: 6, medido: true, rua, numero: p.numero, face: `mapa ${i}`, apto: false, porta: NaN, andar: NaN, bloco: '', sala: false, ...c, ...onde });
  });
  return conta;
}

/** Os registros do cadastro, só com o que as contas daqui usam. */
export function lerCadastro(arquivo, pontos = []) {
  const [nomes, ...linhas] = readFileSync(arquivo, 'utf8').split(/\r?\n/).filter(Boolean).map((l) => l.split(';'));
  const c = Object.fromEntries(nomes.map((n, i) => [n, i]));
  const registros = linhas.map((l) => {
    const [x, z] = projetar(Number(l[c.LATITUDE]), Number(l[c.LONGITUDE]));
    const partes = {};
    for (let i = 1; i <= 5; i++) {
      const nome = l[c[`NOM_COMP_ELEM${i}`]];
      if (nome) partes[semAcento(nome.trim())] = semAcento((l[c[`VAL_COMP_ELEM${i}`]] ?? '').trim());
    }
    const especie = Number(l[c.COD_ESPECIE]);
    return {
      x, z, especie,
      // 1 e 2: medido no lugar; de 3 em diante a posição é estimada, da face da quadra ou pior
      medido: Number(l[c.NV_GEO_COORD]) <= 2,
      rua: chaveDaRua(`${l[c.NOM_TITULO_SEGLOGR]} ${l[c.NOM_SEGLOGR]}`), numero: Number(l[c.NUM_ENDERECO]) || 0,
      face: `${l[c.COD_SETOR]} ${l[c.NUM_QUADRA]} ${l[c.NUM_FACE]}`,
      apto: l[c.COD_TIPO_ESPECI] === '103' || 'APARTAMENTO' in partes, porta: primeiroNumero(partes.APARTAMENTO ?? partes.SALA), andar: primeiroNumero(partes.ANDAR),
      bloco: [partes.BLOCO, partes.TORRE, partes.PREDIO].filter(Boolean).join(' '),
      sala: 'SALA' in partes || 'SOBRELOJA' in partes,
      ...(especie >= 4 && especie !== 7 ? comercioDe(especie, l[c.DSC_ESTABELECIMENTO] ?? '') : especie === 2 && /\b(HOTEL|POUSADA)\b/.test(l[c.DSC_ESTABELECIMENTO] ?? '') ? comercioDe(6, l[c.DSC_ESTABELECIMENTO]) : { tipo: '', nome: '', real: 0 }),
    };
  });
  const conta = comMapa(registros, pontos);
  semNomeOndeSeMora(registros);
  return Object.assign(registros, { conta });
}

/** Endereço com moradia, pelo número ou, sem número, a três metros de uma: o comércio dali fica só com o tipo. */
function semNomeOndeSeMora(registros) {
  const casas = new Map();
  const perto = new Grade(6);
  for (const r of registros) {
    if (r.especie !== 1 && r.especie !== 2) continue;
    if (r.especie === 2 && r.tipo) continue;
    const k = `${r.rua}|${r.numero}`;
    const m = casas.get(k) ?? casas.set(k, { casas: 0, aptos: 0 }).get(k);
    m[r.apto ? 'aptos' : 'casas']++;
    perto.por(r, r.x - 3, r.z - 3, r.x + 3, r.z + 3);
  }
  for (const r of registros) {
    if (!r.real) continue;
    const m = r.numero > 0 ? casas.get(`${r.rua}|${r.numero}`) : perto.em(r.x, r.z).some((q) => Math.hypot(q.x - r.x, q.z - r.z) < 3) ? { casas: 1, aptos: 0 } : null;
    if (!m) continue;
    r.predioDeMorar = !m.casas && m.aptos >= 4;
    if (!(NOME_EMBAIXO_DE_APARTAMENTO && r.predioDeMorar)) Object.assign(r, { nome: '', real: 0 });
    else delete r.predioDeMorar;
  }
}

// ───────────────────────────── andares ─────────────────────────────

const mediana = (l) => { const s = [...l].sort((a, b) => a - b); return s[s.length >> 1]; };

/**
 * Quantos andares tem o prédio destes apartamentos, contando o térreo. Quem diz é o número da porta (o 1203 fica no 12º) ou o
 * complemento ANDAR; sem nenhum dos dois, quatro portas por andar.
 */
export function andaresDe(aptos, comLoja = false) {
  const vezes = new Map();
  for (const a of aptos) {
    const f = a.porta >= 100 && a.porta < 4000 ? Math.floor(a.porta / 100) : a.andar > 0 && a.andar < 40 ? a.andar : 0;
    if (f) vezes.set(f, (vezes.get(f) ?? 0) + 1);
  }
  const andares = [...vezes.keys()].sort((a, b) => b - a);
  // um número solto bem acima dos outros é erro de quem anotou ou numeração de outro jeito
  while (andares.length > 1 && andares[0] - andares[1] > 3 && vezes.get(andares[0]) < 3) andares.shift();
  if (!andares.length || (andares.length === 1 && vezes.get(andares[0]) < Math.min(2, aptos.length))) {
    const n = aptos.length;
    return n <= 8 ? 2 : Math.min(4, Math.ceil(n / 4));
  }
  const [alto, baixo] = [andares[0], andares.at(-1)];
  // no prédio com elevador o 1º andar fica em cima do térreo; no de escada o 101 costuma ser o próprio térreo
  return alto + (baixo === 1 && (alto >= 5 || comLoja) ? 1 : 0);
}

// ───────────────────────────── casar com o mapa ─────────────────────────────

function ate(x, z, p) {
  if (dentro(x, z, p)) return 0;
  let m = Infinity;
  for (let i = 0; i < p.length; i++) {
    const [a, b] = [p[i], p[(i + 1) % p.length]];
    const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
    const f = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
    m = Math.min(m, Math.hypot(x - a[0] - dx * f, z - a[1] - dz * f));
  }
  return m;
}


/** Até onde (m), a contar do passeio, um endereço procura o prédio dele. */
const FUNDURAS = [1, 4, 8, 13, 19];
/** Mais longe que isto (m) de qualquer contorno, o endereço está sem prédio no mapa. */
const LONGE = 7;

/**
 * Põe cada endereço no seu contorno. O cadastro marca o ponto na porta ou na calçada, com uns metros de erro, e não dentro do
 * prédio: por isso conta a rua do endereço, o lado dela (o da maioria da face da quadra, que é um lado só) e a posição ao longo
 * da rua, acertada pela ordem dos números; dali se entra no lote até achar parede.
 *
 * `ruas`: { nome, g, cE, cD, p: [[x, z]], s: [m] } por trecho. `predios`: { pts, via, lado, s, ref?, dono? } com a rua da frente, o
 * índice do contorno no mapa e o que ele diz ser. Cada registro ganha `via` (trecho), `lado`, `s` (metros no trecho) e `predio` (o
 * índice, ou -1); `eDono` é o nome que o mapa dá àquele prédio.
 */
export function casar(registros, ruas, predios) {
  const segmentos = new Grade(60);
  const porNome = new Map();
  ruas.forEach((r, t) => {
    r.chave = chaveDaRua(r.nome);
    for (let i = 1; i < r.p.length; i++) {
      const [a, b] = [r.p[i - 1], r.p[i]];
      const g = { t, a, b, s: r.s[i - 1] };
      segmentos.por(g, Math.min(a[0], b[0]) - 60, Math.min(a[1], b[1]) - 60, Math.max(a[0], b[0]) + 60, Math.max(a[1], b[1]) + 60);
    }
    if (r.chave) (porNome.get(r.chave) ?? porNome.set(r.chave, new Set()).get(r.chave)).add(t);
  });
  /** O ponto mais perto numa rua, só entre os trechos que `serve` aceita. */
  const naRua = (x, z, serve) => {
    let m = null;
    for (const { t, a, b, s } of segmentos.em(x, z)) {
      if (!serve(t)) continue;
      const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
      const l = Math.hypot(dx, dz) || 1;
      const f = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / (l * l)));
      const [px, pz] = [a[0] + dx * f, a[1] + dz * f];
      const d = Math.hypot(x - px, z - pz);
      if (!m || d < m.d) m = { t, d, s: s + l * f, lado: (x - px) * dz - (z - pz) * dx >= 0 ? 1 : -1 };
    }
    return m;
  };

  const faces = new Map();
  for (const r of registros) {
    r.predio = -1;
    r.via = null;
    (faces.get(`${r.rua}|${r.face}`) ?? faces.set(`${r.rua}|${r.face}`, []).get(`${r.rua}|${r.face}`)).push(r);
  }
  const maioria = (l) => { const v = new Map(); for (const k of l) v.set(k, (v.get(k) ?? 0) + 1); return [...v].sort((a, b) => b[1] - a[1])[0]?.[0]; };
  for (const face of faces.values()) {
    const medidos = face.filter((r) => r.medido);
    if (!medidos.length) continue;
    // a rua do endereço, se o mapa a tem com esse nome e ela passa ali; senão, a rua mais perto da maioria
    let trechos = porNome.get(face[0].rua);
    if (trechos && mediana(medidos.map((r) => naRua(r.x, r.z, (t) => trechos.has(t))?.d ?? Infinity)) > 40) trechos = null;
    if (!trechos) {
      const t = maioria(medidos.map((r) => naRua(r.x, r.z, (q) => ruas[q].tipo !== 'servico')?.t).filter((t) => t !== undefined));
      if (t === undefined) continue;
      trechos = ruas[t].chave ? porNome.get(ruas[t].chave) : new Set([t]);
    }
    for (const r of medidos) r.onde = naRua(r.x, r.z, (t) => trechos.has(t));
    // sem ponto medido, o lugar sai do número, entre os dois vizinhos medidos da mesma face
    const marcos = medidos.filter((r) => r.numero > 0 && r.onde).sort((a, b) => a.numero - b.numero);
    for (const r of face) {
      if (r.medido || !(r.numero > 0) || marcos.length < 2) continue;
      const k = marcos.findIndex((q) => q.numero >= r.numero);
      const [a, b] = k < 0 ? marcos.slice(-2) : k === 0 ? marcos.slice(0, 2) : [marcos[k - 1], marcos[k]];
      const f = Math.min(1.3, Math.max(-0.3, (r.numero - a.numero) / (b.numero - a.numero || 1)));
      r.onde = naRua(a.x + (b.x - a.x) * f, a.z + (b.z - a.z) * f, (t) => trechos.has(t));
      medidos.push(r);
    }
    const comVia = medidos.filter((r) => r.onde && r.onde.d < 60);
    if (!comVia.length) continue;
    // o lado da maioria, trecho a trecho: o desenho da rua pode virar de sentido no meio da quadra
    for (const t of new Set(comVia.map((r) => r.onde.t))) {
      const daqui = comVia.filter((r) => r.onde.t === t);
      const lado = maioria(daqui.map((r) => r.onde.lado));
      for (const r of daqui) Object.assign(r, { via: t, lado, s: r.onde.s });
      emOrdem(daqui);
    }
  }

  const contornos = new Grade(30);
  predios.forEach((p, i) => {
    const [xs, zs] = [p.pts.map((q) => q[0]), p.pts.map((q) => q[1])];
    contornos.por(i, Math.min(...xs) - 12, Math.min(...zs) - 12, Math.max(...xs) + 12, Math.max(...zs) + 12);
    p.area = area(p.pts);
  });
  const porRef = new Map(predios.flatMap((p, i) => (p.ref === undefined ? [] : [[p.ref, i]])));
  for (const r of registros) {
    if (r.mapa) {
      const i = noMapa(r, predios, contornos, porRef);
      if (i >= 0) {
        r.predio = i;
        r.eDono = r.noContorno !== undefined || predios[i].dono?.tipo === r.tipo;
        // longe de rua com nome, a rua é a da frente do prédio
        if (r.via === null) Object.assign(r, { via: predios[i].via, lado: predios[i].lado, s: predios[i].s });
        continue;
      }
    }
    if (r.via === null) continue;
    const q = noTrecho(ruas[r.via], r.s);
    const rua = ruas[r.via];
    const fora = rua.g + (r.lado > 0 ? rua.cE : rua.cD);
    let melhor = LONGE;
    for (const f of FUNDURAS) {
      const [x, z] = [q.x + q.dz * r.lado * (fora + f), q.z - q.dx * r.lado * (fora + f)];
      for (const i of contornos.em(x, z)) {
        const p = predios[i];
        // telheiro e casinha dos fundos só servem se não houver outro; o prédio que dá frente para outra rua, também
        const nota = ate(x, z, p.pts) + f * 0.12 + (p.area < 45 ? 4 : 0) + (p.via === undefined || ruas[p.via].chave === rua.chave ? 0 : 2.5) + (r.apto && p.area < 90 ? 3 : 0);
        if (nota < melhor) [melhor, r.predio] = [nota, i];
      }
    }
  }
}

/** Destes o mapa marca o meio do terreno, e não o prédio: até onde (m) se procura o prédio dele. */
const NO_TERRENO = { escola: 90, hospital: 45, mercado: 40, igreja: 30, ginasio: 40 };
/** O prédio de um lugar que tem ponto no mapa: o contorno que o próprio mapa nomeia, o que fica embaixo do ponto ou, no terreno grande, o maior ali perto. */
function noMapa(r, predios, contornos, porRef) {
  if (r.noContorno !== undefined) return porRef.get(r.noContorno) ?? -1;
  const [x, z] = r.mapa;
  const serve = (i) => !predios[i].dono || predios[i].dono.tipo === r.tipo || !predios[i].dono.inteiro;
  const embaixo = contornos.em(x, z).find((i) => dentro(x, z, predios[i].pts));
  if (embaixo !== undefined) return serve(embaixo) ? embaixo : -1;
  const longe = NO_TERRENO[r.tipo];
  if (!longe) return -1;
  let melhor = null;
  for (let i = 0; i < predios.length; i++) {
    const p = predios[i];
    if (p.area < 110 || Math.hypot(p.pts[0][0] - x, p.pts[0][1] - z) > longe + 90 || !serve(i)) continue;
    const d = ate(x, z, p.pts);
    const nota = d - Math.min(60, Math.sqrt(p.area)) * 0.5 - (p.dono?.tipo === r.tipo ? 60 : 0);
    if (d < longe && (!melhor || nota < melhor.nota)) melhor = { i, nota };
  }
  // sem prédio marcado como escola, o que está perto pode ser a casa do vizinho
  return melhor && (r.tipo !== 'escola' || predios[melhor.i].dono?.tipo === 'escola') ? melhor.i : -1;
}

/** Ao longo de um lado de quadra os números só crescem: a posição de cada um se acerta com a dos vizinhos (regressão isotônica). */
function emOrdem(l) {
  const com = l.filter((r) => r.numero > 0).sort((a, b) => a.numero - b.numero);
  if (com.length < 3) return;
  const meio = (v) => v.reduce((s, q) => s + q, 0) / v.length;
  const [n, s] = [meio(com.map((r) => r.numero)), meio(com.map((r) => r.s))];
  const sobe = Math.sign(com.reduce((q, r) => q + (r.numero - n) * (r.s - s), 0));
  if (!sobe) return;
  const grupos = [];
  for (const r of com) {
    grupos.push({ soma: r.s * sobe, n: 1, r: [r], numero: r.numero });
    for (let k = grupos.length - 1; k > 0; k--) {
      const [a, b] = [grupos[k - 1], grupos[k]];
      if (a.numero !== b.numero && a.soma / a.n <= b.soma / b.n) break;
      grupos.splice(k - 1, 2, { soma: a.soma + b.soma, n: a.n + b.n, r: [...a.r, ...b.r], numero: b.numero });
    }
  }
  // o ponto medido ainda vale metade: a ordem conserta a troca de vizinhos, e não o lugar de cada um
  for (const g of grupos) for (const r of g.r) r.s = (r.s + (sobe * g.soma) / g.n) / 2;
}

/** Ponto e direção a `d` metros do começo do trecho. */
export function noTrecho({ p, s }, d) {
  let i = 1;
  while (i < p.length - 1 && s[i] < d) i++;
  const f = Math.min(1, Math.max(0, (d - s[i - 1]) / (s[i] - s[i - 1] || 1)));
  const [a, b] = [p[i - 1], p[i]];
  const n = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  return { x: a[0] + (b[0] - a[0]) * f, z: a[1] + (b[1] - a[1]) * f, dx: (b[0] - a[0]) / n, dz: (b[1] - a[1]) / n };
}

// ───────────────────────────── o que ergue em cada lugar ─────────────────────────────

/** Frente e fundo (m) que cada tipo costuma ter, para quando o contorno não diz. */
const MEDIDAS = {
  mercado: [24, 26], posto: [26, 21], concessionaria: [18, 18], escola: [26, 18], hospital: [36, 24], ginasio: [26, 30], igreja: [12, 21], galpao: [15, 22], estacionamento: [15, 18],
  oficina: [11, 16], lavacar: [11, 14], borracharia: [10, 13], agropecuaria: [10, 15], materiais: [10, 15], moveis: [10, 16], mercearia: [9, 14], restaurante: [9, 14], academia: [9, 15], banco: [10, 15], hotel: [13, 16], obra: [11, 13], padaria: [8, 13], comum: [10, 14],
};
const [LOJA, MINIMO, MINIMO_ALTO] = [[6.5, 13], 4.4, 9];
const USO = {
  posto: 'posto', mercado: 'mercado', farmacia: 'farmacia', restaurante: 'restaurante', lanchonete: 'restaurante', bar: 'restaurante', banco: 'banco', escola: 'escola', igreja: 'igreja', clinica: 'saude', hospital: 'saude', hotel: 'hotel',
  ginasio: 'esporte', escritorio: 'escritorio', galpao: 'galpao', obra: 'obra', comum: 'publico', loja: 'comercio', vago: 'comercio', escritorios: 'predio',
};
export const usoDoTipo = (tipo) => USO[tipo] ?? 'loja';
/** Quem fica com a fachada quando há mais comércio do que frente: primeiro o que ocupa mais e o que se reconhece da rua. */
const PESO = { posto: 9, hospital: 9, mercado: 8, escola: 7, igreja: 7, hotel: 6, ginasio: 6, concessionaria: 6, farmacia: 5, banco: 5, mercearia: 4, padaria: 4, restaurante: 4, loja: 1, escritorio: 1, comum: 0.5, vago: 0 };
const peso = (j) => (PESO[j.tipo] ?? 3) + (j.real ? 1.5 : 0) + (j.alto ? 20 : 0) + (j.eDono ? 10 : 0);
/** Térreo de prédio que se lê da calçada. */
const NO_TERREO = 4;

/** O lote de um prédio de apartamentos: a laje do tamanho de quantas portas há por andar. */
function laje(unidades, andares) {
  const m2 = Math.min(440, Math.max(130, (unidades / Math.max(1, andares - 1)) * 85 + 45));
  const w = Math.min(22, Math.max(MINIMO_ALTO, Math.sqrt(m2) * 0.92));
  return [w, Math.min(27, m2 / w)];
}

/** As lojas do térreo de um prédio, na ordem da calçada: [tipo, letreiro, é o nome do lugar]. */
const lojasDe = (l) => l.filter((r) => !['comum', 'galpao', 'obra'].includes(r.tipo)).sort((a, b) => peso(b) - peso(a)).slice(0, NO_TERREO).sort((a, b) => a.s - b.s).map((r) => [r.tipo, r.nome, r.real]);

/** O que há num endereço (rua e número): cada janela é um pedaço de frente com um prédio só. Moradia que não é prédio não entra. */
function janelasDe(l) {
  const s = mediana(l.map((r) => r.s));
  const aptos = l.filter((r) => r.especie === 1 && r.apto);
  // sala, sobreloja e o que tem andar ficam em cima; o resto está na calçada
  const lugares = l.filter((r) => r.tipo && r.tipo !== 'nada');
  const emCima = lugares.filter((r) => r.sala || r.andar >= 1 || r.porta >= 100);
  const terreo = lugares.filter((r) => !emCima.includes(r)).sort((a, b) => peso(b) - peso(a));
  let andares = 0;
  for (const bloco of new Set(aptos.map((r) => r.bloco))) andares = Math.max(andares, andaresDe(aptos.filter((r) => r.bloco === bloco), terreo.length > 0));
  if (emCima.length >= 5) andares = Math.max(andares, andaresDe(emCima, terreo.length > 0));
  const unidades = aptos.length + emCima.length;
  const hotel = lugares.find((r) => r.tipo === 'hotel');
  if (hotel) andares = Math.max(andares, 3);
  if (andares >= 3) {
    const embaixo = terreo.filter((r) => !['hotel', 'comum', 'galpao', 'posto', 'ginasio', 'escola', 'igreja', 'hospital', 'obra'].includes(r.tipo));
    const tipo = hotel ? 'hotel' : aptos.length >= emCima.length ? 'apartamentos' : embaixo.length ? 'galeria' : 'escritorios';
    const blocos = Math.max(1, new Set(aptos.map((r) => r.bloco)).size);
    const [w, d] = unidades ? laje(unidades / blocos, andares) : MEDIDAS.hotel;
    return [{ s, w, d, uso: hotel ? 'hotel' : 'predio', andares, tipo, nome: hotel?.nome ?? '', real: hotel?.real ?? 0, terreo: hotel ? [] : lojasDe(embaixo), alto: 1, unidades }];
  }
  const alturas = aptos.length || emCima.length ? 2 : 0;
  if (terreo.length || emCima.length) {
    const lojas = terreo.length ? terreo : emCima.sort((a, b) => peso(b) - peso(a)).slice(0, 1);
    return lojas.map((r) => {
      const [w, d] = MEDIDAS[r.tipo] ?? LOJA;
      return { s: r.s, w: r.eDono ? w * 2 : w, d, uso: usoDoTipo(r.tipo), andares: alturas, tipo: r.tipo, nome: r.nome, real: r.real, eDono: r.eDono, mapa: r.mapa };
    });
  }
  if (aptos.length >= 3) { const [w, d] = laje(aptos.length, 2); return [{ s, w, d, uso: 'sobrado', andares: 2, tipo: '' }]; }
  const obras = l.filter((r) => r.especie === 7);
  if (obras.length && obras.length === l.length) return [{ s, w: MEDIDAS.obra[0], d: MEDIDAS.obra[1], uso: 'obra', andares: obras.length >= 6 ? Math.min(8, Math.ceil(obras.length / 4) + 1) : 1, tipo: 'obra' }];
  return [];
}

const minimoDe = (j) => (j.alto ? MINIMO_ALTO : MINIMO);
/**
 * Arruma as janelas ao longo de uma frente de `u0` a `u1`: na ordem, sem uma por cima da outra, e sem fresta estreita entre elas.
 * Devolve as que não couberam.
 */
function arrumar(l, u0, u1) {
  l.sort((a, b) => a.u - b.u);
  const sairam = [];
  while (l.length > 1 && l.reduce((s, j) => s + minimoDe(j), 0) > u1 - u0) sairam.push(...l.splice(l.reduce((k, j, i) => (peso(j) < peso(l[k]) ? i : k), 0), 1));
  const soma = l.reduce((s, j) => s + j.w, 0);
  if (soma > u1 - u0) {
    // aperta todas por igual, mas nenhuma abaixo do mínimo dela
    const folga = l.reduce((s, j) => s + Math.max(0, j.w - minimoDe(j)), 0) || 1;
    const falta = soma - (u1 - u0);
    for (const j of l) j.w -= (Math.max(0, j.w - minimoDe(j)) / folga) * falta;
  }
  let fim = u0;
  for (const j of l) { j.a = Math.max(fim, j.u - j.w / 2); fim = j.b = j.a + j.w; }
  let teto = u1;
  for (const j of [...l].reverse()) { if (j.b > teto) { j.b = teto; j.a = teto - j.w; } teto = j.a; }
  let antes = u0;
  l.forEach((j, i) => {
    if (j.a - antes < MINIMO) { if (i && !l[i - 1].alto) l[i - 1].b = j.a; else j.a = antes; }
    antes = j.b;
  });
  if (l.length && u1 - l.at(-1).b < MINIMO) l.at(-1).b = u1;
  return sairam;
}

/** Ramo que ocupa o prédio inteiro, sem dividir a frente com loja nenhuma. */
const ocupaTudo = (j) => !j.alto && (PESO[j.tipo] ?? 3) >= 6 && !['concessionaria', 'hotel'].includes(j.tipo);
/** Até que área (m²) a mancha com vários endereços é toda dele: maior que isto, o mapa juntou a quadra. O que tem ponto no mapa aguenta mais. */
const cabeNele = (j) => (MEDIDAS[j.tipo]?.[0] ?? 7) * (MEDIDAS[j.tipo]?.[1] ?? 13) * (j.mapa && j.tipo !== 'hospital' ? 12 : 4);
const ANDARES = { hotel: 3, hospital: 2, escritorios: 4 };
/** O que o mapa diz que o prédio é, como mais um endereço dele. */
const doDono = ({ dono, via, lado, s }) => {
  const [w, d] = MEDIDAS[dono.tipo] ?? LOJA;
  return { s, w: w * 2, d, uso: usoDoTipo(dono.tipo), andares: ANDARES[dono.tipo] ?? 0, tipo: dono.tipo, nome: dono.nome ?? (dono.mudo ? null : ''), real: dono.nome ? 1 : 0, eDono: true, via, lado, terreo: [] };
};

/** Menor que isto (m²) o contorno não é o do prédio que o endereço diz: o mapa pegou outra coisa, e o prédio se ergue na testada. */
const menorQue = (j) => (j.alto && j.andares >= 4 ? 110 : j.alto ? 80 : j.tipo === 'posto' ? 230 : j.tipo === 'mercado' ? 160 : 0);

/**
 * Reparte o cadastro já casado: `noContorno` diz o que cada contorno é (inteiro, ou fatiado quando a mancha do mapa junta vários
 * prédios) e `semContorno` são os prédios, os comércios e as obras que o mapa não tem, para erguer na beira da rua. Um destes com
 * `no` veio de um contorno pequeno demais para ele, e fica nele se não houver outro lugar.
 */
export function repartir(registros, ruas, predios) {
  const porPredio = new Map();
  const soltos = new Map();
  for (const r of registros) {
    if (r.via === null || r.via === undefined || r.especie === 3) continue;
    const k = `${r.via}|${r.lado}|${r.numero > 0 ? `${r.rua}|${r.numero}` : `${r.rua}|${r.face}|${Math.round(r.s / 4)}`}`;
    const mapa = r.predio >= 0 ? porPredio.get(r.predio) ?? porPredio.set(r.predio, new Map()).get(r.predio) : soltos;
    (mapa.get(k) ?? mapa.set(k, []).get(k)).push(r);
  }
  const semContorno = [...soltos.values()].flatMap((l) => janelasDe(l).map((j) => ({ ...j, via: l[0].via, lado: l[0].lado })));

  const noContorno = new Map();
  for (const [i, enderecos] of porPredio) {
    const p = predios[i];
    const grupos = [...enderecos.values()];
    const moradias = grupos.filter((l) => l.some((r) => r.especie === 1)).length;
    const obra = !p.dono && grupos.every((l) => l.every((r) => r.especie === 7));
    let janelas = obra ? [] : grupos.flatMap((l) => janelasDe(l).map((j) => ({ ...j, via: l[0].via, lado: l[0].lado, de: l })));
    if (p.dono && !janelas.some((j) => j.eDono || j.tipo === p.dono.tipo || j.terreo?.some(([t]) => t === p.dono.tipo))) janelas.push(doDono(p));
    const base = { moradias, obra, unidades: obra ? grupos.reduce((s, l) => s + l.length, 0) : 0, enderecos: grupos.length, partes: null, janela: null };
    noContorno.set(i, base);
    if (p.dono?.inteiro) {
      // o prédio é um só, e o mapa diz de quem: as lojas do hotel ficam no térreo dele, e quem tem outro número procura lugar na rua
      const dele = janelas.filter((j) => j.eDono || j.tipo === p.dono.tipo).sort((a, b) => peso(b) - peso(a))[0] ?? doDono(p);
      const outras = janelas.filter((j) => j !== dele && (j.de ?? 0) !== dele.de);
      const torre = p.dono.tipo in { hotel: 1, escritorios: 1 };
      base.janela = { ...dele, tipo: p.dono.tipo, uso: usoDoTipo(p.dono.tipo), andares: dele.andares || (ANDARES[p.dono.tipo] ?? 0), ...(p.dono.nome ? { nome: p.dono.nome, real: 1 } : p.dono.mudo && !dele.nome && { nome: null }), terreo: torre ? lojasDe(outras.filter((j) => !j.alto && !ocupaTudo(j))) : [], alto: torre ? 1 : 0 };
      if (!p.dono.engole) semContorno.push(...outras.filter((j) => !torre || j.alto || ocupaTudo(j)));
      continue;
    }
    const grandes = janelas.filter((j) => !j.eDono && p.area < menorQue(j));
    semContorno.push(...grandes.map((j) => ({ ...j, no: i, sozinho: grupos.length === 1 })));
    janelas = janelas.filter((j) => !grandes.includes(j));
    if (!janelas.length) continue;
    // a mancha de um mercado, de uma escola ou de uma igreja é dela inteira, a não ser que o mapa tenha juntado a quadra toda
    const tudo = janelas.filter(ocupaTudo).sort((a, b) => peso(b) - peso(a))[0];
    if (tudo && !janelas.some((j) => j.alto) && (janelas.length < 2 || p.area <= cabeNele(tudo))) {
      base.janela = tudo;
      semContorno.push(...janelas.filter((j) => j !== tudo && j.de !== tudo.de));
      continue;
    }
    const maior = janelas.reduce((m, j) => (j.andares * 10 + peso(j) > m.andares * 10 + peso(m) ? j : m));
    base.janela = maior;
    // loja pequena numa mancha enorme: o mapa juntou vários prédios, e o endereço é um pedaço da frente
    const folgado = !maior.eDono && p.area > (maior.alto ? maior.w * maior.d * 1.9 + 120 : Math.max(450, maior.w * maior.d * 3.5));
    // prédio que ocupa o contorno quase todo: o comércio dali é o térreo dele
    if (maior.alto && !folgado && p.area < 260 && janelas.length > 1) {
      maior.terreo = lojasDe([...janelas.filter((j) => j !== maior && !j.alto), ...(maior.terreo ?? []).map(([tipo, nome, real]) => ({ tipo, nome, real, s: maior.s }))]);
      continue;
    }
    if ((janelas.length < 2 && !folgado) || p.area < 60) continue;
    const partes = [];
    const frentes = new Map();
    for (const j of janelas) (frentes.get(`${j.via}|${j.lado}`) ?? frentes.set(`${j.via}|${j.lado}`, []).get(`${j.via}|${j.lado}`)).push(j);
    let sobra = p.pts;
    const sairam = [];
    // a frente com o mercado ou o hospital que o mapa mostra corta primeiro, e depois a que tem mais coisa; a outra rua fica com o que sobrar
    const grande = (j) => j.mapa && ['mercado', 'hospital'].includes(j.tipo);
    for (const l of [...frentes.values()].sort((a, b) => b.some(grande) - a.some(grande) || b.length - a.length)) {
      if (sobra.length < 3 || area(sobra) < 40) { sairam.push(...l); continue; }
      const rua = ruas[l[0].via];
      const s = l.reduce((q, j) => q + j.s, 0) / l.length;
      const { x, z, dx, dz } = noTrecho(rua, s);
      const [nx, nz] = [dz * l[0].lado, -dx * l[0].lado];
      const us = sobra.map((q) => (q[0] - x) * dx + (q[1] - z) * dz);
      const vs = sobra.map((q) => (q[0] - x) * nx + (q[1] - z) * nz);
      const [u0, u1, v0, v1] = [Math.min(...us), Math.max(...us), Math.min(...vs), Math.max(...vs)];
      if (u1 - u0 < MINIMO) { sairam.push(...l); continue; }
      for (const j of l) {
        // são os maiores da mancha: ficam onde está o ponto, com até metade da frente dela
        if (grande(j)) j.w = Math.max(j.w, Math.min(60, (u1 - u0) / 2));
        j.u = Math.min(u1 - 1, Math.max(u0 + 1, grande(j) ? (j.mapa[0] - x) * dx + (j.mapa[1] - z) * dz : j.s - s));
      }
      sairam.push(...arrumar(l, u0, u1));
      const fundo = Math.min(v1 - v0, Math.max(frentes.size > 1 ? (v1 - v0) / 2 : 0, v1 - v0 < 26 ? v1 - v0 : 20));
      const pedaco = (a, b, d) => {
        let q = cortar(sobra, x + dx * a, z + dz * a, dx, dz);
        if (q.length > 2) q = cortar(q, x + dx * b, z + dz * b, -dx, -dz);
        if (q.length > 2) q = cortar(q, x + nx * (v0 + d), z + nz * (v0 + d), -nx, -nz);
        return q;
      };
      let antes = u0;
      const resto = (a, b) => {
        const n = Math.max(1, Math.round((b - a) / 11));
        for (let k = 0; k < n; k++) partes.push({ pts: pedaco(a + ((b - a) * k) / n, a + ((b - a) * (k + 1)) / n, fundo), resto: 1, via: l[0].via, lado: l[0].lado });
      };
      for (const j of l) {
        if (j.a - antes >= MINIMO) resto(antes, j.a);
        // o prédio alto não fica magro: o que lhe falta de frente ele tem de fundo
        partes.push({ ...j, pts: pedaco(j.a, j.b, j.alto ? Math.min(fundo, Math.max(j.d, 12, 150 / (j.b - j.a))) : fundo) });
        antes = j.b;
      }
      if (u1 - antes >= MINIMO) resto(antes, u1);
      sobra = v1 - v0 - fundo > 6 ? cortar(sobra, x + nx * (v0 + fundo), z + nz * (v0 + fundo), nx, nz) : [];
    }
    // a mancha grande tem telhado também atrás das lojas: fica como galpão, sem porta nem letreiro
    if (p.area > 600 && sobra.length > 2 && area(sobra) > 80 && finura(sobra) > 5) partes.push({ pts: sobra, resto: 1, miolo: 1, via: p.via, lado: p.lado });
    base.partes = [];
    for (const q of partes) {
      q.pts = limpar(q.pts);
      const a = q.pts.length > 2 ? area(q.pts) : 0;
      if (a >= 24 && a >= menorQue(q)) base.partes.push(q);
      else if (!q.resto) sairam.push(q);
    }
    if (base.partes.some((q) => !q.resto)) semContorno.push(...sairam);
    else {
      // nenhuma fatia serviu: o contorno inteiro fica com o maior
      base.partes = null;
      semContorno.push(...janelas.filter((j) => j !== maior));
    }
  }

  // prédio que o mapa diz o que é e em que endereço nenhum caiu
  predios.forEach((p, i) => { if (p.dono && !noContorno.has(i)) noContorno.set(i, { moradias: 0, obra: false, unidades: 0, enderecos: 0, partes: null, janela: doDono(p) }); });

  // o alto primeiro, depois o que ocupa mais e o que se reconhece; a obra e a loja sem ramo ficam com o que sobrar
  semContorno.sort((a, b) => b.andares * (b.alto ?? 0) - a.andares * (a.alto ?? 0) || peso(b) - peso(a) || a.via - b.via || a.s - b.s);
  return { noContorno, semContorno };
}
