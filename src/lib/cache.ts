// Cache mémoire de courte durée, par instance serveur, pour les lectures fréquentes
// (catalogue, paramètres, contenus). Une modification dans le back-office vide le cache
// de l'instance qui l'a faite ; les autres instances se mettent à jour au plus tard après `ttlMs`.
// Les pages publiques sont en plus mises en cache par le CDN (voir src/middleware.ts) : elles
// portent l'étiquette PUBLIC_PAGES_TAG, et toute modification les retire aussi du CDN.
import { dangerouslyDeleteByTag, waitUntil } from '@vercel/functions';

export const PUBLIC_PAGES_TAG = 'pages-publiques';

const store = new Map<string, { expires: number; value: Promise<unknown> }>();

export function cached<T>(key: string, ttlMs: number, load: () => Promise<T>): Promise<T> {
  const hit = store.get(key);
  if (hit && hit.expires > Date.now()) return hit.value as Promise<T>;
  const value = load();
  store.set(key, { expires: Date.now() + ttlMs, value });
  // Une erreur (base indisponible) ne doit pas rester en cache.
  value.catch(() => store.delete(key));
  return value;
}

/** Vide les entrées dont la clé commence par `prefix` (tout le cache sans argument). */
export function invalidate(prefix = '') {
  for (const key of store.keys()) if (key.startsWith(prefix)) store.delete(key);
  // Toute modification peut changer une page déjà rendue (prix, stock, texte, photo…).
  renderedPages.clear();
  purgePublicPages();
}

/*
 * Pages rendues par pays (accueil, boutique, fiches produit). Le CDN ne peut pas les garder : leur
 * contenu dépend du cookie de pays, et Vercel ne met pas en cache une réponse qui varie selon un
 * cookie. Chaque instance garde donc le HTML déjà rendu, par pays et par adresse, pendant
 * RENDERED_PAGE_TTL_MS : les visites suivantes ne refont ni le rendu ni les lectures en base.
 * Vidé par invalidate(), c'est-à-dire à chaque modification du back-office, commande ou synchro AfriGes.
 */
const RENDERED_PAGE_TTL_MS = 30_000;
/** Nombre de pages gardées par instance (les plus anciennes sortent en premier) : ~150 × 300 Ko au plus. */
const RENDERED_PAGE_MAX = 150;

type RenderedPage = { expires: number; status: number; headers: [string, string][]; body: string };
const renderedPages = new Map<string, RenderedPage>();

/** Page déjà rendue pour cette clé (pays + adresse), ou undefined. */
export function getRenderedPage(key: string): Response | undefined {
  const hit = renderedPages.get(key);
  if (!hit) return undefined;
  if (hit.expires <= Date.now()) {
    renderedPages.delete(key);
    return undefined;
  }
  const response = new Response(hit.body, { status: hit.status, headers: hit.headers });
  // Diagnostic (curl -I) : page servie depuis la mémoire de l'instance.
  response.headers.set('X-Afs-Page-Cache', 'hit');
  return response;
}

/**
 * Garde la page rendue (réponse HTML 200 sans cookie propre à la page) et renvoie une réponse
 * équivalente à servir, le corps de `response` ayant été lu.
 */
export async function keepRenderedPage(key: string, response: Response): Promise<Response> {
  const cacheable = response.status === 200 && !response.headers.has('Set-Cookie') && (response.headers.get('Content-Type') ?? '').includes('text/html');
  if (!cacheable) return response;
  const body = await response.text();
  const headers = [...response.headers.entries()];
  renderedPages.delete(key);
  if (renderedPages.size >= RENDERED_PAGE_MAX) renderedPages.delete(renderedPages.keys().next().value!);
  renderedPages.set(key, { expires: Date.now() + RENDERED_PAGE_TTL_MS, status: 200, headers, body });
  return new Response(body, { status: 200, headers });
}

/**
 * Retire les pages publiques du cache CDN de Vercel : la modification (photo, prix, texte…) est
 * visible dès la visite suivante. Une seconde purge, quand les caches mémoire des autres
 * instances ont expiré, évite qu'une page rendue entre-temps avec d'anciennes données reste en cache.
 * Sans effet en local (pas de CDN).
 */
function purgePublicPages() {
  const purge = () => dangerouslyDeleteByTag(PUBLIC_PAGES_TAG).catch((err: unknown) => console.warn('[cache] purge CDN impossible', err));
  waitUntil(purge().then(() => new Promise((r) => setTimeout(r, 35_000))).then(purge));
}
