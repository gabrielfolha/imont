// O que o desenho de um prédio no OpenStreetMap diz que ele é, quando diz: { tipo, inteiro?, engole?, mudo?, nome? }.
// `inteiro`: um prédio só, de um dono só, que não se reparte com as lojas da mesma quadra. `engole`: os outros endereços dali ficam
// da porta para dentro (as lojas de um shopping). `nome`: texto da fachada quando ele não vem da lista de lugares. `mudo`: sem nome
// próprio fica sem letreiro, porque a palavra do ramo seria chute ou se repetiria em cada prédio do terreno.
// Usado por preparar.mjs; o que se faz com isso está em enderecos.mjs.

const GINASIO = new Set(['conference_centre', 'events_venue', 'community_centre', 'social_centre']);
const DE_EVENTOS = /^Centro (Regional )?de Eventos\b/;
const ESCOLA = new Set(['school', 'university', 'college', 'kindergarten']);
/** Salão menor que isto (m²) não tem cara de ginásio: é prédio comum. */
const SALAO = 350;
/** Loja maior que isto (m²) é um caixotão de estrada, com a cara de um hipermercado. */
const LOJAO = 1500;

export function donoDe(tags, m2) {
  const { building: b, amenity: a, shop, leisure: l, tourism: t, healthcare: h, office } = tags;
  const nome = tags.name ?? '';
  const inteiro = (tipo, mais) => ({ tipo, inteiro: 1, ...mais });
  if (a === 'hospital' || h === 'hospital' || b === 'hospital' || (a === 'veterinary' && m2 > 800)) return inteiro('hospital', { engole: 1 });
  if (a === 'place_of_worship' || b === 'church' || b === 'chapel' || /^(igreja|capela)\b/i.test(nome)) return inteiro('igreja');
  if (a === 'theatre') return inteiro('escola', { nome: /^anfiteatro/i.test(nome) ? 'Anfiteatro' : /\bSESC\b/.test(nome) ? 'Teatro do SESC' : 'Teatro' });
  if (a === 'library') return inteiro('escola', { nome: /p[úu]blica/i.test(nome) ? 'Biblioteca Pública' : 'Biblioteca' });
  if (l === 'sports_hall' || l === 'sports_centre' || b === 'sports_centre') return m2 >= SALAO ? inteiro('ginasio') : inteiro('comum');
  if (GINASIO.has(a)) return m2 >= SALAO ? inteiro('ginasio', { mudo: 1, ...(DE_EVENTOS.test(nome) && { nome: DE_EVENTOS.exec(nome)[0] }) }) : inteiro('comum');
  if (l === 'fitness_centre') return inteiro('academia');
  if (ESCOLA.has(a) || b === 'school' || b === 'university') return inteiro('escola', { mudo: 1 });
  if (shop === 'supermarket' || shop === 'wholesale' || a === 'marketplace') return inteiro('mercado');
  if (shop === 'department_store' || shop === 'mall') return inteiro(m2 > LOJAO ? 'mercado' : 'loja', { engole: 1 });
  if (a === 'clinic' || a === 'doctors' || a === 'dentist' || (h && h !== 'no')) return inteiro('clinica', { mudo: 1 });
  // de motel, rodoviária, banheiro e prefeitura não se faz comércio
  if (t === 'motel' || a === 'love_hotel' || a === 'bus_station' || a === 'toilets' || a === 'shelter' || a === 'stage' || a === 'townhall' || b === 'transportation') return inteiro('comum');
  if (t === 'hotel' || t === 'hostel' || t === 'guest_house' || b === 'hotel') return inteiro('hotel');
  if (shop === 'car') return inteiro('concessionaria');
  // prédio de salas com nome próprio; o de moradia fica sem
  if (/^(Centro (Empresarial|Comercial)|Edif[íi]cio (Empresarial|Comercial))\b/.test(nome)) return inteiro('escritorios', { nome });
  // daqui para baixo pode haver loja de outro dono no mesmo prédio
  const tipo = { tyres: 'borracharia', car_repair: 'oficina', building_materials: 'materiais', doityourself: 'materiais', furniture: 'moveis', convenience: 'mercearia' }[shop]
    ?? { bank: 'banco', restaurant: 'restaurante' }[a] ?? (office && !['no', 'educational_institution'].includes(office) ? 'escritorio' : null);
  return tipo ? { tipo } : null;
}

/** Até onde (m) um prédio chamado só "Bloco" é da universidade que o mapa marca ali. */
const NO_CAMPUS = 450;
/**
 * Os prédios de uma universidade levam a sigla dela na frente do nome do bloco. `campi`: { x, z, sigla }. O que já é teatro ou
 * biblioteca segue sendo; o bloco com quadra dentro é ginásio.
 */
export function noCampus(tags, x, z, campi) {
  if (!/^(Bloco|Ouvidoria|Secretaria|Recep[çc][ãa]o)\b/.test(tags.name ?? '')) return null;
  const [perto] = campi.map((c) => ({ c, d: Math.hypot(c.x - x, c.z - z) })).filter((q) => q.d < NO_CAMPUS).sort((a, b) => a.d - b.d);
  return perto ? { tipo: /^sports/.test(tags.leisure ?? '') ? 'ginasio' : 'escola', inteiro: 1, nome: `${perto.c.sigla} ${tags.name}` } : null;
}
/** A sigla de uma universidade: a do mapa, ou a palavra toda em maiúsculas do nome. */
export const siglaDe = (tags) => (tags.amenity === 'university' || tags.amenity === 'college' ? /\b[A-Z]{4,}\b/.exec(`${tags.ref ?? ''} ${tags.short_name ?? ''} ${tags.name ?? ''}`)?.[0] ?? null : null);
