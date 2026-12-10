// Modes de vente d'un format : à l'unité (prix du format) ou en gros, avec des prix par paliers de
// quantité (ex. dès 10 pièces : 1 200 FCFA la pièce ; dès 50 : 1 100 ; dès 100 : 1 000). Réglés dans
// la fiche produit du back-office (ProductVariant.sale). Le client choisit le mode en boutique.
// La vente au carton a été retirée : les anciens articles « carton » d'un panier sont écartés.
//
// Au panier et dans les commandes, le mode est porté par l'identifiant du format :
// « 25kg » (unité), « 25kg@gros ». Le serveur relit toujours prix, paliers et quantités autorisées
// dans le catalogue (src/lib/checkout.ts).
// Module sans dépendance serveur : utilisé aussi par les scripts du navigateur.
import type { ProductVariant } from '../db/schema';

export const SALE_MODES = ['unite', 'gros'] as const;
export type SaleMode = (typeof SALE_MODES)[number];

export const SALE_MODE_LABELS: Record<SaleMode, string> = { unite: 'Unité', gros: 'Gros' };
/** « Pas de vente à l'unité », « Pas de vente en gros ». */
export const SALE_MODE_IN: Record<SaleMode, string> = { unite: 'à l’unité', gros: 'en gros' };

export const MAX_QTY = 999;

/** Palier de prix de gros : à partir de `min` pièces, `price` par pièce. */
export type PriceTier = { min: number; price: number };

export type SaleOption = {
  /** Paliers de prix de gros, du plus petit nombre de pièces au plus grand. */
  tiers?: (PriceTier & { byCountry?: Partial<Record<'BJ' | 'GH', number>> })[];
  /** Ancien prix de gros unique (avant les paliers) : lu comme un palier dès `min`. */
  price?: number;
  /** Quantité minimale par commande (unité ; en gros, c'est le premier palier). */
  min?: number;
  /** Quantité maximale par commande. */
  max?: number;
};

/** Ce qu'un client peut acheter : un format dans un mode, avec son prix et ses quantités autorisées. */
export type Offer = {
  mode: SaleMode;
  /** Identifiant au panier : « 25kg », « 25kg@gros ». */
  id: string;
  variantId: string;
  label: string;
  /** Prix d'une pièce ; en gros, celui du premier palier. */
  price: number;
  min: number;
  max: number;
  /** En gros : paliers de prix (le prix dépend de la quantité). */
  tiers?: PriceTier[];
};

export function isSaleMode(value: unknown): value is SaleMode {
  return typeof value === 'string' && (SALE_MODES as readonly string[]).includes(value);
}

export function cartVariantId(variantId: string, mode: SaleMode) {
  return mode === 'unite' ? variantId : `${variantId}@${mode}`;
}

/** « 25kg@gros » → { variantId: '25kg', mode: 'gros' } ; mode inconnu (ex. ancien « carton ») → null. */
export function parseCartVariantId(id: string): { variantId: string; mode: SaleMode } | null {
  const [variantId, mode = 'unite', extra] = id.split('@');
  return isSaleMode(mode) && extra === undefined ? { variantId, mode } : null;
}

/** Paliers de gros d'un format, triés ; reprend l'ancien prix de gros unique. */
export function grosTiers(o: SaleOption | undefined): PriceTier[] {
  if (!o) return [];
  if (o.tiers?.length) {
    return o.tiers
      .filter((t) => t.min >= 1 && t.price > 0)
      .map((t) => ({ min: Math.floor(t.min), price: t.price }))
      .sort((a, b) => a.min - b.min);
  }
  return o.price && o.price > 0 ? [{ min: Math.max(1, Math.floor(o.min ?? 1)), price: o.price }] : [];
}

/** Prix d'une pièce pour une quantité : celui du plus grand palier atteint (sinon le prix de l'offre). */
export function tierPrice(offer: Pick<Offer, 'price' | 'tiers'>, quantity: number): number {
  let price = offer.price;
  for (const t of offer.tiers ?? []) if (quantity >= t.min) price = t.price;
  return price;
}

/** Offre d'un format dans un mode ; undefined si le format n'est pas vendu ainsi. */
export function offerFor(v: ProductVariant, mode: SaleMode): Offer | undefined {
  const o = v.sale?.[mode];
  if (mode === 'unite') {
    const min = Math.max(1, Math.floor(o?.min ?? 1));
    const max = Math.max(min, Math.min(MAX_QTY, Math.floor(o?.max ?? MAX_QTY)));
    return { mode, id: cartVariantId(v.id, mode), variantId: v.id, min, max, label: v.label, price: v.price };
  }
  const tiers = grosTiers(o);
  if (!tiers.length) return undefined;
  const min = tiers[0].min;
  const max = Math.max(min, Math.min(MAX_QTY, Math.floor(o?.max ?? MAX_QTY)));
  return { mode, id: cartVariantId(v.id, mode), variantId: v.id, min, max, label: `${v.label} · Prix de gros`, price: tiers[0].price, tiers };
}

/** Toutes les offres d'un produit, mode par mode. */
export function allOffers(variants: ProductVariant[]): Offer[] {
  return SALE_MODES.flatMap((mode) => variants.flatMap((v) => offerFor(v, mode) ?? []));
}

/** Modes proposés par au moins un format du produit (l'unité l'est toujours). */
export function productModes(variants: ProductVariant[]): SaleMode[] {
  return SALE_MODES.filter((mode) => variants.some((v) => offerFor(v, mode)));
}

export function clampQuantity(quantity: number, offer: Pick<Offer, 'min' | 'max'>) {
  return Math.min(offer.max, Math.max(offer.min, Math.floor(quantity) || offer.min));
}
