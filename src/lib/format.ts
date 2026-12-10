import { CURRENCIES, CURRENCY_CODES, MINOR_UNITS, type Currency } from './currencies';

const numberFormats = new Map<number, Intl.NumberFormat>();
const numberFormat = (decimals: number) => {
  if (!numberFormats.has(decimals)) numberFormats.set(decimals, new Intl.NumberFormat('fr-FR', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }));
  return numberFormats.get(decimals)!;
};
const meta = (currency: string) => CURRENCIES[currency as Currency] ?? CURRENCIES.XOF;

/**
 * Montant enregistré → texte : 12500 → « 12 500 FCFA » ; en cedis (pesewas) 1250 → « 12,50 GH₵ » ;
 * en nairas 4500 → « 4 500 ₦ ». Sans monnaie : FCFA.
 */
export function formatPrice(value: number, currency: Currency = 'XOF'): string {
  const m = meta(currency);
  // Intl utilise une espace fine insécable : on la remplace pour un rendu homogène.
  return `${numberFormat(m.decimals).format(value / 10 ** m.decimals).replace(/ /g, ' ')} ${m.label}`;
}

/** Montants de plusieurs monnaies (rapports) : « 12 500 FCFA · 25,00 GH₵ » ; « 0 FCFA » si aucun. */
export function formatAmounts(amounts: Partial<Record<Currency, number>>): string {
  const parts = CURRENCY_CODES.filter((c) => amounts[c]).map((c) => formatPrice(amounts[c]!, c) + (c === 'XAF' ? ' (CEMAC)' : ''));
  return parts.length ? parts.join(' · ') : formatPrice(0);
}

/** Symbole de la monnaie, pour les libellés (« Prix (FCFA) »). */
export const CURRENCY_LABEL = Object.fromEntries(CURRENCY_CODES.map((c) => [c, CURRENCIES[c].label])) as Record<Currency, string>;

/** Fourchette de prix : « 4 750-43 500 FCFA », ou un seul prix si min = max. */
export function formatPriceRange(min: number, max: number, currency: Currency = 'XOF'): string {
  if (min === max) return formatPrice(min, currency);
  const label = meta(currency).label;
  const bare = (n: number) => formatPrice(n, currency).slice(0, -(label.length + 1));
  return `${bare(min)}-${bare(max)} ${label}`;
}

/** Montant enregistré → valeur d'un champ du back-office (1250 pesewas → « 12.50 »). */
export function amountInput(value: number | undefined | null, currency: Currency = 'XOF'): string {
  if (value === undefined || value === null) return '';
  const { decimals } = meta(currency);
  return decimals ? (value / 10 ** decimals).toFixed(decimals) : String(value);
}

/** Champ du back-office → montant enregistré (« 12,50 » GH₵ → 1250) ; NaN si invalide, undefined si vide. */
export function parseAmount(raw: string | undefined | null, currency: Currency = 'XOF'): number | undefined {
  const text = (raw ?? '').replace(/[\s  ]/g, '').replace(',', '.');
  if (!text) return undefined;
  const n = Number(text);
  if (!Number.isFinite(n) || n < 0) return NaN;
  return Math.round(n * (MINOR_UNITS[currency] ?? 1));
}

export function formatDate(date: Date): string {
  return date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
}

export const STATUS_LABELS = {
  disponible: 'Disponible',
  'sur-commande': 'Sur commande',
  indisponible: 'Temporairement indisponible',
  devis: 'Sur devis',
} as const;

export const BADGE_LABELS = {
  nouveau: 'Nouveau',
  promotion: 'Promotion',
  populaire: 'Populaire',
  rupture: 'Rupture',
  b2b: 'B2B',
  'sur-commande': 'Sur commande',
} as const;

export const ARTICLE_TYPE_LABELS = {
  actualite: 'Actualité',
  conseil: 'Conseil',
  video: 'Vidéo',
  evenement: 'Événement',
  communique: 'Communiqué',
} as const;

/** Moyens de paiement hors paramètres (commandes à valider par l'équipe). */
export const PAYMENT_LABELS: Record<string, string> = {
  'a-convenir': 'À convenir avec AfriSime',
};

export const ORDER_STATUS_LABELS = {
  'en-attente-paiement': 'En attente de paiement',
  'a-valider': 'À valider',
  confirmee: 'Confirmée',
  'en-preparation': 'En préparation',
  expediee: 'Expédiée',
  livree: 'Livrée',
  annulee: 'Annulée',
} as const;

export const LEAD_TYPE_LABELS = {
  b2b: 'Devis B2B',
  fournisseur: 'Fournisseur',
  partenaire: 'Partenaire',
  contact: 'Contact',
  newsletter: 'Newsletter',
  investisseur: 'Investisseur',
  candidature: 'Candidature',
  reclamation: 'Réclamation',
} as const;

export const LEAD_STATUS_LABELS = {
  nouveau: 'Nouveau',
  qualifie: 'Qualifié',
  devis: 'Devis envoyé',
  negociation: 'Négociation',
  commande: 'Commande',
  cloture: 'Clôturé',
} as const;

export const PAYMENT_STATUS_LABELS = {
  'en-attente': 'En attente',
  reussi: 'Réussi',
  echoue: 'Échoué',
  annule: 'Annulé',
} as const;

export const PRO_STATUS_LABELS = {
  aucun: 'Particulier',
  'en-attente': 'Pro à valider',
  valide: 'Pro validé',
  refuse: 'Pro refusé',
} as const;

export function formatDateTime(date: Date): string {
  return date.toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Africa/Lome' });
}
