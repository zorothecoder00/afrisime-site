// Mode de vente choisi par le visiteur (Unité / Carton / Gros), mémorisé dans ce navigateur.
// Il est posé sur <html data-sale-mode> dès le chargement (script en ligne de Layout.astro) :
// les cartes produit n'affichent alors que les prix de ce mode (voir global.css).
import { isSaleMode, type SaleMode } from '../lib/sale-modes';

export const SALE_MODE_KEY = 'afs-sale-mode';

export function getSaleMode(): SaleMode {
  const mode = document.documentElement.dataset.saleMode;
  return isSaleMode(mode) ? mode : 'unite';
}

function syncSwitches(mode: SaleMode) {
  document.querySelectorAll<HTMLInputElement>('input[data-sale-mode-switch]').forEach((input) => (input.checked = input.value === mode));
}

export function setSaleMode(mode: SaleMode) {
  document.documentElement.dataset.saleMode = mode;
  try {
    localStorage.setItem(SALE_MODE_KEY, mode);
  } catch {
    /* stockage indisponible : le choix vaut pour cette page */
  }
  syncSwitches(mode);
  document.dispatchEvent(new CustomEvent('afs:sale-mode', { detail: mode }));
}

document.addEventListener('change', (event) => {
  const input = event.target as HTMLInputElement;
  if (input.matches?.('input[data-sale-mode-switch]') && isSaleMode(input.value)) setSaleMode(input.value);
});
syncSwitches(getSaleMode());
