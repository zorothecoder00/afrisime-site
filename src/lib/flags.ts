// Drapeaux des pays de vente, en SVG : les drapeaux emoji ne s'affichent pas sous Windows
// (ils y apparaissent comme deux lettres). Fichiers public/flags/<code>.svg, repris du paquet
// flag-icons (licence MIT, public/flags/LICENSE-flag-icons.txt).
// Module sans dépendance : utilisé aussi dans le navigateur.
import { COUNTRIES, type CountryCode } from './countries';

/** Drapeau (format 3:2), avec le nom du pays pour les lecteurs d'écran. */
export function flagSvg(country: CountryCode, className = 'h-4 w-6'): string {
  const name = COUNTRIES[country].name.replace(/"/g, '&quot;');
  return `<img src="/flags/${country.toLowerCase()}.svg" alt="${name}" title="${name}" width="24" height="16" loading="lazy" class="${className} shrink-0 rounded-[3px] object-cover ring-1 ring-black/10" />`;
}
