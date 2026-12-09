// Modes de vente d'un format : à l'unité (prix du format), au carton, en gros.
// Chaque mode a son prix et ses quantités minimale et maximale par commande, réglés dans
// la fiche produit du back-office (ProductVariant.sale). Le client choisit le mode en boutique.
//
// Au panier et dans les commandes, le mode est porté par l'identifiant du format :
// « 25kg » (unité), « 25kg@carton », « 25kg@gros ». Le serveur relit toujours prix et
// quantités autorisées dans le catalogue (src/lib/checkout.ts).
// Module sans dépendance serveur : utilisé aussi par les scripts du navigateur.
import type { ProductVariant } from '../db/schema';

export const SALE_MODES = ['unite', 'carton', 'gros'] as const;
export type SaleMode = (typeof SALE_MODES)[number];

export const SALE_MODE_LABELS: Record<SaleMode, string> = { unite: 'Unité', carton: 'Carton', gros: 'Gros' };
/** « Pas de vente au carton », « Pas de vente en gros ». */
export const SALE_MODE_IN: Record<SaleMode, string> = { unite: 'à l’unité', carton: 'au carton', gros: 'en gros' };

export const MAX_QTY = 999;

export type SaleOption = {
  /** Prix du carton, ou prix de gros (par article). Le prix à l'unité est ProductVariant.price. */
  price?: number;
  /** Carton : nombre d'articles par carton (affiché au client). */
  units?: number;
  /** Quantité minimale par commande (cartons pour le carton, articles sinon). */
  min?: number;
  /** Quantité maximale par commande. */
  max?: number;
};

/** Ce qu'un client peut acheter : un format dans un mode, avec son prix et ses quantités autorisées. */
export type Offer = {
  mode: SaleMode;
  /** Identifiant au panier : « 25kg », « 25kg@carton », « 25kg@gros ». */
  id: string;
  variantId: string;
  label: string;
  price: number;
  min: number;
  max: number;
  units?: number;
};

export function isSaleMode(value: unknown): value is SaleMode {
  return typeof value === 'string' && (SALE_MODES as readonly string[]).includes(value);
}

export function cartVariantId(variantId: string, mode: SaleMode) {
  return mode === 'unite' ? variantId : `${variantId}@${mode}`;
}

/** « 25kg@carton » → { variantId: '25kg', mode: 'carton' } ; mode inconnu → null. */
export function parseCartVariantId(id: string): { variantId: string; mode: SaleMode } | null {
  const [variantId, mode = 'unite', extra] = id.split('@');
  return isSaleMode(mode) && extra === undefined ? { variantId, mode } : null;
}

/** Offre d'un format dans un mode ; undefined si le format n'est pas vendu ainsi. */
export function offerFor(v: ProductVariant, mode: SaleMode): Offer | undefined {
  const o = v.sale?.[mode];
  const min = Math.max(1, Math.floor(o?.min ?? 1));
  const max = Math.max(min, Math.min(MAX_QTY, Math.floor(o?.max ?? MAX_QTY)));
  const base = { mode, id: cartVariantId(v.id, mode), variantId: v.id, min, max };
  if (mode === 'unite') return { ...base, label: v.label, price: v.price };
  if (!o?.price || !(o.price > 0)) return undefined;
  if (mode === 'carton') return { ...base, label: `${v.label} · Carton${o.units ? ` de ${o.units}` : ''}`, price: o.price, units: o.units };
  return { ...base, label: `${v.label} · Prix de gros`, price: o.price };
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
