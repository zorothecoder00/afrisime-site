// Modes de vente d'un format : à l'unité (prix du format) ou en gros, avec une grille de paliers.
// Chaque palier : à partir de (min) – unité vendue (pièce, carton, sac…) qui contient N pièces –
// jusqu'à (max, facultatif) – prix d'une unité – équivalent (texte libre : « 1 palette »,
// « demi-conteneur »…). Les quantités d'un palier se comptent dans son unité. Exemple, une canette :
// de 1 à 9 cartons de 24 pièces : 7 800 FCFA le carton ; dès 10 cartons : 7 200 FCFA le carton.
// Réglé dans la fiche produit du back-office (ProductVariant.sale). Le client choisit le mode, puis
// en gros l'unité (pièce, carton…) et la quantité ; le prix est celui du palier atteint.
//
// Au panier et dans les commandes, mode et unité sont portés par l'identifiant du format :
// « 25kg » (unité), « 25kg@gros~carton » (gros, au carton). Le serveur relit toujours prix, paliers
// et quantités dans le catalogue (src/lib/checkout.ts). Un ancien article « carton » est écarté.
// Module sans dépendance serveur : utilisé aussi par les scripts du navigateur.
import type { ProductVariant } from '../db/schema';

export const SALE_MODES = ['unite', 'gros'] as const;
export type SaleMode = (typeof SALE_MODES)[number];

export const SALE_MODE_LABELS: Record<SaleMode, string> = { unite: 'Unité', gros: 'Gros' };
/** « Pas de vente à l'unité », « Pas de vente en gros ». */
export const SALE_MODE_IN: Record<SaleMode, string> = { unite: 'à l’unité', gros: 'en gros' };

/** Quantité maximale par ligne à l'unité. */
export const MAX_QTY = 999;
/** En gros : pas de limite propre (seulement « Jusqu'à » du dernier palier, s'il est rempli) ; garde-fou technique. */
export const MAX_GROS_QTY = 10_000_000;

/** Palier de prix de gros. */
export type PriceTier = {
  /** À partir de (quantité dans l'unité du palier). */
  min: number;
  /** Jusqu'à (facultatif : sinon jusqu'au palier suivant de la même unité). */
  max?: number;
  /** Prix d'une unité (d'un carton, d'un sac, d'une pièce…). */
  price: number;
  /** Unité vendue : « pièce », « carton », « sac »… */
  unit: string;
  /** Nombre de pièces dans une unité (1 pour une pièce). */
  perUnit: number;
  /** Équivalent affiché au client (« 1 palette », « demi-conteneur »…). */
  equivalent?: string;
};

export type SaleOption = {
  /** Paliers de prix de gros (prix du Bénin et du Ghana par palier). */
  tiers?: (Partial<PriceTier> & { min: number; price: number; byCountry?: Partial<Record<'BJ' | 'GH', number>> })[];
  /** Ancien prix de gros unique (avant les paliers) : lu comme un palier à la pièce dès `min`. */
  price?: number;
  /** Quantité minimale par commande (unité ; ancien gros). */
  min?: number;
  /** Quantité maximale par commande (unité ; ancien gros). */
  max?: number;
};

/** Ce qu'un client peut acheter : un format dans un mode (et en gros, une unité), avec son prix et ses quantités. */
export type Offer = {
  mode: SaleMode;
  /** Identifiant au panier : « 25kg », « 25kg@gros~carton ». */
  id: string;
  variantId: string;
  label: string;
  /** Prix d'une unité ; en gros, celui du premier palier de l'unité. */
  price: number;
  min: number;
  max: number;
  /** En gros : unité vendue (clé, nom, pièces par unité) et ses paliers. */
  unitKey?: string;
  unitName?: string;
  perUnit?: number;
  tiers?: PriceTier[];
};

export function isSaleMode(value: unknown): value is SaleMode {
  return typeof value === 'string' && (SALE_MODES as readonly string[]).includes(value);
}

/** Clé d'une unité (« Carton » → « carton », « pièce » → « piece »). */
export function unitKey(name: string) {
  return (
    name
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 30) || 'piece'
  );
}

export function cartVariantId(variantId: string, mode: SaleMode, unit?: string) {
  return mode === 'unite' ? variantId : `${variantId}@${mode}${unit ? `~${unit}` : ''}`;
}

/** « 25kg@gros~carton » → { variantId: '25kg', mode: 'gros', unit: 'carton' } ; mode inconnu (ex. ancien « carton ») → null. */
export function parseCartVariantId(id: string): { variantId: string; mode: SaleMode; unit?: string } | null {
  const [variantId, rest = 'unite', extra] = id.split('@');
  const [mode, unit] = rest.split('~');
  return isSaleMode(mode) && extra === undefined ? { variantId, mode, ...(unit ? { unit } : {}) } : null;
}

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Nom d'une unité pour le client : « Pièce », « Carton de 24 pièces ». */
export function unitLabel(t: Pick<PriceTier, 'unit' | 'perUnit'>) {
  return `${capitalize(t.unit)}${t.perUnit > 1 ? ` de ${t.perUnit} pièces` : ''}`;
}

/** Paliers de gros d'un format, normalisés ; reprend l'ancien prix de gros unique (à la pièce). */
export function grosTiers(o: SaleOption | undefined): PriceTier[] {
  if (!o) return [];
  if (o.tiers?.length) {
    return o.tiers
      .filter((t) => t.min >= 1 && t.price > 0)
      .map((t) => ({
        min: Math.floor(t.min),
        ...(t.max ? { max: Math.floor(t.max) } : {}),
        price: t.price,
        unit: t.unit?.trim() || 'pièce',
        perUnit: Math.max(1, Math.floor(t.perUnit ?? 1)),
        ...(t.equivalent ? { equivalent: t.equivalent } : {}),
      }))
      .sort((a, b) => a.perUnit - b.perUnit || a.min - b.min);
  }
  return o.price && o.price > 0 ? [{ min: Math.max(1, Math.floor(o.min ?? 1)), ...(o.max ? { max: o.max } : {}), price: o.price, unit: 'pièce', perUnit: 1 }] : [];
}

/** Offres de gros d'un format : une par unité vendue (pièce, carton…), avec ses paliers. */
function grosOffers(v: ProductVariant): Offer[] {
  const byUnit = new Map<string, PriceTier[]>();
  for (const t of grosTiers(v.sale?.gros)) {
    const key = unitKey(t.unit);
    byUnit.set(key, [...(byUnit.get(key) ?? []), t]);
  }
  // La première unité garde l'identifiant et le libellé d'avant (« 25kg@gros », « … · Prix de gros »).
  return [...byUnit.entries()].map(([key, tiers], index) => {
    const min = tiers[0].min;
    const last = tiers[tiers.length - 1];
    const max = Math.max(min, Math.min(MAX_GROS_QTY, last.max ?? MAX_GROS_QTY));
    return {
      mode: 'gros' as const,
      id: cartVariantId(v.id, 'gros', index === 0 ? undefined : key),
      variantId: v.id,
      label: tiers[0].perUnit > 1 ? `${v.label} · ${unitLabel(tiers[0])}` : `${v.label} · Prix de gros`,
      price: tiers[0].price,
      min,
      max,
      unitKey: key,
      unitName: tiers[0].unit,
      perUnit: tiers[0].perUnit,
      tiers,
    };
  });
}

/** Prix d'une unité pour une quantité : celui du dernier palier atteint (sinon le prix de l'offre). */
export function tierPrice(offer: Pick<Offer, 'price' | 'tiers'>, quantity: number): number {
  let price = offer.price;
  for (const t of offer.tiers ?? []) if (quantity >= t.min) price = t.price;
  return price;
}

/** Prix d'une pièce (pour comparer des unités différentes). */
export const piecePrice = (t: Pick<PriceTier, 'price' | 'perUnit'>) => Math.round(t.price / Math.max(1, t.perUnit));

/** Offre d'un format dans un mode (en gros : l'unité demandée, sinon la première) ; undefined s'il n'est pas vendu ainsi. */
export function offerFor(v: ProductVariant, mode: SaleMode, unit?: string): Offer | undefined {
  if (mode === 'unite') {
    const o = v.sale?.unite;
    const min = Math.max(1, Math.floor(o?.min ?? 1));
    const max = Math.max(min, Math.min(MAX_QTY, Math.floor(o?.max ?? MAX_QTY)));
    return { mode, id: cartVariantId(v.id, mode), variantId: v.id, min, max, label: v.label, price: v.price };
  }
  const offers = grosOffers(v);
  return unit ? offers.find((o) => o.unitKey === unit) : offers[0];
}

/** Toutes les offres d'un produit : l'unité de chaque format, puis chaque unité de gros. */
export function allOffers(variants: ProductVariant[]): Offer[] {
  return [...variants.flatMap((v) => offerFor(v, 'unite') ?? []), ...variants.flatMap(grosOffers)];
}

/** Offres de gros de tous les formats (une par unité). */
export const grosOffersOf = (variants: ProductVariant[]) => variants.flatMap(grosOffers);

/** Modes proposés par au moins un format du produit (l'unité l'est toujours). */
export function productModes(variants: ProductVariant[]): SaleMode[] {
  return SALE_MODES.filter((mode) => variants.some((v) => offerFor(v, mode)));
}

export function clampQuantity(quantity: number, offer: Pick<Offer, 'min' | 'max'>) {
  return Math.min(offer.max, Math.max(offer.min, Math.floor(quantity) || offer.min));
}
