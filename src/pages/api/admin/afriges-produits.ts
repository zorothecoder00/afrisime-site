// Recherche de produits AfriGes pour la colonne « Réf. AfriGes » de la fiche produit :
//   GET /api/admin/afriges-produits?q=riz
//   → { produits: [{ ref, nom, prix, stock, unite, … }] }
// Relais vers AfriGes (GET <ERP_API_URL>/api/integrations/site-afrisime/produits,
// Authorization: Bearer <ERP_API_TOKEN>) : la clé reste côté serveur.
import type { APIRoute } from 'astro';
import { ERP_API_TOKEN, ERP_API_URL } from 'astro:env/server';
import { denyApi } from '../../../lib/admin';
import { json } from '../../../lib/server';

export const GET: APIRoute = async ({ request, locals, url }) => {
  const denied = denyApi(request, locals.user, { catalog: ['update'] });
  if (denied) return denied;
  if (!ERP_API_URL || !ERP_API_TOKEN) return json({ produits: [], error: 'AfriGes non configuré (ERP_API_URL, ERP_API_TOKEN).' }, 503);
  const q = (url.searchParams.get('q') ?? '').trim().slice(0, 80);
  if (q.length < 2) return json({ produits: [] });
  try {
    const target = new URL('/api/integrations/site-afrisime/produits', ERP_API_URL);
    target.searchParams.set('q', q);
    const res = await fetch(target, { headers: { Authorization: `Bearer ${ERP_API_TOKEN}` }, signal: AbortSignal.timeout(8000) });
    if (!res.ok) return json({ produits: [], error: `AfriGes : HTTP ${res.status}` }, 502);
    return json(await res.json());
  } catch {
    return json({ produits: [], error: 'AfriGes injoignable.' }, 502);
  }
};
