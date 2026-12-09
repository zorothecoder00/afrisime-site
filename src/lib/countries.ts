// Pays où AfriSime vend en ligne. Le pays du visiteur filtre la boutique (produits vendus dans
// ce pays, à ses prix et dans sa monnaie), la livraison, le paiement et les commandes.
// Choisi par le visiteur (sélecteur de l'en-tête, cookie afs-pays), sinon deviné d'après sa
// connexion (en-tête x-vercel-ip-country), sinon le Togo.
// Module sans dépendance serveur : utilisé aussi par les scripts du navigateur.

export const COUNTRIES = {
  TG: { code: 'TG', name: 'Togo', flag: '🇹🇬', currency: 'XOF', dialCode: '228' },
  BJ: { code: 'BJ', name: 'Bénin', flag: '🇧🇯', currency: 'XOF', dialCode: '229' },
  GH: { code: 'GH', name: 'Ghana', flag: '🇬🇭', currency: 'GHS', dialCode: '233' },
} as const;

export type CountryCode = keyof typeof COUNTRIES;
export type Currency = (typeof COUNTRIES)[CountryCode]['currency'];

export const COUNTRY_CODES = Object.keys(COUNTRIES) as CountryCode[];
/** Pays d'origine : ses prix sont les prix de base des produits. */
export const DEFAULT_COUNTRY: CountryCode = 'TG';
export const COUNTRY_COOKIE = 'afs-pays';

export function isCountry(value: unknown): value is CountryCode {
  return typeof value === 'string' && value in COUNTRIES;
}

export function currencyOf(country: CountryCode): Currency {
  return COUNTRIES[country].currency;
}

/**
 * Unités des montants enregistrés : le FCFA n'a pas de centimes (12500 = 12 500 FCFA) ;
 * le cedi est enregistré en pesewas (1250 = 12,50 GH₵), pour calculer en nombres entiers.
 */
export const MINOR_UNITS: Record<Currency, number> = { XOF: 1, GHS: 100 };
