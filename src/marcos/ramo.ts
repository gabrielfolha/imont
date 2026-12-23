import type { TipoComercio } from './nomes';

type Etiquetas = Readonly<Record<string, string | undefined>>;

const POR_ETIQUETA: Readonly<Record<string, TipoComercio>> = {
  'amenity=fuel': 'posto', 'amenity=pharmacy': 'farmacia', 'amenity=restaurant': 'restaurante', 'amenity=fast_food': 'lanchonete', 'amenity=cafe': 'lanchonete', 'amenity=bar': 'bar', 'amenity=pub': 'bar', 'amenity=nightclub': 'bar', 'amenity=ice_cream': 'lanchonete',
  'amenity=bank': 'banco', 'amenity=school': 'escola', 'amenity=kindergarten': 'escola', 'amenity=place_of_worship': 'igreja', 'amenity=clinic': 'clinica', 'amenity=doctors': 'clinica', 'amenity=dentist': 'clinica', 'amenity=veterinary': 'petshop', 'amenity=hospital': 'hospital',
  'amenity=events_venue': 'ginasio', 'amenity=community_centre': 'ginasio', 'leisure=sports_hall': 'ginasio', 'leisure=sports_centre': 'ginasio',
  'shop=supermarket': 'mercado', 'shop=wholesale': 'mercado', 'shop=convenience': 'padaria', 'shop=bakery': 'padaria', 'shop=confectionery': 'padaria', 'shop=chemist': 'farmacia',
  'shop=car': 'concessionaria', 'shop=motorcycle': 'concessionaria', 'shop=car_repair': 'oficina', 'shop=car_parts': 'oficina', 'shop=tyres': 'borracharia',
  'shop=clothes': 'roupa', 'shop=shoes': 'roupa', 'shop=jewelry': 'roupa', 'shop=department_store': 'moveis', 'shop=furniture': 'moveis', 'shop=appliance': 'moveis', 'shop=doityourself': 'materiais', 'shop=hardware': 'materiais', 'shop=paint': 'materiais', 'shop=electronics': 'celulares', 'shop=mall': 'galeria',
  'shop=mobile_phone': 'celulares', 'shop=computer': 'celulares', 'shop=radiotechnics': 'celulares', 'shop=optician': 'otica', 'shop=stationery': 'papelaria', 'shop=books': 'papelaria', 'shop=toys': 'papelaria',
  'shop=hairdresser': 'salao', 'shop=beauty': 'salao', 'shop=lottery': 'loterica', 'shop=pet': 'petshop', 'shop=agrarian': 'agropecuaria', 'leisure=fitness_centre': 'academia', 'amenity=dojo': 'academia',
  'tourism=hotel': 'hotel', 'tourism=motel': 'hotel', 'tourism=hostel': 'hotel', 'building=apartments': 'apartamentos', 'building=office': 'escritorios', 'building=commercial': 'galeria', 'building=retail': 'galeria', 'building=school': 'escola', 'building=church': 'igreja', 'building=hospital': 'hospital',
};

const NO_TERREO = new Set<TipoComercio>(['farmacia', 'restaurante', 'lanchonete', 'padaria', 'roupa', 'moveis', 'banco', 'clinica', 'salao', 'papelaria', 'celulares', 'otica', 'loterica', 'bar', 'petshop', 'materiais', 'academia']);

/** Que comércio erguer para um ponto do OpenStreetMap; nulo quando a etiqueta não diz. O nome de lá não entra: o letreiro é inventado. */
export function tipoDoMapa(e: Etiquetas, andares = 1): TipoComercio | null {
  for (const k of ['amenity', 'shop', 'tourism', 'leisure', 'building']) {
    const t = POR_ETIQUETA[`${k}=${e[k]}`];
    // loja no pé de prédio alto: o prédio com lojas embaixo
    if (t) return andares >= 3 && NO_TERREO.has(t) ? 'galeria' : t;
  }
  if (e['shop'] && e['shop'] !== 'no') return andares >= 3 ? 'galeria' : 'roupa';
  if (e['office'] && e['office'] !== 'no') return andares >= 3 ? 'escritorios' : 'clinica';
  return null;
}
