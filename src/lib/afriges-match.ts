// Correspondance AfriGes : pour chaque format du site sans « Réf. AfriGes », les produits AfriGes
// dont le nom est le plus proche (mots communs, accents et petits mots ignorés), à valider par
// l'équipe dans Catalogue › Correspondance AfriGes.
import { ERP_API_TOKEN, ERP_API_URL } from 'astro:env/server';
import { cached } from './cache';

export type AfrigesProduct = { ref: string; nom: string; unite: string | null; prix: number; stock: number | null; statut?: string };
export type MatchCandidate = AfrigesProduct & { score: number };

const STOP = new Set(['de', 'du', 'des', 'la', 'le', 'les', 'et', 'en', 'au', 'aux', 'a', 'pour', 'avec', 'sans', 'un', 'une', 'sur', 'ou', 'd', 'l']);

/** Mots significatifs d'un nom (minuscules, sans accents ni ponctuation, petits mots retirés, pluriels simplifiés). */
export function words(name: string): string[] {
  return name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .split(' ')
    .filter((w) => w.length > 1 && !STOP.has(w))
    .map((w) => (w.length > 3 && /[sx]$/.test(w) ? w.slice(0, -1) : w));
}

/** Ressemblance de deux noms, de 0 à 1 (mots en commun, avec un bonus si un nom contient l'autre). */
export function similarity(a: string[], b: string[]): number {
  if (!a.length || !b.length) return 0;
  const setB = new Set(b);
  const common = new Set(a.filter((w) => setB.has(w))).size;
  const dice = (2 * common) / (new Set(a).size + setB.size);
  // Bonus si un nom contient tous les mots de l'autre, sauf pour un nom d'un seul mot (« Sucre » ne doit
  // pas ressembler fortement à « Sucre de Kenana »).
  const contained = (a.length > 1 && a.every((w) => setB.has(w))) || (b.length > 1 && b.every((w) => new Set(a).has(w)));
  return Math.min(1, dice + (contained && common ? 0.15 : 0));
}

/** Tous les produits actifs d'AfriGes (code produit ou référence), gardés 5 minutes. */
export function afrigesProducts(): Promise<AfrigesProduct[] | null> {
  if (!ERP_API_URL || !ERP_API_TOKEN) return Promise.resolve(null);
  return cached('afriges:produits', 5 * 60_000, async () => {
    const url = new URL('/api/integrations/site-afrisime/produits', ERP_API_URL);
    url.searchParams.set('tous', '1');
    const res = await fetch(url, { headers: { Authorization: `Bearer ${ERP_API_TOKEN}` }, signal: AbortSignal.timeout(20000) });
    if (!res.ok) throw new Error(`AfriGes : HTTP ${res.status}`);
    const data = (await res.json()) as { produits: AfrigesProduct[] };
    return data.produits.filter((p) => p.ref);
  });
}

/** Les meilleurs produits AfriGes pour un nom (au plus `limit`, score > 0), du plus proche au moins proche. */
export function bestMatches(name: string, catalog: { product: AfrigesProduct; words: string[] }[], limit = 5): MatchCandidate[] {
  const w = words(name);
  return catalog
    .map((c) => ({ ...c.product, score: similarity(w, c.words) }))
    .filter((c) => c.score > 0)
    .sort((a, b) => b.score - a.score || a.nom.localeCompare(b.nom))
    .slice(0, limit);
}

/** Score à partir duquel une proposition est cochée d'office (correspondance quasi certaine). */
export const AUTO_CHECK = 0.9;
