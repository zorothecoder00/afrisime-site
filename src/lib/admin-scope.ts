// Pays visibles dans le back-office. Chaque membre de l'équipe est rattaché à des pays
// (Clients & équipe ; aucun = tous). Le super administrateur voit tous les pays. Un sélecteur en
// haut du back-office (cookie afs-admin-pays) restreint l'affichage à un pays parmi ceux permis.
import type { AstroCookies } from 'astro';
import { COUNTRY_CODES, isCountry, type CountryCode } from './countries';

export const ADMIN_COUNTRY_COOKIE = 'afs-admin-pays';

type StaffUser = { role?: string | null; countries?: string[] | null };

/** Pays auxquels ce membre de l'équipe a accès. */
export function allowedCountries(user: StaffUser): CountryCode[] {
  const own = (user.countries ?? []).filter(isCountry);
  return user.role === 'super-admin' || own.length === 0 ? [...COUNTRY_CODES] : own;
}

export type AdminScope = {
  /** Pays affichés (sélection du sélecteur, dans la limite des pays permis). */
  countries: CountryCode[];
  /** Pays permis à ce membre de l'équipe. */
  allowed: CountryCode[];
  /** Pays choisi dans le sélecteur ; null : tous les pays permis. */
  selected: CountryCode | null;
};

export function adminScope(user: StaffUser, cookies: AstroCookies): AdminScope {
  const allowed = allowedCountries(user);
  const wanted = cookies.get(ADMIN_COUNTRY_COOKIE)?.value;
  const selected = isCountry(wanted) && allowed.includes(wanted) ? wanted : allowed.length === 1 ? allowed[0] : null;
  return { allowed, selected, countries: selected ? [selected] : allowed };
}

/** Le pays d'un enregistrement (commande, lead, client) est-il visible ? */
export function inScope(scope: AdminScope, country: string | null | undefined) {
  return scope.countries.includes((country ?? 'TG') as CountryCode);
}
