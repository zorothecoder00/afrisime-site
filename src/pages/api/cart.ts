// Panier sauvegardé d'un client connecté (cahier des charges §8).
// Seuls produit, variante et quantité sont stockés : nom, prix et libellé sont
// toujours relus dans le catalogue, pour ne jamais afficher un prix périmé.
// Un panier par pays : les articles sont marqués de leur pays, seuls ceux du pays courant sont lus
// et remplacés ; ceux des autres pays sont conservés.
import type { APIRoute } from 'astro';
import { eq } from 'drizzle-orm';
import { carts, type SavedCartItem } from '../../db/schema';
import type { CountryCode } from '../../lib/countries';
import { quote } from '../../lib/checkout';
import { db } from '../../lib/db';
import { isSameOrigin, json } from '../../lib/server';

/** Garde les lignes valides, fusionne les doublons et complète avec les données du catalogue. */
async function resolve(raw: unknown, user: App.Locals['user'], country: CountryCode) {
  const { lines } = await quote({ items: raw, user, country });
  const items = lines.map((l) => ({
    productId: l.productId,
    variantId: l.variantId,
    name: l.productName,
    variantLabel: l.variantLabel,
    price: l.unitPrice,
    quantity: l.quantity,
    slug: l.slug,
    color: l.color,
    image: l.image,
    brandName: l.brandName,
    min: l.min,
    max: l.max,
  }));
  const saved: SavedCartItem[] = lines.map(({ productId, variantId, quantity }) => ({ productId, variantId, quantity, country }));
  return { saved, items };
}

const ofCountry = (items: SavedCartItem[], country: CountryCode) => items.filter((i) => (i.country ?? 'TG') === country);

export const GET: APIRoute = async ({ locals }) => {
  if (!locals.user) return json({ error: 'Non connecté.' }, 401);
  const [row] = await db.select().from(carts).where(eq(carts.userId, locals.user.id));
  const { items } = await resolve(ofCountry(row?.items ?? [], locals.country), locals.user, locals.country);
  return json({ items });
};

export const PUT: APIRoute = async ({ request, locals }) => {
  if (!isSameOrigin(request)) return json({ error: 'Origine non autorisée.' }, 403);
  if (!locals.user) return json({ error: 'Non connecté.' }, 401);
  let body: { items?: unknown };
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Requête invalide.' }, 400);
  }
  const { saved: current, items } = await resolve(body.items, locals.user, locals.country);
  const [row] = await db.select({ items: carts.items }).from(carts).where(eq(carts.userId, locals.user.id));
  const saved = [...(row?.items ?? []).filter((i) => (i.country ?? 'TG') !== locals.country), ...current];
  await db
    .insert(carts)
    .values({ userId: locals.user.id, items: saved })
    .onConflictDoUpdate({ target: carts.userId, set: { items: saved, updatedAt: new Date() } });
  return json({ items });
};
