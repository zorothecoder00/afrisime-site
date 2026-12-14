// 1. Lit la session là où elle sert (/compte, /admin, /api) et protège les espaces privés :
//    /compte (clients connectés) et /admin (équipe AfriSime, double authentification obligatoire).
// 2. Accueil et boutique dépendent du pays : vercel.json les réécrit vers /vue-pays/<pays>/… (une copie
//    par pays en cache CDN, voir countryView) ; chaque instance garde aussi en mémoire les pages rendues.
// 3. Met en cache CDN les pages publiques : elles ne dépendent pas du visiteur. Une modification
//    faite dans le back-office retire ces pages du cache (src/lib/cache.ts) ; à défaut, elle est visible au plus tard après 2 × PUBLIC_CACHE_SECONDS.
import type { APIContext, MiddlewareNext } from 'astro';
import { defineMiddleware } from 'astro:middleware';
import { addCacheTag } from '@vercel/functions';
import { auth } from './lib/auth';
import { getRenderedPage, keepRenderedPage, PUBLIC_PAGES_TAG } from './lib/cache';
import { COUNTRY_COOKIE, DEFAULT_COUNTRY, isCountry } from './lib/countries';
import { isStaff } from './lib/roles';

// Pages du compte accessibles sans être connecté.
const PUBLIC_ACCOUNT_PAGES = [
  '/compte/connexion',
  '/compte/inscription',
  '/compte/mot-de-passe-oublie',
  '/compte/nouveau-mot-de-passe',
  '/compte/verification',
];

const SESSION_PREFIXES = ['/compte', '/admin', '/api'];
// Pages dont le contenu dépend du pays du visiteur (produits, prix) : jamais en cache partagé.
const COUNTRY_PAGES = ['/boutique'];
const COUNTRY_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

// Pages propres à un visiteur ou à une commande : jamais en cache partagé.
const UNCACHED_PREFIXES = [...SESSION_PREFIXES, '/panier', '/commande', '/suivi', '/img'];

export const PUBLIC_CACHE_SECONDS = 60;

/** Pages rendues gardées en mémoire : en production seulement (en développement, chaque modification du code se voit aussitôt). */
const PAGE_CACHE_ENABLED = import.meta.env.PROD || process.env.AFS_PAGE_CACHE === '1';

const startsWithAny = (path: string, prefixes: string[]) => prefixes.some((p) => path === p || path.startsWith(`${p}/`));

/**
 * Vue par pays : vercel.json réécrit /, /boutique et /boutique/<produit> vers /vue-pays/<pays>/…
 * d'après le cookie de pays (sinon le pays de la connexion), avant le cache du CDN. L'adresse
 * réécrite est la clé du cache : chaque pays a sa propre copie, servie sans appeler le serveur.
 * Le visiteur ne voit jamais cette adresse ; la page est rendue pour l'adresse publique.
 */
const COUNTRY_VIEW_PATH = /^\/vue-pays\/([A-Za-z]{2})(\/.*)?$/;

async function countryView(context: APIContext, next: MiddlewareNext, code: string, rest: string) {
  const publicPath = rest.replace(/\/$/, '') || '/';
  if (!(publicPath === '/' || startsWithAny(publicPath, COUNTRY_PAGES))) return new Response(null, { status: 404 });
  const target = new URL(publicPath + context.url.search, context.url);

  // Changement de pays (?pays=GH) : mémorisé, puis retour à l'adresse publique sans le paramètre.
  const wanted = target.searchParams.get('pays')?.toUpperCase();
  if (isCountry(wanted)) {
    context.cookies.set(COUNTRY_COOKIE, wanted, { path: '/', maxAge: COUNTRY_COOKIE_MAX_AGE, sameSite: 'lax' });
    target.searchParams.delete('pays');
    return context.redirect(target.pathname + target.search, 302);
  }

  // Pays inconnu de la boutique (visiteur d'un autre continent) : Togo, comme sans réécriture.
  context.locals.country = isCountry(code) ? code : DEFAULT_COUNTRY;
  const key = `${context.locals.country}|${target.pathname}${target.search}`;
  const cachedPage = PAGE_CACHE_ENABLED && context.request.method === 'GET' ? getRenderedPage(key) : undefined;
  const response = cachedPage ?? (PAGE_CACHE_ENABLED && context.request.method === 'GET' ? await keepRenderedPage(key, await next(target)) : await next(target));

  // Diagnostic (curl -I) : pays de la copie servie, pour vérifier qu'aucun pays ne reçoit celle d'un autre.
  response.headers.set('X-Afs-Pays', context.locals.country);
  // Aucun cookie posé ici : une réponse avec Set-Cookie ne serait pas gardée par le CDN.
  if (
    context.request.method === 'GET' &&
    response.status === 200 &&
    !response.headers.has('Set-Cookie') &&
    (response.headers.get('Content-Type') ?? '').includes('text/html')
  ) {
    response.headers.set('Cache-Control', `public, max-age=0, s-maxage=${PUBLIC_CACHE_SECONDS}, stale-while-revalidate=${PUBLIC_CACHE_SECONDS}`);
    // Purgée, comme les autres pages publiques, à chaque modification faite dans le back-office.
    await addCacheTag(PUBLIC_PAGES_TAG);
  } else if (!response.headers.has('Cache-Control')) {
    response.headers.set('Cache-Control', 'private, no-cache');
  }
  return response;
}

export const onRequest = defineMiddleware(async (context, next) => {
  context.locals.user = null;
  context.locals.session = null;
  context.locals.country = DEFAULT_COUNTRY;
  if (context.isPrerendered) return next();

  // Copie d'une page par pays (réécriture vercel.json), mise en cache par le CDN.
  const view = context.url.pathname.match(COUNTRY_VIEW_PATH);
  if (view) return countryView(context, next, view[1].toUpperCase(), view[2] ?? '/');

  const path = context.url.pathname.replace(/\/$/, '') || '/';

  // Pays de la boutique : choisi dans l'en-tête (?pays=GH, mémorisé), sinon deviné d'après la
  // connexion (Vercel), sinon le Togo.
  const wanted = path.startsWith('/admin') ? undefined : context.url.searchParams.get('pays')?.toUpperCase();
  if (isCountry(wanted)) {
    context.cookies.set(COUNTRY_COOKIE, wanted, { path: '/', maxAge: COUNTRY_COOKIE_MAX_AGE, sameSite: 'lax' });
    const clean = new URL(context.url);
    clean.searchParams.delete('pays');
    return context.redirect(clean.pathname + clean.search, 302);
  }
  const saved = context.cookies.get(COUNTRY_COOKIE)?.value;
  if (isCountry(saved)) context.locals.country = saved;
  else {
    const geo = context.request.headers.get('x-vercel-ip-country')?.toUpperCase();
    context.locals.country = isCountry(geo) ? geo : DEFAULT_COUNTRY;
    // Mémorisé seulement là où le pays sert : un cookie posé empêcherait la mise en cache des autres pages.
    if (path === '/' || startsWithAny(path, [...COUNTRY_PAGES, '/api', '/panier', '/commande', '/compte'])) {
      context.cookies.set(COUNTRY_COOKIE, context.locals.country, { path: '/', maxAge: COUNTRY_COOKIE_MAX_AGE, sameSite: 'lax' });
    }
  }

  if (startsWithAny(path, SESSION_PREFIXES)) {
    const result = await auth.api.getSession({ headers: context.request.headers });
    context.locals.user = result?.user ?? null;
    context.locals.session = result?.session ?? null;
  }
  const user = context.locals.user;
  const loginUrl = `/compte/connexion?retour=${encodeURIComponent(context.url.pathname + context.url.search)}`;

  if (path.startsWith('/compte') && !PUBLIC_ACCOUNT_PAGES.includes(path) && !user) {
    return context.redirect(loginUrl);
  }

  if (path.startsWith('/admin')) {
    if (!user) return context.redirect(loginUrl);
    if (!isStaff(user.role)) return new Response('Accès réservé à l’équipe AfriSime.', { status: 403 });
    // La double authentification est obligatoire pour l'équipe avant tout accès au back-office.
    if (!user.twoFactorEnabled) return context.redirect('/compte/securite?obligatoire=1');
  }

  // Accueil, boutique et fiches produit : HTML déjà rendu pour ce pays, gardé par l'instance (src/lib/cache.ts).
  const pageKey =
    PAGE_CACHE_ENABLED && context.request.method === 'GET' && (path === '/' || startsWithAny(path, COUNTRY_PAGES))
      ? `${context.locals.country}|${context.url.pathname}${context.url.search}`
      : null;
  const cachedPage = pageKey ? getRenderedPage(pageKey) : undefined;
  const response = cachedPage ?? (pageKey ? await keepRenderedPage(pageKey, await next()) : await next());

  if (path.startsWith('/compte') || path.startsWith('/admin')) {
    response.headers.set('Cache-Control', 'no-store');
  } else if (path === '/' || startsWithAny(path, COUNTRY_PAGES)) {
    // Accueil et boutique : produits et prix du pays du visiteur.
    if (!response.headers.has('Cache-Control')) response.headers.set('Cache-Control', 'private, no-cache');
  } else if (
    context.request.method === 'GET' &&
    response.status === 200 &&
    !startsWithAny(path, UNCACHED_PREFIXES) &&
    !response.headers.has('Cache-Control') &&
    !response.headers.has('Set-Cookie') &&
    (response.headers.get('Content-Type') ?? '').includes('text/html')
  ) {
    response.headers.set('Cache-Control', `public, max-age=0, s-maxage=${PUBLIC_CACHE_SECONDS}, stale-while-revalidate=${PUBLIC_CACHE_SECONDS}`);
    // Étiquette CDN : la page est purgée à chaque modification faite dans le back-office (src/lib/cache.ts).
    await addCacheTag(PUBLIC_PAGES_TAG);
  } else if (startsWithAny(path, ['/panier', '/commande', '/suivi']) && !response.headers.has('Cache-Control')) {
    response.headers.set('Cache-Control', 'no-store');
  }
  return response;
});
