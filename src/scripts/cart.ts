// Panier stocké dans le navigateur. Pour un client connecté, il est aussi sauvegardé
// sur son compte (/api/cart) et retrouvé sur ses autres appareils.
import { cartVariantId, clampQuantity, isSaleMode, SALE_MODE_IN, tierPrice, type PriceTier, type SaleMode } from '../lib/sale-modes';
import { track } from './analytics';
import { currentCountry } from './country';

export type CartItem = {
  productId: string;
  variantId: string;
  name: string;
  variantLabel: string;
  price: number;
  quantity: number;
  slug: string;
  color: string;
  image?: string | null;
  /** Coché dans le panier : seuls les articles cochés partent à la commande (coché par défaut). */
  selected?: boolean;
  /** Marque, pour regrouper les lignes du panier. */
  brandName?: string;
  /** Quantités autorisées pour ce format et ce mode de vente (unité, gros). */
  min?: number;
  max?: number;
  /** En gros : paliers de prix ; le prix suit la quantité. */
  tiers?: PriceTier[];
};

const limits = (i: Pick<CartItem, 'min' | 'max'>) => ({ min: i.min ?? 1, max: i.max ?? 999 });

// Un panier par pays : les produits et les prix (et la monnaie) changent d'un pays à l'autre.
const BASE_KEY = 'afs-cart-v1';
const storageKey = () => (currentCountry() === 'TG' ? BASE_KEY : `${BASE_KEY}-${currentCountry()}`);
let memoryCart: CartItem[] = [];

function read(): CartItem[] {
  try {
    const raw = localStorage.getItem(storageKey());
    return raw ? (JSON.parse(raw) as CartItem[]) : memoryCart;
  } catch {
    return memoryCart;
  }
}

function write(items: CartItem[], sync = true) {
  memoryCart = items;
  try {
    localStorage.setItem(storageKey(), JSON.stringify(items));
  } catch {
    /* navigation privée ou stockage bloqué : le panier reste en mémoire */
  }
  document.dispatchEvent(new CustomEvent('afs:cart', { detail: items }));
  if (sync) schedulePush();
}

export const cart = {
  items: read,
  count: () => read().reduce((n, i) => n + i.quantity, 0),
  subtotal: () => read().reduce((n, i) => n + i.price * i.quantity, 0),
  add(item: Omit<CartItem, 'quantity'>, quantity = 1) {
    const items = read();
    const existing = items.find((i) => i.productId === item.productId && i.variantId === item.variantId);
    if (existing) {
      existing.quantity = clampQuantity(existing.quantity + quantity, limits(item));
      existing.tiers = item.tiers;
      existing.price = existing.tiers?.length ? tierPrice({ price: item.price, tiers: existing.tiers }, existing.quantity) : item.price;
    } else {
      const q = clampQuantity(quantity, limits(item));
      items.push({ ...item, quantity: q, price: item.tiers?.length ? tierPrice(item, q) : item.price });
    }
    write(items);
    track('add_to_cart', { item_id: item.productId, variant: item.variantId, value: item.price * quantity });
  },
  setQuantity(productId: string, variantId: string, quantity: number) {
    const items = read()
      .map((i) => {
        if (i.productId !== productId || i.variantId !== variantId) return i;
        const q = quantity > 0 ? clampQuantity(quantity, limits(i)) : 0;
        // En gros, le prix suit le palier atteint par la nouvelle quantité.
        return { ...i, quantity: q, price: i.tiers?.length ? tierPrice({ price: i.tiers[0].price, tiers: i.tiers }, q) : i.price };
      })
      .filter((i) => i.quantity > 0);
    write(items);
  },
  remove(productId: string, variantId: string) {
    write(read().filter((i) => !(i.productId === productId && i.variantId === variantId)));
  },
  /** Articles cochés, ceux qui partent à la commande. */
  selectedItems: () => read().filter((i) => i.selected !== false),
  setSelected(keys: { productId: string; variantId: string }[] | 'all', selected: boolean) {
    const match = (i: CartItem) => keys === 'all' || keys.some((k) => k.productId === i.productId && k.variantId === i.variantId);
    write(read().map((i) => (match(i) ? { ...i, selected } : i)), false);
  },
  /** Après une commande : ne garde que les articles qui n'ont pas été commandés. */
  removeSelected() {
    write(read().filter((i) => i.selected === false));
  },
  replace(items: CartItem[]) {
    write(items);
  },
  clear() {
    write([]);
  },
  /** À la déconnexion : vide ce navigateur sans toucher au panier sauvegardé du compte. */
  forget() {
    signedIn = false;
    sessionState(null);
    write([], false);
  },
};

/* ───────── Synchronisation avec le compte ───────── */

// « visiteur » en sessionStorage : pas de compte, inutile de réinterroger le serveur
// à chaque page. La page de connexion efface cet état.
export const SYNC_STATE_KEY = 'afs-cart-sync';
let signedIn = false;
let pushTimer: ReturnType<typeof setTimeout> | undefined;

function sessionState(value?: string | null) {
  try {
    if (value === undefined) return sessionStorage.getItem(SYNC_STATE_KEY);
    if (value === null) sessionStorage.removeItem(SYNC_STATE_KEY);
    else sessionStorage.setItem(SYNC_STATE_KEY, value);
  } catch {
    /* stockage indisponible : on réinterrogera le serveur */
  }
  return null;
}

const toSaved = (items: CartItem[]) => items.map(({ productId, variantId, quantity }) => ({ productId, variantId, quantity }));

async function push() {
  const res = await fetch('/api/cart', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ items: toSaved(read()) }),
    keepalive: true, // l'envoi aboutit même si le visiteur change de page
  }).catch(() => null);
  if (res?.status === 401) signedIn = false;
}

function schedulePush() {
  if (!signedIn) return;
  clearTimeout(pushTimer);
  pushTimer = setTimeout(push, 500);
}

/** Les cases cochées ne sont pas sauvegardées sur le compte : on garde celles de cet appareil. */
function keepSelection(items: CartItem[]) {
  const local = read();
  return items.map((i) => ({ ...i, selected: local.find((l) => l.productId === i.productId && l.variantId === i.variantId)?.selected ?? true }));
}

/** Au chargement : fusionne le panier du navigateur avec celui du compte (quantité la plus grande). */
async function pull() {
  if (sessionState() === 'visiteur') return;
  const res = await fetch('/api/cart').catch(() => null);
  if (!res) return;
  if (res.status === 401) {
    sessionState('visiteur');
    return;
  }
  if (!res.ok) return;
  const { items: saved } = (await res.json()) as { items: CartItem[] };
  signedIn = true;

  const merged = [...saved];
  for (const local of read()) {
    const same = merged.find((i) => i.productId === local.productId && i.variantId === local.variantId);
    if (same) same.quantity = Math.max(same.quantity, local.quantity);
    else merged.push(local);
  }
  if (JSON.stringify(toSaved(merged)) === JSON.stringify(toSaved(saved))) {
    write(keepSelection(saved), false); // déjà à jour : on reprend simplement les prix du catalogue
    return;
  }
  // Le serveur valide la fusion et renvoie les lignes avec les prix du catalogue.
  const put = await fetch('/api/cart', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ items: toSaved(merged) }),
  }).catch(() => null);
  write(keepSelection(put?.ok ? ((await put.json()) as { items: CartItem[] }).items : merged), false);
}

function renderCount() {
  const n = cart.count();
  document.querySelectorAll<HTMLElement>('[data-cart-count]').forEach((el) => {
    el.textContent = String(n);
    el.hidden = n === 0;
  });
}

function toast(message: string, withLink = true) {
  let el = document.getElementById('afs-toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'afs-toast';
    el.setAttribute('role', 'status');
    el.className =
      'fixed bottom-4 left-1/2 z-50 -translate-x-1/2 rounded-xl bg-brand-900 px-5 py-3 text-sm font-semibold text-white shadow-lg transition-opacity';
    document.body.appendChild(el);
  }
  const link = document.createElement('a');
  link.href = '/panier';
  link.className = 'underline';
  link.textContent = 'Voir le panier';
  // Au-dessus de la bande du panier quand elle est affichée (boutique).
  const bar = document.querySelector<HTMLElement>('[data-cart-bar]');
  el.style.bottom = bar ? `${window.innerHeight - bar.getBoundingClientRect().top + 12}px` : '';
  if (withLink) el.replaceChildren(`${message} · `, link);
  else el.replaceChildren(message);
  el.style.opacity = '1';
  clearTimeout(Number(el.dataset.timer));
  el.dataset.timer = String(setTimeout(() => (el!.style.opacity = '0'), 3200));
}

// Boutons « Ajouter » : <button data-add-to-cart='{"productId":…}'> (voir cartPayload). Un bouton peut
// aussi désigner un sélecteur de format (data-variant-select), un sélecteur de mode de vente
// (data-mode-select, sinon le mode du bouton), un sélecteur d'unité de gros (data-unit-select : pièce,
// carton…) et un champ quantité (data-qty-input).
type PayloadOffer = { id: string; variantId: string; mode: SaleMode; label: string; price: number; min: number; max: number; tiers?: PriceTier[]; unitKey?: string };
document.addEventListener('click', (event) => {
  const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-add-to-cart]');
  if (!button) return;
  const base = JSON.parse(button.dataset.addToCart!);
  const offers: PayloadOffer[] = base.variants;
  const checked = (name?: string) => (name ? document.querySelector<HTMLInputElement>(`input[name="${name}"]:checked`)?.value : undefined);
  const wantedMode = checked(button.dataset.modeSelect) ?? base.mode;
  const mode: SaleMode = isSaleMode(wantedMode) ? wantedMode : 'unite';
  const variantId = checked(button.dataset.variantSelect) ?? base.defaultVariant;
  // En gros : l'unité choisie (pièce, carton…), sinon la première du format.
  const unit = mode === 'gros' ? checked(button.dataset.unitSelect) : undefined;
  const offer =
    (mode === 'gros'
      ? (offers.find((o) => o.variantId === variantId && o.mode === 'gros' && (!unit || o.unitKey === unit)) ?? offers.find((o) => o.variantId === variantId && o.mode === 'gros'))
      : offers.find((o) => o.id === cartVariantId(variantId, mode))) ?? (button.dataset.variantSelect ? undefined : offers.find((o) => o.mode === mode));
  if (!offer) {
    toast(`Ce format n'est pas vendu ${SALE_MODE_IN[mode]}`, false);
    return;
  }
  const qtyInput = button.dataset.qtyInput ? (document.getElementById(button.dataset.qtyInput) as HTMLInputElement | null) : null;
  const quantity = clampQuantity(Number(qtyInput?.value ?? offer.min), offer);

  cart.add(
    {
      productId: base.productId,
      variantId: offer.id,
      name: base.name,
      variantLabel: offer.label,
      price: offer.price,
      slug: base.slug,
      color: base.color,
      image: base.image ?? null,
      min: offer.min,
      max: offer.max,
      ...(offer.tiers?.length ? { tiers: offer.tiers } : {}),
    },
    quantity,
  );
  toast(`${quantity} × ${base.name} (${offer.label}) ajouté${quantity > 1 ? 's' : ''}`);
});

document.addEventListener('afs:cart', renderCount);
window.addEventListener('storage', (e) => e.key?.startsWith(BASE_KEY) && renderCount());
document.addEventListener('afs:country', renderCount);
renderCount();
pull();
