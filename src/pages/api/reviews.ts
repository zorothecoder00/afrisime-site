// Avis du client connecté sur un produit :
//   GET    /api/reviews?productId=…   → { loggedIn, review, verified }
//   POST   /api/reviews { productId, rating (1-5), comment }   → crée ou modifie son avis
//   DELETE /api/reviews { productId }  → retire son avis
// Avis publié directement après un achat vérifié, sinon à valider par l'équipe (src/lib/reviews.ts).
import type { APIRoute } from 'astro';
import { and, eq } from 'drizzle-orm';
import { productReviews, products } from '../../db/schema';
import { invalidateCatalog } from '../../lib/catalog';
import { db } from '../../lib/db';
import { hasBought, MAX_COMMENT, publicName } from '../../lib/reviews';
import { isSameOrigin, json, rateLimit } from '../../lib/server';
import { clean } from '../../lib/validation';

export const GET: APIRoute = async ({ url, locals }) => {
  if (!locals.user) return json({ loggedIn: false });
  const productId = clean(url.searchParams.get('productId'), 80);
  const [[review], verified] = await Promise.all([
    db
      .select({ rating: productReviews.rating, comment: productReviews.comment, status: productReviews.status })
      .from(productReviews)
      .where(and(eq(productReviews.productId, productId), eq(productReviews.userId, locals.user.id)))
      .limit(1),
    hasBought(locals.user.id, productId),
  ]);
  return json({ loggedIn: true, review: review ?? null, verified });
};

export const POST: APIRoute = async ({ request, locals }) => {
  if (!isSameOrigin(request)) return json({ error: 'Origine non autorisée.' }, 403);
  const me = locals.user;
  if (!me) return json({ error: 'Connectez-vous pour donner votre avis.' }, 401);
  if (!(await rateLimit(`avis:${me.id}`, 10, 3_600_000))) return json({ error: 'Trop d’avis envoyés : réessayez plus tard.' }, 429);
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Requête invalide.' }, 400);
  }
  const productId = clean(body.productId, 80);
  const rating = Number(body.rating);
  const comment = clean(body.comment, MAX_COMMENT);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return json({ error: 'Choisissez une note de 1 à 5 étoiles.' }, 422);
  const [product] = await db.select({ id: products.id }).from(products).where(and(eq(products.id, productId), eq(products.published, true))).limit(1);
  if (!product) return json({ error: 'Produit inconnu.' }, 404);

  const verified = await hasBought(me.id, productId);
  const status = verified ? 'publie' : 'en-attente';
  const values = { rating, comment, authorName: publicName(me.name), verified, status, moderatedBy: null, updatedAt: new Date() } as const;
  await db
    .insert(productReviews)
    .values({ id: crypto.randomUUID(), productId, userId: me.id, ...values })
    .onConflictDoUpdate({ target: [productReviews.productId, productReviews.userId], set: values });
  invalidateCatalog();
  return json({ ok: true, status });
};

export const DELETE: APIRoute = async ({ request, locals }) => {
  if (!isSameOrigin(request)) return json({ error: 'Origine non autorisée.' }, 403);
  if (!locals.user) return json({ error: 'Non connecté.' }, 401);
  let productId = '';
  try {
    productId = clean((await request.json()).productId, 80);
  } catch {
    return json({ error: 'Requête invalide.' }, 400);
  }
  await db.delete(productReviews).where(and(eq(productReviews.productId, productId), eq(productReviews.userId, locals.user.id)));
  invalidateCatalog();
  return json({ ok: true });
};
