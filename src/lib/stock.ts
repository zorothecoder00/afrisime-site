// Stock des formats sur le site (en pièces) : communiqué chaque heure par AfriGes (ProductVariant.stock,
// /api/erp/catalog), puis tenu à jour par les commandes du site en attendant la synchro suivante :
//   - commande enregistrée (à payer, à valider ou confirmée) : son stock est déduit dans la même
//     transaction, produits verrouillés ; s'il ne suffit plus, la commande est refusée (StockError) :
//     deux clients ne peuvent pas acheter la dernière pièce (orders.stockReservedAt) ;
//   - commande annulée avant expédition (dont impayée, annulée par la tâche planifiée) : il est rendu ;
//   - synchro AfriGes : le stock reçu moins les commandes du site pas encore expédiées (AfriGes ne
//     sort la marchandise qu'à la validation du bon de sortie, c'est-à-dire à l'expédition).
// Un carton de 24 compte pour 24 pièces. Un format sans stock connu n'est pas limité.
import { and, asc, eq, inArray, isNotNull } from 'drizzle-orm';
import { orderLines, orders, products } from '../db/schema';
import { invalidateCatalog } from './catalog';
import { db } from './db';
import { offerFor, parseCartVariantId } from './sale-modes';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type ProductRow = typeof products.$inferSelect;

/** Statuts où une commande n'est pas encore sortie du dépôt (stock réservé, pas encore déduit dans AfriGes). */
export const PENDING_STOCK_STATUSES = ['en-attente-paiement', 'a-valider', 'confirmee', 'en-preparation'] as const;

/** Stock insuffisant au moment d'enregistrer la commande : `items` nomme les articles concernés. */
export class StockError extends Error {
  constructor(readonly items: string[]) {
    super(`Stock insuffisant : ${items.join(', ')}`);
  }
}

/** Pièces d'une ligne de commande : quantité × pièces par unité vendue (carton de 24…). */
function piecesOf(product: Pick<ProductRow, 'variants'>, lineVariantId: string, quantity: number) {
  const ref = parseCartVariantId(lineVariantId);
  const variant = ref ? product.variants.find((v) => v.id === ref.variantId) : undefined;
  if (!ref || !variant) return null;
  const perUnit = ref.mode === 'gros' ? (offerFor(variant, 'gros', ref.unit)?.perUnit ?? 1) : 1;
  return { variantId: variant.id, pieces: quantity * perUnit };
}

/** Ajoute `delta` pièces (négatif : déduit) au stock d'un format, puis recalcule le stock et le statut du produit. */
function applyDelta(product: ProductRow, variantId: string, delta: number): Partial<ProductRow> | null {
  const variants = product.variants.map((v) => ({ ...v }));
  const variant = variants.find((v) => v.id === variantId);
  if (!variant) return null;
  if (variant.stock !== undefined) {
    variant.stock = Math.max(0, variant.stock + delta);
    const stocks = variants.filter((v) => v.stock !== undefined).map((v) => v.stock!);
    const stock = stocks.reduce((a, b) => a + b, 0);
    return { variants, stock, status: nextStatus(product.status, stock) };
  }
  // Stock saisi sur le produit (un seul format) : déduit au niveau du produit.
  if (product.stock !== null && product.variants.length === 1) {
    const stock = Math.max(0, product.stock + delta);
    return { stock, status: nextStatus(product.status, stock) };
  }
  return null;
}

function nextStatus(current: ProductRow['status'], stock: number): ProductRow['status'] {
  if (stock === 0 && current === 'disponible') return 'indisponible';
  if (stock > 0 && current === 'indisponible') return 'disponible';
  return current;
}

/** Pièces disponibles pour un format (même règle que le devis, src/lib/checkout.ts) ; null : pas de limite. */
function availablePieces(product: ProductRow, variantId: string): number | null {
  if (product.status === 'sur-commande') return null;
  const variant = product.variants.find((v) => v.id === variantId);
  if (variant?.stock !== undefined) return variant.stock;
  return product.variants.length === 1 ? product.stock : null;
}

/**
 * Déduit (sign = -1) ou rend (+1) le stock des lignes d'une commande. Avec `strict`, refuse
 * (StockError) si une ligne demande plus que le stock restant, au lieu de le ramener à 0.
 */
async function moveStock(tx: Tx, orderId: string, sign: -1 | 1, strict = false) {
  const lines = await tx.select().from(orderLines).where(eq(orderLines.orderId, orderId));
  const ids = [...new Set(lines.map((l) => l.productId))];
  if (!ids.length) return;
  // Verrou des produits concernés, toujours dans le même ordre (pas d'interblocage entre deux
  // commandes) : deux commandes simultanées ne lisent pas le même stock.
  const rows = await tx.select().from(products).where(inArray(products.id, ids)).orderBy(asc(products.id)).for('update');
  const missing: string[] = [];
  for (const row of rows) {
    let product = row;
    for (const line of lines.filter((l) => l.productId === row.id)) {
      const p = piecesOf(product, line.variantId, line.quantity);
      if (!p) continue;
      const available = strict && sign < 0 ? availablePieces(product, p.variantId) : null;
      if (available !== null && available < p.pieces) {
        missing.push(line.name);
        continue;
      }
      const patch = applyDelta(product, p.variantId, sign * p.pieces);
      if (patch) product = { ...product, ...patch };
    }
    if (product !== row) await tx.update(products).set({ variants: product.variants, stock: product.stock, status: product.status }).where(eq(products.id, row.id));
  }
  if (missing.length) throw new StockError(missing);
}

/**
 * Nouvelle commande, dans la transaction qui l'enregistre : son stock est déduit, ou la
 * transaction est annulée (StockError) si un article n'est plus disponible en quantité suffisante.
 */
export async function reserveStockForNewOrder(tx: Tx, orderId: string) {
  await moveStock(tx, orderId, -1, true);
  await tx.update(orders).set({ stockReservedAt: new Date() }).where(eq(orders.id, orderId));
}

/** Commande dont le stock n'a pas encore été réservé (passée avant la réservation à l'enregistrement) : déduit une seule fois. */
export async function reserveStock(orderId: string) {
  const done = await db.transaction(async (tx) => {
    const [order] = await tx.select({ status: orders.status, reserved: orders.stockReservedAt }).from(orders).where(eq(orders.id, orderId)).for('update');
    if (!order || order.reserved || !(PENDING_STOCK_STATUSES as readonly string[]).includes(order.status)) return false;
    await moveStock(tx, orderId, -1);
    await tx.update(orders).set({ stockReservedAt: new Date() }).where(eq(orders.id, orderId));
    return true;
  });
  if (done) invalidateCatalog();
}

/** Commande annulée (avant expédition) : le stock réservé est rendu. */
export async function releaseStock(orderId: string) {
  const done = await db.transaction(async (tx) => {
    const [order] = await tx.select({ status: orders.status, reserved: orders.stockReservedAt }).from(orders).where(eq(orders.id, orderId)).for('update');
    if (!order?.reserved || order.status !== 'annulee') return false;
    await moveStock(tx, orderId, 1);
    await tx.update(orders).set({ stockReservedAt: null }).where(eq(orders.id, orderId));
    return true;
  });
  if (done) invalidateCatalog();
}

/** Après un changement de statut : réserver (confirmée, en préparation) ou rendre (annulée) le stock. */
export async function syncStockForOrder(orderId: string, status: string) {
  if ((PENDING_STOCK_STATUSES as readonly string[]).includes(status)) await reserveStock(orderId);
  else if (status === 'annulee') await releaseStock(orderId);
}

/**
 * Pièces des commandes du site confirmées mais pas encore expédiées, par produit et format : à retirer
 * du stock envoyé par AfriGes, qui ne les a pas encore sorties.
 */
export async function pendingPieces(): Promise<Map<string, number>> {
  const rows = await db
    .select({ productId: orderLines.productId, variantId: orderLines.variantId, quantity: orderLines.quantity, variants: products.variants })
    .from(orderLines)
    .innerJoin(orders, eq(orders.id, orderLines.orderId))
    .innerJoin(products, eq(products.id, orderLines.productId))
    .where(and(isNotNull(orders.stockReservedAt), inArray(orders.status, [...PENDING_STOCK_STATUSES])));
  const map = new Map<string, number>();
  for (const r of rows) {
    const p = piecesOf({ variants: r.variants }, r.variantId, r.quantity);
    if (!p) continue;
    const key = `${r.productId}|${p.variantId}`;
    map.set(key, (map.get(key) ?? 0) + p.pieces);
  }
  return map;
}
