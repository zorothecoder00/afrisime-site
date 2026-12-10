// Pays de la boutique dans le navigateur (cookie afs-pays posé par le serveur, src/middleware.ts).
// Les pages mises en cache sont identiques pour tous : le pays y est donc lu ici, pas dans le HTML.
import { COUNTRY_COOKIE, COUNTRIES, currencyOf, DEFAULT_COUNTRY, isCountry, type CountryCode } from '../lib/countries';
import { flagSvg } from '../lib/flags';

export function currentCountry(): CountryCode {
  const match = document.cookie.match(new RegExp(`(?:^|; )${COUNTRY_COOKIE}=([A-Z]{2})`));
  return match && isCountry(match[1]) ? match[1] : DEFAULT_COUNTRY;
}

export const currentCurrency = () => currencyOf(currentCountry());

/** Sans cookie (première visite d'une page en cache) : le serveur devine le pays et pose le cookie. */
export async function ensureCountry(): Promise<CountryCode> {
  if (document.cookie.includes(`${COUNTRY_COOKIE}=`)) return currentCountry();
  const res = await fetch('/api/pays').catch(() => null);
  const data = res?.ok ? ((await res.json()) as { country?: string }) : null;
  const country = isCountry(data?.country) ? data.country : DEFAULT_COUNTRY;
  document.dispatchEvent(new CustomEvent('afs:country', { detail: country }));
  return country;
}

/** Sélecteur de l'en-tête : affiche le pays courant. */
export function renderCountrySwitch(country = currentCountry()) {
  document.querySelectorAll<HTMLElement>('[data-country-switch]').forEach((el) => {
    // Drapeau en SVG : les drapeaux emoji ne s'affichent pas sous Windows.
    el.querySelector('[data-country-flag]')!.innerHTML = flagSvg(country, 'h-4 w-6');
    el.querySelector('[data-country-name]')!.textContent = COUNTRIES[country].name;
    el.querySelector('summary')?.setAttribute('aria-label', `Pays de la boutique : ${COUNTRIES[country].name}. Changer de pays`);
    el.querySelectorAll<HTMLElement>('[data-country-option]').forEach((o) => o.setAttribute('aria-current', String(o.dataset.countryOption === country)));
  });
}
