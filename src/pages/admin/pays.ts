// Sélecteur de pays du back-office : /admin/pays?c=GH (ou c=ALL) mémorise le choix puis revient
// à la page d'origine. Limité aux pays permis à ce membre de l'équipe (src/lib/admin-scope.ts).
import type { APIRoute } from 'astro';
import { ADMIN_COUNTRY_COOKIE, allowedCountries } from '../../lib/admin-scope';
import { isCountry } from '../../lib/countries';

export const GET: APIRoute = ({ url, locals, cookies, redirect }) => {
  const wanted = url.searchParams.get('c')?.toUpperCase();
  const back = url.searchParams.get('retour') ?? '/admin';
  const target = back.startsWith('/admin') && !back.startsWith('//') ? back : '/admin';
  if (isCountry(wanted) && allowedCountries(locals.user!).includes(wanted)) {
    cookies.set(ADMIN_COUNTRY_COOKIE, wanted, { path: '/admin', maxAge: 60 * 60 * 24 * 180, sameSite: 'lax', httpOnly: true });
  } else {
    cookies.delete(ADMIN_COUNTRY_COOKIE, { path: '/admin' });
  }
  return redirect(target, 303);
};
