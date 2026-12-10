// Pays où AfriSime vend en ligne : les 54 pays d'Afrique. Le pays du visiteur filtre la boutique
// (produits vendus dans ce pays, à ses prix et dans sa monnaie), la livraison, le paiement et les commandes.
// Choisi par le visiteur (sélecteur de l'en-tête, cookie afs-pays), sinon deviné d'après sa
// connexion (en-tête x-vercel-ip-country), sinon le Togo.
// Monnaie : FCFA partout, sauf le Ghana (cedis). Les autres monnaies (naira, shilling…) viendront
// ensuite : `localCurrency` indique déjà celle de chaque pays ; d'ici là, ses prix sont en FCFA.
// Module sans dépendance serveur : utilisé aussi par les scripts du navigateur.

/** Code, nom, région, monnaie du pays, indicatif téléphonique. */
const TABLE = [
  // Afrique de l'Ouest
  ['TG', 'Togo', "Afrique de l'Ouest", 'XOF', '228'],
  ['BJ', 'Bénin', "Afrique de l'Ouest", 'XOF', '229'],
  ['GH', 'Ghana', "Afrique de l'Ouest", 'GHS', '233'],
  ['BF', 'Burkina Faso', "Afrique de l'Ouest", 'XOF', '226'],
  ['CV', 'Cabo Verde', "Afrique de l'Ouest", 'CVE', '238'],
  ['CI', "Côte d'Ivoire", "Afrique de l'Ouest", 'XOF', '225'],
  ['GM', 'Gambie', "Afrique de l'Ouest", 'GMD', '220'],
  ['GN', 'Guinée', "Afrique de l'Ouest", 'GNF', '224'],
  ['GW', 'Guinée-Bissau', "Afrique de l'Ouest", 'XOF', '245'],
  ['LR', 'Liberia', "Afrique de l'Ouest", 'LRD', '231'],
  ['ML', 'Mali', "Afrique de l'Ouest", 'XOF', '223'],
  ['MR', 'Mauritanie', "Afrique de l'Ouest", 'MRU', '222'],
  ['NE', 'Niger', "Afrique de l'Ouest", 'XOF', '227'],
  ['NG', 'Nigeria', "Afrique de l'Ouest", 'NGN', '234'],
  ['SN', 'Sénégal', "Afrique de l'Ouest", 'XOF', '221'],
  ['SL', 'Sierra Leone', "Afrique de l'Ouest", 'SLE', '232'],
  // Afrique centrale
  ['CM', 'Cameroun', 'Afrique centrale', 'XAF', '237'],
  ['CF', 'Centrafrique', 'Afrique centrale', 'XAF', '236'],
  ['CG', 'Congo', 'Afrique centrale', 'XAF', '242'],
  ['GA', 'Gabon', 'Afrique centrale', 'XAF', '241'],
  ['GQ', 'Guinée équatoriale', 'Afrique centrale', 'XAF', '240'],
  ['CD', 'RD Congo', 'Afrique centrale', 'CDF', '243'],
  ['ST', 'São Tomé-et-Príncipe', 'Afrique centrale', 'STN', '239'],
  ['TD', 'Tchad', 'Afrique centrale', 'XAF', '235'],
  // Afrique de l'Est (et océan Indien)
  ['BI', 'Burundi', "Afrique de l'Est", 'BIF', '257'],
  ['DJ', 'Djibouti', "Afrique de l'Est", 'DJF', '253'],
  ['ER', 'Érythrée', "Afrique de l'Est", 'ERN', '291'],
  ['ET', 'Éthiopie', "Afrique de l'Est", 'ETB', '251'],
  ['KE', 'Kenya', "Afrique de l'Est", 'KES', '254'],
  ['UG', 'Ouganda', "Afrique de l'Est", 'UGX', '256'],
  ['RW', 'Rwanda', "Afrique de l'Est", 'RWF', '250'],
  ['SO', 'Somalie', "Afrique de l'Est", 'SOS', '252'],
  ['SD', 'Soudan', "Afrique de l'Est", 'SDG', '249'],
  ['SS', 'Soudan du Sud', "Afrique de l'Est", 'SSP', '211'],
  ['TZ', 'Tanzanie', "Afrique de l'Est", 'TZS', '255'],
  ['KM', 'Comores', "Afrique de l'Est", 'KMF', '269'],
  ['MG', 'Madagascar', "Afrique de l'Est", 'MGA', '261'],
  ['MU', 'Maurice', "Afrique de l'Est", 'MUR', '230'],
  ['SC', 'Seychelles', "Afrique de l'Est", 'SCR', '248'],
  // Afrique australe
  ['ZA', 'Afrique du Sud', 'Afrique australe', 'ZAR', '27'],
  ['AO', 'Angola', 'Afrique australe', 'AOA', '244'],
  ['BW', 'Botswana', 'Afrique australe', 'BWP', '267'],
  ['SZ', 'Eswatini', 'Afrique australe', 'SZL', '268'],
  ['LS', 'Lesotho', 'Afrique australe', 'LSL', '266'],
  ['MW', 'Malawi', 'Afrique australe', 'MWK', '265'],
  ['MZ', 'Mozambique', 'Afrique australe', 'MZN', '258'],
  ['NA', 'Namibie', 'Afrique australe', 'NAD', '264'],
  ['ZM', 'Zambie', 'Afrique australe', 'ZMW', '260'],
  ['ZW', 'Zimbabwe', 'Afrique australe', 'ZWG', '263'],
  // Afrique du Nord
  ['DZ', 'Algérie', 'Afrique du Nord', 'DZD', '213'],
  ['EG', 'Égypte', 'Afrique du Nord', 'EGP', '20'],
  ['LY', 'Libye', 'Afrique du Nord', 'LYD', '218'],
  ['MA', 'Maroc', 'Afrique du Nord', 'MAD', '212'],
  ['TN', 'Tunisie', 'Afrique du Nord', 'TND', '216'],
] as const;

export type CountryCode = (typeof TABLE)[number][0];
/** Monnaies de la boutique : FCFA (XOF) et cedis (GHS, enregistrés en pesewas). */
export type Currency = 'XOF' | 'GHS';
export type Country = { code: CountryCode; name: string; region: string; currency: Currency; localCurrency: string; flag: string; dialCode: string };

/** Drapeau emoji tiré du code (les pages utilisent plutôt le SVG de src/lib/flags.ts). */
const emoji = (code: string) => String.fromCodePoint(...[...code].map((ch) => 0x1f1e6 + ch.charCodeAt(0) - 65));

export const COUNTRIES = Object.fromEntries(
  TABLE.map(([code, name, region, local, dialCode]) => [
    code,
    { code, name, region, currency: local === 'GHS' ? 'GHS' : 'XOF', localCurrency: local, flag: emoji(code), dialCode },
  ]),
) as Record<CountryCode, Country>;

/** Togo, Bénin et Ghana d'abord, puis les autres pays par région. */
export const COUNTRY_CODES = TABLE.map(([code]) => code) as CountryCode[];
export const COUNTRY_REGIONS = ["Afrique de l'Ouest", 'Afrique centrale', "Afrique de l'Est", 'Afrique australe', 'Afrique du Nord'] as const;

/** Pays d'une région, dans l'ordre de la liste. */
export function countriesOfRegion(region: string): CountryCode[] {
  return COUNTRY_CODES.filter((c) => COUNTRIES[c].region === region);
}

/** Pays d'origine : ses prix sont les prix de base des produits. */
export const DEFAULT_COUNTRY: CountryCode = 'TG';
export const COUNTRY_COOKIE = 'afs-pays';

export function isCountry(value: unknown): value is CountryCode {
  return typeof value === 'string' && Object.hasOwn(COUNTRIES, value);
}

export function currencyOf(country: CountryCode): Currency {
  return COUNTRIES[country].currency;
}

/**
 * Unités des montants enregistrés : le FCFA n'a pas de centimes (12500 = 12 500 FCFA) ;
 * le cedi est enregistré en pesewas (1250 = 12,50 GH₵), pour calculer en nombres entiers.
 */
export const MINOR_UNITS: Record<Currency, number> = { XOF: 1, GHS: 100 };
