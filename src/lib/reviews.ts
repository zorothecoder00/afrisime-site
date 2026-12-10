// Avis clients sur les produits : une note de 1 à 5 étoiles et un commentaire, un avis par client et
// par produit (modifiable). Publié directement si le client a commandé le produit (achat vérifié),
// sinon à valider par l'équipe (back-office › Avis clients).
import { and, count, desc, eq, inArray, sql } from 'drizzle-orm';
import { orderLines, orders, productReviews } from '../db/schema';
import { db } from './db';

export type ReviewStatus = (typeof productReviews.$inferSelect)['status'];
export type RatingSummary = { average: number; count: number };

export const REVIEW_STATUS_LABELS: Record<ReviewStatus, string> = { 'en-attente': 'À valider', publie: 'Publié', refuse: 'Refusé' };
export const MAX_COMMENT = 1500;

/** Commandes qui prouvent l'achat : confirmées, en préparation, expédiées ou livrées. */
const BOUGHT = ['confirmee', 'en-preparation', 'expediee', 'livree'] as const;

/** Le client a-t-il commandé ce produit ? */
export async function hasBought(userId: string, productId: string) {
  const [row] = await db
    .select({ n: count() })
    .from(orderLines)
    .innerJoin(orders, eq(orders.id, orderLines.orderId))
    .where(and(eq(orders.userId, userId), eq(orderLines.productId, productId), inArray(orders.status, [...BOUGHT])));
  return row.n > 0;
}

/** Nom affiché : prénom et initiale du nom (« Kofi A. »). */
export function publicName(name: string) {
  const [first, ...rest] = name.trim().split(/\s+/);
  const initial = rest.find(Boolean)?.charAt(0).toUpperCase();
  return (`${first ?? 'Client'}${initial ? ` ${initial}.` : ''}`).slice(0, 60);
}

/** Note moyenne et nombre d'avis publiés, par produit. */
export async function ratingSummaries(): Promise<Map<string, RatingSummary>> {
  const rows = await db
    .select({ productId: productReviews.productId, average: sql<number>`avg(${productReviews.rating})`.mapWith(Number), count: count() })
    .from(productReviews)
    .where(eq(productReviews.status, 'publie'))
    .groupBy(productReviews.productId);
  return new Map(rows.map((r) => [r.productId, { average: Math.round(r.average * 10) / 10, count: r.count }]));
}

/** Avis publiés d'un produit (les plus récents d'abord) et répartition par nombre d'étoiles. */
export async function productReviewsOf(productId: string, limit = 50) {
  const [list, stars] = await Promise.all([
    db
      .select({
        id: productReviews.id,
        rating: productReviews.rating,
        comment: productReviews.comment,
        authorName: productReviews.authorName,
        verified: productReviews.verified,
        createdAt: productReviews.createdAt,
      })
      .from(productReviews)
      .where(and(eq(productReviews.productId, productId), eq(productReviews.status, 'publie')))
      .orderBy(desc(productReviews.createdAt))
      .limit(limit),
    db
      .select({ rating: productReviews.rating, n: count() })
      .from(productReviews)
      .where(and(eq(productReviews.productId, productId), eq(productReviews.status, 'publie')))
      .groupBy(productReviews.rating),
  ]);
  const distribution = [5, 4, 3, 2, 1].map((r) => ({ rating: r, count: stars.find((s) => s.rating === r)?.n ?? 0 }));
  return { list, distribution };
}
