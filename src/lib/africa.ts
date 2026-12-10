// Les 54 pays d'Afrique du catalogue AfriSime (« Catalogue des produits, 54 pays d'Afrique »).
// Un produit peut être disponible dans n'importe lequel (products.countries) : c'est sa disponibilité
// catalogue. Seuls les pays de vente (src/lib/countries.ts : Togo, Bénin, Ghana) ont une boutique en
// ligne (prix, monnaie, livraison, paiement) ; les autres s'ouvriront à la vente un par un.
// Module sans dépendance serveur.

export type AfricanCountry = { code: string; name: string; region: string; currency: string };

export const AFRICA_REGIONS = ["Afrique de l'Ouest", 'Afrique centrale', "Afrique de l'Est", 'Afrique australe', 'Afrique du Nord'] as const;

export const AFRICAN_COUNTRIES: AfricanCountry[] = [
  // Afrique de l'Ouest
  { code: 'BJ', name: 'Bénin', region: "Afrique de l'Ouest", currency: 'XOF' },
  { code: 'BF', name: 'Burkina Faso', region: "Afrique de l'Ouest", currency: 'XOF' },
  { code: 'CV', name: 'Cabo Verde', region: "Afrique de l'Ouest", currency: 'CVE' },
  { code: 'CI', name: "Côte d'Ivoire", region: "Afrique de l'Ouest", currency: 'XOF' },
  { code: 'GM', name: 'Gambie', region: "Afrique de l'Ouest", currency: 'GMD' },
  { code: 'GH', name: 'Ghana', region: "Afrique de l'Ouest", currency: 'GHS' },
  { code: 'GN', name: 'Guinée', region: "Afrique de l'Ouest", currency: 'GNF' },
  { code: 'GW', name: 'Guinée-Bissau', region: "Afrique de l'Ouest", currency: 'XOF' },
  { code: 'LR', name: 'Liberia', region: "Afrique de l'Ouest", currency: 'LRD' },
  { code: 'ML', name: 'Mali', region: "Afrique de l'Ouest", currency: 'XOF' },
  { code: 'MR', name: 'Mauritanie', region: "Afrique de l'Ouest", currency: 'MRU' },
  { code: 'NE', name: 'Niger', region: "Afrique de l'Ouest", currency: 'XOF' },
  { code: 'NG', name: 'Nigeria', region: "Afrique de l'Ouest", currency: 'NGN' },
  { code: 'SN', name: 'Sénégal', region: "Afrique de l'Ouest", currency: 'XOF' },
  { code: 'SL', name: 'Sierra Leone', region: "Afrique de l'Ouest", currency: 'SLE' },
  { code: 'TG', name: 'Togo', region: "Afrique de l'Ouest", currency: 'XOF' },
  // Afrique centrale
  { code: 'CM', name: 'Cameroun', region: 'Afrique centrale', currency: 'XAF' },
  { code: 'CF', name: 'Centrafrique', region: 'Afrique centrale', currency: 'XAF' },
  { code: 'CG', name: 'Congo', region: 'Afrique centrale', currency: 'XAF' },
  { code: 'GA', name: 'Gabon', region: 'Afrique centrale', currency: 'XAF' },
  { code: 'GQ', name: 'Guinée équatoriale', region: 'Afrique centrale', currency: 'XAF' },
  { code: 'CD', name: 'RD Congo', region: 'Afrique centrale', currency: 'CDF' },
  { code: 'ST', name: 'São Tomé-et-Príncipe', region: 'Afrique centrale', currency: 'STN' },
  { code: 'TD', name: 'Tchad', region: 'Afrique centrale', currency: 'XAF' },
  // Afrique de l'Est (et océan Indien)
  { code: 'BI', name: 'Burundi', region: "Afrique de l'Est", currency: 'BIF' },
  { code: 'DJ', name: 'Djibouti', region: "Afrique de l'Est", currency: 'DJF' },
  { code: 'ER', name: 'Érythrée', region: "Afrique de l'Est", currency: 'ERN' },
  { code: 'ET', name: 'Éthiopie', region: "Afrique de l'Est", currency: 'ETB' },
  { code: 'KE', name: 'Kenya', region: "Afrique de l'Est", currency: 'KES' },
  { code: 'UG', name: 'Ouganda', region: "Afrique de l'Est", currency: 'UGX' },
  { code: 'RW', name: 'Rwanda', region: "Afrique de l'Est", currency: 'RWF' },
  { code: 'SO', name: 'Somalie', region: "Afrique de l'Est", currency: 'SOS' },
  { code: 'SD', name: 'Soudan', region: "Afrique de l'Est", currency: 'SDG' },
  { code: 'SS', name: 'Soudan du Sud', region: "Afrique de l'Est", currency: 'SSP' },
  { code: 'TZ', name: 'Tanzanie', region: "Afrique de l'Est", currency: 'TZS' },
  { code: 'KM', name: 'Comores', region: "Afrique de l'Est", currency: 'KMF' },
  { code: 'MG', name: 'Madagascar', region: "Afrique de l'Est", currency: 'MGA' },
  { code: 'MU', name: 'Maurice', region: "Afrique de l'Est", currency: 'MUR' },
  { code: 'SC', name: 'Seychelles', region: "Afrique de l'Est", currency: 'SCR' },
  // Afrique australe
  { code: 'ZA', name: 'Afrique du Sud', region: 'Afrique australe', currency: 'ZAR' },
  { code: 'AO', name: 'Angola', region: 'Afrique australe', currency: 'AOA' },
  { code: 'BW', name: 'Botswana', region: 'Afrique australe', currency: 'BWP' },
  { code: 'SZ', name: 'Eswatini', region: 'Afrique australe', currency: 'SZL' },
  { code: 'LS', name: 'Lesotho', region: 'Afrique australe', currency: 'LSL' },
  { code: 'MW', name: 'Malawi', region: 'Afrique australe', currency: 'MWK' },
  { code: 'MZ', name: 'Mozambique', region: 'Afrique australe', currency: 'MZN' },
  { code: 'NA', name: 'Namibie', region: 'Afrique australe', currency: 'NAD' },
  { code: 'ZM', name: 'Zambie', region: 'Afrique australe', currency: 'ZMW' },
  { code: 'ZW', name: 'Zimbabwe', region: 'Afrique australe', currency: 'ZWG' },
  // Afrique du Nord
  { code: 'DZ', name: 'Algérie', region: 'Afrique du Nord', currency: 'DZD' },
  { code: 'EG', name: 'Égypte', region: 'Afrique du Nord', currency: 'EGP' },
  { code: 'LY', name: 'Libye', region: 'Afrique du Nord', currency: 'LYD' },
  { code: 'MA', name: 'Maroc', region: 'Afrique du Nord', currency: 'MAD' },
  { code: 'TN', name: 'Tunisie', region: 'Afrique du Nord', currency: 'TND' },
];

const BY_CODE = new Map(AFRICAN_COUNTRIES.map((c) => [c.code, c]));
const BY_NAME = new Map(AFRICAN_COUNTRIES.map((c) => [c.name, c]));

export const isAfricanCountry = (code: unknown): code is string => typeof code === 'string' && BY_CODE.has(code);
export const africanCountry = (code: string) => BY_CODE.get(code);
export const africanCountryByName = (name: string) => BY_NAME.get(name);
export const africanCountryName = (code: string) => BY_CODE.get(code)?.name ?? code;
