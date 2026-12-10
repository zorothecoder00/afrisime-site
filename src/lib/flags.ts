// Drapeaux des pays de vente, en SVG : les drapeaux emoji ne s'affichent pas sous Windows
// (ils y apparaissent comme deux lettres). Module sans dépendance : utilisé aussi dans le navigateur.
import { COUNTRIES, type CountryCode } from './countries';

const SHAPES: Record<CountryCode, string> = {
  TG: '<rect width="30" height="20" fill="#006a4e"/><rect y="4" width="30" height="4" fill="#ffce00"/><rect y="12" width="30" height="4" fill="#ffce00"/><rect width="12" height="12" fill="#d21034"/><polygon points="6.00,2.00 6.90,4.76 9.80,4.76 7.45,6.47 8.35,9.24 6.00,7.53 3.65,9.24 4.55,6.47 2.20,4.76 5.10,4.76" fill="#fff"/>',
  BJ: '<rect width="30" height="20" fill="#e8112d"/><rect width="30" height="10" fill="#fcd116"/><rect width="12" height="20" fill="#008751"/>',
  GH: '<rect width="30" height="20" fill="#006b3f"/><rect width="30" height="13.34" fill="#fcd116"/><rect width="30" height="6.67" fill="#ce1126"/><polygon points="15.00,6.70 15.74,8.98 18.14,8.98 16.20,10.39 16.94,12.67 15.00,11.26 13.06,12.67 13.80,10.39 11.86,8.98 14.26,8.98" fill="#000"/>',
};

/** Drapeau en SVG (format 3:2), avec le nom du pays pour les lecteurs d'écran. */
export function flagSvg(country: CountryCode, className = 'h-4 w-6'): string {
  return `<svg viewBox="0 0 30 20" class="${className} shrink-0 rounded-[3px] ring-1 ring-black/10" role="img" aria-label="${COUNTRIES[country].name}"><title>${COUNTRIES[country].name}</title>${SHAPES[country]}</svg>`;
}
