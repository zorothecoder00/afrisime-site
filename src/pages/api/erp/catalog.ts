// Webhook ERP → site (§12, flux 5) : mise à jour des prix, statuts et stocks par SKU.
//
//   POST /api/erp/catalog
//   Authorization: Bearer <ERP_WEBHOOK_SECRET>
//   { "items": [
//       { "sku": "AFS-CER-001", "status": "disponible", "stock": 120 },
//       { "sku": "AFS-CER-001-25kg", "price": 22500, "proPrice": 21000 },
//       { "erpRef": "PRD-000001", "price": 22500, "stock": 40 }
//   ] }
//
// « sku » est la référence produit (statut, stock) ou la référence d'un format
// (produit + « - » + identifiant du format, comme dans les commandes) pour ses prix.
// « erpRef » est la référence AfriGes portée par un ou plusieurs formats (colonne « Réf. AfriGes »
// de la fiche produit) : prix à l'unité du Togo et stock du format ; le stock du produit devient la
// somme des stocks de ses formats. Carton, gros, min / max, prix pro, types de prix et prix du
// Bénin et du Ghana restent gérés sur le site.
// Stock à 0 sans statut précisé : un produit disponible passe « temporairement indisponible ».
import type { APIRoute } from 'astro';
import { eq } from 'drizzle-orm';
import { products } from '../../../db/schema';
import { audit } from '../../../lib/audit';
import { invalidateCatalog } from '../../../lib/catalog';
import { pendingPieces } from '../../../lib/stock';
import { PRODUCT_STATUSES } from '../../../lib/catalog-admin';
import { db } from '../../../lib/db';
import { erpWebhookConfigured, isErpAuthorized } from '../../../lib/erp-auth';
import { json, rateLimit } from '../../../lib/server';

const MAX_ITEMS = 500;
const price = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : undefined);

export const POST: APIRoute = async ({ request, clientAddress }) => {
  if (!erpWebhookConfigured()) return json({ error: 'Webhook non configuré.' }, 503);
  if (!(await rateLimit(`erp-catalog:${clientAddress}`, 60))) return json({ error: 'Trop de requêtes.' }, 429);
  if (!isErpAuthorized(request)) return json({ error: 'Non autorisé.' }, 401);

  let body: { items?: unknown };
  try {
    body = await request.json();
  } catch {
    return json({ error: 'JSON invalide.' }, 400);
  }
  if (!Array.isArray(body.items) || body.items.length > MAX_ITEMS) return json({ error: `« items » : tableau de ${MAX_ITEMS} éléments au plus.` }, 422);

  const [all, pending] = await Promise.all([
    db.select({ id: products.id, sku: products.sku, status: products.status, variants: products.variants }).from(products),
    pendingPieces(),
  ]);
  const bySku = new Map(all.map((p) => [p.sku, p]));
  const changed = new Map<string, Partial<typeof products.$inferInsert>>();
  const unknown: string[] = [];

  /** Statut suivant le stock, sauf statut explicite (sur commande, devis…). */
  const statusForStock = (current: string, stock: number) =>
    stock === 0 && current === 'disponible' ? 'indisponible' : stock > 0 && current === 'indisponible' ? 'disponible' : undefined;

  for (const item of body.items as Record<string, unknown>[]) {
    if (typeof item?.erpRef === 'string' && item.erpRef.trim()) {
      const ref = item.erpRef.trim().toUpperCase();
      const targets = all.filter((p) => p.variants.some((v) => v.erpRef === ref));
      if (!targets.length) {
        unknown.push(ref);
        continue;
      }
      for (const product of targets) {
        const patch = changed.get(product.id) ?? {};
        const variants = (patch.variants ?? product.variants).map((v) => {
          if (v.erpRef !== ref) return v;
          const next = { ...v };
          const p = price(item.price);
          if (p !== undefined && p > 0) {
            next.price = p;
            // Prix barré et prix pro restent cohérents avec le nouveau prix.
            if (next.compareAtPrice !== undefined && next.compareAtPrice <= p) delete next.compareAtPrice;
            if (next.proPrice !== undefined && next.proPrice >= p) delete next.proPrice;
          }
          // Stock AfriGes moins les commandes du site confirmées mais pas encore expédiées (pas encore sorties du dépôt).
          if (typeof item.stock === 'number' && Number.isFinite(item.stock) && item.stock >= 0) next.stock = Math.max(0, Math.floor(item.stock) - (pending.get(`${product.id}|${v.id}`) ?? 0));
          return next;
        });
        patch.variants = variants;
        const stocks = variants.filter((v) => v.stock !== undefined).map((v) => v.stock!);
        if (stocks.length) {
          patch.stock = stocks.reduce((a, b) => a + b, 0);
          const status = statusForStock(patch.status ?? product.status, patch.stock);
          if (status) patch.status = status;
        }
        changed.set(product.id, patch);
      }
      continue;
    }

    const sku = String(item?.sku ?? '');
    let product = bySku.get(sku);
    let variantId: string | undefined;
    if (!product) {
      // Référence de format : le produit dont le SKU est le plus long préfixe.
      const parent = [...bySku.keys()].filter((s) => sku.startsWith(`${s}-`)).sort((a, b) => b.length - a.length)[0];
      product = parent ? bySku.get(parent) : undefined;
      variantId = parent ? sku.slice(parent.length + 1) : undefined;
    }
    if (!product) {
      unknown.push(sku);
      continue;
    }
    const patch = changed.get(product.id) ?? {};
    const currentStatus = patch.status ?? product.status;
    if (variantId) {
      const variants = (patch.variants ?? product.variants).map((v) => ({ ...v }));
      const variant = variants.find((v) => v.id === variantId);
      if (!variant) {
        unknown.push(sku);
        continue;
      }
      if (price(item.price) !== undefined) variant.price = price(item.price)!;
      if (item.compareAtPrice === null) delete variant.compareAtPrice;
      else if (price(item.compareAtPrice) !== undefined) variant.compareAtPrice = price(item.compareAtPrice);
      if (item.proPrice === null) delete variant.proPrice;
      else if (price(item.proPrice) !== undefined) variant.proPrice = price(item.proPrice);
      patch.variants = variants;
    }
    if (typeof item.stock === 'number' && Number.isInteger(item.stock) && item.stock >= 0) {
      // Comme pour erpRef : moins les commandes du site réservées mais pas encore sorties du dépôt
      // (du format visé, sinon de tous les formats du produit).
      const reserved = [...pending.entries()]
        .filter(([key]) => (variantId ? key === `${product!.id}|${variantId}` : key.startsWith(`${product!.id}|`)))
        .reduce((sum, [, pieces]) => sum + pieces, 0);
      const stock = Math.max(0, item.stock - reserved);
      if (variantId) {
        // Stock d'un format : porté par le format, le produit en fait la somme.
        const variants = patch.variants!.map((v) => (v.id === variantId ? { ...v, stock } : v));
        patch.variants = variants;
        patch.stock = variants.filter((v) => v.stock !== undefined).reduce((sum, v) => sum + v.stock!, 0);
      } else patch.stock = stock;
      const status = item.status ? undefined : statusForStock(currentStatus, patch.stock);
      if (status) patch.status = status;
    }
    if (typeof item.status === 'string' && (PRODUCT_STATUSES as readonly string[]).includes(item.status)) {
      patch.status = item.status as (typeof PRODUCT_STATUSES)[number];
    }
    changed.set(product.id, patch);
  }

  for (const [id, patch] of changed) await db.update(products).set(patch).where(eq(products.id, id));
  if (changed.size) {
    invalidateCatalog();
    await audit({ action: 'catalogue-maj-erp', details: { produits: changed.size, inconnus: unknown.length }, ipAddress: clientAddress });
  }
  return json({ ok: true, updated: changed.size, unknown });
};
