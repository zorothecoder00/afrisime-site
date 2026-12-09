// Lecture et validation du formulaire produit du back-office.
import type { ProductFeature, ProductVariant, products } from '../db/schema';
import { bool, int, isSlug, optionalStr, rows, slugify, str } from './admin';
import { MAX_QTY } from './sale-modes';

export const PRODUCT_STATUSES = ['disponible', 'sur-commande', 'indisponible', 'devis'] as const;
export const PRODUCT_BADGES = ['nouveau', 'promotion', 'populaire', 'rupture', 'b2b', 'sur-commande'] as const;

type ProductInsert = typeof products.$inferInsert;

/** Nombre entier positif saisi, undefined si vide, NaN si invalide. */
function positiveInt(value: string | undefined) {
  if (!value) return undefined;
  const n = Number(value.replace(/\s/g, ''));
  return Number.isInteger(n) && n > 0 ? n : NaN;
}

/** Lit les colonnes Unité / Carton / Gros d'un format ; renvoie un message d'erreur éventuel. */
function parseSale(r: Record<string, string>, variant: ProductVariant): string | undefined {
  const sale: NonNullable<ProductVariant['sale']> = {};
  const labels = { unite: 'unité', carton: 'carton', gros: 'gros' } as const;
  for (const mode of ['unite', 'carton', 'gros'] as const) {
    const price = mode === 'unite' ? undefined : positiveInt(r[`${mode}_price`]);
    const units = mode === 'carton' ? positiveInt(r.carton_units) : undefined;
    const min = positiveInt(r[`${mode}_min`]);
    const max = positiveInt(r[`${mode}_max`]);
    if ([price, units, min, max].some((n) => Number.isNaN(n))) return `les valeurs ${labels[mode]} doivent être des nombres entiers positifs.`;
    if (min !== undefined && max !== undefined && min > max) return `${labels[mode]} : la quantité minimale dépasse la maximale.`;
    if (max !== undefined && max > MAX_QTY) return `${labels[mode]} : quantité maximale limitée à ${MAX_QTY}.`;
    if (mode !== 'unite' && price === undefined) {
      if (units !== undefined || min !== undefined || max !== undefined) return `indiquez le prix ${mode === 'carton' ? 'du carton' : 'de gros'}, ou videz ses quantités.`;
      continue;
    }
    const option = Object.fromEntries(Object.entries({ price, units, min, max }).filter(([, v]) => v !== undefined));
    if (Object.keys(option).length) sale[mode] = option;
  }
  if (Object.keys(sale).length) variant.sale = sale;
}

export function parseProductForm(form: FormData) {
  const errors: Record<string, string> = {};
  const name = str(form, 'name', 160);
  const slug = str(form, 'slug', 80) || slugify(name);
  const sku = str(form, 'sku', 40).toUpperCase();
  const status = str(form, 'status') as (typeof PRODUCT_STATUSES)[number];

  const variants: ProductVariant[] = [];
  const seenVariantIds = new Set<string>();
  for (const [i, r] of rows(form, 'variants').entries()) {
    if (!r.label && !r.price) continue; // ligne vide
    const id = slugify(r.id || r.label) || `v${i + 1}`;
    const price = Number(r.price);
    const variant: ProductVariant = {
      id,
      label: r.label,
      price: Math.round(price),
      unit: r.unit || 'unité',
      weightKg: Number(r.weightKg) || 0,
    };
    if (r.compareAtPrice) variant.compareAtPrice = Math.round(Number(r.compareAtPrice));
    if (r.proPrice) variant.proPrice = Math.round(Number(r.proPrice));
    // Prix par type (colonnes « tp_<type> » du tableau des formats).
    const prices = Object.entries(r)
      .filter(([key, value]) => key.startsWith('tp_') && value)
      .map(([key, value]) => [key.slice(3), Math.round(Number(value))] as const);
    if (prices.some(([, value]) => !(value > 0))) errors.variants = `Format « ${r.label} » : les prix par type doivent être des montants positifs.`;
    if (prices.length) variant.prices = Object.fromEntries(prices);
    // Vente à l'unité, au carton et en gros (colonnes « unite_* », « carton_* », « gros_* »).
    const saleError = parseSale(r, variant);
    if (saleError) errors.variants = `Format « ${r.label || i + 1} » : ${saleError}`;
    if (!r.label || !Number.isFinite(price) || price < 0) errors.variants = `Format ${i + 1} : libellé et prix sont obligatoires.`;
    else if (seenVariantIds.has(id)) errors.variants = `Deux formats ont le même identifiant « ${id} ».`;
    else if (variant.compareAtPrice !== undefined && !(variant.compareAtPrice > variant.price)) errors.variants = `Format « ${r.label} » : le prix barré doit être supérieur au prix.`;
    else if (variant.proPrice !== undefined && !(variant.proPrice > 0 && variant.proPrice < variant.price)) errors.variants = `Format « ${r.label} » : le prix pro doit être inférieur au prix public.`;
    seenVariantIds.add(id);
    variants.push(variant);
  }
  if (!variants.length) errors.variants ??= 'Ajoutez au moins un format avec son prix.';

  const features: ProductFeature[] = rows(form, 'features')
    .filter((r) => r.label && r.value)
    .map((r) => ({ label: r.label.slice(0, 80), value: r.value.slice(0, 200) }));

  if (name.length < 2) errors.name = 'Nom obligatoire.';
  if (!isSlug(slug)) errors.slug = 'Adresse invalide : minuscules, chiffres et tirets uniquement.';
  if (!/^[A-Z0-9-]{3,40}$/.test(sku)) errors.sku = 'Référence (SKU) invalide : lettres, chiffres et tirets.';
  if (!str(form, 'categoryId')) errors.categoryId = 'Choisissez une catégorie.';
  if (!PRODUCT_STATUSES.includes(status)) errors.status = 'Statut invalide.';

  const values: Omit<ProductInsert, 'id' | 'imageIds'> = {
    name,
    slug,
    sku,
    categoryId: str(form, 'categoryId', 80),
    brandId: str(form, 'brandId', 80) || null,
    summary: str(form, 'summary', 300),
    description: str(form, 'description', 5000),
    features,
    origin: str(form, 'origin') === 'local' ? 'local' : 'importe',
    variants,
    status: PRODUCT_STATUSES.includes(status) ? status : 'disponible',
    stock: int(form, 'stock'),
    badges: form.getAll('badges').map(String).filter((b) => (PRODUCT_BADGES as readonly string[]).includes(b)),
    popularity: int(form, 'popularity') ?? 0,
    related: form.getAll('related').map(String).slice(0, 12),
    leadTime: optionalStr(form, 'leadTime', 80),
    published: bool(form, 'published'),
    seoTitle: optionalStr(form, 'seoTitle', 70),
    seoDescription: optionalStr(form, 'seoDescription', 170),
  };
  return { values, errors };
}

/** Images conservées (dans l'ordre choisi) après le formulaire. */
export function keptImages(form: FormData, current: string[]): string[] {
  const listed = rows(form, 'images')
    .filter((r) => current.includes(r.id) && r.remove !== 'on')
    .map((r, i) => ({ id: r.id, position: Number(r.position) || i + 1 }));
  return listed.sort((a, b) => a.position - b.position).map((r) => r.id);
}
