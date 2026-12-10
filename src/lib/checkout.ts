// Devis serveur d'un panier : prix du catalogue (prix pro pour les comptes validés, ou prix
// du type de prix choisi, ex. crédit), code promo, frais de livraison. Utilisé par le panier, la page de commande et
// l'enregistrement des commandes : un seul calcul fait foi.
import type { ProductVariant } from '../db/schema';
import { canBuyOnline, getCatalog, unitPriceFor } from './catalog';
import { canUsePriceType, listPriceTypes, typedPrice } from './price-types';
import { computeTotals } from './pricing';
import { checkPromo } from './promotions';
import { clampQuantity, MAX_GROS_QTY, MAX_QTY, offerFor, parseCartVariantId, tierPrice } from './sale-modes';
import { activeZones, commerceOf, getSettings } from './settings';
import { currencyOf, DEFAULT_COUNTRY, type CountryCode } from './countries';

export const MAX_LINES = 100;
export { MAX_QTY };

export type QuotedLine = {
  sku: string;
  productId: string;
  variantId: string;
  name: string;
  productName: string;
  variantLabel: string;
  slug: string;
  color: string;
  /** Marque (regroupement des lignes dans le panier). */
  brandName: string;
  image: string | null;
  unitPrice: number;
  publicPrice: number;
  quantity: number;
  /** Quantités autorisées pour ce format dans ce mode (unité, gros). */
  min: number;
  max: number;
};

export function isValidatedPro(user: { accountType?: string | null; proStatus?: string | null } | null | undefined) {
  return !!user && user.accountType === 'pro' && user.proStatus === 'valide';
}

export async function quote(input: {
  items: unknown;
  zoneId?: unknown;
  promoCode?: unknown;
  /** Type de prix choisi à la commande (identifiant) ; vide : prix normal. */
  priceType?: unknown;
  user?: { accountType?: string | null; proStatus?: string | null } | null;
  /** Pays de la boutique : produits, prix, monnaie, livraison (Togo par défaut). */
  country?: CountryCode;
}) {
  const country = input.country ?? DEFAULT_COUNTRY;
  const currency = currencyOf(country);
  const [{ products, categoryOf, brandOf }, settings, allPriceTypes] = await Promise.all([getCatalog({ country }), getSettings(), listPriceTypes()]);
  const commerce = commerceOf(settings, country);
  const byId = new Map(products.map((p) => [p.id, p]));
  const pro = isValidatedPro(input.user);
  const lines: QuotedLine[] = [];
  const variants: ProductVariant[] = [];
  const problems: string[] = [];
  let invalid = false;

  // Pièces déjà prises dans le stock de chaque format par les lignes précédentes (unité et gros du même format).
  const usedPieces = new Map<string, number>();
  for (const entry of Array.isArray(input.items) ? input.items.slice(0, MAX_LINES) : []) {
    const product = byId.get(String(entry?.productId));
    // Identifiant au panier : format, mode de vente et unité de gros (« 25kg », « 25kg@gros », « 33cl@gros~carton »).
    const ref = parseCartVariantId(String(entry?.variantId ?? ''));
    const variant = ref ? product?.data.variants.find((v) => v.id === ref.variantId) : undefined;
    const offer = variant && ref ? offerFor(variant, ref.mode, ref.unit) : undefined;
    let quantity = Math.floor(Number(entry?.quantity));
    // À l'unité : 999 au plus par ligne ; en gros : pas de limite propre (seulement « Jusqu'à » du dernier palier).
    if (!product || !variant || !offer || !(quantity >= 1 && quantity <= (ref?.mode === 'gros' ? MAX_GROS_QTY : MAX_QTY))) {
      invalid = true;
      problems.push('Un article du panier n’existe plus et a été retiré.');
      continue;
    }
    if (!canBuyOnline(product)) {
      problems.push(`« ${product.data.name} » ne peut plus être commandé en ligne et a été retiré.`);
      continue;
    }
    if (lines.some((l) => l.productId === product.id && l.variantId === offer.id)) continue;
    if (quantity < offer.min || quantity > offer.max) {
      quantity = clampQuantity(quantity, offer);
      problems.push(`« ${product.data.name} – ${offer.label} » : quantité ajustée à ${quantity} (autorisé : ${offer.min} à ${offer.max}).`);
    }
    // Stock du format, en pièces (communiqué par AfriGes, déduit des commandes du site) ; un carton de 24
    // compte pour 24 pièces. « Sur commande » ou stock inconnu : pas de limite.
    const available = product.data.status === 'sur-commande' ? null : (variant.stock ?? (product.data.variants.length === 1 ? product.data.stock : null));
    if (available !== null && available !== undefined) {
      const perUnit = offer.perUnit ?? 1;
      const key = `${product.id}|${variant.id}`;
      const left = available - (usedPieces.get(key) ?? 0);
      const maxQty = Math.min(offer.max, Math.floor(left / perUnit));
      if (maxQty < offer.min) {
        problems.push(`« ${product.data.name} – ${offer.label} » : plus assez de stock, retiré du panier.`);
        continue;
      }
      if (quantity > maxQty) {
        quantity = maxQty;
        problems.push(`« ${product.data.name} – ${offer.label} » : plus que ${maxQty} disponible${maxQty > 1 ? 's' : ''}, quantité ajustée.`);
      }
      usedPieces.set(key, (usedPieces.get(key) ?? 0) + quantity * perUnit);
    }
    const unit = offer.mode === 'unite';
    lines.push({
      sku: unit ? `${product.data.sku}-${variant.id}` : `${product.data.sku}-${variant.id}-GROS${offer.unitKey && offer.unitKey !== 'piece' ? `-${offer.unitKey.toUpperCase()}` : ''}`,
      productId: product.id,
      variantId: offer.id,
      name: `${product.data.name} – ${offer.label}`,
      productName: product.data.name,
      variantLabel: offer.label,
      slug: product.slug,
      color: categoryOf(product).data.color,
      brandName: brandOf(product).data.name,
      image: product.data.images[0]?.id ?? null,
      // Prix pro et types de prix (crédit…) ne concernent que la vente à l'unité.
      // En gros : prix du palier atteint par la quantité.
      unitPrice: unit ? unitPriceFor(variant, pro) : tierPrice(offer, quantity),
      publicPrice: unit ? offer.price : tierPrice(offer, quantity),
      quantity,
      min: offer.min,
      max: offer.max,
    });
    variants.push(unit ? variant : { ...variant, prices: undefined });
  }

  // Types de prix proposés : ouverts à ce visiteur, et dont tous les articles du panier ont un prix.
  const viewer = { loggedIn: !!input.user, pro };
  const priceTypes = lines.length
    ? allPriceTypes.filter((t) => canUsePriceType(t, viewer) && variants.every((v) => typedPrice(v, t.id) !== undefined))
    : [];
  const wanted = typeof input.priceType === 'string' ? input.priceType : '';
  const priceType = wanted ? (priceTypes.find((t) => t.id === wanted) ?? null) : null;
  // Type demandé mais plus disponible (panier modifié, type désactivé…) : le client doit le revoir.
  const priceTypeUnavailable = !!wanted && !priceType;
  if (priceType) lines.forEach((line, i) => (line.unitPrice = typedPrice(variants[i], priceType.id)!));

  const subtotal = lines.reduce((s, l) => s + l.unitPrice * l.quantity, 0);
  // Code promo : accepté seulement dans les pays de sa monnaie (et de sa liste de pays).
  const promoCheck = await checkPromo(input.promoCode, subtotal, country);
  const zones = activeZones(settings, country);
  const zone = zones.find((z) => z.id === input.zoneId);
  const totals = computeTotals(lines, {
    zone,
    freeThreshold: commerce.delivery.freeThreshold,
    promo: promoCheck?.ok ? promoCheck.rule : null,
  });

  return {
    country,
    currency,
    lines,
    problems,
    /** Au moins une ligne était inconnue ou mal formée (≠ simplement retirée de la vente). */
    invalid,
    pro,
    priceTypes: priceTypes.map(({ id, label, description, validation }) => ({ id, label, description, validation })),
    priceType: priceType ? { id: priceType.id, label: priceType.label, validation: priceType.validation } : null,
    priceTypeUnavailable,
    zone,
    totals,
    freeThreshold: commerce.delivery.freeThreshold,
    promo: promoCheck
      ? promoCheck.ok
        ? { code: promoCheck.rule.code, applied: true, message: promoCheck.description || `Code ${promoCheck.rule.code} appliqué.` }
        : { code: null, applied: false, message: promoCheck.message }
      : null,
  };
}

export type Quote = Awaited<ReturnType<typeof quote>>;
