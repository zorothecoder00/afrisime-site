// Pays de la boutique dans le navigateur (cookie afs-pays posé par le serveur, src/middleware.ts).
// Les pages mises en cache sont identiques pour tous : le pays y est donc lu ici, pas dans le HTML.
import { CURRENCIES } from '../lib/currencies';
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
    el.querySelector('summary')?.setAttribute('aria-label', `Pays de la boutique : ${COUNTRIES[country].name}. Changer de langue ou de pays`);
    const cur = CURRENCIES[currencyOf(country)];
    const note = el.querySelector('[data-country-currency]');
    if (note) note.textContent = `Prix affichés en ${cur.name} (${cur.label}), convertis au taux du jour.`;
    el.querySelectorAll<HTMLElement>('[data-country-option]').forEach((o) => o.setAttribute('aria-current', String(o.dataset.countryOption === country)));
  });
}

/** Recherche dans la liste des pays de l'en-tête (nom ou code, sans tenir compte des accents). */
export function initCountrySearch() {
  const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  document.querySelectorAll<HTMLElement>('[data-country-switch]').forEach((sw) => {
    const input = sw.querySelector<HTMLInputElement>('[data-country-search]');
    if (!input) return;
    input.addEventListener('input', () => {
      const q = norm(input.value.trim());
      let shown = 0;
      sw.querySelectorAll<HTMLElement>('[data-country-region]').forEach((region) => {
        let n = 0;
        region.querySelectorAll<HTMLElement>('[data-country-item]').forEach((item) => {
          // Nom d'origine (français) et nom affiché (traduit le cas échéant).
          const match = !q || norm(`${item.dataset.countryItem} ${item.textContent}`).includes(q);
          item.hidden = !match;
          if (match) n++;
        });
        region.hidden = n === 0;
        shown += n;
      });
      sw.querySelector<HTMLElement>('[data-country-empty]')!.hidden = shown > 0;
    });
    input.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      sw.querySelector<HTMLAnchorElement>('[data-country-item]:not([hidden]) a')?.click();
    });
    sw.addEventListener('toggle', () => {
      if (!(sw as HTMLDetailsElement).open) return;
      input.value = '';
      input.dispatchEvent(new Event('input'));
      sw.querySelector('[aria-current="true"]')?.scrollIntoView({ block: 'center' });
    });
  });
}
