// Enregistrement et lecture des commandes en base.
import { and, asc, count, desc, eq, ilike, inArray, isNull, notInArray, or, sql, type SQL } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { timingSafeEqual } from 'node:crypto';
import { orderEvents, orderLines, orders, products, user } from '../db/schema';
import { db } from './db';
import { cancelOrderInErp, sendOrderToErp, type Order } from './integrations';
import { notifyOrderStatus } from './notifications';
import { consumePromo } from './promotions';
import { reserveStockForNewOrder, syncStockForOrder } from './stock';
import { offerFor, parseCartVariantId } from './sale-modes';

type OrderRow = typeof orders.$inferSelect;
type LineRow = typeof orderLines.$inferSelect;
export type OrderStatus = OrderRow['status'];
export type OrderEventSource = 'site' | 'back-office' | 'erp' | 'paiement' | 'client';

export class PromoLimitError extends Error {}

export function toOrder(row: OrderRow, lines: LineRow[]): Order {
  return {
    number: row.number,
    status: row.status,
    customer: row.customer,
    lines: lines.map(({ sku, productId, variantId, name, unitPrice, quantity }) => ({ sku, productId, variantId, name, unitPrice, quantity })),
    deliveryZone: row.deliveryZone,
    paymentMethod: row.paymentMethod,
    priceType: row.priceType ? { id: row.priceType, label: row.priceTypeLabel ?? row.priceType } : null,
    totals: { subtotal: row.subtotal, discount: row.discount, delivery: row.delivery, total: row.total },
    country: row.country,
    currency: row.currency,
    createdAt: row.createdAt.toISOString(),
    paidAt: row.paidAt?.toISOString() ?? null,
  };
}

async function withLines(rows: OrderRow[]): Promise<Order[]> {
  if (!rows.length) return [];
  const lines = await db
    .select()
    .from(orderLines)
    .where(inArray(orderLines.orderId, rows.map((r) => r.id)))
    .orderBy(asc(orderLines.id));
  return rows.map((row) => toOrder(row, lines.filter((l) => l.orderId === row.id)));
}

export async function findOrderByIdempotencyKey(key: string) {
  const rows = await db.select().from(orders).where(eq(orders.idempotencyKey, key)).limit(1);
  if (!rows[0]) return undefined;
  return { order: (await withLines(rows))[0], accessToken: rows[0].accessToken };
}

export function newAccessToken() {
  return Buffer.from(crypto.getRandomValues(new Uint8Array(24))).toString('base64url');
}

/**
 * Enregistre la commande. Si la même clé d'idempotence a déjà été utilisée
 * (double clic, requêtes simultanées), renvoie la commande existante sans en créer une autre.
 * Lève PromoLimitError si le code promo a atteint sa limite entre-temps, StockError si un article
 * n'est plus disponible en quantité suffisante (rien n'est alors enregistré).
 */
export async function saveOrder(order: Order, idempotencyKey: string, userId: string | null, promoCode: string | null) {
  const accessToken = newAccessToken();
  const created = await db.transaction(async (tx) => {
    const [row] = await tx
      .insert(orders)
      .values({
        id: crypto.randomUUID(),
        number: order.number,
        idempotencyKey,
        accessToken,
        userId,
        status: order.status,
        customer: order.customer,
        deliveryZone: order.deliveryZone,
        paymentMethod: order.paymentMethod,
        priceType: order.priceType?.id ?? null,
        priceTypeLabel: order.priceType?.label ?? null,
        promoCode,
        ...order.totals,
        country: order.country ?? 'TG',
        currency: order.currency ?? 'XOF',
        createdAt: new Date(order.createdAt),
      })
      .onConflictDoNothing({ target: orders.idempotencyKey })
      .returning({ id: orders.id });
    if (!row) return false;
    if (promoCode && !(await consumePromo(tx, promoCode))) throw new PromoLimitError();
    await tx.insert(orderLines).values(order.lines.map((line) => ({ ...line, orderId: row.id })));
    // Stock réservé dans la même transaction : StockError annule tout si un article vient de partir.
    await reserveStockForNewOrder(tx, row.id);
    await addSales(tx, row.id, 1);
    await tx.insert(orderEvents).values({ orderId: row.id, status: order.status, source: 'site', note: 'Commande passée sur le site' });
    return true;
  });
  if (created) return { order, accessToken, created };
  const existing = (await findOrderByIdempotencyKey(idempotencyKey))!;
  return { ...existing, created };
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * Ventes des produits (« N vendus », products.sold) : +quantité à l'enregistrement d'une commande,
 * −quantité à son annulation, dans la même transaction. Le catalogue lit ce compteur au lieu de
 * recompter toutes les lignes de commande.
 */
async function addSales(tx: Tx, orderId: string, sign: 1 | -1) {
  const rows = await tx
    .select({ productId: orderLines.productId, quantity: sql<number>`sum(${orderLines.quantity})`.mapWith(Number) })
    .from(orderLines)
    .where(eq(orderLines.orderId, orderId))
    .groupBy(orderLines.productId);
  for (const r of rows) {
    await tx
      .update(products)
      .set({ sold: sql`greatest(0, ${products.sold} + ${sign * r.quantity})` })
      .where(eq(products.id, r.productId));
  }
}

export async function markOrderSynced(number: string) {
  await db.update(orders).set({ erpSyncedAt: new Date() }).where(eq(orders.number, number));
}

/** Commandes pas encore dues : ni transmises à l'ERP, ni comptées comme à préparer. */
export const NOT_DUE_STATUSES: OrderStatus[] = ['en-attente-paiement', 'a-valider', 'annulee'];

/**
 * Transmet à l'ERP une commande confirmée (payée, payable à la livraison ou validée par l'équipe).
 * Une commande en attente de paiement ou de validation n'est pas transmise : l'ERP ne prépare que ce qui est dû.
 */
export async function pushOrderToErp(row: OrderRow) {
  if (NOT_DUE_STATUSES.includes(row.status) || row.erpSyncedAt) return false;
  const lines = await db.select().from(orderLines).where(eq(orderLines.orderId, row.id)).orderBy(asc(orderLines.id));
  try {
    if (await sendOrderToErp(await withErpRefs(toOrder(row, lines)))) {
      await markOrderSynced(row.number);
      return true;
    }
  } catch (err) {
    console.error(err);
  }
  return false;
}

/** Ajoute à chaque ligne la référence AfriGes du format et le mode de vente (fiche produit actuelle). */
async function withErpRefs(order: Order): Promise<Order> {
  const ids = [...new Set(order.lines.map((l) => l.productId))];
  const rows = ids.length ? await db.select({ id: products.id, variants: products.variants }).from(products).where(inArray(products.id, ids)) : [];
  return {
    ...order,
    lines: order.lines.map((line) => {
      const ref = parseCartVariantId(line.variantId);
      const variant = rows.find((p) => p.id === line.productId)?.variants.find((v) => v.id === (ref?.variantId ?? line.variantId));
      const mode = ref?.mode ?? 'unite';
      // En gros : pièces dans l'unité vendue (carton de 24…), pour compter les pièces dans AfriGes.
      const perUnit = variant && mode === 'gros' ? (offerFor(variant, 'gros', ref?.unit)?.perUnit ?? 1) : 1;
      return { ...line, mode, erpRef: variant?.erpRef ?? null, unitsPerPack: perUnit > 1 ? perUnit : null };
    }),
  };
}

export async function listOrdersForUser(userId: string, limit = 50) {
  const rows = await db.select().from(orders).where(eq(orders.userId, userId)).orderBy(desc(orders.createdAt)).limit(limit);
  const list = await withLines(rows);
  return list.map((order, i) => ({ ...order, id: rows[i].id, accessToken: rows[i].accessToken }));
}

/** Étapes possibles depuis chaque statut (back-office). Livrée et annulée sont définitives. */
export const ORDER_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  'en-attente-paiement': ['confirmee', 'annulee'],
  'a-valider': ['confirmee', 'annulee'],
  confirmee: ['en-preparation', 'annulee'],
  'en-preparation': ['expediee', 'annulee'],
  expediee: ['livree'],
  livree: [],
  annulee: [],
};

/** Le client peut annuler lui-même tant que la préparation n'a pas commencé (CGV). */
export const CUSTOMER_CANCELLABLE: OrderStatus[] = ['en-attente-paiement', 'a-valider', 'confirmee'];

const actor = alias(user, 'actor');

/** Commande complète : lignes et historique (avec l'auteur de chaque changement). */
export async function getOrderDetail(number: string) {
  const [row] = await db.select().from(orders).where(eq(orders.number, number)).limit(1);
  if (!row) return undefined;
  const [lines, events] = await Promise.all([
    db.select().from(orderLines).where(eq(orderLines.orderId, row.id)).orderBy(asc(orderLines.id)),
    db
      .select({ event: orderEvents, actorName: actor.name })
      .from(orderEvents)
      .leftJoin(actor, eq(actor.id, orderEvents.actorId))
      .where(eq(orderEvents.orderId, row.id))
      .orderBy(desc(orderEvents.createdAt), desc(orderEvents.id)),
  ]);
  return { row, lines, events };
}

export type OrderDetail = NonNullable<Awaited<ReturnType<typeof getOrderDetail>>>;

function sameSecret(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** Accès sans compte par le lien secret envoyé au client (page de confirmation, paiement). */
export async function findOrderByToken(number: string, token: string) {
  if (!number || !token) return undefined;
  const detail = await getOrderDetail(number.trim().toUpperCase());
  return detail && sameSecret(detail.row.accessToken, token) ? detail : undefined;
}

/**
 * Change le statut et l'enregistre dans l'historique. Avec `from`, le changement n'a lieu
 * que si la commande est toujours dans ce statut (deux personnes ne s'écrasent pas) :
 * renvoie `false` si elle a été modifiée entre-temps.
 */
export async function setOrderStatus(
  orderId: string,
  status: OrderStatus,
  meta: { source: OrderEventSource; actorId?: string | null; note?: string | null; from?: OrderStatus; paidAt?: Date },
) {
  return db.transaction(async (tx) => {
    const updated = await tx
      .update(orders)
      .set({ status, ...(meta.paidAt ? { paidAt: meta.paidAt } : {}) })
      .where(meta.from ? and(eq(orders.id, orderId), eq(orders.status, meta.from)) : eq(orders.id, orderId))
      .returning({ id: orders.id });
    if (!updated.length) return false;
    // Annulation : ses quantités ne comptent plus dans les ventes (annulée est définitive).
    if (status === 'annulee' && meta.from && meta.from !== 'annulee') await addSales(tx, orderId, -1);
    await tx.insert(orderEvents).values({ orderId, status, source: meta.source, actorId: meta.actorId ?? null, note: meta.note || null });
    return true;
  });
}

/**
 * Annulation demandée sur le site (client ou équipe). Une commande du Togo déjà due a pu être
 * transmise à AfriGes : elle y est d'abord annulée, sinon AfriGes la préparerait quand même et
 * la renverrait « confirmée ». Si AfriGes refuse (commande déjà prise en charge par le dépôt) ou
 * ne répond pas, rien n'est annulé et le message est renvoyé.
 */
export async function cancelOrder(
  row: OrderRow,
  meta: { source: OrderEventSource; actorId?: string | null; note?: string | null },
): Promise<{ ok: true } | { ok: false; message: string }> {
  if (row.status === 'annulee') return { ok: true };
  if (row.country === 'TG' && !NOT_DUE_STATUSES.includes(row.status)) {
    const erp = await cancelOrderInErp(row.number, meta.note ?? '');
    if (!erp.ok) return erp;
  }
  const changed = await setOrderStatus(row.id, 'annulee', { ...meta, from: row.status });
  return changed ? { ok: true } : { ok: false, message: 'La commande a changé de statut entre-temps. Actualisez la page.' };
}

/** Suite d'un changement de statut : notification du client, stock du site et transmission à l'ERP si besoin. */
export async function afterStatusChange(number: string) {
  const [row] = await db.select().from(orders).where(eq(orders.number, number)).limit(1);
  if (!row) return;
  await notifyOrderStatus({ number, phone: row.customer.phone, email: row.customer.email, status: row.status, accessToken: row.accessToken }).catch(console.error);
  // Stock du site : déduit à la confirmation, rendu à l'annulation (src/lib/stock.ts).
  await syncStockForOrder(row.id, row.status).catch(console.error);
  if (row.status === 'confirmee') await pushOrderToErp(row);
}

/** 8 derniers chiffres : « +228 90 11 22 33 » et « 90112233 » désignent le même numéro. */
function phoneKey(phone: string) {
  return phone.replace(/\D/g, '').slice(-8);
}

/**
 * Suivi pour un visiteur sans compte : il faut le numéro de commande ET le téléphone utilisé,
 * pour qu'un numéro de commande seul ne suffise pas à voir la commande d'un autre.
 */
export async function findOrderForTracking(number: string, phone: string) {
  const detail = await getOrderDetail(number.trim().toUpperCase());
  if (!detail || phoneKey(detail.row.customer.phone) !== phoneKey(phone) || phoneKey(phone).length < 8) return undefined;
  return detail;
}

/** Liste filtrée pour le back-office (statut, commandes non transmises à l'ERP, recherche). */
export async function listOrders(filters: { status?: string; erpPending?: boolean; q?: string; countries?: string[]; limit?: number; offset?: number }) {
  const where: SQL[] = [];
  // Pays visibles par ce membre de l'équipe (src/lib/admin-scope.ts).
  if (filters.countries) where.push(inArray(orders.country, filters.countries.length ? filters.countries : ['']));
  if (filters.status) where.push(eq(orders.status, filters.status as OrderStatus));
  if (filters.erpPending) where.push(isNull(orders.erpSyncedAt), notInArray(orders.status, NOT_DUE_STATUSES));
  if (filters.q) {
    const term = `%${filters.q.replace(/[%_\\]/g, '\\$&')}%`;
    where.push(
      or(
        ilike(orders.number, term),
        ilike(sql`${orders.customer}->>'name'`, term),
        ilike(sql`${orders.customer}->>'phone'`, term),
        ilike(sql`${orders.customer}->>'email'`, term),
      )!,
    );
  }
  const condition = where.length ? and(...where) : undefined;
  const [rows, [{ total }]] = await Promise.all([
    db.select().from(orders).where(condition).orderBy(desc(orders.createdAt)).limit(filters.limit ?? 25).offset(filters.offset ?? 0),
    db.select({ total: count() }).from(orders).where(condition),
  ]);
  return { rows, total };
}
