// Statistiques du back-office (§16 Analytics & KPI) calculées depuis la base :
// commerce, paniers abandonnés, leads et temps de réponse, recherches, catalogue.
import { and, count, desc, eq, gte, inArray, lt, ne, sql } from 'drizzle-orm';
import { carts, leadEvents, leads, orderLines, orders, searchLog, user } from '../db/schema';
import { getCatalog, productForCountry } from './catalog';
import { getRates } from './rates';
import { COUNTRY_CODES, currencyOf, type Currency } from './countries';
import { offerFor, parseCartVariantId, tierPrice } from './sale-modes';
import { db } from './db';

export const ABANDONED_AFTER_HOURS = 24;

/** Montants par monnaie : les FCFA (Togo, Bénin) et les cedis (Ghana, en pesewas) ne s'additionnent pas. */
export type ByCurrency = Partial<Record<Currency, number>>;

const byCurrency = (rows: { currency: string; value: number }[]): ByCurrency =>
  Object.fromEntries(rows.filter((r) => r.value).map((r) => [r.currency, r.value]));

/** Ventes de la période dans les pays visibles (src/lib/admin-scope.ts). */
export async function commerceStats(since: Date, countries: string[] = [...COUNTRY_CODES]) {
  const scope = and(gte(orders.createdAt, since), inArray(orders.country, countries.length ? countries : ['']));
  const valid = sql`${orders.status} <> 'annulee'`;
  const [totals] = await db
    .select({
      orders: count(),
      valid: sql<number>`count(*) filter (where ${valid})`.mapWith(Number),
      cancelled: sql<number>`count(*) filter (where ${orders.status} = 'annulee')`.mapWith(Number),
      awaitingPayment: sql<number>`count(*) filter (where ${orders.status} = 'en-attente-paiement')`.mapWith(Number),
      paidOnline: sql<number>`count(*) filter (where ${orders.paidAt} is not null)`.mapWith(Number),
      withPromo: sql<number>`count(*) filter (where ${orders.promoCode} is not null)`.mapWith(Number),
      customers: sql<number>`count(distinct ${orders.customer}->>'phone')`.mapWith(Number),
    })
    .from(orders)
    .where(scope);

  const perCurrency = await db
    .select({
      currency: orders.currency,
      value: sql<number>`coalesce(sum(${orders.total}) filter (where ${valid}), 0)`.mapWith(Number),
      valid: sql<number>`count(*) filter (where ${valid})`.mapWith(Number),
    })
    .from(orders)
    .where(scope)
    .groupBy(orders.currency);
  const revenue = byCurrency(perCurrency);
  const averageBasket = byCurrency(perCurrency.map((r) => ({ currency: r.currency, value: r.valid ? Math.round(r.value / r.valid) : 0 })));

  const dayRows = await db
    .select({
      day: sql<string>`to_char(date_trunc('day', ${orders.createdAt}), 'YYYY-MM-DD')`,
      currency: orders.currency,
      orders: count(),
      value: sql<number>`coalesce(sum(${orders.total}) filter (where ${valid}), 0)`.mapWith(Number),
    })
    .from(orders)
    .where(scope)
    .groupBy(sql`1`, orders.currency)
    .orderBy(sql`1 desc`);
  const byDay: { day: string; orders: number; revenue: ByCurrency }[] = [];
  for (const r of dayRows) {
    let day = byDay.find((d) => d.day === r.day);
    if (!day) byDay.push((day = { day: r.day, orders: 0, revenue: {} }));
    day.orders += r.orders;
    if (r.value) day.revenue[r.currency as Currency] = r.value;
  }

  const topProducts = await db
    .select({
      name: orderLines.name,
      currency: orders.currency,
      quantity: sql<number>`sum(${orderLines.quantity})`.mapWith(Number),
      revenue: sql<number>`sum(${orderLines.quantity} * ${orderLines.unitPrice})`.mapWith(Number),
    })
    .from(orderLines)
    .innerJoin(orders, eq(orders.id, orderLines.orderId))
    .where(and(scope, ne(orders.status, 'annulee')))
    .groupBy(orderLines.name, orders.currency)
    .orderBy(desc(sql`3`))
    .limit(10);

  const byZone = await db
    .select({ zone: orders.deliveryZone, country: orders.country, orders: count() })
    .from(orders)
    .where(scope)
    .groupBy(orders.deliveryZone, orders.country)
    .orderBy(desc(count()));

  return { ...totals, revenue, averageBasket, byDay, topProducts, byZone };
}

/**
 * Paniers abandonnés : panier sauvegardé d'un client connecté, non vide, sans mise à jour
 * depuis 24 h et sans commande passée depuis. (Les paniers des visiteurs anonymes restent
 * dans leur navigateur : ils sont mesurés par l'outil d'analytics, événement begin_checkout.)
 * Un panier par pays : une ligne par client et par pays visible, valorisée aux prix de ce pays.
 */
export async function abandonedCarts(limit = 50, countries: string[] = [...COUNTRY_CODES]) {
  const cutoff = new Date(Date.now() - ABANDONED_AFTER_HOURS * 3600_000);
  const rows = await db
    .select({ userId: carts.userId, items: carts.items, updatedAt: carts.updatedAt, name: user.name, email: user.email, phone: user.phone })
    .from(carts)
    .innerJoin(user, eq(user.id, carts.userId))
    .where(
      and(
        sql`jsonb_array_length(${carts.items}) > 0`,
        lt(carts.updatedAt, cutoff),
        sql`not exists (select 1 from ${orders} where ${orders.userId} = ${carts.userId} and ${orders.createdAt} > ${carts.updatedAt})`,
      ),
    )
    .orderBy(desc(carts.updatedAt))
    .limit(limit);
  const [{ products }, rates] = await Promise.all([getCatalog({ includeUnpublished: true }), getRates()]);
  const byId = new Map(products.map((p) => [p.id, p]));
  return rows.flatMap((r) =>
    COUNTRY_CODES.filter((c) => countries.includes(c)).flatMap((country) => {
      const items = r.items.filter((i) => (i.country ?? 'TG') === country);
      if (!items.length) return [];
      const value = items.reduce((sum, i) => {
        const ref = parseCartVariantId(i.variantId);
        const product = byId.get(i.productId);
        const local = product && productForCountry(product, country, rates);
        const variant = ref && local?.data.variants.find((v) => v.id === ref.variantId);
        const offer = variant && ref ? offerFor(variant, ref.mode, ref.unit) : undefined;
        return sum + (offer ? tierPrice(offer, i.quantity) : 0) * i.quantity;
      }, 0);
      return [{ ...r, items, country, currency: currencyOf(country), value, count: items.reduce((n, i) => n + i.quantity, 0) }];
    }),
  );
}

export async function leadStats(since: Date, countries: string[] = [...COUNTRY_CODES]) {
  const inPeriod = and(gte(leads.createdAt, since), inArray(leads.country, countries.length ? countries : ['']));
  const [byType, byStatus] = await Promise.all([
    db.select({ type: leads.type, total: count() }).from(leads).where(inPeriod).groupBy(leads.type).orderBy(desc(count())),
    db.select({ status: leads.status, total: count() }).from(leads).where(inPeriod).groupBy(leads.status),
  ]);
  // Temps de première réponse : délai entre la demande et la première action de l'équipe.
  const [response] = await db
    .select({
      hours: sql<number | null>`avg(extract(epoch from (first_event - ${leads.createdAt})) / 3600)`.mapWith((v) => (v === null ? null : Number(v))),
      answered: sql<number>`count(first_event)`.mapWith(Number),
    })
    .from(
      sql`${leads} left join lateral (select min(${leadEvents.createdAt}) as first_event from ${leadEvents} where ${leadEvents.leadId} = ${leads.id} and ${leadEvents.actorId} is not null) fe on true`,
    )
    .where(inPeriod);
  return { byType, byStatus, responseHours: response?.hours ?? null, answered: response?.answered ?? 0 };
}

export async function searchStats(since: Date) {
  const inPeriod = gte(searchLog.createdAt, since);
  const [top, zero, [{ total }]] = await Promise.all([
    db.select({ query: searchLog.query, total: count() }).from(searchLog).where(inPeriod).groupBy(searchLog.query).orderBy(desc(count())).limit(15),
    db
      .select({ query: searchLog.query, total: count() })
      .from(searchLog)
      .where(and(inPeriod, eq(searchLog.results, 0)))
      .groupBy(searchLog.query)
      .orderBy(desc(count()))
      .limit(15),
    db.select({ total: count() }).from(searchLog).where(inPeriod),
  ]);
  return { top, zero, total };
}

export async function unsyncedCounts(countries: string[] = [...COUNTRY_CODES]) {
  const list = countries.length ? countries : [''];
  const [[o], [l]] = await Promise.all([
    db
      .select({ total: count() })
      .from(orders)
      .where(and(sql`${orders.erpSyncedAt} is null`, sql`${orders.status} not in ('en-attente-paiement', 'a-valider', 'annulee')`, inArray(orders.country, list))),
    db.select({ total: count() }).from(leads).where(and(sql`${leads.crmSyncedAt} is null`, inArray(leads.country, list))),
  ]);
  return { orders: o.total, leads: l.total };
}

