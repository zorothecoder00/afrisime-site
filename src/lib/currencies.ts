// Monnaies de la boutique (une par pays, src/lib/countries.ts) et conversion depuis le FCFA.
// Les prix des produits sont saisis au Togo, en FCFA (XOF) ; Bénin : FCFA ; Ghana : cedis saisis à la
// main. Dans les autres pays, ils sont convertis dans la monnaie du pays au taux de Paramètres ›
// Devises (mis à jour chaque jour par la tâche planifiée, sauf taux fixé à la main), puis arrondis.
// Module sans dépendance serveur : utilisé aussi par les scripts du navigateur.

type Meta = { name: string; label: string; decimals: 0 | 2; rate: number };

/**
 * Monnaie → nom, symbole affiché après le montant, décimales des montants enregistrés (0 : unités ;
 * 2 : centimes) et taux par défaut (unités de la monnaie pour 1 FCFA, ordre de grandeur de 2026,
 * remplacé dès la première mise à jour).
 */
export const CURRENCIES = {
  XOF: { name: 'Franc CFA (UEMOA)', label: 'FCFA', decimals: 0, rate: 1 },
  XAF: { name: 'Franc CFA (CEMAC)', label: 'FCFA', decimals: 0, rate: 1 },
  GHS: { name: 'Cedi ghanéen', label: 'GH₵', decimals: 2, rate: 0.0188 },
  NGN: { name: 'Naira', label: '₦', decimals: 0, rate: 2.73 },
  CVE: { name: 'Escudo cap-verdien', label: 'Esc', decimals: 0, rate: 0.1681 },
  GMD: { name: 'Dalasi', label: 'D', decimals: 2, rate: 0.129 },
  GNF: { name: 'Franc guinéen', label: 'FG', decimals: 0, rate: 15.5 },
  LRD: { name: 'Dollar libérien', label: 'L$', decimals: 2, rate: 0.32 },
  MRU: { name: 'Ouguiya', label: 'UM', decimals: 2, rate: 0.0714 },
  SLE: { name: 'Leone', label: 'Le', decimals: 2, rate: 0.0405 },
  CDF: { name: 'Franc congolais', label: 'FC', decimals: 0, rate: 5.1 },
  STN: { name: 'Dobra', label: 'Db', decimals: 2, rate: 0.03735 },
  BIF: { name: 'Franc burundais', label: 'FBu', decimals: 0, rate: 5.27 },
  DJF: { name: 'Franc djiboutien', label: 'Fdj', decimals: 0, rate: 0.318 },
  ERN: { name: 'Nakfa', label: 'Nfk', decimals: 2, rate: 0.0268 },
  ETB: { name: 'Birr', label: 'Br', decimals: 2, rate: 0.277 },
  KES: { name: 'Shilling kényan', label: 'KSh', decimals: 0, rate: 0.23 },
  UGX: { name: 'Shilling ougandais', label: 'USh', decimals: 0, rate: 6.43 },
  RWF: { name: 'Franc rwandais', label: 'FRw', decimals: 0, rate: 2.59 },
  SOS: { name: 'Shilling somalien', label: 'Sh.So.', decimals: 0, rate: 1.02 },
  SDG: { name: 'Livre soudanaise', label: 'LS', decimals: 0, rate: 1.07 },
  SSP: { name: 'Livre sud-soudanaise', label: 'SSP', decimals: 0, rate: 8.0 },
  TZS: { name: 'Shilling tanzanien', label: 'TSh', decimals: 0, rate: 4.38 },
  KMF: { name: 'Franc comorien', label: 'FC', decimals: 0, rate: 0.75 },
  MGA: { name: 'Ariary', label: 'Ar', decimals: 0, rate: 7.95 },
  MUR: { name: 'Roupie mauricienne', label: 'Rs', decimals: 2, rate: 0.0813 },
  SCR: { name: 'Roupie seychelloise', label: 'SR', decimals: 2, rate: 0.0255 },
  ZAR: { name: 'Rand', label: 'R', decimals: 2, rate: 0.0314 },
  AOA: { name: 'Kwanza', label: 'Kz', decimals: 0, rate: 1.63 },
  BWP: { name: 'Pula', label: 'P', decimals: 2, rate: 0.0239 },
  SZL: { name: 'Lilangeni', label: 'E', decimals: 2, rate: 0.0314 },
  LSL: { name: 'Loti', label: 'L', decimals: 2, rate: 0.0314 },
  MWK: { name: 'Kwacha malawien', label: 'MK', decimals: 0, rate: 3.1 },
  MZN: { name: 'Metical', label: 'MT', decimals: 2, rate: 0.114 },
  NAD: { name: 'Dollar namibien', label: 'N$', decimals: 2, rate: 0.0314 },
  ZMW: { name: 'Kwacha zambien', label: 'K', decimals: 2, rate: 0.042 },
  ZWG: { name: 'Zimbabwe Gold', label: 'ZiG', decimals: 2, rate: 0.0479 },
  DZD: { name: 'Dinar algérien', label: 'DA', decimals: 0, rate: 0.232 },
  EGP: { name: 'Livre égyptienne', label: 'E£', decimals: 2, rate: 0.0866 },
  LYD: { name: 'Dinar libyen', label: 'LD', decimals: 2, rate: 0.00973 },
  MAD: { name: 'Dirham marocain', label: 'DH', decimals: 2, rate: 0.0163 },
  TND: { name: 'Dinar tunisien', label: 'DT', decimals: 2, rate: 0.00527 },
} as const satisfies Record<string, Meta>;

export type Currency = keyof typeof CURRENCIES;
export const CURRENCY_CODES = Object.keys(CURRENCIES) as Currency[];

export function isCurrency(value: unknown): value is Currency {
  return typeof value === 'string' && Object.hasOwn(CURRENCIES, value);
}

/** Montant enregistré = montant × MINOR_UNITS (FCFA sans centimes ; cedis en pesewas…). */
export const MINOR_UNITS = Object.fromEntries(CURRENCY_CODES.map((c) => [c, 10 ** CURRENCIES[c].decimals])) as Record<Currency, number>;

/** Taux en vigueur : unités de la monnaie pour 1 FCFA. */
export type Rates = Partial<Record<Currency, number>>;

export const DEFAULT_RATES = Object.fromEntries(CURRENCY_CODES.map((c) => [c, CURRENCIES[c].rate])) as Record<Currency, number>;

/** Arrondi « prix ronds » : 3 chiffres significatifs (1 234 → 1 230 ; 27 349 → 27 300 ; 5,237 → 5,24). */
function roundPrice(value: number, decimals: number) {
  if (value <= 0) return 0;
  const step = Math.max(10 ** (Math.floor(Math.log10(value)) - 2), 10 ** -decimals);
  return Math.round(value / step) * step;
}

/**
 * Prix en FCFA → montant enregistré dans la monnaie (unités ou centimes), arrondi en prix rond.
 * Le FCFA (UEMOA et CEMAC, à parité) n'est pas converti.
 */
export function convertFromXof(amountXof: number, currency: Currency, rates: Rates = {}): number {
  if (currency === 'XOF' || currency === 'XAF') return amountXof;
  const rate = rates[currency] ?? DEFAULT_RATES[currency];
  const { decimals } = CURRENCIES[currency];
  return Math.round(roundPrice(amountXof * rate, decimals) * 10 ** decimals);
}
