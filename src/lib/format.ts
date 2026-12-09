import { MINOR_UNITS, type Currency } from './countries';

const fcfa = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 });
const cedi = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/**
 * Montant enregistré → texte : 12500 → « 12 500 FCFA » ; en cedis (pesewas) 1250 → « 12,50 GH₵ ».
 * Sans monnaie : FCFA.
 */
export function formatPrice(value: number, currency: Currency = 'XOF'): string {
  // Intl utilise une espace fine insécable : on la remplace pour un rendu homogène.
  if (currency === 'GHS') return `${cedi.format(value / MINOR_UNITS.GHS).replace(/ /g, ' ')} GH₵`;
  return `${fcfa.format(value).replace(/ /g, ' ')} FCFA`;
}

/** Montants de plusieurs monnaies (rapports) : « 12 500 FCFA · 25,00 GH₵ » ; « 0 FCFA » si aucun. */
export function formatAmounts(amounts: Partial<Record<Currency, number>>): string {
  const parts = (['XOF', 'GHS'] as Currency[]).filter((c) => amounts[c]).map((c) => formatPrice(amounts[c]!, c));
  return parts.length ? parts.join(' · ') : formatPrice(0);
}

/** Symbole de la monnaie, pour les libellés (« Prix (FCFA) »). */
export const CURRENCY_LABEL: Record<Currency, string> = { XOF: 'FCFA', GHS: 'GH₵' };

/** Fourchette de prix : « 4 750-43 500 FCFA », ou un seul prix si min = max. */
export function formatPriceRange(min: number, max: number, currency: Currency = 'XOF'): string {
  if (min === max) return formatPrice(min, currency);
  const bare = (n: number) => formatPrice(n, currency).replace(/\s*(FCFA|GH₵)$/, '');
  return `${bare(min)}-${bare(max)} ${CURRENCY_LABEL[currency]}`;
}

/** Montant enregistré → valeur d'un champ du back-office (1250 pesewas → « 12.50 »). */
export function amountInput(value: number | undefined | null, currency: Currency = 'XOF'): string {
  if (value === undefined || value === null) return '';
  return currency === 'GHS' ? (value / MINOR_UNITS.GHS).toFixed(2) : String(value);
}

/** Champ du back-office → montant enregistré (« 12,50 » GH₵ → 1250) ; NaN si invalide, undefined si vide. */
export function parseAmount(raw: string | undefined | null, currency: Currency = 'XOF'): number | undefined {
  const text = (raw ?? '').replace(/[\s  ]/g, '').replace(',', '.');
  if (!text) return undefined;
  const n = Number(text);
  if (!Number.isFinite(n) || n < 0) return NaN;
  return Math.round(n * MINOR_UNITS[currency]);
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
